"""Tests for bill image scanning (with Gemini Vision mocked)."""

import io
from unittest.mock import patch

from PIL import Image

from app.services.scan import MAX_IMAGE_BYTES
from tests.conftest import register_user


def _make_image_bytes(width: int = 800, height: int = 600, fmt: str = "JPEG") -> bytes:
    """Generate an in-memory test image."""
    buf = io.BytesIO()
    img = Image.new("RGB", (width, height), color=(240, 240, 240))
    img.save(buf, format=fmt)
    return buf.getvalue()


def test_scan_requires_auth(client):
    img_bytes = _make_image_bytes()
    res = client.post(
        "/scan/parse-image",
        files={"file": ("bill.jpg", img_bytes, "image/jpeg")},
    )
    assert res.status_code == 401


def test_scan_rejects_wrong_file_type_and_oversized(client):
    _, headers = register_user(client)

    res_bad_type = client.post(
        "/scan/parse-image",
        files={"file": ("notes.txt", b"hello", "text/plain")},
        headers=headers,
    )
    assert res_bad_type.status_code == 400
    assert "Unsupported image format" in res_bad_type.json()["detail"]

    oversized = b"x" * (MAX_IMAGE_BYTES + 1)
    res_big = client.post(
        "/scan/parse-image",
        files={"file": ("huge.jpg", oversized, "image/jpeg")},
        headers=headers,
    )
    assert res_big.status_code == 413
    assert "8 MB" in res_big.json()["detail"]


def test_scan_missing_api_key_returns_500(client, monkeypatch):
    _, headers = register_user(client)
    monkeypatch.setenv("GEMINI_API_KEY", "")

    img_bytes = _make_image_bytes()
    res = client.post(
        "/scan/parse-image",
        files={"file": ("bill.jpg", img_bytes, "image/jpeg")},
        headers=headers,
    )
    assert res.status_code == 500
    assert "GEMINI_API_KEY" in res.json()["detail"]


def test_scan_purchase_bill_resizes_reuses_voice_and_crosschecks_total(client):
    _, headers = register_user(client)
    # Create an existing supplier so fuzzy match resolves it
    sup_res = client.post(
        "/suppliers/",
        json={"name": "Ravi Textiles"},
        headers=headers,
    )
    assert sup_res.status_code == 201
    sup_id = sup_res.json()["id"]

    # Oversized dimensions (2400x1800) to verify Pillow resizes to <= 1600px
    large_img = _make_image_bytes(width=2400, height=1800, fmt="PNG")

    mocked_gemini = {
        "doc_type": "purchase_bill",
        "type": "purchase",
        "raw_text": "Ravi Textiles Bill #104 Cotton Kurti 10 pcs x 250 = 2500 Total 3000",
        "written_total": 3000,  # Intentionally mismatches 2500 to test cross-check
        "supplier_name": "Ravi Textiles",
        "date_phrase": "28/11/2026",
        "bill_no": "104",
        "payment_status": "credit",
        "amount_paid": None,
        "payment_mode": None,
        "transport_charge": 0,
        "notes": None,
        "items": [
            {
                "item_name": "Cotton Kurti",
                "category": None,  # Should be inferred as "kurti" by voice service
                "quantity": 10,
                "unit": "pieces",
                "price_per_unit": 250,
                "discount": 0,
                "gst_percent": 0,
            }
        ],
        "confidence_notes": [],
    }

    captured_dims: list[tuple[int, int]] = []

    def _fake_gemini(image_bytes: bytes, mime_type: str, shop_name: str = ""):
        with Image.open(io.BytesIO(image_bytes)) as sent:
            captured_dims.append(sent.size)
        return mocked_gemini

    with patch("app.services.scan._call_gemini_vision", side_effect=_fake_gemini):
        res = client.post(
            "/scan/parse-image",
            files={"file": ("bill.png", large_img, "image/png")},
            headers=headers,
        )

    assert res.status_code == 200, res.text
    body = res.json()
    assert body["doc_type"] == "purchase_bill"
    assert "Ravi Textiles" in body["raw_text"]

    # Resized to max 1200px on longest side
    assert captured_dims == [(1200, 900)]

    draft = body["draft"]
    assert draft["type"] == "purchase"
    assert draft["source"] == "scan"
    assert draft["supplier_id"] == sup_id
    assert draft["new_supplier"] is False
    assert draft["purchase_date"] == "2026-11-28"
    assert draft["items"][0]["category"] == "kurti"
    assert any("2500.00" in n and "3000.00" in n for n in draft["confidence_notes"])


def test_scan_unclear_image_returns_200_with_helpful_note(client):
    _, headers = register_user(client)
    img_bytes = _make_image_bytes()

    mocked_gemini = {
        "doc_type": "unclear",
        "raw_text": "",
        "confidence_notes": [],
    }

    with patch("app.services.scan._call_gemini_vision", return_value=mocked_gemini):
        res = client.post(
            "/scan/parse-image",
            files={"file": ("blurry.webp", img_bytes, "image/webp")},
            headers=headers,
        )

    assert res.status_code == 200, res.text
    body = res.json()
    assert body["doc_type"] == "unclear"
    assert body["draft"]["type"] == "unclear"
    assert "Photo is blurry" in body["draft"]["confidence_notes"][0]


