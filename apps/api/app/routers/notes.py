from fastapi import Depends, HTTPException, Query, Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.date_utils import format_date, new_id, utc_now
from app.deps import CleanRouter, get_ready_session, get_user_id
from app.models import Note as NoteModel
from app.schemas import NoteInput, NoteOut

router = CleanRouter(prefix="/api/notes", tags=["notes"])


def clean_tags(tags: list[str] | None) -> list[str] | None:
    if tags is None:
        return None
    return list(dict.fromkeys(tag.strip() for tag in tags if tag.strip()))


@router.get("", response_model=list[NoteOut])
async def list_notes(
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
            await session.scalars(select(NoteModel).where(NoteModel.user_id == user_id))
        ).all()
    )
    items.sort(key=lambda item: (item.pinned, item.created_at), reverse=True)

    if date or from_ or to:
        items = [
            item
            for item in items
            if (not date or format_date(item.created_at) == date)
            and (not from_ or format_date(item.created_at) >= from_)
            and (not to or format_date(item.created_at) <= to)
        ]
    if tag:
        items = [item for item in items if tag in (item.tags or [])]
    if q:
        needle = q.strip().lower()
        items = [
            item
            for item in items
            if needle
            in " ".join([item.title or "", item.content, *(item.tags or [])]).lower()
        ]
    if limit > 0:
        items = items[:limit]
    return items


@router.post("", response_model=NoteOut, status_code=201)
async def create_note(
    payload: NoteInput,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    content = (payload.content or "").strip()
    if not content:
        raise HTTPException(status_code=400, detail="内容不能为空")
    now = utc_now()
    note = NoteModel(
        id=new_id(),
        user_id=user_id,
        title=(payload.title or "").strip() or None,
        content=content,
        image_url=payload.image_url or None,
        tags=clean_tags(payload.tags) or [],
        pinned=False,
        created_at=now,
        updated_at=now,
    )
    session.add(note)
    await session.commit()
    await session.refresh(note)
    return note


@router.patch("/{note_id}", response_model=NoteOut)
async def patch_note(
    note_id: str,
    payload: NoteInput,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    note = await session.scalar(
        select(NoteModel).where(NoteModel.id == note_id, NoteModel.user_id == user_id)
    )
    if note is None:
        raise HTTPException(status_code=404, detail="not found")
    data = payload.model_dump(exclude_unset=True)
    if "title" in data:
        note.title = (data["title"] or "").strip() or None
    if "content" in data and data["content"] is not None:
        note.content = data["content"].strip() or note.content
    if "image_url" in data:
        note.image_url = data["image_url"] or None
    if "tags" in data:
        note.tags = clean_tags(data["tags"]) or []
    if "pinned" in data and data["pinned"] is not None:
        note.pinned = data["pinned"]
    note.updated_at = utc_now()
    await session.commit()
    await session.refresh(note)
    return note


@router.delete("/{note_id}", status_code=204)
async def delete_note(
    note_id: str,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    note = await session.scalar(
        select(NoteModel).where(NoteModel.id == note_id, NoteModel.user_id == user_id)
    )
    if note is None:
        raise HTTPException(status_code=404, detail="not found")
    await session.delete(note)
    await session.commit()
    return Response(status_code=204)
