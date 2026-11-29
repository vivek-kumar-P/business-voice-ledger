# Project Spec: Business Voice Ledger

A tool for small traders (cloth/garment shops) to log supplier purchases, sales and expenses by **form or voice**, store them in a database, and view an insightful dashboard. A sales-forecast ML model comes later.

---

## 1. Phases

| Phase | Goal | Done when |
|---|---|---|
| **1. Forms + DB** | Enter purchases, sales, expenses, suppliers via forms and save them | All entries can be created, listed, edited, deleted |
| **2. Dashboard** | Charts and summaries from DB data | Dashboard answers every question in Section 7 |
| **3. Voice input** | Speak an entry → extracted → user confirms → saved | Multi-item voice purchase saves correctly after review |
| **4. ML forecast** | Predict next month's total sales | Forecast shown on dashboard with simple error metric |
| **5. Phone/WhatsApp** | Twilio or WhatsApp voice-note input | Optional, later |

**Build only Phase 1 first.** Do not start a phase until the previous one works.

---

## 2. Tech Stack

- **Backend:** Python, FastAPI, SQLAlchemy, Pydantic
- **Database:** SQLite for development → PostgreSQL (Supabase) for deployment
- **Frontend:** React + Vite + Tailwind CSS
- **Charts (Phase 2):** Recharts
- **Voice (Phase 3):** Whisper (or Deepgram) for speech-to-text → LLM for JSON extraction
- **ML (Phase 4):** pandas + Prophet (fallback: moving average)

---

## 3. Overall Flow

```
Form input ─┐
            ├─> Validate ─> Review/Confirm screen ─> FastAPI ─> DB ─> Dashboard ─> ML forecast
Voice input ┘   (voice: STT → LLM → JSON)
```

Voice and forms must produce the **same JSON shape** and hit the **same API endpoints**.

---

## 4. App Screens

1. **Purchases** tab
2. **Sales** tab
3. **Expenses** tab
4. **Suppliers** (setup page)
5. **Entries list** (view / edit / delete all records, with filters by date and type)
6. **Dashboard** (Phase 2)

---

## 5. Input Fields

✅ = required

### 5.1 Suppliers (setup, filled once)
- Name ✅
- Phone
- City / area
- GSTIN
- Usual items (free text)
- Opening balance owed (₹)

### 5.2 Purchases

**Bill header**
- Supplier ✅ (dropdown from suppliers; option to add new)
- Purchase date ✅ (quick buttons: Today / Yesterday / pick date)
- Bill / invoice number
- Payment status ✅ — `paid` / `partial` / `credit`
- Amount paid now (₹) — required if `partial`
- Payment mode — `cash` / `upi` / `bank` / `cheque`
- Transport / delivery charge (₹)
- Notes

**Items (repeatable rows, "+ Add item")**
- Item name ✅
- Category (shirt, saree, kurta, fabric, jeans, other…)
- Quantity ✅
- Unit ✅ — `pieces` / `meters` / `dozen` / `bundle`
- Price per unit (₹) ✅
- Size / colour / brand (optional)
- Discount (₹)
- GST %
- Line total — **auto-calculated, not entered**

Bill total = sum of line totals + transport.

### 5.3 Sales
- Period type ✅ — `daily` / `weekly`
- Date ✅ (for weekly: week start date)
- Total sales (₹) ✅
- Cash received (₹) ✅
- Online / UPI received (₹) ✅
- Card received (₹)
- Credit given to customers (₹)
- Old credit collected (₹)
- Number of bills / customers
- Returns / refunds (₹)
- Notes
- *Optional item-wise sales rows:* item name, quantity sold, price

**Profit is never entered.** It is calculated (see Section 7).

### 5.4 Expenses
- Date ✅
- Category ✅ — `rent` / `salary` / `electricity` / `transport` / `packing` / `tea_snacks` / `repairs` / `other`
- Amount (₹) ✅
- Payment mode
- Paid to
- Recurring (monthly) — yes/no
- Notes

