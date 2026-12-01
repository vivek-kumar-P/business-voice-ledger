"""
services/dashboard.py

All heavy calculations for the /dashboard/* endpoints.
Works directly with SQLAlchemy sessions — no ORM relationships are eagerly
loaded here, only raw column queries via SQLAlchemy Core expressions so the
maths stays transparent and testable.
"""

from __future__ import annotations

from collections import defaultdict
from datetime import date, timedelta
from typing import Optional

from sqlalchemy import Float, cast, func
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
    """Filter a SQLAlchemy query by optional inclusive start and end dates."""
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


def _format_inr(amount: float) -> str:
    """Format a number in Indian Rupee comma notation, e.g. ₹1,20,000."""
    neg = amount < 0
    val = round(abs(amount))
    s = str(val)
    if len(s) > 3:
        last3 = s[-3:]
        rest = s[:-3]
        parts = []
        while len(rest) > 2:
            parts.append(rest[-2:])
            rest = rest[:-2]
        if rest:
            parts.append(rest)
        formatted = ",".join(reversed(parts)) + "," + last3
    else:
        formatted = s
    return f"{'-' if neg else ''}₹{formatted}"


# ---------------------------------------------------------------------------
# GET /dashboard/summary
# ---------------------------------------------------------------------------

def get_summary(
    db: Session,
    from_date: Optional[date],
    to_date: Optional[date],
    supplier_id: Optional[int] = None,
    category: Optional[str] = None,
    user_id: int = 0,
) -> dict:
    """Compute sales, purchases, expenses, profit, and payment split for a period."""
    # --- Total Sales ---
    sq = db.query(func.sum(SalesEntry.total_sales).label("ts")).filter(SalesEntry.user_id == user_id)
    sq = _apply_date_filter(sq, SalesEntry.entry_date, from_date, to_date)
    total_sales = float(sq.scalar() or 0)

    # Payment split
    for_split = db.query(
        func.sum(SalesEntry.cash_received).label("cash"),
        func.sum(SalesEntry.online_received).label("online"),
        func.sum(SalesEntry.card_received).label("card"),
        func.sum(SalesEntry.credit_given).label("cg"),
        func.sum(SalesEntry.credit_collected).label("cc"),
    ).filter(SalesEntry.user_id == user_id)
    for_split = _apply_date_filter(for_split, SalesEntry.entry_date, from_date, to_date)
    row = for_split.one()
    cash_total = float(row.cash or 0)
    online_total = float(row.online or 0)
    card_total = float(row.card or 0)
    credit_given = float(row.cg or 0)
    credit_coll = float(row.cc or 0)
    customer_dues = round(credit_given - credit_coll, 2)

    # --- Total Purchases (sum of item line totals + transport) ---
    pq = (
        db.query(
            func.sum(_bill_total_expr()).label("items_total"),
        )
        .join(Purchase, PurchaseItem.purchase_id == Purchase.id)
        .filter(Purchase.user_id == user_id)
    )
    pq = _apply_date_filter(pq, Purchase.purchase_date, from_date, to_date)
    if supplier_id is not None:
        pq = pq.filter(Purchase.supplier_id == supplier_id)
    if category:
        pq = pq.filter(func.lower(PurchaseItem.category) == category.lower().strip())
    items_total = float(pq.scalar() or 0)

    # Transport total (only include when not filtering down to a single item category)
    transport_total = 0.0
    if not category:
        tq = db.query(func.sum(Purchase.transport_charge).label("tc")).filter(Purchase.user_id == user_id)
        tq = _apply_date_filter(tq, Purchase.purchase_date, from_date, to_date)
        if supplier_id is not None:
            tq = tq.filter(Purchase.supplier_id == supplier_id)
        transport_total = float(tq.scalar() or 0)

    total_purchases = round(items_total + transport_total, 2)

    # --- Total Expenses ---
    eq = db.query(func.sum(Expense.amount).label("exp")).filter(Expense.user_id == user_id)
    eq = _apply_date_filter(eq, Expense.expense_date, from_date, to_date)
    total_expenses = float(eq.scalar() or 0)

    gross_profit = round(total_sales - total_purchases, 2)
    net_profit = round(gross_profit - total_expenses, 2)

    return {
        "total_sales": round(total_sales, 2),
        "total_purchases": total_purchases,
        "total_expenses": round(total_expenses, 2),
        "gross_profit": gross_profit,
        "net_profit": net_profit,
        "cash_total": round(cash_total, 2),
        "online_total": round(online_total, 2),
        "card_total": round(card_total, 2),
        "customer_dues": customer_dues,
    }


