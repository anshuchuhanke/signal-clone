from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import ConversationMember, User
from app.security import decode_token

bearer = HTTPBearer(auto_error=False)


def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> User:
    user_id = decode_token(creds.credentials) if creds else None
    user = db.get(User, user_id) if user_id else None
    if not user:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return user


def require_member(conv_id: int, user: User, db: Session) -> ConversationMember:
    """Returns membership or a 404 so outsiders cannot learn about a private chat."""
    member = db.get(ConversationMember, (conv_id, user.id))
    if not member:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return member
