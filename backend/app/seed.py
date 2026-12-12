from datetime import timedelta
from sqlalchemy.orm import Session
from app.database import utcnow
from app.models import (
    User, Contact, Conversation, ConversationMember, Message, MessageReceipt,
)


def add_message(conv: Conversation, sender: User, body: str, minutes_ago: int,
                status: str, db: Session):
    """status: 'sent' | 'delivered' | 'read' (what the recipients have done)."""
    ts = utcnow() - timedelta(minutes=minutes_ago)
    msg = Message(conversation_id=conv.id, sender_id=sender.id, body=body, created_at=ts)
    db.add(msg)
    db.flush()  # flush so msg.id exists
    for m in conv.members:
        if m.user_id == sender.id:
            m.last_read_message_id = msg.id  # your own messages are "read" by you
            continue
        receipt = MessageReceipt(message_id=msg.id, user_id=m.user_id)
        if status in ("delivered", "read"):
            receipt.delivered_at = ts
        if status == "read":
            receipt.read_at = ts
            m.last_read_message_id = msg.id
        db.add(receipt)
    conv.last_message_at = ts


def make_conv(db: Session, kind: str, members: list[User], admin: User | None = None,
              name: str | None = None) -> Conversation:
    conv = Conversation(
        type=kind, name=name, created_by=admin.id if admin else None,
        members=[
            ConversationMember(user_id=u.id, role="admin" if admin and u.id == admin.id else "member")
            for u in members
        ],
    )
    db.add(conv)
    db.flush()
    return conv


def seed(db: Session):
    if db.query(User).count() > 0:
        return  # already seeded so now duplicated added

    people = [
        ("+15550100001", "You (Demo)"), ("+15550100002", "Aarav Sharma"),
        ("+15550100003", "Priya Patel"), ("+15550100004", "Rohan Mehta"),
        ("+15550100005", "Sneha Iyer"), ("+15550100006", "Kabir Singh"),
        ("+15550100007", "Ananya Rao"), ("+15550100008", "Vikram Nair"),
    ]
    users = []
    for i, (phone, name) in enumerate(people):
        u = User(phone=phone, display_name=name,
                 last_seen_at=utcnow() - timedelta(minutes=i * 37)) #making it realistic timestamp
        db.add(u)
        users.append(u)
    db.flush() #it is like git add , their primary keys are assigned but are not commited yet and are ready to be
    me, aarav, priya, rohan, sneha, kabir, ananya, vikram = users

    for u in users[1:]:  # you have everyone saved as a contact
        db.add(Contact(owner_id=me.id, contact_user_id=u.id))

    # Direct chats
    c = make_conv(db, "direct", [me, aarav])
    add_message(c, aarav, "Hey! Did you finish the assignment?", 300, "read", db)
    add_message(c, me, "Almost, working on the backend now", 295, "read", db)
    add_message(c, aarav, "Nice, send me the repo link when done", 290, "read", db)
    add_message(c, aarav, "Also are we still on for tomorrow?", 12, "delivered", db)  # unread for me

    c = make_conv(db, "direct", [me, priya])
    add_message(c, me, "Happy birthday Priya!", 1500, "read", db)
    add_message(c, priya, "Thank you so much!", 1490, "read", db)

    c = make_conv(db, "direct", [me, rohan])
    add_message(c, rohan, "Can you review my PR?", 90, "read", db)
    add_message(c, me, "Sure, give me 10 minutes", 85, "delivered", db)

    c = make_conv(db, "direct", [me, sneha])
    add_message(c, sneha, "Lunch today?", 40, "delivered", db)
    add_message(c, sneha, "I'm near the usual place", 38, "delivered", db)

    c = make_conv(db, "direct", [me, kabir])
    add_message(c, me, "Sent you the notes", 2900, "sent", db)

    # Groups
    c = make_conv(db, "group", [me, aarav, priya, rohan], admin=me, name="Weekend Trip")
    add_message(c, me, "Let's plan the trip this weekend", 600, "read", db)
    add_message(c, priya, "I'm in!", 580, "read", db)
    add_message(c, rohan, "Which place are we going to?", 570, "read", db)
    add_message(c, aarav, "How about Manali?", 20, "delivered", db)

    c = make_conv(db, "group", [aarav, me, sneha, ananya, vikram], admin=aarav, name="Project Team")
    add_message(c, aarav, "Standup at 10 tomorrow", 200, "read", db)
    add_message(c, ananya, "Works for me", 190, "read", db)
    add_message(c, vikram, "Same here", 185, "read", db)

    db.commit()