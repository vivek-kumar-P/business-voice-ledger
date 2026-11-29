"""
services/dashboard.py

All heavy calculations for the /dashboard/* endpoints.
Works directly with SQLAlchemy sessions — no ORM relationships are eagerly
loaded here, only raw column queries via SQLAlchemy Core expressions so the
maths stays transparent and testable.
"""

from __future__ import annotations

from datetime import date, timedelta
from typing import Optional

from sqlalchemy import func, case, cast, Float
from sqlalchemy.orm import Session

from app.models import (
    Expense,
    Purchase,
    PurchaseItem,
    SalesEntry,
    Supplier,
)
from app.services.calculations import compute_line_total


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _apply_date_filter(query, col, from_date: Optional[date], to_date: Optional[date]):
    if from_date:
        query = query.filter(col >= from_date)
    if to_date:
        query = query.filter(col <= to_date)
    return query


def _bill_total_expr():
    """
    SQLAlchemy expression for a single PurchaseItem's line total:
      (quantity * price_per_unit - discount) * (1 + gst_percent / 100)
    Returns a float-cast expression usable in aggregate queries.
    """
    subtotal = (
        cast(PurchaseItem.quantity, Float) * cast(PurchaseItem.price_per_unit, Float)
        - cast(PurchaseItem.discount, Float)
    )
    return subtotal * (1 + cast(PurchaseItem.gst_percent, Float) / 100.0)


# ---------------------------------------------------------------------------
# GET /dashboard/summary
# ---------------------------------------------------------------------------

def get_summary(db: Session, from_date: Optional[date], to_date: Optional[date]) -> dict:
    # --- Total Sales ---
    sq = db.query(func.sum(SalesEntry.total_sales).label("ts"))
    sq = _apply_date_filter(sq, SalesEntry.entry_date, from_date, to_date)
    total_sales = float(sq.scalar() or 0)

    # Payment split
    for_split = db.query(
        func.sum(SalesEntry.cash_received).label("cash"),
        func.sum(SalesEntry.online_received).label("online"),
        func.sum(SalesEntry.card_received).label("card"),
        func.sum(SalesEntry.credit_given).label("cg"),
        func.sum(SalesEntry.credit_collected).label("cc"),
    )
    for_split = _apply_date_filter(for_split, SalesEntry.entry_date, from_date, to_date)
    row = for_split.one()
    cash_total     = float(row.cash   or 0)
    online_total   = float(row.online or 0)
    card_total     = float(row.card   or 0)
    credit_given   = float(row.cg     or 0)
    credit_coll    = float(row.cc     or 0)
    customer_dues  = round(credit_given - credit_coll, 2)

    # --- Total Purchases (sum of item line totals + transport) ---
    # Join purchases → items, filter by purchase_date
    pq = db.query(
        func.sum(_bill_total_expr()).label("items_total"),
    ).join(Purchase, PurchaseItem.purchase_id == Purchase.id)
    pq = _apply_date_filter(pq, Purchase.purchase_date, from_date, to_date)
    items_total = float(pq.scalar() or 0)

    # transport total
    tq = db.query(func.sum(Purchase.transport_charge).label("tc"))
    tq = _apply_date_filter(tq, Purchase.purchase_date, from_date, to_date)
    transport_total = float(tq.scalar() or 0)

    total_purchases = round(items_total + transport_total, 2)

    # --- Total Expenses ---
    eq = db.query(func.sum(Expense.amount).label("exp"))
    eq = _apply_date_filter(eq, Expense.expense_date, from_date, to_date)
    total_expenses = float(eq.scalar() or 0)

    gross_profit = round(total_sales - total_purchases, 2)
    net_profit   = round(gross_profit - total_expenses, 2)

    return {
        "total_sales":      round(total_sales, 2),
        "total_purchases":  total_purchases,
        "total_expenses":   round(total_expenses, 2),
        "gross_profit":     gross_profit,
        "net_profit":       net_profit,
        "cash_total":       round(cash_total, 2),
        "online_total":     round(online_total, 2),
        "card_total":       round(card_total, 2),
        "customer_dues":    customer_dues,
    }


