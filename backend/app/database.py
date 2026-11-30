import os
from sqlalchemy import create_engine, event
from sqlalchemy.orm import declarative_base, sessionmaker

_raw_url = os.getenv("DATABASE_URL", "sqlite:///./ledger.db")

# Neon (and older Heroku-style) connection strings use "postgres://" which
# SQLAlchemy 1.4+ requires to be "postgresql://".
_pg_url = _raw_url.replace("postgres://", "postgresql://", 1) if _raw_url.startswith("postgres://") else _raw_url

# Ensure we use psycopg2 (installed as psycopg2-binary) not psycopg v3.
DATABASE_URL = (
    _pg_url.replace("postgresql://", "postgresql+psycopg2://", 1)
    if _pg_url.startswith("postgresql://")
    else _pg_url
)

_is_sqlite = DATABASE_URL.startswith("sqlite")
connect_args = {"check_same_thread": False} if _is_sqlite else {}

engine = create_engine(
    DATABASE_URL,
    connect_args=connect_args,
    # For Postgres on Render/Neon: pre-ping detects stale connections after
    # the free-tier server sleeps.
    pool_pre_ping=not _is_sqlite,
)


@event.listens_for(engine, "connect")
def _set_sqlite_pragma(dbapi_connection, connection_record):
    if _is_sqlite:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    """Yield a database session and close it after the request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
