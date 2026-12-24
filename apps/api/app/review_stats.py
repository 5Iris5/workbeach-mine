"""统计复盘只读聚合：与 app/daily_summary.py 同口径，不写库。

所有区间计算、环比、达成率均由服务端权威计算，前端只做展示。
"""

from __future__ import annotations

from collections import Counter, defaultdict
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.daily_summary import HEALTH_TOTAL, _card_done, _summarize_sleep, format_date
from app.date_utils import (
    LOCAL_TZ,
    parse_aware,
    parse_day_key,
    period_range,
    shift_date,
    streak_days,
    today_key,
)
from app.models import (
    AnnualGoal,
    FocusSession,
    HabitCheckIn,
    HealthGoal,
    MoodEntry,
    Note,
    Task,
)

MOOD_VALUES = ("laugh", "meh", "frown", "worried")
HEALTH_HABITS = (
    ("health-sleep", "早睡"),
    ("health-wake", "早起"),
    ("health-water", "喝水"),
    ("health-skincare", "护肤"),
    ("health-footbath", "泡脚"),
    ("health-weigh", "称重"),
    ("health-exercise", "运动"),
    ("health-cooking", "做饭"),
)
METRIC_LABELS = {
    "focusMinutes": ("专注时长", "m", False),
    "taskRate": ("任务完成率", "%", True),
    "healthRate": ("健康打卡率", "%", True),
    "moodDays": ("心情记录", "天", False),
    "noteCount": ("新增灵感", "条", False),
    "activeDays": ("活跃天数", "天", False),
}


def _date_span(from_key: str, to_key: str) -> list[str]:
    start = parse_day_key(from_key)
    end = parse_day_key(to_key)
    if end < start:
        return []
    return [(start + timedelta(days=offset)).isoformat() for offset in range((end - start).days + 1)]


def _prev_calendar_range(anchor: str, period: str) -> tuple[str, str]:
    base = parse_day_key(anchor)
    if period == "week":
        monday = base - timedelta(days=base.weekday())
        return (monday - timedelta(days=7)).isoformat(), (monday - timedelta(days=1)).isoformat()
    if period == "month":
        first = base.replace(day=1)
        last = first - timedelta(days=1)
        return period_range(last.isoformat(), "month")
    return f"{base.year - 1}-01-01", f"{base.year - 1}-12-31"


def resolve_range(period: str, anchor: str, from_key: str | None, to_key: str | None) -> dict:
    if period == "custom":
        if not from_key or not to_key:
            raise ValueError("自定义区间需要 from 和 to")
        start, end = parse_day_key(from_key), parse_day_key(to_key)
        if end < start:
            raise ValueError("to 不能早于 from")
        f, t = start.isoformat(), end.isoformat()
        length = (end - start).days + 1
        pt = shift_date(f, -1)
        pf = shift_date(pt, -(length - 1))
    else:
        f, t = period_range(anchor, period)
        pf, pt = _prev_calendar_range(anchor, period)
    return {
        "period": period,
        "from": f,
        "to": t,
        "previousFrom": pf,
        "previousTo": pt,
        "hasPrevious": pf >= "1900-01-01",
    }


def _rate(done: int, total: int) -> float:
    return round(done / total * 100, 1) if total else 0.0


def _metric(key: str, value: float, previous: float | None, had_previous_data: bool) -> dict:
    label, unit, is_rate = METRIC_LABELS[key]
    prev = round(previous, 1) if (previous is not None and had_previous_data) else None
    diff = round(value - prev, 1) if prev is not None else None
    percent = round((value - prev) / prev * 100, 1) if (prev is not None and prev > 0) else None
    return {
        "key": key,
        "label": label,
        "value": round(value, 1),
        "unit": unit,
        "isRate": is_rate,
        "previous": prev,
        "diff": diff,
        "percent": percent,
    }


def _slot_of(started_at: str) -> str:
    parsed = parse_aware(started_at)
    if parsed is None:
        return "evening"
    hour = parsed.astimezone(LOCAL_TZ).hour
    if 6 <= hour < 12:
        return "morning"
    if 12 <= hour < 18:
        return "afternoon"
    return "evening"


