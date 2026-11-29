"""Tests for auth endpoints and strict per-user data isolation."""

from datetime import date

from tests.conftest import register_user


def test_auth_register_login_me_and_errors(client):
    # Register
    reg_data, headers = register_user(client, email="alice@shop.com", password="secret123")
    assert reg_data["access_token"]
    assert reg_data["user"]["email"] == "alice@shop.com"

    # Duplicate email -> 400
    dup = client.post(
        "/auth/register",
        json={
            "name": "Alice 2",
            "shop_name": "Shop 2",
            "email": "alice@shop.com",
            "password": "secret123",
        },
    )
    assert dup.status_code == 400

    # Login (JSON)
    login_ok = client.post("/auth/login", json={"email": "alice@shop.com", "password": "secret123"})
    assert login_ok.status_code == 200
    assert login_ok.json()["access_token"]

    # Wrong password -> 401
    login_bad = client.post("/auth/login", json={"email": "alice@shop.com", "password": "wrongpass"})
    assert login_bad.status_code == 401

    # /auth/me with valid token -> 200
    me_ok = client.get("/auth/me", headers=headers)
    assert me_ok.status_code == 200
    assert me_ok.json()["email"] == "alice@shop.com"


def test_unauthenticated_requests_return_401(client):
    for path in ["/auth/me", "/suppliers", "/purchases", "/sales", "/expenses", "/dashboard/summary", "/forecast/next-month"]:
        res = client.get(path)
        assert res.status_code == 401, f"{path} returned {res.status_code}"


def test_user_b_cannot_read_edit_or_delete_user_a_data(client):
    _, headers_a = register_user(client, email="alice@test.com", name="Alice", shop_name="Alice Shop")
    _, headers_b = register_user(client, email="bob@test.com", name="Bob", shop_name="Bob Shop")
    today = date.today().isoformat()

    # User A creates supplier, purchase, sale, expense
    sup = client.post("/suppliers", json={"name": "Ravi Traders", "opening_balance": 0}, headers=headers_a).json()
    pur = client.post(
        "/purchases",
        json={
            "supplier_id": sup["id"],
            "purchase_date": today,
            "payment_status": "paid",
            "items": [{"item_name": "Kurti", "quantity": 10, "unit": "pieces", "price_per_unit": 200}],
        },
        headers=headers_a,
    ).json()
    sale = client.post(
        "/sales",
        json={
            "period_type": "daily",
            "entry_date": today,
            "total_sales": 5000,
            "cash_received": 3000,
            "online_received": 2000,
        },
        headers=headers_a,
    ).json()
    exp = client.post(
        "/expenses",
        json={"expense_date": today, "category": "rent", "amount": 1000},
        headers=headers_a,
    ).json()

    # User B lists -> all empty
    assert client.get("/suppliers", headers=headers_b).json() == []
    assert client.get("/purchases", headers=headers_b).json() == []
    assert client.get("/sales", headers=headers_b).json() == []
    assert client.get("/expenses", headers=headers_b).json() == []

    # User B cannot read, edit, or delete any of User A's records -> 404
    assert client.get(f"/suppliers/{sup['id']}", headers=headers_b).status_code == 404
    assert client.put(f"/suppliers/{sup['id']}", json={"name": "Hacked"}, headers=headers_b).status_code == 404
    assert client.delete(f"/suppliers/{sup['id']}", headers=headers_b).status_code == 404

    assert client.get(f"/purchases/{pur['id']}", headers=headers_b).status_code == 404
    assert client.put(
        f"/purchases/{pur['id']}",
        json={
            "supplier_id": sup["id"],
            "purchase_date": today,
            "payment_status": "paid",
            "items": [{"item_name": "Kurti", "quantity": 1, "unit": "pieces", "price_per_unit": 100}],
        },
        headers=headers_b,
    ).status_code == 404
    assert client.delete(f"/purchases/{pur['id']}", headers=headers_b).status_code == 404

    assert client.get(f"/sales/{sale['id']}", headers=headers_b).status_code == 404
    assert client.put(
        f"/sales/{sale['id']}",
        json={"period_type": "daily", "entry_date": today, "total_sales": 100, "cash_received": 100, "online_received": 0},
        headers=headers_b,
    ).status_code == 404
    assert client.delete(f"/sales/{sale['id']}", headers=headers_b).status_code == 404

    assert client.get(f"/expenses/{exp['id']}", headers=headers_b).status_code == 404
    assert client.put(
        f"/expenses/{exp['id']}",
        json={"expense_date": today, "category": "rent", "amount": 500},
        headers=headers_b,
    ).status_code == 404
    assert client.delete(f"/expenses/{exp['id']}", headers=headers_b).status_code == 404
