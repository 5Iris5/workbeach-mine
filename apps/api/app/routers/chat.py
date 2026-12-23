import logging
import re
from datetime import timedelta

from fastapi import Depends, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.chat_engine import ChatEngine, run_chat_turn
from app.config import get_settings
from app.date_utils import new_id, utc_now
from app.llm import run_llm_chat_turn
from app.deps import CleanRouter, get_ready_session, get_user_id
from app.models import ChatMessage, ChatSession, PendingAction
from app.schemas import (
    ChatMessageOut,
    ChatSendRequest,
    ChatSessionCreate,
    ChatSessionOut,
    ChatTurnResponse,
    PendingConfirmRequest,
    PendingConfirmResponse,
)

router = CleanRouter(prefix="/api/chat", tags=["chat"])
logger = logging.getLogger("one-day-chat")


async def _ensure_session(
    session_db: AsyncSession, user_id: str, session_id: str | None
) -> ChatSession:
    if session_id:
        existing = await session_db.scalar(
            select(ChatSession).where(
                ChatSession.id == session_id, ChatSession.user_id == user_id
            )
        )
        if existing is not None:
            return existing
    now = utc_now()
    created = ChatSession(
        id=new_id(),
        user_id=user_id,
        title="新对话",
        created_at=now,
        updated_at=now,
    )
    session_db.add(created)
    await session_db.flush()
    return created


@router.get("/sessions", response_model=list[ChatSessionOut])
async def list_sessions(
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    items = (
        await session.scalars(
            select(ChatSession).where(ChatSession.user_id == user_id)
        )
    ).all()
    return sorted(items, key=lambda item: item.updated_at, reverse=True)


@router.post("/sessions", response_model=ChatSessionOut, status_code=201)
async def create_session(
    payload: ChatSessionCreate,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    now = utc_now()
    title = (payload.title or "").strip() or "新对话"
    chat_session = ChatSession(
        id=new_id(),
        user_id=user_id,
        title=title,
        created_at=now,
        updated_at=now,
    )
    session.add(chat_session)
    await session.commit()
    await session.refresh(chat_session)
    return chat_session


@router.get("/messages", response_model=list[ChatMessageOut])
async def list_messages(
    sessionId: str | None = None,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    if not sessionId:
        raise HTTPException(status_code=400, detail="sessionId 必填")
    items = (
        await session.scalars(
            select(ChatMessage)
            .where(
                ChatMessage.user_id == user_id,
                ChatMessage.session_id == sessionId,
            )
            .order_by(ChatMessage.created_at.asc())
        )
    ).all()
    return list(items)


@router.post("", response_model=ChatTurnResponse, status_code=201)
async def send_message(
    payload: ChatSendRequest,
    response: Response,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    content = (payload.content or "").strip()
    if not content:
        raise HTTPException(status_code=400, detail="消息内容不能为空")

    chat_session = await _ensure_session(session, user_id, payload.session_id)
    now = utc_now()
    user_message = ChatMessage(
        id=new_id(),
        user_id=user_id,
        session_id=chat_session.id,
        role="user",
        content=content,
        push_preview=False,
        created_at=now,
        updated_at=now,
    )
    session.add(user_message)
    await session.flush()

    settings = get_settings()
    engine_used = "rules"
    if settings.llm_ready:
        try:
            reply = await run_llm_chat_turn(session, user_id, chat_session.id, content, settings)
            engine_used = "llm"
        except Exception as exc:  # noqa: BLE001 - 模型不可用时降级到规则引擎并留痕
            logger.warning("LLM 调用失败，降级到规则引擎：%s", exc)
            reply = await run_chat_turn(session, user_id, chat_session.id, content)
            engine_used = "rules-fallback"
    else:
        reply = await run_chat_turn(session, user_id, chat_session.id, content)
    response.headers["X-Chat-Engine"] = engine_used
    pending_action: PendingAction | None = reply.get("pendingAction")
    assistant_created = now + timedelta(milliseconds=1)
    assistant_message = ChatMessage(
        id=new_id(),
        user_id=user_id,
        session_id=chat_session.id,
        role="assistant",
        content=reply["content"],
        risk_level=reply.get("riskLevel"),
        actions=reply.get("actions"),
        clarification=reply.get("clarification"),
        daily_summary=reply.get("dailySummary"),
        push_preview=bool(
            reply.get("dailySummary") and re.search(r"推送|推到微信", content)
        ),
        pending_action_id=pending_action.id if pending_action is not None else None,
        created_at=assistant_created,
        updated_at=assistant_created,
    )
    session.add(assistant_message)

    clarification = reply.get("clarification") or {}
    if chat_session.title == "新对话" and not clarification.get("pendingActionId"):
        chat_session.title = content[:18]
    chat_session.updated_at = assistant_created

    await session.commit()
    await session.refresh(chat_session)
    await session.refresh(user_message)
    await session.refresh(assistant_message)
    return {
        "session": chat_session,
        "user_message": user_message,
        "assistant_message": assistant_message,
        "pending_action": pending_action,
    }


@router.delete("/pending-actions/{action_id}", status_code=204)
async def cancel_pending_action(
    action_id: str,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    pending = await session.scalar(
        select(PendingAction).where(
            PendingAction.id == action_id, PendingAction.user_id == user_id
        )
    )
    if pending is not None:
        pending.status = "canceled"
        pending.updated_at = utc_now()
        await session.commit()
    return Response(status_code=204)


@router.post("/pending-actions/{action_id}/confirm", response_model=PendingConfirmResponse)
async def confirm_pending_action(
    action_id: str,
    payload: PendingConfirmRequest,
    user_id: str = Depends(get_user_id),
    session: AsyncSession = Depends(get_ready_session),
):
    """供 MCP / CowAgent 显式确认 L2 待确认动作；必须 confirm=true 且 hash/有效期匹配。"""
    if not payload.confirm:
        raise HTTPException(status_code=400, detail="需要显式 confirm=true 才能执行待确认动作")
    pending = await session.scalar(
        select(PendingAction).where(
            PendingAction.id == action_id, PendingAction.user_id == user_id
        )
    )
    if pending is None:
        raise HTTPException(status_code=404, detail="待确认动作不存在")
    reply = await ChatEngine(session, user_id).consume_pending(pending)
    await session.commit()
    return reply
