from datetime import date, datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


def _check_not_future(value: Optional[date]) -> Optional[date]:
    if value is not None and value > date.today():
        raise ValueError("Date cannot be in the future")
    return value


def _strip_required(value: Optional[str], field_name: str) -> Optional[str]:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        raise ValueError(f"{field_name} cannot be empty")
    return cleaned


# ---------------------------------------------------------------------------
# Suppliers
# ---------------------------------------------------------------------------


class SupplierBase(BaseModel):
    name: str = Field(..., min_length=1)
    phone: Optional[str] = None
    city: Optional[str] = None
    gstin: Optional[str] = None
    usual_items: Optional[str] = None
    opening_balance: float = Field(default=0, ge=0)

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        return _strip_required(v, "name")


class SupplierCreate(SupplierBase):
    pass


class SupplierUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1)
    phone: Optional[str] = None
    city: Optional[str] = None
    gstin: Optional[str] = None
    usual_items: Optional[str] = None
    opening_balance: Optional[float] = Field(default=None, ge=0)

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: Optional[str]) -> Optional[str]:
        return _strip_required(v, "name")


class SupplierResponse(SupplierBase):
    id: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ---------------------------------------------------------------------------
# Purchases & Purchase Items
# ---------------------------------------------------------------------------


class PurchaseItemCreate(BaseModel):
    item_name: str = Field(..., min_length=1)
    category: Optional[str] = None
    quantity: float = Field(..., ge=0)
    unit: str = Field(..., min_length=1)
    price_per_unit: float = Field(..., ge=0)
    size: Optional[str] = None
    colour: Optional[str] = None
    brand: Optional[str] = None
    discount: float = Field(default=0, ge=0)
    gst_percent: float = Field(default=0, ge=0)

    @field_validator("item_name")
    @classmethod
    def validate_item_name(cls, v: str) -> str:
        return _strip_required(v, "item_name")

    @field_validator("unit")
    @classmethod
    def validate_unit(cls, v: str) -> str:
        return _strip_required(v, "unit")

    @model_validator(mode="after")
    def validate_discount_within_subtotal(self):
        if self.discount > self.quantity * self.price_per_unit:
            raise ValueError("discount cannot exceed quantity * price_per_unit")
        return self


class PurchaseItemResponse(PurchaseItemCreate):
    id: int
    purchase_id: int
    line_total: float

    model_config = ConfigDict(from_attributes=True)


class PurchaseBase(BaseModel):
    supplier_id: int = Field(..., gt=0)
    purchase_date: date
    bill_no: Optional[str] = None
    payment_status: Literal["paid", "partial", "credit"]
    amount_paid: Optional[float] = Field(default=None, ge=0)
    payment_mode: Optional[str] = None
    transport_charge: float = Field(default=0, ge=0)
    notes: Optional[str] = None
    source: Literal["form", "voice", "scan"] = "form"

    @field_validator("purchase_date")
    @classmethod
    def validate_purchase_date(cls, v: date) -> date:
        return _check_not_future(v)


class PurchaseCreate(PurchaseBase):
    items: list[PurchaseItemCreate] = Field(..., min_length=1)


class PurchaseUpdate(BaseModel):
    supplier_id: Optional[int] = Field(default=None, gt=0)
    purchase_date: Optional[date] = None
    bill_no: Optional[str] = None
    payment_status: Optional[Literal["paid", "partial", "credit"]] = None
    amount_paid: Optional[float] = Field(default=None, ge=0)
    payment_mode: Optional[str] = None
    transport_charge: Optional[float] = Field(default=None, ge=0)
    notes: Optional[str] = None
    source: Optional[Literal["form", "voice", "scan"]] = None
    items: Optional[list[PurchaseItemCreate]] = Field(default=None, min_length=1)

    @field_validator("purchase_date")
    @classmethod
    def validate_purchase_date(cls, v: Optional[date]) -> Optional[date]:
        return _check_not_future(v)


class PurchaseResponse(BaseModel):
    id: int
    supplier_id: int
    supplier_name: Optional[str] = None
    purchase_date: date
    bill_no: Optional[str] = None
    payment_status: Literal["paid", "partial", "credit"]
    amount_paid: float
    payment_mode: Optional[str] = None
    transport_charge: float
    notes: Optional[str] = None
    source: Literal["form", "voice", "scan"]
    items: list[PurchaseItemResponse]
    bill_total: float
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ---------------------------------------------------------------------------
# Sales Entries & Sales Items
# ---------------------------------------------------------------------------


class SalesItemCreate(BaseModel):
    item_name: str = Field(..., min_length=1)
    quantity: float = Field(..., ge=0)
    price: Optional[float] = Field(default=None, ge=0)

    @field_validator("item_name")
    @classmethod
    def validate_item_name(cls, v: str) -> str:
        return _strip_required(v, "item_name")


class SalesItemResponse(SalesItemCreate):
    id: int
    sales_id: int

    model_config = ConfigDict(from_attributes=True)


