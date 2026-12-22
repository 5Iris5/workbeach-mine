import re

from fastapi import Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.daily_summary import summarize_day
from app.date_utils import today_key
from app.deps import CleanRouter, get_ready_session, get_user_id
from app.schemas import DailySummaryOut

router = CleanRouter(prefix="/api/review", tags=["review"])
DATE_PATTERN = re.compile(r"^\d{4}-\d{2}-\d{2}$")


@router.get("/daily", response_model=DailySummaryOut)
async def daily_review(
    date: str | None = None,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    target = date or today_key()
    if not DATE_PATTERN.match(target):
        raise HTTPException(status_code=400, detail="date 必须为 YYYY-MM-DD")
    return await summarize_day(session, user_id, target)
