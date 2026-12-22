from fastapi import Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.date_utils import utc_now
from app.deps import CleanRouter, get_or_404, get_ready_session, get_user_id
from app.models import UserSettings
from app.schemas import SettingsOut, SettingsPatch

router = CleanRouter(prefix="/api/settings", tags=["settings"])


@router.get("", response_model=SettingsOut)
async def get_settings_row(
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    row = await get_or_404(
        await session.scalar(
            select(UserSettings).where(UserSettings.user_id == user_id).limit(1)
        )
    )
    return row


@router.patch("", response_model=SettingsOut)
async def patch_settings(
    payload: SettingsPatch,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    row = await get_or_404(
        await session.scalar(
            select(UserSettings).where(UserSettings.user_id == user_id).limit(1)
        )
    )
    row.off_work_time = payload.off_work_time
    row.updated_at = utc_now()
    await session.commit()
    await session.refresh(row)
    return row
