from datetime import datetime
import re
from typing import Literal

from pydantic import BaseModel, Field, field_validator


class AttachmentCreate(BaseModel):
    file_url: str
    mime_type: str = Field(max_length=80)
    size: int = Field(gt=0, le=10 * 1024 * 1024)

    @field_validator("file_url")
    @classmethod
    def validate_upload_path(cls, value: str) -> str:
        if not re.fullmatch(r"/uploads/[0-9a-f]{32}\.(jpg|png|webp|gif|pdf|mp3|webm|ogg)", value):
            raise ValueError("Attachment must reference an uploaded file")
        return value


class MessageCreate(BaseModel):
    body: str = Field(default="", max_length=10000)
    type: Literal["text", "image", "file", "audio"] = "text"
    reply_to_id: int | None = None
    attachment: AttachmentCreate | None = None


class AttachmentOut(BaseModel):
    file_url: str
    mime_type: str
    size: int


class ReactionCreate(BaseModel):
    emoji: str = Field(min_length=1, max_length=16)


class ReactionOut(BaseModel):
    emoji: str
    count: int
    reacted_by_me: bool


class MessageSearchResult(BaseModel):
    id: int
    conversation_id: int
    conversation_name: str
    sender_name: str
    body: str
    created_at: datetime


class MessageOut(BaseModel):
    id: int
    conversation_id: int
    sender_id: int
    sender_name: str | None
    body: str
    type: str  # text | image | file | audio | system
    reply_to_id: int | None
    created_at: datetime
    expires_at: datetime | None = None
    attachment: AttachmentOut | None = None
    reactions: list[ReactionOut] = Field(default_factory=list)
    # Only set on MY messages: sent | delivered | read. ("sending" exists only in the browser.)
    status: str | None
