import re
from typing import Literal

from fastapi import Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.daily_summary import summarize_day
from app.date_utils import parse_day_key, today_key
from app.deps import CleanRouter, get_ready_session, get_user_id
from app.review_stats import (
    load_range_data,
    resolve_range,
    summarize_focus,
    summarize_health,
    summarize_heatmap,
    summarize_overview,
    summarize_tasks,
)
from app.schemas import DailySummaryOut

router = CleanRouter(prefix="/api/review", tags=["review"])
DATE_PATTERN = re.compile(r"^\d{4}-\d{2}-\d{2}$")
ReviewPeriod = Literal["week", "month", "year", "custom"]


def _check_date(value: str) -> str:
    if not DATE_PATTERN.match(value):
        raise HTTPException(status_code=400, detail="日期必须为 YYYY-MM-DD")
    try:
        parse_day_key(value)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="日期无效") from exc
    return value


def _range_params(
    period: ReviewPeriod,
    date: str | None,
    from_: str | None,
    to: str | None,
) -> dict:
    anchor = _check_date(date) if date else today_key()
    if period == "custom":
        if not from_ or not to:
            raise HTTPException(status_code=400, detail="自定义区间需要 from 和 to")
        _check_date(from_)
        _check_date(to)
    try:
        return resolve_range(period, anchor, from_, to)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/daily", response_model=DailySummaryOut)
async def daily_review(
    date: str | None = None,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    target = _check_date(date) if date else today_key()
    return await summarize_day(session, user_id, target)


@router.get("/overview")
async def review_overview(
    period: ReviewPeriod = "week",
    date: str | None = None,
    from_: str | None = Query(default=None, alias="from"),
    to: str | None = None,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    review_range = _range_params(period, date, from_, to)
    current = await load_range_data(session, user_id, review_range["from"], review_range["to"])
    previous = await load_range_data(
        session, user_id, review_range["previousFrom"], review_range["previousTo"]
    )
    return summarize_overview(current, previous, review_range, today_key())


@router.get("/focus")
async def review_focus(
    period: ReviewPeriod = "week",
    date: str | None = None,
    from_: str | None = Query(default=None, alias="from"),
    to: str | None = None,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    review_range = _range_params(period, date, from_, to)
    data = await load_range_data(session, user_id, review_range["from"], review_range["to"])
    return summarize_focus(data, review_range, today_key())


@router.get("/tasks")
async def review_tasks(
    period: ReviewPeriod = "week",
    date: str | None = None,
    from_: str | None = Query(default=None, alias="from"),
    to: str | None = None,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    review_range = _range_params(period, date, from_, to)
    data = await load_range_data(session, user_id, review_range["from"], review_range["to"])
    return summarize_tasks(data, review_range)


@router.get("/health")
async def review_health(
    period: ReviewPeriod = "week",
    date: str | None = None,
    from_: str | None = Query(default=None, alias="from"),
    to: str | None = None,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    review_range = _range_params(period, date, from_, to)
    data = await load_range_data(session, user_id, review_range["from"], review_range["to"])
    return summarize_health(data, review_range)


@router.get("/heatmap")
async def review_heatmap(
    year: int | None = None,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    target_year = year or parse_day_key(today_key()).year
    if not 1900 <= target_year <= 2100:
        raise HTTPException(status_code=400, detail="year 超出范围")
    data = await load_range_data(session, user_id, f"{target_year}-01-01", f"{target_year}-12-31")
    return summarize_heatmap(data, target_year)