# ---------------------------------------------------------------------------
# GET /dashboard/sales-trend
# ---------------------------------------------------------------------------

def get_sales_trend(
    db: Session,
    from_date: Optional[date],
    to_date: Optional[date],
    group: str,  # "day" | "week" | "month"
) -> list[dict]:
    q = db.query(SalesEntry.entry_date, SalesEntry.total_sales)
    q = _apply_date_filter(q, SalesEntry.entry_date, from_date, to_date)
    rows = q.order_by(SalesEntry.entry_date).all()

    if group == "day":
        # Return one point per day (sum if multiple entries on same date)
        from collections import defaultdict
        daily: dict[date, float] = defaultdict(float)
        for entry_date, total in rows:
            daily[entry_date] += float(total or 0)
        return [{"date": str(d), "total_sales": round(v, 2)} for d, v in sorted(daily.items())]

    elif group == "week":
        from collections import defaultdict
        weekly: dict[date, float] = defaultdict(float)
        for entry_date, total in rows:
            # ISO week Monday
            week_start = entry_date - timedelta(days=entry_date.weekday())
            weekly[week_start] += float(total or 0)
        return [{"week_start": str(d), "total_sales": round(v, 2)} for d, v in sorted(weekly.items())]

    else:  # month
        from collections import defaultdict
        monthly: dict[tuple, float] = defaultdict(float)
        for entry_date, total in rows:
            monthly[(entry_date.year, entry_date.month)] += float(total or 0)
        return [
            {"month": f"{y}-{m:02d}", "total_sales": round(v, 2)}
            for (y, m), v in sorted(monthly.items())
        ]


# ---------------------------------------------------------------------------
# GET /dashboard/top-suppliers
# ---------------------------------------------------------------------------

def get_top_suppliers(
    db: Session,
    from_date: Optional[date],
    to_date: Optional[date],
    limit: int,
) -> list[dict]:
    # Items total per supplier
    items_q = (
        db.query(
            Purchase.supplier_id,
            func.sum(_bill_total_expr()).label("items_total"),
            func.sum(Purchase.transport_charge).label("transport_total"),
        )
        .join(PurchaseItem, PurchaseItem.purchase_id == Purchase.id)
    )
    items_q = _apply_date_filter(items_q, Purchase.purchase_date, from_date, to_date)
    items_q = items_q.group_by(Purchase.supplier_id)

    rows = items_q.all()

    # Map supplier_id → name
    supplier_map = {s.id: s.name for s in db.query(Supplier.id, Supplier.name).all()}

    result = []
    for supplier_id, items_total, transport_total in rows:
        total = round(float(items_total or 0) + float(transport_total or 0), 2)
        result.append({
            "supplier_id":   supplier_id,
            "supplier_name": supplier_map.get(supplier_id, "Unknown"),
            "total_amount":  total,
        })

    result.sort(key=lambda x: x["total_amount"], reverse=True)
    return result[:limit]


# ---------------------------------------------------------------------------
# GET /dashboard/top-items
# ---------------------------------------------------------------------------

def get_top_items(
    db: Session,
    from_date: Optional[date],
    to_date: Optional[date],
    limit: int,
) -> dict:
    q = (
        db.query(
            PurchaseItem.item_name,
            PurchaseItem.category,
            func.sum(_bill_total_expr()).label("total_amount"),
            func.sum(PurchaseItem.quantity).label("total_qty"),
        )
        .join(Purchase, PurchaseItem.purchase_id == Purchase.id)
    )
    q = _apply_date_filter(q, Purchase.purchase_date, from_date, to_date)
    q = q.group_by(PurchaseItem.item_name, PurchaseItem.category)
    q = q.order_by(func.sum(_bill_total_expr()).desc())
    rows = q.all()

    top_items = [
        {
            "item_name":    row.item_name,
            "category":     row.category,
            "total_amount": round(float(row.total_amount or 0), 2),
            "total_qty":    round(float(row.total_qty or 0), 2),
        }
        for row in rows[:limit]
    ]

    # Category totals
    from collections import defaultdict
    cat_totals: dict[str, float] = defaultdict(float)
    for row in rows:
        cat_totals[row.category or "other"] += float(row.total_amount or 0)

    category_totals = [
        {"category": cat, "total_amount": round(amt, 2)}
        for cat, amt in sorted(cat_totals.items(), key=lambda x: -x[1])
    ]

    return {"top_items": top_items, "category_totals": category_totals}


