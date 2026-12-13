from contextlib import asynccontextmanager
import mimetypes
import os
from pathlib import Path
from uuid import uuid4

from fastapi import Depends, FastAPI, File, HTTPException, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import models  # noqa: F401  (importing registers every table)
from app.config import BETA_ALLOWED_EMAILS, DATA_DIR, DEMO_DATA_ENABLED, IS_PRODUCTION, SUPABASE_URL
from app.database import (
    Base,
    SessionLocal,
    engine,
    get_db,
    migrate_schema,
    utcnow,
    validate_production_storage,
)
from app.deps import authenticate_token, get_current_user, resolve_authenticated_user
from app.models import Attachment, ConversationMember, Message, MessageReceipt, User
from app.routers import auth, contacts, conversations, messages
from app.seed import seed
from app.services.receipts import message_statuses
from app.ws.manager import connection_manager

default_upload_dir = Path(DATA_DIR) / "uploads" if DATA_DIR else Path(__file__).resolve().parent.parent / "uploads"
UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR", default_upload_dir))
MAX_UPLOAD_BYTES = 10 * 1024 * 1024
ALLOWED_UPLOADS = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
    "application/pdf": ".pdf",
    "audio/mpeg": ".mp3",
    "audio/webm": ".webm",
    "audio/ogg": ".ogg",
}


@asynccontextmanager
async def lifespan(app: FastAPI):
    if IS_PRODUCTION and (not SUPABASE_URL or not BETA_ALLOWED_EMAILS):
        raise RuntimeError("Production requires SUPABASE_URL and BETA_ALLOWED_EMAILS")
    if IS_PRODUCTION and DEMO_DATA_ENABLED:
        raise RuntimeError("Production must not seed demo data; set SEED_DEMO_DATA=false")
    validate_production_storage()
    if IS_PRODUCTION and DATA_DIR and not UPLOAD_DIR.resolve().is_relative_to(Path(DATA_DIR).resolve()):
        raise RuntimeError("UPLOAD_DIR must be inside DATA_DIR")
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    Base.metadata.create_all(bind=engine)
    migrate_schema()
    with SessionLocal() as db:
        if DEMO_DATA_ENABLED:
            seed(db)
    yield


app = FastAPI(title="Signal Clone API", lifespan=lifespan)

# CORS: a browser blocks a page on one origin (localhost:3000 / *.vercel.app) from calling
# an API on another origin unless the API explicitly allows it.
origins = [origin.strip() for origin in os.getenv("CORS_ORIGINS", "http://localhost:3000").split(",")]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(contacts.contacts_router)
app.include_router(contacts.users_router)
app.include_router(conversations.router)
app.include_router(messages.router)
app.include_router(messages.actions_router)


@app.post("/api/upload")
async def upload_file(
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
):
    extension = ALLOWED_UPLOADS.get(file.content_type or "")
    if not extension:
        raise HTTPException(status_code=415, detail="This file type is not supported")
    content = await file.read(MAX_UPLOAD_BYTES + 1)
    if not content:
        raise HTTPException(status_code=400, detail="The uploaded file is empty")
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Files must be 10 MB or smaller")

    filename = f"{uuid4().hex}{extension}"
    destination = UPLOAD_DIR / filename
    destination.write_bytes(content)
    return {
        "file_url": f"/uploads/{filename}",
        "mime_type": file.content_type,
        "size": len(content),
    }


