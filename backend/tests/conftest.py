"""Shared pytest fixtures using an isolated in-memory SQLite database."""

import os

# Ensure tests never depend on real .env secrets or keys
os.environ["JWT_SECRET"] = "test-jwt-secret-key-for-pytest-only"
os.environ.pop("DEEPSEEK_API_KEY", None)
os.environ.pop("GROQ_API_KEY", None)

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models  # noqa: F401
from app.database import Base, get_db
from app.main import app
from app.services.forecast import _cache_lock, _forecast_cache

SQLALCHEMY_TEST_URL = "sqlite:///:memory:"

engine = create_engine(
    SQLALCHEMY_TEST_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)


@event.listens_for(engine, "connect")
def _enable_sqlite_fks(dbapi_connection, connection_record):
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()


TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


@pytest.fixture(autouse=True)
def reset_db_and_cache():
    """Recreate all tables and clear forecast cache before each test."""
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with _cache_lock:
        _forecast_cache.clear()
    yield


@pytest.fixture()
def db():
    """Provide a standalone SQLAlchemy session for unit tests."""
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture()
def client():
    """FastAPI TestClient backed by the isolated in-memory SQLite DB."""
    def _override_get_db():
        session = TestingSessionLocal()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def register_user(
    client: TestClient,
    email: str = "usera@test.com",
    password: str = "password123",
    name: str = "User A",
    shop_name: str = "Shop A",
) -> tuple[dict, dict[str, str]]:
    """Helper to register a user and return (response_json, auth_headers)."""
    res = client.post(
        "/auth/register",
        json={
            "name": name,
            "shop_name": shop_name,
            "email": email,
            "password": password,
        },
    )
    assert res.status_code == 201, res.text
    data = res.json()
    headers = {"Authorization": f"Bearer {data['access_token']}"}
    return data, headers
