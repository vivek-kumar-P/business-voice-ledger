from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app import schemas
from app.database import get_db
from app.services.voice import parse_voice_text

router = APIRouter(prefix="/voice", tags=["Voice"])


@router.post("/parse")
def parse_voice_entry(
    payload: schemas.VoiceParseRequest,
    db: Session = Depends(get_db),
):
    """Parse spoken/typed text into an unsaved purchase, sales, or expense draft."""
    return parse_voice_text(payload.text, db)
