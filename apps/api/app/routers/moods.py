import re

from fastapi import Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.date_utils import new_id, utc_now
from app.deps import CleanRouter, get_ready_session, get_user_id
from app.models import MoodEntry
from app.schemas import MoodEntryOut, MoodPut

router = CleanRouter(prefix="/api/moods", tags=["moods"])
DATE_PATTERN = re.compile(r"^\d{4}-\d{2}-\d{2}$")


@router.get("", response_model=MoodEntryOut | None)
async def get_mood(
    date: str | None = None,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    if not date or not DATE_PATTERN.match(date):
        raise HTTPException(status_code=400, detail="date 必须为 YYYY-MM-DD")
    return await session.scalar(
        select(MoodEntry).where(MoodEntry.user_id == user_id, MoodEntry.date == date)
    )


@router.put("/{date}", response_model=MoodEntryOut)
async def put_mood(
    date: str,
    payload: MoodPut,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    if not DATE_PATTERN.match(date):
        raise HTTPException(status_code=400, detail="date 必须为 YYYY-MM-DD")
    entry = await session.scalar(
        select(MoodEntry).where(MoodEntry.user_id == user_id, MoodEntry.date == date)
    )
    now = utc_now()
    if entry is None:
        entry = MoodEntry(
            id=new_id(), user_id=user_id, date=date, mood=payload.mood,
            created_at=now, updated_at=now,
        )
        session.add(entry)
    else:
        entry.mood = payload.mood
        entry.updated_at = now
    await session.commit()
    await session.refresh(entry)
    return entry