def _count_annual_goal_blocks(goal: AnnualGoal | None) -> tuple[int, int]:
    """与前端 countGoalChecks() 一致：顺序遍历，遇第一个 text 行即停。"""
    if goal is None:
        return 0, 0
    done = total = 0
    for block in goal.blocks or []:
        if not isinstance(block, dict):
            continue
        if block.get("type") == "text":
            break
        if block.get("type") == "check":
            total += 1
            if block.get("checked"):
                done += 1
    return done, total


class RangeData:
    """一次查询取齐某区间所需原始数据，避免每个端点重复查库。"""

    def __init__(
        self,
        tasks: list[Task],
        sessions: list[FocusSession],
        check_ins: list[HabitCheckIn],
        moods: list[MoodEntry],
        notes: list[Note],
        annual_goal: AnnualGoal | None,
        goal: HealthGoal | None,
        span: list[str],
    ) -> None:
        self.tasks = tasks
        self.sessions = sessions
        self.check_ins = check_ins
        self.moods = moods
        self.notes = notes
        self.annual_goal = annual_goal
        self.goal = goal
        self.span = span

    @property
    def has_data(self) -> bool:
        return bool(
            self.tasks or self.sessions or self.check_ins or self.moods or self.notes
        )


async def load_range_data(session: AsyncSession, user_id: str, from_key: str, to_key: str) -> RangeData:
    span = _date_span(from_key, to_key)
    tasks = list(
        (
            await session.scalars(
                select(Task).where(
                    Task.user_id == user_id,
                    Task.focus_date >= from_key,
                    Task.focus_date <= to_key,
                )
            )
        ).all()
    )
    sessions = list(
        (
            await session.scalars(
                select(FocusSession).where(
                    FocusSession.user_id == user_id,
                    FocusSession.date >= from_key,
                    FocusSession.date <= to_key,
                )
            )
        ).all()
    )
    # 多取前一天以配对早睡打卡（12:00 日界）
    check_ins = list(
        (
            await session.scalars(
                select(HabitCheckIn).where(
                    HabitCheckIn.user_id == user_id,
                    HabitCheckIn.date >= shift_date(from_key, -1),
                    HabitCheckIn.date <= to_key,
                )
            )
        ).all()
    )
    moods = list(
        (
            await session.scalars(
                select(MoodEntry).where(
                    MoodEntry.user_id == user_id,
                    MoodEntry.date >= from_key,
                    MoodEntry.date <= to_key,
                )
            )
        ).all()
    )
    notes = list(
        (await session.scalars(select(Note).where(Note.user_id == user_id))).all()
    )
    notes = [item for item in notes if from_key <= format_date(item.created_at) <= to_key]
    annual_goal = await session.scalar(
        select(AnnualGoal).where(
            AnnualGoal.user_id == user_id, AnnualGoal.year == parse_day_key(from_key).year
        )
    )
    goal = await session.scalar(select(HealthGoal).where(HealthGoal.user_id == user_id).limit(1))
    return RangeData(tasks, sessions, check_ins, moods, notes, annual_goal, goal, span)


def summarize_focus(data: RangeData, review_range: dict, today: str) -> dict:
    completed = [s for s in data.sessions if s.status == "completed"]
    abandoned = [s for s in data.sessions if s.status == "abandoned"]
    by_date = defaultdict(lambda: {"minutes": 0, "sessions": 0, "abandoned": 0})
    for s in completed:
        by_date[s.date]["minutes"] += s.minutes
        by_date[s.date]["sessions"] += 1
    for s in abandoned:
        by_date[s.date]["abandoned"] += 1
    by_topic: dict[str, dict] = {}
    for s in completed:
        entry = by_topic.setdefault(s.topic_name, {"topicName": s.topic_name, "minutes": 0, "count": 0})
        entry["minutes"] += s.minutes
        entry["count"] += 1
    slots = {name: {"slot": name, "minutes": 0, "count": 0} for name in ("morning", "afternoon", "evening")}
    for s in completed:
        slot = slots[_slot_of(s.started_at)]
        slot["minutes"] += s.minutes
        slot["count"] += 1
    completed_dates = [s.date for s in completed]
    anchor = max(completed_dates) if completed_dates else min(review_range["to"], today)
    return {
        "range": review_range,
        "totalMinutes": sum(s.minutes for s in completed),
        "sessionCount": len(completed),
        "abandonedCount": len(abandoned),
        "streakDays": streak_days(completed_dates, anchor),
        "byDate": [{"date": d, **by_date[d]} for d in data.span],
        "byTopic": sorted(by_topic.values(), key=lambda item: (-item["minutes"], item["topicName"])),
        "bySlot": [slots[name] for name in ("morning", "afternoon", "evening")],
    }


