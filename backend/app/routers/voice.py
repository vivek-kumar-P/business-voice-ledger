from fastapi import APIRouter, Depends, File, UploadFile
from sqlalchemy.orm import Session

from app import models, schemas
from app.database import get_db
from app.services.auth import get_current_user
from app.services.voice import parse_voice_text, transcribe_audio

router = APIRouter(prefix="/voice", tags=["Voice"])


@router.post("/parse")
def parse_voice_entry(
    payload: schemas.VoiceParseRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Parse spoken/typed text into an unsaved purchase, sales, or expense draft."""
    return parse_voice_text(payload.text, db, current_user.id)


@router.post("/transcribe")
def transcribe_voice_audio(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Transcribe an uploaded audio file (webm/wav/mp3/m4a/ogg, max 10 MB) via Groq Whisper."""
    return transcribe_audio(file, db, current_user.id)


@router.post("/parse-audio")
def parse_voice_audio(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Transcribe audio and parse the transcript into an unsaved draft."""
    transcribed = transcribe_audio(file, db, current_user.id)
    draft = parse_voice_text(transcribed["text"], db, current_user.id)
    return {
        "transcript": transcribed["text"],
        "draft": draft,
    }
