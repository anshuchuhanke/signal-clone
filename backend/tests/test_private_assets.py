import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from uuid import uuid4

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.main import download_file
from app.models import Attachment, Conversation, ConversationMember, Message, User


class PrivateAssetTests(unittest.TestCase):
    def test_attachment_download_requires_active_conversation_membership(self):
        engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(engine)

        with tempfile.TemporaryDirectory(prefix="signal-private-assets-") as temp_dir:
            filename = f"{uuid4().hex}.pdf"
            file_path = Path(temp_dir) / filename
            file_path.write_bytes(b"test file")
            file_url = f"/uploads/{filename}"

            with Session(engine) as db:
                sender = User(email="sender@example.com", auth_subject=str(uuid4()), display_name="Sender")
                recipient = User(email="friend@example.com", auth_subject=str(uuid4()), display_name="Friend")
                outsider = User(email="outsider@example.com", auth_subject=str(uuid4()), display_name="Outsider")
                conversation = Conversation(
                    type="direct",
                    members=[
                        ConversationMember(user=sender),
                        ConversationMember(user=recipient),
                    ],
                )
                db.add_all([sender, recipient, outsider, conversation])
                db.flush()
                message = Message(
                    conversation_id=conversation.id,
                    sender_id=sender.id,
                    body="",
                    type="file",
                )
                db.add(message)
                db.flush()
                db.add(Attachment(
                    message_id=message.id,
                    file_url=file_url,
                    mime_type="application/pdf",
                    size=len(b"test file"),
                ))
                db.commit()

                with patch("app.main.UPLOAD_DIR", Path(temp_dir)):
                    response = download_file(filename, recipient, db)
                    self.assertEqual(Path(response.path), file_path)
                    with self.assertRaises(HTTPException) as raised:
                        download_file(filename, outsider, db)
                    self.assertEqual(raised.exception.status_code, 404)

                    message.deleted_at = message.created_at
                    db.commit()
                    with self.assertRaises(HTTPException):
                        download_file(filename, recipient, db)

        engine.dispose()


if __name__ == "__main__":
    unittest.main()