# ---------------------------------------------------------------------------
# GET /dashboard/compare
# ---------------------------------------------------------------------------

def get_compare(
    db: Session,
    from_date: Optional[date],
    to_date: Optional[date],
    supplier_id: Optional[int] = None,
    category: Optional[str] = None,
    user_id: int = 0,
) -> dict:
    """Compare current period KPIs against the immediately preceding period."""
    eff_to = to_date or date.today()
    eff_from = from_date or eff_to.replace(day=1)

    span_days = max(1, (eff_to - eff_from).days + 1)
    prev_to = eff_from - timedelta(days=1)
    prev_from = prev_to - timedelta(days=span_days - 1)

    current = get_summary(
        db, eff_from, eff_to, supplier_id=supplier_id, category=category, user_id=user_id
    )
    previous = get_summary(
        db, prev_from, prev_to, supplier_id=supplier_id, category=category, user_id=user_id
    )

    keys = [
        "total_sales",
        "total_purchases",
        "total_expenses",
        "gross_profit",
        "net_profit",
        "customer_dues",
    ]
    changes: dict[str, Optional[float]] = {}
    for k in keys:
        curr_val = current[k]
        prev_val = previous[k]
        if prev_val == 0:
            changes[k] = None
        else:
            changes[k] = round(((curr_val - prev_val) / abs(prev_val)) * 100.0, 1)

    return {
        "from": str(eff_from),
        "to": str(eff_to),
        "prev_from": str(prev_from),
        "prev_to": str(prev_to),
        "current": current,
        "previous": previous,
        "changes": changes,
    }


# ---------------------------------------------------------------------------
# GET /dashboard/sales-trend
# ---------------------------------------------------------------------------