class SalesEntryBase(BaseModel):
    period_type: Literal["daily", "weekly"]
    entry_date: date
    total_sales: float = Field(..., ge=0)
    cash_received: float = Field(..., ge=0)
    online_received: float = Field(..., ge=0)
    card_received: float = Field(default=0, ge=0)
    credit_given: float = Field(default=0, ge=0)
    credit_collected: float = Field(default=0, ge=0)
    num_bills: Optional[int] = Field(default=None, ge=0)
    returns_amount: float = Field(default=0, ge=0)
    notes: Optional[str] = None
    source: Literal["form", "voice", "scan"] = "form"

    @field_validator("entry_date")
    @classmethod
    def validate_entry_date(cls, v: date) -> date:
        return _check_not_future(v)


class SalesEntryCreate(SalesEntryBase):
    items: list[SalesItemCreate] = Field(default_factory=list)


class SalesEntryUpdate(BaseModel):
    period_type: Optional[Literal["daily", "weekly"]] = None
    entry_date: Optional[date] = None
    total_sales: Optional[float] = Field(default=None, ge=0)
    cash_received: Optional[float] = Field(default=None, ge=0)
    online_received: Optional[float] = Field(default=None, ge=0)
    card_received: Optional[float] = Field(default=None, ge=0)
    credit_given: Optional[float] = Field(default=None, ge=0)
    credit_collected: Optional[float] = Field(default=None, ge=0)
    num_bills: Optional[int] = Field(default=None, ge=0)
    returns_amount: Optional[float] = Field(default=None, ge=0)
    notes: Optional[str] = None
    source: Optional[Literal["form", "voice", "scan"]] = None
    items: Optional[list[SalesItemCreate]] = None

    @field_validator("entry_date")
    @classmethod
    def validate_entry_date(cls, v: Optional[date]) -> Optional[date]:
        return _check_not_future(v)


class SalesEntryResponse(SalesEntryBase):
    id: int
    items: list[SalesItemResponse] = Field(default_factory=list)
    warning: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ---------------------------------------------------------------------------
# Expenses
# ---------------------------------------------------------------------------


class ExpenseBase(BaseModel):
    expense_date: date
    category: str = Field(..., min_length=1)
    amount: float = Field(..., ge=0)
    payment_mode: Optional[str] = None
    paid_to: Optional[str] = None
    is_recurring: bool = False
    notes: Optional[str] = None
    source: Literal["form", "voice", "scan"] = "form"

    @field_validator("expense_date")
    @classmethod
    def validate_expense_date(cls, v: date) -> date:
        return _check_not_future(v)

    @field_validator("category")
    @classmethod
    def validate_category(cls, v: str) -> str:
        return _strip_required(v, "category")


class ExpenseCreate(ExpenseBase):
    pass


class ExpenseUpdate(BaseModel):
    expense_date: Optional[date] = None
    category: Optional[str] = Field(default=None, min_length=1)
    amount: Optional[float] = Field(default=None, ge=0)
    payment_mode: Optional[str] = None
    paid_to: Optional[str] = None
    is_recurring: Optional[bool] = None
    notes: Optional[str] = None
    source: Optional[Literal["form", "voice", "scan"]] = None

    @field_validator("expense_date")
    @classmethod
    def validate_expense_date(cls, v: Optional[date]) -> Optional[date]:
        return _check_not_future(v)

    @field_validator("category")
    @classmethod
    def validate_category(cls, v: Optional[str]) -> Optional[str]:
        return _strip_required(v, "category")


class ExpenseResponse(ExpenseBase):
    id: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ---------------------------------------------------------------------------
# Voice Input (Phase 3)
# ---------------------------------------------------------------------------


class VoiceParseRequest(BaseModel):
    text: str = Field(..., min_length=1)

    @field_validator("text")
    @classmethod
    def validate_text(cls, v: str) -> str:
        return _strip_required(v, "text")


# ---------------------------------------------------------------------------
# Auth (Phase 5)
# ---------------------------------------------------------------------------


def _normalize_email(value: str) -> str:
    cleaned = value.strip().lower()
    if "@" not in cleaned or "." not in cleaned.split("@")[-1]:
        raise ValueError("Invalid email address")
    return cleaned


class UserRegister(BaseModel):
    name: str = Field(..., min_length=1)
    shop_name: str = Field(..., min_length=1)
    email: str = Field(..., min_length=3)
    password: str = Field(..., min_length=8)

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        return _strip_required(v, "name")

    @field_validator("shop_name")
    @classmethod
    def validate_shop_name(cls, v: str) -> str:
        return _strip_required(v, "shop_name")

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        return _normalize_email(v)


class UserLogin(BaseModel):
    email: str = Field(..., min_length=3)
    password: str = Field(..., min_length=1)

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        return _normalize_email(v)


class UserResponse(BaseModel):
    id: int
    name: str
    shop_name: str
    email: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse
