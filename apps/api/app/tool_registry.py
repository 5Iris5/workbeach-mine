"""ToolRegistry 双入口：唯一一份工具契约，供 /api/chat 的 LLM Function Calling 与 MCP Server 共用。

与 packages/shared/src/tools/registry.ts 逐条对齐（14 条定义，排除 chatBlocked 后暴露 13 条）。
所有写操作统一走 ChatEngine.execute_command / PendingAction 闸门，来源以 source 字段审计。
"""

from __future__ import annotations

from typing import Any, Literal

from app.chat_engine import ChatEngine, canonical_json
from app.daily_summary import format_daily_summary_text, format_focus_minutes, summarize_day
from app.date_utils import period_range, today_key
from app.models import PendingAction

ToolSource = Literal["chat", "mcp", "automation"]

TOOL_REGISTRY: tuple[dict[str, Any], ...] = (
    {
        "name": "create_task",
        "description": "新增一条学习或工作任务（即时写入 Task）",
        "inputSchema": {
            "type": "object",
            "properties": {
                "title": {"type": "string", "description": "任务标题"},
                "category": {"type": "string", "enum": ["study", "work"], "description": "任务分类，默认 study"},
                "cycle": {"type": "string", "enum": ["day", "week", "month"], "description": "任务周期，默认 day"},
                "focusDate": {"type": "string", "description": "YYYY-MM-DD，默认今天"},
            },
            "required": ["title"],
            "additionalProperties": False,
        },
        "riskLevel": "L1",
        "category": "safeWrite",
        "examples": ["加个工作任务：明天交周报", "明天加个学习任务：阅读 20 页"],
    },
    {
        "name": "done_task",
        "description": "勾选完成一条已存在的任务；目标不唯一时先反问",
        "inputSchema": {
            "type": "object",
            "properties": {
                "taskId": {"type": "string", "description": "精确匹配的任务 id"},
                "title": {"type": "string", "description": "任务标题关键词，用于模糊定位"},
            },
            "additionalProperties": False,
        },
        "riskLevel": "L1",
        "category": "safeWrite",
        "examples": ["把写方案勾了", "完成阅读 20 页专业书"],
    },
    {
        "name": "create_schedule",
        "description": "新增一条日程（写入 Schedule，与今日安排同源）",
        "inputSchema": {
            "type": "object",
            "properties": {
                "title": {"type": "string", "description": "日程标题"},
                "date": {"type": "string", "description": "YYYY-MM-DD，默认今天"},
                "startTime": {"type": "string", "description": "HH:mm"},
                "category": {"type": "string", "enum": ["study", "work", "health", "life"]},
            },
            "required": ["title"],
            "additionalProperties": False,
        },
        "riskLevel": "L1",
        "category": "safeWrite",
        "examples": ["下午三点约了牙医", "明天上午 10 点开会", "加个日程：跑步"],
    },
    {
        "name": "done_schedule",
        "description": "勾选完成一条或多条已有日程（与 Today 今日安排同源）；目标不唯一时先反问",
        "inputSchema": {
            "type": "object",
            "properties": {
                "scheduleId": {"type": "string", "description": "精确匹配的日程 id"},
                "title": {"type": "string", "description": "日程标题关键词，用于模糊定位"},
            },
            "additionalProperties": False,
        },
        "riskLevel": "L1",
        "category": "safeWrite",
        "examples": ["把今日安排第一项勾了", "完成了安排的跑步、散步"],
    },
    {
        "name": "reschedule_schedule",
        "description": "修改已有日程的日期（覆盖历史，展示「原值 → 新值」并等待显式确认）",
        "inputSchema": {
            "type": "object",
            "properties": {
                "scheduleId": {"type": "string", "description": "精确匹配的日程 id"},
                "date": {"type": "string", "description": "YYYY-MM-DD"},
            },
            "required": ["scheduleId", "date"],
            "additionalProperties": False,
        },
        "riskLevel": "L2",
        "category": "confirmWrite",
        "examples": ["把今日安排的跑步改到明天"],
    },
    {
        "name": "create_note",
        "description": "记一条灵感（写入 Note，与 Today Quick Note / 灵感页同源）",
        "inputSchema": {
            "type": "object",
            "properties": {
                "content": {"type": "string", "description": "灵感正文"},
                "title": {"type": "string", "description": "可选标题"},
                "tags": {"type": "array", "items": {"type": "string"}, "description": "可选标签"},
            },
            "required": ["content"],
            "additionalProperties": False,
        },
        "riskLevel": "L1",
        "category": "safeWrite",
        "examples": ["记个灵感：把周末留给散步", "记一下：想做一本手账"],
    },
    {
        "name": "upsert_mood",
        "description": "记录指定日期的心情（四态 Pastel）；覆盖当天已有心情时由风险闸门升级为 L2 确认",
        "inputSchema": {
            "type": "object",
            "properties": {
                "mood": {"type": "string", "enum": ["worried", "frown", "meh", "laugh"]},
                "date": {"type": "string", "description": "YYYY-MM-DD，默认今天"},
            },
            "required": ["mood"],
            "additionalProperties": False,
        },
        "riskLevel": "L1",
        "category": "safeWrite",
        "examples": ["今天有点累", "今天很开心"],
    },
    {
        "name": "reschedule_task",
        "description": "修改已有任务的日期（覆盖历史，展示「原值 → 新值」并等待显式确认）",
        "inputSchema": {
            "type": "object",
            "properties": {
                "taskId": {"type": "string", "description": "精确匹配的任务 id"},
                "focusDate": {"type": "string", "description": "YYYY-MM-DD"},
            },
            "required": ["taskId", "focusDate"],
            "additionalProperties": False,
        },
        "riskLevel": "L2",
        "category": "confirmWrite",
        "examples": ["把交周报改到明天", "把阅读任务挪到 12 月 25 日"],
    },
    {
        "name": "check_in_habit",
        "description": "记录一项健康习惯打卡（喝水、早睡、早起、称重等）",
        "inputSchema": {
            "type": "object",
            "properties": {
                "habitId": {"type": "string", "description": "固定习惯 id，如 health-water / health-sleep"},
                "date": {"type": "string", "description": "YYYY-MM-DD，默认今天"},
                "waterMl": {"type": "number", "description": "喝水量（毫升）"},
                "checkedInAt": {"type": "string", "description": "打卡时间 HH:mm 或 ISO"},
                "weightKg": {"type": "number", "description": "体重（kg）"},
            },
            "required": ["habitId"],
            "additionalProperties": False,
        },
        "riskLevel": "L1",
        "category": "safeWrite",
        "examples": ["喝水 800 毫升", "早睡 23:20"],
    },
    {
        "name": "query_summary",
        "description": "只读查询任务、日程、专注、习惯或灵感统计；绝不写库",
        "inputSchema": {
            "type": "object",
            "properties": {
                "scope": {
                    "type": "string",
                    "enum": ["tasks", "schedules", "focus", "habits", "notes", "all"],
                    "description": "查询范围，默认 all",
                },
                "period": {"type": "string", "enum": ["day", "week", "month"], "description": "统计周期，默认 day"},
                "date": {"type": "string", "description": "YYYY-MM-DD，默认今天"},
            },
            "additionalProperties": False,
        },
        "riskLevel": "L0",
        "category": "read",
        "examples": ["今天做了什么？", "这周专注了多久？", "今天还剩几件事？"],
    },
    {
        "name": "get_daily_summary",
        "description": "只读获取当日结构化小结（与日历页当日回顾同源），供 CowAgent 定时推送",
        "inputSchema": {
            "type": "object",
            "properties": {
                "date": {"type": "string", "description": "YYYY-MM-DD，默认今天"},
            },
            "additionalProperties": False,
        },
        "riskLevel": "L0",
        "category": "read",
        "examples": ["推送今日小结", "看看今天的日报"],
    },
    {
        "name": "create_automation",
        "description": "创建一条自动化任务定义（CowAgent 负责定时触发）",
        "inputSchema": {
            "type": "object",
            "properties": {
                "name": {"type": "string", "description": "自动化名称"},
                "schedule": {"type": "string", "description": "人类可读的触发描述，如「每天 21:30」"},
                "handler": {"type": "string", "enum": ["command", "workflow", "fetch_and_store"]},
                "commandType": {"type": "string", "description": "handler=command 时对应的工具名"},
            },
            "required": ["name", "schedule"],
            "additionalProperties": False,
        },
        "riskLevel": "L1",
        "category": "safeWrite",
        "examples": ["每天 21:30 把今天推到微信", "每周一自动建 3 个学习任务"],
    },
    {
        "name": "list_automations",
        "description": "只读列出已定义的自动化任务",
        "inputSchema": {"type": "object", "properties": {}, "additionalProperties": False},
        "riskLevel": "L0",
        "category": "read",
        "examples": ["我有哪些自动化任务？"],
    },
    {
        "name": "delete_entity",
        "description": "删除类操作不对聊天开放；仅保留定义以标明 chatBlocked 边界",
        "inputSchema": {
            "type": "object",
            "properties": {
                "entityType": {"type": "string"},
                "entityId": {"type": "string"},
            },
            "required": ["entityType", "entityId"],
            "additionalProperties": False,
        },
        "riskLevel": "L3",
        "category": "chatBlocked",
    },
)

