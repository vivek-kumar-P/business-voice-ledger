import io
import json
import os
import re
from datetime import date, timedelta
from difflib import SequenceMatcher
from pathlib import Path
from typing import Any, Optional

from dotenv import load_dotenv
from fastapi import HTTPException, UploadFile, status
from openai import APIConnectionError, APIStatusError, AuthenticationError, OpenAI, RateLimitError
from pydantic import ValidationError
from sqlalchemy.orm import Session

from app import models, schemas
from app.services.calculations import compute_line_total, compute_sales_warning

# Load backend/.env explicitly so it works regardless of working directory
_ENV_PATH = Path(__file__).resolve().parents[2] / ".env"
load_dotenv(dotenv_path=_ENV_PATH)
load_dotenv()

DEEPSEEK_BASE_URL = "https://api.deepseek.com"
DEEPSEEK_MODEL = "deepseek-chat"

GROQ_BASE_URL = "https://api.groq.com/openai/v1"
GROQ_WHISPER_MODEL = "whisper-large-v3-turbo"
MAX_AUDIO_BYTES = 10 * 1024 * 1024  # 10 MB
ALLOWED_AUDIO_EXTENSIONS = {".webm", ".wav", ".mp3", ".m4a", ".ogg"}
_ALLOWED_AUDIO_CONTENT_TYPES = {
    "audio/webm",
    "video/webm",
    "audio/wav",
    "audio/x-wav",
    "audio/wave",
    "audio/mpeg",
    "audio/mp3",
    "audio/mp4",
    "audio/m4a",
    "audio/x-m4a",
    "audio/ogg",
    "application/ogg",
}
_WHISPER_COMMON_TERMS = [
    "kurti",
    "saree",
    "dozen",
    "pieces",
    "meters",
    "udhaar",
    "hazaar",
    "lakh",
    "UPI",
    "cash",
    "bijli",
    "kiraya",
]

_WEEKDAYS = {
    "monday": 0,
    "mon": 0,
    "somwar": 0,
    "somvar": 0,
    "tuesday": 1,
    "tue": 1,
    "tues": 1,
    "mangalwar": 1,
    "mangalvar": 1,
    "wednesday": 2,
    "wed": 2,
    "budhwar": 2,
    "budhvar": 2,
    "thursday": 3,
    "thu": 3,
    "thur": 3,
    "thurs": 3,
    "guruwar": 3,
    "guruvar": 3,
    "brihaspatiwar": 3,
    "friday": 4,
    "fri": 4,
    "shukrawar": 4,
    "shukravar": 4,
    "saturday": 5,
    "sat": 5,
    "shaniwar": 5,
    "shanivar": 5,
    "sunday": 6,
    "sun": 6,
    "raviwar": 6,
    "ravivar": 6,
    "itwar": 6,
}

_MONTHS = {
    "jan": 1,
    "january": 1,
    "feb": 2,
    "february": 2,
    "mar": 3,
    "march": 3,
    "apr": 4,
    "april": 4,
    "may": 5,
    "jun": 6,
    "june": 6,
    "jul": 7,
    "july": 7,
    "aug": 8,
    "august": 8,
    "sep": 9,
    "sept": 9,
    "september": 9,
    "oct": 10,
    "october": 10,
    "nov": 11,
    "november": 11,
    "dec": 12,
    "december": 12,
}

