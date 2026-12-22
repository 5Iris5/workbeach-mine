from fastapi import Depends, Query, Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.date_utils import new_id, utc_now
from app.deps import CleanRouter, get_or_404, get_ready_session, get_user_id
from app.models import Schedule as ScheduleModel
from app.schemas import ScheduleCreate, ScheduleOut, SchedulePatch

router = CleanRouter(prefix="/api/schedules", tags=["schedules"])


@router.get("", response_model=list[ScheduleOut])
async def list_schedules(
    date: str | None = None,
    from_: str | None = Query(default=None, alias="from"),
    to: str | None = None,
    categories: str | None = None,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    stmt = select(ScheduleModel).where(ScheduleModel.user_id == user_id)
    if date:
        stmt = stmt.where(ScheduleModel.date == date)
    if from_:
        stmt = stmt.where(ScheduleModel.date >= from_)
    if to:
        stmt = stmt.where(ScheduleModel.date <= to)
    if categories:
        cats = [part.strip() for part in categories.split(",") if part.strip()]
        if cats:
            stmt = stmt.where(ScheduleModel.category.in_(cats))
    return (await session.scalars(stmt)).all()


@router.post("", response_model=ScheduleOut, status_code=201)
async def create_schedule(
    payload: ScheduleCreate,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    now = utc_now()
    item = ScheduleModel(
        id=new_id(),
        user_id=user_id,
        title=payload.title.strip(),
        date=payload.date,
        start_time=payload.start_time,
        end_time=payload.end_time,
        all_day=payload.all_day,
        category=payload.category,
        done=False,
        created_at=now,
        updated_at=now,
    )
    session.add(item)
    await session.commit()
    await session.refresh(item)
    return item


@router.patch("/{schedule_id}", response_model=ScheduleOut)
async def patch_schedule(
    schedule_id: str,
    payload: SchedulePatch,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    item = await session.scalar(
        select(ScheduleModel).where(
            ScheduleModel.id == schedule_id, ScheduleModel.user_id == user_id
        )
    )
    await get_or_404(item)
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(item, key, value.strip() if key == "title" and isinstance(value, str) else value)
    item.updated_at = utc_now()
    await session.commit()
    await session.refresh(item)
    return item


@router.delete("/{schedule_id}", status_code=204)
async def delete_schedule(
    schedule_id: str,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    item = await session.scalar(
        select(ScheduleModel).where(
            ScheduleModel.id == schedule_id, ScheduleModel.user_id == user_id
        )
    )
    await get_or_404(item)
    await session.delete(item)
    await session.commit()
    return Response(status_code=204)
