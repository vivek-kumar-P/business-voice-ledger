"""
routers/dashboard.py

Dashboard API — read-only analytics endpoints.
All heavy maths is in services/dashboard.py.
"""

from __future__ import annotations

from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.services import dashboard as svc

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


# ---------------------------------------------------------------------------
# DB dependency
# ---------------------------------------------------------------------------

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@router.get("/summary")
def summary(
    from_date: Optional[date] = Query(None, alias="from"),
    to_date:   Optional[date] = Query(None, alias="to"),
    db: Session = Depends(get_db),
):
    """
    Totals for the given date range:
    total_sales, total_purchases, total_expenses,
    gross_profit, net_profit,
    cash/online/card split, customer_dues.
    """
    return svc.get_summary(db, from_date, to_date)


@router.get("/sales-trend")
def sales_trend(
    from_date: Optional[date] = Query(None, alias="from"),
    to_date:   Optional[date] = Query(None, alias="to"),
    group: str = Query("month", pattern="^(day|week|month)$"),
    db: Session = Depends(get_db),
):
    """
    Sales grouped by day | week | month.
    Returns a list of {date/week_start/month, total_sales}.
    """
    return svc.get_sales_trend(db, from_date, to_date, group)


@router.get("/top-suppliers")
def top_suppliers(
    from_date: Optional[date] = Query(None, alias="from"),
    to_date:   Optional[date] = Query(None, alias="to"),
    limit: int = Query(5, ge=1, le=50),
    db: Session = Depends(get_db),
):
    """Top suppliers by total purchase amount in the period."""
    return svc.get_top_suppliers(db, from_date, to_date, limit)


@router.get("/top-items")
def top_items(
    from_date: Optional[date] = Query(None, alias="from"),
    to_date:   Optional[date] = Query(None, alias="to"),
    limit: int = Query(10, ge=1, le=100),
    db: Session = Depends(get_db),
):
    """
    Top items by purchase amount + category roll-up totals.
    Returns {top_items: [...], category_totals: [...]}.
    """
    return svc.get_top_items(db, from_date, to_date, limit)


@router.get("/supplier-dues")
def supplier_dues(db: Session = Depends(get_db)):
    """
    Per-supplier outstanding balance:
    opening_balance + total_billed - total_paid → amount_due.
    Covers all history (not date-filtered — dues are cumulative).
    """
    return svc.get_supplier_dues(db)


@router.get("/expense-breakdown")
def expense_breakdown(
    from_date: Optional[date] = Query(None, alias="from"),
    to_date:   Optional[date] = Query(None, alias="to"),
    db: Session = Depends(get_db),
):
    """Expense totals and counts grouped by category."""
    return svc.get_expense_breakdown(db, from_date, to_date)


@router.get("/item-price-history")
def item_price_history(
    item_name: str = Query(..., min_length=1),
    db: Session = Depends(get_db),
):
    """
    All purchase records for the given item (case-insensitive match),
    ordered by date — use for price-over-time line charts per supplier.
    """
    return svc.get_item_price_history(db, item_name)