def get_sales_trend(
    db: Session,
    from_date: Optional[date],
    to_date: Optional[date],
    group: str,  # "day" | "week" | "month"
    user_id: int = 0,
) -> list[dict]:
    """Aggregate sales totals by day, week, or month for a user."""
    q = db.query(SalesEntry.entry_date, SalesEntry.total_sales).filter(SalesEntry.user_id == user_id)
    q = _apply_date_filter(q, SalesEntry.entry_date, from_date, to_date)
    rows = q.order_by(SalesEntry.entry_date).all()

    if group == "day":
        daily: dict[date, float] = defaultdict(float)
        for entry_date, total in rows:
            daily[entry_date] += float(total or 0)
        return [{"date": str(d), "total_sales": round(v, 2)} for d, v in sorted(daily.items())]

    elif group == "week":
        weekly: dict[date, float] = defaultdict(float)
        for entry_date, total in rows:
            week_start = entry_date - timedelta(days=entry_date.weekday())
            weekly[week_start] += float(total or 0)
        return [{"week_start": str(d), "total_sales": round(v, 2)} for d, v in sorted(weekly.items())]

    else:  # month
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
    supplier_id: Optional[int] = None,
    category: Optional[str] = None,
    user_id: int = 0,
) -> list[dict]:
    """Return top suppliers ranked by total purchase spend in the period."""
    items_q = (
        db.query(
            Purchase.supplier_id,
            func.sum(_bill_total_expr()).label("items_total"),
        )
        .join(PurchaseItem, PurchaseItem.purchase_id == Purchase.id)
        .filter(Purchase.user_id == user_id)
    )
    items_q = _apply_date_filter(items_q, Purchase.purchase_date, from_date, to_date)
    if supplier_id is not None:
        items_q = items_q.filter(Purchase.supplier_id == supplier_id)
    if category:
        items_q = items_q.filter(func.lower(PurchaseItem.category) == category.lower().strip())
    items_q = items_q.group_by(Purchase.supplier_id)
    item_rows = items_q.all()

    transport_by_sup: dict[int, float] = {}
    if not category:
        tq = (
            db.query(
                Purchase.supplier_id,
                func.sum(Purchase.transport_charge).label("transport_total"),
            )
            .filter(Purchase.user_id == user_id)
        )
        tq = _apply_date_filter(tq, Purchase.purchase_date, from_date, to_date)
        if supplier_id is not None:
            tq = tq.filter(Purchase.supplier_id == supplier_id)
        tq = tq.group_by(Purchase.supplier_id)
        for sid, t_amt in tq.all():
            transport_by_sup[sid] = float(t_amt or 0)

    supplier_map = {
        s.id: s.name
        for s in db.query(Supplier.id, Supplier.name).filter(Supplier.user_id == user_id).all()
    }

    result = []
    for sid, items_total in item_rows:
        total = round(float(items_total or 0) + transport_by_sup.get(sid, 0.0), 2)
        result.append({
            "supplier_id": sid,
            "supplier_name": supplier_map.get(sid, "Unknown"),
            "total_amount": total,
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
    supplier_id: Optional[int] = None,
    category: Optional[str] = None,
    user_id: int = 0,
) -> dict:
    """Return top purchased items and categories ranked by spend."""
    q = (
        db.query(
            PurchaseItem.item_name,
            PurchaseItem.category,
            func.sum(_bill_total_expr()).label("total_amount"),
            func.sum(PurchaseItem.quantity).label("total_qty"),
        )
        .join(Purchase, PurchaseItem.purchase_id == Purchase.id)
        .filter(Purchase.user_id == user_id)
    )
    q = _apply_date_filter(q, Purchase.purchase_date, from_date, to_date)
    if supplier_id is not None:
        q = q.filter(Purchase.supplier_id == supplier_id)
    if category:
        q = q.filter(func.lower(PurchaseItem.category) == category.lower().strip())
    q = q.group_by(PurchaseItem.item_name, PurchaseItem.category)
    q = q.order_by(func.sum(_bill_total_expr()).desc())
    rows = q.all()

    top_items = [
        {
            "item_name": row.item_name,
            "category": row.category,
            "total_amount": round(float(row.total_amount or 0), 2),
            "total_qty": round(float(row.total_qty or 0), 2),
        }
        for row in rows[:limit]
    ]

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

def get_supplier_dues(
    db: Session,
    supplier_id: Optional[int] = None,
    category: Optional[str] = None,
    user_id: int = 0,
) -> list[dict]:
    """
    Per supplier:
      opening_balance + sum(bill_total) - sum(amount_paid)
    """
    sq = db.query(Supplier).filter(Supplier.user_id == user_id)
    if supplier_id is not None:
        sq = sq.filter(Supplier.id == supplier_id)
    if category:
        cat_lower = category.lower().strip()
        sup_ids_with_cat = (
            db.query(Purchase.supplier_id)
            .join(PurchaseItem, PurchaseItem.purchase_id == Purchase.id)
            .filter(Purchase.user_id == user_id)
            .filter(func.lower(PurchaseItem.category) == cat_lower)
            .distinct()
        )
        sq = sq.filter(Supplier.id.in_(sup_ids_with_cat))

    suppliers = sq.all()

    supplier_ids = [sup.id for sup in suppliers]
    totals_by_supplier = {
        sup.id: {"total_billed": 0.0, "total_paid": 0.0}
        for sup in suppliers
    }

    purchase_rows = (
        db.query(Purchase.supplier_id, Purchase.amount_paid, Purchase.transport_charge)
        .filter(Purchase.user_id == user_id, Purchase.supplier_id.in_(supplier_ids))
        .all()
    )
    for row in purchase_rows:
        totals = totals_by_supplier[row.supplier_id]
        totals["total_billed"] += float(row.transport_charge or 0)
        totals["total_paid"] += float(row.amount_paid or 0)

    item_rows = (
        db.query(
            Purchase.supplier_id,
            PurchaseItem.quantity,
            PurchaseItem.price_per_unit,
            PurchaseItem.discount,
            PurchaseItem.gst_percent,
        )
        .join(Purchase, PurchaseItem.purchase_id == Purchase.id)
        .filter(Purchase.user_id == user_id, Purchase.supplier_id.in_(supplier_ids))
        .all()
    )
    for row in item_rows:
        totals_by_supplier[row.supplier_id]["total_billed"] += compute_line_total(
            row.quantity,
            row.price_per_unit,
            row.discount or 0,
            row.gst_percent or 0,
        )

    result = []
    for sup in suppliers:
        totals = totals_by_supplier[sup.id]
        total_billed = totals["total_billed"]
        total_paid = totals["total_paid"]
        opening = float(sup.opening_balance or 0)
        due = round(opening + total_billed - total_paid, 2)

        result.append({
            "supplier_id": sup.id,
            "supplier_name": sup.name,
            "opening_balance": opening,
            "total_billed": round(total_billed, 2),
            "total_paid": round(total_paid, 2),
            "amount_due": due,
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
    user_id: int = 0,
) -> list[dict]:
    """Return total expenses grouped by category for the period."""
    q = (
        db.query(
            Expense.category,
            func.sum(Expense.amount).label("total"),
            func.count(Expense.id).label("count"),
        )
        .filter(Expense.user_id == user_id)
    )
    q = _apply_date_filter(q, Expense.expense_date, from_date, to_date)
    q = q.group_by(Expense.category).order_by(func.sum(Expense.amount).desc())

    return [
        {
            "category": row.category,
            "total_amount": round(float(row.total or 0), 2),
            "count": int(row.count),
        }
        for row in q.all()
    ]


# ---------------------------------------------------------------------------
# GET /dashboard/item-price-history & item names
# ---------------------------------------------------------------------------

def get_purchased_item_names(db: Session, user_id: int = 0) -> list[str]:
    """Return sorted distinct item names from all purchase items."""
    rows = (
        db.query(PurchaseItem.item_name)
        .join(Purchase, PurchaseItem.purchase_id == Purchase.id)
        .filter(Purchase.user_id == user_id)
        .distinct()
        .order_by(PurchaseItem.item_name)
        .all()
    )
    return [r[0] for r in rows if r[0]]


def get_item_price_history(db: Session, item_name: str, user_id: int = 0) -> list[dict]:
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
        .filter(Purchase.user_id == user_id)
        .filter(func.lower(PurchaseItem.item_name) == item_name.lower().strip())
        .order_by(Purchase.purchase_date)
    )

    supplier_map = {
        s.id: s.name
        for s in db.query(Supplier.id, Supplier.name).filter(Supplier.user_id == user_id).all()
    }

    return [
        {
            "date": str(row.purchase_date),
            "supplier_id": row.supplier_id,
            "supplier_name": supplier_map.get(row.supplier_id, "Unknown"),
            "price_per_unit": float(row.price_per_unit),
            "discount": float(row.discount or 0),
            "quantity": float(row.quantity),
            "unit": row.unit,
        }
        for row in q.all()
    ]


# ---------------------------------------------------------------------------
# GET /dashboard/insights
# ---------------------------------------------------------------------------

def get_insights(
    db: Session,
    from_date: Optional[date],
    to_date: Optional[date],
    supplier_id: Optional[int] = None,
    category: Optional[str] = None,
    user_id: int = 0,
) -> dict:
    """
    Rule-based 3-5 sentence summary for the selected period.
    """
    cmp = get_compare(
        db, from_date, to_date, supplier_id=supplier_id, category=category, user_id=user_id
    )
    curr = cmp["current"]
    sales_chg = cmp["changes"]["total_sales"]

    sentences: list[str] = []

    # 1. Sales trend vs previous period
    if curr["total_sales"] == 0:
        sentences.append("No sales were recorded in this period.")
    elif sales_chg is not None:
        if sales_chg > 0:
            sentences.append(
                f"Sales rose {abs(sales_chg):.1f}% vs the previous period to {_format_inr(curr['total_sales'])}."
            )
        elif sales_chg < 0:
            sentences.append(
                f"Sales fell {abs(sales_chg):.1f}% vs the previous period to {_format_inr(curr['total_sales'])}."
            )
        else:
            sentences.append(
                f"Sales stayed flat vs the previous period at {_format_inr(curr['total_sales'])}."
            )
    else:
        sentences.append(f"Total sales for this period were {_format_inr(curr['total_sales'])}.")

    # 2. Net profit
    net = curr["net_profit"]
    if net >= 0:
        sentences.append(f"Net profit was {_format_inr(net)}.")
    else:
        sentences.append(f"Net loss was {_format_inr(abs(net))}.")

    # 3. Top supplier
    top_sups = get_top_suppliers(
        db,
        cmp["from"] and date.fromisoformat(cmp["from"]),
        cmp["to"] and date.fromisoformat(cmp["to"]),
        limit=1,
        supplier_id=supplier_id,
        category=category,
        user_id=user_id,
    )
    if top_sups:
        ts = top_sups[0]
        sentences.append(
            f"Top supplier was {ts['supplier_name']} ({_format_inr(ts['total_amount'])})."
        )

    # 4. Biggest expense category
    exp_list = get_expense_breakdown(
        db,
        date.fromisoformat(cmp["from"]),
        date.fromisoformat(cmp["to"]),
        user_id=user_id,
    )
    if exp_list:
        top_exp = exp_list[0]
        cat_label = top_exp["category"].replace("_", " ")
        sentences.append(
            f"Biggest expense was {cat_label} ({_format_inr(top_exp['total_amount'])})."
        )

    # 5. Total supplier dues
    dues = get_supplier_dues(db, supplier_id=supplier_id, category=category, user_id=user_id)
    total_due = sum(max(0.0, d["amount_due"]) for d in dues)
    if total_due > 0:
        sentences.append(f"You owe suppliers {_format_inr(total_due)} in total.")
    else:
        sentences.append("All supplier dues are cleared.")

    return {
        "sentences": sentences,
        "summary_text": " ".join(sentences),
    }
