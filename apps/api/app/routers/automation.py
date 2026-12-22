from fastapi import Depends, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.date_utils import new_id, utc_now
from app.deps import CleanRouter, get_ready_session, get_user_id
from app.models import AutomationRun, AutomationTask
from app.schemas import AutomationRunOut, AutomationTaskCreate, AutomationTaskOut

router = CleanRouter(prefix="/api", tags=["automation"])


def _iso_now() -> str:
    return utc_now().isoformat().replace("+00:00", "Z")


@router.get("/automation", response_model=list[AutomationTaskOut])
async def list_automation_tasks(
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    tasks = (
        await session.scalars(
            select(AutomationTask).where(AutomationTask.user_id == user_id)
        )
    ).all()
    return sorted(tasks, key=lambda item: item.created_at, reverse=True)


@router.post("/automation", response_model=AutomationTaskOut, status_code=201)
async def create_automation_task(
    payload: AutomationTaskCreate,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    name = payload.name.strip()
    schedule = payload.schedule.strip()
    if not name or not schedule:
        raise HTTPException(status_code=400, detail="name 与 schedule 必填")
    now = utc_now()
    trigger = (
        payload.trigger.model_dump(exclude_none=True)
        if payload.trigger
        else {"type": "manual"}
    )
    task = AutomationTask(
        id=new_id(),
        user_id=user_id,
        name=name,
        schedule=schedule,
        status="active",
        trigger=trigger,
        handler=payload.handler or "command",
        config=payload.config,
        created_at=now,
        updated_at=now,
    )
    session.add(task)
    run = AutomationRun(
        id=new_id(),
        user_id=user_id,
        task_id=task.id,
        status="done",
        started_at=_iso_now(),
        finished_at=_iso_now(),
        summary="已创建自动化定义，等待 CowAgent 调度",
        created_at=now,
        updated_at=now,
    )
    session.add(run)
    await session.commit()
    await session.refresh(task)
    return task


@router.delete("/automation/{task_id}", status_code=204)
async def delete_automation_task(
    task_id: str,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    task = await session.scalar(
        select(AutomationTask).where(
            AutomationTask.id == task_id, AutomationTask.user_id == user_id
        )
    )
    if task is not None:
        await session.delete(task)
        await session.commit()
    return Response(status_code=204)


@router.get("/automation-runs", response_model=list[AutomationRunOut])
async def list_automation_runs(
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    runs = (
        await session.scalars(
            select(AutomationRun).where(AutomationRun.user_id == user_id)
        )
    ).all()
    return sorted(runs, key=lambda item: item.started_at, reverse=True)
