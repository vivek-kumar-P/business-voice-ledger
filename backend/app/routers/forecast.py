from typing import Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.services.forecast import get_next_month_forecast

router = APIRouter(prefix="/forecast", tags=["Forecast"])


class DailyForecastPoint(BaseModel):
    date: str
    predicted: float
    lower: float
    upper: float


class BacktestMetrics(BaseModel):
    prophet_mape: Optional[float] = None
    baseline_mape: Optional[float] = None


class ForecastResponse(BaseModel):
    month: str
    predicted_total: Optional[float] = None
    lower: Optional[float] = None
    upper: Optional[float] = None
    model_used: str
    daily: list[DailyForecastPoint]
    backtest: BacktestMetrics
    notes: str


@router.get("/next-month", response_model=ForecastResponse)
def next_month_forecast(db: Session = Depends(get_db)):
    """Return next calendar month's sales forecast (cached in memory)."""
    return get_next_month_forecast(db, force_retrain=False)


@router.post("/retrain", response_model=ForecastResponse)
def retrain_forecast(db: Session = Depends(get_db)):
    """Force retrain the forecast model on current sales data and return the updated forecast."""
    return get_next_month_forecast(db, force_retrain=True)
