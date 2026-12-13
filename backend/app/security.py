import os
from dataclasses import dataclass
from functools import lru_cache
from uuid import UUID

import jwt
from jwt import PyJWKClient

from app.config import SUPABASE_URL


class AuthProviderUnavailable(Exception):
    pass


class InvalidAccessToken(Exception):
    pass


@dataclass(frozen=True)
class AuthIdentity:
    subject: str
    email: str
    display_name: str | None


@lru_cache(maxsize=1)
def _jwks_client() -> PyJWKClient:
    return PyJWKClient(
        f"{SUPABASE_URL}/auth/v1/.well-known/jwks.json",
        cache_keys=True,
    )


def decode_token(token: str) -> AuthIdentity:
    if not SUPABASE_URL:
        raise AuthProviderUnavailable("SUPABASE_URL is not configured")
    try:
        algorithm = jwt.get_unverified_header(token).get("alg")
        if algorithm in {"ES256", "RS256"}:
            signing_key = _jwks_client().get_signing_key_from_jwt(token).key
        elif algorithm == "HS256" and os.getenv("SUPABASE_JWT_SECRET"):
            signing_key = os.environ["SUPABASE_JWT_SECRET"]
        else:
            raise InvalidAccessToken

        payload = jwt.decode(
            token,
            signing_key,
            algorithms=[algorithm],
            audience="authenticated",
            issuer=f"{SUPABASE_URL}/auth/v1",
        )
        subject = str(UUID(payload["sub"]))
        email_claim = payload["email"]
        if not isinstance(email_claim, str):
            raise InvalidAccessToken
        email = email_claim.strip().lower()
        if not email:
            raise InvalidAccessToken
        metadata = payload.get("user_metadata") or {}
        if not isinstance(metadata, dict):
            metadata = {}
        name = metadata.get("full_name") or metadata.get("name")
        return AuthIdentity(subject, email, name.strip()[:60] if isinstance(name, str) else None)
    except jwt.PyJWKClientConnectionError as error:
        raise AuthProviderUnavailable("Unable to reach Supabase signing keys") from error
    except (jwt.PyJWTError, KeyError, TypeError, ValueError) as error:
        raise InvalidAccessToken from error
