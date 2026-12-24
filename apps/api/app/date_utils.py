"""与前端 apps/web/src/lib/date.ts 口径一致的日期工具（按 Asia/Shanghai 本地日界）。"""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

LOCAL_TZ = ZoneInfo("Asia/Shanghai")


def local_now() -> datetime:
    return datetime.now(LOCAL_TZ)


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def new_id() -> str:
    import uuid

    return str(uuid.uuid4())


def parse_day_key(key: str) -> date:
    year, month, day = (int(part) for part in key.split("-"))
    return date(year, month, day)


def format_date(value: datetime | str) -> str:
    if isinstance(value, str):
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        return parsed.astimezone(LOCAL_TZ).date().isoformat()
    return value.astimezone(LOCAL_TZ).date().isoformat() if value.tzinfo else value.date().isoformat()


def today_key() -> str:
    return local_now().date().isoformat()


def shift_date(date_key: str, days: int) -> str:
    """YYYY-MM-DD 前后偏移若干自然日，与前端 lib/date.ts:shiftDate 一致。"""
    return (parse_day_key(date_key) + timedelta(days=days)).isoformat()


def parse_aware(value: str, naive_tz: ZoneInfo = LOCAL_TZ) -> datetime | None:
    """解析 ISO 时间串；无时区的按本地时区处理，与 JS new Date() 行为一致。"""
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except (ValueError, AttributeError):
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=naive_tz)
    return parsed


def format_time(value: datetime) -> str:
    """把 aware datetime 转为 Asia/Shanghai 的 HH:mm，与前端 lib/date.ts:formatTime 一致。"""
    local = value.astimezone(LOCAL_TZ) if value.tzinfo else value
    return f"{local.hour:02d}:{local.minute:02d}"


def period_range(anchor: str, period: str) -> tuple[str, str]:
    base = parse_day_key(anchor)
    if period == "day":
        return anchor, anchor
    if period == "week":
        monday = base - timedelta(days=base.weekday())
        return monday.isoformat(), (monday + timedelta(days=6)).isoformat()
    if period == "year":
        return f"{base.year}-01-01", f"{base.year}-12-31"
    first = base.replace(day=1)
    if first.month == 12:
        last = date(first.year, 12, 31)
    else:
        last = date(first.year, first.month + 1, 1) - timedelta(days=1)
    return first.isoformat(), last.isoformat()


def week_start_key(value: datetime | None = None) -> str:
    base = (value or local_now()).date()
    return (base - timedelta(days=base.weekday())).isoformat()


def streak_days(dates: list[str], anchor: str) -> int:
    present = set(dates)
    if anchor not in present:
        return 0
    count = 0
    cursor = parse_day_key(anchor)
    while cursor.isoformat() in present:
        count += 1
        cursor -= timedelta(days=1)
    return count


def derive_check_in_slots(start_times: list[str]) -> dict[str, bool]:
    slots = {"morning": False, "afternoon": False, "evening": False}
    for iso in start_times:
        try:
            hour = datetime.fromisoformat(iso.replace("Z", "+00:00")).astimezone(LOCAL_TZ).hour
        except ValueError:
            continue
        if 6 <= hour < 12:
            slots["morning"] = True
        elif 12 <= hour < 18:
            slots["afternoon"] = True
        else:
            slots["evening"] = True
    return slots
