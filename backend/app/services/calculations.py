from datetime import date
from typing import Iterable, Optional

from fastapi import HTTPException, status

from app import models, schemas


def compute_line_total(
    quantity: float,
    price_per_unit: float,
    discount: float = 0,
    gst_percent: float = 0,
) -> float:
    """Compute purchase item line total: (qty * price - discount) * (1 + gst/100)."""
    subtotal = float(quantity) * float(price_per_unit) - float(discount or 0)
    total = subtotal * (1 + float(gst_percent or 0) / 100.0)
    return round(total, 2)


def compute_bill_total(items: Iterable, transport_charge: float = 0) -> float:
    """Compute total purchase bill: sum of item line totals + transport charge."""
    items_sum = sum(
        compute_line_total(
            item.quantity,
            item.price_per_unit,
            item.discount or 0,
            item.gst_percent or 0,
        )
        for item in items
    )
    return round(items_sum + float(transport_charge or 0), 2)


def validate_and_resolve_payment(
    payment_status: str,
    amount_paid: Optional[float],
    bill_total: float,
) -> float:
    """Enforce payment rules and resolve default amount_paid when omitted."""
    if payment_status == "partial" and amount_paid is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="amount_paid is required when payment_status is 'partial'.",
        )

    if amount_paid is None:
        resolved = bill_total if payment_status == "paid" else 0.0
    else:
        resolved = round(float(amount_paid), 2)

    if resolved > bill_total:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"amount_paid ({resolved}) cannot exceed bill total ({bill_total}).",
        )

    return resolved


def build_purchase_response(purchase: models.Purchase) -> schemas.PurchaseResponse:
    """Build a PurchaseResponse with computed line_total and bill_total."""
    item_responses = [
        schemas.PurchaseItemResponse(
            id=item.id,
            purchase_id=item.purchase_id,
            item_name=item.item_name,
            category=item.category,
            quantity=float(item.quantity),
            unit=item.unit,
            price_per_unit=float(item.price_per_unit),
            size=item.size,
            colour=item.colour,
            brand=item.brand,
            discount=float(item.discount or 0),
            gst_percent=float(item.gst_percent or 0),
            line_total=compute_line_total(
                item.quantity,
                item.price_per_unit,
                item.discount or 0,
                item.gst_percent or 0,
            ),
        )
        for item in purchase.items
    ]
    transport = float(purchase.transport_charge or 0)
    bill_total = round(sum(i.line_total for i in item_responses) + transport, 2)

    return schemas.PurchaseResponse(
        id=purchase.id,
        supplier_id=purchase.supplier_id,
        supplier_name=purchase.supplier.name if purchase.supplier else None,
        purchase_date=purchase.purchase_date,
        bill_no=purchase.bill_no,
        payment_status=purchase.payment_status,
        amount_paid=float(purchase.amount_paid or 0),
        payment_mode=purchase.payment_mode,
        transport_charge=transport,
        notes=purchase.notes,
        source=purchase.source or "form",
        items=item_responses,
        bill_total=bill_total,
        created_at=purchase.created_at,
    )


def compute_sales_warning(
    total_sales: float,
    cash_received: float,
    online_received: float,
    card_received: float,
    credit_given: float,
) -> Optional[str]:
    """Warn if cash + online + card does not roughly equal total_sales - credit_given."""
    received = float(cash_received) + float(online_received) + float(card_received or 0)
    expected = float(total_sales) - float(credit_given or 0)
    diff = round(abs(received - expected), 2)
    if diff > 1.0:
        return (
            f"Payment mismatch: cash + online + card ({received:.2f}) differs from "
            f"total_sales - credit_given ({expected:.2f}) by {diff:.2f}."
        )
    return None


def build_sales_response(entry: models.SalesEntry) -> schemas.SalesEntryResponse:
    """Build a SalesEntryResponse with items and payment-mismatch warning."""
    warning = compute_sales_warning(
        entry.total_sales,
        entry.cash_received,
        entry.online_received,
        entry.card_received or 0,
        entry.credit_given or 0,
    )
    items = [
        schemas.SalesItemResponse(
            id=item.id,
            sales_id=item.sales_id,
            item_name=item.item_name,
            quantity=float(item.quantity),
            price=float(item.price) if item.price is not None else None,
        )
        for item in entry.items
    ]
    return schemas.SalesEntryResponse(
        id=entry.id,
        period_type=entry.period_type,
        entry_date=entry.entry_date,
        total_sales=float(entry.total_sales),
        cash_received=float(entry.cash_received),
        online_received=float(entry.online_received),
        card_received=float(entry.card_received or 0),
        credit_given=float(entry.credit_given or 0),
        credit_collected=float(entry.credit_collected or 0),
        num_bills=entry.num_bills,
        returns_amount=float(entry.returns_amount or 0),
        notes=entry.notes,
        source=entry.source or "form",
        items=items,
        warning=warning,
        created_at=entry.created_at,
    )


def apply_date_range(
    query,
    date_column,
    from_date: Optional[date],
    to_date: Optional[date],
):
    """Apply optional inclusive from/to date filters to a SQLAlchemy query."""
    if from_date and to_date and from_date > to_date:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="'from' date cannot be after 'to' date.",
        )
    if from_date:
        query = query.filter(date_column >= from_date)
    if to_date:
        query = query.filter(date_column <= to_date)
    return query
