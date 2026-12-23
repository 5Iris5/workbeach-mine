"""聊天规则式意图解析引擎（服务端）。

与前端 apps/web/src/features/chat/logic.ts + engine.ts 保持同口径迁移：
L0 只读问答 / L1 新增与勾选 / L2 原值→新值确认闸门 / L3 不开放删除。
区别在于数据全部实时读写 PostgreSQL，而不是 localStorage。
"""

from __future__ import annotations

import json
import re
import time
from datetime import timedelta, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.daily_summary import (
    MOOD_LABELS,
    format_daily_summary_text,
    format_focus_minutes,
    summarize_day,
)
from app.date_utils import (
    format_date,
    new_id,
    parse_day_key,
    period_range,
    shift_date,
    today_key,
    utc_now,
)
from app.defaults import HEALTH_HABITS
from app.models import (
    AutomationTask,
    ChatMessage,
    FocusSession,
    HabitCheckIn,
    MoodEntry,
    Note,
    PendingAction,
    Schedule,
    Task,
)

HABIT_NAMES = {habit_id: name for habit_id, name, _ in HEALTH_HABITS}


def rx(pattern: str, flags: int = 0) -> re.Pattern[str]:
    """默认使用 ASCII 语义，贴近 JS 正则中 \\d / \\w / \\b 的行为。"""
    return re.compile(pattern, re.ASCII | flags)


WEEKDAY_MAP: dict[str, int] = {
    "一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "日": 0, "天": 0,
}

CN_DIGITS: dict[str, int] = {
    "零": 0, "一": 1, "二": 2, "两": 2, "三": 3, "四": 4, "五": 5,
    "六": 6, "七": 7, "八": 8, "九": 9, "十": 10, "十一": 11, "十二": 12,
}

CN_ORDINAL: dict[str, int] = {
    "一": 1, "二": 2, "两": 2, "三": 3, "四": 4, "五": 5,
    "六": 6, "七": 7, "八": 8, "九": 9, "十": 10,
}


# ---------------------------------------------------------------------------
# 纯规则解析（logic.ts 迁移）
# ---------------------------------------------------------------------------


def iso_now() -> str:
    return utc_now().isoformat().replace("+00:00", "Z")


def canonical_json(value: object) -> str:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def hash_string(value: str) -> str:
    """FNV-1a 32 位；与前端 logic.ts:hashString 一致（迁移到服务端后仅内部自洽使用）。"""
    result = 0x811C9DC5
    for char in value:
        result ^= ord(char)
        result = (result * 0x01000193) & 0xFFFFFFFF
    return format(result, "x").zfill(8)


def js_weekday(date_key: str) -> int:
    """JS Date.getDay()：周日=0、周一=1 … 周六=6。"""
    return (parse_day_key(date_key).weekday() + 1) % 7


def parse_target_date(text: str, today: str) -> dict | None:
    iso = rx(r"\b(\d{4})-(\d{2})-(\d{2})\b").search(text)
    if iso:
        return {"date": iso.group(0)}

    month_day = rx(r"(\d{1,2})月(\d{1,2})[日号]?").search(text)
    if month_day:
        year = int(today[:4])
        month = int(month_day.group(1))
        day = int(month_day.group(2))
        if 1 <= month <= 12 and 1 <= day <= 31:
            candidate = f"{year}-{month:02d}-{day:02d}"
            if candidate < today:
                return {"date": f"{year + 1}-{month:02d}-{day:02d}"}
            return {"date": candidate}

    if "大后天" in text:
        return {"date": shift_date(today, 3)}
    if "后天" in text:
        return {"date": shift_date(today, 2)}
    if rx(r"明[天日]").search(text):
        return {"date": shift_date(today, 1)}
    if rx(r"今[天日]|当日").search(text):
        return {"date": today}
    if rx(r"昨[天日]").search(text):
        return {"date": shift_date(today, -1)}

    next_week = rx(r"下(?:周|星期)([一二三四五六日天])").search(text)
    if next_week:
        target = WEEKDAY_MAP[next_week.group(1)]
        current = js_weekday(today)
        days_to_next_monday = 7 - ((current + 6) % 7)
        return {"date": shift_date(today, days_to_next_monday + ((target + 6) % 7))}

    if rx(r"下周|下星期").search(text):
        return {
            "date": shift_date(today, 7),
            "ambiguous": "「下周」具体指哪一天？请说清星期几或具体日期。",
        }

    week = rx(r"(?:这周|本周|周|星期)([一二三四五六日天])").search(text)
    if week:
        target = WEEKDAY_MAP[week.group(1)]
        current = js_weekday(today)
        delta = (target - current + 7) % 7
        return {"date": shift_date(today, 7 if delta == 0 else delta)}

    return None


def _normalize_hour(period: str | None, hour: int, minute: int) -> str | None:
    fixed = hour
    if period in ("下午", "晚上"):
        if fixed < 12:
            fixed += 12
    elif period in ("上午", "早上") and fixed == 12:
        fixed = 0
    if fixed < 0 or fixed > 23 or minute < 0 or minute > 59:
        return None
    return f"{fixed:02d}:{minute:02d}"


def parse_clock_time(text: str) -> str | None:
    colon = rx(r"(上午|早上|中午|下午|晚上)?\s*(\d{1,2}):(\d{2})").search(text)
    if colon:
        return _normalize_hour(colon.group(1), int(colon.group(2)), int(colon.group(3)))
    numeric = rx(r"(上午|早上|中午|下午|晚上)?\s*(\d{1,2})点(半|\d{1,2}分?)?").search(text)
    if numeric:
        third = numeric.group(3)
        if third == "半":
            minute = 30
        elif third:
            minute = int(third.replace("分", ""))
        else:
            minute = 0
        return _normalize_hour(numeric.group(1), int(numeric.group(2)), minute)
    chinese = rx(r"(上午|早上|中午|下午|晚上)?\s*([一二两三四五六七八九十]+)点(半)?").search(text)
    if chinese:
        hour = CN_DIGITS.get(chinese.group(2))
        if hour is not None:
            return _normalize_hour(chinese.group(1), hour, 30 if chinese.group(3) else 0)
    return None


def infer_task_category(text: str) -> str | None:
    if rx(r"工作|科研|项目|周报|汇报|方案|会议|上线|需求|代码|bug|OKR", re.IGNORECASE).search(text):
        return "work"
    if rx(r"学习|阅读|读书|论文|课程|复习|练习|专注|看书|刷题|英语").search(text):
        return "study"
    return None


def parse_task_cycle(text: str) -> str:
    if rx(r"月任务|每月").search(text):
        return "month"
    if rx(r"周任务|每周").search(text):
        return "week"
    return "day"


def detect_mood(text: str) -> str | None:
    if rx(r"开心|高兴|愉快|棒|顺畅|惊喜").search(text):
        return "laugh"
    if rx(r"焦虑|担心|烦躁|紧张|不安|压力").search(text):
        return "worried"
    if rx(r"累|难过|低落|沮丧|疲惫|困|不开心|崩溃|烦").search(text):
        return "frown"
    if rx(r"平静|还行|一般|平淡|安稳|不错").search(text):
        return "meh"
    return None


