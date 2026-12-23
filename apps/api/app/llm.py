"""真 AI 接线：OpenAI 兼容 chat/completions + Function Calling。

- 密钥只从服务端 Settings 读取，绝不进入前端或日志
- 与 MCP Server 共用 app/tool_registry.py 的 ToolRegistry 与执行层
- 风险闸门（L2 PendingAction / L3 删除拦截 / 澄清承接）在调用模型前确定性执行
- 失败、超时、解析异常由调用方降级到 chat_engine.run_chat_turn
"""

from __future__ import annotations

import json
import logging
from typing import Any

import httpx
from sqlalchemy.ext.asyncio import AsyncSession

from app.chat_engine import ChatEngine, is_explicit_cancel, is_explicit_confirmation, rx
from app.config import Settings, get_settings
from app.date_utils import today_key, utc_now
from app.tool_registry import ToolExecutor, get_tool_definition, openai_tools

logger = logging.getLogger("one-day-llm")


class LLMError(RuntimeError):
    """模型调用或响应解析失败，触发规则引擎降级。"""


def build_system_prompt(today: str) -> str:
    return (
        "你是 ONE DAY 个人工作台的中文助手，语气简洁、温和、直接。\n"
        f"当前日期：{today}（Asia/Shanghai 本地日界），日期格式 YYYY-MM-DD，时间 HH:mm。\n"
        "架构边界：ONE DAY 负责数据与工具，调度与通道由 CowAgent 负责。\n"
        "风险闸门（必须遵守，不可绕过）：\n"
        "- L0 只读问答：不调用写工具，直接基于工具返回的统计数据回答，绝不写库。\n"
        "- L1 新增/勾选：按 inputSchema 调用对应工具，执行后回执会带上撤销与跳转。\n"
        "- L2 修改/覆盖历史：只能通过 reschedule_task / reschedule_schedule 生成待确认动作，"
        "展示「原值 → 新值」等待用户显式确认，绝不直接改历史。\n"
        "- L3 删除/批量/不可逆：不开放删除工具，只定位条目并给原页面跳转链接。\n"
        "工具调用规则：\n"
        "- 只使用提供的工具，不臆造工具名或参数；严格遵循 inputSchema（additionalProperties=false）。\n"
        "- 一轮最多调用一个写工具；缺参或指代不唯一时不要猜，直接反问并列出候选项。\n"
        "- 不要尝试传入 userId，用户身份由服务端推导。\n"
        "- 回答适合聊天卡片展示，不输出 Markdown 代码块或内部推理。"
    )


async def call_llm(
    messages: list[dict[str, str]],
    settings: Settings | None = None,
    tools: list[dict[str, Any]] | None = None,
    client: httpx.AsyncClient | None = None,
) -> dict[str, Any]:
    """调用 OpenAI 兼容 /chat/completions，返回 {content, tool_calls}。"""
    settings = settings or get_settings()
    if not settings.llm_api_key.strip():
        raise LLMError("未配置 LLM_API_KEY")

    body: dict[str, Any] = {
        "model": settings.llm_model,
        "messages": messages,
        "temperature": 0.2,
    }
    if tools is not None:
        body["tools"] = tools
        body["tool_choice"] = "auto"

    url = settings.llm_base_url.rstrip("/") + "/chat/completions"
    headers = {
        "Authorization": f"Bearer {settings.llm_api_key.strip()}",
        "Content-Type": "application/json",
    }
    owns_client = client is None
    http = client or httpx.AsyncClient(timeout=settings.llm_timeout_seconds)
    try:
        response = await http.post(url, json=body, headers=headers)
    except httpx.HTTPError as exc:
        raise LLMError(f"模型请求失败：{exc}") from exc
    finally:
        if owns_client:
            await http.aclose()

    if response.status_code >= 400:
        raise LLMError(f"模型返回 HTTP {response.status_code}：{response.text[:200]}")
    try:
        data = response.json()
        choice = data["choices"][0]["message"]
    except (ValueError, KeyError, IndexError, TypeError) as exc:
        raise LLMError("模型响应结构异常") from exc

    tool_calls: list[dict[str, Any]] = []
    for raw in choice.get("tool_calls") or []:
        function = raw.get("function") or {}
        name = function.get("name")
        if not name:
            continue
        raw_args = function.get("arguments") or "{}"
        try:
            arguments = json.loads(raw_args) if isinstance(raw_args, str) else raw_args
        except json.JSONDecodeError:
            arguments = {"_rawArguments": raw_args}
        if not isinstance(arguments, dict):
            arguments = {}
        tool_calls.append({"name": name, "arguments": arguments})

    return {
        "content": choice.get("content") or "",
        "tool_calls": tool_calls,
    }


