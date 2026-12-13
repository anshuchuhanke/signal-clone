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


class ProfileUpdate(BaseModel):
    display_name: str | None = Field(default=None, min_length=1, max_length=60)
    about: str | None = Field(default=None, max_length=140)
    avatar_url: str | None = Field(default=None, max_length=255)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    phone: str | None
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
