"""生活模块：图文卡片 CRUD，口径与 MSW handlers 对齐。"""

from __future__ import annotations

import re

from fastapi import Depends, HTTPException, Query, Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.date_utils import new_id, today_key, utc_now
from app.deps import CleanRouter, get_ready_session, get_user_id
from app.models import LifeCard as LifeCardModel
from app.schemas import LifeCardCreate, LifeCardOut, LifeCardPatch

router = CleanRouter(prefix="/api", tags=["life"])

HTML_TAG_RE = re.compile(r"<[^>]*>")


def clean_tags(tags: list[str] | None) -> list[str]:
    if tags is None:
        return []
    return list(dict.fromkeys(tag.strip() for tag in tags if tag.strip()))


@router.get("/life-cards", response_model=list[LifeCardOut])
async def list_life_cards(
    q: str | None = None,
    tag: str | None = None,
    date: str | None = None,
    from_: str | None = Query(default=None, alias="from"),
    to: str | None = None,
    limit: int = 0,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    items = list(
        (
            await session.scalars(
                select(LifeCardModel).where(LifeCardModel.user_id == user_id)
            )
        ).all()
    )
    items.sort(key=lambda item: (item.date, item.created_at, item.id), reverse=True)

    if date:
        items = [item for item in items if item.date == date]
    if from_:
        items = [item for item in items if item.date >= from_]
    if to:
        items = [item for item in items if item.date <= to]
    if tag:
        tag_value = tag.strip()
        items = [item for item in items if tag_value in item.tags]
    if q and q.strip():
        needle = q.strip().lower()
        items = [
            item
            for item in items
            if needle
            in " ".join(
                [item.title, HTML_TAG_RE.sub("", item.content), *item.tags]
            ).lower()
        ]
    if limit > 0:
        items = items[:limit]
    return items


@router.get("/life-cards/{card_id}", response_model=LifeCardOut)
async def get_life_card(
    card_id: str,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    card = await session.scalar(
        select(LifeCardModel).where(
            LifeCardModel.id == card_id, LifeCardModel.user_id == user_id
        )
    )
    if card is None:
        raise HTTPException(status_code=404, detail="not found")
    return card


@router.post("/life-cards", response_model=LifeCardOut, status_code=201)
async def create_life_card(
    payload: LifeCardCreate,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    title = payload.title.strip()
    if not title:
        raise HTTPException(status_code=400, detail="标题不能为空")
    now = utc_now()
    card = LifeCardModel(
        id=new_id(),
        user_id=user_id,
        title=title,
        date=payload.date or today_key(),
        image_url=payload.image_url or None,
        tags=clean_tags(payload.tags),
        content=payload.content or "",
        created_at=now,
        updated_at=now,
    )
    session.add(card)
    await session.commit()
    await session.refresh(card)
    return card


@router.patch("/life-cards/{card_id}", response_model=LifeCardOut)
async def patch_life_card(
    card_id: str,
    payload: LifeCardPatch,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    card = await session.scalar(
        select(LifeCardModel).where(
            LifeCardModel.id == card_id, LifeCardModel.user_id == user_id
        )
    )
    if card is None:
        raise HTTPException(status_code=404, detail="not found")
    data = payload.model_dump(exclude_unset=True)
    if data.get("title") is not None and data["title"].strip():
        card.title = data["title"].strip()
    if data.get("date") is not None and data["date"].strip():
        card.date = data["date"].strip()
    if "image_url" in data:
        card.image_url = data["image_url"] or None
    if "tags" in data:
        card.tags = clean_tags(data["tags"])
    if "content" in data and data["content"] is not None:
        card.content = data["content"]
    card.updated_at = utc_now()
    await session.commit()
    await session.refresh(card)
    return card


@router.delete("/life-cards/{card_id}", status_code=204)
async def delete_life_card(
    card_id: str,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    card = await session.scalar(
        select(LifeCardModel).where(
            LifeCardModel.id == card_id, LifeCardModel.user_id == user_id
        )
    )
    if card is None:
        raise HTTPException(status_code=404, detail="not found")
    await session.delete(card)
    await session.commit()
    return Response(status_code=204)
