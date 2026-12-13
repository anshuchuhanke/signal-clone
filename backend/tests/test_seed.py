import json
import os
import unittest
from unittest.mock import patch

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models
from app.database import Base
from app.seed import DEMO_GROUP_NAME, LEGACY_DEMO_PHONES, seed
from app.models import (
    Attachment,
    Contact,
    Conversation,
    ConversationMember,
    Message,
    MessageReceipt,
    Reaction,
    User,
)


class DemoSeedTests(unittest.TestCase):
    demo_people = (
        ("+15550101001", "Demo Me"),
        ("+15550101002", "Demo One"),
        ("+15550101003", "Demo Two"),
        ("+15550101004", "Demo Three"),
        ("+15550101005", "Demo Four"),
        ("+15550101006", "Demo Five"),
    )

    def setUp(self):
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(bind=self.engine)
        self.session_factory = sessionmaker(bind=self.engine)

    def tearDown(self):
        Base.metadata.drop_all(bind=self.engine)
        self.engine.dispose()

    def test_seed_warns_when_demo_accounts_are_not_configured(self):
        with self.session_factory() as db:
            with patch.dict(os.environ, {"DEMO_ACCOUNTS_JSON": ""}):
                with self.assertLogs("app.seed", level="WARNING") as captured:
                    seed(db)

        self.assertIn("DEMO_ACCOUNTS_JSON is not configured", captured.output[0])

    def test_seed_creates_demo_members_contacts_and_one_group_idempotently(self):
        with self.session_factory() as db:
            with patch.dict(os.environ, {"DEMO_ACCOUNTS_JSON": json.dumps([
                {"phone": phone, "display_name": name}
                for phone, name in self.demo_people
            ])}):
                seed(db)
                seed(db)

            users = db.query(User).filter(
                User.phone.in_([phone for phone, _ in self.demo_people])
            ).all()
            self.assertEqual(len(users), 6)
            self.assertEqual(
                {user.phone: user.display_name for user in users},
                dict(self.demo_people),
            )
            group = db.query(Conversation).filter_by(
                type="group",
                name=DEMO_GROUP_NAME,
            ).one()
            self.assertEqual({member.user_id for member in group.members}, {user.id for user in users})
            self.assertEqual(db.query(Contact).count(), 30)

    def test_seed_removes_only_legacy_demo_accounts_and_their_chat_data(self):
        with self.session_factory() as db:
            old_me = User(phone=LEGACY_DEMO_PHONES[0], display_name="Old demo")
            old_friend = User(phone=LEGACY_DEMO_PHONES[1], display_name="Old friend")
            db.add_all([old_me, old_friend])
            db.flush()
            old_chat = Conversation(
                type="group",
                name="Old sample group",
                created_by=old_me.id,
                members=[
                    ConversationMember(user_id=old_me.id, role="admin"),
                    ConversationMember(user_id=old_friend.id),
                ],
            )
            db.add(old_chat)
            db.flush()
            message = Message(
                conversation_id=old_chat.id,
                sender_id=old_me.id,
                body="Old sample message",
            )
            db.add(message)
            db.flush()
            db.add_all([
                Attachment(
                    message_id=message.id,
                    file_url="/uploads/old-sample.png",
                    mime_type="image/png",
                    size=1,
                ),
                MessageReceipt(message_id=message.id, user_id=old_friend.id),
                Reaction(message_id=message.id, user_id=old_friend.id, emoji="👍"),
            ])
            db.commit()

            with patch.dict(os.environ, {"DEMO_ACCOUNTS_JSON": json.dumps([
                {"phone": phone, "display_name": name}
                for phone, name in self.demo_people
            ])}):
                seed(db)

            self.assertEqual(
                db.query(User).filter(User.phone.in_(LEGACY_DEMO_PHONES)).count(),
                0,
            )
            self.assertEqual(db.query(Conversation).filter_by(name="Old sample group").count(), 0)
            self.assertEqual(db.query(Message).filter_by(body="Old sample message").count(), 0)
            self.assertEqual(db.query(Attachment).filter_by(file_url="/uploads/old-sample.png").count(), 0)
            self.assertEqual(db.query(Conversation).filter_by(name=DEMO_GROUP_NAME).count(), 1)
