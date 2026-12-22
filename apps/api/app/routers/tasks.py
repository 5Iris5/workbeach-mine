from fastapi import Depends, Query, Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.date_utils import new_id, utc_now
from app.deps import CleanRouter, get_or_404, get_ready_session, get_user_id
from app.models import Task as TaskModel
from app.schemas import TaskCreate, TaskOut, TaskPatch

router = CleanRouter(prefix="/api/tasks", tags=["tasks"])


def split_csv(value: str | None) -> list[str] | None:
    if not value:
        return None
    items = [part.strip() for part in value.split(",") if part.strip()]
    return items or None


@router.get("", response_model=list[TaskOut])
async def list_tasks(
    focusDate: str | None = None,
    status: str | None = None,
    category: str | None = None,
    categories: str | None = None,
    from_: str | None = Query(default=None, alias="from"),
    to: str | None = None,
    cycle: str | None = None,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    stmt = select(TaskModel).where(TaskModel.user_id == user_id)
    if focusDate:
        stmt = stmt.where(TaskModel.focus_date == focusDate)
    if status:
        stmt = stmt.where(TaskModel.status == status)
    if cycle:
        stmt = stmt.where(TaskModel.cycle == cycle)
    if category:
        stmt = stmt.where(TaskModel.category == category)
    cats = split_csv(categories)
    if cats:
        stmt = stmt.where(TaskModel.category.in_(cats))
    if from_:
        stmt = stmt.where(TaskModel.focus_date >= from_)
    if to:
        stmt = stmt.where(TaskModel.focus_date <= to)
    return (await session.scalars(stmt)).all()


@router.post("", response_model=TaskOut, status_code=201)
async def create_task(
    payload: TaskCreate,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    now = utc_now()
    task = TaskModel(
        id=new_id(),
        user_id=user_id,
        title=payload.title.strip(),
        status="todo",
        category=payload.category,
        cycle=payload.cycle,
        focus_date=payload.focus_date,
        created_at=now,
        updated_at=now,
    )
    session.add(task)
    await session.commit()
    await session.refresh(task)
    return task


@router.patch("/{task_id}", response_model=TaskOut)
async def patch_task(
    task_id: str,
    payload: TaskPatch,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    task = await session.scalar(
        select(TaskModel).where(TaskModel.id == task_id, TaskModel.user_id == user_id)
    )
    await get_or_404(task)
    data = payload.model_dump(exclude_unset=True)
    for key, value in data.items():
        setattr(task, key, value.strip() if key == "title" and isinstance(value, str) else value)
    task.updated_at = utc_now()
    await session.commit()
    await session.refresh(task)
    return task


@router.delete("/{task_id}", status_code=204)
async def delete_task(
    task_id: str,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    task = await session.scalar(
        select(TaskModel).where(TaskModel.id == task_id, TaskModel.user_id == user_id)
    )
    await get_or_404(task)
    await session.delete(task)
    await session.commit()
    return Response(status_code=204)
