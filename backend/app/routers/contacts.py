from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.config import DEMO_DATA_ENABLED
from app.database import get_db
from app.deps import get_current_user
from app.models import Contact, User
from app.schemas.auth import ProfileUpdate, UserOut
from app.schemas.contact import ContactCreate, ContactOut

contacts_router = APIRouter(prefix="/api/contacts", tags=["contacts"])
users_router = APIRouter(prefix="/api/users", tags=["users"])


@users_router.patch("/me", response_model=UserOut)
def update_profile(
    payload: ProfileUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    changes = payload.model_dump(exclude_unset=True)
    if "display_name" in changes:
        display_name = (changes["display_name"] or "").strip()
        if not display_name:
            raise HTTPException(status_code=422, detail="Display name cannot be empty")
        user.display_name = display_name
    if "about" in changes:
        user.about = (changes["about"] or "").strip()
    if "avatar_url" in changes:
        user.avatar_url = changes["avatar_url"]
    db.commit()
    db.refresh(user)
    return user


@contacts_router.get("", response_model=list[ContactOut])
def list_contacts(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = (
        db.query(Contact, User)
        .join(User, Contact.contact_user_id == User.id)
        .filter(Contact.owner_id == user.id)
        .order_by(User.display_name)
        .all()
    )
    return [{"user": person, "nickname": contact.nickname} for contact, person in rows]


@contacts_router.post("", response_model=ContactOut, status_code=201)
def add_contact(
    payload: ContactCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.user_id == user.id:
        raise HTTPException(status_code=400, detail="You cannot add yourself as a contact")
    person = db.get(User, payload.user_id)
    if not person:
        raise HTTPException(status_code=404, detail="User not found")
    if person.is_demo and not DEMO_DATA_ENABLED:
        raise HTTPException(status_code=404, detail="User not found")
    contact = db.query(Contact).filter(
        Contact.owner_id == user.id,
        Contact.contact_user_id == person.id,
    ).first()
    if contact:
        raise HTTPException(status_code=409, detail="Contact already exists")

    contact = Contact(
        owner_id=user.id,
        contact_user_id=person.id,
        nickname=payload.nickname.strip() if payload.nickname else None,
    )
    db.add(contact)
    db.commit()
    return {"user": person, "nickname": contact.nickname}


@users_router.get("/search", response_model=list[UserOut])
def search_users(
    q: str = Query(min_length=1, max_length=80),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = q.strip()
    if not query:
        return []
    needle = f"%{query.lower()}%"
    people = db.query(User).filter(
            User.id != user.id,
            or_(
                User.display_name.ilike(needle),
                User.username.ilike(needle),
                User.phone.ilike(needle),
            ),
        )
    if not DEMO_DATA_ENABLED:
        people = people.filter(User.is_demo.is_(False))
    return (
        people
        .order_by(User.display_name)
        .limit(25)
        .all()
    )
