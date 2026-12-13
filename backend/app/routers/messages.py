from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.database import get_db, utcnow
from app.deps import get_current_user, require_member
from app.models import Attachment, Conversation, ConversationMember, Message, MessageReceipt, Reaction, User
from app.schemas.message import (
    AttachmentOut,
    MessageCreate,
    MessageOut,
    MessageSearchResult,
    ReactionCreate,
    ReactionOut,
)
from app.services.receipts import message_statuses
from app.ws.manager import connection_manager

router = APIRouter(prefix="/api/conversations", tags=["messages"])
actions_router = APIRouter(prefix="/api/messages", tags=["messages"])


@router.post("/{conv_id}/messages", response_model=MessageOut)
async def send_message(
    conv_id: int,
    payload: MessageCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    member = require_member(conv_id, user, db)
    body = payload.body.strip()
    if payload.type == "text" and not body:
        raise HTTPException(status_code=400, detail="Message cannot be empty")
    if payload.type == "text" and payload.attachment:
        raise HTTPException(status_code=422, detail="Text messages cannot include an attachment")
    if payload.type != "text" and not payload.attachment:
        raise HTTPException(status_code=422, detail="This message type requires an uploaded attachment")
    if payload.attachment:
        mime_type = payload.attachment.mime_type
        if payload.type == "image" and not mime_type.startswith("image/"):
            raise HTTPException(status_code=422, detail="Image messages require an image attachment")
        if payload.type == "audio" and not mime_type.startswith("audio/"):
            raise HTTPException(status_code=422, detail="Audio messages require an audio attachment")
        if payload.type == "file" and mime_type.startswith(("image/", "audio/")):
            raise HTTPException(status_code=422, detail="Use the matching image or audio message type")

    if payload.reply_to_id is not None:
        reply = db.query(Message).filter(
            Message.id == payload.reply_to_id,
            Message.conversation_id == conv_id,
            Message.deleted_at.is_(None),
        ).first()
        if reply is None:
            raise HTTPException(status_code=404, detail="Reply target not found")

    conversation = db.get(Conversation, conv_id)
    created_at = utcnow()
    message = Message(
        conversation_id=conv_id,
        sender_id=user.id,
        body=body,
        type=payload.type,
        reply_to_id=payload.reply_to_id,
        created_at=created_at,
        expires_at=(
            created_at + timedelta(seconds=conversation.disappearing_timer)
            if conversation and conversation.disappearing_timer
            else None
        ),
    )
    db.add(message)
    db.flush()
    if payload.attachment:
        db.add(Attachment(
            message_id=message.id,
            file_url=payload.attachment.file_url,
            mime_type=payload.attachment.mime_type,
            size=payload.attachment.size,
        ))

    other_members = db.query(ConversationMember).filter(
        ConversationMember.conversation_id == conv_id,
        ConversationMember.user_id != user.id,
    ).all()
    for recipient in other_members:
        db.add(MessageReceipt(message_id=message.id, user_id=recipient.user_id))

    member.last_read_message_id = message.id
    db.query(Conversation).filter(Conversation.id == conv_id).update(
        {"last_message_at": message.created_at}
    )
    db.commit()
    db.refresh(message)

    await connection_manager.send_to_users(
        [recipient.user_id for recipient in other_members],
        {
            "type": "message.new",
            "data": {
                "id": message.id,
                "conversation_id": message.conversation_id,
                "sender_id": message.sender_id,
                "sender_name": user.display_name,
                "body": message.body,
                "type": message.type,
                "reply_to_id": message.reply_to_id,
                "created_at": message.created_at.isoformat(),
                "expires_at": message.expires_at.isoformat() if message.expires_at else None,
                "attachment": payload.attachment.model_dump() if payload.attachment else None,
                "status": None,
            },
        },
    )

    return MessageOut(
        id=message.id,
        conversation_id=message.conversation_id,
        sender_id=message.sender_id,
        sender_name=user.display_name,
        body=message.body,
        type=message.type,
        reply_to_id=message.reply_to_id,
        created_at=message.created_at,
        expires_at=message.expires_at,
        attachment=(
            AttachmentOut(**payload.attachment.model_dump())
            if payload.attachment else None
        ),
        status="sent" if other_members else None,
    )


@router.get("/{conv_id}/messages", response_model=list[MessageOut])
def list_messages(
    conv_id: int,
    before: int | None = None,  # pagination: only messages with id < before
    limit: int = Query(50, ge=1, le=100),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_member(conv_id, user, db)

    q = db.query(Message).filter(
        Message.conversation_id == conv_id,
        Message.deleted_at.is_(None),
        or_(Message.expires_at.is_(None), Message.expires_at > utcnow()),
    )
    if before:
        q = q.filter(Message.id < before)
    rows = q.order_by(Message.id.desc()).limit(limit).all()
    rows.reverse()  # newest-first to fetch the latest page, oldest-first to display

    names = {
        u.id: u.display_name
        for u in db.query(User)
        .join(ConversationMember, ConversationMember.user_id == User.id)
        .filter(ConversationMember.conversation_id == conv_id)
    }
    statuses = message_statuses(db, rows, user.id)
    message_ids = [message.id for message in rows]
    attachment_by_message = {
        attachment.message_id: attachment
        for attachment in db.query(Attachment).filter(Attachment.message_id.in_(message_ids)).all()
    } if message_ids else {}
    reactions: dict[int, list[Reaction]] = {}
    if message_ids:
        for reaction in db.query(Reaction).filter(Reaction.message_id.in_(message_ids)).all():
            reactions.setdefault(reaction.message_id, []).append(reaction)
    return [
        MessageOut(
            id=m.id,
            conversation_id=m.conversation_id,
            sender_id=m.sender_id,
            sender_name=names.get(m.sender_id),
            body=m.body,
            type=m.type,
            reply_to_id=m.reply_to_id,
            created_at=m.created_at,
            expires_at=m.expires_at,
            attachment=(
                AttachmentOut(
                    file_url=attachment_by_message[m.id].file_url,
                    mime_type=attachment_by_message[m.id].mime_type,
                    size=attachment_by_message[m.id].size,
                )
                if m.id in attachment_by_message else None
            ),
            reactions=[
                ReactionOut(
                    emoji=emoji,
                    count=len(items),
                    reacted_by_me=any(reaction.user_id == user.id for reaction in items),
                )
                for emoji, items in _group_reactions(reactions.get(m.id, [])).items()
            ],
            status=statuses.get(m.id),
        )
        for m in rows
    ]


def _group_reactions(reactions: list[Reaction]) -> dict[str, list[Reaction]]:
    grouped: dict[str, list[Reaction]] = {}
    for reaction in reactions:
        grouped.setdefault(reaction.emoji, []).append(reaction)
    return grouped


REACTION_EMOJIS = {"👍", "❤️", "😂", "😮", "😢", "👏"}


@actions_router.get("/search", response_model=list[MessageSearchResult])
def search_messages(
    q: str = Query(min_length=1, max_length=200),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = q.strip()
    if not query:
        return []
    rows = (
        db.query(Message, Conversation, User)
        .join(Conversation, Conversation.id == Message.conversation_id)
        .join(User, User.id == Message.sender_id)
        .join(ConversationMember, ConversationMember.conversation_id == Conversation.id)
        .filter(
            ConversationMember.user_id == user.id,
            Message.body.ilike(f"%{query}%"),
            Message.type != "system",
            Message.deleted_at.is_(None),
            or_(Message.expires_at.is_(None), Message.expires_at > utcnow()),
        )
        .order_by(Message.id.desc())
        .limit(30)
        .all()
    )
    conversation_ids = {conversation.id for _, conversation, _ in rows}
    member_names: dict[int, str] = {}
    if conversation_ids:
        members = (
            db.query(ConversationMember.conversation_id, User.display_name)
            .join(User, User.id == ConversationMember.user_id)
            .filter(
                ConversationMember.conversation_id.in_(conversation_ids),
                ConversationMember.user_id != user.id,
            )
            .all()
        )
        for conversation_id, display_name in members:
            member_names[conversation_id] = display_name

    return [
        MessageSearchResult(
            id=message.id,
            conversation_id=conversation.id,
            conversation_name=(
                member_names.get(conversation.id, conversation.name or "Chat")
                if conversation.type == "direct"
                else conversation.name or "Group"
            ),
            sender_name=sender.display_name,
            body=message.body,
            created_at=message.created_at,
        )
        for message, conversation, sender in rows
    ]


@actions_router.post("/{message_id}/reactions")
async def add_reaction(
    message_id: int,
    payload: ReactionCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    message = db.get(Message, message_id)
    if not message or message.deleted_at:
        raise HTTPException(status_code=404, detail="Message not found")
    require_member(message.conversation_id, user, db)
    emoji = payload.emoji
    if emoji not in REACTION_EMOJIS:
        raise HTTPException(status_code=422, detail="Choose a supported reaction")
    reaction = db.get(Reaction, (message_id, user.id))
    if reaction:
        reaction.emoji = emoji
    else:
        db.add(Reaction(message_id=message_id, user_id=user.id, emoji=emoji))
    db.commit()
    await _broadcast_message_event(db, message, "reaction")
    return {"message_id": message_id, "emoji": emoji}


@actions_router.delete("/{message_id}/reactions")
async def remove_reaction(
    message_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    message = db.get(Message, message_id)
    if not message or message.deleted_at:
        raise HTTPException(status_code=404, detail="Message not found")
    require_member(message.conversation_id, user, db)
    reaction = db.get(Reaction, (message_id, user.id))
    if reaction:
        db.delete(reaction)
        db.commit()
    await _broadcast_message_event(db, message, "reaction")
    return {"ok": True}


@actions_router.delete("/{message_id}")
async def delete_message(
    message_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    message = db.get(Message, message_id)
    if not message or message.deleted_at or message.type == "system":
        raise HTTPException(status_code=404, detail="Message not found")
    require_member(message.conversation_id, user, db)
    if message.sender_id != user.id:
        raise HTTPException(status_code=403, detail="You can only delete your own messages")
    message.deleted_at = utcnow()
    db.commit()
    await _broadcast_message_event(db, message, "message.deleted")
    return {"ok": True}


async def _broadcast_message_event(db: Session, message: Message, event_type: str) -> None:
    members = db.query(ConversationMember.user_id).filter(
        ConversationMember.conversation_id == message.conversation_id
    ).all()
    await connection_manager.send_to_users(
        [member.user_id for member in members],
        {
            "type": event_type,
            "data": {"id": message.id, "conversation_id": message.conversation_id},
        },
    )


@router.post("/{conv_id}/read")
async def mark_read(conv_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """I opened the chat: move my read bookmark to the newest message and mark
    the receipts addressed to me as delivered + read. (Pushing this to the sender
    over WebSocket is added in the real-time step.)"""
    member = require_member(conv_id, user, db)
    member.last_read_message_id = (
        db.query(func.max(Message.id)).filter(Message.conversation_id == conv_id).scalar()
    )

    now = utcnow()
    in_this_chat = db.query(Message.id).filter(Message.conversation_id == conv_id)
    receipts = (
        db.query(MessageReceipt)
        .filter(
            MessageReceipt.user_id == user.id,
            MessageReceipt.read_at.is_(None),
            MessageReceipt.message_id.in_(in_this_chat),
        )
        .all()
    )
    for r in receipts:
        r.delivered_at = r.delivered_at or now
        r.read_at = now
    message_ids = [receipt.message_id for receipt in receipts]
    changed = db.query(Message).filter(Message.id.in_(message_ids)).all() if message_ids else []
    notifications = []
    for message in changed:
        status = message_statuses(db, [message], message.sender_id).get(message.id, "read")
        notifications.append((message.sender_id, message.id, status))
    db.commit()
    for sender_id, message_id, status in notifications:
        await connection_manager.send_to_user(
            sender_id,
            {
                "type": "message.status",
                "data": {"id": message_id, "conversation_id": conv_id, "status": status},
            },
        )
    return {"ok": True, "marked": len(receipts)}
