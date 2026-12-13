import os
from datetime import datetime, timedelta, timezone

import jwt

SECRET = os.getenv("JWT_SECRET", "dev-secret-change-me-dev-secret-change-me")
ALGO = "HS256"


def create_access_token(user_id: int, days: int = 30) -> str:
    payload = {
        "subject": str(user_id),
        "exp": datetime.now(timezone.utc) + timedelta(days=days),
    }
    return jwt.encode(payload, SECRET, algorithm=ALGO)


def decode_token(token: str) -> int | None:
    try:
        return int(jwt.decode(token, SECRET, algorithms=[ALGO])["subject"])
    except (jwt.PyJWTError, KeyError, ValueError):
        return None