def summarize_tasks(data: RangeData, review_range: dict) -> dict:
    def group(rows: list[Task]) -> dict:
        done = sum(1 for t in rows if t.status == "done")
        return {"done": done, "total": len(rows), "rate": _rate(done, len(rows))}

    categories = [
        {"category": cat, **group([t for t in data.tasks if t.category == cat])}
        for cat in ("study", "work")
    ]
    cycles = [
        {"cycle": cyc, **group([t for t in data.tasks if t.cycle == cyc])}
        for cyc in ("day", "week", "month")
    ]
    done, total = _count_annual_goal_blocks(data.annual_goal)
    return {
        "range": review_range,
        **group(data.tasks),
        "byCategory": categories,
        "byCycle": cycles,
        "annualGoal": (
            {"year": data.annual_goal.year, "done": done, "total": total, "rate": _rate(done, total)}
            if data.annual_goal
            else None
        ),
    }


def summarize_health(data: RangeData, review_range: dict) -> dict:
    by_date_checkins: dict[str, dict[str, HabitCheckIn]] = defaultdict(dict)
    for item in data.check_ins:
        if item.date in data.span:
            by_date_checkins[item.date][item.habit_id] = item
    days_covered = len(by_date_checkins)
    total_days = len(data.span)
    by_habit = []
    for habit_id, name in HEALTH_HABITS:
        done = sum(
            1
            for date_key in data.span
            if _card_done(habit_id, by_date_checkins.get(date_key, {}).get(habit_id), data.goal)
        )
        by_habit.append({
            "habitId": habit_id,
            "name": name,
            "done": done,
            "days": total_days,
            "rate": _rate(done, total_days),
        })
    mood_map = {m.date: m.mood for m in data.moods}
    mood_counts = Counter(m.mood for m in data.moods)
    reasons = Counter(
        item.reason.strip()
        for item in data.check_ins
        if item.date in data.span and item.reason and item.reason.strip()
    )
    by_date, sleep_series, weight_series = [], [], []
    for date_key in data.span:
        mapping = by_date_checkins.get(date_key, {})
        done = sum(
            1 for habit_id, _ in HEALTH_HABITS
            if _card_done(habit_id, mapping.get(habit_id), data.goal)
        )
        sleep = _summarize_sleep(data.check_ins, date_key)
        sleep_hours = sleep.get("hours") if sleep["mode"] == "duration" else None
        part_times = {part["label"]: part["time"] for part in sleep["parts"]}
        sleep_time = part_times.get("早睡")
        wake_time = part_times.get("早起")
        weigh = mapping.get("health-weigh")
        weight = weigh.weight_kg if weigh is not None else None
        exercise = mapping.get("health-exercise")
        after_weight = exercise.after_exercise_weight_kg if exercise is not None else None
        by_date.append({
            "date": date_key,
            "done": done,
            "total": HEALTH_TOTAL,
            "mood": mood_map.get(date_key),
            "sleepHours": sleep_hours,
            "weightKg": weight,
        })
        sleep_series.append({
            "date": date_key,
            "hours": sleep_hours,
            "sleepTime": sleep_time,
            "wakeTime": wake_time,
        })
        if weight is not None or after_weight is not None:
            weight_series.append({
                "date": date_key,
                "weightKg": weight,
                "afterExerciseWeightKg": after_weight,
            })
    total_done = sum(item["done"] for item in by_habit)
    total_possible = total_days * HEALTH_TOTAL
    return {
        "range": review_range,
        "totalDays": total_days,
        "daysCovered": days_covered,
        "done": total_done,
        "totalPossible": total_possible,
        "rate": _rate(total_done, total_possible),
        "byHabit": by_habit,
        "byDate": by_date,
        "reasons": [{"reason": r, "count": c} for r, c in reasons.most_common()],
        "moodDistribution": [
            {
                "mood": m,
                "count": mood_counts.get(m, 0),
                "percent": _rate(mood_counts.get(m, 0), sum(mood_counts.values())),
            }
            for m in MOOD_VALUES
        ],
        "sleepSeries": sleep_series,
        "weightSeries": weight_series,
    }