TOOL_BY_NAME: dict[str, dict[str, Any]] = {tool["name"]: tool for tool in TOOL_REGISTRY}


def list_chat_tools() -> list[dict[str, Any]]:
    """供 /api/chat tools 参数与 MCP tools/list 共用的白名单（排除 chatBlocked）。"""
    return [dict(tool) for tool in TOOL_REGISTRY if tool["category"] != "chatBlocked"]


def openai_tools() -> list[dict[str, Any]]:
    """转换为 OpenAI Function Calling 的 tools 数组。"""
    return [
        {"type": "function", "function": {
            "name": tool["name"],
            "description": tool["description"],
            "parameters": tool["inputSchema"],
        }}
        for tool in list_chat_tools()
    ]


def get_tool_definition(name: str) -> dict[str, Any] | None:
    return TOOL_BY_NAME.get(name)


def validate_tool_args(name: str, args: dict[str, Any] | None) -> tuple[dict[str, Any] | None, str | None]:
    """按 inputSchema 做轻量参数校验，返回 (规范化参数, 错误信息)。"""
    tool = TOOL_BY_NAME.get(name)
    if tool is None:
        return None, f"未知工具：{name}"
    if tool["category"] == "chatBlocked":
        return None, "删除类操作不对聊天与 MCP 开放（L3 高风险）"
    schema = tool["inputSchema"]
    payload = args or {}
    if not isinstance(payload, dict):
        return None, "工具参数必须是对象"
    allowed = set(schema["properties"].keys())
    unknown = set(payload.keys()) - allowed
    if unknown:
        return None, f"不支持的参数：{', '.join(sorted(unknown))}"
    for key in schema.get("required", []):
        if key not in payload or payload[key] is None or payload[key] == "":
            return None, f"缺少必填参数：{key}"
    for key, value in payload.items():
        prop = schema["properties"][key]
        expected = prop["type"]
        ok = (
            (expected == "string" and isinstance(value, str))
            or (expected == "number" and isinstance(value, (int, float)) and not isinstance(value, bool))
            or (expected == "boolean" and isinstance(value, bool))
            or (expected == "array" and isinstance(value, list))
            or (expected == "object" and isinstance(value, dict))
        )
        if not ok:
            return None, f"参数 {key} 类型应为 {expected}"
        if "enum" in prop and value not in prop["enum"]:
            return None, f"参数 {key} 只能取：{', '.join(prop['enum'])}"
        if expected == "array" and "items" in prop:
            item_type = prop["items"]["type"]
            if not all(
                (item_type == "string" and isinstance(v, str))
                or (item_type == "number" and isinstance(v, (int, float)))
                or (item_type == "boolean" and isinstance(v, bool))
                or (item_type == "object" and isinstance(v, dict))
                for v in value
            ):
                return None, f"参数 {key} 的元素类型应为 {item_type}"
    return dict(payload), None