_SYSTEM_PROMPT = """You are a structured bookkeeping extractor for an Indian garment/cloth shop.
Convert the user's spoken/typed text (which may be English, Hindi, Kannada, Hinglish, or Kanglish) into a single JSON object.

First detect "type": one of "purchase", "sales", or "expense".
- "purchase": buying stock/goods from a supplier (items, quantities, prices, supplier name, bill/payment status).
- "sales": daily or weekly shop sales summary (total sales, cash/online/card/credit, optional items sold).
- "expense": shop operating expenses (rent, salary, electricity, transport, packing, tea_snacks, repairs, other).

Rules:
1. ALWAYS output Roman/English script for ALL text fields (supplier_name, item_name, category, paid_to, notes, date_phrase). Transliterate any Devanagari or Kannada script (e.g. "रवी भाई" -> "Ravi bhai", "कुर्ती" -> "kurti", "साड़ी" -> "saree").
2. Convert all number words (English, Hindi, Kannada) and non-Latin digits to plain Western numbers:
   - e.g. "sau"=100, "dhai sau"=250, "paanch sau"=500, "hazaar"=1000, "dedh hazaar"=1500, "dhai hazaar"=2500, "lakh"=100000, "1.5 lakh"=150000, "saadhe teen sau"=350, "nooru"=100, "saavira"=1000, "laksha"=100000.
3. Normalize units for purchase items to one of: "pieces", "meters", "dozen", "bundle" (e.g. "pcs"/"nag"/"piece" -> "pieces", "mtr"/"m" -> "meters", "darjan"/"डजन" -> "dozen"). Ensure price_per_unit matches the item's unit so quantity * price_per_unit equals the true item total (e.g. "3 dozen kurti at 180 per piece" -> quantity: 36, unit: "pieces", price_per_unit: 180).
4. Set item "category" when obvious from item_name (e.g. kurti -> "kurti", saree -> "saree", shirt -> "shirt", jeans -> "jeans", t-shirt -> "t-shirt", fabric -> "fabric", kurta -> "kurta").
5. Do NOT invent or assume missing values that weren't said.
   - If a field was not mentioned, set it to null (e.g., if payment_mode isn't mentioned, return null, NOT "cash"; same for any optional field).
   - "missing_fields" must ONLY list REQUIRED fields that are missing or null:
     * purchase: supplier_name, date_phrase, payment_status, amount_paid (ONLY when payment_status is "partial"), and per item: item_name, quantity, unit, price_per_unit. Never list optional fields like bill_no, payment_mode, category, transport_charge, notes.
     * sales: period_type, date_phrase, total_sales, cash_received, online_received. Never list optional fields like num_bills, card_received, credit_given, notes.
     * expense: date_phrase, category, amount. Never list optional fields like payment_mode, paid_to, notes.
6. Do NOT resolve relative dates yourself. Put the raw date expression transliterated to Roman script (e.g. "today", "yesterday", "aaj", "kal", "parso", "ivattu", "ninne", "monne", "25th", "25 tarik", "3 din pehle", "last Monday", "pichle hafte", "25 Nov", "2026-11-28", or null if not mentioned) in "date_phrase".
7. Include "confidence_notes" as a list of at most 3 short, simple English strings ONLY when something is genuinely ambiguous or needs user verification (e.g. "Half payment ('aadha') — verify exact amount paid"). Never include internal/meta notes like "kept as raw date phrase" or "as per instructions". Empty list [] if clear.

Return ONLY valid JSON matching the shape for the detected type:

For type = "purchase":
{
  "type": "purchase",
  "supplier_name": string or null,
  "date_phrase": string or null,
  "bill_no": string or null,
  "payment_status": "paid" | "partial" | "credit" | null,
  "amount_paid": number or null,
  "payment_fraction": number or null (e.g. 0.5 for "aadha"/"half"/"aadha paisa", 0.3333 for "1/3", 0.25 for "1/4", else null),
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
  "missing_fields": [string],
  "confidence_notes": [string]
}

For type = "sales":
{
  "type": "sales",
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
  "missing_fields": [string],
  "confidence_notes": [string]
}

For type = "expense":
{
  "type": "expense",
  "date_phrase": string or null,
  "category": "rent" | "salary" | "electricity" | "transport" | "packing" | "tea_snacks" | "repairs" | "other" | null,
  "amount": number or null,
  "payment_mode": "cash" | "upi" | "bank" | "cheque" | null,
  "paid_to": string or null,
  "is_recurring": boolean (default false),
  "notes": string or null,
  "missing_fields": [string],
  "confidence_notes": [string]
}
"""


_DIGIT_TRANSLATION = str.maketrans("०१२३४५६७८९೦೧೨೩೪೫೬೭೮೯", "01234567890123456789")