def summarize_overview(current: RangeData, previous: RangeData, review_range: dict, today: str) -> dict:
    focus = summarize_focus(current, review_range, today)
    tasks = summarize_tasks(current, review_range)
    health = summarize_health(current, review_range)
    prev_focus = summarize_focus(previous, review_range, today)
    prev_tasks = summarize_tasks(previous, review_range)
    prev_health = summarize_health(previous, review_range)
    mood_days = len({m.date for m in current.moods})
    note_count = len(current.notes)
    active_dates = (
        {s.date for s in current.sessions}
        | {t.focus_date for t in current.tasks if t.focus_date}
        | {c.date for c in current.check_ins if c.date in current.span}
        | {m.date for m in current.moods}
        | {format_date(n.created_at) for n in current.notes}
    )
    prev_mood_days = len({m.date for m in previous.moods})
    prev_note_count = len(previous.notes)
    prev_active_dates = (
        {s.date for s in previous.sessions}
        | {t.focus_date for t in previous.tasks if t.focus_date}
        | {c.date for c in previous.check_ins if c.date in previous.span}
        | {m.date for m in previous.moods}
        | {format_date(n.created_at) for n in previous.notes}
    )
    has_prev = review_range["hasPrevious"] and previous.has_data
    cards = [
        _metric("focusMinutes", focus["totalMinutes"], prev_focus["totalMinutes"], has_prev),
        _metric("taskRate", tasks["rate"], prev_tasks["rate"], has_prev),
        _metric("healthRate", health["rate"], prev_health["rate"], has_prev),
        _metric("moodDays", mood_days, prev_mood_days, has_prev),
        _metric("noteCount", note_count, prev_note_count, has_prev),
        _metric("activeDays", len(active_dates), len(prev_active_dates), has_prev),
    ]
    return {"range": review_range, "cards": cards}


def _heat_level(score: int) -> int:
    if score <= 0:
        return 0
    if score <= 3:
        return 1
    if score <= 7:
        return 2
    if score <= 13:
        return 3
    return 4


def summarize_heatmap(data: RangeData, year: int) -> dict:
    start, end = parse_day_key(f"{year}-01-01"), parse_day_key(f"{year}-12-31")
    dates = [
        (start + timedelta(days=offset)).isoformat()
        for offset in range((end - start).days + 1)
    ]
    focus_by_date: dict[str, int] = defaultdict(int)
    for s in data.sessions:
        if s.status == "completed":
            focus_by_date[s.date] += s.minutes
    tasks_by_date = Counter(t.focus_date for t in data.tasks if t.status == "done" and t.focus_date)
    checkins = [c for c in data.check_ins if c.date in dates]
    by_date_checkins: dict[str, dict[str, HabitCheckIn]] = defaultdict(dict)
    for item in checkins:
        by_date_checkins[item.date][item.habit_id] = item
    mood_dates = {m.date for m in data.moods}
    days = []
    for date_key in dates:
        mapping = by_date_checkins.get(date_key, {})
        health_done = sum(
            1 for habit_id, _ in HEALTH_HABITS
            if _card_done(habit_id, mapping.get(habit_id), data.goal)
        )
        minutes = focus_by_date.get(date_key, 0)
        tasks_done = tasks_by_date.get(date_key, 0)
        has_mood = date_key in mood_dates
        score = minutes // 25 + tasks_done * 2 + health_done + (1 if has_mood else 0)
        days.append({
            "date": date_key,
            "score": score,
            "level": _heat_level(score),
            "focusMinutes": minutes,
            "tasksDone": tasks_done,
            "healthDone": health_done,
            "hasMood": has_mood,
        })
    return {
        "year": year,
        "days": days,
        "activeDays": sum(1 for d in days if d["score"] > 0),
        "totalFocusMinutes": sum(d["focusMinutes"] for d in days),
        "maxScore": max((d["score"] for d in days), default=0),
    }
