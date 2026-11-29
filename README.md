# Business Voice Ledger

A bookkeeping app for small garment and cloth shops to log supplier purchases, daily/weekly sales, and expenses — via forms today, voice input in Phase 3.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Backend | Python 3.12, FastAPI, SQLAlchemy, Pydantic |
| Database | SQLite (dev) → PostgreSQL/Supabase (production) |
| Frontend | React 18, Vite 6, Tailwind CSS v4, React Router v6 |
| Charts (Phase 2) | Recharts (not yet installed) |
| Voice (Phase 3) | Whisper / Deepgram + Gemini |
| ML (Phase 4) | pandas + Prophet |

---

## Folder Structure

```
business-voice-ledger/
├── backend/
│   ├── app/
│   │   ├── main.py          # FastAPI app + CORS + router registration
│   │   ├── database.py      # SQLite engine, SessionLocal, get_db
│   │   ├── models.py        # SQLAlchemy models (6 tables)
│   │   ├── schemas.py       # Pydantic schemas (create / update / response)
│   │   ├── routers/         # suppliers, purchases, sales, expenses
│   │   └── services/
│   │       └── calculations.py  # line totals, bill totals, payment rules, warnings
│   ├── scripts/
│   │   └── seed_data.py     # Reset DB and insert realistic sample data
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── api/client.js    # Fetch wrapper + suppliersApi, purchasesApi, salesApi, expensesApi
│   │   ├── components/      # Layout, DateQuickPicker, AlertBanner, Edit*Modal
│   │   ├── pages/           # Purchases, Sales, Expenses, Suppliers, Entries
│   │   └── utils/format.js  # formatINR, getTodayStr, getYesterdayStr
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
├── AGENT_RULES.md
├── CHECKLIST.md
├── PROGRESS.md
├── ERROR_LOG.md
└── README.md
```

---

## Setup & Run (Windows PowerShell)

### 1. Backend

```powershell
cd E:\business-voice-ledger\backend

# Create and activate virtual environment
python -m venv venv
.\venv\Scripts\Activate.ps1
# If blocked: Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned

# Install dependencies
pip install -r requirements.txt

# (Optional) Reset and seed the database with sample data
python scripts\seed_data.py --reset

# Start the API server  →  http://127.0.0.1:8000
uvicorn app.main:app --reload
```

Swagger UI: **http://127.0.0.1:8000/docs**

### 2. Frontend

Open a **second** PowerShell window:

```powershell
cd E:\business-voice-ledger\frontend

# Install npm packages (first time only)
npm install

# Start the dev server  →  http://localhost:5173
npm run dev
```

Both servers must be running at the same time.

---

## Database

SQLite file is created automatically at `backend/ledger.db` on first run. It is in `.gitignore` and never committed.

To reset and re-seed:
```powershell
cd E:\business-voice-ledger\backend
.\venv\Scripts\Activate.ps1
python scripts\seed_data.py --reset
```

---

## API Endpoints (Phase 1)

| Method | Path | Description |
|---|---|---|
| GET / POST | `/suppliers` | List / create suppliers |
| GET / PUT / DELETE | `/suppliers/{id}` | Get / update / delete supplier |
| GET / POST | `/purchases` | List / create purchases (with items[]) |
| GET / PUT / DELETE | `/purchases/{id}` | Get / update / delete purchase |
| GET / POST | `/sales` | List / create sales entries |
| GET / PUT / DELETE | `/sales/{id}` | Get / update / delete sales entry |
| GET / POST | `/expenses` | List / create expenses |
| GET / PUT / DELETE | `/expenses/{id}` | Get / update / delete expense |

All list endpoints accept `?from=YYYY-MM-DD&to=YYYY-MM-DD`.

---

## Current Status

**Phase 1 — Forms + DB ✅ Complete**

All data entry, validation, and CRUD working:
- 5 pages: Purchases, Sales, Expenses, Suppliers, Entries
- Backend: FastAPI + SQLite, all models and endpoints validated
- Frontend: React + Vite + Tailwind CSS, fully connected to the API

**Next phases:**

| Phase | Goal |
|---|---|
| **2. Dashboard** | Charts, supplier dues, profit summary, date-range filters |
| **3. Voice Input** | Mic button → Whisper STT → Gemini extraction → review form → save |
| **4. ML Forecast** | Prophet model, next-month sales prediction on the dashboard |
| **5. Phone / WhatsApp** | Twilio / WhatsApp voice-note input (optional) |
