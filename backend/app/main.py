from contextlib import asynccontextmanager
import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.openapi.utils import get_openapi
from fastapi.responses import JSONResponse

from app import models  # noqa: F401 - register SQLAlchemy models on Base.metadata
from app.database import Base, _is_sqlite, engine
from app.routers import auth, dashboard, expenses, forecast, purchases, sales, scan, suppliers, voice


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Create database tables on startup for local SQLite dev.
    In production Postgres, Alembic (`alembic upgrade head` in startCommand)
    handles the schema instead of create_all.
    """
    if _is_sqlite:
        Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title="Business Voice Ledger",
    lifespan=lifespan,
)

# ---------------------------------------------------------------------------
# CORS — allow localhost (dev) and the production Vercel domain.
# FRONTEND_URL is set as an environment variable on Render.
# ---------------------------------------------------------------------------
_frontend_url = os.getenv("FRONTEND_URL", "").rstrip("/")
_allowed_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "https://localhost",
    "http://localhost",
    "capacitor://localhost",
]
if _frontend_url:
    _allowed_origins.append(_frontend_url)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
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
app.include_router(scan.router)
app.include_router(forecast.router)


# ---------------------------------------------------------------------------
# Health check — used by Render's health-check URL and uptime monitors.
# ---------------------------------------------------------------------------

@app.get("/health", tags=["meta"])
def health():
    """Returns 200 OK when the server is up. Render uses this to confirm
    a successful deploy before routing traffic."""
    return JSONResponse({"status": "ok"})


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
