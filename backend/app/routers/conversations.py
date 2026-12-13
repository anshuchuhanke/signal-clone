from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session, aliased, joinedload

from app.config import DEMO_DATA_ENABLED
from app.database import get_db, utcnow
from app.deps import get_current_user, require_member
from app.models import Conversation, ConversationMember, Message, User
from app.schemas.conversation import (
    ConversationCreated,
    ConversationOut,
    DirectConversationCreate,
    GroupCreate,
    GroupMemberOut,
    GroupMembersAdd,
    GroupUpdate,
    LastMessageOut,
)
from app.services.receipts import message_statuses
from app.ws.manager import connection_manager

router = APIRouter(prefix="/api/conversations", tags=["conversations"])


def _append_system_message(db: Session, conversation: Conversation, actor: User, body: str) -> None:
    db.add(Message(
        conversation_id=conversation.id,
        sender_id=actor.id,
        body=body,
        type="system",
        created_at=utcnow(),
    ))
    conversation.last_message_at = utcnow()


def _require_group_admin(conv_id: int, user: User, db: Session) -> tuple[Conversation, ConversationMember]:
    membership = require_member(conv_id, user, db)
    conversation = db.get(Conversation, conv_id)
    if not conversation or conversation.type != "group":
        raise HTTPException(status_code=404, detail="Group not found")
    if membership.role != "admin":
        raise HTTPException(status_code=403, detail="Only group admins can do that")
    return conversation, membership


