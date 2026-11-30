"""Sales forecasting service using Prophet (with 3-month moving-average baseline)."""

import calendar
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FuturesTimeoutError
import logging
import threading
from datetime import date
from typing import Optional

import pandas as pd
from sqlalchemy.orm import Session

from app import models

# Reduce noisy cmdstanpy / prophet logging
logging.getLogger("cmdstanpy").setLevel(logging.WARNING)
logging.getLogger("prophet").setLevel(logging.WARNING)

MIN_DAYS_REQUIRED = 90
PROPHET_TIMEOUT_SECONDS = 45.0

_cache_lock = threading.Lock()
# Per-user forecast cache: {user_id: dict}
_forecast_cache: dict[int, dict] = {}


def invalidate_forecast_cache(user_id: int) -> None:
    """Clear the cached forecast for this user so the next request retrains."""
    with _cache_lock:
        _forecast_cache.pop(user_id, None)


def _next_calendar_month(ref_date: date) -> tuple[date, date, str]:
    """Return (start_date, end_date, 'YYYY-MM') for the calendar month after ref_date."""
    if ref_date.month == 12:
        year, month = ref_date.year + 1, 1
    else:
        year, month = ref_date.year, ref_date.month + 1
    days_in_month = calendar.monthrange(year, month)[1]
    return date(year, month, 1), date(year, month, days_in_month), f"{year:04d}-{month:02d}"


def _prev_month(year: int, month: int) -> tuple[int, int]:
    """Return (year, month) for the previous calendar month."""
    if month == 1:
        return year - 1, 12
    return year, month - 1


def _load_daily_sales(db: Session, user_id: int) -> pd.DataFrame:
    """Load sales_entries for a user into a continuous daily DataFrame with columns ['ds', 'y'].

    Missing calendar days between the first and last entry are filled with 0.0.
    """
    rows = (
        db.query(models.SalesEntry.entry_date, models.SalesEntry.total_sales)
        .filter(models.SalesEntry.user_id == user_id)
        .order_by(models.SalesEntry.entry_date.asc())
        .all()
    )
    if not rows:
        return pd.DataFrame(columns=["ds", "y"])

    df = pd.DataFrame(
        [{"ds": pd.Timestamp(r.entry_date), "y": float(r.total_sales or 0.0)} for r in rows]
    )
    df = df.groupby("ds", as_index=False)["y"].sum()

    full_idx = pd.date_range(df["ds"].min(), df["ds"].max(), freq="D")
    df = df.set_index("ds").reindex(full_idx, fill_value=0.0).rename_axis("ds").reset_index()
    return df


def _predict_baseline(
    train_df: pd.DataFrame,
    target_start: date,
    target_end: date,
) -> tuple[float, float, float, list[dict]]:
    """Model 1: average of the last 3 months' daily sales × days in target range."""
    last_ds = train_df["ds"].max()
    cutoff = last_ds - pd.DateOffset(months=3)
    recent = train_df[train_df["ds"] > cutoff]
    if recent.empty:
        recent = train_df

    avg_daily = max(0.0, float(recent["y"].mean()))
    std_daily = float(recent["y"].std()) if len(recent) > 1 else avg_daily * 0.15
    if pd.isna(std_daily) or std_daily == 0.0:
        std_daily = avg_daily * 0.15

    target_days = pd.date_range(target_start, target_end, freq="D")
    daily = []
    for d in target_days:
        pred = round(avg_daily, 2)
        lo = round(max(0.0, avg_daily - 1.28 * std_daily), 2)
        hi = round(max(0.0, avg_daily + 1.28 * std_daily), 2)
        daily.append(
            {
                "date": d.strftime("%Y-%m-%d"),
                "predicted": pred,
                "lower": lo,
                "upper": hi,
            }
        )

    total = round(avg_daily * len(target_days), 2)
    total_lo = round(sum(item["lower"] for item in daily), 2)
    total_hi = round(sum(item["upper"] for item in daily), 2)
    return total, total_lo, total_hi, daily


