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

from app import models
from app.database import get_db
from app.services import dashboard as svc
from app.services.auth import get_current_user

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@router.get("/summary")
def summary(
    from_date: Optional[date] = Query(None, alias="from"),
    to_date: Optional[date] = Query(None, alias="to"),
    supplier_id: Optional[int] = Query(None),
    category: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """
    Totals for the given date range (and optional supplier/category filter on purchases):
    total_sales, total_purchases, total_expenses,
    gross_profit, net_profit,
    cash/online/card split, customer_dues.
    """
    return svc.get_summary(
        db, from_date, to_date, supplier_id=supplier_id, category=category, user_id=current_user.id
    )


@router.get("/compare")
def compare(
    from_date: Optional[date] = Query(None, alias="from"),
    to_date: Optional[date] = Query(None, alias="to"),
    supplier_id: Optional[int] = Query(None),
    category: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """
    Compare current period against the immediately preceding period of the same length.
    Returns current, previous, and % changes per KPI.
    """
    return svc.get_compare(
        db, from_date, to_date, supplier_id=supplier_id, category=category, user_id=current_user.id
    )


@router.get("/sales-trend")
def sales_trend(
    from_date: Optional[date] = Query(None, alias="from"),
    to_date: Optional[date] = Query(None, alias="to"),
    group: str = Query("month", pattern="^(day|week|month)$"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """
    Sales grouped by day | week | month.
    Returns a list of {date/week_start/month, total_sales}.
    """
    return svc.get_sales_trend(db, from_date, to_date, group, user_id=current_user.id)


@router.get("/top-suppliers")
def top_suppliers(
    from_date: Optional[date] = Query(None, alias="from"),
    to_date: Optional[date] = Query(None, alias="to"),
    limit: int = Query(5, ge=1, le=50),
    supplier_id: Optional[int] = Query(None),
    category: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Top suppliers by total purchase amount in the period."""
    return svc.get_top_suppliers(
        db,
        from_date,
        to_date,
        limit,
        supplier_id=supplier_id,
        category=category,
        user_id=current_user.id,
    )


@router.get("/top-items")
def top_items(
    from_date: Optional[date] = Query(None, alias="from"),
    to_date: Optional[date] = Query(None, alias="to"),
    limit: int = Query(10, ge=1, le=100),
    supplier_id: Optional[int] = Query(None),
    category: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """
    Top items by purchase amount + category roll-up totals.
    Returns {top_items: [...], category_totals: [...]}.
    """
    return svc.get_top_items(
        db,
        from_date,
        to_date,
        limit,
        supplier_id=supplier_id,
        category=category,
        user_id=current_user.id,
    )


@router.get("/supplier-dues")
def supplier_dues(
    supplier_id: Optional[int] = Query(None),
    category: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """
    Per-supplier outstanding balance:
    opening_balance + total_billed - total_paid → amount_due.
    Covers all history (not date-filtered — dues are cumulative).
    """
    return svc.get_supplier_dues(
        db, supplier_id=supplier_id, category=category, user_id=current_user.id
    )


@router.get("/expense-breakdown")
def expense_breakdown(
    from_date: Optional[date] = Query(None, alias="from"),
    to_date: Optional[date] = Query(None, alias="to"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Expense totals and counts grouped by category."""
    return svc.get_expense_breakdown(db, from_date, to_date, user_id=current_user.id)


@router.get("/item-names")
def item_names(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Distinct purchased item names sorted alphabetically."""
    return svc.get_purchased_item_names(db, user_id=current_user.id)


@router.get("/item-price-history")
def item_price_history(
    item_name: str = Query(..., min_length=1),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """
    All purchase records for the given item (case-insensitive match),
    ordered by date — use for price-over-time line charts per supplier.
    """
    return svc.get_item_price_history(db, item_name, user_id=current_user.id)


@router.get("/insights")
def insights(
    from_date: Optional[date] = Query(None, alias="from"),
    to_date: Optional[date] = Query(None, alias="to"),
    supplier_id: Optional[int] = Query(None),
    category: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Rule-based summary sentences for the selected period."""
    return svc.get_insights(
        db, from_date, to_date, supplier_id=supplier_id, category=category, user_id=current_user.id
    )
