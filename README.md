# Business Voice Ledger

A full-stack bookkeeping, analytics, and sales-forecasting web app for Indian garment & cloth shops — speak entries in Hindi, Kannada, or English instead of writing in paper notebooks.

![Python](https://img.shields.io/badge/Python-3.12-blue?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.165-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![Prophet](https://img.shields.io/badge/Forecast-Prophet-orange)

---

## The Problem

Small cloth and garment traders track supplier bills, daily cash/UPI sales, credit (*udhaar*), and shop expenses in physical notebooks. At the end of the month, they have no clear view of net profit, pending supplier dues, item price trends, or next month's expected demand.

---

## Key Features

- **Multilingual Voice & Text Entry** — Record purchases, sales, and expenses by speaking or typing in Hindi, Kannada, English, Hinglish, or Kanglish, with an editable review modal before saving.
- **Multi-Item Purchases & Dues** — Track line items (quantity, unit, discount, GST), transport charges, paid/partial/credit status, and per-supplier pending balances.
- **Analytics Dashboard** — Period-over-period KPI cards, sales trends, payment split, top suppliers/items, expense breakdown, rule-based insights, and item price history.
- **ML Sales Forecast** — Next-month daily & total sales prediction with confidence bounds and 2-month holdout backtesting.
- **Multi-User Auth & Isolation** — `bcrypt` + JWT authentication with strict per-user data isolation across all endpoints and a 1-click demo login.

---

## Screenshots

| Dashboard | Voice Entry |
|---|---|
| ![Dashboard](docs/screenshots/dashboard.png) | ![Voice Entry](docs/screenshots/voice.png) |

| Purchases | ML Forecast | Login |
|---|---|---|
| ![Purchases](docs/screenshots/purchases.png) | ![Forecast](docs/screenshots/forecast.png) | ![Login](docs/screenshots/login.png) |

---

## Demo Video

- **Watch the walkthrough:** [Demo Video (coming soon)](#)

---

## Architecture

```mermaid
flowchart LR
    U["React + Vite Frontend\n(Auth, Forms, Recharts, Mic)"] -->|"JWT Bearer"| API["FastAPI Backend\n(Auth, CRUD, Dashboard)"]
    API --> DB[("SQLite (dev) /\nPostgreSQL (prod)")]

    U -->|"Audio (webm/wav)"| W["Groq Whisper\n(whisper-large-v3-turbo)"]
    W -->|"Transcript"| D["DeepSeek LLM\n(JSON Extraction)"]
    D -->|"Draft + missing_fields"| U
    U -->|"User Review & Save"| API

    API -->|"90+ days sales"| P["Prophet Forecast\n(+ IN Holidays)"]
```

---

## Voice Pipeline

1. **Transcribe:** Browser `MediaRecorder` audio is sent to `POST /voice/parse-audio` and transcribed with Groq Whisper (`whisper-large-v3-turbo`), biased with the user's supplier names and garment terms.
2. **Extract & Romanize:** DeepSeek (`deepseek-chat`) converts spoken Hindi/Kannada/English into structured JSON and transliterates Devanagari/Kannada text (e.g., `"रवी भाई"` → `"Ravi Bhai"`) into Roman script.
3. **Deterministic Python Checks:** Python resolves relative dates (`"kal"`, `"कल"`, `"ನಿನ್ನೆ"`, `"3 din pehle"`, `"25th"`) against server `today`, fuzzy-matches suppliers per user, computes `missing_fields` via Pydantic, and returns a draft.
4. **Human-in-the-Loop:** Nothing is saved automatically — the user reviews/edits the pre-filled form and clicks **Save**.

---

## ML Sales Forecast

- **Approach:** Aggregates daily sales (requiring ≥ 90 days), holds out the last 2 full calendar months for backtesting, and fits Prophet with weekly + yearly seasonality and Indian holidays (`IN`). Falls back to a 3-month daily average baseline if Prophet fails, and returns `insufficient_data` when history is under 90 days. Results are cached per user and invalidated on sales mutations.
- **Backtest Comparison (2-month holdout on 24-month seeded data):**

| Model | Holdout MAPE |
|---|---|
| **Prophet** (weekly + yearly + IN holidays) | **2.97%** |
| **Seasonal Naive** (same month last year, YoY-scaled) | **5.09%** |
| **3-Month Moving Average** (baseline) | **29.86%** |

> **Honest note:** The 24-month dataset is synthetically generated with modeled Diwali, wedding-season, and monsoon patterns, so real-world shop forecast error will be higher.

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Backend** | Python 3.12, FastAPI, SQLAlchemy, Pydantic, bcrypt, PyJWT |
| **Database** | SQLite (dev), PostgreSQL (production target) |
| **Frontend** | React 18, Vite 6, Tailwind CSS v4, React Router v6, Recharts |
| **Voice AI** | Groq Whisper (`whisper-large-v3-turbo`), DeepSeek (`deepseek-chat`) |
| **ML Forecast** | pandas, Prophet |
| **Testing** | pytest, FastAPI `TestClient` (in-memory SQLite, mocked LLM) |

---

## Run Locally (Windows PowerShell)

### 1. Backend & Seed Data

```powershell
cd E:\business-voice-ledger\backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt

# Copy .env.example to .env and add DEEPSEEK_API_KEY, GROQ_API_KEY, JWT_SECRET
copy .env.example .env

# Reset DB and seed 24 months of data under the demo account
python scripts\seed_data.py --reset --months 24

# Start API server -> http://127.0.0.1:8000/docs
uvicorn app.main:app --reload
```

### 2. Frontend

Open a second PowerShell window:

```powershell
cd E:\business-voice-ledger\frontend
npm install
npm run dev
# -> http://localhost:5173
```

**Demo login:** `demo@ledger.app` / `demo1234` (or click **Try demo account** on `/login`).

### 3. Run Tests

```powershell
cd E:\business-voice-ledger\backend
.\venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
pytest
```

---

## Project Structure

```text
business-voice-ledger/
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI app, CORS, OAuth2 /docs config
│   │   ├── database.py          # SQLAlchemy engine & session
│   │   ├── models.py            # User, Supplier, Purchase, SalesEntry, Expense
│   │   ├── schemas.py           # Pydantic validation schemas
│   │   ├── routers/             # auth, suppliers, purchases, sales, expenses, dashboard, voice, forecast
│   │   └── services/            # auth, calculations, dashboard, voice, forecast
│   ├── scripts/seed_data.py     # 24-month seasonal seed + demo user
│   ├── tests/                   # pytest suite (16 tests, in-memory SQLite)
│   ├── .env.example
│   ├── requirements.txt
│   └── requirements-dev.txt
├── frontend/
│   └── src/
│       ├── api/client.js        # Fetch wrapper with Bearer JWT & 401 handler
│       ├── context/AuthContext.jsx
│       ├── components/          # Layout, ProtectedRoute, VoiceAssistant, ForecastWidget, forms/modals
│       └── pages/               # Login, Register, Dashboard, Purchases, Sales, Expenses, Suppliers, Entries
├── docs/screenshots/
├── CHECKLIST.md
├── PROGRESS.md
└── README.md
```

---

## Roadmap

- **Phase 7 — Deployment:** PostgreSQL migration, HTTPS, and live hosted demo link.
- **Phase 8 — WhatsApp / Twilio Voice Input:** Send voice notes directly from WhatsApp to log entries.

---

## Author

**Vivek** — [GitHub](https://github.com/vivek-kumar-P) · [LinkedIn](https://www.linkedin.com/in/vivekkumar-p)