def _predict_seasonal_naive(
    train_df: pd.DataFrame,
    target_start: date,
    target_end: date,
) -> Optional[tuple[float, float, float, list[dict]]]:
    """Model 3: same calendar month last year's total × YoY growth of the last 3 months."""
    ly_year = target_start.year - 1
    ly_month = target_start.month
    ly_start = date(ly_year, ly_month, 1)
    ly_end = date(ly_year, ly_month, calendar.monthrange(ly_year, ly_month)[1])

    ly_df = train_df[
        (train_df["ds"] >= pd.Timestamp(ly_start)) & (train_df["ds"] <= pd.Timestamp(ly_end))
    ]
    if ly_df.empty or float(ly_df["y"].sum()) <= 0:
        return None

    ly_total = float(ly_df["y"].sum())

    last_ds = train_df["ds"].max()
    recent_start = last_ds - pd.DateOffset(months=3)
    recent_3m = train_df[train_df["ds"] > recent_start]

    prev_yr_end = last_ds - pd.DateOffset(years=1)
    prev_yr_start = recent_start - pd.DateOffset(years=1)
    prev_3m = train_df[(train_df["ds"] > prev_yr_start) & (train_df["ds"] <= prev_yr_end)]

    if not prev_3m.empty and float(prev_3m["y"].sum()) > 0:
        yoy_factor = float(recent_3m["y"].sum()) / float(prev_3m["y"].sum())
    else:
        yoy_factor = 1.0

    total = round(max(0.0, ly_total * yoy_factor), 2)
    target_days = pd.date_range(target_start, target_end, freq="D")
    avg_daily = total / len(target_days) if len(target_days) > 0 else 0.0
    daily = [
        {
            "date": d.strftime("%Y-%m-%d"),
            "predicted": round(avg_daily, 2),
            "lower": round(avg_daily * 0.85, 2),
            "upper": round(avg_daily * 1.15, 2),
        }
        for d in target_days
    ]
    return total, round(total * 0.85, 2), round(total * 1.15, 2), daily


def _predict_prophet_sync(
    train_df: pd.DataFrame,
    target_start: date,
    target_end: date,
) -> tuple[float, float, float, list[dict]]:
    """Model 2: Prophet with weekly + yearly seasonality and Indian holidays."""
    from prophet import Prophet  # lazy import so fallback works if not installed

    model = Prophet(
        weekly_seasonality=True,
        yearly_seasonality=True,
        daily_seasonality=False,
    )
    model.add_country_holidays(country_name="IN")
    model.fit(train_df)

    last_ds = train_df["ds"].max().date()
    periods = max(1, (target_end - last_ds).days)
    future = model.make_future_dataframe(periods=periods, freq="D")
    fcst = model.predict(future)

    mask = (fcst["ds"] >= pd.Timestamp(target_start)) & (fcst["ds"] <= pd.Timestamp(target_end))
    window = fcst.loc[mask].sort_values("ds")

    daily = []
    for _, row in window.iterrows():
        pred = round(max(0.0, float(row["yhat"])), 2)
        lo = round(max(0.0, float(row["yhat_lower"])), 2)
        hi = round(max(0.0, float(row["yhat_upper"])), 2)
        daily.append(
            {
                "date": row["ds"].strftime("%Y-%m-%d"),
                "predicted": pred,
                "lower": lo,
                "upper": hi,
            }
        )

    total = round(sum(item["predicted"] for item in daily), 2)
    total_lo = round(sum(item["lower"] for item in daily), 2)
    total_hi = round(sum(item["upper"] for item in daily), 2)
    return total, total_lo, total_hi, daily


def _predict_prophet(
    train_df: pd.DataFrame,
    target_start: date,
    target_end: date,
) -> tuple[float, float, float, list[dict]]:
    """Run Prophet fit/predict with a timeout so low-RAM hosts don't hang."""
    executor = ThreadPoolExecutor(max_workers=1)
    future = executor.submit(_predict_prophet_sync, train_df, target_start, target_end)
    try:
        return future.result(timeout=PROPHET_TIMEOUT_SECONDS)
    except FuturesTimeoutError as exc:
        raise TimeoutError(
            f"Forecast model timed out after {int(PROPHET_TIMEOUT_SECONDS)}s on this server."
        ) from exc
    finally:
        executor.shutdown(wait=False, cancel_futures=True)