def parse_habit_command(text: str) -> dict | None:
    water = rx(r"喝水\s*(\d{2,5})\s*(?:毫升|ml)?", re.IGNORECASE).search(text)
    if water:
        return {
            "habitId": "health-water",
            "label": f"喝水 {water.group(1)} 毫升",
            "done": True,
            "waterMl": int(water.group(1)),
        }
    sleep_time = parse_clock_time(text)
    if "早睡" in text:
        return {
            "habitId": "health-sleep",
            "label": f"早睡 {sleep_time}" if sleep_time else "早睡",
            "done": bool(sleep_time),
            "checkedInAt": sleep_time,
        }
    if "早起" in text:
        return {
            "habitId": "health-wake",
            "label": f"早起 {sleep_time}" if sleep_time else "早起",
            "done": bool(sleep_time),
            "checkedInAt": sleep_time,
        }
    weight = rx(r"称重\s*(\d{2,3}(?:\.\d)?)\s*(?:kg|公斤|千克)?", re.IGNORECASE).search(text)
    if weight:
        return {
            "habitId": "health-weigh",
            "label": f"称重 {weight.group(1)} kg",
            "done": True,
            "weightKg": float(weight.group(1)),
        }
    if "泡脚" in text:
        return {"habitId": "health-footbath", "label": "泡脚", "done": True}
    return None


def extract_title(text: str, keywords: str) -> str:
    quoted = rx(r"""[：:「」《》"']\s*([^：:「」《》"']+)""").search(text)
    if quoted:
        return re.sub(r"[。！!]+$", "", quoted.group(1).strip())
    cleaned = rx(keywords).sub("", text)
    cleaned = rx(
        r"^(加个|新增|新建|帮我|请|一条|一个|把|给|明天|后天|今天|"
        r"下周[一二三四五六日天]?|本周|这周|上午|下午|晚上|早上|周[一二三四五六日天])+"
    ).sub("", cleaned)
    cleaned = rx(r"\s+").sub(" ", cleaned).strip()
    return re.sub(r"[。！!]+$", "", cleaned)


def extract_schedule_title(text: str) -> str:
    quoted = rx(r"""[：:「」《》"']\s*([^：:「」《》"']+)""").search(text)
    value = quoted.group(1) if quoted else text
    value = rx(r"(加个|新增|新建|加一条|安排)?日程[：:]?").sub("", value)
    value = rx(r"\b\d{4}-\d{2}-\d{2}\b|\d{1,2}月\d{1,2}[日号]?").sub("", value)
    value = rx(
        r"(上午|早上|中午|下午|晚上)?\s*"
        r"(\d{1,2}[:：]\d{2}|[一二两三四五六七八九十\d]{1,2}点(半|\d{1,2}分?)?)"
    ).sub("", value)
    value = rx(
        r"大后天|后天|明[天日]|今[天日]|昨[天日]|下(?:周|星期)[一二三四五六日天]|"
        r"下周|本周|这周|(?:周|星期)[一二三四五六日天]"
    ).sub("", value)
    value = rx(r"约了|预约|帮我|请|要|有|个|一条|的").sub("", value)
    value = rx(r"\s+").sub(" ", value).strip()
    return re.sub(r"[。！!，,]+$", "", value)


def match_today_complete_all(text: str) -> str | None:
    """识别「今日任务全部完成」「今天学习任务已完成」等批量勾选，返回 study / work / both。"""
    if rx(r"[?？]|什么|多少|几件|哪些|有没有|吗|呢|进度|情况|状态|列表").search(text):
        return None
    if rx(r"(安排|日程|删除|删掉|清空|移除|清掉|[：:]|「|《|\"|这[项个条]|那[项个条]|这个|那个)").search(text):
        return None
    if not rx(r"今[天日]").search(text) or not rx(r"(任务|待办)").search(text):
        return None
    if not rx(
        r"(已完成|完成了|全部完成|都完成|完成掉|做完|勾选上|勾选掉|勾选了|勾选完成|"
        r"勾选|勾上|勾掉|勾了|打勾|标记完成|标为完成|完成)"
    ).search(text):
        return None
    has_study = bool(rx(r"(学习|study)").search(text))
    has_work = bool(rx(r"(工作|work)").search(text))
    if has_study and has_work:
        return "both"
    if has_study:
        return "study"
    if has_work:
        return "work"
    return "both"


def match_complete_task(text: str) -> bool:
    if rx(r"[?？]|什么|多少|几件|哪些|有没有|吗").search(text):
        return False
    return bool(
        rx(
            r"(勾选上|勾选掉|勾选了|勾选完成|勾选\s+\S|勾上|勾掉|勾了|打勾|"
            r"标记完成|标为完成|已完成|完成了|做完|完成掉)"
        ).search(text)
    )


def extract_task_keyword(text: str) -> str:
    value = rx(
        r"(?:今天|今日|明天|当日|本周|这周|下周[一二三四五六日天]?|周[一二三四五六日天]?)?"
        r"(?:任务|待办)(?:中|里)?的?"
    ).sub(" ", text)
    value = rx(
        r"(?:帮我|请|给我|把|将|勾选上|勾选|勾上|勾掉|勾了|打勾|标记完成|标为完成|"
        r"已完成|完成了|做完|完成掉|完成|这[项个条]|那[项个条]|这个|那个)"
    ).sub(" ", value)
    value = rx(r"""[：:「」《》"'，,。！!？?、]""").sub(" ", value)
    return rx(r"\s+").sub(" ", value).strip()


def extract_mentioned_task(text: str) -> str | None:
    match = rx(
        r"^(?:今天|今日|明天|当日|本周|这周|下周[一二三四五六日天]?|周[一二三四五六日天]?)?"
        r"\s*(?:任务|待办)(?:中|里)?(?:[：:]|的)?\s*(.+)$"
    ).search(text)
    if not match:
        return None
    if match_complete_task(text) or rx(r"(加个|新增|新建|添加|约了|预约|开会|删除|删掉)").search(text):
        return None
    return extract_task_keyword(match.group(1)) or None


def match_mentioned_tasks(text: str, items: list) -> list:
    normalized = rx(r"\s+").sub("", text.lower())
    covered: list[tuple[int, int]] = []
    matched: list[tuple[int, object]] = []
    for item in sorted(items, key=lambda entry: len(entry.title), reverse=True):
        needle = rx(r"\s+").sub("", item.title.lower())
        if not needle:
            continue
        start_from = 0
        while start_from <= len(normalized) - len(needle):
            start = normalized.find(needle, start_from)
            if start < 0:
                break
            end = start + len(needle)
            if not any(start >= s and end <= e for s, e in covered):
                covered.append((start, end))
                matched.append((start, item))
                break
            start_from = start + 1
    matched.sort(key=lambda pair: pair[0])
    return [item for _, item in matched]


def parse_ordinal(text: str) -> int | None:
    match = rx(r"第\s*([一二两三四五六七八九十\d]{1,2})\s*[项条个]?").search(text)
    if not match:
        return None
    raw = match.group(1)
    if raw.isdigit():
        return int(raw)
    return CN_ORDINAL.get(raw)


def extract_mentioned_schedule(text: str) -> str | None:
    if not rx(r"(?:今日|今天|明天|当日)?(?:安排|日程)").search(text):
        return None
    if match_complete_task(text) or rx(r"(加个|新增|新建|添加|约了|预约|开会|改到|挪到|删)").search(text):
        return None
    if rx(r"第[一二两三四五六七八九十\d]{1,2}[项条个]").search(text):
        return None
    match = rx(r"(?:今日|今天|明天|当日)?(?:安排|日程)(?:中|里)?(?:[：:]|的)?\s*(.+)$").search(text)
    if not match:
        return None
    keyword = extract_task_keyword(match.group(1))
    keyword = rx(r"^第[一二两三四五六七八九十\d]{1,2}[项条个]\s*").sub("", keyword)
    return keyword or None


def split_clauses(text: str) -> list[str]:
    result: list[str] = []
    for part in rx(r"[；;。！!]|，然后|然后|并且|另外").split(text):
        value = rx(r"^(?:另外|然后|并且|同时)\s*").sub("", part.strip())
        value = re.sub(r"^[，,、\s]+|[，,、\s]+$", "", value)
        if value:
            result.append(value)
    return result


