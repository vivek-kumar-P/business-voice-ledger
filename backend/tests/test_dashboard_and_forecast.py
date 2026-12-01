"""Tests for dashboard summary numbers and forecast <90-day guard."""

from datetime import date, timedelta

from tests.conftest import register_user


def test_dashboard_summary_on_known_dataset(client):
    _, headers = register_user(client)
    today = date.today().isoformat()

    # 1. Create supplier
    sup = client.post("/suppliers", json={"name": "Metro Fabrics", "opening_balance": 0}, headers=headers).json()

    # 2. Purchase: 10 * 500 = 5000, paid 3000 (partial) -> 2000 due
    res_p = client.post(
        "/purchases",
        json={
            "supplier_id": sup["id"],
            "purchase_date": today,
            "payment_status": "partial",
            "amount_paid": 3000,
            "items": [{"item_name": "Silk Saree", "quantity": 10, "unit": "pieces", "price_per_unit": 500}],
        },
        headers=headers,
    )
    assert res_p.status_code == 201

    # A second bill exercises discounts, GST, transport, and batched per-supplier totals.
    res_p2 = client.post(
        "/purchases",
        json={
            "supplier_id": sup["id"],
            "purchase_date": today,
            "payment_status": "partial",
            "amount_paid": 1000,
            "transport_charge": 25,
            "items": [{
                "item_name": "Cotton Shirt",
                "quantity": 2,
                "unit": "pieces",
                "price_per_unit": 1000,
                "discount": 100,
                "gst_percent": 5,
            }],
        },
        headers=headers,
    )
    assert res_p2.status_code == 201

    # 3. Sales: total 12000 (7000 cash + 5000 online)
    res_s = client.post(
        "/sales",
        json={
            "period_type": "daily",
            "entry_date": today,
            "total_sales": 12000,
            "cash_received": 7000,
            "online_received": 5000,
        },
        headers=headers,
    )
    assert res_s.status_code == 201

    # 4. Expense: 1500 rent
    res_e = client.post(
        "/expenses",
        json={"expense_date": today, "category": "rent", "amount": 1500},
        headers=headers,
    )
    assert res_e.status_code == 201

    # 5. Check /dashboard/summary
    summary = client.get(f"/dashboard/summary?from={today}&to={today}", headers=headers)
    assert summary.status_code == 200, summary.text
    data = summary.json()

    assert data["total_sales"] == 12000.0
    assert data["total_purchases"] == 7020.0
    assert data["total_expenses"] == 1500.0
    assert data["gross_profit"] == 4980.0  # 12000 - 7020
    assert data["net_profit"] == 3480.0    # 12000 - 7020 - 1500
    assert data["cash_total"] == 7000.0
    assert data["online_total"] == 5000.0

    # 6. Check supplier dues
    dues = client.get("/dashboard/supplier-dues", headers=headers)
    assert dues.status_code == 200
    assert dues.json()[0]["total_billed"] == 7020.0
    assert dues.json()[0]["total_paid"] == 4000.0
    assert dues.json()[0]["amount_due"] == 3020.0

    insights = client.get(f"/dashboard/insights?from={today}&to={today}", headers=headers)
    assert insights.status_code == 200
    assert insights.json()["summary_text"]


def test_forecast_returns_insufficient_data_under_90_days(client):
    _, headers = register_user(client)

    # Seed 10 days of sales (< 90 days required)
    start = date.today() - timedelta(days=10)
    for i in range(10):
        d = (start + timedelta(days=i)).isoformat()
        res = client.post(
            "/sales",
            json={
                "period_type": "daily",
                "entry_date": d,
                "total_sales": 5000,
                "cash_received": 3000,
                "online_received": 2000,
            },
            headers=headers,
        )
        assert res.status_code == 201

    res = client.get("/forecast/next-month", headers=headers)
    assert res.status_code == 200, res.text
    data = res.json()
    assert data["model_used"] == "insufficient_data"
    assert data["predicted_total"] is None
    assert "90 days" in data["notes"]
