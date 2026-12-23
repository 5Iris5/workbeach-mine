"""本地 CowAgent 控制台联调器（通道=控制台，大脑=ONE DAY MCP，闹钟=本机循环）。

只与 ONE DAY MCP Server 通信，不加载本地文件系统 / Shell 工具；
不接微信推送、不存推送密钥、ONE DAY 不自起 cron。上线时由常驻 CowAgent 替代。
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import sys
from typing import Any

import httpx

from app.mcp_server import PROTOCOL_VERSION


class McpStdioClient:
    def __init__(self, command: list[str], cwd: str) -> None:
        self.command = command
        self.cwd = cwd
        self.process: asyncio.subprocess.Process | None = None
        self._id = 0

    async def start(self) -> None:
        self.process = await asyncio.create_subprocess_exec(
            *self.command,
            cwd=self.cwd,
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.DEVNULL,
        )
        await self.request("initialize", {
            "protocolVersion": PROTOCOL_VERSION,
            "capabilities": {},
            "clientInfo": {"name": "one-day-cowagent-local", "version": "0.2.0"},
        })
        await self.notify("notifications/initialized", {})

    async def _send(self, message: dict[str, Any]) -> None:
        assert self.process and self.process.stdin
        self.process.stdin.write((json.dumps(message, ensure_ascii=False) + "\n").encode("utf-8"))
        await self.process.stdin.drain()

    async def notify(self, method: str, params: dict[str, Any]) -> None:
        await self._send({"jsonrpc": "2.0", "method": method, "params": params})

    async def request(self, method: str, params: dict[str, Any]) -> dict[str, Any]:
        self._id += 1
        request_id = self._id
        await self._send({"jsonrpc": "2.0", "id": request_id, "method": method, "params": params})
        assert self.process and self.process.stdout
        while True:
            line = await self.process.stdout.readline()
            if not line:
                raise RuntimeError("MCP Server 已退出")
            data = json.loads(line.decode("utf-8"))
            if data.get("id") == request_id:
                if "error" in data:
                    raise RuntimeError(f"MCP 错误：{data['error']}")
                return data["result"]

    async def close(self) -> None:
        if self.process:
            if self.process.stdin:
                self.process.stdin.close()
            await self.process.wait()
            self.process = None


async def call_tool(client: McpStdioClient, name: str, arguments: dict[str, Any]) -> dict[str, Any]:
    return await client.request("tools/call", {"name": name, "arguments": arguments})


async def confirm_pending(action_id: str, api_base: str) -> dict[str, Any]:
    """L2 审批落点：仅显式确认且 hash/有效期匹配才执行。"""
    async with httpx.AsyncClient(timeout=10) as http:
        resp = await http.post(
            f"{api_base.rstrip('/')}/api/chat/pending-actions/{action_id}/confirm",
            json={"confirm": True},
        )
        resp.raise_for_status()
        return resp.json()


async def run(args: argparse.Namespace) -> None:
    api_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    client = McpStdioClient([sys.executable, "-m", "app.mcp_server"], cwd=api_dir)
    await client.start()
    try:
        tools = (await client.request("tools/list", {}))["tools"]
        print(f"[CowAgent] 已连接 ONE DAY MCP，发现 {len(tools)} 个工具（不含 L3 delete_entity）")

        if args.confirm:
            result = await confirm_pending(args.confirm, args.api_base)
            print(result["content"])
            return

        if args.tool:
            result = await call_tool(client, args.tool, json.loads(args.arguments or "{}"))
            print(result["content"][0]["text"])
            if result.get("structuredContent", {}).get("pendingAction"):
                pending = result["structuredContent"]["pendingAction"]
                print(f"[L2 待确认] {pending['id']} · {pending['preview']}（确认后执行）")
            return

        # 控制台闹钟：定时拉取当日小结（由本机调度，ONE DAY 不自起 cron）
        rounds = args.rounds if args.rounds > 0 else 1
        for index in range(rounds):
            if index:
                await asyncio.sleep(args.interval)
            result = await call_tool(client, "get_daily_summary", {})
            print(f"--- 当日小结 #{index + 1} ---")
            print(result["content"][0]["text"])
    finally:
        await client.close()


def main() -> None:
    parser = argparse.ArgumentParser(description="ONE DAY 本地 CowAgent 控制台联调器")
    parser.add_argument("--tool", help="直接调用一个 MCP 工具名")
    parser.add_argument("--arguments", default="{}", help="工具参数 JSON 字符串")
    parser.add_argument("--confirm", help="显式确认一个 pendingActionId（L2 审批）")
    parser.add_argument("--api-base", default="http://127.0.0.1:8000", help="API 地址，用于 L2 确认")
    parser.add_argument("--rounds", type=int, default=1, help="拉取日报次数，0 表示持续")
    parser.add_argument("--interval", type=float, default=60, help="本地闹钟间隔秒数")
    asyncio.run(run(parser.parse_args()))


if __name__ == "__main__":
    main()