---

## 6. Database Schema

```sql
CREATE TABLE suppliers (
  id              INTEGER PRIMARY KEY,
  name            TEXT NOT NULL UNIQUE,
  phone           TEXT,
  city            TEXT,
  gstin           TEXT,
  usual_items     TEXT,
  opening_balance NUMERIC DEFAULT 0,
  created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE purchases (
  id               INTEGER PRIMARY KEY,
  supplier_id      INTEGER NOT NULL REFERENCES suppliers(id),
  purchase_date    DATE NOT NULL,
  bill_no          TEXT,
  payment_status   TEXT NOT NULL CHECK (payment_status IN ('paid','partial','credit')),
  amount_paid      NUMERIC DEFAULT 0,
  payment_mode     TEXT,
  transport_charge NUMERIC DEFAULT 0,
  notes            TEXT,
  source           TEXT DEFAULT 'form',   -- 'form' | 'voice'
  created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE purchase_items (
  id             INTEGER PRIMARY KEY,
  purchase_id    INTEGER NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
  item_name      TEXT NOT NULL,
  category       TEXT,
  quantity       NUMERIC NOT NULL,
  unit           TEXT NOT NULL,
  price_per_unit NUMERIC NOT NULL,
  size           TEXT,
  colour         TEXT,
  brand          TEXT,
  discount       NUMERIC DEFAULT 0,
  gst_percent    NUMERIC DEFAULT 0
  -- line_total computed in API: (quantity * price_per_unit - discount) * (1 + gst_percent/100)
);

CREATE TABLE sales_entries (
  id               INTEGER PRIMARY KEY,
  period_type      TEXT NOT NULL CHECK (period_type IN ('daily','weekly')),
  entry_date       DATE NOT NULL,
  total_sales      NUMERIC NOT NULL,
  cash_received    NUMERIC NOT NULL,
  online_received  NUMERIC NOT NULL,
  card_received    NUMERIC DEFAULT 0,
  credit_given     NUMERIC DEFAULT 0,
  credit_collected NUMERIC DEFAULT 0,
  num_bills        INTEGER,
  returns_amount   NUMERIC DEFAULT 0,
  notes            TEXT,
  source           TEXT DEFAULT 'form',
  created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE sales_items (            -- optional item-wise sales
  id         INTEGER PRIMARY KEY,
  sales_id   INTEGER NOT NULL REFERENCES sales_entries(id) ON DELETE CASCADE,
  item_name  TEXT NOT NULL,
  quantity   NUMERIC NOT NULL,
  price      NUMERIC
);

CREATE TABLE expenses (
  id           INTEGER PRIMARY KEY,
  expense_date DATE NOT NULL,
  category     TEXT NOT NULL,
  amount       NUMERIC NOT NULL,
  payment_mode TEXT,
  paid_to      TEXT,
  is_recurring BOOLEAN DEFAULT FALSE,
  notes        TEXT,
  source       TEXT DEFAULT 'form',
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

**Validation rules**
- Amounts and quantities ≥ 0
- Dates cannot be in the future
- `cash + online + card` should roughly equal `total_sales − credit_given` → show a warning, not a block
- `amount_paid` ≤ bill total

---

## 7. API Endpoints (Phase 1)

```
GET/POST           /suppliers
GET/PUT/DELETE     /suppliers/{id}

GET/POST           /purchases            (POST body includes items[])
GET/PUT/DELETE     /purchases/{id}

GET/POST           /sales
GET/PUT/DELETE     /sales/{id}