def resolve_date_phrase(
    phrase: Optional[str],
    today: Optional[date] = None,
) -> tuple[Optional[date], Optional[str]]:
    """Resolve a spoken/written date phrase into a calendar date using server today."""
    if not phrase or not phrase.strip():
        return None, None

    today = today or date.today()
    cleaned = re.sub(r"\s+", " ", phrase.strip().translate(_DIGIT_TRANSLATION).lower())

    # 1. Today
    if cleaned in {"today", "aaj", "aj", "ivattu", "indu", "आज", "आज का", "ಇವತ್ತು", "ಇಂದು"}:
        return today, None

    # 2. Yesterday (entries are always past, so "kal"/"कल" = yesterday)
    if cleaned in {"yesterday", "kal", "beeta kal", "ninne", "कल", "बीता कल", "ನಿನ್ನೆ"}:
        return today - timedelta(days=1), None

    # 3. Day before yesterday
    if cleaned in {"day before yesterday", "parso", "parson", "monne", "परसों", "परसो", "ಮೊನ್ನೆ"}:
        return today - timedelta(days=2), None

    # 4. Last week / pichle hafte -> Monday of last week
    if cleaned in {
        "last week",
        "pichle hafte",
        "pichle hafta",
        "pichhla hafta",
        "gata saptaha",
        "पिछले हफ्ते",
        "पिछला हफ्ता",
    }:
        start_of_this_week = today - timedelta(days=today.weekday())
        return start_of_this_week - timedelta(days=7), None

    # 5. N days ago / N din pehle
    ago_match = re.fullmatch(
        r"(\d+)\s+(?:days?|din|दिन)\s+(?:ago|pehle|pahle|पहले)",
        cleaned,
    )
    if ago_match:
        days = int(ago_match.group(1))
        return today - timedelta(days=days), None

    # 6. Day-only dates: "25th", "25", "25 tarik", "25 tareekh", "25 ko", "25 तारीख"
    day_only_match = re.fullmatch(
        r"(\d{1,2})(?:st|nd|rd|th)?(?:\s+(?:tarik|tareekh|tarikh|तारीख|ko|को|ne))?",
        cleaned,
    )
    if day_only_match:
        day_num = int(day_only_match.group(1))
        if 1 <= day_num <= 31:
            year, month = today.year, today.month
            if day_num > today.day:
                month -= 1
                if month == 0:
                    month = 12
                    year -= 1
            for _ in range(12):
                try:
                    return date(year, month, day_num), None
                except ValueError:
                    month -= 1
                    if month == 0:
                        month = 12
                        year -= 1
        return None, f"Invalid day '{phrase}'."

    # 7. Weekday names (with optional "last "/"this "/"pichle ")
    wd_cleaned = re.sub(r"^(?:last|this|past|pichle|pichla|gata)\s+", "", cleaned)
    if wd_cleaned in _WEEKDAYS:
        target_wd = _WEEKDAYS[wd_cleaned]
        delta = (today.weekday() - target_wd) % 7
        if delta == 0 and any(cleaned.startswith(p) for p in ("last ", "past ", "pichle ", "pichla ")):
            delta = 7
        return today - timedelta(days=delta), None

    # 6. ISO YYYY-MM-DD
    if re.fullmatch(r"\d{4}-\d{1,2}-\d{1,2}", cleaned):
        try:
            y, m, d = map(int, cleaned.split("-"))
            return date(y, m, d), None
        except ValueError:
            return None, f"Invalid date '{phrase}'."

    # 7. DD/MM/YYYY or DD-MM-YYYY (or 2-digit year)
    dmy_match = re.fullmatch(r"(\d{1,2})[/\-](\d{1,2})[/\-](\d{2,4})", cleaned)
    if dmy_match:
        d, m, y = int(dmy_match.group(1)), int(dmy_match.group(2)), int(dmy_match.group(3))
        if y < 100:
            y += 2000
        try:
            return date(y, m, d), None
        except ValueError:
            return None, f"Invalid date '{phrase}'."

    # 8. "25 Nov", "25 November 2026", "Nov 25", "Nov 25, 2026"
    no_comma = cleaned.replace(",", " ")
    tokens = no_comma.split()
    if len(tokens) in (2, 3):
        # DD Mon [YYYY]
        m_num = _MONTHS.get(tokens[1])
        if m_num and tokens[0].rstrip("stndrdth").isdigit():
            d = int(tokens[0].rstrip("stndrdth"))
            y = int(tokens[2]) if len(tokens) == 3 and tokens[2].isdigit() else today.year
            try:
                parsed = date(y, m_num, d)
                if len(tokens) == 2 and parsed > today:
                    parsed = date(y - 1, m_num, d)
                return parsed, None
            except ValueError:
                return None, f"Invalid date '{phrase}'."
        # Mon DD [YYYY]
        m_num = _MONTHS.get(tokens[0])
        if m_num and tokens[1].rstrip("stndrdth").isdigit():
            d = int(tokens[1].rstrip("stndrdth"))
            y = int(tokens[2]) if len(tokens) == 3 and tokens[2].isdigit() else today.year
            try:
                parsed = date(y, m_num, d)
                if len(tokens) == 2 and parsed > today:
                    parsed = date(y - 1, m_num, d)
                return parsed, None
            except ValueError:
                return None, f"Invalid date '{phrase}'."

    return None, f"Could not resolve date phrase '{phrase}'."


