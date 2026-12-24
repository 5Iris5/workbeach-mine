"""当日只读聚合：与前端 apps/web/src/features/chat/daily-summary.ts 同源口径。

供 GET /api/review/daily 与聊天日报卡共用，不写库。
"""

from __future__ import annotations

from datetime import date as date_cls, timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.date_utils import (
    LOCAL_TZ,
    format_date,
    format_time,
    parse_aware,
    parse_day_key,
    shift_date,
)
from app.holidays import holiday_on_date
from app.models import (
    Anniversary,
    FocusSession,
    HabitCheckIn,
    HealthGoal,
    MoodEntry,
    Note,
    Schedule,
    Task,
)

MOOD_LABELS: dict[str, str] = {
    "laugh": "开心",
    "meh": "平静",
    "frown": "难过",
    "worried": "焦虑",
}

HEALTH_TOTAL = 8


def _sleep_day_key(iso: str) -> str:
    """以中午 12:00 为日界，把打卡时刻归到所属「睡眠日」。"""
    parsed = parse_aware(iso)
    if parsed is None:
        return ""
    local = parsed.astimezone(LOCAL_TZ)
    day = local.date()
    if local.hour >= 12:
        day = day + timedelta(days=1)
    return day.isoformat()


def _summarize_sleep(check_ins: list[HabitCheckIn], date: str) -> dict:
    def latest_at(habit_id: str) -> str | None:
        candidates = [
            item
            for item in check_ins
            if item.habit_id == habit_id
            and item.checked_in_at
            and _sleep_day_key(item.checked_in_at) == date
        ]
        candidates.sort(key=lambda item: item.checked_in_at or "", reverse=True)
        return candidates[0].checked_in_at if candidates else None

    sleep_at = latest_at("health-sleep")
    wake_at = latest_at("health-wake")
    parts = [
        {
            "label": "早睡",
            "time": format_time(parse_aware(sleep_at)) if sleep_at and parse_aware(sleep_at) else None,
        },
        {
            "label": "早起",
            "time": format_time(parse_aware(wake_at)) if wake_at and parse_aware(wake_at) else None,
        },
    ]
    if not sleep_at and not wake_at:
        return {"mode": "none", "parts": parts, "text": "未记录"}
    if sleep_at and wake_at:
        sleep_dt = parse_aware(sleep_at)
        wake_dt = parse_aware(wake_at)
        if sleep_dt and wake_dt:
            diff = (wake_dt - sleep_dt).total_seconds()
            if 0 < diff <= 24 * 3600:
                hours = round(diff / 3600 * 10) / 10
                return {
                    "mode": "duration",
                    "hours": hours,
                    "parts": parts,
                    "text": format_sleep_hours(hours),
                }
    return {
        "mode": "partial",
        "parts": parts,
        "text": " · ".join(
            f"{part['label']} {part['time'] or '未记录'}" for part in parts
        ),
    }


def format_sleep_hours(hours: float) -> str:
    return f"{int(hours)}h" if float(hours).is_integer() else f"{hours:.1f}h"


def _minutes_since_noon(hours: int, minutes: int) -> int:
    return (hours * 60 + minutes + 720) % 1440


def _is_check_in_before_target(iso: str, target_time: str) -> bool:
    parsed = parse_aware(iso)
    if parsed is None:
        return False
    try:
        target_hours, target_minutes = (int(part) for part in target_time.split(":"))
    except (ValueError, AttributeError):
        return False
    local = parsed.astimezone(LOCAL_TZ)
    target_total = target_hours * 60 + target_minutes
    if target_total >= 720:
        return _minutes_since_noon(local.hour, local.minute) < _minutes_since_noon(
            target_hours, target_minutes
        )
    return local.hour * 60 + local.minute < target_total


def _card_done(habit_id: str, item: HabitCheckIn | None, goal: HealthGoal) -> bool:
    """与前端 features/health/logic.ts:evaluateTodayCards 的 done 判定一致。"""
    if habit_id in ("health-sleep", "health-wake"):
        if item is None or not item.checked_in_at:
            return False
        target = goal.sleep_time if habit_id == "health-sleep" else goal.wake_time
        return _is_check_in_before_target(item.checked_in_at, target)
    if habit_id == "health-water":
        return (
            item is not None
            and item.water_ml is not None
            and item.water_ml >= goal.water_target_ml
        )
    if habit_id in ("health-skincare", "health-cooking"):
        return bool(item and item.selected_items)
    if habit_id == "health-footbath":
        return bool(item and item.done)
    if habit_id == "health-weigh":
        return item is not None and item.weight_kg is not None
    if habit_id == "health-exercise":
        # 运动卡现已开放弹窗打卡，填写后计入完成
        return bool(item and item.done)
    return False


