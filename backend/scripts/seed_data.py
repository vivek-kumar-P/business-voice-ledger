import argparse
import sys
from datetime import date, timedelta
from pathlib import Path

# Allow running directly as `python scripts/seed_data.py` or `python -m scripts.seed_data`
BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app import models, schemas  # noqa: E402
from app.database import Base, SessionLocal, engine  # noqa: E402
from app.routers import expenses, purchases, sales, suppliers  # noqa: E402


def reset_database() -> None:
    """Drop and recreate all tables cleanly."""
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)


def seed() -> None:
    today = date.today()
    d = lambda days_ago: today - timedelta(days=days_ago)  # noqa: E731

    db = SessionLocal()
    try:
        # 1. Suppliers (5 cities: Surat, Ludhiana, Tiruppur, Bengaluru, Jaipur)
        supplier_payloads = [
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

        created_suppliers: dict[str, models.Supplier] = {}
        for payload in supplier_payloads:
            sup = suppliers.create_supplier(payload, db)
            created_suppliers[sup.name] = sup

        # 2. Purchases (7 bills across the last 2 weeks, 2-4 items each, paid/partial/credit)
        purchase_payloads = [
            schemas.PurchaseCreate(
                supplier_id=created_suppliers["Mahalaxmi Textile Hub"].id,
                purchase_date=d(13),
                bill_no="SUR-2401",
                payment_status="paid",
                payment_mode="bank",
                transport_charge=450,
                notes="Festive & wedding saree stock",
                items=[
                    schemas.PurchaseItemCreate(
                        item_name="Banarasi Silk Blend Saree",
                        category="saree",
                        quantity=15,
                        unit="pieces",
                        price_per_unit=1150,
                        colour="Maroon & Gold",
                        gst_percent=5,
                    ),
                    schemas.PurchaseItemCreate(
                        item_name="Georgette Printed Saree",
                        category="saree",
                        quantity=20,
                        unit="pieces",
                        price_per_unit=620,
                        discount=400,
                        gst_percent=5,
                    ),
                    schemas.PurchaseItemCreate(
                        item_name="Unstitched Cotton Dress Material",
                        category="fabric",
                        quantity=25,
                        unit="pieces",
                        price_per_unit=480,
                        gst_percent=5,
                    ),
                ],
            ),
            schemas.PurchaseCreate(
                supplier_id=created_suppliers["Deccan Apparel Mart"].id,
                purchase_date=d(11),
                bill_no="BLR-8812",
                payment_status="partial",
                amount_paid=15000,
                payment_mode="upi",
                transport_charge=350,
                notes="Men's casual & formal replenishment",
                items=[
                    schemas.PurchaseItemCreate(
                        item_name="Full Sleeve Cotton Shirt",
                        category="shirt",
                        quantity=40,
                        unit="pieces",
                        price_per_unit=380,
                        size="M-XL",
                        brand="Deccan Classic",
                        discount=500,
                        gst_percent=5,
                    ),
                    schemas.PurchaseItemCreate(
                        item_name="Stretch Denim Jeans",
                        category="jeans",
                        quantity=24,
                        unit="pieces",
                        price_per_unit=650,
                        size="30-36",
                        colour="Indigo",
                        gst_percent=12,
                    ),
                ],
            ),
            schemas.PurchaseCreate(
                supplier_id=created_suppliers["Kaveri Cotton Garments"].id,
                purchase_date=d(9),
                bill_no="TPR-519",
                payment_status="paid",
                payment_mode="upi",
                transport_charge=250,
                items=[
                    schemas.PurchaseItemCreate(
                        item_name="Combed Cotton Round-Neck T-Shirt",
                        category="other",
                        quantity=5,
                        unit="dozen",
                        price_per_unit=2100,
                        size="S-XL",
                        gst_percent=5,
                    ),
                    schemas.PurchaseItemCreate(
                        item_name="Ankle-Length Cotton Leggings",
                        category="other",
                        quantity=4,
                        unit="dozen",
                        price_per_unit=1680,
                        gst_percent=5,
                    ),
                    schemas.PurchaseItemCreate(
                        item_name="Men's Collar Polo T-Shirt",
                        category="shirt",
                        quantity=30,
                        unit="pieces",
                        price_per_unit=240,
                        gst_percent=5,
                    ),
                ],
            ),
            schemas.PurchaseCreate(
                supplier_id=created_suppliers["Satluj Knitwear Mills"].id,
                purchase_date=d(7),
                bill_no="LDH-3310",
                payment_status="credit",
                transport_charge=600,
                notes="Winter stock on 30-day credit",
                items=[
                    schemas.PurchaseItemCreate(
                        item_name="Men's V-Neck Woolen Sweater",
                        category="other",
                        quantity=25,
                        unit="pieces",
                        price_per_unit=540,
                        size="L-XXL",
                        gst_percent=5,
                    ),
                    schemas.PurchaseItemCreate(
                        item_name="Ladies Acrylic Cardigan",
                        category="other",
                        quantity=20,
                        unit="pieces",
                        price_per_unit=490,
                        gst_percent=5,
                    ),
                    schemas.PurchaseItemCreate(
                        item_name="Kullu Border Winter Shawl",
                        category="other",
                        quantity=30,
                        unit="pieces",
                        price_per_unit=310,
                        discount=300,
                        gst_percent=5,
                    ),
                ],
            ),
            schemas.PurchaseCreate(
                supplier_id=created_suppliers["Pink City Handloom"].id,
                purchase_date=d(5),
                bill_no="JPR-704",
                payment_status="partial",
                amount_paid=10000,
                payment_mode="cash",
                transport_charge=300,
                items=[
                    schemas.PurchaseItemCreate(
                        item_name="Sanganeri Print Cotton Kurti",
                        category="kurta",
                        quantity=36,
                        unit="pieces",
                        price_per_unit=340,
                        size="M-XXL",
                        gst_percent=5,
                    ),
                    schemas.PurchaseItemCreate(
                        item_name="Kurti & Palazzo Set",
                        category="kurta",
                        quantity=18,
                        unit="pieces",
                        price_per_unit=620,
                        gst_percent=5,
                    ),
                ],
            ),
            schemas.PurchaseCreate(
                supplier_id=created_suppliers["Mahalaxmi Textile Hub"].id,
                purchase_date=d(3),
                bill_no="SUR-2498",
                payment_status="credit",
                transport_charge=200,
                notes="Fabric rolls for tailoring",
                items=[
                    schemas.PurchaseItemCreate(
                        item_name="Rayon Printed Fabric",
                        category="fabric",
                        quantity=120,
                        unit="meters",
                        price_per_unit=95,
                        gst_percent=5,
                    ),
                    schemas.PurchaseItemCreate(
                        item_name="Pure Cotton Shirting Fabric",
                        category="fabric",
                        quantity=80,
                        unit="meters",
                        price_per_unit=130,
                        gst_percent=5,
                    ),
                ],
            ),
            schemas.PurchaseCreate(
                supplier_id=created_suppliers["Deccan Apparel Mart"].id,
                purchase_date=d(1),
                bill_no="BLR-8955",
                payment_status="paid",
                payment_mode="bank",
                transport_charge=280,
                items=[
                    schemas.PurchaseItemCreate(
                        item_name="Linen Blend Casual Shirt",
                        category="shirt",
                        quantity=24,
                        unit="pieces",
                        price_per_unit=490,
                        gst_percent=5,
                    ),
                    schemas.PurchaseItemCreate(
                        item_name="Cotton Chino Trousers",
                        category="jeans",
                        quantity=15,
                        unit="pieces",
                        price_per_unit=580,
                        gst_percent=12,
                    ),
                ],
            ),
        ]

        created_purchases = [purchases.create_purchase(p, db) for p in purchase_payloads]

        # 3. Daily Sales entries for the same 2 weeks (14 days: d(13) .. d(0))
        daily_sales_specs = [
            (13, 14800, 7500, 5800, 1000, 500, 0, 19, 0, "Weekday steady footfall"),
            (12, 16200, 8200, 6500, 1500, 0, 400, 22, 0, None),
            (11, 13400, 6400, 5500, 500, 1000, 0, 16, 450, "One saree size exchange"),
            (10, 18900, 9000, 7900, 2000, 0, 800, 25, 0, None),
            (9, 21500, 10500, 8500, 1500, 1000, 500, 28, 0, "Friday evening rush"),
            (8, 28400, 13000, 11400, 3000, 1000, 1200, 36, 600, "Saturday shopping"),
            (7, 31200, 14200, 13000, 3000, 1000, 500, 41, 0, "Sunday family buyers"),
            (6, 12800, 6000, 5300, 1000, 500, 0, 15, 0, None),
            (5, 15600, 7600, 6500, 1500, 0, 600, 20, 0, None),
            (4, 17400, 8400, 7200, 1000, 800, 0, 23, 0, "Kurtis moving fast"),
            (3, 19800, 9200, 8100, 1500, 1000, 1000, 26, 350, None),
            (2, 24100, 11000, 10100, 2000, 1000, 0, 31, 0, "Winter sweater demand"),
            (1, 29600, 13600, 12000, 3000, 1000, 1500, 38, 0, "Saturday rush"),
            (0, 18500, 8500, 7800, 1200, 1000, 400, 24, 0, "Today till afternoon"),
        ]

        created_sales = []
        for idx, (
            days_ago,
            total,
            cash,
            online,
            card,
            credit_given,
            credit_collected,
            num_bills,
            returns_amt,
            notes,
        ) in enumerate(daily_sales_specs):
            items = []
            if idx % 3 == 0:
                items = [
                    schemas.SalesItemCreate(item_name="Sanganeri Print Cotton Kurti", quantity=4, price=650),
                    schemas.SalesItemCreate(item_name="Full Sleeve Cotton Shirt", quantity=5, price=720),
                ]
            payload = schemas.SalesEntryCreate(
                period_type="daily",
                entry_date=d(days_ago),
                total_sales=total,
                cash_received=cash,
                online_received=online,
                card_received=card,
                credit_given=credit_given,
                credit_collected=credit_collected,
                num_bills=num_bills,
                returns_amount=returns_amt,
                notes=notes,
                items=items,
            )
            created_sales.append(sales.create_sales(payload, db))

        # 4. Expenses (7 realistic shop expenses)
        expense_payloads = [
            schemas.ExpenseCreate(
                expense_date=d(13),
                category="rent",
                amount=18000,
                payment_mode="bank",
                paid_to="Srinivas Complex",
                is_recurring=True,
                notes="Monthly shop rent",
            ),
            schemas.ExpenseCreate(
                expense_date=d(10),
                category="electricity",
                amount=3450,
                payment_mode="upi",
                paid_to="BESCOM",
                is_recurring=True,
                notes="Shop lighting and AC bill",
            ),
            schemas.ExpenseCreate(
                expense_date=d(8),
                category="packing",
                amount=1250,
                payment_mode="cash",
                paid_to="Shree Ganesh Plastics",
                is_recurring=False,
                notes="Carry bags and saree covers",
            ),
            schemas.ExpenseCreate(
                expense_date=d(6),
                category="transport",
                amount=780,
                payment_mode="cash",
                paid_to="VRL Parcel",
                is_recurring=False,
                notes="Local tempo unloading from parcel office",
            ),
            schemas.ExpenseCreate(
                expense_date=d(4),
                category="tea_snacks",
                amount=640,
                payment_mode="cash",
                paid_to="Raju Tea Stall",
                is_recurring=False,
                notes="Weekly staff & customer chai",
            ),
            schemas.ExpenseCreate(
                expense_date=d(2),
                category="repairs",
                amount=950,
                payment_mode="upi",
                paid_to="Kumar Electricals",
                is_recurring=False,
                notes="Trial room LED strip replacement",
            ),
            schemas.ExpenseCreate(
                expense_date=d(1),
                category="salary",
                amount=22000,
                payment_mode="bank",
                paid_to="Ramesh & Kavitha (2 staff)",
                is_recurring=True,
                notes="Monthly sales staff salary",
            ),
        ]

        created_expenses = [expenses.create_expense(e, db) for e in expense_payloads]

        print("Seed completed successfully:")
        print(f"  Suppliers: {len(created_suppliers)}")
        print(f"  Purchases: {len(created_purchases)}")
        print(f"  Sales:     {len(created_sales)}")
        print(f"  Expenses:  {len(created_expenses)}")
    finally:
        db.close()


def main() -> None:
    parser = argparse.ArgumentParser(description="Reset and seed Business Voice Ledger database.")
    parser.add_argument(
        "--reset",
        action="store_true",
        help="Reset database tables without interactive confirmation.",
    )
    args = parser.parse_args()

    if not args.reset:
        reply = input("This will drop and re-seed all tables in the database. Continue? [y/N]: ")
        if reply.strip().lower() not in {"y", "yes"}:
            print("Aborted.")
            return

    reset_database()
    seed()


if __name__ == "__main__":
    main()