def match_supplier(
    spoken_name: Optional[str],
    db: Session,
    user_id: int,
) -> tuple[Optional[int], Optional[str], bool, list[dict[str, Any]], Optional[str]]:
    """Fuzzy-match a spoken supplier name against existing suppliers using difflib."""
    suppliers = (
        db.query(models.Supplier)
        .filter(models.Supplier.user_id == user_id)
        .order_by(models.Supplier.name)
        .all()
    )
    if not spoken_name or not spoken_name.strip():
        return None, None, False, [], None
    if not suppliers:
        return None, spoken_name.strip(), True, [], f"No suppliers in database; add '{spoken_name.strip()}' as new supplier."

    norm_spoken = spoken_name.strip().lower()
    scored: list[tuple[models.Supplier, float]] = []

    for s in suppliers:
        norm_name = s.name.strip().lower()
        if norm_spoken == norm_name:
            score = 1.0
        else:
            full_ratio = SequenceMatcher(None, norm_spoken, norm_name).ratio()
            token_ratio = max(
                (SequenceMatcher(None, norm_spoken, tok).ratio() for tok in norm_name.split()),
                default=0.0,
            )
            if norm_spoken in norm_name and len(norm_spoken) >= 4:
                score = max(full_ratio, 0.85)
            else:
                score = max(full_ratio, token_ratio * 0.9)
        scored.append((s, score))

    scored.sort(key=lambda item: item[1], reverse=True)
    top_supplier, top_score = scored[0]
    second_score = scored[1][1] if len(scored) > 1 else 0.0

    is_confident = (
        top_score >= 0.75
        and (len(scored) == 1 or (top_score - second_score) >= 0.12 or top_score == 1.0)
    )

    if is_confident:
        return top_supplier.id, top_supplier.name, False, [], None

    new_supplier = top_score < 0.6
    suggestions = [
        {"id": s.id, "name": s.name, "score": round(sc, 2)}
        for s, sc in scored[:3]
        if sc >= 0.4
    ]
    if new_supplier:
        note = f"No close match for '{spoken_name.strip()}'; can be added as a new supplier."
    else:
        note = f"Supplier '{spoken_name.strip()}' is ambiguous; please pick from suggestions."
    return None, spoken_name.strip(), new_supplier, suggestions, note


def _get_deepseek_client() -> OpenAI:
    """Create an OpenAI-compatible client configured for DeepSeek."""
    api_key = os.getenv("DEEPSEEK_API_KEY", "").strip()
    if not api_key:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="DEEPSEEK_API_KEY is not configured in backend/.env.",
        )
    return OpenAI(api_key=api_key, base_url=DEEPSEEK_BASE_URL, timeout=30.0)