def _monthly_mape(actual_df: pd.DataFrame, daily_preds: list[dict]) -> Optional[float]:
    """Compute Mean Absolute Percentage Error (%) across held-out calendar months."""
    if actual_df.empty or not daily_preds:
        return None

    act = actual_df.copy()
    act["ym"] = act["ds"].dt.to_period("M")
    actual_by_month = act.groupby("ym")["y"].sum().to_dict()

    pred_df = pd.DataFrame(daily_preds)
    pred_df["ym"] = pd.to_datetime(pred_df["date"]).dt.to_period("M")
    pred_by_month = pred_df.groupby("ym")["predicted"].sum().to_dict()

    errors = []
    for ym, actual_val in actual_by_month.items():
        if actual_val > 0 and ym in pred_by_month:
            errors.append(abs(actual_val - pred_by_month[ym]) / actual_val * 100.0)

    if not errors:
        return None
    return round(sum(errors) / len(errors), 2)


def _run_backtest(
    daily_df: pd.DataFrame,
) -> tuple[Optional[float], Optional[float], Optional[float], Optional[str]]:
    """Hold out the last 2 full calendar months, train on earlier data, return (prophet_mape, baseline_mape, seasonal_naive_mape, note)."""
    last_ds = daily_df["ds"].max().date()
    days_in_last = calendar.monthrange(last_ds.year, last_ds.month)[1]

    if last_ds.day == days_in_last:
        m2_year, m2_month = last_ds.year, last_ds.month
    else:
        m2_year, m2_month = _prev_month(last_ds.year, last_ds.month)

    m1_year, m1_month = _prev_month(m2_year, m2_month)

    m1_start = date(m1_year, m1_month, 1)
    m1_end = date(m1_year, m1_month, calendar.monthrange(m1_year, m1_month)[1])
    m2_start = date(m2_year, m2_month, 1)
    m2_end = date(m2_year, m2_month, calendar.monthrange(m2_year, m2_month)[1])

    holdout_start = m1_start
    holdout_end = m2_end

    bt_train = daily_df[daily_df["ds"] < pd.Timestamp(holdout_start)].copy()
    bt_test = daily_df[
        (daily_df["ds"] >= pd.Timestamp(holdout_start))
        & (daily_df["ds"] <= pd.Timestamp(holdout_end))
    ].copy()

    if len(bt_train) < 30 or bt_test.empty:
        return None, None, None, "Insufficient history before the 2-month holdout window for backtesting."

    _, _, _, base_daily = _predict_baseline(bt_train, holdout_start, holdout_end)
    baseline_mape = _monthly_mape(bt_test, base_daily)

    sn_daily: list[dict] = []
    for ms, me in [(m1_start, m1_end), (m2_start, m2_end)]:
        sn_res = _predict_seasonal_naive(bt_train, ms, me)
        if sn_res is not None:
            sn_daily.extend(sn_res[3])
    seasonal_naive_mape = _monthly_mape(bt_test, sn_daily)

    prophet_mape: Optional[float] = None
    note: Optional[str] = None
    try:
        _, _, _, prop_daily = _predict_prophet(bt_train, holdout_start, holdout_end)
        prophet_mape = _monthly_mape(bt_test, prop_daily)
    except (MemoryError, TimeoutError):
        note = "Prophet backtest exceeded server memory or time limit; only baseline MAPE reported."
    except Exception as exc:
        note = f"Prophet backtest failed ({exc}); only baseline MAPE reported."

    return prophet_mape, baseline_mape, seasonal_naive_mape, note


