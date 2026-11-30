import io
import json
import logging
import os
import time
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FuturesTimeoutError
from pathlib import Path
from typing import Any, Optional

from dotenv import load_dotenv
from fastapi import HTTPException, UploadFile, status
from google import genai
from google.genai import errors as genai_errors
from google.genai import types
from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy.orm import Session

from app.services.calculations import compute_line_total
from app.services.voice import _clean_confidence_notes, build_draft_from_extracted

logger = logging.getLogger("uvicorn.error")

# Load backend/.env explicitly so it works regardless of working directory
_ENV_PATH = Path(__file__).resolve().parents[2] / ".env"
load_dotenv(dotenv_path=_ENV_PATH)
load_dotenv()

DEFAULT_GEMINI_MODEL = "gemini-3.7-flash"
DEFAULT_FALLBACK_MODEL = "gemini-3.5-flash"
GEMINI_TIMEOUT_SECONDS = 60.0
MAX_IMAGE_BYTES = 8 * 1024 * 1024  # 8 MB
MAX_IMAGE_SIDE = 1600
ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".jfif", ".png", ".webp"}
_ALLOWED_IMAGE_CONTENT_TYPES = {
    "image/jpeg",
    "image/jpg",
    "image/pjpeg",
    "image/png",
    "image/webp",
}

_DOC_TYPE_MAP: dict[str, tuple[str, str]] = {
    "purchase_bill": ("purchase_bill", "purchase"),
    "purchase": ("purchase_bill", "purchase"),
    "sales_slip": ("sales_slip", "sales"),
    "sales": ("sales_slip", "sales"),
    "expense_receipt": ("expense_receipt", "expense"),
    "expense": ("expense_receipt", "expense"),
    "unclear": ("unclear", "unclear"),
}

_SCAN_SYSTEM_PROMPT = """You are a structured bookkeeping OCR extractor for an Indian garment/cloth shop.
Analyze the uploaded photo (which may contain printed and/or handwritten text in English, Hindi/Devanagari, or Kannada) and extract bookkeeping data into a single JSON object.

First detect "doc_type" using the user's own shop name (provided in the prompt) as context:
- "purchase_bill": bill/invoice issued BY another shop or supplier (set supplier_name to that issuing shop).
- "sales_slip": bill/slip issued BY the user's own shop (same shop name on the header), or a daily/weekly sales summary / cash register page.
- "expense_receipt": shop operating expense receipt (rent, salary, electricity/BESCOM, transport/auto/courier, packing, tea/snacks, repairs, other).
- "unclear": blurry, dark, unreadable, blank, or not a bill/receipt/ledger image.
Always include one short confidence note explaining why you chose the doc_type (e.g. "Bill from Ravi Textiles -> classified as purchase" or "Issued by your shop -> classified as sales").

Rules:
1. ALWAYS output Roman/English script for ALL text fields (raw_text, supplier_name, item_name, category, paid_to, notes, date_phrase). Transliterate any Devanagari or Kannada script (e.g. "रवि टेक्सटाइल्स" -> "Ravi Textiles", "कुर्ती" -> "kurti", "ಸೀರೆ" -> "saree").
2. Convert non-Latin digits and Indian number words to plain Western numbers.
3. Normalize units for purchase items to one of: "pieces", "meters", "dozen", "bundle" (e.g. "pcs"/"nag"/"nos" -> "pieces", "mtr"/"m" -> "meters", "dz" -> "dozen"). Ensure price_per_unit matches the unit.
4. Set item "category" when obvious from item_name (e.g. kurti, saree, shirt, jeans, t-shirt, fabric, kurta).
5. Put the date exactly as written (transliterated to Roman script, e.g. "28/11/2026", "28 Nov 2026", "2026-11-28", or null if not visible) in "date_phrase".
6. Do NOT invent missing fields. Set any field not visible on the image to null (or 0 for optional numeric charges like discount, gst_percent, transport_charge when absent).
7. Include "raw_text": a concise Roman-script transcription of the key text visible on the document.
8. Include "written_total": the grand total / net payable amount printed or handwritten at the bottom of the bill (number or null).
9. Include "confidence_notes": list of at most 3 short English strings ONLY when text is faded, handwritten/ambiguous, or needs user verification. If doc_type is "unclear", include a helpful note like "Photo is blurry, please retake in good light". Empty list [] if clear.

Return ONLY valid JSON:

If doc_type is "unclear":
{
  "doc_type": "unclear",
  "raw_text": string,
  "confidence_notes": [string]
}

If doc_type is "purchase_bill":
{
  "doc_type": "purchase_bill",
  "type": "purchase",
  "raw_text": string,
  "written_total": number or null,
  "supplier_name": string or null,
  "date_phrase": string or null,
  "bill_no": string or null,
  "payment_status": "paid" | "partial" | "credit" | null,
  "amount_paid": number or null,
  "payment_mode": "cash" | "upi" | "bank" | "cheque" | null,
  "transport_charge": number (default 0),
  "notes": string or null,
  "items": [
    {
      "item_name": string,
      "category": string or null,
      "quantity": number or null,
      "unit": "pieces" | "meters" | "dozen" | "bundle" | null,
      "price_per_unit": number or null,
      "size": string or null,
      "colour": string or null,
      "brand": string or null,
      "discount": number (default 0),
      "gst_percent": number (default 0)
    }
  ],
  "confidence_notes": [string]
}

If doc_type is "sales_slip":
{
  "doc_type": "sales_slip",
  "type": "sales",
  "raw_text": string,
  "written_total": number or null,
  "period_type": "daily" | "weekly" | null,
  "date_phrase": string or null,
  "total_sales": number or null,
  "cash_received": number or null,
  "online_received": number or null,
  "card_received": number (default 0),
  "credit_given": number (default 0),
  "credit_collected": number (default 0),
  "num_bills": integer or null,
  "returns_amount": number (default 0),
  "notes": string or null,
  "items": [
    {"item_name": string, "quantity": number or null, "price": number or null}
  ],
  "confidence_notes": [string]
}

If doc_type is "expense_receipt":
{
  "doc_type": "expense_receipt",
  "type": "expense",
  "raw_text": string,
  "written_total": number or null,
  "date_phrase": string or null,
  "category": "rent" | "salary" | "electricity" | "transport" | "packing" | "tea_snacks" | "repairs" | "other" | null,
  "amount": number or null,
  "payment_mode": "cash" | "upi" | "bank" | "cheque" | null,
  "paid_to": string or null,
  "is_recurring": boolean (default false),
  "notes": string or null,
  "confidence_notes": [string]
}
"""