def _call_deepseek(text: str) -> dict[str, Any]:
    """Send raw transcript text to DeepSeek and return parsed JSON object."""
    client = _get_deepseek_client()
    try:
        response = client.chat.completions.create(
            model=DEEPSEEK_MODEL,
            messages=[
                {"role": "system", "content": _SYSTEM_PROMPT},
                {"role": "user", "content": text},
            ],
            response_format={"type": "json_object"},
            temperature=0.1,
        )
    except AuthenticationError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"DeepSeek authentication failed: {exc}",
        ) from exc
    except RateLimitError as exc:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"DeepSeek rate limit exceeded: {exc}",
        ) from exc
    except (APIConnectionError, APIStatusError) as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"DeepSeek API request failed: {exc}",
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Unexpected error calling DeepSeek API: {exc}",
        ) from exc

    raw_content = (response.choices[0].message.content or "").strip()
    if not raw_content:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="DeepSeek returned an empty response.",
        )

    try:
        parsed = json.loads(raw_content)
    except json.JSONDecodeError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"DeepSeek returned invalid JSON: {exc}",
        ) from exc

    if not isinstance(parsed, dict):
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="DeepSeek returned JSON that is not an object.",
        )

    return parsed


def _append_unique(target: list[str], item: Optional[str]) -> None:
    """Append item to target list if non-empty and not already present."""
    if item and item not in target:
        target.append(item)


def _validate_with_schema(
    schema_cls: type,
    payload: dict[str, Any],
    missing_fields: list[str],
    confidence_notes: list[str],
) -> None:
    """Validate extracted draft payload against a Pydantic schema and record gaps."""
    try:
        schema_cls.model_validate(payload)
    except ValidationError as exc:
        for err in exc.errors():
            loc = ".".join(str(part) for part in err.get("loc", [])) or "body"
            _append_unique(missing_fields, loc)
            if err.get("type") == "value_error":
                msg = str(err.get("msg", "")).removeprefix("Value error, ").strip()
                if msg:
                    _append_unique(confidence_notes, msg)


_ITEM_CATEGORY_KEYWORDS = (
    ("t-shirt", "t-shirt"),
    ("tshirt", "t-shirt"),
    ("tee", "t-shirt"),
    ("kurti", "kurti"),
    ("kurta", "kurta"),
    ("saree", "saree"),
    ("sari", "saree"),
    ("shirt", "shirt"),
    ("jeans", "jeans"),
    ("legging", "leggings"),
    ("dupatta", "dupatta"),
    ("trouser", "trouser"),
    ("fabric", "fabric"),
    ("kapda", "fabric"),
    ("cloth", "fabric"),
)


def _infer_category(item_name: Optional[str], current_category: Optional[str]) -> Optional[str]:
    """Infer garment item category from item_name if not already provided."""
    if current_category and str(current_category).strip():
        return str(current_category).strip()
    if not item_name:
        return None
    lower = item_name.lower()
    for kw, cat in _ITEM_CATEGORY_KEYWORDS:
        if kw in lower:
            return cat
    return None


_INTERNAL_NOTE_PATTERNS = (
    "raw date phrase",
    "as per instruction",
    "per instructions",
    "system prompt",
)


def _clean_confidence_notes(notes: list[str]) -> list[str]:
    """Keep up to 3 short, unique, user-facing confidence notes."""
    cleaned: list[str] = []
    for note in notes:
        text = note.strip()
        if not text:
            continue
        lower = text.lower()
        if any(pat in lower for pat in _INTERNAL_NOTE_PATTERNS):
            continue
        if text not in cleaned:
            cleaned.append(text)
        if len(cleaned) >= 3:
            break
    return cleaned


