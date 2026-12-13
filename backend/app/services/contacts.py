from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.models import Contact, User


def ensure_user_contacts(db: Session, user: User) -> bool:
    other_user_ids = {
        row[0]
        for row in db.query(User.id).filter(User.id != user.id).all()
    }
    if not other_user_ids:
        return False

    existing = db.query(Contact.owner_id, Contact.contact_user_id).filter(
        or_(
            Contact.owner_id == user.id,
            Contact.contact_user_id == user.id,
        )
    ).all()
    outgoing = {
        contact_user_id
        for owner_id, contact_user_id in existing
        if owner_id == user.id
    }
    incoming = {
        owner_id
        for owner_id, contact_user_id in existing
        if contact_user_id == user.id
    }

    missing = []
    for other_user_id in other_user_ids:
        if other_user_id not in outgoing:
            missing.append(Contact(owner_id=user.id, contact_user_id=other_user_id))
        if other_user_id not in incoming:
            missing.append(Contact(owner_id=other_user_id, contact_user_id=user.id))

    if missing:
        db.add_all(missing)
        return True
    return False