def test_scan_accepts_jfif_and_handles_timeout_504(client, monkeypatch):
    from concurrent.futures import TimeoutError as FuturesTimeoutError

    _, headers = register_user(client)
    img_bytes = _make_image_bytes(fmt="JPEG")

    with patch("app.services.scan._call_gemini_vision", return_value={"doc_type": "unclear", "raw_text": "", "confidence_notes": []}):
        res_jfif = client.post(
            "/scan/parse-image",
            files={"file": ("photo.jfif", img_bytes, "image/jpeg")},
            headers=headers,
        )
    assert res_jfif.status_code == 200

    monkeypatch.setenv("GEMINI_API_KEY", "fake-key")
    monkeypatch.setenv("GEMINI_MODELS", "model-a,model-b")
    with patch("app.services.scan.time.sleep"), patch("app.services.scan.ThreadPoolExecutor") as mock_pool:
        mock_future = mock_pool.return_value.submit.return_value
        mock_future.result.side_effect = FuturesTimeoutError()
        res_timeout = client.post(
            "/scan/parse-image",
            files={"file": ("bill.jpeg", img_bytes, "image/jpeg")},
            headers=headers,
        )
    assert res_timeout.status_code == 504
    assert res_timeout.json()["detail"] == "The bill reader is busy right now. Please try again in a minute."


class _FakeServerError(Exception):
    def __init__(self, status_code: int, message: str = "overloaded"):
        super().__init__(message)
        self.status_code = status_code


def test_scan_retries_on_503_and_succeeds_on_second_attempt(client, monkeypatch):
    _, headers = register_user(client)
    img_bytes = _make_image_bytes(fmt="JPEG")
    monkeypatch.setenv("GEMINI_API_KEY", "fake-key")
    monkeypatch.setenv("GEMINI_MODELS", "gemini-3.6-flash,gemini-3.5-flash")

    calls: list[str] = []

    class _FakeResp:
        text = '{"doc_type": "unclear", "raw_text": "", "confidence_notes": []}'

    class _FakeModels:
        def generate_content(self, model, contents, config):
            calls.append(model)
            if len(calls) == 1:
                raise _FakeServerError(503, "503 UNAVAILABLE")
            return _FakeResp()

    class _FakeClient:
        models = _FakeModels()

    with patch("app.services.scan._get_gemini_client", return_value=_FakeClient()), patch(
        "app.services.scan.time.sleep"
    ) as mock_sleep:
        res = client.post(
            "/scan/parse-image",
            files={"file": ("bill.jpg", img_bytes, "image/jpeg")},
            headers=headers,
        )

    assert res.status_code == 200, res.text
    assert calls == ["gemini-3.6-flash", "gemini-3.6-flash"]
    mock_sleep.assert_called_once_with(2.0)


def test_scan_switches_model_chain_after_retries_on_504(client, monkeypatch):
    _, headers = register_user(client)
    img_bytes = _make_image_bytes(fmt="JPEG")
    monkeypatch.setenv("GEMINI_API_KEY", "fake-key")
    monkeypatch.setenv("GEMINI_MODELS", "gemini-3.6-flash,gemini-3.5-flash,gemini-2.5-flash")

    calls: list[str] = []

    class _FakeResp:
        text = '{"doc_type": "unclear", "raw_text": "", "confidence_notes": []}'

    class _FakeModels:
        def generate_content(self, model, contents, config):
            calls.append(model)
            if model == "gemini-3.6-flash":
                raise _FakeServerError(504, "504 DEADLINE_EXCEEDED")
            return _FakeResp()

    class _FakeClient:
        models = _FakeModels()

    with patch("app.services.scan._get_gemini_client", return_value=_FakeClient()), patch(
        "app.services.scan.time.sleep"
    ) as mock_sleep:
        res = client.post(
            "/scan/parse-image",
            files={"file": ("bill.jpg", img_bytes, "image/jpeg")},
            headers=headers,
        )

    assert res.status_code == 200, res.text
    assert calls == [
        "gemini-3.6-flash",
        "gemini-3.6-flash",
        "gemini-3.6-flash",
        "gemini-3.5-flash",
    ]
    assert [c.args[0] for c in mock_sleep.call_args_list] == [2.0, 4.0]


def test_scan_all_models_fail_returns_friendly_message(client, monkeypatch):
    _, headers = register_user(client)
    img_bytes = _make_image_bytes(fmt="JPEG")
    monkeypatch.setenv("GEMINI_API_KEY", "fake-key")
    monkeypatch.setenv("GEMINI_MODELS", "gemini-3.6-flash,gemini-3.5-flash")

    calls: list[str] = []

    class _FakeModels:
        def generate_content(self, model, contents, config):
            calls.append(model)
            raise _FakeServerError(504, "504 DEADLINE_EXCEEDED: raw internal details")

    class _FakeClient:
        models = _FakeModels()

    with patch("app.services.scan._get_gemini_client", return_value=_FakeClient()), patch(
        "app.services.scan.time.sleep"
    ):
        res = client.post(
            "/scan/parse-image",
            files={"file": ("bill.jpg", img_bytes, "image/jpeg")},
            headers=headers,
        )

    assert res.status_code == 504
    assert res.json()["detail"] == "The bill reader is busy right now. Please try again in a minute."
    assert len(calls) == 6
