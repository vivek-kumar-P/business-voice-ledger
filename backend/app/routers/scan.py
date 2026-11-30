from fastapi import APIRouter, Depends, File, UploadFile
from sqlalchemy.orm import Session

from app import models
from app.database import get_db
from app.services.auth import get_current_user
from app.services.scan import parse_bill_image

router = APIRouter(prefix="/scan", tags=["Scan"])


@router.post("/parse-image")
def parse_scan_image(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Upload a bill/receipt photo (jpg/png/webp, max 8 MB) and extract an unsaved draft."""
    return parse_bill_image(file, db, current_user.id, shop_name=current_user.shop_name)
