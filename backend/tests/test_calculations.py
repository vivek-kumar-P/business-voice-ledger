"""Tests for purchase/sales calculation helpers and payment rules."""

from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app.services.calculations import (
    compute_bill_total,
    compute_line_total,
    compute_sales_warning,
    validate_and_resolve_payment,
)


def test_compute_line_total_basic_discount_and_gst():
    assert compute_line_total(10, 200) == 2000.0
    # (10 * 200 - 100) * 1.05 = 1900 * 1.05 = 1995.0
    assert compute_line_total(10, 200, discount=100, gst_percent=5) == 1995.0


def test_compute_bill_total_with_transport():
    items = [
        SimpleNamespace(quantity=10, price_per_unit=100, discount=0, gst_percent=5),   # 1050
        SimpleNamespace(quantity=5, price_per_unit=200, discount=50, gst_percent=0),   # 950
    ]
    assert compute_bill_total(items, transport_charge=120) == 2120.0


def test_payment_rules_paid_credit_partial():
    assert validate_and_resolve_payment("paid", None, 1500.0) == 1500.0
    assert validate_and_resolve_payment("credit", None, 1500.0) == 0.0
    assert validate_and_resolve_payment("partial", 600.0, 1500.0) == 600.0


def test_payment_rules_partial_without_amount_raises():
    with pytest.raises(HTTPException) as exc:
        validate_and_resolve_payment("partial", None, 1500.0)
    assert exc.value.status_code == 400


def test_payment_rules_overpayment_raises():
    with pytest.raises(HTTPException) as exc:
        validate_and_resolve_payment("paid", 1600.0, 1500.0)
    assert exc.value.status_code == 400


def test_sales_mismatch_warning():
    # Exact match (within ₹1 tolerance) -> None
    assert compute_sales_warning(10000, 6000, 4000, 0, 0) is None
    assert compute_sales_warning(10000, 5000, 3000, 0, 2000) is None

    # Mismatch > ₹1 -> warning string
    warn = compute_sales_warning(10000, 5000, 3000, 0, 0)
    assert warn is not None
    assert "Payment mismatch" in warn
