from fastapi import APIRouter, Depends, File, UploadFile
from sqlalchemy.orm import Session

from app import schemas
from app.database import get_db
from app.services.voice import parse_voice_text, transcribe_audio

router = APIRouter(prefix="/voice", tags=["Voice"])


@router.post("/parse")
def parse_voice_entry(
    payload: schemas.VoiceParseRequest,
    db: Session = Depends(get_db),
):
    """Parse spoken/typed text into an unsaved purchase, sales, or expense draft."""
    return parse_voice_text(payload.text, db)


@router.post("/transcribe")
def transcribe_voice_audio(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    """Transcribe an uploaded audio file (webm/wav/mp3/m4a/ogg, max 10 MB) via Groq Whisper."""
    return transcribe_audio(file, db)


@router.post("/parse-audio")
def parse_voice_audio(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    """Transcribe audio and parse the transcript into an unsaved draft."""
    transcribed = transcribe_audio(file, db)
    draft = parse_voice_text(transcribed["text"], db)
    return {
        "transcript": transcribed["text"],
        "draft": draft,
    }
