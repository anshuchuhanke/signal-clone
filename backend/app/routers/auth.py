import re
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db, utcnow
from app.deps import get_current_user
from app.models import User
from app.schemas.auth import AuthOut, PhoneIn, RegisterIn, UserOut, VerifyIn, VerifyOut
from app.security import create_access_token

router = APIRouter(prefix="/api/auth", tags=["auth"])

MOCK_OTP = "123456"


def normalize_phone(raw: str) -> str:
    phone = re.sub(r"[^\d+]", "", raw)  # keep only digits and "+"
    if len(re.sub(r"\D", "", phone)) < 7:
        raise HTTPException(status_code=422, detail="Enter a valid phone number")
    return phone


def check_otp(otp: str):
    if otp != MOCK_OTP:
        raise HTTPException(status_code=400, detail="Incorrect verification code")


@router.post("/request-otp")
def request_otp(body: PhoneIn, db: Session = Depends(get_db)):
    phone = normalize_phone(body.phone)
    exists = db.query(User).filter(User.phone == phone).first() is not None
    # A real app would send an SMS here. We mock it: the code is always 123456.
    return {"message": "Verification code sent", "is_registered": exists}


@router.post("/verify-otp", response_model=VerifyOut)
def verify_otp(body: VerifyIn, db: Session = Depends(get_db)):
    phone = normalize_phone(body.phone)
    check_otp(body.otp)
    user = db.query(User).filter(User.phone == phone).first()
    if not user:
        return VerifyOut(is_new_user=True)  # frontend now asks for name + avatar
    user.last_seen_at = utcnow()
    db.commit()
    return VerifyOut(is_new_user=False, token=create_access_token(user.id), user=user)


@router.post("/register", response_model=AuthOut)
def register(body: RegisterIn, db: Session = Depends(get_db)):
    phone = normalize_phone(body.phone)
    check_otp(body.otp)  # re-checked so nobody can skip verification
    if db.query(User).filter(User.phone == phone).first():
        raise HTTPException(status_code=409, detail="Phone number already registered")
    user = User(phone=phone, display_name=body.display_name.strip(), avatar_url=body.avatar_url)
    db.add(user)
    db.commit()
    db.refresh(user)  # loads the generated id and defaults
    return AuthOut(token=create_access_token(user.id), user=user)


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return user


@router.post("/logout")
def logout(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    # JWTs are stateless, so the real logout happens on the client (it deletes the token).
    user.last_seen_at = utcnow()
    db.commit()
    return {"ok": True}