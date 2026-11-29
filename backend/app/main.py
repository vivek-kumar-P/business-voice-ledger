from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordBearer
from fastapi.openapi.utils import get_openapi

from app import models  # noqa: F401 - register SQLAlchemy models on Base.metadata
from app.database import Base, engine
from app.routers import auth, dashboard, expenses, forecast, purchases, sales, suppliers, voice


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Create database tables on application startup."""
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title="Business Voice Ledger",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(suppliers.router)
app.include_router(purchases.router)
app.include_router(sales.router)
app.include_router(expenses.router)
app.include_router(dashboard.router)
app.include_router(voice.router)
app.include_router(forecast.router)


# ---------------------------------------------------------------------------
# Custom OpenAPI schema: inject OAuth2 "Authorize" button for /docs
# ---------------------------------------------------------------------------

def _custom_openapi():
    if app.openapi_schema:
        return app.openapi_schema
    schema = get_openapi(
        title=app.title,
        version="1.0.0",
        description="Business Voice Ledger API — login with the **Authorize** button below.",
        routes=app.routes,
    )
    # Add OAuth2 password flow so /docs shows the Authorize button
    schema.setdefault("components", {}).setdefault("securitySchemes", {})
    schema["components"]["securitySchemes"]["OAuth2PasswordBearer"] = {
        "type": "oauth2",
        "flows": {
            "password": {
                "tokenUrl": "/auth/login",
                "scopes": {},
            }
        },
    }
    app.openapi_schema = schema
    return schema


app.openapi = _custom_openapi
