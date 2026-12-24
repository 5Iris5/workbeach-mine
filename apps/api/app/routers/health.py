from fastapi import Depends, HTTPException, Query, Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.date_utils import new_id, utc_now, week_start_key
from app.deps import CleanRouter, get_ready_session, get_user_id
from app.models import Habit, HabitCheckIn, HealthGoal
from app.schemas import (
    HabitCheckInCreate,
    HabitCheckInOut,
    HabitCreate,
    HabitOut,
    HealthGoalOut,
    HealthGoalPatch,
)

router = CleanRouter(prefix="/api", tags=["health"])


@router.get("/habits", response_model=list[HabitOut])
async def list_habits(
    domain: str = "daily",
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    return (
        await session.scalars(
            select(Habit)
            .where(Habit.user_id == user_id, Habit.domain == domain)
            .order_by(Habit.sort_order, Habit.created_at)
        )
    ).all()


@router.post("/habits", response_model=HabitOut, status_code=201)
async def create_habit(
    payload: HabitCreate,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    now = utc_now()
    count = len(
        (
            await session.scalars(
                select(Habit.id).where(Habit.user_id == user_id, Habit.domain == "daily")
            )
        ).all()
    )
    habit = Habit(
        id=new_id(),
        user_id=user_id,
        name=payload.name.strip(),
        icon=payload.icon,
        sort_order=count,
        domain="daily",
        created_at=now,
        updated_at=now,
    )
    session.add(habit)
    await session.commit()
    await session.refresh(habit)
    return habit


@router.get("/habit-check-ins", response_model=list[HabitCheckInOut])
async def list_check_ins(
    date: str | None = None,
    from_: str | None = Query(default=None, alias="from"),
    to: str | None = None,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    stmt = select(HabitCheckIn).where(HabitCheckIn.user_id == user_id)
    if date:
        stmt = stmt.where(HabitCheckIn.date == date)
    if from_:
        stmt = stmt.where(HabitCheckIn.date >= from_)
    if to:
        stmt = stmt.where(HabitCheckIn.date <= to)
    return (await session.scalars(stmt)).all()


@router.post("/habit-check-ins", response_model=HabitCheckInOut)
async def save_check_in(
    payload: HabitCheckInCreate,
    response: Response,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    record = await session.scalar(
        select(HabitCheckIn).where(
            HabitCheckIn.user_id == user_id,
            HabitCheckIn.habit_id == payload.habit_id,
            HabitCheckIn.date == payload.date,
        )
    )
    now = utc_now()
    data = payload.model_dump(exclude_unset=True)
    if data.get("water_ml") is not None:
        data["water_ml"] = round(data["water_ml"])
    if data.get("exercise_minutes") is not None:
        data["exercise_minutes"] = round(data["exercise_minutes"])
    if data.get("exercise_types") is not None:
        seen: set[str] = set()
        types: list[str] = []
        for raw in data["exercise_types"]:
            name = str(raw).strip()
            if name and name not in seen:
                seen.add(name)
                types.append(name)
        data["exercise_types"] = types or None
    if record is None:
        record = HabitCheckIn(
            id=new_id(), user_id=user_id, created_at=now, updated_at=now,
        )
        for key, value in data.items():
            setattr(record, key, value)
        session.add(record)
        status_code = 201
    else:
        for key, value in data.items():
            if key not in {"habit_id", "date"}:
                setattr(record, key, value)
        record.updated_at = now
        status_code = 200
    await session.commit()
    await session.refresh(record)
    response.status_code = status_code
    return record


@router.delete("/habit-check-ins/{check_in_id}", status_code=204)
async def delete_check_in(
    check_in_id: str,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    """聊天撤销打卡：删除打卡记录；不存在也幂等返回 204。"""
    record = await session.scalar(
        select(HabitCheckIn).where(
            HabitCheckIn.id == check_in_id, HabitCheckIn.user_id == user_id
        )
    )
    if record is not None:
        await session.delete(record)
        await session.commit()
    return Response(status_code=204)


@router.get("/health-goals", response_model=HealthGoalOut | None)
async def get_health_goal(
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    return await session.scalar(
        select(HealthGoal).where(HealthGoal.user_id == user_id).limit(1)
    )


@router.patch("/health-goals", response_model=HealthGoalOut)
async def patch_health_goal(
    payload: HealthGoalPatch,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    goal = await session.scalar(
        select(HealthGoal).where(HealthGoal.user_id == user_id).limit(1)
    )
    if goal is None:
        raise HTTPException(status_code=404, detail="not found")
    data = payload.model_dump(exclude_unset=True)
    if (
        "sleep_time" in data
        and data["sleep_time"] is not None
        and data["sleep_time"] != goal.sleep_time
    ):
        week = week_start_key()
        if goal.sleep_time_updated_week == week:
            raise HTTPException(
                status_code=409, detail="本周已修改过早睡目标，下周一可再修改"
            )
        goal.sleep_time_updated_week = week
    for key, value in data.items():
        if key in {"sleep_time", "wake_time", "water_target_ml"} and value is None:
            continue
        if key == "water_target_ml":
            value = max(0, round(value))
        setattr(goal, key, value)
    goal.updated_at = utc_now()
    await session.commit()
    await session.refresh(goal)
    return goal
