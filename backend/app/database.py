import os
from datetime import datetime , timezone
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker , DeclarativeBase


DATABASE_URL = os.getenv("DATABASE_URL" , "sqlite:///./signal.db")

engine = create_engine(DATABASE_URL , connect_args={"check_same_thread":False})
SessionLocal = sessionmaker(bind=engine, autoflush=False , autocommit=False)

class Base(DeclarativeBase):
    """All models inherit from this so SQLAlchemy can create their tables."""

def utcnow() ->datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()