from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    Text,
    UniqueConstraint,
    false,
    func,
    text,
)
from sqlalchemy.orm import relationship

from app.database import Base


class User(Base):
    """Registered shop owner / user account."""

    __tablename__ = "users"

    id = Column(Integer, primary_key=True)
    name = Column(Text, nullable=False)
    shop_name = Column(Text, nullable=False)
    email = Column(Text, nullable=False, unique=True, index=True)
    password_hash = Column(Text, nullable=False)
    created_at = Column(DateTime, server_default=func.current_timestamp())


class Supplier(Base):
    """Supplier master record."""

    __tablename__ = "suppliers"
    __table_args__ = (
        UniqueConstraint("user_id", "name", name="uq_suppliers_user_id_name"),
    )

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    name = Column(Text, nullable=False)
    phone = Column(Text)
    city = Column(Text)
    gstin = Column(Text)
    usual_items = Column(Text)
    opening_balance = Column(Numeric, default=0, server_default=text("0"))
    created_at = Column(DateTime, server_default=func.current_timestamp())

    purchases = relationship("Purchase", back_populates="supplier")


class Purchase(Base):
    """Supplier purchase bill header."""

    __tablename__ = "purchases"
    __table_args__ = (
        CheckConstraint(
            "payment_status IN ('paid','partial','credit')",
            name="ck_purchases_payment_status",
        ),
    )

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    supplier_id = Column(Integer, ForeignKey("suppliers.id"), nullable=False)
    purchase_date = Column(Date, nullable=False)
    bill_no = Column(Text)
    payment_status = Column(Text, nullable=False)
    amount_paid = Column(Numeric, default=0, server_default=text("0"))
    payment_mode = Column(Text)
    transport_charge = Column(Numeric, default=0, server_default=text("0"))
    notes = Column(Text)
    source = Column(Text, default="form", server_default=text("'form'"))
    created_at = Column(DateTime, server_default=func.current_timestamp())

    supplier = relationship("Supplier", back_populates="purchases")
    items = relationship(
        "PurchaseItem",
        back_populates="purchase",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class PurchaseItem(Base):
    """Line item belonging to a purchase bill."""

    __tablename__ = "purchase_items"

    id = Column(Integer, primary_key=True)
    purchase_id = Column(
        Integer,
        ForeignKey("purchases.id", ondelete="CASCADE"),
        nullable=False,
    )
    item_name = Column(Text, nullable=False)
    category = Column(Text)
    quantity = Column(Numeric, nullable=False)
    unit = Column(Text, nullable=False)
    price_per_unit = Column(Numeric, nullable=False)
    size = Column(Text)
    colour = Column(Text)
    brand = Column(Text)
    discount = Column(Numeric, default=0, server_default=text("0"))
    gst_percent = Column(Numeric, default=0, server_default=text("0"))

    purchase = relationship("Purchase", back_populates="items")


class SalesEntry(Base):
    """Daily or weekly sales summary entry."""

    __tablename__ = "sales_entries"
    __table_args__ = (
        CheckConstraint(
            "period_type IN ('daily','weekly')",
            name="ck_sales_entries_period_type",
        ),
    )

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    period_type = Column(Text, nullable=False)
    entry_date = Column(Date, nullable=False)
    total_sales = Column(Numeric, nullable=False)
    cash_received = Column(Numeric, nullable=False)
    online_received = Column(Numeric, nullable=False)
    card_received = Column(Numeric, default=0, server_default=text("0"))
    credit_given = Column(Numeric, default=0, server_default=text("0"))
    credit_collected = Column(Numeric, default=0, server_default=text("0"))
    num_bills = Column(Integer)
    returns_amount = Column(Numeric, default=0, server_default=text("0"))
    notes = Column(Text)
    source = Column(Text, default="form", server_default=text("'form'"))
    created_at = Column(DateTime, server_default=func.current_timestamp())

    items = relationship(
        "SalesItem",
        back_populates="sales_entry",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class SalesItem(Base):
    """Optional item-wise sales row linked to a sales entry."""

    __tablename__ = "sales_items"

    id = Column(Integer, primary_key=True)
    sales_id = Column(
        Integer,
        ForeignKey("sales_entries.id", ondelete="CASCADE"),
        nullable=False,
    )
    item_name = Column(Text, nullable=False)
    quantity = Column(Numeric, nullable=False)
    price = Column(Numeric)

    sales_entry = relationship("SalesEntry", back_populates="items")


class Expense(Base):
    """Business expense entry."""

    __tablename__ = "expenses"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    expense_date = Column(Date, nullable=False)
    category = Column(Text, nullable=False)
    amount = Column(Numeric, nullable=False)
    payment_mode = Column(Text)
    paid_to = Column(Text)
    is_recurring = Column(Boolean, default=False, server_default=false())
    notes = Column(Text)
    source = Column(Text, default="form", server_default=text("'form'"))
    created_at = Column(DateTime, server_default=func.current_timestamp())
