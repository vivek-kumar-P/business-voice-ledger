from contextlib import asynccontextmanager
from fastapi import FastAPI

from app import models  # noqa: F401 - register SQLAlchemy models on Base.metadata
from app.database import Base, engine
from app.routers import expenses, purchases, sales, suppliers


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Create database tables on application startup."""
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(title="Business Voice Ledger", lifespan=lifespan)

app.include_router(suppliers.router)
app.include_router(purchases.router)
app.include_router(sales.router)
app.include_router(expenses.router)