def is_explicit_confirmation(text: str) -> bool:
    return bool(rx(r"^(确认|确定|是的|对|好|同意|确认执行|执行|就这样)[。！!～~\s]*$").search(text.strip()))


def is_explicit_cancel(text: str) -> bool:
    return bool(rx(r"^(取消|不用|不要|算了|不确认)[。！!～~\s]*$").search(text.strip()))


def date_label(date: str, today: str) -> str:
    if date == today:
        return "今天"
    if date == shift_date(today, 1):
        return "明天"
    return date


# ---------------------------------------------------------------------------
# 引擎
# ---------------------------------------------------------------------------


class ChatEngine:
    def __init__(self, session: AsyncSession, user_id: str) -> None:
        self.session = session
        self.user_id = user_id

    # ----- 数据访问 -----

    async def _tasks(self) -> list[Task]:
        return list(
            (
                await self.session.scalars(
                    select(Task)
                    .where(Task.user_id == self.user_id)
                    .order_by(Task.created_at.asc())
                )
            ).all()
        )

    async def _schedules(self) -> list[Schedule]:
        return list(
            (
                await self.session.scalars(
                    select(Schedule)
                    .where(Schedule.user_id == self.user_id)
                    .order_by(Schedule.created_at.asc())
                )
            ).all()
        )

    async def _notes(self) -> list[Note]:
        notes = list(
            (await self.session.scalars(select(Note).where(Note.user_id == self.user_id))).all()
        )
        notes.sort(key=lambda item: (item.pinned, item.created_at), reverse=True)
        return notes

    async def _mood_entries(self) -> list[MoodEntry]:
        return list(
            (await self.session.scalars(select(MoodEntry).where(MoodEntry.user_id == self.user_id))).all()
        )

    async def _check_ins(self) -> list[HabitCheckIn]:
        return list(
            (
                await self.session.scalars(
                    select(HabitCheckIn).where(HabitCheckIn.user_id == self.user_id)
                )
            ).all()
        )

    async def _focus_sessions(self) -> list[FocusSession]:
        return list(
            (
                await self.session.scalars(
                    select(FocusSession).where(FocusSession.user_id == self.user_id)
                )
            ).all()
        )

    async def _automation_tasks(self) -> list[AutomationTask]:
        items = list(
            (
                await self.session.scalars(
                    select(AutomationTask).where(AutomationTask.user_id == self.user_id)
                )
            ).all()
        )
        items.sort(key=lambda item: item.created_at, reverse=True)
        return items

    async def _messages(self, session_id: str) -> list[ChatMessage]:
        return list(
            (
                await self.session.scalars(
                    select(ChatMessage)
                    .where(
                        ChatMessage.user_id == self.user_id,
                        ChatMessage.session_id == session_id,
                    )
                    .order_by(ChatMessage.created_at.asc())
                )
            ).all()
        )

    async def _pending_actions(self) -> list[PendingAction]:
        items = list(
            (
                await self.session.scalars(
                    select(PendingAction).where(PendingAction.user_id == self.user_id)
                )
            ).all()
        )
        items.sort(key=lambda item: item.created_at, reverse=True)
        return items

    # ----- 命令与待确认动作 -----

    def _make_command(self, command_type: str, payload: dict, key_input: str) -> dict:
        now = iso_now()
        return {
            "id": new_id(),
            "type": command_type,
            "payload": payload,
            "trigger": {"type": "immediate"},
            "userId": self.user_id,
            "status": "pending",
            "idempotencyKey": hash_string(f"{self.user_id}:{command_type}:{key_input}"),
            "source": "chat",
            "createdAt": now,
            "updatedAt": now,
        }

    def _pending_action_hash(self, command: dict) -> str:
        return hash_string(
            f"{self.user_id}:{command['idempotencyKey']}:{canonical_json(command['payload'])}"
        )

    def _create_pending_action(self, command: dict, preview: str) -> PendingAction:
        now = utc_now()
        return PendingAction(
            id=new_id(),
            user_id=self.user_id,
            action_hash=self._pending_action_hash(command),
            status="pending",
            command=command,
            preview=preview,
            expires_at=now + timedelta(minutes=10),
            created_at=now,
            updated_at=now,
        )

    # ----- 执行已通过闸门的命令（真正写库） -----

    async def execute_command(self, command: dict) -> dict:
        payload = command.get("payload") or {}
        command_type = command.get("type")
        today = today_key()

        if command_type == "create_task":
            title = str(payload.get("title"))
            category = "work" if payload.get("category") == "work" else "study"
            cycle = payload.get("cycle") if payload.get("cycle") in ("week", "month") else "day"
            focus_date = str(payload["focusDate"]) if payload.get("focusDate") else None
            now = utc_now()
            task = Task(
                id=new_id(),
                user_id=self.user_id,
                title=title,
                status="todo",
                category=category,
                cycle=cycle,
                focus_date=focus_date,
                created_at=now,
                updated_at=now,
            )
            self.session.add(task)
            await self.session.flush()
            detail = None
            if focus_date:
                suffix = "" if cycle == "day" else f" · {'周' if cycle == 'week' else '月'}任务"
                detail = f"{date_label(focus_date, today)}{suffix}"
            return {
                "id": new_id(),
                "type": "create_task",
                "label": f"已新增{'工作' if category == 'work' else '学习'}任务 · {title}",
                "detail": detail,
                "entityType": "task",
                "entityId": task.id,
                "targetPath": "/today",
                "undoable": True,
                "undo": {
                    "entityType": "task",
                    "entityId": task.id,
                    "method": "DELETE",
                    "path": f"/api/tasks/{task.id}",
                },
            }

        if command_type == "done_task":
            task_id = str(payload.get("taskId"))
            task = next((item for item in await self._tasks() if item.id == task_id), None)
            if task is None:
                return {"id": new_id(), "type": "done_task", "label": "任务已不存在，未做改动"}
            prev_date = task.focus_date
            next_date = str(payload["focusDate"]) if payload.get("focusDate") else None
            if next_date:
                task.focus_date = next_date
            else:
                task.status = "done"
            task.updated_at = utc_now()
            await self.session.flush()
            return {
                "id": new_id(),
                "type": "done_task",
                "label": f"{'已改期' if next_date else '已完成'} · {task.title}",
                "detail": f"{prev_date or '未设日期'} → {next_date}" if next_date else None,
                "entityType": "task",
                "entityId": task.id,
                "targetPath": "/today",
                "undoable": True,
                "undo": {
                    "entityType": "task",
                    "entityId": task.id,
                    "method": "PATCH",
                    "path": f"/api/tasks/{task.id}",
                    "body": {"focusDate": prev_date} if next_date else {"status": "todo"},
                },
            }

        if command_type == "create_schedule":
            title = str(payload.get("title"))
            date = str(payload.get("date") or today)
            start_time = str(payload["startTime"]) if payload.get("startTime") else None
            allowed = ("study", "work", "health", "life")
            category = payload.get("category") if payload.get("category") in allowed else None
            now = utc_now()
            item = Schedule(
                id=new_id(),
                user_id=self.user_id,
                title=title,
                date=date,
                start_time=start_time,
                category=category,
                done=False,
                created_at=now,
                updated_at=now,
            )
            self.session.add(item)
            await self.session.flush()
            return {
                "id": new_id(),
                "type": "create_schedule",
                "label": f"已新增日程 · {title}",
                "detail": f"{date_label(date, today)}{' ' + start_time if start_time else ''}",
                "entityType": "schedule",
                "entityId": item.id,
                "targetPath": "/today",
                "undoable": True,
                "undo": {
                    "entityType": "schedule",
                    "entityId": item.id,
                    "method": "DELETE",
                    "path": f"/api/schedules/{item.id}",
                },
            }

        if command_type == "done_schedule":
            schedule_id = str(payload.get("scheduleId"))
            item = next((s for s in await self._schedules() if s.id == schedule_id), None)
            if item is None:
                return {"id": new_id(), "type": "done_schedule", "label": "安排已不存在，未做改动"}
            item.done = True
            item.updated_at = utc_now()
            await self.session.flush()
            return {
                "id": new_id(),
                "type": "done_schedule",
                "label": f"已完成 · {item.title}",
                "detail": date_label(item.date, today),
                "entityType": "schedule",
                "entityId": item.id,
                "targetPath": "/today",
                "undoable": True,
                "undo": {
                    "entityType": "schedule",
                    "entityId": item.id,
                    "method": "PATCH",
                    "path": f"/api/schedules/{item.id}",
                    "body": {"done": False},
                },
            }

        if command_type == "reschedule_schedule":
            schedule_id = str(payload.get("scheduleId"))
            target = str(payload.get("date"))
            item = next((s for s in await self._schedules() if s.id == schedule_id), None)
            if item is None:
                return {"id": new_id(), "type": "reschedule_schedule", "label": "安排已不存在，未做改动"}
            previous_date = item.date
            item.date = target
            item.updated_at = utc_now()
            await self.session.flush()
            return {
                "id": new_id(),
                "type": "reschedule_schedule",
                "label": f"已改期 · {item.title}",
                "detail": f"{previous_date} → {target}",
                "entityType": "schedule",
                "entityId": item.id,
                "targetPath": "/today",
                "undoable": True,
                "undo": {
                    "entityType": "schedule",
                    "entityId": item.id,
                    "method": "PATCH",
                    "path": f"/api/schedules/{item.id}",
                    "body": {"date": previous_date},
                },
            }

        if command_type == "create_note":
            content = str(payload.get("content"))
            now = utc_now()
            note = Note(
                id=new_id(),
                user_id=self.user_id,
                title=None,
                content=content,
                image_url=None,
                tags=[],
                pinned=False,
                created_at=now,
                updated_at=now,
            )
            self.session.add(note)
            await self.session.flush()
            suffix = "…" if len(content) > 28 else ""
            return {
                "id": new_id(),
                "type": "create_note",
                "label": f"已记下灵感 · {content[:28]}{suffix}",
                "entityType": "note",
                "entityId": note.id,
                "targetPath": "/inspiration",
                "undoable": True,
                "undo": {
                    "entityType": "note",
                    "entityId": note.id,
                    "method": "DELETE",
                    "path": f"/api/notes/{note.id}",
                },
            }

        if command_type == "upsert_mood":
            mood = str(payload.get("mood"))
            date = str(payload.get("date") or today)
            existing = next((m for m in await self._mood_entries() if m.date == date), None)
            previous_mood = existing.mood if existing else None
            now = utc_now()
            if existing is None:
                entry = MoodEntry(
                    id=new_id(),
                    user_id=self.user_id,
                    date=date,
                    mood=mood,
                    created_at=now,
                    updated_at=now,
                )
                self.session.add(entry)
            else:
                existing.mood = mood
                existing.updated_at = now
                entry = existing
            await self.session.flush()
            undo = (
                {
                    "entityType": "mood",
                    "entityId": entry.id,
                    "method": "PATCH",
                    "path": f"/api/moods/{date}",
                    "body": {"mood": previous_mood},
                }
                if previous_mood
                else {
                    "entityType": "mood",
                    "entityId": entry.id,
                    "method": "DELETE",
                    "path": f"/api/moods/{date}",
                }
            )
            return {
                "id": new_id(),
                "type": "upsert_mood",
                "label": f"已记录心情 · {MOOD_LABELS.get(mood, mood)}",
                "detail": date_label(date, today),
                "entityType": "mood",
                "entityId": entry.id,
                "targetPath": "/today",
                "undoable": True,
                "undo": undo,
            }

        if command_type == "check_in_habit":
            habit_id = str(payload.get("habitId"))
            date = str(payload.get("date") or today)
            check_ins = await self._check_ins()
            previous = next(
                (c for c in check_ins if c.habit_id == habit_id and c.date == date), None
            )
            now = utc_now()
            checked_in_at = (
                f"{date}T{str(payload['checkedInAt'])[:5]}:00.000Z"
                if payload.get("checkedInAt")
                else (previous.checked_in_at if previous else None)
            )
            if previous is None:
                record = HabitCheckIn(
                    id=new_id(),
                    user_id=self.user_id,
                    habit_id=habit_id,
                    date=date,
                    done=True,
                    created_at=now,
                    updated_at=now,
                )
                self.session.add(record)
            else:
                record = previous
            record.done = True if payload.get("done") is None else bool(payload.get("done"))
            record.water_ml = (
                int(round(float(payload["waterMl"])))
                if "waterMl" in payload
                else (previous.water_ml if previous else None)
            )
            record.weight_kg = (
                float(payload["weightKg"])
                if "weightKg" in payload
                else (previous.weight_kg if previous else None)
            )
            record.checked_in_at = checked_in_at
            record.selected_items = previous.selected_items if previous else None
            record.reason = previous.reason if previous else None
            record.updated_at = now
            await self.session.flush()
            habit_name = HABIT_NAMES.get(habit_id, "习惯")
            if payload.get("waterMl"):
                detail_text = f"{payload['waterMl']} 毫升"
            elif payload.get("weightKg"):
                detail_text = f"{payload['weightKg']} kg"
            elif payload.get("checkedInAt"):
                detail_text = str(payload["checkedInAt"])[:5]
            else:
                detail_text = None
            return {
                "id": new_id(),
                "type": "check_in_habit",
                "label": f"已打卡 · {habit_name}{' ' + detail_text if detail_text else ''}",
                "detail": date_label(date, today),
                "entityType": "habit-check-in",
                "entityId": record.id,
                "targetPath": "/health",
                "undoable": True,
                "undo": {
                    "entityType": "habit-check-in",
                    "entityId": record.id,
                    "method": "DELETE",
                    "path": f"/api/habit-check-ins/{record.id}",
                },
            }

        if command_type == "create_automation":
            name = str(payload.get("name"))
            schedule = str(payload.get("schedule"))
            now = utc_now()
            task = AutomationTask(
                id=new_id(),
                user_id=self.user_id,
                name=name,
                schedule=schedule,
                status="active",
                trigger={"type": "cron", "cron": schedule},
                handler="command",
                config={"commandType": payload.get("commandType")} if payload.get("commandType") else {},
                created_at=now,
                updated_at=now,
            )
            self.session.add(task)
            await self.session.flush()
            return {
                "id": new_id(),
                "type": "create_automation",
                "label": f"已创建自动化 · {name}",
                "detail": f"{schedule} · 由 CowAgent 统一调度",
                "entityType": "automation",
                "entityId": task.id,
                "targetPath": "/automation",
                "undoable": True,
                "undo": {
                    "entityType": "automation",
                    "entityId": task.id,
                    "method": "DELETE",
                    "path": f"/api/automation/{task.id}",
                },
            }

        if command_type == "reschedule_task":
            return await self.execute_command(
                {
                    **command,
                    "type": "done_task",
                    "payload": {
                        "taskId": str(payload.get("taskId")),
                        "focusDate": str(payload.get("focusDate")),
                    },
                }
            )

        return {"id": new_id(), "type": command_type or "unknown", "label": "暂不支持的操作"}

    # ----- 回复构造函数 -----

    @staticmethod
    def _clarification_reply(reason: str, question: str, options: list[dict]) -> dict:
        return {
            "content": question,
            "riskLevel": "L1",
            "clarification": {"reason": reason, "question": question, "options": options},
        }

    @staticmethod
    def _confirm_pending_reply(content: str, pending: PendingAction) -> dict:
        return {
            "content": content,
            "riskLevel": "L2",
            "clarification": {
                "reason": "confirm-pending",
                "question": f"{pending.preview}（原值 → 新值）",
                "pendingActionId": pending.id,
                "options": [
                    {"id": "confirm", "label": "确认执行", "value": "confirm"},
                    {"id": "cancel", "label": "取消", "value": "cancel"},
                ],
            },
            "pendingAction": pending,
        }

    async def _ambiguous_task_reply(self, keyword: str, verb: str, is_schedule: bool = False) -> dict:
        noun = "安排" if is_schedule else "任务"
        if is_schedule:
            matches = [
                item for item in await self._schedules()
                if not item.done and keyword in item.title
            ]
        else:
            matches = [
                task for task in await self._tasks()
                if task.status == "todo" and keyword in task.title
            ]
        if not matches:
            return {
                "content": f"没找到可以{verb}的{('「' + keyword + '」') if keyword else noun}，要我先帮你新增一条吗？",
                "riskLevel": "L1",
            }
        options = []
        for item in matches[:4]:
            if is_schedule:
                label = f"{item.title}（{item.date}）" if getattr(item, "date", None) else item.title
            else:
                label = f"{item.title}（{item.focus_date}）" if getattr(item, "focus_date", None) else item.title
            options.append({"id": item.id, "label": label, "value": item.id})
        return self._clarification_reply(
            "ambiguous-schedule" if is_schedule else "ambiguous-task",
            f"找到 {len(matches)} 条相关{noun}，你说的是哪一条？",
            options,
        )

    async def _blocked_deletion_reply(self, text: str) -> dict:
        tasks = await self._tasks()
        notes = await self._notes()
        matched_tasks = [
            task for task in tasks
            if task.title in text or (len(task.title) >= 2 and task.title[:2] in text)
        ]
        needle = re.sub(r"删除|删掉|清空|灵感|任务", "", text).strip()
        matched_notes = [note for note in notes if needle in note.content]
        targets = [f"「{task.title}」→ 今日页" for task in matched_tasks]
        targets += [f"「{note.content[:18]}」→ 灵感页" for note in matched_notes[:3]]
        guidance = (
            f"我找到了 {len(targets)} 条可能相关的记录：{'；'.join(targets[:3])}。"
            if targets
            else "聊天不开放删除能力，避免误删。"
        )
        return {
            "content": f"{guidance}\n删除与清空请到对应页面手动操作（L3 高风险操作不会在聊天里直接执行）。",
            "riskLevel": "L3",
            "clarification": {
                "reason": "blocked-delete",
                "question": "需要跳转到原页面处理吗？",
                "options": [
                    {"id": "today", "label": "打开今日页", "value": "/today"},
                    {"id": "inspiration", "label": "打开灵感页", "value": "/inspiration"},
                ],
            },
        }

    # ----- 会话上下文 -----

    async def _last_assistant_message(self, session_id: str) -> ChatMessage | None:
        messages = await self._messages(session_id)
        assistants = [item for item in messages if item.role == "assistant"]
        return assistants[-1] if assistants else None

    async def _pending_for_session(self, session_id: str) -> PendingAction | None:
        messages = await self._messages(session_id)
        pending_ids = {item.pending_action_id for item in messages if item.pending_action_id}
        now = utc_now()
        for item in await self._pending_actions():
            expires_at = item.expires_at
            if expires_at.tzinfo is None:
                expires_at = expires_at.replace(tzinfo=timezone.utc)
            if item.status == "pending" and item.id in pending_ids and expires_at > now:
                return item
        return None

    @staticmethod
    def is_pending_expired(pending: PendingAction) -> bool:
        expires_at = pending.expires_at
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        return expires_at <= utc_now()

    async def consume_pending(self, pending: PendingAction) -> dict:
        """L2 确认闸门：校验状态、有效期与 actionHash 后执行，供聊天与 MCP 入口共用。"""
        if pending.status != "pending" or self.is_pending_expired(pending):
            return {"content": "确认信息已失效，请重新发起这次操作。", "riskLevel": "L2"}
        if pending.action_hash != self._pending_action_hash(pending.command):
            return {"content": "确认信息已失效，请重新发起这次操作。", "riskLevel": "L2"}
        pending.status = "confirmed"
        pending.updated_at = utc_now()
        await self.session.flush()
        action = await self.execute_command(pending.command)
        return {"content": "已按确认执行：", "riskLevel": "L2", "actions": [action]}

    # ----- 今日批量勾选 -----

    async def _complete_today_tasks(self, category: str, today: str) -> dict:
        categories = {"study", "work"} if category == "both" else {category}
        label = {
            "both": "今日学习/工作任务",
            "study": "今日学习任务",
            "work": "今日工作任务",
        }[category]
        targets = [
            task
            for task in await self._tasks()
            if task.status == "todo"
            and task.cycle == "day"
            and task.focus_date == today
            and task.category in categories
        ]
        if not targets:
            return {"content": f"{label}已全部完成，无需重复勾选。", "riskLevel": "L0"}
        actions = [
            await self.execute_command(
                self._make_command("done_task", {"taskId": task.id}, f"{task.id}:done")
            )
            for task in targets
        ]
        return {
            "content": f"已勾选完成{label} {len(actions)} 项：",
            "riskLevel": "L1",
            "actions": actions,
        }

    # ----- 回合主入口 -----

    async def run_chat_turn(self, session_id: str, content: str) -> dict:
        text = content.strip()
        today = today_key()
        pending = await self._pending_for_session(session_id)
        last_assistant = await self._last_assistant_message(session_id)
        last_clarification = last_assistant.clarification if last_assistant else None

        # 0. 高风险确认闸门：只有显式确认且 hash/有效期匹配才执行
        if pending:
            if is_explicit_cancel(text):
                pending.status = "canceled"
                pending.updated_at = utc_now()
                await self.session.flush()
                return {"content": "已取消，未做任何改动。"}
            confirmed = is_explicit_confirmation(text)
            if not confirmed and last_clarification:
                if last_clarification.get("pendingActionId") == pending.id:
                    confirmed = any(
                        option.get("value") == "confirm" and text == option.get("label")
                        for option in last_clarification.get("options", [])
                    )
            if confirmed:
                return await self.consume_pending(pending)

        # 1. 澄清/追问的承接（「按第一个」「学习」「某个候选值」）
        if last_clarification and last_clarification.get("options"):
            options = last_clarification["options"]
            chosen = next(
                (o for o in options if o.get("value") == text or o.get("label") == text),
                None,
            )
            if chosen is None and rx(r"^(第一个|第1个|选一|按第一个)$").match(text):
                chosen = options[0]
            if chosen and not last_clarification.get("pendingActionId"):
                return await self._resolve_clarification(
                    last_clarification, chosen["value"], session_id
                )

        # 2. L3 删除 / 批量 / 不可逆：不开放删除工具，只定位条目 + 跳转原页
        if rx(r"(删除|删掉|清空|移除|清掉|全部删)").search(text):
            return await self._blocked_deletion_reply(text)

        clauses = split_clauses(text)
        contents: list[str] = []
        actions: list[dict] = []
        clarification: dict | None = None
        daily_summary: dict | None = None
        pending_action: PendingAction | None = None
        risk_level: str | None = None
        carried: dict | None = None

        for clause in clauses:
            today_category = match_today_complete_all(clause)
            if today_category:
                reply = await self._complete_today_tasks(today_category, today)
                contents.append(reply["content"])
                if reply.get("actions"):
                    actions.extend(reply["actions"])
                if reply.get("riskLevel"):
                    risk_level = reply["riskLevel"] if risk_level is None else max(
                        risk_level, reply["riskLevel"]
                    )
                continue
            mention_task = extract_mentioned_task(clause)
            mention_schedule = extract_mentioned_schedule(clause)
            if mention_task:
                carried = {"entity": "task", "keyword": mention_task}
                continue
            if mention_schedule:
                carried = {"entity": "schedule", "keyword": mention_schedule}
                continue
            expanded = clause
            if match_complete_task(clause) and not extract_task_keyword(clause) and carried:
                expanded = (
                    f"{clause}{' 今日安排 ' if carried['entity'] == 'schedule' else ' '}{carried['keyword']}"
                )
            reply = await self._run_clause(expanded, today)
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
            if reply.get("riskLevel"):
                if risk_level is None or reply["riskLevel"] > risk_level:
                    risk_level = reply["riskLevel"]

            created_task = next(
                (a for a in reply.get("actions", []) if a.get("type") == "create_task" and a.get("entityId")),
                None,
            )
            created_schedule = next(
                (a for a in reply.get("actions", []) if a.get("type") == "create_schedule" and a.get("entityId")),
                None,
            )
            if created_task:
                found = next((t for t in await self._tasks() if t.id == created_task["entityId"]), None)
                if found:
                    carried = {"entity": "task", "keyword": found.title}
            elif created_schedule:
                found = next(
                    (s for s in await self._schedules() if s.id == created_schedule["entityId"]),
                    None,
                )
                if found:
                    carried = {"entity": "schedule", "keyword": found.title}
            elif match_complete_task(expanded):
                keyword = extract_task_keyword(expanded)
                if keyword:
                    carried = {
                        "entity": "schedule" if rx(r"(安排|日程)").search(expanded) else "task",
                        "keyword": keyword,
                    }

        if pending_action is not None:
            self.session.add(pending_action)
            await self.session.flush()

        return {
            "content": "\n".join(contents)
            or "我没太理解这句话，可以换个说法，或点下面的快捷指令试试。",
            "riskLevel": risk_level,
            "actions": actions or None,
            "clarification": clarification,
            "dailySummary": daily_summary,
            "pendingAction": pending_action,
        }

    async def _resolve_clarification(
        self, clarification: dict, value: str, session_id: str
    ) -> dict:
        messages = await self._messages(session_id)
        user_contents = [item.content for item in messages if item.role == "user"]
        original = user_contents[-2] if len(user_contents) >= 2 else (user_contents[-1] if user_contents else "")
        today = today_key()
        reason = clarification.get("reason")

        if reason == "ambiguous-task":
            task = next((t for t in await self._tasks() if t.id == value), None)
            if task is None:
                return {"content": "这条任务已经不存在了。"}
            action = await self.execute_command(
                self._make_command("done_task", {"taskId": task.id}, f"{task.id}:done")
            )
            return {"content": "已按你选中的条目执行：", "riskLevel": "L1", "actions": [action]}

        if reason == "ambiguous-schedule":
            schedule = next((s for s in await self._schedules() if s.id == value), None)
            if schedule is None:
                return {"content": "这条安排已经不存在了。"}
            action = await self.execute_command(
                self._make_command("done_schedule", {"scheduleId": schedule.id}, f"{schedule.id}:done")
            )
            return {"content": "已按你选中的安排执行：", "riskLevel": "L1", "actions": [action]}

        if reason == "missing-category":
            parsed_date = parse_target_date(original, today)
            title = extract_title(original, r"任务|加个|新增|新建|添加")
            cycle = parse_task_cycle(original)
            action = await self.execute_command(
                self._make_command(
                    "create_task",
                    {
                        "title": title,
                        "category": "work" if value == "work" else "study",
                        "cycle": cycle,
                        "focusDate": parsed_date["date"] if parsed_date else today,
                    },
                    f"{title}:{value}",
                )
            )
            return {"content": "已按你选中的分类执行：", "riskLevel": "L1", "actions": [action]}

        if reason == "ambiguous-date":
            return await self._run_clause(f"{original} {value}", today)

        return {"content": "请重新说明一下你的意思。"}

    # ----- 单句解析 -----

    async def _run_clause(self, clause: str, today: str) -> dict:
        text = clause.strip()
        parsed_date = parse_target_date(text, today)

        # 自动化定义（聊天是输入面，CowAgent 负责定时触发；先于当日日报预览判定）
        if (
            rx(r"(每天|每周[一二三四五六日天]?|每月\d+[日号]?|定时)").search(text)
            and rx(r"建|创建|推|整理|提醒|自动").search(text)
            and not rx(r"有哪些|列出").search(text)
        ):
            schedule_match = rx(
                r"(每天|每周[一二三四五六日天]?|每月\d+[日号]?)"
                r"(\s*(?:上午|下午|晚上|早上|中午)?\s*\d{1,2}[:：点]\d{0,2})?"
            ).search(text)
            schedule = (
                rx(r"\s+").sub(" ", schedule_match.group(0)) if schedule_match else "手动触发"
            )
            name = rx(r"^(帮我|请|给我)?").sub("", text, count=1)[:28]
            command_type = "get_daily_summary" if rx(r"推|日报|小结").search(text) else "create_task"
            action = await self.execute_command(
                self._make_command(
                    "create_automation",
                    {"name": name, "schedule": schedule, "commandType": command_type},
                    f"{name}:{schedule}",
                )
            )
            return {
                "content": "已按统一 Command 模型记下自动化定义（暂不自建 cron，由 CowAgent 调度）：",
                "riskLevel": "L1",
                "actions": [action],
            }

        # L0 日报 / 推送预览
        if rx(r"日报|今日小结|今天小结|推送今日|推送到微信|推到微信|今天推送").search(text):
            date = parsed_date["date"] if parsed_date else today
            summary = await summarize_day(self.session, self.user_id, date)
            push_hint = (
                "\n（阶段 1 为预览 + 模拟发送，微信推送由后期 CowAgent 负责）"
                if rx(r"推送|推到微信").search(text)
                else ""
            )
            return {
                "content": format_daily_summary_text(summary) + push_hint,
                "riskLevel": "L0",
                "dailySummary": summary,
            }

        # L0 只读查询
        read_reply = await self._run_read_only(
            text, today, parsed_date["date"] if parsed_date else today
        )
        if read_reply:
            return read_reply

        # L1 记灵感
        if rx(r"记个灵感|记条灵感|记一下|记个想法|灵感[：:]").search(text):
            note_content = extract_title(text, r"记个灵感|记条灵感|记一下|记个想法|灵感[：:]|帮我|请")
            if not note_content:
                return self._clarification_reply("missing-note", "想记点什么？把内容发给我就行。", [])
            action = await self.execute_command(
                self._make_command(
                    "create_note",
                    {"content": note_content},
                    f"{note_content}:{int(time.time() * 1000)}",
                )
            )
            return {
                "content": "已存进灵感（与今日页便签、灵感页同源）：",
                "riskLevel": "L1",
                "actions": [action],
            }

        # L1 新增日程
        if (
            not match_complete_task(text)
            and not rx(r"(改到|挪到|推迟到|顺延到)").search(text)
            and (
                (
                    rx(r"日程|约了|预约|开会|见面").search(text)
                    or rx(r"安排.*\d").search(text)
                    or rx(r"加个安排|加一条安排").search(text)
                )
                and not rx(r"任务").search(text)
            )
        ):
            title = extract_schedule_title(text)
            if not title:
                return self._clarification_reply(
                    "missing-schedule", "日程标题是什么？比如「下午三点约了牙医」。", []
                )
            clock = parse_clock_time(text)
            date = parsed_date["date"] if parsed_date else today
            action = await self.execute_command(
                self._make_command(
                    "create_schedule",
                    {"title": title, "date": date, "startTime": clock},
                    f"{title}:{date}:{clock or ''}",
                )
            )
            return {"content": "已加入今日安排：", "riskLevel": "L1", "actions": [action]}

        # L1 健康打卡
        habit = parse_habit_command(text)
        if habit and not rx(r"任务|日程").search(text):
            if not habit.get("done") and not habit.get("checkedInAt"):
                return self._clarification_reply(
                    "missing-habit-time",
                    f"「{habit['label']}」几点打卡？比如「早睡 23:20」。",
                    [],
                )
            payload: dict = {
                "habitId": habit["habitId"],
                "date": parsed_date["date"] if parsed_date else today,
                "done": habit["done"],
            }
            if habit.get("waterMl") is not None:
                payload["waterMl"] = habit["waterMl"]
            if habit.get("weightKg") is not None:
                payload["weightKg"] = habit["weightKg"]
            if habit.get("checkedInAt"):
                payload["checkedInAt"] = habit["checkedInAt"]
            action = await self.execute_command(
                self._make_command(
                    "check_in_habit",
                    payload,
                    f"{habit['habitId']}:{payload['date']}:{int(time.time() * 1000)}",
                )
            )
            return {"content": "已记录健康打卡：", "riskLevel": "L1", "actions": [action]}

        # L2 覆盖历史：改期 / 覆盖当天心情
        reschedule = rx(r"(?:把)?(.+?)(?:改到|挪到|推迟到|顺延到)(.+)").search(text)
        if reschedule:
            target_parsed = parse_target_date(reschedule.group(2), today)
            target = target_parsed["date"] if target_parsed else None
            if not target:
                return self._clarification_reply(
                    "ambiguous-date", "想改到哪一天？比如「明天」或「12 月 25 日」。", []
                )
            if rx(r"(安排|日程)").search(text):
                day_schedules = [
                    item for item in await self._schedules() if item.date == today
                ]
                ordinal = parse_ordinal(text)
                by_ordinal = (
                    [day_schedules[ordinal - 1]]
                    if ordinal is not None and 1 <= ordinal <= len(day_schedules)
                    else []
                )
                keyword = rx(
                    r"任务|安排|日程|第[一二两三四五六七八九十\d]{1,2}[项条个]|中|里|那条|这个|的"
                ).sub("", reschedule.group(1)).strip()
                matches = by_ordinal or match_mentioned_tasks(
                    reschedule.group(1), await self._schedules()
                )
                if len(matches) != 1:
                    return await self._ambiguous_task_reply(
                        keyword or reschedule.group(1), "改期", True
                    )
                schedule = matches[0]
                command = self._make_command(
                    "reschedule_schedule",
                    {"scheduleId": schedule.id, "date": target},
                    f"{schedule.id}:{target}",
                )
                pending_action = self._create_pending_action(
                    command, f"{schedule.title}：{schedule.date} → {target}"
                )
                return self._confirm_pending_reply(
                    f"你要把安排「{schedule.title}」从 {schedule.date} 改到 {target}。这是修改已有记录，请确认：",
                    pending_action,
                )
            keyword = rx(r"任务|那条|这个|的").sub("", reschedule.group(1)).strip()
            matches = [
                task for task in await self._tasks()
                if keyword and keyword in task.title
            ]
            if len(matches) != 1:
                return await self._ambiguous_task_reply(
                    keyword or reschedule.group(1), "改期"
                )
            task = matches[0]
            command = self._make_command(
                "reschedule_task",
                {"taskId": task.id, "focusDate": target},
                f"{task.id}:{target}",
            )
            pending_action = self._create_pending_action(
                command,
                f"{task.title}：{task.focus_date or '未设日期'} → {target}",
            )
            return self._confirm_pending_reply(
                f"你要把「{task.title}」从 {task.focus_date or '未设日期'} 改到 {target}。这是修改已有记录，请确认：",
                pending_action,
            )

        mood = detect_mood(text)
        if mood and not rx(r"任务|日程|灵感").search(text):
            date = parsed_date["date"] if parsed_date else today
            existing = next(
                (m for m in await self._mood_entries() if m.date == date), None
            )
            if existing and existing.mood != mood:
                command = self._make_command(
                    "upsert_mood", {"mood": mood, "date": date}, f"{date}:{mood}"
                )
                pending_action = self._create_pending_action(
                    command,
                    f"心情（{date}）：{MOOD_LABELS[existing.mood]} → {MOOD_LABELS[mood]}",
                )
                return self._confirm_pending_reply(
                    f"{date} 的心情已经记过「{MOOD_LABELS[existing.mood]}」，"
                    f"改为「{MOOD_LABELS[mood]}」会覆盖历史记录，请确认：",
                    pending_action,
                )
            if existing and existing.mood == mood:
                return {
                    "content": f"{date} 已经是「{MOOD_LABELS[mood]}」了，无需重复记录。",
                    "riskLevel": "L0",
                }
            action = await self.execute_command(
                self._make_command("upsert_mood", {"mood": mood, "date": date}, f"{date}:{mood}")
            )
            return {"content": "已记录今天的心情：", "riskLevel": "L1", "actions": [action]}

        # L1 勾选完成（任务与今日安排同款操作，支持一次勾选多条 / 按序号定位）
        if match_complete_task(text):
            if rx(r"(安排|日程)").search(text):
                all_schedules = await self._schedules()
                undone = [item for item in all_schedules if not item.done]
                day_schedules = [item for item in all_schedules if item.date == today]
                ordinal = parse_ordinal(text)
                by_ordinal = (
                    [day_schedules[ordinal - 1]]
                    if ordinal is not None and 1 <= ordinal <= len(day_schedules)
                    else []
                )
                mentioned = [
                    item
                    for item in (
                        by_ordinal or match_mentioned_tasks(text, undone)
                    )
                    if not item.done
                ]
                if mentioned:
                    actions = [
                        await self.execute_command(
                            self._make_command(
                                "done_schedule", {"scheduleId": item.id}, f"{item.id}:done"
                            )
                        )
                        for item in mentioned
                    ]
                    return {
                        "content": (
                            f"已勾选完成 {len(actions)} 项安排："
                            if len(actions) > 1
                            else "已勾选完成安排："
                        ),
                        "riskLevel": "L1",
                        "actions": actions,
                    }
                mentioned_done = match_mentioned_tasks(text, all_schedules)
                if mentioned_done:
                    titles = "」「".join(item.title for item in mentioned_done)
                    return {
                        "content": f"「{titles}」已经完成，无需重复勾选。",
                        "riskLevel": "L0",
                    }
                keyword = extract_task_keyword(text)
                needle = rx(r"\s+").sub("", keyword.lower())
                candidates = [
                    item
                    for item in undone
                    if item.date == today
                    and (
                        not needle
                        or needle in rx(r"\s+").sub("", item.title.lower())
                        or (
                            len(rx(r"\s+").sub("", item.title.lower())) >= 2
                            and rx(r"\s+").sub("", item.title.lower()) in needle
                        )
                    )
                ]
                if len(candidates) != 1:
                    return await self._ambiguous_task_reply(keyword, "勾选", True)
                action = await self.execute_command(
                    self._make_command(
                        "done_schedule", {"scheduleId": candidates[0].id}, f"{candidates[0].id}:done"
                    )
                )
                return {"content": "已勾选完成安排：", "riskLevel": "L1", "actions": [action]}

            keyword = extract_task_keyword(text)
            all_tasks = await self._tasks()
            todo_tasks = [task for task in all_tasks if task.status == "todo"]
            mentioned = match_mentioned_tasks(text, todo_tasks)
            if mentioned:
                actions = [
                    await self.execute_command(
                        self._make_command("done_task", {"taskId": task.id}, f"{task.id}:done")
                    )
                    for task in mentioned
                ]
                return {
                    "content": (
                        f"已勾选完成 {len(actions)} 项：" if len(actions) > 1 else "已勾选完成："
                    ),
                    "riskLevel": "L1",
                    "actions": actions,
                }
            mentioned_done = match_mentioned_tasks(text, all_tasks)
            if mentioned_done:
                titles = "」「".join(task.title for task in mentioned_done)
                return {
                    "content": f"「{titles}」已经完成，无需重复勾选。",
                    "riskLevel": "L0",
                }
            needle = rx(r"\s+").sub("", keyword.lower())
            candidates = [
                task
                for task in todo_tasks
                if not needle
                or needle in rx(r"\s+").sub("", task.title.lower())
                or (
                    len(rx(r"\s+").sub("", task.title.lower())) >= 2
                    and rx(r"\s+").sub("", task.title.lower()) in needle
                )
            ]
            if len(candidates) != 1:
                return await self._ambiguous_task_reply(keyword, "勾选")
            action = await self.execute_command(
                self._make_command(
                    "done_task", {"taskId": candidates[0].id}, f"{candidates[0].id}:done"
                )
            )
            return {"content": "已勾选完成：", "riskLevel": "L1", "actions": [action]}

        # L1 新增任务（「今日安排第 N 项：」是定位查询，不当作新增任务）
        if (
            rx(r"(加个|新增|新建|添加|加一条)").search(text)
            and not rx(
                r"(?:今日|今天|明天|当日)?(?:安排|日程)(?:中|里)?"
                r"(?:第[一二两三四五六七八九十\d]{1,2}[项条个])?[：:]"
            ).search(text)
            and (
                rx(r"任务|：|:|《|「").search(text)
                or infer_task_category(text)
            )
        ):
            title = extract_title(text, r"加个|新增|新建|添加|加一条|安排|任务[：:]?")
            if not title:
                return self._clarification_reply(
                    "missing-task", "任务内容是什么？比如「加个工作任务：明天交周报」。", []
                )
            category = infer_task_category(f"{text} {title}")
            if not category:
                return self._clarification_reply(
                    "missing-category",
                    f"「{title}」算学习还是工作？先选一个分类，我再帮你记下。",
                    [
                        {"id": "study", "label": "学习", "value": "study"},
                        {"id": "work", "label": "工作", "value": "work"},
                    ],
                )
            if parsed_date and parsed_date.get("ambiguous"):
                return self._clarification_reply(
                    "ambiguous-date",
                    parsed_date["ambiguous"],
                    [
                        {"id": "monday", "label": "下周一", "value": parsed_date["date"]},
                        {
                            "id": "sunday",
                            "label": "下周日",
                            "value": shift_date(parsed_date["date"], 6),
                        },
                    ],
                )
            focus_date = parsed_date["date"] if parsed_date else today
            action = await self.execute_command(
                self._make_command(
                    "create_task",
                    {
                        "title": title,
                        "category": category,
                        "cycle": parse_task_cycle(text),
                        "focusDate": focus_date,
                    },
                    f"{title}:{category}:{focus_date}",
                )
            )
            return {"content": "已加入任务：", "riskLevel": "L1", "actions": [action]}

        return {
            "content": (
                "我可以帮你查当日小结 / 专注时长 / 待办 / 日程，也可以新增任务与日程、"
                "记灵感、记录心情和健康打卡。删除与覆盖历史不会在聊天里直接执行。"
            ),
            "riskLevel": "L0",
        }

    # ----- L0 只读查询 -----

    async def _run_read_only(self, text: str, today: str, date: str) -> dict | None:
        if rx(r"今天做了什么|今天完成了什么|完成了什么|完成了哪些|做了什么|总结一下今天|完成情况|今天怎么样").search(text):
            summary = await summarize_day(self.session, self.user_id, date)
            return {
                "content": format_daily_summary_text(summary),
                "riskLevel": "L0",
                "dailySummary": summary,
            }

        if rx(r"专注|番茄").search(text) and rx(r"多久|多少|时长|统计|周|月").search(text):
            period = (
                "month" if rx(r"本月|这个月").search(text)
                else "week" if rx(r"这周|本周|一周").search(text)
                else "day"
            )
            from_date, to_date = period_range(date, period)
            done = [
                item for item in await self._focus_sessions()
                if item.status == "completed" and from_date <= item.date <= to_date
            ]
            minutes = sum(item.minutes for item in done)
            return {
                "content": (
                    f"{from_date} ~ {to_date} 共完成 {len(done)} 个番茄，"
                    f"专注 {format_focus_minutes(minutes)}。"
                ),
                "riskLevel": "L0",
            }

        if rx(r"还剩几件|还剩.*任务|待办|没完成|未完成").search(text):
            todos = [
                task for task in await self._tasks()
                if task.status == "todo" and task.cycle == "day" and task.focus_date == date
            ]
            if todos:
                lines = "\n".join(
                    f"· {'工作' if task.category == 'work' else '学习'} · {task.title}"
                    for task in todos
                )
                content = f"{date_label(date, today)}还有 {len(todos)} 件待办：\n{lines}"
            else:
                content = f"{date_label(date, today)}没有未完成的日任务。"
            return {"content": content, "riskLevel": "L0"}

        if (
            rx(r"安排|日程").search(text)
            and rx(r"什么|哪些|看看|查|有|第[一二两三四五六七八九十\d]{1,2}[项条个]|[：:]").search(text)
            and not rx(r"(加个|新增|新建|添加|改到|挪到|推迟到|顺延到|删|勾|完成|做完)").search(text)
        ):
            items = [item for item in await self._schedules() if item.date == date]
            if items:
                lines = "\n".join(
                    f"· {index + 1}. {item.start_time or '全天'} {item.title}"
                    f"{'（已完成）' if item.done else ''}"
                    for index, item in enumerate(items)
                )
                content = (
                    f"{date_label(date, today)}有 {len(items)} 条安排：\n{lines}\n"
                    "可以说「把第 1 项勾了」来标记完成。"
                )
            else:
                content = f"{date_label(date, today)}暂无安排。"
            return {"content": content, "riskLevel": "L0"}

        if rx(r"自动化").search(text) and rx(r"有哪些|列出|看看|查").search(text):
            items = await self._automation_tasks()
            if items:
                lines = "\n".join(f"· {item.name}（{item.schedule}）" for item in items)
                content = f"已定义 {len(items)} 条自动化：\n{lines}"
            else:
                content = "目前还没有自动化任务定义。"
            return {"content": content, "riskLevel": "L0"}

        if rx(r"灵感").search(text) and rx(r"多少|几条|查|看看|有哪些").search(text):
            notes = await self._notes()
            latest = notes[0].content[:40] if notes else "暂无"
            return {
                "content": f"灵感页共 {len(notes)} 条记录，最新一条：{latest}。",
                "riskLevel": "L0",
            }

        return None


async def run_chat_turn(
    session: AsyncSession, user_id: str, session_id: str, content: str
) -> dict:
    return await ChatEngine(session, user_id).run_chat_turn(session_id, content)
