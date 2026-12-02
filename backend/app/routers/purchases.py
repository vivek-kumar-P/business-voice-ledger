from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session, joinedload

from app import models, schemas
from app.database import get_db
from app.services.auth import get_current_user
from app.services.calculations import (
    apply_date_range,
    build_purchase_response,
    compute_bill_total,
    validate_and_resolve_payment,
)

router = APIRouter(prefix="/purchases", tags=["Purchases"])


def _get_purchase_or_404(db: Session, purchase_id: int, user_id: int) -> models.Purchase:
    purchase = (
        db.query(models.Purchase)
        .options(joinedload(models.Purchase.items), joinedload(models.Purchase.supplier))
        .filter(models.Purchase.id == purchase_id, models.Purchase.user_id == user_id)
        .first()
    )
    if not purchase:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Purchase {purchase_id} not found.",
        )
    return purchase


def _ensure_supplier_exists(db: Session, supplier_id: int, user_id: int) -> None:
    exists = (
        db.query(models.Supplier.id)
        .filter(models.Supplier.id == supplier_id, models.Supplier.user_id == user_id)
        .first()
    )
    if not exists:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Supplier {supplier_id} not found.",
        )


@router.get("", response_model=list[schemas.PurchaseResponse])
def list_purchases(
    from_date: Optional[date] = Query(default=None, alias="from"),
    to_date: Optional[date] = Query(default=None, alias="to"),
    supplier_id: Optional[int] = Query(default=None),
    limit: Optional[int] = Query(default=None, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    query = (
        db.query(models.Purchase)
        .options(
            joinedload(models.Purchase.items),
            joinedload(models.Purchase.supplier),
        )
        .filter(models.Purchase.user_id == current_user.id)
    )
    if supplier_id is not None:
        query = query.filter(models.Purchase.supplier_id == supplier_id)
    query = apply_date_range(query, models.Purchase.purchase_date, from_date, to_date)
    query = query.order_by(models.Purchase.purchase_date.desc(), models.Purchase.id.desc())
    if limit is not None:
        query = query.limit(limit)
    purchases = query.all()
    return [build_purchase_response(p) for p in purchases]


@router.post("", response_model=schemas.PurchaseResponse, status_code=status.HTTP_201_CREATED)
def create_purchase(
    payload: schemas.PurchaseCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _ensure_supplier_exists(db, payload.supplier_id, current_user.id)

    bill_total = compute_bill_total(payload.items, payload.transport_charge)
    resolved_amount_paid = validate_and_resolve_payment(
        payload.payment_status,
        payload.amount_paid,
        bill_total,
    )

    purchase = models.Purchase(
        user_id=current_user.id,
        supplier_id=payload.supplier_id,
        purchase_date=payload.purchase_date,
        bill_no=payload.bill_no,
        payment_status=payload.payment_status,
        amount_paid=resolved_amount_paid,
        payment_mode=payload.payment_mode,
        transport_charge=payload.transport_charge,
        notes=payload.notes,
        source=payload.source,
        items=[models.PurchaseItem(**item.model_dump()) for item in payload.items],
    )
    db.add(purchase)
    db.commit()
    return build_purchase_response(_get_purchase_or_404(db, purchase.id, current_user.id))


@router.get("/{purchase_id}", response_model=schemas.PurchaseResponse)
def get_purchase(
    purchase_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    return build_purchase_response(_get_purchase_or_404(db, purchase_id, current_user.id))


@router.put("/{purchase_id}", response_model=schemas.PurchaseResponse)
def update_purchase(
    purchase_id: int,
    payload: schemas.PurchaseUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    purchase = _get_purchase_or_404(db, purchase_id, current_user.id)
    updates = payload.model_dump(exclude_unset=True)

    if "supplier_id" in updates:
        _ensure_supplier_exists(db, updates["supplier_id"], current_user.id)

    new_items_data = updates.pop("items", None)
    items_for_total = payload.items if new_items_data is not None else purchase.items
    new_transport = updates.get("transport_charge", float(purchase.transport_charge or 0))
    new_status = updates.get("payment_status", purchase.payment_status)

    if "amount_paid" in updates:
        candidate_amount_paid = updates["amount_paid"]
    elif "payment_status" in updates and new_status == "partial":
        # Switching to partial without supplying a new amount_paid requires explicit input.
        candidate_amount_paid = None
    else:
        candidate_amount_paid = float(purchase.amount_paid or 0)

    bill_total = compute_bill_total(items_for_total, new_transport)
    updates["amount_paid"] = validate_and_resolve_payment(
        new_status,
        candidate_amount_paid,
        bill_total,
    )

    for field, value in updates.items():
        setattr(purchase, field, value)

    if payload.items is not None:
        purchase.items = [models.PurchaseItem(**item.model_dump()) for item in payload.items]

    db.commit()
    return build_purchase_response(_get_purchase_or_404(db, purchase.id, current_user.id))


@router.delete("/{purchase_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_purchase(
    purchase_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    purchase = _get_purchase_or_404(db, purchase_id, current_user.id)
    db.delete(purchase)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