# ---------------------------------------------------------------------------
# GET /dashboard/supplier-dues
# ---------------------------------------------------------------------------

def get_supplier_dues(db: Session) -> list[dict]:
    """
    Per supplier:
      opening_balance + sum(bill_total for credit/partial bills) - sum(amount_paid)
    """
    suppliers = db.query(Supplier).all()

    result = []
    for sup in suppliers:
        # All purchases for this supplier
        purch_rows = db.query(
            Purchase.id,
            Purchase.payment_status,
            Purchase.amount_paid,
            Purchase.transport_charge,
        ).filter(Purchase.supplier_id == sup.id).all()

        total_billed = 0.0
        total_paid   = 0.0
        for prow in purch_rows:
            # bill total for this purchase
            items = db.query(PurchaseItem).filter(PurchaseItem.purchase_id == prow.id).all()
            bill_t = sum(
                compute_line_total(it.quantity, it.price_per_unit, it.discount or 0, it.gst_percent or 0)
                for it in items
            ) + float(prow.transport_charge or 0)
            total_billed += bill_t
            total_paid   += float(prow.amount_paid or 0)

        opening = float(sup.opening_balance or 0)
        due     = round(opening + total_billed - total_paid, 2)

        result.append({
            "supplier_id":      sup.id,
            "supplier_name":    sup.name,
            "opening_balance":  opening,
            "total_billed":     round(total_billed, 2),
            "total_paid":       round(total_paid, 2),
            "amount_due":       due,
        })

    result.sort(key=lambda x: -x["amount_due"])
    return result


# ---------------------------------------------------------------------------
# GET /dashboard/expense-breakdown
# ---------------------------------------------------------------------------

def get_expense_breakdown(
    db: Session,
    from_date: Optional[date],
    to_date: Optional[date],
) -> list[dict]:
    q = (
        db.query(
            Expense.category,
            func.sum(Expense.amount).label("total"),
            func.count(Expense.id).label("count"),
        )
    )
    q = _apply_date_filter(q, Expense.expense_date, from_date, to_date)
    q = q.group_by(Expense.category).order_by(func.sum(Expense.amount).desc())

    return [
        {
            "category":     row.category,
            "total_amount": round(float(row.total or 0), 2),
            "count":        int(row.count),
        }
        for row in q.all()
    ]


# ---------------------------------------------------------------------------
# GET /dashboard/item-price-history
# ---------------------------------------------------------------------------

def get_item_price_history(db: Session, item_name: str) -> list[dict]:
    """
    Returns all purchase rows for the given item_name ordered by date,
    so the frontend can plot price_per_unit over time, by supplier.
    """
    q = (
        db.query(
            Purchase.purchase_date,
            Purchase.supplier_id,
            PurchaseItem.price_per_unit,
            PurchaseItem.discount,
            PurchaseItem.quantity,
            PurchaseItem.unit,
        )
        .join(Purchase, PurchaseItem.purchase_id == Purchase.id)
        .filter(func.lower(PurchaseItem.item_name) == item_name.lower().strip())
        .order_by(Purchase.purchase_date)
    )

    supplier_map = {s.id: s.name for s in db.query(Supplier.id, Supplier.name).all()}

    return [
        {
            "date":           str(row.purchase_date),
            "supplier_id":    row.supplier_id,
            "supplier_name":  supplier_map.get(row.supplier_id, "Unknown"),
            "price_per_unit": float(row.price_per_unit),
            "discount":       float(row.discount or 0),
            "quantity":       float(row.quantity),
            "unit":           row.unit,
        }
        for row in q.all()
    ]
