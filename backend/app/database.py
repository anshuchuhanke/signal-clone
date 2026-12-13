import os
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import create_engine, inspect
from sqlalchemy.engine import make_url
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app.config import DATA_DIR, IS_PRODUCTION, IS_RENDER

if DATA_DIR and not os.getenv("DATABASE_URL"):
    DATABASE_URL = f"sqlite:///{Path(DATA_DIR) / 'signal.db'}"
else:
    DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./signal.db")
DATABASE_IS_SQLITE = DATABASE_URL.startswith("sqlite")

# check_same_thread=False: FastAPI serves requests on different threads,
# and SQLite blocks that by default.
engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False} if DATABASE_IS_SQLITE else {},
)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


def validate_production_storage() -> None:
    if not IS_PRODUCTION or not DATABASE_IS_SQLITE:
        return
    if not DATA_DIR:
        raise RuntimeError("Production SQLite requires DATA_DIR on a persistent disk")
    database_path = make_url(DATABASE_URL).database
    data_path = Path(DATA_DIR).resolve()
    if not data_path.is_dir():
        raise RuntimeError("DATA_DIR must exist and be mounted before the app starts")
    if IS_RENDER and not os.path.ismount(data_path):
        raise RuntimeError("DATA_DIR must be the mount path of a Render persistent disk")
    if not database_path or not Path(database_path).resolve().is_relative_to(data_path):
        raise RuntimeError("DATABASE_URL must place the SQLite file inside DATA_DIR")


class Base(DeclarativeBase):
    """Every model inherits from this so SQLAlchemy can create its table."""


def migrate_schema() -> None:
    if "users" not in inspect(engine).get_table_names():
        return
    if engine.dialect.name == "sqlite":
        _migrate_sqlite_users()
    elif engine.dialect.name == "postgresql":
        _migrate_postgres_users()


def _migrate_sqlite_users() -> None:
    columns = {column["name"]: column for column in inspect(engine).get_columns("users")}
    if (
        {"email", "auth_subject", "is_demo"} <= columns.keys()
        and not columns["phone"]["nullable"]
    ):
        return

    email = "email" if "email" in columns else "NULL"
    auth_subject = "auth_subject" if "auth_subject" in columns else "NULL"
    is_demo = (
        "is_demo"
        if "is_demo" in columns
        else "CASE WHEN phone LIKE '+1555010000%' THEN 1 ELSE 0 END"
    )
    with engine.connect() as connection:
        connection.exec_driver_sql("PRAGMA foreign_keys = OFF")
        connection.commit()
        try:
            with connection.begin():
                connection.exec_driver_sql(
                    """
                    CREATE TABLE users_new (
                        id INTEGER NOT NULL PRIMARY KEY,
                        phone VARCHAR(20),
                        username VARCHAR(40),
                        email VARCHAR(255),
                        auth_subject VARCHAR(36),
                        display_name VARCHAR(60) NOT NULL,
                        avatar_url VARCHAR(255),
                        about VARCHAR(140) NOT NULL,
                        last_seen_at DATETIME NOT NULL,
                        created_at DATETIME NOT NULL,
                        is_demo BOOLEAN NOT NULL DEFAULT 0,
                        UNIQUE (username)
                    )
                    """
                )
                connection.exec_driver_sql(
                    f"""
                    INSERT INTO users_new (
                        id, phone, username, email, auth_subject, display_name,
                        avatar_url, about, last_seen_at, created_at, is_demo
                    )
                    SELECT
                        id, phone, username, {email}, {auth_subject}, display_name,
                        avatar_url, about, last_seen_at, created_at, {is_demo}
                    FROM users
                    """
                )
                connection.exec_driver_sql("DROP TABLE users")
                connection.exec_driver_sql("ALTER TABLE users_new RENAME TO users")
                connection.exec_driver_sql(
                    "CREATE UNIQUE INDEX ix_users_phone ON users (phone)"
                )
                connection.exec_driver_sql(
                    "CREATE UNIQUE INDEX ix_users_email ON users (email)"
                )
                connection.exec_driver_sql(
                    "CREATE UNIQUE INDEX ix_users_auth_subject ON users (auth_subject)"
                )
        finally:
            connection.exec_driver_sql("PRAGMA foreign_keys = ON")
            connection.commit()


def _migrate_postgres_users() -> None:
    with engine.begin() as connection:
        connection.exec_driver_sql(
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS email VARCHAR(255)"
        )
        connection.exec_driver_sql(
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_subject VARCHAR(36)"
        )
        connection.exec_driver_sql(
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT FALSE"
        )
        connection.exec_driver_sql(
            "ALTER TABLE users ALTER COLUMN phone DROP NOT NULL"
        )
        connection.exec_driver_sql(
            "CREATE UNIQUE INDEX IF NOT EXISTS ix_users_email ON users (email)"
        )
        connection.exec_driver_sql(
            "CREATE UNIQUE INDEX IF NOT EXISTS ix_users_auth_subject ON users (auth_subject)"
        )
        connection.exec_driver_sql(
            "UPDATE users SET is_demo = TRUE WHERE phone LIKE '+1555010000%'"
        )


def utcnow() -> datetime:
    # Naive UTC datetimes (SQLite has no real timezone type).
    return datetime.now(timezone.utc).replace(tzinfo=None)


def get_db():
    """FastAPI dependency: one DB session per request, always closed."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
