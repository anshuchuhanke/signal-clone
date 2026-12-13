from pydantic import BaseModel, Field

from app.schemas.auth import UserOut


class ContactCreate(BaseModel):
    user_id: int
    nickname: str | None = Field(default=None, max_length=60)


class ContactOut(BaseModel):
    user: UserOut
    nickname: str | None
