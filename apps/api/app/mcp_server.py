"""ONE DAY MCP Server（stdio，JSON-RPC 2.0）。

与 /api/chat 共用 app/tool_registry.py 的同一份 ToolRegistry：
- initialize / ping / tools/list / tools/call / notifications/tools/list_changed
- 所有数据库读写直连 ONE DAY 的 PostgreSQL，userId 由服务端推导，绝不信任入参
- confirmWrite 工具只落 PendingAction，确认需经 POST /api/chat/pending-actions/{id}/confirm
- 仅向 stdout 输出 JSON-RPC 消息，日志一律走 stderr
"""

from __future__ import annotations

import asyncio
import json
import logging
import sys
from collections.abc import Callable
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.chat_engine import ChatEngine
from app.config import get_settings
from app.db import SessionLocal
from app.defaults import ensure_defaults
from app.tool_registry import ToolExecutor, get_tool_definition, list_chat_tools

PROTOCOL_VERSION = "2025-03-26"
SERVER_NAME = "one-day-mcp"
SERVER_VERSION = "0.2.0"

logger = logging.getLogger("one-day-mcp")


def _json_result(request_id: Any, result: dict[str, Any]) -> dict[str, Any]:
    return {"jsonrpc": "2.0", "id": request_id, "result": result}


def _json_error(request_id: Any, code: int, message: str) -> dict[str, Any]:
    return {"jsonrpc": "2.0", "id": request_id, "error": {"code": code, "message": message}}


def _tool_descriptors() -> list[dict[str, Any]]:
    return [
        {
            "name": tool["name"],
            "description": tool["description"],
            "inputSchema": tool["inputSchema"],
        }
        for tool in list_chat_tools()
    ]


def list_changed_notification() -> dict[str, Any]:
    return {
        "jsonrpc": "2.0",
        "method": "notifications/tools/list_changed",
        "params": {},
    }


async def _execute_tool_call(
    name: str,
    arguments: dict[str, Any],
    session_factory: async_sessionmaker[AsyncSession],
    user_id: str,
    source: str = "mcp",
) -> dict[str, Any]:
    tool = get_tool_definition(name)
    if tool is None:
        return {
            "content": [{"type": "text", "text": f"未知工具：{name}"}],
            "isError": True,
        }
    if tool["category"] == "chatBlocked":
        return {
            "content": [{"type": "text", "text": "删除类操作不对 MCP 开放（L3 高风险），请到对应页面手动处理。"}],
            "isError": True,
        }

    async with session_factory() as session:
        await ensure_defaults(session, user_id)
        engine = ChatEngine(session, user_id)
        reply = await ToolExecutor(engine, source=source).call_tool(name, arguments)
        pending = reply.get("pendingAction")
        if pending is not None:
            session.add(pending)
        await session.commit()

    lines = [reply.get("content") or ""]
    for action in reply.get("actions") or []:
        lines.append(f"· {action['label']}")
    clarification = reply.get("clarification") or {}
    if clarification.get("question"):
        lines.append(clarification["question"])

    structured: dict[str, Any] = {
        "riskLevel": reply.get("riskLevel"),
        "actions": reply.get("actions") or [],
        "clarification": clarification or None,
        "dailySummary": reply.get("dailySummary"),
    }
    if pending is not None:
        structured["pendingAction"] = {
            "id": pending.id,
            "preview": pending.preview,
            "status": pending.status,
            "expiresAt": pending.expires_at.isoformat(),
        }
    return {
        "content": [{"type": "text", "text": "\n".join(line for line in lines if line)}],
        "structuredContent": structured,
        "isError": reply.get("riskLevel") == "L3",
    }


async def handle_request(
    message: dict[str, Any],
    session_factory: async_sessionmaker[AsyncSession] = SessionLocal,
) -> dict[str, Any] | None:
    """处理一条 JSON-RPC 消息；通知类消息返回 None。"""
    method = message.get("method")
    request_id = message.get("id")
    params = message.get("params") or {}

    if method == "notifications/initialized" or (
        isinstance(method, str) and method.startswith("notifications/")
    ):
        return None

    if method == "initialize":
        return _json_result(request_id, {
            "protocolVersion": PROTOCOL_VERSION,
            "capabilities": {"tools": {"listChanged": True}},
            "serverInfo": {"name": SERVER_NAME, "version": SERVER_VERSION},
        })

    if method == "ping":
        return _json_result(request_id, {})

    if method == "tools/list":
        return _json_result(request_id, {"tools": _tool_descriptors()})

    if method == "tools/call":
        name = params.get("name")
        arguments = params.get("arguments") or {}
        if not isinstance(name, str) or not isinstance(arguments, dict):
            return _json_error(request_id, -32602, "tools/call 需要 name 与 arguments 对象")
        user_id = get_settings().dev_user_id
        result = await _execute_tool_call(name, arguments, session_factory, user_id)
        return _json_result(request_id, result)

    return _json_error(request_id, -32601, f"不支持的方法：{method}")


async def handle_line(
    raw: str,
    session_factory: async_sessionmaker[AsyncSession] = SessionLocal,
) -> str | None:
    try:
        message = json.loads(raw)
    except json.JSONDecodeError:
        return json.dumps(_json_error(None, -32700, "JSON 解析失败"), ensure_ascii=False)
    if not isinstance(message, dict):
        return json.dumps(_json_error(None, -32600, "无效的请求对象"), ensure_ascii=False)
    response = await handle_request(message, session_factory)
    if response is None:
        return None
    return json.dumps(response, ensure_ascii=False)


async def serve(
    read_line: Callable[[], Any] | None = None,
    write_line: Callable[[str], None] | None = None,
) -> None:
    read_line = read_line or (lambda: asyncio.to_thread(sys.stdin.readline))
    write_line = write_line or (lambda text: (sys.stdout.write(text + "\n"), sys.stdout.flush()))

    while True:
        raw = await read_line()
        if not raw:
            break
        raw = raw.strip() if isinstance(raw, str) else raw.decode("utf-8").strip()
        if not raw:
            continue
        try:
            output = await handle_line(raw)
        except Exception as exc:  # noqa: BLE001 - stdio 服务不能因单条消息崩溃
            logger.exception("处理 MCP 消息失败")
            try:
                parsed = json.loads(raw)
                request_id = parsed.get("id") if isinstance(parsed, dict) else None
            except json.JSONDecodeError:
                request_id = None
            output = json.dumps(
                _json_error(request_id, -32603, f"内部错误：{exc}"), ensure_ascii=False
            )
        if output is not None:
            write_line(output)


def main() -> None:
    logging.basicConfig(stream=sys.stderr, level=logging.INFO)
    asyncio.run(serve())


if __name__ == "__main__":
    main()
