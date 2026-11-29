"""Tests for multilingual date resolution and voice parsing (with mocked DeepSeek)."""

from datetime import date
from unittest.mock import patch

from app.services.voice import resolve_date_phrase
from tests.conftest import register_user


def test_resolve_date_phrase_multilingual():
    ref = date(2026, 11, 29)

    assert resolve_date_phrase("today", today=ref)[0] == date(2026, 11, 29)
    assert resolve_date_phrase("kal", today=ref)[0] == date(2026, 11, 28)
    assert resolve_date_phrase("parso", today=ref)[0] == date(2026, 11, 27)
    assert resolve_date_phrase("25th", today=ref)[0] == date(2026, 11, 25)
    assert resolve_date_phrase("3 din pehle", today=ref)[0] == date(2026, 11, 26)
    assert resolve_date_phrase("आज", today=ref)[0] == date(2026, 11, 29)
    assert resolve_date_phrase("कल", today=ref)[0] == date(2026, 11, 28)
    assert resolve_date_phrase("ನಿನ್ನೆ", today=ref)[0] == date(2026, 11, 28)


def test_voice_parse_mocked_llm_romanization_missing_fields_and_new_supplier(client):
    _, headers = register_user(client)

    mocked_llm_json = {
        "type": "purchase",
        "supplier_name": "Ravi Bhai",  # Romanized from Devanagari/Kannada by LLM
        "date_phrase": "kal",
        "bill_no": None,
        "payment_status": None,  # Missing required field -> should appear in missing_fields
        "amount_paid": None,
        "payment_fraction": None,
        "payment_mode": None,
        "transport_charge": 0,
        "notes": None,
        "items": [
            {
                "item_name": "Cotton Kurti",
                "category": "kurti",
                "quantity": 20,
                "unit": "pieces",
                "price_per_unit": 250,
                "discount": 0,
                "gst_percent": 0,
            }
        ],
        "missing_fields": ["payment_status"],
        "confidence_notes": [],
    }

    with patch("app.services.voice._call_deepseek", return_value=mocked_llm_json):
        res = client.post(
            "/voice/parse",
            json={"text": "कल रवि भाई से 20 कॉटन कुर्ती 250 रुपये में खरीदी"},
            headers=headers,
        )

    assert res.status_code == 200, res.text
    draft = res.json()
    assert draft["type"] == "purchase"
    assert draft["supplier_name"] == "Ravi Bhai"
    assert draft["new_supplier"] is True
    assert draft["supplier_id"] is None
    assert "payment_status" in draft["missing_fields"]
    assert draft["items"][0]["item_name"] == "Cotton Kurti"
    assert draft["items"][0]["quantity"] == 20
    assert draft["items"][0]["price_per_unit"] == 250
