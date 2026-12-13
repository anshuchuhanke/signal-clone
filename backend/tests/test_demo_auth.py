import unittest

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models
from app.database import Base, get_db
from app.routers import auth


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