GET/POST           /expenses
GET/PUT/DELETE     /expenses/{id}
```

All list endpoints accept `?from=YYYY-MM-DD&to=YYYY-MM-DD`.

**Phase 2 adds:** `GET /dashboard/summary?period=week|month|year&from=&to=`
**Phase 3 adds:** `POST /voice/parse` → returns JSON draft (not saved)
**Phase 4 adds:** `GET /forecast/next-month`

---

## 8. Dashboard (Phase 2)

**Calculated metrics**
- Gross profit = total sales − cost of purchases in period
- Net profit = gross profit − expenses
- Supplier dues = opening balance + credit purchases − payments made
- Customer dues = credit given − credit collected

**Questions the dashboard must answer**
1. Total sales, purchases, expenses and net profit this week / month / year
2. Sales trend over time (line chart)
3. Cash vs online vs card split (pie / donut)
4. Top suppliers by purchase amount (bar)
5. Top items / categories bought (bar)
6. Price history of an item across suppliers (line)
7. How much I owe each supplier (table)
8. How much customers owe me (single number + trend)
9. Expense breakdown by category (bar / pie)
10. This month vs last month comparison (cards with ↑ ↓ %)

**Filters:** date range, supplier, category.
**Summary text:** short auto-generated paragraph ("This month sales rose 12%, top supplier was …"). Can use an LLM later.

---

## 9. Voice Input (Phase 3)

**Flow:** mic button → audio → STT → LLM extraction → editable review table → user clicks Save → normal API.

**Rules**
- Never save voice data without user confirmation
- Resolve "today", "yesterday", "last Monday" to real dates on the backend
- Match spoken supplier names to existing suppliers (fuzzy match); ask if unsure
- Support mixed English / Hindi / Kannada speech
- Mark `source = 'voice'`

**LLM output shape (purchase example)**
```json
{
  "type": "purchase",
  "supplier_name": "Ravi Traders",
  "purchase_date": "2026-11-28",
  "payment_status": "credit",
  "items": [
    {"item_name": "cotton shirt", "quantity": 50, "unit": "pieces", "price_per_unit": 250},
    {"item_name": "jeans", "quantity": 20, "unit": "pieces", "price_per_unit": 480}
  ],
  "missing_fields": []
}
```
`type` can be `purchase`, `sales` or `expense`. `missing_fields` lists required fields the user didn't say, so the UI can highlight them.

---

## 10. ML Forecast (Phase 4)

- **Target:** next month's **total sales** (item-wise later, only if item-wise sales data exists)
- **Data:** aggregate `sales_entries` to monthly
- **Demo data:** script to generate 18–24 months of realistic synthetic data (festive peaks in Oct–Nov, wedding season, etc.)
- **Model:** Prophet; baseline = 3-month moving average
- **Show:** forecast value, range, and model error (MAPE) vs baseline

---

## 11. Folder Structure

```
business-voice-ledger/
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── database.py
│   │   ├── models.py        # SQLAlchemy
│   │   ├── schemas.py       # Pydantic
│   │   ├── routers/         # suppliers, purchases, sales, expenses
│   │   └── services/        # calculations, later voice + forecast
│   ├── scripts/seed_data.py
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── pages/           # Purchases, Sales, Expenses, Suppliers, Entries, Dashboard
│   │   ├── components/
│   │   └── api/
│   └── package.json
├── PROJECT_SPEC.md
└── README.md
```

---

## 12. Phase 1 Checklist (build this first)

- [ ] FastAPI app with SQLite and all tables from Section 6
- [ ] CRUD endpoints from Section 7 with validation
- [ ] Suppliers page: add / edit / list
- [ ] Purchases tab: header + multiple item rows, live bill total
- [ ] Sales tab
- [ ] Expenses tab
- [ ] Entries list with date filter, edit and delete
- [ ] Seed script with sample suppliers and a few entries
- [ ] README with run instructions

**Out of scope for Phase 1:** voice, dashboard charts, ML, auth, deployment.

---

## 13. Notes for the AI coding agent

- Follow this spec; ask before changing the schema
- Build one phase at a time and keep it runnable after each step
- Keep code simple and readable; no unnecessary libraries
- Currency is INR (₹); dates are `YYYY-MM-DD`
