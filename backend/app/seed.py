import json
import logging
import os

from sqlalchemy.orm import Session

from app.models import (
    Attachment,
    Contact,
    Conversation,
    ConversationMember,
    Message,
    MessageReceipt,
    Reaction,
    User,
)

LEGACY_DEMO_PHONES = tuple(f"+1555010000{digit}" for digit in range(1, 9))
DEMO_GROUP_NAME = "Friends"
logger = logging.getLogger(__name__)


def load_demo_people() -> tuple[tuple[str, str], ...]:
    raw = os.getenv("DEMO_ACCOUNTS_JSON", "")
    if not raw:
        return ()
    try:
        configured = json.loads(raw)
    except json.JSONDecodeError as error:
        raise RuntimeError("DEMO_ACCOUNTS_JSON must contain a JSON array.") from error
    if not isinstance(configured, list):
        raise RuntimeError("DEMO_ACCOUNTS_JSON must contain a JSON array.")

    people = []
    for account in configured:
        if not isinstance(account, dict):
            raise RuntimeError("Each demo account must be a JSON object.")
        phone = account.get("phone")
        display_name = account.get("display_name")
        if (
            not isinstance(phone, str)
            or not phone.strip()
            or len(phone) > 20
            or not isinstance(display_name, str)
            or not display_name.strip()
            or len(display_name.strip()) > 60
        ):
            raise RuntimeError("Each demo account needs a phone and display_name.")
        people.append((phone.strip(), display_name.strip()))
    if len({phone for phone, _ in people}) != len(people):
        raise RuntimeError("DEMO_ACCOUNTS_JSON phone numbers must be unique.")
    if people and len(people) < 2:
        raise RuntimeError("Configure at least two demo accounts to create the group.")
    return tuple(people)


def remove_legacy_demo_data(db: Session) -> None:
    legacy_ids = {
        row[0]
        for row in db.query(User.id).filter(User.phone.in_(LEGACY_DEMO_PHONES)).all()
    }
    if not legacy_ids:
        return

    conversation_ids = {
        row[0]
        for row in db.query(ConversationMember.conversation_id)
        .filter(ConversationMember.user_id.in_(legacy_ids))
        .all()
    }
    conversation_ids.update(
        row[0]
        for row in db.query(Conversation.id)
        .filter(Conversation.created_by.in_(legacy_ids))
        .all()
    )
    conversation_ids.update(
        row[0]
        for row in db.query(Message.conversation_id)
        .filter(Message.sender_id.in_(legacy_ids))
        .all()
    )

    message_ids = set()
    if conversation_ids:
        message_ids = {
            row[0]
            for row in db.query(Message.id)
            .filter(Message.conversation_id.in_(conversation_ids))
            .all()
        }

    if message_ids:
        db.query(Message).filter(Message.reply_to_id.in_(message_ids)).update(
            {Message.reply_to_id: None},
            synchronize_session=False,
        )
        db.query(Attachment).filter(Attachment.message_id.in_(message_ids)).delete(
            synchronize_session=False
        )
        db.query(Reaction).filter(Reaction.message_id.in_(message_ids)).delete(
            synchronize_session=False
        )
        db.query(MessageReceipt).filter(MessageReceipt.message_id.in_(message_ids)).delete(
            synchronize_session=False
        )
        db.query(Message).filter(Message.id.in_(message_ids)).delete(synchronize_session=False)

    db.query(Reaction).filter(Reaction.user_id.in_(legacy_ids)).delete(synchronize_session=False)
    db.query(MessageReceipt).filter(MessageReceipt.user_id.in_(legacy_ids)).delete(
        synchronize_session=False
    )
    if conversation_ids:
        db.query(ConversationMember).filter(
            ConversationMember.conversation_id.in_(conversation_ids)
        ).delete(synchronize_session=False)
        db.query(Conversation).filter(Conversation.id.in_(conversation_ids)).delete(
            synchronize_session=False
        )
    db.query(Contact).filter(
        (Contact.owner_id.in_(legacy_ids)) | (Contact.contact_user_id.in_(legacy_ids))
    ).delete(synchronize_session=False)
    db.query(User).filter(User.id.in_(legacy_ids)).delete(synchronize_session=False)
    db.flush()
    db.expunge_all()


def seed(db: Session) -> None:
    demo_people = load_demo_people()
    if not demo_people:
        logger.warning(
            "DEMO_ACCOUNTS_JSON is not configured; demo users, contacts, and the Friends group were not seeded."
        )
        return

    remove_legacy_demo_data(db)

    users: dict[str, User] = {}
    for phone, display_name in demo_people:
        user = db.query(User).filter(User.phone == phone).one_or_none()
        if user is None:
            user = User(phone=phone, display_name=display_name)
            db.add(user)
        users[phone] = user
    db.flush()

    people = list(users.values())
    for owner in people:
        for contact in people:
            if owner.id == contact.id:
                continue
            exists = db.query(Contact.id).filter_by(
                owner_id=owner.id,
                contact_user_id=contact.id,
            ).first()
            if not exists:
                db.add(Contact(owner_id=owner.id, contact_user_id=contact.id))

    member_ids = {user.id for user in people}
    existing_groups = db.query(Conversation).filter_by(
        type="group",
        name=DEMO_GROUP_NAME,
    )
    if not any(
        {member.user_id for member in conversation.members} == member_ids
        for conversation in existing_groups
    ):
        admin = users[demo_people[0][0]]
        group = Conversation(
            type="group",
            name=DEMO_GROUP_NAME,
            created_by=admin.id,
            members=[
                ConversationMember(
                    user_id=user.id,
                    role="admin" if user.id == admin.id else "member",
                )
                for user in people
            ],
        )
        db.add(group)

    db.commit()
