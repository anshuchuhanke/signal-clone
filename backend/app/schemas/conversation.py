from datetime import datetime

from pydantic import BaseModel, Field

from app.schemas.auth import UserOut


class LastMessageOut(BaseModel):
    id: int
    sender_id: int
    sender_name: str | None = None
    body: str
    type: str
    created_at: datetime
    status: str | None = None  # only set when I sent it: sent | delivered | read


class ConversationOut(BaseModel):
    id: int
    type: str  # "direct" | "group"
    name: str  # the other person's name for direct chats
    avatar_url: str | None
    other_user: UserOut | None  # set for direct chats (used for last seen later)
    member_count: int
    last_message: LastMessageOut | None
    unread_count: int
    last_message_at: datetime
    disappearing_timer: int | None = None


class ConversationCreated(BaseModel):
    id: int
    type: str


class DirectConversationCreate(BaseModel):
    user_id: int


class GroupCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    member_ids: list[int] = Field(min_length=1, max_length=49)


class GroupUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    disappearing_timer: int | None = Field(default=None, ge=0, le=31_536_000)


class GroupMembersAdd(BaseModel):
    user_ids: list[int] = Field(min_length=1, max_length=49)


class GroupMemberOut(BaseModel):
    user: UserOut
    role: str
