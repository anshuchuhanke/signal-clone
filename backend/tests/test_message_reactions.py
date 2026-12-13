import unittest

from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.deps import get_current_user
from app.models import Conversation, ConversationMember, Message, Reaction, User
from app.routers.messages import actions_router


class MessageReactionTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(bind=self.engine)
        self.session_factory = sessionmaker(bind=self.engine)
        with self.session_factory() as db:
            user = User(phone="+15550106661", display_name="Reacting User")
            other = User(phone="+15550106662", display_name="Other User")
            db.add_all([user, other])
            db.flush()
            conversation = Conversation(type="direct", created_by=user.id)
            db.add(conversation)
            db.flush()
            db.add_all([
                ConversationMember(conversation_id=conversation.id, user_id=user.id),
                ConversationMember(conversation_id=conversation.id, user_id=other.id),
            ])
            message = Message(
                conversation_id=conversation.id,
                sender_id=other.id,
                body="React to this",
            )
            db.add(message)
            db.commit()
            self.user_id = user.id
            self.message_id = message.id

        def override_get_db():
            with self.session_factory() as db:
                yield db

        def override_current_user(db: Session = Depends(get_db)):
            return db.get(User, self.user_id)

        app = FastAPI()
        app.include_router(actions_router)
        app.dependency_overrides[get_db] = override_get_db
        app.dependency_overrides[get_current_user] = override_current_user
        self.client = TestClient(app)

    def tearDown(self):
        self.client.close()
        Base.metadata.drop_all(bind=self.engine)
        self.engine.dispose()

    def test_accepts_picker_emojis_outside_the_old_allowlist(self):
        for emoji in ("🫠", "👨‍👩‍👧‍👦"):
            response = self.client.post(
                f"/api/messages/{self.message_id}/reactions",
                json={"emoji": emoji},
            )
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json()["emoji"], emoji)

        with self.session_factory() as db:
            reaction = db.get(Reaction, (self.message_id, self.user_id))
            self.assertEqual(reaction.emoji, "👨‍👩‍👧‍👦")