async def run_llm_chat_turn(
    session: AsyncSession,
    user_id: str,
    session_id: str,
    content: str,
    settings: Settings | None = None,
    client: httpx.AsyncClient | None = None,
) -> dict:
    """真 AI 回合：先过确定性闸门，再交模型决策，最后统一走 ToolExecutor。"""
    settings = settings or get_settings()
    engine = ChatEngine(session, user_id)
    text = content.strip()
    today = today_key()
    pending = await engine._pending_for_session(session_id)
    last_assistant = await engine._last_assistant_message(session_id)
    last_clarification = last_assistant.clarification if last_assistant else None

    # 0. 确定性闸门：L2 确认 / 取消，不依赖模型是否理解
    if pending:
        if is_explicit_cancel(text):
            pending.status = "canceled"
            pending.updated_at = utc_now()
            await session.flush()
            return {"content": "已取消，未做任何改动。"}
        confirmed = is_explicit_confirmation(text)
        if not confirmed and last_clarification:
            if last_clarification.get("pendingActionId") == pending.id:
                confirmed = any(
                    option.get("value") == "confirm" and text == option.get("label")
                    for option in last_clarification.get("options", [])
                )
        if confirmed:
            return await engine.consume_pending(pending)

    # 1. 确定性澄清承接
    if last_clarification and last_clarification.get("options") and not last_clarification.get("pendingActionId"):
        options = last_clarification["options"]
        chosen = next(
            (o for o in options if o.get("value") == text or o.get("label") == text),
            None,
        )
        if chosen is None and rx(r"^(第一个|第1个|选一|按第一个)$").match(text):
            chosen = options[0]
        if chosen:
            return await engine._resolve_clarification(last_clarification, chosen["value"], session_id)

    # 2. 确定性 L3 删除拦截
    if rx(r"(删除|删掉|清空|移除|清掉|全部删)").search(text):
        return await engine._blocked_deletion_reply(text)

    # 3. 上下文：最近 N 条 + 系统提示
    history = await engine._messages(session_id)
    messages = [{"role": "system", "content": build_system_prompt(today)}]
    for item in history[-(settings.llm_history_limit):]:
        if item.role in ("user", "assistant"):
            messages.append({"role": item.role, "content": item.content})

    result = await call_llm(messages, settings, openai_tools(), client)
    executor = ToolExecutor(engine, source="chat")

    if not result["tool_calls"]:
        return {"content": result["content"] or "我没太理解这句话，可以换个说法试试。", "riskLevel": "L0"}

    contents: list[str] = []
    actions: list[dict] = []
    clarification: dict | None = None
    daily_summary: dict | None = None
    pending_action = None
    risk_level: str | None = None
    write_used = False

    for call in result["tool_calls"]:
        name = call["name"]
        args = call["arguments"]
        if name == "delete_entity":
            return await engine._blocked_deletion_reply(text)
        tool = get_tool_definition(name)
        if tool is None or tool["category"] == "chatBlocked":
            continue
        is_write = tool["category"] != "read"
        if is_write and write_used:
            contents.append("一轮只执行一个写操作，其余请求请下一条消息再发。")
            continue
        reply = await executor.call_tool(name, args)
        if is_write:
            write_used = True
        if reply.get("content"):
            contents.append(reply["content"])
        if reply.get("actions"):
            actions.extend(reply["actions"])
        if reply.get("clarification") and clarification is None:
            clarification = reply["clarification"]
        if reply.get("dailySummary") and daily_summary is None:
            daily_summary = reply["dailySummary"]
        if reply.get("pendingAction") and pending_action is None:
            pending_action = reply["pendingAction"]
            session.add(pending_action)
        if reply.get("riskLevel"):
            level = reply["riskLevel"]
            if risk_level is None or level > risk_level:
                risk_level = level

    if result["content"] and not actions and not pending_action:
        contents.insert(0, result["content"])

    return {
        "content": "\n".join(contents) or result["content"] or "已处理。",
        "riskLevel": risk_level,
        "actions": actions or None,
        "clarification": clarification,
        "dailySummary": daily_summary,
        "pendingAction": pending_action,
    }
