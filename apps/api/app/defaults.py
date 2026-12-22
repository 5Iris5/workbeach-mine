"""系统内置默认数据：读取口幂源自愈，不注入示例业务数据。"""

from __future__ import annotations

from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.date_utils import new_id, parse_day_key, today_key, utc_now
from app.models import AppMeta, FocusTopic, Habit, HealthGoal, LifeCard, UserSettings

HEALTH_HABITS = [
    ("health-sleep", "早睡", "sleep"),
    ("health-wake", "早起", "wake"),
    ("health-water", "喝水", "water"),
    ("health-skincare", "护肤", "skincare"),
    ("health-footbath", "泡脚", "footbath"),
    ("health-weigh", "称重", "weigh"),
    ("health-exercise", "运动", "exercise"),
    ("health-cooking", "做饭", "cooking"),
]

OTHER_TOPIC_ID = "other"
OTHER_TOPIC_NAME = "其他"


async def ensure_defaults(session: AsyncSession, user_id: str) -> None:
    """保证设置、8 项健康习惯、默认健康目标与固定主题「其他」存在。"""
    changed = False
    now = utc_now()

    settings_row = await session.scalar(
        select(UserSettings).where(UserSettings.user_id == user_id).limit(1)
    )
    if settings_row is None:
        session.add(
            UserSettings(
                id="default",
                user_id=user_id,
                off_work_time="18:00",
                created_at=now,
                updated_at=now,
            )
        )
        changed = True

    existing_habit_ids = set(
        (await session.scalars(select(Habit.id).where(Habit.user_id == user_id))).all()
    )
    for index, (habit_id, name, icon) in enumerate(HEALTH_HABITS):
        if habit_id not in existing_habit_ids:
            session.add(
                Habit(
                    id=habit_id,
                    user_id=user_id,
                    name=name,
                    icon=icon,
                    sort_order=100 + index,
                    domain="health",
                    created_at=now,
                    updated_at=now,
                )
            )
            changed = True

    goal = await session.scalar(
        select(HealthGoal).where(HealthGoal.user_id == user_id).limit(1)
    )
    if goal is None:
        session.add(
            HealthGoal(
                id="default",
                user_id=user_id,
                sleep_time="23:30",
                wake_time="09:00",
                water_target_ml=1200,
                created_at=now,
                updated_at=now,
            )
        )
        changed = True

    other_topic = await session.scalar(
        select(FocusTopic).where(
            FocusTopic.user_id == user_id, FocusTopic.id == OTHER_TOPIC_ID
        )
    )
    if other_topic is None:
        session.add(
            FocusTopic(
                id=OTHER_TOPIC_ID,
                user_id=user_id,
                name=OTHER_TOPIC_NAME,
                sort_order=0,
                built_in=True,
                created_at=now,
                updated_at=now,
            )
        )
        changed = True

    changed = await ensure_life_defaults(session, user_id) or changed

    if changed:
        await session.commit()


async def ensure_life_defaults(session: AsyncSession, user_id: str) -> bool:
    """生活页 4 篇初始示例仅在用户首次访问时注入，删空后不复活。"""
    marker = await session.get(AppMeta, (user_id, "life_cards_initialized"))
    if marker is not None:
        return False

    now = utc_now()
    existing = await session.scalar(
        select(LifeCard.id).where(LifeCard.user_id == user_id).limit(1)
    )
    base = parse_day_key(today_key())

    def day(offset: int) -> str:
        return (base - timedelta(days=offset)).isoformat()

    samples = [
        (
            "窗边的午后",
            day(0),
            "/life-cover-1.svg",
            ["日常", "随手记"],
            "<h2>慢下来的一个小时</h2><p>阳光落在书桌的一角，泡了一杯热茶，把手机反扣在桌上。什么也不赶，只是坐着发了会儿呆。</p><blockquote><p>生活不总是要被填满，留白也是一部分。</p></blockquote><p>后来顺手整理了窗台上的两盆绿植，给叶子擦了擦灰。</p>",
        ),
        (
            "周末去逛了旧书店",
            day(1),
            "/life-cover-2.svg",
            ["散步", "城市"],
            "<p>街角那家旧书店开门很晚，推门进去全是纸张和木头的味道。老板在柜台后慢慢整理一摞旧杂志，没有催人。</p><ul><li>翻到一本夹着干花的诗集</li><li>买了两张明信片，准备寄给朋友</li></ul><p>走出去的时候天刚好放晴，顺路绕河堤走了一圈。</p>",
        ),
        (
            "给房间换了一束花",
            day(3),
            "/life-cover-3.svg",
            ["生活", "家居"],
            "<p>路过花店挑了一小束洋甘菊，回家剪掉茎底，换进玻璃瓶里。屋里一下子亮了些。</p><p>顺带把桌面也收拾干净，丢掉攒了几天的旧票据。</p>",
        ),
        (
            "最近在读的一本小书",
            day(6),
            None,
            ["阅读", "摘录"],
            "<p>这本书写得很轻，适合睡前读两页。摘下喜欢的一句：</p><blockquote><p>把注意力放回眼前具体的小事，日子会变得可触摸一些。</p></blockquote><p>打算读完再写一篇短一点的读书笔记。</p>",
        ),
    ]
    if existing is None:
        for title, card_date, image_url, tags, content in samples:
            session.add(
                LifeCard(
                    id=new_id(),
                    user_id=user_id,
                    title=title,
                    date=card_date,
                    image_url=image_url,
                    tags=tags,
                    content=content,
                    created_at=now,
                    updated_at=now,
                )
            )
    session.add(AppMeta(user_id=user_id, key="life_cards_initialized", value="1"))
    return True