@app.get("/uploads/{filename}")
def download_file(
    filename: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if Path(filename).name != filename:
        raise HTTPException(status_code=404, detail="File not found")
    file_url = f"/uploads/{filename}"
    is_avatar = db.query(User.id).filter(User.avatar_url == file_url).first() is not None
    is_shared_attachment = (
        db.query(Attachment.id)
        .join(Message, Attachment.message_id == Message.id)
        .join(ConversationMember, ConversationMember.conversation_id == Message.conversation_id)
        .filter(
            Attachment.file_url == file_url,
            ConversationMember.user_id == user.id,
            Message.deleted_at.is_(None),
            (Message.expires_at.is_(None)) | (Message.expires_at > utcnow()),
        )
        .first()
        is not None
    )
    path = UPLOAD_DIR / filename
    if not path.is_file() or not (is_avatar or is_shared_attachment):
        raise HTTPException(status_code=404, detail="File not found")
    return FileResponse(
        path,
        media_type=mimetypes.guess_type(filename)[0] or "application/octet-stream",
        headers={
            "Cache-Control": "private, max-age=60",
            "X-Content-Type-Options": "nosniff",
        },
    )


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket, token: str):
    try:
        identity = authenticate_token(token)
    except HTTPException:
        await websocket.close(code=1008)
        return
    with SessionLocal() as db:
        try:
            user = resolve_authenticated_user(identity, db)
        except HTTPException:
            await websocket.close(code=1008)
            return
        user_id = user.id
        last_seen_at = user.last_seen_at.isoformat()
    was_online = connection_manager.is_online(user_id)
    await connection_manager.connect(user_id, websocket)
    try:
        with SessionLocal() as db:
            peer_ids = _conversation_peer_ids(db, user_id)
            online_peers = [peer_id for peer_id in peer_ids if connection_manager.is_online(peer_id)]
        for peer_id in online_peers:
            await connection_manager.send_to_user(
                user_id,
                {
                    "type": "presence",
                    "data": {"user_id": peer_id, "online": True},
                },
            )
        if not was_online:
            await connection_manager.send_to_users(
                peer_ids,
                {
                    "type": "presence",
                    "data": {"user_id": user_id, "online": True, "last_seen_at": last_seen_at},
                },
            )

        with SessionLocal() as db:
            pending = (
                db.query(MessageReceipt, Message)
                .join(Message, Message.id == MessageReceipt.message_id)
                .filter(
                    MessageReceipt.user_id == user_id,
                    MessageReceipt.delivered_at.is_(None),
                    Message.deleted_at.is_(None),
                )
                .all()
            )
            notifications = []
            now = utcnow()
            for receipt, message in pending:
                receipt.delivered_at = now
                status = message_statuses(db, [message], message.sender_id).get(message.id, "sent")
                notifications.append((message.sender_id, message.id, message.conversation_id, status))
            db.commit()
        for sender_id, message_id, conversation_id, status in notifications:
            await connection_manager.send_to_user(
                sender_id,
                {
                    "type": "message.status",
                    "data": {
                        "id": message_id,
                        "conversation_id": conversation_id,
                        "status": status,
                    },
                },
            )
        while True:
            event = await websocket.receive_json()
            if not isinstance(event, dict) or not isinstance(event.get("data"), dict):
                continue
            data = event["data"]
            event_type = event.get("type")

            if event_type == "typing.start" or event_type == "typing.stop":
                try:
                    conversation_id = int(data["conversation_id"])
                except (KeyError, TypeError, ValueError):
                    continue
                with SessionLocal() as db:
                    member = db.get(ConversationMember, (conversation_id, user_id))
                    if not member:
                        continue
                    members = db.query(ConversationMember.user_id).filter(
                        ConversationMember.conversation_id == conversation_id,
                        ConversationMember.user_id != user_id,
                    ).all()
                await connection_manager.send_to_users(
                    [row.user_id for row in members],
                    {
                        "type": "typing",
                        "data": {
                            "conversation_id": conversation_id,
                            "user_id": user_id,
                            "typing": event_type == "typing.start",
                        },
                    },
                )
            elif event_type == "message.delivered":
                try:
                    message_id = int(data["message_id"])
                except (KeyError, TypeError, ValueError):
                    continue
                with SessionLocal() as db:
                    message = db.get(Message, message_id)
                    receipt = db.get(MessageReceipt, (message_id, user_id))
                    if not message or not receipt or receipt.delivered_at:
                        continue
                    receipt.delivered_at = utcnow()
                    db.commit()
                    status = message_statuses(db, [message], message.sender_id).get(message_id, "sent")
                    sender_id = message.sender_id
                    conversation_id = message.conversation_id
                await connection_manager.send_to_user(
                    sender_id,
                    {
                        "type": "message.status",
                        "data": {
                            "id": message_id,
                            "conversation_id": conversation_id,
                            "status": status,
                        },
                    },
                )
            elif event_type == "message.read":
                try:
                    conversation_id = int(data["conversation_id"])
                except (KeyError, TypeError, ValueError):
                    continue
                with SessionLocal() as db:
                    member = db.get(ConversationMember, (conversation_id, user_id))
                    if not member:
                        continue
                    member.last_read_message_id = db.query(func.max(Message.id)).filter(
                        Message.conversation_id == conversation_id
                    ).scalar()
                    message_ids = db.query(Message.id).filter(
                        Message.conversation_id == conversation_id,
                        Message.sender_id != user_id,
                    ).subquery()
                    receipts = db.query(MessageReceipt).filter(
                        MessageReceipt.user_id == user_id,
                        MessageReceipt.message_id.in_(message_ids),
                        MessageReceipt.read_at.is_(None),
                    ).all()
                    now = utcnow()
                    for receipt in receipts:
                        receipt.delivered_at = receipt.delivered_at or now
                        receipt.read_at = now
                    ids = [receipt.message_id for receipt in receipts]
                    messages_read = db.query(Message).filter(Message.id.in_(ids)).all() if ids else []
                    notifications = [
                        (
                            message.sender_id,
                            message.id,
                            message_statuses(db, [message], message.sender_id).get(message.id, "read"),
                        )
                        for message in messages_read
                    ]
                    db.commit()
                for sender_id, message_id, status in notifications:
                    await connection_manager.send_to_user(
                        sender_id,
                        {
                            "type": "message.status",
                            "data": {
                                "id": message_id,
                                "conversation_id": conversation_id,
                                "status": status,
                            },
                        },
                    )
    except WebSocketDisconnect:
        pass
    finally:
        connection_manager.disconnect(user_id, websocket)
        if not connection_manager.is_online(user_id):
            with SessionLocal() as db:
                user = db.get(User, user_id)
                if user:
                    user.last_seen_at = utcnow()
                    last_seen_at = user.last_seen_at.isoformat()
                    db.commit()
                else:
                    last_seen_at = None
                peer_ids = _conversation_peer_ids(db, user_id)
            await connection_manager.send_to_users(
                peer_ids,
                {
                    "type": "presence",
                    "data": {"user_id": user_id, "online": False, "last_seen_at": last_seen_at},
                },
            )


def _conversation_peer_ids(db, user_id: int) -> list[int]:
    conversations = select(ConversationMember.conversation_id).where(
        ConversationMember.user_id == user_id
    )
    rows = db.query(ConversationMember.user_id).filter(
        ConversationMember.conversation_id.in_(conversations),
        ConversationMember.user_id != user_id,
    ).distinct().all()
    return [row.user_id for row in rows]


@app.get("/api/health")
def health():
    return {"status": "ok"}
