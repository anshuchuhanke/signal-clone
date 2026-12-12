from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field


class PhoneIn(BaseModel):
    phone: str


class VerifyIn(BaseModel):
    phone: str
    otp: str


class RegisterIn(BaseModel):
    phone: str
    otp: str
    display_name: str = Field(min_length=1, max_length=60)
    avatar_url: str | None = None


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)  # allows building from a SQLAlchemy object
    id: int
    phone: str
    username: str | None
    display_name: str
    avatar_url: str | None
    about: str
    last_seen_at: datetime


class AuthOut(BaseModel):
    token: str
    user: UserOut


class VerifyOut(BaseModel):
    is_new_user: bool
    token: str | None = None
    user: UserOut | None = None