def build_draft_from_extracted(
    raw: dict[str, Any],
    db: Session,
    user_id: int,
    extra_notes: Optional[list[str]] = None,
    source: str = "voice",
) -> dict[str, Any]:
    """Normalize, resolve dates/suppliers, and validate an extracted LLM draft (not saved to DB)."""
    entry_type = raw.get("type")
    if entry_type not in {"purchase", "sales", "expense"}:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Could not determine entry type from input (got {entry_type!r}).",
        )

    # Authoritative required-field check is done via Pydantic validation below
    missing_fields: list[str] = []
    confidence_notes: list[str] = []
    for note in extra_notes or []:
        _append_unique(confidence_notes, note)

    raw_notes = raw.get("confidence_notes")
    if isinstance(raw_notes, str):
        _append_unique(confidence_notes, raw_notes)
    elif isinstance(raw_notes, list):
        for n in raw_notes:
            if isinstance(n, str):
                _append_unique(confidence_notes, n)

    date_phrase = raw.get("date_phrase")
    if not date_phrase or not str(date_phrase).strip():
        resolved_date = date.today()
        date_note: Optional[str] = "Date not mentioned — set to today"
    else:
        resolved_date, date_note = resolve_date_phrase(str(date_phrase))
    _append_unique(confidence_notes, date_note)
    date_str = resolved_date.isoformat() if resolved_date else None

    if entry_type == "purchase":
        supplier_id, supplier_name, new_supplier, suggestions, sup_note = match_supplier(
            raw.get("supplier_name"),
            db,
            user_id,
        )
        _append_unique(confidence_notes, sup_note)

        items_in = raw.get("items") if isinstance(raw.get("items"), list) else []
        items_out = [
            {
                "item_name": item.get("item_name"),
                "category": _infer_category(item.get("item_name"), item.get("category")),
                "quantity": item.get("quantity"),
                "unit": item.get("unit"),
                "price_per_unit": item.get("price_per_unit"),
                "size": item.get("size"),
                "colour": item.get("colour"),
                "brand": item.get("brand"),
                "discount": item.get("discount") if item.get("discount") is not None else 0,
                "gst_percent": item.get("gst_percent") if item.get("gst_percent") is not None else 0,
            }
            for item in items_in
            if isinstance(item, dict)
        ]

        draft: dict[str, Any] = {
            "type": "purchase",
            "supplier_id": supplier_id,
            "supplier_name": supplier_name,
            "new_supplier": new_supplier,
            "supplier_suggestions": suggestions,
            "purchase_date": date_str,
            "bill_no": raw.get("bill_no"),
            "payment_status": raw.get("payment_status"),
            "amount_paid": raw.get("amount_paid"),
            "payment_mode": raw.get("payment_mode"),
            "transport_charge": raw.get("transport_charge") if raw.get("transport_charge") is not None else 0,
            "notes": raw.get("notes"),
            "source": source,
            "items": items_out,
        }
        payment_fraction = raw.get("payment_fraction")
        if (
            draft["payment_status"] == "partial"
            and draft["amount_paid"] is None
            and isinstance(payment_fraction, (int, float))
            and 0 < float(payment_fraction) < 1
            and items_out
            and all(
                isinstance(it.get("quantity"), (int, float))
                and isinstance(it.get("price_per_unit"), (int, float))
                for it in items_out
            )
        ):
            items_sum = sum(
                compute_line_total(
                    it["quantity"],
                    it["price_per_unit"],
                    it.get("discount") or 0,
                    it.get("gst_percent") or 0,
                )
                for it in items_out
            )
            bill_total = round(items_sum + float(draft["transport_charge"] or 0), 2)
            if bill_total > 0:
                draft["amount_paid"] = round(bill_total * float(payment_fraction), 2)
                _append_unique(
                    confidence_notes,
                    f"Calculated amount_paid ({draft['amount_paid']}) from bill total ({bill_total}); please verify.",
                )

        _validate_with_schema(schemas.PurchaseCreate, draft, missing_fields, confidence_notes)
        if draft["payment_status"] == "partial" and draft["amount_paid"] is None:
            _append_unique(missing_fields, "amount_paid")

    elif entry_type == "sales":
        items_in = raw.get("items") if isinstance(raw.get("items"), list) else []
        items_out = [
            {
                "item_name": item.get("item_name"),
                "quantity": item.get("quantity"),
                "price": item.get("price"),
            }
            for item in items_in
            if isinstance(item, dict)
        ]

        draft = {
            "type": "sales",
            "period_type": raw.get("period_type"),
            "entry_date": date_str,
            "total_sales": raw.get("total_sales"),
            "cash_received": raw.get("cash_received"),
            "online_received": raw.get("online_received"),
            "card_received": raw.get("card_received") if raw.get("card_received") is not None else 0,
            "credit_given": raw.get("credit_given") if raw.get("credit_given") is not None else 0,
            "credit_collected": raw.get("credit_collected") if raw.get("credit_collected") is not None else 0,
            "num_bills": raw.get("num_bills"),
            "returns_amount": raw.get("returns_amount") if raw.get("returns_amount") is not None else 0,
            "notes": raw.get("notes"),
            "source": source,
            "items": items_out,
        }
        _validate_with_schema(schemas.SalesEntryCreate, draft, missing_fields, confidence_notes)
        if (
            draft["total_sales"] is not None
            and draft["cash_received"] is not None
            and draft["online_received"] is not None
        ):
            warning = compute_sales_warning(
                draft["total_sales"],
                draft["cash_received"],
                draft["online_received"],
                draft["card_received"],
                draft["credit_given"],
            )
            _append_unique(confidence_notes, warning)

    else:  # expense
        draft = {
            "type": "expense",
            "expense_date": date_str,
            "category": raw.get("category"),
            "amount": raw.get("amount"),
            "payment_mode": raw.get("payment_mode"),
            "paid_to": raw.get("paid_to"),
            "is_recurring": bool(raw.get("is_recurring", False)),
            "notes": raw.get("notes"),
            "source": source,
        }
        _validate_with_schema(schemas.ExpenseCreate, draft, missing_fields, confidence_notes)

    draft["missing_fields"] = missing_fields
    draft["confidence_notes"] = _clean_confidence_notes(confidence_notes)
    return draft


