"""
seed_data.py — Reset and seed the Business Voice Ledger database.

Usage:
    python scripts/seed_data.py --reset                     # 2-week quick seed (demo user)
    python scripts/seed_data.py --reset --months 24         # 24 months of realistic data
    python scripts/seed_data.py --reset --months 24 --user demo@ledger.app
"""

import argparse
import random
import sys
from datetime import date, timedelta
from pathlib import Path

# Allow running directly as `python scripts/seed_data.py` or `python -m scripts.seed_data`
BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app import models, schemas  # noqa: E402
from app.database import Base, SessionLocal, engine  # noqa: E402
from app.services.auth import hash_password  # noqa: E402


DEMO_EMAIL = "demo@ledger.app"
DEMO_PASSWORD = "demo1234"
DEMO_SHOP = "Sri Lakshmi Textiles"
DEMO_NAME = "Demo User"


def reset_database() -> None:
    """Drop and recreate all tables cleanly."""
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)


def _get_or_create_user(db, email: str, password: str, name: str, shop_name: str) -> models.User:
    """Return existing user by email, or create a new one."""
    user = db.query(models.User).filter(models.User.email == email).first()
    if user:
        return user
    user = models.User(
        email=email,
        password_hash=hash_password(password),
        name=name,
        shop_name=shop_name,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    print(f"  Created user: {email} / {password}  (shop: {shop_name})")
    return user


# ---------------------------------------------------------------------------
# Low-level DB helpers that bypass routers (routers now require auth tokens)
# ---------------------------------------------------------------------------

def _create_supplier(db, payload: schemas.SupplierCreate, user_id: int) -> models.Supplier:
    sup = models.Supplier(**payload.model_dump(), user_id=user_id)
    db.add(sup)
    db.commit()
    db.refresh(sup)
    return sup


def _create_purchase(db, payload: schemas.PurchaseCreate, user_id: int):
    from app.services.calculations import compute_bill_total, validate_and_resolve_payment
    bill_total = compute_bill_total(payload.items, payload.transport_charge)
    resolved_paid = validate_and_resolve_payment(payload.payment_status, payload.amount_paid, bill_total)
    purchase = models.Purchase(
        user_id=user_id,
        supplier_id=payload.supplier_id,
        purchase_date=payload.purchase_date,
        bill_no=payload.bill_no,
        payment_status=payload.payment_status,
        amount_paid=resolved_paid,
        payment_mode=payload.payment_mode,
        transport_charge=payload.transport_charge,
        notes=payload.notes,
        source=payload.source,
        items=[models.PurchaseItem(**item.model_dump()) for item in payload.items],
    )
    db.add(purchase)
    db.commit()
    return purchase


def _create_sales(db, payload: schemas.SalesEntryCreate, user_id: int):
    data = payload.model_dump(exclude={"items"})
    entry = models.SalesEntry(
        user_id=user_id,
        **data,
        items=[models.SalesItem(**item.model_dump()) for item in payload.items],
    )
    db.add(entry)
    db.commit()
    return entry


def _create_expense(db, payload: schemas.ExpenseCreate, user_id: int):
    expense = models.Expense(**payload.model_dump(), user_id=user_id)
    db.add(expense)
    db.commit()
    db.refresh(expense)
    return expense


# ---------------------------------------------------------------------------
# Supplier definitions (shared between both seed modes)
# ---------------------------------------------------------------------------
SUPPLIER_PAYLOADS = [
    schemas.SupplierCreate(
        name="Mahalaxmi Textile Hub",
        phone="9825112345",
        city="Surat",
        gstin="24AABCM1234F1Z5",
        usual_items="Banarasi sarees, georgette sarees, dress material",
        opening_balance=12500,
    ),
    schemas.SupplierCreate(
        name="Satluj Knitwear Mills",
        phone="9814223456",
        city="Ludhiana",
        gstin="03AABCS5678K1Z2",
        usual_items="Woolen sweaters, cardigans, winter shawls",
        opening_balance=8000,
    ),
    schemas.SupplierCreate(
        name="Kaveri Cotton Garments",
        phone="9842334567",
        city="Tiruppur",
        gstin="33AABCK9012M1Z8",
        usual_items="Cotton t-shirts, polo tees, innerwear, leggings",
        opening_balance=0,
    ),
    schemas.SupplierCreate(
        name="Deccan Apparel Mart",
        phone="9845445678",
        city="Bengaluru",
        gstin="29AABCD3456N1Z1",
        usual_items="Formal cotton shirts, denim jeans, chinos",
        opening_balance=15000,
    ),
    schemas.SupplierCreate(
        name="Pink City Handloom",
        phone="9829556789",
        city="Jaipur",
        gstin="08AABCP7890P1Z4",
        usual_items="Block-print kurtis, palazzo sets, cotton dupattas",
        opening_balance=4500,
    ),
]

# ---------------------------------------------------------------------------
# Item catalogue  (item_name, category, unit, base_price_range)
# ---------------------------------------------------------------------------
ITEM_CATALOGUE = [
    ("Banarasi Silk Blend Saree",        "saree",   "pieces", (1050, 1350), "Maroon & Gold", 5),
    ("Georgette Printed Saree",          "saree",   "pieces", (550,  720),  None,            5),
    ("Unstitched Cotton Dress Material", "fabric",  "pieces", (430,  530),  None,            5),
    ("Full Sleeve Cotton Shirt",         "shirt",   "pieces", (340,  420),  "M-XL",          5),
    ("Stretch Denim Jeans",              "jeans",   "pieces", (600,  720),  "30-36",         12),
    ("Combed Cotton Round-Neck T-Shirt", "other",   "dozen",  (1950, 2300), "S-XL",          5),
    ("Ankle-Length Cotton Leggings",     "other",   "dozen",  (1550, 1800), None,            5),
    ("Men's Collar Polo T-Shirt",        "shirt",   "pieces", (220,  280),  None,            5),
    ("Men's V-Neck Woolen Sweater",      "other",   "pieces", (480,  600),  "L-XXL",         5),
    ("Ladies Acrylic Cardigan",          "other",   "pieces", (440,  540),  None,            5),
    ("Kullu Border Winter Shawl",        "other",   "pieces", (280,  360),  None,            5),
    ("Sanganeri Print Cotton Kurti",     "kurta",   "pieces", (300,  380),  "M-XXL",         5),
    ("Kurti & Palazzo Set",              "kurta",   "pieces", (570,  680),  None,            5),
    ("Rayon Printed Fabric",             "fabric",  "meters", (85,   110),  None,            5),
    ("Pure Cotton Shirting Fabric",      "fabric",  "meters", (115,  145),  None,            5),
    ("Linen Blend Casual Shirt",         "shirt",   "pieces", (450,  540),  None,            5),
    ("Cotton Chino Trousers",            "jeans",   "pieces", (520,  640),  None,            12),
    ("Block Print Cotton Dupatta",       "other",   "pieces", (180,  260),  None,            5),
    ("Kids Cotton Frock",                "other",   "pieces", (220,  300),  None,            5),
    ("Embroidered Salwar Kameez Set",    "kurta",   "pieces", (650,  850),  "M-XXL",         5),
]

# Which supplier stocks which items (index into ITEM_CATALOGUE)
SUPPLIER_ITEMS = {
    "Mahalaxmi Textile Hub":  [0, 1, 2, 13, 14],
    "Satluj Knitwear Mills":  [8, 9, 10],
    "Kaveri Cotton Garments": [5, 6, 7, 18],
    "Deccan Apparel Mart":    [3, 4, 15, 16],
    "Pink City Handloom":     [11, 12, 17, 19],
}

BILL_PREFIXES = {
    "Mahalaxmi Textile Hub":  "SUR",
    "Satluj Knitwear Mills":  "LDH",
    "Kaveri Cotton Garments": "TPR",
    "Deccan Apparel Mart":    "BLR",
    "Pink City Handloom":     "JPR",
}

EXPENSE_TEMPLATES = [
    # (category, base_amount, variance, is_recurring, paid_to, notes)
    ("rent",        18000, 0,    True,  "Srinivas Complex",        "Monthly shop rent"),
    ("salary",      22000, 0,    True,  "Ramesh & Kavitha (staff)","Monthly sales staff salary"),
    ("electricity",  3500, 500,  True,  "BESCOM",                  "Shop lighting and AC bill"),
    ("packing",      1200, 300,  False, "Shree Ganesh Plastics",   "Carry bags and saree covers"),
    ("transport",     700, 200,  False, "VRL Parcel",              "Parcel pickup from depot"),
    ("tea_snacks",    600, 150,  False, "Raju Tea Stall",          "Weekly staff chai"),
    ("repairs",       900, 400,  False, "Kumar Electricals",       "Misc shop maintenance"),
    ("other",         500, 300,  False, None,                      "Miscellaneous expense"),
]


def _rng_seed(day: date) -> random.Random:
    """Return a seeded RNG for reproducible per-day values."""
    return random.Random(day.toordinal())


def _seasonal_multiplier(d: date, rng: random.Random) -> float:
    """Yearly seasonal multiplier for Indian garment retail.

    - Diwali / festive peak (Oct–Nov): 1.35–1.60x
    - Wedding season (Dec–Feb, Apr–May): 1.15–1.30x
    - Monsoon dip (Jul–Aug): 0.70–0.85x
    - Shoulder months (Mar, Jun, Sep): 0.95–1.05x
    """
    m = d.month
    if m == 10:
        return rng.uniform(1.35, 1.55)
    if m == 11:
        return rng.uniform(1.40, 1.65)
    if m in (12, 1, 2, 4, 5):
        return rng.uniform(1.15, 1.30)
    if m in (7, 8):
        return rng.uniform(0.70, 0.85)
    return rng.uniform(0.95, 1.05)


def _daily_sales_base(d: date) -> float:
    """Base daily sales amount with weekly + yearly seasonal patterns + noise."""
    rng = _rng_seed(d)
    weekday = d.weekday()           # 0=Mon … 6=Sun
    if weekday == 6:                # Sunday
        base = rng.uniform(28000, 36000)
    elif weekday == 5:              # Saturday
        base = rng.uniform(24000, 32000)
    elif weekday == 4:              # Friday
        base = rng.uniform(18000, 24000)
    else:                           # Mon–Thu
        base = rng.uniform(11000, 18000)

    base *= _seasonal_multiplier(d, rng)
    noise = max(0.75, min(1.30, rng.gauss(1.0, 0.08)))
    base *= noise

    return round(base, -2)          # round to nearest ₹100


def _split_sales(total: float, rng: random.Random):
    """Split total into cash / online / card / credit_given / credit_collected."""
    credit_given = round(total * rng.uniform(0.03, 0.10), -2)
    net = total - credit_given
    card_frac   = rng.uniform(0.05, 0.15)
    online_frac = rng.uniform(0.30, 0.55)
    card     = round(net * card_frac,   -2)
    online   = round(net * online_frac, -2)
    cash     = round(net - card - online, -2)
    # credit collected from previous credit: small random amount
    credit_collected = round(rng.choice([0, 0, 500, 1000, 1500, 2000]), 0)
    num_bills = int(total // rng.uniform(650, 900))
    returns   = round(rng.choice([0, 0, 0, 350, 500, 750]), 0)
    return max(cash, 0), max(online, 0), max(card, 0), credit_given, credit_collected, num_bills, returns


def _make_purchase_items(sup_name: str, rng: random.Random, num_items: int):
    """Return a list of PurchaseItemCreate for a given supplier."""
    catalogue_indices = SUPPLIER_ITEMS[sup_name]
    chosen = rng.sample(catalogue_indices, min(num_items, len(catalogue_indices)))
    items = []
    for idx in chosen:
        name, cat, unit, price_range, size, gst = ITEM_CATALOGUE[idx]
        price = round(rng.uniform(*price_range), 0)
        qty   = rng.randint(10, 50) if unit == "pieces" else (
                rng.randint(60, 150) if unit == "meters" else rng.randint(3, 8))
        discount = round(rng.choice([0, 0, 0, 200, 300, 500]), 0)
        items.append(schemas.PurchaseItemCreate(
            item_name=name,
            category=cat,
            quantity=qty,
            unit=unit,
            price_per_unit=price,
            size=size,
            discount=discount,
            gst_percent=gst,
        ))
    return items


def seed_quick(db, user_id: int) -> dict:
    """Original 2-week seed (unchanged logic, just supplier creation extracted)."""
    today = date.today()
    d = lambda days_ago: today - timedelta(days=days_ago)  # noqa: E731

    created_suppliers: dict[str, models.Supplier] = {}
    for payload in SUPPLIER_PAYLOADS:
        sup = _create_supplier(db, payload, user_id)
        created_suppliers[sup.name] = sup

    purchase_payloads = [
        schemas.PurchaseCreate(
            supplier_id=created_suppliers["Mahalaxmi Textile Hub"].id,
            purchase_date=d(13), bill_no="SUR-2401",
            payment_status="paid", payment_mode="bank", transport_charge=450,
            notes="Festive & wedding saree stock",
            items=[
                schemas.PurchaseItemCreate(item_name="Banarasi Silk Blend Saree", category="saree",
                    quantity=15, unit="pieces", price_per_unit=1150, colour="Maroon & Gold", gst_percent=5),
                schemas.PurchaseItemCreate(item_name="Georgette Printed Saree", category="saree",
                    quantity=20, unit="pieces", price_per_unit=620, discount=400, gst_percent=5),
                schemas.PurchaseItemCreate(item_name="Unstitched Cotton Dress Material", category="fabric",
                    quantity=25, unit="pieces", price_per_unit=480, gst_percent=5),
            ],
        ),
        schemas.PurchaseCreate(
            supplier_id=created_suppliers["Deccan Apparel Mart"].id,
            purchase_date=d(11), bill_no="BLR-8812",
            payment_status="partial", amount_paid=15000, payment_mode="upi", transport_charge=350,
            notes="Men's casual & formal replenishment",
            items=[
                schemas.PurchaseItemCreate(item_name="Full Sleeve Cotton Shirt", category="shirt",
                    quantity=40, unit="pieces", price_per_unit=380, size="M-XL",
                    brand="Deccan Classic", discount=500, gst_percent=5),
                schemas.PurchaseItemCreate(item_name="Stretch Denim Jeans", category="jeans",
                    quantity=24, unit="pieces", price_per_unit=650, size="30-36",
                    colour="Indigo", gst_percent=12),
            ],
        ),
        schemas.PurchaseCreate(
            supplier_id=created_suppliers["Kaveri Cotton Garments"].id,
            purchase_date=d(9), bill_no="TPR-519",
            payment_status="paid", payment_mode="upi", transport_charge=250,
            items=[
                schemas.PurchaseItemCreate(item_name="Combed Cotton Round-Neck T-Shirt", category="other",
                    quantity=5, unit="dozen", price_per_unit=2100, size="S-XL", gst_percent=5),
                schemas.PurchaseItemCreate(item_name="Ankle-Length Cotton Leggings", category="other",
                    quantity=4, unit="dozen", price_per_unit=1680, gst_percent=5),
                schemas.PurchaseItemCreate(item_name="Men's Collar Polo T-Shirt", category="shirt",
                    quantity=30, unit="pieces", price_per_unit=240, gst_percent=5),
            ],
        ),
        schemas.PurchaseCreate(
            supplier_id=created_suppliers["Satluj Knitwear Mills"].id,
            purchase_date=d(7), bill_no="LDH-3310",
            payment_status="credit", transport_charge=600,
            notes="Winter stock on 30-day credit",
            items=[
                schemas.PurchaseItemCreate(item_name="Men's V-Neck Woolen Sweater", category="other",
                    quantity=25, unit="pieces", price_per_unit=540, size="L-XXL", gst_percent=5),
                schemas.PurchaseItemCreate(item_name="Ladies Acrylic Cardigan", category="other",
                    quantity=20, unit="pieces", price_per_unit=490, gst_percent=5),
                schemas.PurchaseItemCreate(item_name="Kullu Border Winter Shawl", category="other",
                    quantity=30, unit="pieces", price_per_unit=310, discount=300, gst_percent=5),
            ],
        ),
        schemas.PurchaseCreate(
            supplier_id=created_suppliers["Pink City Handloom"].id,
            purchase_date=d(5), bill_no="JPR-704",
            payment_status="partial", amount_paid=10000, payment_mode="cash", transport_charge=300,
            items=[
                schemas.PurchaseItemCreate(item_name="Sanganeri Print Cotton Kurti", category="kurta",
                    quantity=36, unit="pieces", price_per_unit=340, size="M-XXL", gst_percent=5),
                schemas.PurchaseItemCreate(item_name="Kurti & Palazzo Set", category="kurta",
                    quantity=18, unit="pieces", price_per_unit=620, gst_percent=5),
            ],
        ),
        schemas.PurchaseCreate(
            supplier_id=created_suppliers["Mahalaxmi Textile Hub"].id,
            purchase_date=d(3), bill_no="SUR-2498",
            payment_status="credit", transport_charge=200,
            notes="Fabric rolls for tailoring",
            items=[
                schemas.PurchaseItemCreate(item_name="Rayon Printed Fabric", category="fabric",
                    quantity=120, unit="meters", price_per_unit=95, gst_percent=5),
                schemas.PurchaseItemCreate(item_name="Pure Cotton Shirting Fabric", category="fabric",
                    quantity=80, unit="meters", price_per_unit=130, gst_percent=5),
            ],
        ),
        schemas.PurchaseCreate(
            supplier_id=created_suppliers["Deccan Apparel Mart"].id,
            purchase_date=d(1), bill_no="BLR-8955",
            payment_status="paid", payment_mode="bank", transport_charge=280,
            items=[
                schemas.PurchaseItemCreate(item_name="Linen Blend Casual Shirt", category="shirt",
                    quantity=24, unit="pieces", price_per_unit=490, gst_percent=5),
                schemas.PurchaseItemCreate(item_name="Cotton Chino Trousers", category="jeans",
                    quantity=15, unit="pieces", price_per_unit=580, gst_percent=12),
            ],
        ),
    ]

    created_purchases = [_create_purchase(db, p, user_id) for p in purchase_payloads]

    daily_sales_specs = [
        (13, 14800, 7500, 5800, 1000, 500,  0,    19, 0,   "Weekday steady footfall"),
        (12, 16200, 8200, 6500, 1500, 0,    400,  22, 0,   None),
        (11, 13400, 6400, 5500, 500,  1000, 0,    16, 450, "One saree size exchange"),
        (10, 18900, 9000, 7900, 2000, 0,    800,  25, 0,   None),
        (9,  21500, 10500,8500, 1500, 1000, 500,  28, 0,   "Friday evening rush"),
        (8,  28400, 13000,11400,3000, 1000, 1200, 36, 600, "Saturday shopping"),
        (7,  31200, 14200,13000,3000, 1000, 500,  41, 0,   "Sunday family buyers"),
        (6,  12800, 6000, 5300, 1000, 500,  0,    15, 0,   None),
        (5,  15600, 7600, 6500, 1500, 0,    600,  20, 0,   None),
        (4,  17400, 8400, 7200, 1000, 800,  0,    23, 0,   "Kurtis moving fast"),
        (3,  19800, 9200, 8100, 1500, 1000, 1000, 26, 350, None),
        (2,  24100, 11000,10100,2000, 1000, 0,    31, 0,   "Winter sweater demand"),
        (1,  29600, 13600,12000,3000, 1000, 1500, 38, 0,   "Saturday rush"),
        (0,  18500, 8500, 7800, 1200, 1000, 400,  24, 0,   "Today till afternoon"),
    ]

    created_sales = []
    for idx, (days_ago, total, cash, online, card, credit_given,
              credit_collected, num_bills, returns_amt, notes) in enumerate(daily_sales_specs):
        items_list = []
        if idx % 3 == 0:
            items_list = [
                schemas.SalesItemCreate(item_name="Sanganeri Print Cotton Kurti", quantity=4, price=650),
                schemas.SalesItemCreate(item_name="Full Sleeve Cotton Shirt", quantity=5, price=720),
            ]
        payload = schemas.SalesEntryCreate(
            period_type="daily", entry_date=d(days_ago),
            total_sales=total, cash_received=cash, online_received=online,
            card_received=card, credit_given=credit_given, credit_collected=credit_collected,
            num_bills=num_bills, returns_amount=returns_amt, notes=notes, items=items_list,
        )
        created_sales.append(_create_sales(db, payload, user_id))

    expense_payloads = [
        schemas.ExpenseCreate(expense_date=d(13), category="rent", amount=18000,
            payment_mode="bank", paid_to="Srinivas Complex", is_recurring=True, notes="Monthly shop rent"),
        schemas.ExpenseCreate(expense_date=d(10), category="electricity", amount=3450,
            payment_mode="upi", paid_to="BESCOM", is_recurring=True, notes="Shop lighting and AC bill"),
        schemas.ExpenseCreate(expense_date=d(8), category="packing", amount=1250,
            payment_mode="cash", paid_to="Shree Ganesh Plastics", notes="Carry bags and saree covers"),
        schemas.ExpenseCreate(expense_date=d(6), category="transport", amount=780,
            payment_mode="cash", paid_to="VRL Parcel", notes="Local tempo unloading from parcel office"),
        schemas.ExpenseCreate(expense_date=d(4), category="tea_snacks", amount=640,
            payment_mode="cash", paid_to="Raju Tea Stall", notes="Weekly staff & customer chai"),
        schemas.ExpenseCreate(expense_date=d(2), category="repairs", amount=950,
            payment_mode="upi", paid_to="Kumar Electricals", notes="Trial room LED strip replacement"),
        schemas.ExpenseCreate(expense_date=d(1), category="salary", amount=22000,
            payment_mode="bank", paid_to="Ramesh & Kavitha (2 staff)", is_recurring=True,
            notes="Monthly sales staff salary"),
    ]

    created_expenses = [_create_expense(db, e, user_id) for e in expense_payloads]

    return {
        "suppliers": len(created_suppliers),
        "purchases": len(created_purchases),
        "sales":     len(created_sales),
        "expenses":  len(created_expenses),
    }


def seed_months(db, months: int, user_id: int) -> dict:
    """
    Generate realistic data for the last `months` calendar months up to today.

    Patterns:
    - Daily sales with weekday/weekend bumps + Oct–Nov festive boost
    - 3–5 purchase bills per month spread across all 5 suppliers
    - Monthly fixed expenses (rent, salary, electricity) on the 1st–5th
    - 3–5 random small expenses per month
    """
    today = date.today()

    # Build list of all days in the window
    start_date = (today.replace(day=1) - timedelta(days=(months - 1) * 30)).replace(day=1)
    all_days = []
    cur = start_date
    while cur <= today:
        all_days.append(cur)
        cur += timedelta(days=1)

    # Create suppliers
    created_suppliers: dict[str, models.Supplier] = {}
    for payload in SUPPLIER_PAYLOADS:
        sup = _create_supplier(db, payload, user_id)
        created_suppliers[sup.name] = sup

    sup_names = list(created_suppliers.keys())

    # ---- Daily sales ----
    total_sales_count = 0
    for day in all_days:
        rng = _rng_seed(day)
        total = _daily_sales_base(day)
        cash, online, card, credit_given, credit_collected, num_bills, returns = _split_sales(total, rng)

        # Occasional item-wise rows (every ~5th day)
        items_list = []
        if day.day % 5 == 0:
            items_list = [
                schemas.SalesItemCreate(item_name="Sanganeri Print Cotton Kurti", quantity=rng.randint(2, 6), price=rng.randint(600, 750)),
                schemas.SalesItemCreate(item_name="Full Sleeve Cotton Shirt",    quantity=rng.randint(3, 8), price=rng.randint(680, 820)),
            ]

        payload = schemas.SalesEntryCreate(
            period_type="daily",
            entry_date=day,
            total_sales=total,
            cash_received=cash,
            online_received=online,
            card_received=card,
            credit_given=credit_given,
            credit_collected=credit_collected,
            num_bills=num_bills,
            returns_amount=returns,
            items=items_list,
        )
        _create_sales(db, payload, user_id)
        total_sales_count += 1

    # ---- Purchases: 3–5 bills per month ----
    # Group months
    months_seen: set[tuple] = set()
    for day in all_days:
        months_seen.add((day.year, day.month))
    months_list = sorted(months_seen)

    bill_counter: dict[str, int] = {name: 1000 for name in sup_names}
    total_purchases = 0
    statuses_cycle = ["paid", "credit", "partial", "paid", "credit"]

    for year, month in months_list:
        # Find days in this month within our window
        month_days = [d for d in all_days if d.year == year and d.month == month]
        rng = random.Random(year * 100 + month)
        num_bills_this_month = rng.randint(3, 5)

        # Spread across different weeks of the month
        bill_days = rng.sample(month_days, min(num_bills_this_month, len(month_days)))
        bill_days.sort()

        for i, bill_day in enumerate(bill_days):
            sup_name = sup_names[i % len(sup_names)]
            sup_obj  = created_suppliers[sup_name]
            prefix   = BILL_PREFIXES[sup_name]
            bill_no  = f"{prefix}-{bill_counter[sup_name]}"
            bill_counter[sup_name] += 1

            status = statuses_cycle[i % len(statuses_cycle)]
            day_rng = _rng_seed(bill_day)

            num_items = day_rng.randint(2, 4)
            items_list = _make_purchase_items(sup_name, day_rng, num_items)
            if not items_list:
                continue

            transport = round(day_rng.uniform(150, 700), -1)

            # Compute rough bill total to set amount_paid for partial
            rough_total = sum(
                float(it.quantity) * float(it.price_per_unit) * (1 + float(it.gst_percent or 0) / 100)
                - float(it.discount or 0)
                for it in items_list
            ) + transport

            if status == "partial":
                # Pay 30–70 % of bill
                frac = day_rng.uniform(0.30, 0.70)
                amount_paid = round(rough_total * frac, -2)
                payment_mode = day_rng.choice(["cash", "upi", "bank"])
            elif status == "paid":
                amount_paid = None   # resolver fills to bill_total
                payment_mode = day_rng.choice(["bank", "upi", "cash"])
            else:  # credit
                amount_paid = None
                payment_mode = None

            payload = schemas.PurchaseCreate(
                supplier_id=sup_obj.id,
                purchase_date=bill_day,
                bill_no=bill_no,
                payment_status=status,
                amount_paid=amount_paid,
                payment_mode=payment_mode,
                transport_charge=transport,
                items=items_list,
            )
            _create_purchase(db, payload, user_id)
            total_purchases += 1

    # ---- Expenses ----
    total_expenses = 0
    for year, month in months_list:
        month_days = [d for d in all_days if d.year == year and d.month == month]
        rng = random.Random(year * 1000 + month + 7)

        # Fixed recurring expenses on a day early in the month
        fixed_day = min(month_days, key=lambda d: d.day)   # first day of month in window
        for cat, base, variance, recurring, paid_to, notes in EXPENSE_TEMPLATES[:3]:  # rent, salary, electricity
            amt = base + (rng.randint(-variance, variance) if variance else 0)
            mode = "bank" if cat in ("rent", "salary") else "upi"
            payload = schemas.ExpenseCreate(
                expense_date=fixed_day,
                category=cat,
                amount=amt,
                payment_mode=mode,
                paid_to=paid_to,
                is_recurring=recurring,
                notes=notes,
            )
            _create_expense(db, payload, user_id)
            total_expenses += 1

        # 2–3 random small expenses spread through the month
        random_exp_count = rng.randint(2, 3)
        exp_days = rng.sample(month_days, min(random_exp_count, len(month_days)))
        for exp_day in exp_days:
            tmpl = rng.choice(EXPENSE_TEMPLATES[3:])  # packing, transport, tea_snacks, repairs, other
            cat, base, variance, recurring, paid_to, notes = tmpl
            amt = base + rng.randint(-variance, variance)
            amt = max(100, amt)
            payload = schemas.ExpenseCreate(
                expense_date=exp_day,
                category=cat,
                amount=amt,
                payment_mode=rng.choice(["cash", "upi"]),
                paid_to=paid_to,
                is_recurring=False,
                notes=notes,
            )
            _create_expense(db, payload, user_id)
            total_expenses += 1

    return {
        "suppliers": len(created_suppliers),
        "purchases": total_purchases,
        "sales":     total_sales_count,
        "expenses":  total_expenses,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Reset and seed Business Voice Ledger database.")
    parser.add_argument(
        "--reset",
        action="store_true",
        help="Reset database tables without interactive confirmation.",
    )
    parser.add_argument(
        "--months",
        type=int,
        default=0,
        metavar="N",
        help="Generate N months of realistic data (default: 0 → original 2-week quick seed).",
    )
    parser.add_argument(
        "--user",
        type=str,
        default=DEMO_EMAIL,
        metavar="EMAIL",
        help=f"Email for the seed user (default: {DEMO_EMAIL}).",
    )
    args = parser.parse_args()

    if not args.reset:
        reply = input("This will drop and re-seed all tables in the database. Continue? [y/N]: ")
        if reply.strip().lower() not in {"y", "yes"}:
            print("Aborted.")
            return

    reset_database()

    db = SessionLocal()
    try:
        # Always create (or reuse) the demo user first
        email = args.user.strip().lower()
        user = _get_or_create_user(db, email, DEMO_PASSWORD, DEMO_NAME, DEMO_SHOP)
        user_id = user.id

        if args.months > 0:
            print(f"Seeding {args.months} month(s) of realistic data for {email} …")
            counts = seed_months(db, args.months, user_id)
        else:
            print(f"Seeding quick 2-week dataset for {email} …")
            counts = seed_quick(db, user_id)
    finally:
        db.close()

    print("Seed completed successfully:")
    for k, v in counts.items():
        print(f"  {k.capitalize():<12}: {v}")
    print(f"\nDemo credentials: {DEMO_EMAIL} / {DEMO_PASSWORD}")


if __name__ == "__main__":
    main()
