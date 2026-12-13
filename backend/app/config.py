import os
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")


def _env_flag(name: str, default: bool) -> bool:
    value = os.getenv(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


IS_RENDER = os.getenv("RENDER", "").lower() == "true"
IS_PRODUCTION = (
    os.getenv("APP_ENV", "").strip().lower() == "production"
    or IS_RENDER
)
DEMO_DATA_ENABLED = _env_flag("SEED_DEMO_DATA", not IS_PRODUCTION)
SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
DATA_DIR = os.getenv("DATA_DIR", "").strip()
BETA_ALLOWED_EMAILS = frozenset(
    email.strip().lower()
    for email in os.getenv("BETA_ALLOWED_EMAILS", "").split(",")
    if email.strip()
)
