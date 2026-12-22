"""日历模块：年度清单文档与重要纪念日，口径与 MSW handlers 对齐。"""

from __future__ import annotations

from fastapi import Depends, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.date_utils import local_now, new_id, utc_now
from app.deps import CleanRouter, get_ready_session, get_user_id
from app.models import AnnualGoal as AnnualGoalModel
from app.models import Anniversary as AnniversaryModel
from app.schemas import (
    AnnualGoalCreate,
    AnnualGoalOut,
    AnnualGoalPatch,
    AnniversaryCreate,
    AnniversaryOut,
    AnniversaryPatch,
)

router = CleanRouter(prefix="/api", tags=["calendar"])


def serialize_blocks(blocks: list) -> list[dict]:
    return [item.model_dump(exclude_none=True) for item in blocks]


@router.get("/annual-goals", response_model=list[AnnualGoalOut])
async def list_annual_goals(
    year: int | None = None,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    stmt = select(AnnualGoalModel).where(AnnualGoalModel.user_id == user_id)
    if year is not None:
        stmt = stmt.where(AnnualGoalModel.year == year)
    rows = (await session.scalars(stmt)).all()
    rows.sort(key=lambda item: (item.created_at, item.id))
    return rows


@router.post("/annual-goals", response_model=AnnualGoalOut, status_code=201)
async def create_annual_goal(
    payload: AnnualGoalCreate,
    response: Response,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    """每年一份清单文档：已存在则覆盖内容，避免同年份重复文档。"""
    year = payload.year if payload.year is not None else local_now().year
    blocks = serialize_blocks(payload.blocks)
    now = utc_now()
    existing = await session.scalar(
        select(AnnualGoalModel).where(
            AnnualGoalModel.user_id == user_id, AnnualGoalModel.year == year
        )
    )
    if existing is not None:
        existing.blocks = blocks
        existing.updated_at = now
        await session.commit()
        await session.refresh(existing)
        response.status_code = 200
        return existing

    doc = AnnualGoalModel(
        id=new_id(),
        user_id=user_id,
        year=year,
        blocks=blocks,
        created_at=now,
        updated_at=now,
    )
    session.add(doc)
    await session.commit()
    await session.refresh(doc)
    return doc


@router.patch("/annual-goals/{goal_id}", response_model=AnnualGoalOut)
async def patch_annual_goal(
    goal_id: str,
    payload: AnnualGoalPatch,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    doc = await session.scalar(
        select(AnnualGoalModel).where(
            AnnualGoalModel.id == goal_id, AnnualGoalModel.user_id == user_id
        )
    )
    if doc is None:
        raise HTTPException(status_code=404, detail="not found")
    doc.blocks = serialize_blocks(payload.blocks)
    doc.updated_at = utc_now()
    await session.commit()
    await session.refresh(doc)
    return doc


@router.delete("/annual-goals/{goal_id}", status_code=204)
async def delete_annual_goal(
    goal_id: str,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    doc = await session.scalar(
        select(AnnualGoalModel).where(
            AnnualGoalModel.id == goal_id, AnnualGoalModel.user_id == user_id
        )
    )
    if doc is None:
        raise HTTPException(status_code=404, detail="not found")
    await session.delete(doc)
    await session.commit()
    return Response(status_code=204)


@router.get("/anniversaries", response_model=list[AnniversaryOut])
async def list_anniversaries(
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    items = (
        await session.scalars(
            select(AnniversaryModel).where(AnniversaryModel.user_id == user_id)
        )
    ).all()
    items.sort(key=lambda item: (item.date, item.title))
    return items


@router.post("/anniversaries", response_model=AnniversaryOut, status_code=201)
async def create_anniversary(
    payload: AnniversaryCreate,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    title = payload.title.strip()
    date = payload.date.strip()
    if not title or not date:
        raise HTTPException(status_code=400, detail="名称与日期不能为空")
    now = utc_now()
    item = AnniversaryModel(
        id=new_id(),
        user_id=user_id,
        title=title,
        date=date,
        repeat_yearly=payload.repeat_yearly,
        note=(payload.note or "").strip() or None,
        created_at=now,
        updated_at=now,
    )
    session.add(item)
    await session.commit()
    await session.refresh(item)
    return item


@router.patch("/anniversaries/{anniversary_id}", response_model=AnniversaryOut)
async def patch_anniversary(
    anniversary_id: str,
    payload: AnniversaryPatch,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    item = await session.scalar(
        select(AnniversaryModel).where(
            AnniversaryModel.id == anniversary_id, AnniversaryModel.user_id == user_id
        )
    )
    if item is None:
        raise HTTPException(status_code=404, detail="not found")
    data = payload.model_dump(exclude_unset=True)
    if data.get("title") is not None and data["title"].strip():
        item.title = data["title"].strip()
    if data.get("date") is not None and data["date"].strip():
        item.date = data["date"].strip()
    if data.get("repeat_yearly") is not None:
        item.repeat_yearly = data["repeat_yearly"]
    if "note" in data:
        item.note = (data["note"] or "").strip() or None
    item.updated_at = utc_now()
    await session.commit()
    await session.refresh(item)
    return item


@router.delete("/anniversaries/{anniversary_id}", status_code=204)
async def delete_anniversary(
    anniversary_id: str,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    item = await session.scalar(
        select(AnniversaryModel).where(
            AnniversaryModel.id == anniversary_id, AnniversaryModel.user_id == user_id
        )
    )
    if item is None:
        raise HTTPException(status_code=404, detail="not found")
    await session.delete(item)
    await session.commit()
    return Response(status_code=204)
