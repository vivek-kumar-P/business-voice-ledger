"""Tests for Pydantic & API input validation (negatives, future dates, partial payment)."""

from datetime import date, timedelta

from tests.conftest import register_user


def _create_supplier(client, headers, name="Test Supplier"):
    res = client.post("/suppliers", json={"name": name, "opening_balance": 0}, headers=headers)
    assert res.status_code == 201
    return res.json()["id"]


def test_negative_values_rejected(client):
    _, headers = register_user(client)
    sup_id = _create_supplier(client, headers)
    today = date.today().isoformat()

    # Negative opening balance on supplier
    res = client.post("/suppliers", json={"name": "Neg Sup", "opening_balance": -100}, headers=headers)
    assert res.status_code == 422

    # Negative purchase quantity
    res = client.post(
        "/purchases",
        json={
            "supplier_id": sup_id,
            "purchase_date": today,
            "payment_status": "paid",
            "items": [{"item_name": "Kurti", "quantity": -5, "unit": "pieces", "price_per_unit": 200}],
        },
        headers=headers,
    )
    assert res.status_code == 422

    # Negative sales total
    res = client.post(
        "/sales",
        json={
            "period_type": "daily",
            "entry_date": today,
            "total_sales": -500,
            "cash_received": 0,
            "online_received": 0,
        },
        headers=headers,
    )
    assert res.status_code == 422

    # Zero or negative expense amount
    res = client.post(
        "/expenses",
        json={"expense_date": today, "category": "rent", "amount": -10},
        headers=headers,
    )
    assert res.status_code == 422


def test_future_dates_rejected(client):
    _, headers = register_user(client)
    sup_id = _create_supplier(client, headers)
    tomorrow = (date.today() + timedelta(days=1)).isoformat()

    res_purchase = client.post(
        "/purchases",
        json={
            "supplier_id": sup_id,
            "purchase_date": tomorrow,
            "payment_status": "paid",
            "items": [{"item_name": "Saree", "quantity": 2, "unit": "pieces", "price_per_unit": 500}],
        },
        headers=headers,
    )
    assert res_purchase.status_code == 422

    res_sales = client.post(
        "/sales",
        json={
            "period_type": "daily",
            "entry_date": tomorrow,
            "total_sales": 1000,
            "cash_received": 1000,
            "online_received": 0,
        },
        headers=headers,
    )
    assert res_sales.status_code == 422

    res_expense = client.post(
        "/expenses",
        json={"expense_date": tomorrow, "category": "rent", "amount": 5000},
        headers=headers,
    )
    assert res_expense.status_code == 422


def test_partial_purchase_without_amount_paid_rejected(client):
    _, headers = register_user(client)
    sup_id = _create_supplier(client, headers)
    today = date.today().isoformat()

    res = client.post(
        "/purchases",
        json={
            "supplier_id": sup_id,
            "purchase_date": today,
            "payment_status": "partial",
            "items": [{"item_name": "Kurti", "quantity": 10, "unit": "pieces", "price_per_unit": 200}],
        },
        headers=headers,
    )
    assert res.status_code == 400
    assert "amount_paid" in res.json()["detail"]
