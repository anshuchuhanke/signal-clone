import unittest

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models
from app.database import Base, get_db
from app.routers import auth, contacts
from app.models import Contact, User
from app.security import create_access_token


class DemoAuthTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(bind=self.engine)
        self.session_factory = sessionmaker(bind=self.engine)

        def override_get_db():
            with self.session_factory() as db:
                yield db

        app = FastAPI()
        app.include_router(auth.router)
        app.include_router(contacts.contacts_router)
        app.dependency_overrides[get_db] = override_get_db
        self.app = app
        self.client = TestClient(app)

    def tearDown(self):
        self.client.close()
        Base.metadata.drop_all(bind=self.engine)
        self.engine.dispose()

    def test_demo_otp_registers_and_authenticates_user(self):
        phone = "+15550109999"
        requested = self.client.post("/api/auth/request-otp", json={"phone": phone})
        self.assertEqual(requested.status_code, 200)
        self.assertFalse(requested.json()["is_registered"])

        verified = self.client.post(
            "/api/auth/verify-otp",
            json={"phone": phone, "otp": "123456"},
        )
        self.assertEqual(verified.status_code, 200)
        self.assertTrue(verified.json()["is_new_user"])

        registered = self.client.post(
            "/api/auth/register",
            json={"phone": phone, "otp": "123456", "display_name": "Test User"},
        )
        self.assertEqual(registered.status_code, 200)
        token = registered.json()["token"]
        self.assertEqual(registered.json()["user"]["display_name"], "Test User")

        current_user = self.client.get(
            "/api/auth/me",
            headers={"Authorization": f"Bearer {token}"},
        )
        self.assertEqual(current_user.status_code, 200)
        self.assertEqual(current_user.json()["phone"], phone)

    def test_demo_otp_rejects_incorrect_code(self):
        response = self.client.post(
            "/api/auth/register",
            json={"phone": "+15550108888", "otp": "000000", "display_name": "Test User"},
        )
        self.assertEqual(response.status_code, 400)

    def test_indian_numbers_normalize_with_or_without_country_code(self):
        self.assertEqual(auth.normalize_phone("5550100001"), "5550100001")
        self.assertEqual(auth.normalize_phone("+91 55501 00001"), "5550100001")

    def test_registered_users_become_mutual_contacts(self):
        users = []
        for phone, name in (("+15550107771", "First User"), ("+15550107772", "Second User")):
            response = self.client.post(
                "/api/auth/register",
                json={"phone": phone, "otp": "123456", "display_name": name},
            )
            self.assertEqual(response.status_code, 200)
            users.append(response.json())

        for user, other in zip(users, reversed(users)):
            response = self.client.get(
                "/api/contacts",
                headers={"Authorization": f"Bearer {user['token']}"},
            )
            self.assertEqual(response.status_code, 200)
            self.assertEqual(
                [contact["user"]["id"] for contact in response.json()],
                [other["user"]["id"]],
            )

    def test_existing_users_are_backfilled_when_contacts_are_loaded(self):
        with self.session_factory() as db:
            first = User(phone="+15550107773", display_name="Existing One")
            second = User(phone="+15550107774", display_name="Existing Two")
            db.add_all([first, second])
            db.commit()
            first_id = first.id
            second_id = second.id

        response = self.client.get(
            "/api/contacts",
            headers={"Authorization": f"Bearer {create_access_token(first_id)}"},
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual([contact["user"]["id"] for contact in response.json()], [second_id])
        with self.session_factory() as db:
            self.assertEqual(
                db.query(Contact).filter_by(owner_id=second_id, contact_user_id=first_id).count(),
                1,
            )