def _anniversaries_on_date(items: list[Anniversary], date: str) -> list[str]:
    year = parse_day_key(date).year
    titles: list[str] = []
    for item in items:
        if item.repeat_yearly:
            month, day = parse_day_key(item.date).month, parse_day_key(item.date).day
            if month == 12:
                last_day = 31
            else:
                last_day = (date_cls(year, month + 1, 1) - timedelta(days=1)).day
            occurrence = date_cls(year, month, min(day, last_day)).isoformat()
        else:
            occurrence = item.date
        if occurrence == date:
            titles.append(item.title)
    return titles


async def summarize_day(session: AsyncSession, user_id: str, date: str) -> dict:
    tasks = list(
        (
            await session.scalars(
                select(Task).where(
                    Task.user_id == user_id,
                    Task.focus_date == date,
                    Task.cycle == "day",
                    Task.category.in_(["study", "work"]),
                )
            )
        ).all()
    )
    schedules = list(
        (
            await session.scalars(
                select(Schedule).where(
                    Schedule.user_id == user_id, Schedule.date == date
                )
            )
        ).all()
    )
    mood_entry = await session.scalar(
        select(MoodEntry).where(MoodEntry.user_id == user_id, MoodEntry.date == date)
    )
    # 早睡打卡常在前一晚、早起在当天早上，跨日凑出一对
    check_ins = list(
        (
            await session.scalars(
                select(HabitCheckIn).where(
                    HabitCheckIn.user_id == user_id,
                    HabitCheckIn.date >= shift_date(date, -1),
                    HabitCheckIn.date <= date,
                )
            )
        ).all()
    )
    sleep = _summarize_sleep(check_ins, date)
    goal = await session.scalar(
        select(HealthGoal).where(HealthGoal.user_id == user_id).limit(1)
    )
    day_check_ins = {
        item.habit_id: item for item in check_ins if item.date == date
    }
    habit_ids = [
        "health-sleep", "health-wake", "health-water", "health-skincare",
        "health-footbath", "health-weigh", "health-exercise", "health-cooking",
    ]
    health_done = (
        sum(1 for habit_id in habit_ids if _card_done(habit_id, day_check_ins.get(habit_id), goal))
        if goal
        else 0
    )
    focus_sessions = list(
        (
            await session.scalars(
                select(FocusSession).where(
                    FocusSession.user_id == user_id,
                    FocusSession.date == date,
                    FocusSession.status == "completed",
                )
            )
        ).all()
    )
    notes = list(
        (await session.scalars(select(Note).where(Note.user_id == user_id))).all()
    )
    note_count = sum(1 for note in notes if format_date(note.created_at) == date)
    holiday = holiday_on_date(date)
    anniversaries = list(
        (
            await session.scalars(
                select(Anniversary).where(Anniversary.user_id == user_id)
            )
        ).all()
    )
    summary: dict = {
        "date": date,
        "mood": mood_entry.mood if mood_entry else None,
        "sleep": {
            "mode": sleep["mode"],
            "text": sleep["text"],
        },
        "tasksDone": sum(1 for task in tasks if task.status == "done"),
        "tasksTotal": len(tasks),
        "scheduleCount": len(schedules),
        "healthDone": health_done,
        "healthTotal": HEALTH_TOTAL,
        "focusMinutes": sum(item.minutes for item in focus_sessions),
        "noteCount": note_count,
        "holidayName": holiday["name"] if holiday else None,
        "anniversaryTitles": _anniversaries_on_date(anniversaries, date),
    }
    if "hours" in sleep:
        summary["sleep"]["hours"] = sleep["hours"]
    return summary


def format_focus_minutes(minutes: int) -> str:
    if not minutes:
        return "0m"
    hours = minutes // 60
    rest = minutes % 60
    return f"{hours}h {rest}m" if hours else f"{rest}m"


def format_daily_summary_text(summary: dict) -> str:
    mood_value = summary.get("mood")
    mood = MOOD_LABELS.get(mood_value, "未记录") if mood_value else "未记录"
    lines = [
        f"{summary['date']} 当日小结",
        f"· 心情：{mood} · 睡眠：{summary['sleep']['text']}",
        f"· 学习 / 工作任务：{summary['tasksDone']} / {summary['tasksTotal']} 完成",
        f"· 当日安排：{summary['scheduleCount']} 条",
        f"· 健康打卡：{summary['healthDone']} / {summary['healthTotal']}",
        f"· 专注时长：{format_focus_minutes(summary['focusMinutes'])}",
        f"· 新增灵感：{summary['noteCount']} 条",
    ]
    if summary.get("holidayName") or summary.get("anniversaryTitles"):
        specials = [item for item in [summary.get("holidayName"), *summary.get("anniversaryTitles", [])] if item]
        lines.append(f"· 特殊日子：{' · '.join(specials)}")
    return "\n".join(lines)
