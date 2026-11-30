"""Alembic migration environment.

Connection string priority (highest first):
  1. NEON_DATABASE_URL — set in backend/.env for running migrations locally
     against the Neon Postgres database without changing DATABASE_URL.
  2. DATABASE_URL — used in production (set by Render as an env var).
  3. Falls back to SQLite for local dev (should not normally be used for
     migrations, but won't crash).

The "postgres://" → "postgresql://" prefix fix is applied here too so Neon
connection strings work with SQLAlchemy 1.4+.
"""

import os
import sys
from logging.config import fileConfig
from pathlib import Path

from alembic import context
from sqlalchemy import engine_from_config, pool

# ---------------------------------------------------------------------------
# Make sure "app" is importable when running alembic from backend/
# ---------------------------------------------------------------------------
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

# Import Base with all models registered so autogenerate can see the schema.
from app import models  # noqa: F401
from app.database import Base

# ---------------------------------------------------------------------------
# Alembic Config object (gives access to alembic.ini values)
# ---------------------------------------------------------------------------
config = context.config

# Interpret the config file for Python logging.
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata

# ---------------------------------------------------------------------------
# Resolve the connection URL — never read from alembic.ini in production.
# ---------------------------------------------------------------------------

def _get_url() -> str:
    raw = (
        os.getenv("NEON_DATABASE_URL")       # local migration testing
        or os.getenv("DATABASE_URL")          # Render production
        or "sqlite:///./ledger.db"            # last resort
    )
    # Fix older Heroku/Neon "postgres://" prefix
    url = raw.replace("postgres://", "postgresql://", 1) if raw.startswith("postgres://") else raw
    # Ensure SQLAlchemy uses psycopg2 (not psycopg v3) when connecting to Postgres
    if url.startswith("postgresql://"):
        url = url.replace("postgresql://", "postgresql+psycopg2://", 1)
    return url


def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode (generates SQL without a live DB)."""
    url = _get_url()
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        compare_type=True,
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    """Run migrations with a live database connection."""
    cfg = config.get_section(config.config_ini_section) or {}
    cfg["sqlalchemy.url"] = _get_url()

    connectable = engine_from_config(
        cfg,
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )
    with connectable.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            compare_type=True,
        )
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