def _get_gemini_client() -> genai.Client:
    """Create a Google GenAI client using GEMINI_API_KEY from backend/.env."""
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="GEMINI_API_KEY is not configured in backend/.env.",
        )
    return genai.Client(
        api_key=api_key,
        http_options=types.HttpOptions(timeout=int(GEMINI_TIMEOUT_SECONDS * 1000)),
    )


def _get_gemini_model() -> str:
    """Return the configured Gemini vision model name."""
    return os.getenv("GEMINI_MODEL", "").strip() or DEFAULT_GEMINI_MODEL


def _get_fallback_model() -> str:
    """Return the configured fallback Gemini vision model name."""
    return os.getenv("GEMINI_FALLBACK_MODEL", "").strip() or DEFAULT_FALLBACK_MODEL


def _prepare_image(file: UploadFile) -> tuple[bytes, str]:
    """Validate uploaded image (jpg/png/webp, <= 8 MB) and resize to max 1600px on longest side."""
    ext = Path(file.filename or "").suffix.lower()
    content_type = (file.content_type or "").split(";")[0].strip().lower()
    if ext not in ALLOWED_IMAGE_EXTENSIONS and content_type not in _ALLOWED_IMAGE_CONTENT_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported image format. Allowed formats: jpg, png, webp.",
        )

    raw_bytes = file.file.read(MAX_IMAGE_BYTES + 1)
    if len(raw_bytes) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded image file is empty.",
        )
    if len(raw_bytes) > MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail="Image file exceeds the 8 MB size limit.",
        )

    try:
        with Image.open(io.BytesIO(raw_bytes)) as opened:
            img_format = (opened.format or "").upper()
            img = ImageOps.exif_transpose(opened)
            if max(img.size) > MAX_IMAGE_SIDE:
                img.thumbnail((MAX_IMAGE_SIDE, MAX_IMAGE_SIDE), Image.Resampling.LANCZOS)

            out_buf = io.BytesIO()
            if img_format == "PNG":
                img.save(out_buf, format="PNG", optimize=True)
                mime_type = "image/png"
            elif img_format == "WEBP":
                img.save(out_buf, format="WEBP", quality=85)
                mime_type = "image/webp"
            else:
                if img.mode not in ("RGB", "L"):
                    img = img.convert("RGB")
                img.save(out_buf, format="JPEG", quality=85)
                mime_type = "image/jpeg"
            return out_buf.getvalue(), mime_type
    except (UnidentifiedImageError, OSError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or corrupted image file. Please upload a valid jpg, png, or webp photo.",
        ) from exc