def _compute_forecast(db: Session, user_id: int) -> dict:
    """Prepare data, run backtest + next-month forecast, and return response dict."""
    today = date.today()
    target_start, target_end, month_label = _next_calendar_month(today)
    daily_df = _load_daily_sales(db, user_id)
    num_days = len(daily_df)

    if num_days < MIN_DAYS_REQUIRED:
        return {
            "month": month_label,
            "predicted_total": None,
            "lower": None,
            "upper": None,
            "model_used": "insufficient_data",
            "daily": [],
            "recent_actuals": [],
            "same_month_last_year_total": None,
            "current_month_so_far_total": None,
            "backtest": {
                "prophet_mape": None,
                "baseline_mape": None,
                "seasonal_naive_mape": None,
            },
            "notes": (
                f"At least {MIN_DAYS_REQUIRED} days of sales data are required to generate a forecast "
                f"(currently {num_days} day(s) available)."
            ),
        }

    notes_parts: list[str] = []
    prophet_mape, baseline_mape, seasonal_naive_mape, bt_note = _run_backtest(daily_df)
    if bt_note:
        notes_parts.append(bt_note)

    try:
        total, lo, hi, daily = _predict_prophet(daily_df, target_start, target_end)
        model_used = "prophet"
        notes_parts.append(
            f"Trained Prophet (weekly + yearly seasonality, IN holidays) on {num_days} days of sales."
        )
    except (MemoryError, TimeoutError):
        total, lo, hi, daily = _predict_baseline(daily_df, target_start, target_end)
        model_used = "baseline"
        notes_parts.append(
            "Forecast model timed out or exceeded server memory; showing 3-month daily average baseline instead."
        )
    except Exception as exc:
        total, lo, hi, daily = _predict_baseline(daily_df, target_start, target_end)
        model_used = "baseline"
        notes_parts.append(
            f"Prophet unavailable or failed to fit ({exc}); fell back to 3-month daily average baseline."
        )

    notes_parts.append("Note: Current data is synthetic, so real-world forecast error will be higher.")

    # Recent 90 days of actuals for dashboard chart
    recent_90 = daily_df.tail(90)
    recent_actuals = [
        {"date": row["ds"].strftime("%Y-%m-%d"), "actual": round(float(row["y"]), 2)}
        for _, row in recent_90.iterrows()
    ]

    # Same calendar month last year total
    ly_year = target_start.year - 1
    ly_month = target_start.month
    ly_start = date(ly_year, ly_month, 1)
    ly_end = date(ly_year, ly_month, calendar.monthrange(ly_year, ly_month)[1])
    ly_df = daily_df[
        (daily_df["ds"] >= pd.Timestamp(ly_start)) & (daily_df["ds"] <= pd.Timestamp(ly_end))
    ]
    same_month_last_year_total = (
        round(float(ly_df["y"].sum()), 2) if not ly_df.empty and float(ly_df["y"].sum()) > 0 else None
    )

    # Current calendar month so far total
    cur_month_start = today.replace(day=1)
    cur_df = daily_df[
        (daily_df["ds"] >= pd.Timestamp(cur_month_start)) & (daily_df["ds"] <= pd.Timestamp(today))
    ]
    current_month_so_far_total = round(float(cur_df["y"].sum()), 2) if not cur_df.empty else None

    return {
        "month": month_label,
        "predicted_total": total,
        "lower": lo,
        "upper": hi,
        "model_used": model_used,
        "daily": daily,
        "recent_actuals": recent_actuals,
        "same_month_last_year_total": same_month_last_year_total,
        "current_month_so_far_total": current_month_so_far_total,
        "backtest": {
            "prophet_mape": prophet_mape,
            "baseline_mape": baseline_mape,
            "seasonal_naive_mape": seasonal_naive_mape,
        },
        "notes": " ".join(notes_parts),
    }


def get_next_month_forecast(db: Session, user_id: int, force_retrain: bool = False) -> dict:
    """Return cached next-month forecast for user_id, or train and cache if missing/forced."""
    with _cache_lock:
        if not force_retrain and user_id in _forecast_cache:
            return _forecast_cache[user_id]

    result = _compute_forecast(db, user_id)
    with _cache_lock:
        _forecast_cache[user_id] = result
    return result