class ToolExecutor:
    """统一工具执行层：LLM function calling 与 MCP tools/call 共用。"""

    def __init__(self, engine: ChatEngine, source: ToolSource = "chat") -> None:
        self.engine = engine
        self.source = source

    def _make_command(self, command_type: str, payload: dict, key_input: str) -> dict:
        command = self.engine._make_command(command_type, payload, key_input)
        command["source"] = self.source
        return command

    def _create_pending(self, command: dict, preview: str) -> PendingAction:
        return self.engine._create_pending_action(command, preview)

    async def _resolve_single(
        self, kind: str, payload: dict
    ) -> tuple[str | None, dict | None]:
        """done_task / done_schedule 收到关键词时定位唯一目标；不唯一则反问。"""
        is_schedule = kind == "schedule"
        if is_schedule:
            exact = payload.get("scheduleId")
            keyword = payload.get("title") or ""
            items = [item for item in await self.engine._schedules() if not item.done]
            entity_id = lambda item: item.id  # noqa: E731
            title_of = lambda item: item.title  # noqa: E731
        else:
            exact = payload.get("taskId")
            keyword = payload.get("title") or ""
            items = [task for task in await self.engine._tasks() if task.status == "todo"]
            entity_id = lambda item: item.id  # noqa: E731
            title_of = lambda item: item.title  # noqa: E731

        if exact:
            target = next((item for item in items if entity_id(item) == exact), None)
            if target:
                return exact, None
            return None, {
                "content": "没找到对应的记录，可能已经完成或不存在。",
                "riskLevel": "L1",
            }
        matches = [item for item in items if keyword in title_of(item)] if keyword else items[:1]
        if len(matches) == 1:
            return entity_id(matches[0]), None
        if not keyword and items:
            return entity_id(items[0]), None
        return None, await self.engine._ambiguous_task_reply(keyword, "完成", is_schedule=is_schedule)

    async def _execute_safe_write(self, name: str, payload: dict) -> dict:
        resolved = dict(payload)
        if name in ("done_task", "done_schedule"):
            key = "scheduleId" if name == "done_schedule" else "taskId"
            entity_id, clarification = await self._resolve_single(
                "schedule" if name == "done_schedule" else "task", payload
            )
            if clarification:
                return clarification
            resolved = {**payload, key: entity_id}
        key_input = canonical_json(resolved)
        command = self._make_command(name, resolved, key_input)
        action = await self.engine.execute_command(command)
        return {
            "content": action["label"] + (f" · {action['detail']}" if action.get("detail") else ""),
            "riskLevel": "L1",
            "actions": [action],
        }

    async def _execute_confirm_write(self, name: str, payload: dict) -> dict:
        if name == "reschedule_schedule":
            item = next(
                (s for s in await self.engine._schedules() if s.id == payload["scheduleId"]), None
            )
            if item is None:
                return {"content": "没找到这条安排，无法改期。", "riskLevel": "L2"}
            preview = f"「{item.title}」{item.date} → {payload['date']}"
        else:
            item = next(
                (t for t in await self.engine._tasks() if t.id == payload["taskId"]), None
            )
            if item is None:
                return {"content": "没找到这条任务，无法改期。", "riskLevel": "L2"}
            preview = f"「{item.title}」{item.focus_date or '未设日期'} → {payload['focusDate']}"
        command = self._make_command(name, payload, canonical_json(payload))
        pending = self._create_pending(command, f"{preview}（原值 → 新值）")
        return self.engine._confirm_pending_reply(
            f"{preview}，请确认是否改期。", pending
        )

    async def _execute_read(self, name: str, payload: dict) -> dict:
        today = today_key()
        date = payload.get("date") or today
        if name == "get_daily_summary":
            summary = await summarize_day(self.engine.session, self.engine.user_id, date)
            return {
                "content": format_daily_summary_text(summary),
                "riskLevel": "L0",
                "dailySummary": summary,
            }
        if name == "list_automations":
            items = await self.engine._automation_tasks()
            content = (
                "已定义 " + str(len(items)) + " 条自动化：\n"
                + "\n".join(f"· {item.name}（{item.schedule}）" for item in items)
                if items
                else "目前还没有自动化任务定义。"
            )
            return {"content": content, "riskLevel": "L0"}
        # query_summary
        scope = payload.get("scope") or "all"
        period = payload.get("period") or "day"
        from_date, to_date = period_range(date, period)
        parts: list[str] = [f"{from_date} ~ {to_date}"]
        if scope in ("tasks", "all"):
            tasks = await self.engine._tasks()
            in_period = [t for t in tasks if t.focus_date and from_date <= t.focus_date <= to_date]
            done = [t for t in in_period if t.status == "done"]
            parts.append(f"任务 {len(done)}/{len(in_period)} 已完成")
        if scope in ("schedules", "all"):
            schedules = [s for s in await self.engine._schedules() if from_date <= s.date <= to_date]
            parts.append(f"日程 {len(schedules)} 条")
        if scope in ("focus", "all"):
            focus = [
                f for f in await self.engine._focus_sessions()
                if f.status == "completed" and from_date <= f.date <= to_date
            ]
            parts.append(f"专注 {format_focus_minutes(sum(f.minutes for f in focus))}")
        if scope in ("habits", "all"):
            check_ins = [
                c for c in await self.engine._check_ins()
                if c.done and from_date <= c.date <= to_date
            ]
            parts.append(f"健康打卡 {len(check_ins)} 次")
        if scope in ("notes", "all"):
            notes = [n for n in await self.engine._notes() if from_date <= n.created_at.date().isoformat() <= to_date]
            parts.append(f"灵感 {len(notes)} 条")
        return {"content": "，".join(parts) + "。", "riskLevel": "L0"}

    async def call_tool(self, name: str, args: dict[str, Any] | None = None) -> dict:
        tool = TOOL_BY_NAME.get(name)
        if tool is None:
            return {"content": f"未知工具：{name}", "riskLevel": "L3"}
        if tool["category"] == "chatBlocked":
            return await self.engine._blocked_deletion_reply(f"删除 {name}")
        payload, error = validate_tool_args(name, args)
        if error:
            return {"content": error, "riskLevel": tool["riskLevel"]}
        assert payload is not None
        if tool["category"] == "read":
            return await self._execute_read(name, payload)
        if tool["category"] == "safeWrite":
            return await self._execute_safe_write(name, payload)
        if tool["category"] == "confirmWrite":
            return await self._execute_confirm_write(name, payload)
        return {"content": "暂不支持的操作", "riskLevel": "L3"}