def _strip_json_fences(raw_content: str) -> str:
    """Strip accidental markdown code fences around JSON."""
    text = raw_content.strip()
    if text.startswith("```"):
        lines = text.splitlines()
        if len(lines) >= 3:
            return "\n".join(lines[1:-1]).strip()
    return text


class _RetryableModelError(Exception):
    """Internal marker for 429/503 errors that should trigger the fallback model."""

    def __init__(self, status_code: int, message: str):
        super().__init__(message)
        self.status_code = status_code


def _generate_content_with_timeout(
    client: genai.Client,
    model_name: str,
    image_bytes: bytes,
    mime_type: str,
    shop_name: str,
    allow_retryable: bool = False,
) -> str:
    """Call Gemini generate_content in a worker thread with a hard 60s timeout."""
    user_prompt = (
        f"The user's own shop name is '{shop_name}'. "
        "Extract all bookkeeping data from this bill or receipt photo."
        if shop_name
        else "Extract all bookkeeping data from this bill or receipt photo."
    )

    def _call():
        return client.models.generate_content(
            model=model_name,
            contents=[
                types.Part.from_bytes(data=image_bytes, mime_type=mime_type),
                user_prompt,
            ],
            config=types.GenerateContentConfig(
                system_instruction=_SCAN_SYSTEM_PROMPT,
                response_mime_type="application/json",
                temperature=0.1,
                thinking_config=types.ThinkingConfig(
                    thinking_level=types.ThinkingLevel.MINIMAL
                ),
            ),
        )

    started = time.monotonic()
    logger.info(
        "Gemini scan started (model=%s, bytes=%d, mime=%s)",
        model_name,
        len(image_bytes),
        mime_type,
    )
    executor = ThreadPoolExecutor(max_workers=1)
    future = executor.submit(_call)
    try:
        response = future.result(timeout=GEMINI_TIMEOUT_SECONDS)
    except FuturesTimeoutError as exc:
        elapsed = time.monotonic() - started
        executor.shutdown(wait=False, cancel_futures=True)
        logger.warning("Gemini scan timed out after %.2fs (model=%s)", elapsed, model_name)
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail="Scanning took too long, please try again",
        ) from exc
    except genai_errors.ClientError as exc:
        elapsed = time.monotonic() - started
        executor.shutdown(wait=False)
        logger.warning("Gemini scan client error after %.2fs: %s", elapsed, exc)
        code = getattr(exc, "status_code", None) or getattr(exc, "code", None)
        if code == 429 and allow_retryable:
            raise _RetryableModelError(429, str(exc)) from exc
        if code in (401, 403):
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Gemini authentication failed: {exc}",
            ) from exc
        if code == 429:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Gemini rate limit exceeded: {exc}",
            ) from exc
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Gemini API request failed: {exc}",
        ) from exc
    except (genai_errors.ServerError, genai_errors.APIError) as exc:
        elapsed = time.monotonic() - started
        executor.shutdown(wait=False)
        logger.warning("Gemini scan API error after %.2fs: %s", elapsed, exc)
        code = getattr(exc, "status_code", None) or getattr(exc, "code", None)
        if code == 503 and allow_retryable:
            raise _RetryableModelError(503, str(exc)) from exc
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Gemini API request failed: {exc}",
        ) from exc
    except Exception as exc:
        elapsed = time.monotonic() - started
        executor.shutdown(wait=False)
        logger.warning("Gemini scan unexpected error after %.2fs: %s", elapsed, exc)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Unexpected error calling Gemini API: {exc}",
        ) from exc
    else:
        elapsed = time.monotonic() - started
        executor.shutdown(wait=False)
        logger.info("Gemini scan finished in %.2fs (model=%s)", elapsed, model_name)

    raw_content = (getattr(response, "text", None) or "").strip()
    if not raw_content:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Gemini returned an empty response.",
        )
    return raw_content


def _call_gemini_vision(
    image_bytes: bytes,
    mime_type: str,
    shop_name: str = "",
) -> dict[str, Any]:
    """Send resized bill image to Gemini Vision (with fallback model on 429/503 and 1 JSON retry)."""
    client = _get_gemini_client()
    primary_model = _get_gemini_model()
    fallback_model = _get_fallback_model()
    active_model = primary_model

    last_exc: Optional[json.JSONDecodeError] = None
    for attempt in range(2):
        try:
            raw_content = _generate_content_with_timeout(
                client,
                active_model,
                image_bytes,
                mime_type,
                shop_name,
                allow_retryable=(active_model != fallback_model),
            )
        except _RetryableModelError as retry_err:
            logger.warning(
                "Primary model %s returned %s; retrying with fallback %s",
                active_model,
                retry_err.status_code,
                fallback_model,
            )
            active_model = fallback_model
            raw_content = _generate_content_with_timeout(
                client,
                active_model,
                image_bytes,
                mime_type,
                shop_name,
                allow_retryable=False,
            )

        cleaned = _strip_json_fences(raw_content)
        try:
            parsed = json.loads(cleaned)
            break
        except json.JSONDecodeError as exc:
            last_exc = exc
            if attempt == 0:
                logger.warning("Gemini returned invalid JSON on attempt 1, retrying once: %s", exc)
                continue
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Gemini returned invalid JSON: {last_exc}",
            ) from last_exc

    if not isinstance(parsed, dict):
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Gemini returned JSON that is not an object.",
        )

    return parsed


