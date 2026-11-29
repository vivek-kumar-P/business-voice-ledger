from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session, joinedload

from app import models, schemas
from app.database import get_db
from app.services.auth import get_current_user
from app.services.calculations import apply_date_range, build_sales_response
from app.services.forecast import invalidate_forecast_cache

router = APIRouter(prefix="/sales", tags=["Sales"])


def _get_sales_or_404(db: Session, sales_id: int, user_id: int) -> models.SalesEntry:
    entry = (
        db.query(models.SalesEntry)
        .options(joinedload(models.SalesEntry.items))
        .filter(models.SalesEntry.id == sales_id, models.SalesEntry.user_id == user_id)
        .first()
    )
    if not entry:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Sales entry {sales_id} not found.",
        )
    return entry


@router.get("", response_model=list[schemas.SalesEntryResponse])
def list_sales(
    from_date: Optional[date] = Query(default=None, alias="from"),
    to_date: Optional[date] = Query(default=None, alias="to"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    query = (
        db.query(models.SalesEntry)
        .options(joinedload(models.SalesEntry.items))
        .filter(models.SalesEntry.user_id == current_user.id)
    )
    query = apply_date_range(query, models.SalesEntry.entry_date, from_date, to_date)
    entries = query.order_by(models.SalesEntry.entry_date.desc(), models.SalesEntry.id.desc()).all()
    return [build_sales_response(e) for e in entries]


@router.post("", response_model=schemas.SalesEntryResponse, status_code=status.HTTP_201_CREATED)
def create_sales(
    payload: schemas.SalesEntryCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    data = payload.model_dump(exclude={"items"})
    entry = models.SalesEntry(
        user_id=current_user.id,
        **data,
        items=[models.SalesItem(**item.model_dump()) for item in payload.items],
    )
    db.add(entry)
    db.commit()
    invalidate_forecast_cache(current_user.id)
    return build_sales_response(_get_sales_or_404(db, entry.id, current_user.id))


@router.get("/{sales_id}", response_model=schemas.SalesEntryResponse)
def get_sales(
    sales_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    return build_sales_response(_get_sales_or_404(db, sales_id, current_user.id))


@router.put("/{sales_id}", response_model=schemas.SalesEntryResponse)
def update_sales(
    sales_id: int,
    payload: schemas.SalesEntryUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    entry = _get_sales_or_404(db, sales_id, current_user.id)
    updates = payload.model_dump(exclude_unset=True)
    updates.pop("items", None)

    for field, value in updates.items():
        setattr(entry, field, value)

    if payload.items is not None:
        entry.items = [models.SalesItem(**item.model_dump()) for item in payload.items]

    db.commit()
    invalidate_forecast_cache(current_user.id)
    return build_sales_response(_get_sales_or_404(db, entry.id, current_user.id))


@router.delete("/{sales_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_sales(
    sales_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    entry = _get_sales_or_404(db, sales_id, current_user.id)
    db.delete(entry)
    db.commit()
    invalidate_forecast_cache(current_user.id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
