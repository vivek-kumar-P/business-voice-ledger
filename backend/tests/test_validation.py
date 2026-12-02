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


def test_list_purchases_filter_by_supplier_and_limit(client):
    _, headers = register_user(client)
    sup_a = _create_supplier(client, headers, name="Supplier A")
    sup_b = _create_supplier(client, headers, name="Supplier B")
    today = date.today().isoformat()

    for idx in range(3):
        res = client.post(
            "/purchases",
            json={
                "supplier_id": sup_a,
                "purchase_date": today,
                "payment_status": "paid",
                "items": [{"item_name": f"Item A{idx}", "quantity": 1, "unit": "pieces", "price_per_unit": 100}],
            },
            headers=headers,
        )
        assert res.status_code == 201

    res_b = client.post(
        "/purchases",
        json={
            "supplier_id": sup_b,
            "purchase_date": today,
            "payment_status": "paid",
            "items": [{"item_name": "Item B1", "quantity": 1, "unit": "pieces", "price_per_unit": 200}],
        },
        headers=headers,
    )
    assert res_b.status_code == 201

    filtered = client.get(f"/purchases?supplier_id={sup_a}", headers=headers)
    assert filtered.status_code == 200
    data = filtered.json()
    assert len(data) == 3
    assert all(p["supplier_id"] == sup_a for p in data)

    limited = client.get(f"/purchases?supplier_id={sup_a}&limit=2", headers=headers)
    assert limited.status_code == 200
    assert len(limited.json()) == 2