def _cross_check_totals(
    draft: dict[str, Any],
    written_total: Optional[float],
) -> Optional[str]:
    """Compare sum of extracted line items against written total on the bill."""
    entry_type = draft.get("type")
    items = draft.get("items") or []

    if entry_type == "purchase" and items and isinstance(written_total, (int, float)) and float(written_total) > 0:
        if all(
            isinstance(it.get("quantity"), (int, float))
            and isinstance(it.get("price_per_unit"), (int, float))
            for it in items
        ):
            items_sum = sum(
                compute_line_total(
                    it["quantity"],
                    it["price_per_unit"],
                    it.get("discount") or 0,
                    it.get("gst_percent") or 0,
                )
                for it in items
            )
            calculated = round(items_sum + float(draft.get("transport_charge") or 0), 2)
            written = round(float(written_total), 2)
            if abs(calculated - written) > 1.0:
                return f"Line items total ({calculated:.2f}) does not match bill total ({written:.2f}); please verify."

    elif entry_type == "sales" and items and isinstance(draft.get("total_sales"), (int, float)):
        if all(
            isinstance(it.get("quantity"), (int, float))
            and isinstance(it.get("price"), (int, float))
            for it in items
        ):
            items_sum = round(sum(float(it["quantity"]) * float(it["price"]) for it in items), 2)
            written = round(float(draft["total_sales"]), 2)
            if abs(items_sum - written) > 1.0:
                return f"Line items total ({items_sum:.2f}) does not match total sales ({written:.2f}); please verify."

    return None


def _normalize_title_case(raw: dict[str, Any]) -> None:
    """Normalize supplier_name and item_name fields to Title Case in-place."""
    if isinstance(raw.get("supplier_name"), str) and raw["supplier_name"].strip():
        raw["supplier_name"] = raw["supplier_name"].strip().title()
    items = raw.get("items")
    if isinstance(items, list):
        for item in items:
            if isinstance(item, dict) and isinstance(item.get("item_name"), str) and item["item_name"].strip():
                item["item_name"] = item["item_name"].strip().title()


def parse_bill_image(
    file: UploadFile,
    db: Session,
    user_id: int,
    shop_name: str = "",
) -> dict[str, Any]:
    """Validate/resize an uploaded bill photo, extract fields via Gemini, and build a draft."""
    image_bytes, mime_type = _prepare_image(file)
    raw = _call_gemini_vision(image_bytes, mime_type, shop_name=shop_name)

    raw_text = (raw.get("raw_text") or "").strip()
    raw_doc_type = str(raw.get("doc_type") or raw.get("type") or "unclear").strip().lower()
    doc_type, entry_type = _DOC_TYPE_MAP.get(raw_doc_type, ("unclear", "unclear"))

    if doc_type == "unclear" or entry_type == "unclear":
        raw_notes = raw.get("confidence_notes")
        notes = (
            [str(n) for n in raw_notes if isinstance(n, str) and n.strip()]
            if isinstance(raw_notes, list)
            else []
        )
        cleaned_notes = _clean_confidence_notes(notes) or [
            "Photo is blurry, please retake in good light"
        ]
        return {
            "draft": {
                "type": "unclear",
                "missing_fields": [],
                "confidence_notes": cleaned_notes,
            },
            "doc_type": "unclear",
            "raw_text": raw_text,
        }

    raw["type"] = entry_type
    if entry_type == "sales" and not raw.get("period_type"):
        raw["period_type"] = "daily"
    _normalize_title_case(raw)

    draft = build_draft_from_extracted(raw, db, user_id, source="scan")

    mismatch_note = _cross_check_totals(draft, raw.get("written_total"))
    if mismatch_note:
        draft["confidence_notes"] = _clean_confidence_notes(
            [mismatch_note, *draft.get("confidence_notes", [])]
        )

    return {
        "draft": draft,
        "doc_type": doc_type,
        "raw_text": raw_text,
    }