def parse_voice_text(text: str, db: Session, user_id: int) -> dict[str, Any]:
    """Parse spoken/typed ledger text into a validated draft (not saved to DB)."""
    raw = _call_deepseek(text)
    return build_draft_from_extracted(raw, db, user_id)


def _get_groq_client() -> OpenAI:
    """Create an OpenAI-compatible client configured for Groq Whisper."""
    api_key = os.getenv("GROQ_API_KEY", "").strip()
    if not api_key:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="GROQ_API_KEY is not configured in backend/.env.",
        )
    return OpenAI(api_key=api_key, base_url=GROQ_BASE_URL, timeout=60.0)


def _build_whisper_prompt(db: Session, user_id: int) -> str:
    """Build a Whisper bias prompt from the user's supplier names and domain terms."""
    supplier_names = [
        name
        for (name,) in db.query(models.Supplier.name)
        .filter(models.Supplier.user_id == user_id)
        .order_by(models.Supplier.name)
        .all()
        if name
    ]
    terms = supplier_names + _WHISPER_COMMON_TERMS
    return ", ".join(terms)[:500]


def transcribe_audio(file: UploadFile, db: Session, user_id: int) -> dict[str, Any]:
    """Transcribe an uploaded audio file using Groq Whisper (whisper-large-v3-turbo)."""
    ext = Path(file.filename or "").suffix.lower()
    content_type = (file.content_type or "").split(";")[0].strip().lower()
    if ext not in ALLOWED_AUDIO_EXTENSIONS and content_type not in _ALLOWED_AUDIO_CONTENT_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported audio format. Allowed formats: webm, wav, mp3, m4a, ogg.",
        )

    audio_bytes = file.file.read(MAX_AUDIO_BYTES + 1)
    if len(audio_bytes) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded audio file is empty.",
        )
    if len(audio_bytes) > MAX_AUDIO_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail="Audio file exceeds the 10 MB size limit.",
        )

    client = _get_groq_client()
    prompt = _build_whisper_prompt(db, user_id)

    audio_buffer = io.BytesIO(audio_bytes)
    audio_buffer.name = file.filename or "audio.webm"

    try:
        result = client.audio.transcriptions.create(
            model=GROQ_WHISPER_MODEL,
            file=audio_buffer,
            prompt=prompt,
            response_format="verbose_json",
        )
    except AuthenticationError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Groq authentication failed: {exc}",
        ) from exc
    except RateLimitError as exc:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Groq rate limit exceeded: {exc}",
        ) from exc
    except (APIConnectionError, APIStatusError) as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Groq Whisper API request failed: {exc}",
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Unexpected error calling Groq Whisper API: {exc}",
        ) from exc

    text = (getattr(result, "text", None) or "").strip()
    if not text:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Audio appears to be silent or empty; no speech detected.",
        )

    language = getattr(result, "language", None)
    duration = getattr(result, "duration", None)

    return {
        "text": text,
        "language": language,
        "duration_sec": round(float(duration), 2) if duration is not None else None,
    }