@router.post("/direct", response_model=ConversationCreated)
def create_direct(
    payload: DirectConversationCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.user_id == user.id:
        raise HTTPException(status_code=400, detail="You cannot start a chat with yourself")
    other = db.get(User, payload.user_id)
    if not other or (other.is_demo and not DEMO_DATA_ENABLED):
        raise HTTPException(status_code=404, detail="User not found")

    mine = aliased(ConversationMember)
    theirs = aliased(ConversationMember)
    existing = (
        db.query(Conversation)
        .join(mine, mine.conversation_id == Conversation.id)
        .join(theirs, theirs.conversation_id == Conversation.id)
        .filter(
            Conversation.type == "direct",
            mine.user_id == user.id,
            theirs.user_id == other.id,
        )
        .first()
    )
    if existing:
        return ConversationCreated(id=existing.id, type=existing.type)

    conversation = Conversation(
        type="direct",
        created_by=user.id,
        last_message_at=utcnow(),
        members=[
            ConversationMember(user_id=user.id, role="member"),
            ConversationMember(user_id=other.id, role="member"),
        ],
    )
    db.add(conversation)
    db.commit()
    db.refresh(conversation)
    return ConversationCreated(id=conversation.id, type=conversation.type)


@router.post("/group", response_model=ConversationCreated, status_code=201)
async def create_group(
    payload: GroupCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    name = payload.name.strip()
    if not name:
        raise HTTPException(status_code=422, detail="Group name cannot be empty")
    member_ids = set(payload.member_ids) - {user.id}
    if not member_ids:
        raise HTTPException(status_code=422, detail="Select at least one other member")
    people = db.query(User).filter(User.id.in_(member_ids)).all()
    if len(people) != len(member_ids) or (
        not DEMO_DATA_ENABLED and any(person.is_demo for person in people)
    ):
        raise HTTPException(status_code=404, detail="One or more users were not found")

    conversation = Conversation(
        type="group",
        name=name,
        created_by=user.id,
        last_message_at=utcnow(),
        members=[
            ConversationMember(user_id=member.id, role="member")
            for member in people
        ] + [ConversationMember(user_id=user.id, role="admin")],
    )
    db.add(conversation)
    db.flush()
    _append_system_message(db, conversation, user, f"{user.display_name} created the group.")
    db.commit()
    db.refresh(conversation)
    await connection_manager.send_to_users(
        [member.id for member in people],
        {
            "type": "group.updated",
            "data": {"conversation_id": conversation.id, "action": "created"},
        },
    )
    return ConversationCreated(id=conversation.id, type=conversation.type)


@router.get("/{conv_id}/members", response_model=list[GroupMemberOut])
def list_members(
    conv_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_member(conv_id, user, db)
    conversation = db.get(Conversation, conv_id)
    if not conversation or conversation.type != "group":
        raise HTTPException(status_code=404, detail="Group not found")
    members = (
        db.query(ConversationMember)
        .filter(ConversationMember.conversation_id == conv_id)
        .all()
    )
    return [{"user": member.user, "role": member.role} for member in members]


@router.post("/{conv_id}/members", status_code=200)
async def add_members(
    conv_id: int,
    payload: GroupMembersAdd,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conversation, _ = _require_group_admin(conv_id, user, db)
    requested_ids = set(payload.user_ids)
    existing_ids = {
        row.user_id
        for row in db.query(ConversationMember.user_id).filter(
            ConversationMember.conversation_id == conv_id
        ).all()
    }
    new_ids = requested_ids - existing_ids
    people = db.query(User).filter(User.id.in_(new_ids)).all() if new_ids else []
    if len(people) != len(new_ids) or (
        not DEMO_DATA_ENABLED and any(person.is_demo for person in people)
    ):
        raise HTTPException(status_code=404, detail="One or more users were not found")
    for person in people:
        db.add(ConversationMember(conversation_id=conv_id, user_id=person.id, role="member"))
        _append_system_message(db, conversation, user, f"{user.display_name} added {person.display_name}.")
    db.commit()
    all_member_ids = [
        row.user_id
        for row in db.query(ConversationMember.user_id).filter(
            ConversationMember.conversation_id == conv_id
        ).all()
    ]
    await connection_manager.send_to_users(
        all_member_ids,
        {"type": "group.updated", "data": {"conversation_id": conv_id, "action": "members"}},
    )
    return {"added": [person.id for person in people]}


@router.delete("/{conv_id}/members/{member_id}")
async def remove_member(
    conv_id: int,
    member_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conversation, _ = _require_group_admin(conv_id, user, db)
    target = db.get(ConversationMember, (conv_id, member_id))
    if not target:
        raise HTTPException(status_code=404, detail="Member not found")
    if target.role == "admin":
        admins = db.query(ConversationMember).filter(
            ConversationMember.conversation_id == conv_id,
            ConversationMember.role == "admin",
        ).count()
        if admins <= 1:
            raise HTTPException(status_code=400, detail="A group must keep at least one admin")
    target_user = db.get(User, member_id)
    member_ids = [
        row.user_id
        for row in db.query(ConversationMember.user_id).filter(
            ConversationMember.conversation_id == conv_id
        ).all()
    ]
    db.delete(target)
    _append_system_message(db, conversation, user, f"{user.display_name} removed {target_user.display_name}.")
    db.commit()
    await connection_manager.send_to_users(
        member_ids,
        {"type": "group.updated", "data": {"conversation_id": conv_id, "action": "members"}},
    )
    return {"removed": member_id}


@router.patch("/{conv_id}")
async def update_group(
    conv_id: int,
    payload: GroupUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    member = require_member(conv_id, user, db)
    conversation = db.get(Conversation, conv_id)
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")
    changes = payload.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(status_code=422, detail="Provide a setting to update")

    if "name" in changes:
        if conversation.type != "group":
            raise HTTPException(status_code=400, detail="Only group names can be changed")
        if member.role != "admin":
            raise HTTPException(status_code=403, detail="Only group admins can rename the group")
        name = (changes["name"] or "").strip()
        if not name:
            raise HTTPException(status_code=422, detail="Group name cannot be empty")
        conversation.name = name
        _append_system_message(db, conversation, user, f"{user.display_name} changed the group name to {name}.")

    if "disappearing_timer" in changes:
        seconds = changes["disappearing_timer"] or None
        conversation.disappearing_timer = seconds
        duration = f"{seconds} seconds" if seconds else "off"
        _append_system_message(
            db,
            conversation,
            user,
            f"{user.display_name} set disappearing messages to {duration}.",
        )
    db.commit()
    member_ids = [
        row.user_id
        for row in db.query(ConversationMember.user_id).filter(
            ConversationMember.conversation_id == conv_id
        ).all()
    ]
    await connection_manager.send_to_users(
        member_ids,
        {
            "type": "group.updated" if conversation.type == "group" else "conversation.updated",
            "data": {"conversation_id": conv_id},
        },
    )
    return {
        "id": conversation.id,
        "name": conversation.name,
        "disappearing_timer": conversation.disappearing_timer,
    }


@router.get("", response_model=list[ConversationOut])
def list_conversations(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    # All chats I'm a member of, newest activity first. joinedload fetches members and
    # their users in the same query instead of one extra query per chat.
    convs = (
        db.query(Conversation)
        .join(ConversationMember, ConversationMember.conversation_id == Conversation.id)
        .filter(ConversationMember.user_id == user.id)
        .options(joinedload(Conversation.members).joinedload(ConversationMember.user))
        .order_by(Conversation.last_message_at.desc())
        .all()
    )

    result = []
    for c in convs:
        mine = next(m for m in c.members if m.user_id == user.id)
        other = None
        if c.type == "direct":
            other = next((m.user for m in c.members if m.user_id != user.id), None)

        last = (
            db.query(Message)
            .filter(
                Message.conversation_id == c.id,
                Message.deleted_at.is_(None),
                (Message.expires_at.is_(None) | (Message.expires_at > utcnow())),
            )
            .order_by(Message.id.desc())
            .first()
        )
        last_out = None
        if last:
            names = {m.user_id: m.user.display_name for m in c.members}
            last_out = LastMessageOut(
                id=last.id,
                sender_id=last.sender_id,
                sender_name=names.get(last.sender_id),
                body=last.body,
                type=last.type,
                created_at=last.created_at,
                status=message_statuses(db, [last], user.id).get(last.id),
            )

        # Unread = messages from others after my "read up to here" bookmark.
        unread = (
            db.query(func.count(Message.id))
            .filter(
                Message.conversation_id == c.id,
                Message.sender_id != user.id,
                Message.type != "system",
                Message.deleted_at.is_(None),
                (Message.expires_at.is_(None) | (Message.expires_at > utcnow())),
                Message.id > (mine.last_read_message_id or 0),
            )
            .scalar()
        )
        result.append(
            ConversationOut(
                id=c.id,
                type=c.type,
                name=other.display_name if other else (c.name or "Group"),
                avatar_url=other.avatar_url if other else c.avatar_url,
                other_user=other,
                member_count=len(c.members),
                last_message=last_out,
                unread_count=unread,
                last_message_at=c.last_message_at,
                disappearing_timer=c.disappearing_timer,
            )
        )
    return result
