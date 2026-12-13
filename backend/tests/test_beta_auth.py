import unittest
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import patch
from uuid import uuid4

import jwt
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.deps import authenticate_token, resolve_authenticated_user
from app.models import User
from app.security import AuthIdentity, InvalidAccessToken, decode_token


class BetaAuthTests(unittest.TestCase):
    def setUp(self):
        self.key = ec.generate_private_key(ec.SECP256R1())
        self.subject = str(uuid4())

    def token(self, *, email="friend@example.com", issuer="https://beta.supabase.co/auth/v1", key=None):
        return jwt.encode(
            {
                "sub": self.subject,
                "email": email,
                "aud": "authenticated",
                "iss": issuer,
                "exp": datetime.now(timezone.utc) + timedelta(minutes=5),
                "user_metadata": {"full_name": "Beta Friend"},
            },
            key or self.key,
            algorithm="ES256",
        )

    def test_verifies_supabase_claims_and_normalizes_email(self):
        class FakeJwks:
            def get_signing_key_from_jwt(inner_self, _token):
                return SimpleNamespace(key=self.key.public_key())

        with (
            patch("app.security.SUPABASE_URL", "https://beta.supabase.co"),
            patch("app.security._jwks_client", return_value=FakeJwks()),
        ):
            identity = decode_token(self.token(email="Friend@Example.com"))

        self.assertEqual(identity, AuthIdentity(self.subject, "friend@example.com", "Beta Friend"))

    def test_rejects_bad_issuer_and_signature(self):
        class FakeJwks:
            def get_signing_key_from_jwt(inner_self, _token):
                return SimpleNamespace(key=self.key.public_key())

        with (
            patch("app.security.SUPABASE_URL", "https://beta.supabase.co"),
            patch("app.security._jwks_client", return_value=FakeJwks()),
        ):
            with self.assertRaises(InvalidAccessToken):
                decode_token(self.token(issuer="https://attacker.example/auth/v1"))
            with self.assertRaises(InvalidAccessToken):
                decode_token(self.token(key=ec.generate_private_key(ec.SECP256R1())))

    def test_allowlist_denies_uninvited_identity(self):
        identity = AuthIdentity(self.subject, "outsider@example.com", None)
        with (
            patch("app.deps.decode_token", return_value=identity),
            patch("app.deps.BETA_ALLOWED_EMAILS", frozenset({"friend@example.com"})),
        ):
            with self.assertRaises(HTTPException) as raised:
                authenticate_token("signed-token")

        self.assertEqual(raised.exception.status_code, 403)

    def test_provisions_one_local_user_per_supabase_subject(self):
        engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(engine)
        identity = AuthIdentity(self.subject, "friend@example.com", "Friend")

        with Session(engine) as db:
            first = resolve_authenticated_user(identity, db)
            second = resolve_authenticated_user(identity, db)
            self.assertEqual(first.id, second.id)
            self.assertIsNone(second.phone)
            self.assertEqual(db.query(User).count(), 1)

        engine.dispose()


if __name__ == "__main__":
    unittest.main()
