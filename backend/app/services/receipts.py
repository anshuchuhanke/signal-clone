from sqlalchemy.orm import Session

from app.models import Message, MessageReceipt


def message_statuses(db: Session, messages: list[Message], me_id: int) -> dict[int, str]:
    """Status of MY messages, derived from the per-recipient receipt rows.

    read       -> every recipient has read_at set
    delivered  -> every recipient has delivered_at set
    sent       -> otherwise (stored on the server, not yet delivered to everyone)

    In a group, "delivered/read" means ALL other members (documented assumption).
    One query for all messages, instead of one per message.
    """
    mine = [m for m in messages if m.sender_id == me_id and m.type != "system"]
    if not mine:
        return {}

    rows = (
        db.query(MessageReceipt)
        .filter(MessageReceipt.message_id.in_([m.id for m in mine]))
        .all()
    )
    by_message: dict[int, list[MessageReceipt]] = {}
    for r in rows:
        by_message.setdefault(r.message_id, []).append(r)

    out: dict[int, str] = {}
    for m in mine:
        receipts = by_message.get(m.id, [])
        if receipts and all(r.read_at for r in receipts):
            out[m.id] = "read"
        elif receipts and all(r.delivered_at for r in receipts):
            out[m.id] = "delivered"
        else:
            out[m.id] = "sent"
    return out
