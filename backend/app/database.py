import os
from datetime import datetime , timezone
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker , DeclarativeBase


#it checks env variable if it exists , good else it sets default to be mentioned after comma which eventually creates 
#a sql lite file
DATABASE_URL = os.getenv("DATABASE_URL" , "sqlite:///./signal.db")


#below creates the core sqlalchemy engine which manages the db connection

# check_same_thread = false is very important bcz of the nature of sqlite and fastapi
#sqlite doesn't allow thread A to read thread B's data query to prevent data corruption which contradicts fastapi's nature (which is multithreaded) , so turning it to false eventually gives fastapi permission to query on multiple sql's threads

#sessionlocal generates isolated db sessions for each incoming api request
#autocommit keeps db changes in temp state unless we expilicitly call db.commit()
engine = create_engine(DATABASE_URL , connect_args={"check_same_thread":False})
SessionLocal = sessionmaker(bind=engine, autoflush=False , autocommit=False)

class Base(DeclarativeBase):
    """All models inherit from this so SQLAlchemy can create their tables."""

#utc is standard universal time or blah blah , its just implented so that users across our app dont differ by time 
#in our logs and monitoring purposes , very much important and beneficial 
def utcnow() ->datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()