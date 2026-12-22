from datetime import datetime

from fastapi import Depends, HTTPException, Query, Response
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.date_utils import (
    derive_check_in_slots,
    format_date,
    new_id,
    utc_now,
    period_range,
    streak_days,
    today_key,
)
from app.defaults import OTHER_TOPIC_ID, OTHER_TOPIC_NAME
from app.deps import CleanRouter, get_ready_session, get_user_id
from app.models import FocusGoal, FocusSession, FocusTopic
from app.schemas import (
    FocusCheckInSlots,
    FocusGoalOut,
    FocusGoalUpsert,
    FocusSessionCreate,
    FocusSessionOut,
    FocusSummary,
    FocusTopicOut,
    FocusTopicStat,
    PaginatedResponse,
    SchemaBase,
)

router = CleanRouter(prefix="/api", tags=["focus"])


class FocusTopicInput(SchemaBase):
    name: str | None = None
    color: str | None = None
    sort_order: int | None = None


@router.get("/focus-sessions/summary", response_model=FocusSummary)
async def get_focus_summary(
    date: str = Query(default_factory=today_key),
    period: str = "day",
    topicId: str | None = None,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    if period not in {"day", "week", "month"}:
        period = "day"
    from_date, to_date = period_range(date, period)
    all_items = list(
        (
            await session.scalars(
                select(FocusSession).where(FocusSession.user_id == user_id)
            )
        ).all()
    )
    in_period = [
        item
        for item in all_items
        if from_date <= item.date <= to_date
        and (not topicId or item.topic_id == topicId)
    ]
    completed = [item for item in in_period if item.status == "completed"]
    topic_stats: dict[str, FocusTopicStat] = {}
    for item in completed:
        stat = topic_stats.get(
            item.topic_id,
            FocusTopicStat(topic_id=item.topic_id, topic_name=item.topic_name, minutes=0, count=0),
        )
        stat.minutes += item.minutes
        stat.count += 1
        topic_stats[item.topic_id] = stat

    completed_dates = list(
        {item.date for item in all_items if item.status == "completed"}
    )
    day_completed = [
        item.started_at
        for item in all_items
        if item.status == "completed" and item.date == date
    ]
    return FocusSummary.model_validate(
        {
            "date": date,
            "period": period,
            "from": from_date,
            "to": to_date,
            "totalMinutes": sum(item.minutes for item in completed),
            "sessionCount": len(completed),
            "abandonedCount": sum(1 for item in in_period if item.status == "abandoned"),
            "byTopic": [
                stat.model_dump(by_alias=True)
                for stat in sorted(topic_stats.values(), key=lambda s: s.minutes, reverse=True)
            ],
            "streakDays": streak_days(completed_dates, date),
            "checkInSlots": derive_check_in_slots(day_completed),
        }
    )


@router.get("/focus-sessions", response_model=PaginatedResponse[FocusSessionOut])
async def list_focus_sessions(
    from_: str | None = Query(default=None, alias="from"),
    to: str | None = None,
    status: str | None = None,
    topicId: str | None = None,
    page: int = 1,
    pageSize: int = 20,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    stmt = select(FocusSession).where(FocusSession.user_id == user_id)
    if from_:
        stmt = stmt.where(FocusSession.date >= from_)
    if to:
        stmt = stmt.where(FocusSession.date <= to)
    if status:
        stmt = stmt.where(FocusSession.status == status)
    if topicId:
        stmt = stmt.where(FocusSession.topic_id == topicId)
    total = await session.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    page = max(1, page)
    pageSize = max(1, pageSize)
    items = (
        await session.scalars(
            stmt.order_by(FocusSession.started_at.desc())
            .offset((page - 1) * pageSize)
            .limit(pageSize)
        )
    ).all()
    return PaginatedResponse(items=items, total=total, page=page, page_size=pageSize)


@router.post("/focus-sessions", response_model=FocusSessionOut, status_code=201)
async def create_focus_session(
    payload: FocusSessionCreate,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    topic = await session.scalar(
        select(FocusTopic).where(
            FocusTopic.user_id == user_id, FocusTopic.id == payload.topic_id
        )
    )
    started = datetime.fromisoformat(payload.started_at.replace("Z", "+00:00"))
    ended = datetime.fromisoformat(payload.ended_at.replace("Z", "+00:00"))
    duration_minutes = max(1, round(payload.duration_minutes))
    elapsed_minutes = max(0, round((ended - started).total_seconds() / 60))
    now = utc_now()
    item = FocusSession(
        id=new_id(),
        user_id=user_id,
        minutes=duration_minutes if payload.status == "completed" else 0,
        elapsed_minutes=elapsed_minutes,
        date=format_date(started),
        topic_id=payload.topic_id if topic else OTHER_TOPIC_ID,
        topic_name=topic.name if topic else OTHER_TOPIC_NAME,
        duration_minutes=duration_minutes,
        duration_mode=payload.duration_mode,
        status=payload.status,
        started_at=payload.started_at,
        ended_at=payload.ended_at,
        task_id=payload.task_id,
        created_at=now,
        updated_at=now,
    )
    session.add(item)
    await session.commit()
    await session.refresh(item)
    return item


@router.get("/focus-topics", response_model=list[FocusTopicOut])
async def list_focus_topics(
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    return (
        await session.scalars(
            select(FocusTopic)
            .where(FocusTopic.user_id == user_id)
            .order_by(FocusTopic.sort_order, FocusTopic.created_at)
        )
    ).all()


@router.post("/focus-topics", response_model=FocusTopicOut, status_code=201)
async def create_focus_topic(
    payload: FocusTopicInput,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    count = await session.scalar(
        select(func.count()).select_from(
            select(FocusTopic.id).where(FocusTopic.user_id == user_id).subquery()
        )
    )
    now = utc_now()
    topic = FocusTopic(
        id=new_id(),
        user_id=user_id,
        name=(payload.name or "").strip() or "未命名主题",
        color=payload.color,
        sort_order=payload.sort_order if payload.sort_order is not None else (count or 0),
        built_in=False,
        created_at=now,
        updated_at=now,
    )
    session.add(topic)
    await session.commit()
    await session.refresh(topic)
    return topic


@router.patch("/focus-topics/{topic_id}", response_model=FocusTopicOut)
async def patch_focus_topic(
    topic_id: str,
    payload: FocusTopicInput,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    topic = await session.scalar(
        select(FocusTopic).where(
            FocusTopic.user_id == user_id, FocusTopic.id == topic_id
        )
    )
    if topic is None:
        raise HTTPException(status_code=404, detail="not found")
    data = payload.model_dump(exclude_unset=True)
    if "name" in data and data["name"] is not None:
        topic.name = data["name"].strip() or topic.name
    if "color" in data:
        topic.color = data["color"]
    if "sort_order" in data and data["sort_order"] is not None:
        topic.sort_order = data["sort_order"]
    topic.updated_at = utc_now()
    await session.commit()
    await session.refresh(topic)
    return topic


@router.delete("/focus-topics/{topic_id}", status_code=204)
async def delete_focus_topic(
    topic_id: str,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    topic = await session.scalar(
        select(FocusTopic).where(
            FocusTopic.user_id == user_id, FocusTopic.id == topic_id
        )
    )
    if topic is None:
        raise HTTPException(status_code=404, detail="not found")
    if topic.built_in:
        raise HTTPException(status_code=400, detail="built-in topic cannot be deleted")
    now = utc_now()
    sessions = (
        await session.scalars(
            select(FocusSession).where(
                FocusSession.user_id == user_id, FocusSession.topic_id == topic_id
            )
        )
    ).all()
    for item in sessions:
        item.topic_id = OTHER_TOPIC_ID
        item.topic_name = OTHER_TOPIC_NAME
        item.updated_at = now
    await session.delete(topic)
    await session.commit()
    return Response(status_code=204)


@router.get("/focus-goals", response_model=list[FocusGoalOut] | FocusGoalOut | None)
async def get_focus_goals(
    date: str | None = None,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    if date:
        goal = await session.scalar(
            select(FocusGoal).where(FocusGoal.user_id == user_id, FocusGoal.date == date)
        )
        return FocusGoalOut.model_validate(goal) if goal else None
    goals = (
        await session.scalars(
            select(FocusGoal)
            .where(FocusGoal.user_id == user_id)
            .order_by(FocusGoal.date)
        )
    ).all()
    return [FocusGoalOut.model_validate(goal) for goal in goals]


@router.put("/focus-goals/{date}", response_model=FocusGoalOut)
async def put_focus_goal(
    date: str,
    payload: FocusGoalUpsert,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    goal = await session.scalar(
        select(FocusGoal).where(FocusGoal.user_id == user_id, FocusGoal.date == date)
    )
    now = utc_now()
    target_minutes = max(0, round(payload.target_minutes))
    if goal is None:
        goal = FocusGoal(
            id=new_id(),
            user_id=user_id,
            date=date,
            target_minutes=target_minutes,
            created_at=now,
            updated_at=now,
        )
        session.add(goal)
    else:
        goal.target_minutes = target_minutes
        goal.updated_at = now
    await session.commit()
    await session.refresh(goal)
    return FocusGoalOut.model_validate(goal)
