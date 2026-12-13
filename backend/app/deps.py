from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import BETA_ALLOWED_EMAILS
from app.database import get_db
from app.models import ConversationMember, User
from app.security import AuthIdentity, AuthProviderUnavailable, InvalidAccessToken, decode_token

bearer = HTTPBearer(auto_error=False)


def authenticate_token(token: str) -> AuthIdentity:
    try:
        identity = decode_token(token)
    except AuthProviderUnavailable as error:
        raise HTTPException(status_code=503, detail="Authentication is temporarily unavailable") from error
    except InvalidAccessToken as error:
        raise HTTPException(status_code=401, detail="Not authenticated") from error
    if not BETA_ALLOWED_EMAILS:
        raise HTTPException(status_code=503, detail="Beta access is not configured")
    if identity.email not in BETA_ALLOWED_EMAILS:
        raise HTTPException(status_code=403, detail="This account is not invited to the beta")
    return identity


def resolve_authenticated_user(identity: AuthIdentity, db: Session) -> User:
    user = db.query(User).filter(User.auth_subject == identity.subject).first()
    if user:
        if user.email != identity.email:
            user.email = identity.email
            db.commit()
        return user

    existing_email = db.query(User).filter(User.email == identity.email).first()
    if existing_email:
        raise HTTPException(status_code=409, detail="This email is already linked to another account")

    fallback_name = identity.email.partition("@")[0].strip() or "New user"
    user = User(
        auth_subject=identity.subject,
        email=identity.email,
        display_name=(identity.display_name or fallback_name)[:60],
    )
    db.add(user)
    try:
        db.commit()
        db.refresh(user)
    except IntegrityError:
        db.rollback()
        user = db.query(User).filter(User.auth_subject == identity.subject).first()
        if not user:
            raise HTTPException(status_code=409, detail="Could not create this account")
    return user


def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> User:
    """Verify a Supabase session and resolve its allowlisted app user."""
    if not creds:
        raise HTTPException(status_code=401, detail="Not authenticated")
    identity = authenticate_token(creds.credentials)
    return resolve_authenticated_user(identity, db)


def require_member(conv_id: int, user: User, db: Session) -> ConversationMember:
    """Returns my membership row, or 404 so outsiders can't learn that the chat exists."""
    member = db.get(ConversationMember, (conv_id, user.id))
    if not member:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return member
