# Business Voice Ledger

A full-stack bookkeeping, analytics, and sales-forecasting web app for Indian garment & cloth shops — speak entries in Hindi, Kannada, or English instead of writing in paper notebooks.

![Python](https://img.shields.io/badge/Python-3.12-blue?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.165-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![Prophet](https://img.shields.io/badge/Forecast-Prophet-orange)

**Live Demo:** https://business-voice-ledger.vercel.app · **Demo login:** `demo@ledger.app` / `demo1234` *(Render free tier may take ~30–60s to wake on the first request)*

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

## Screenshots

### Mobile app

<table>
  <tr>
    <th>Home</th>
    <th>Voice entry</th>
    <th>Bill scan</th>
    <th>Entries</th>
  </tr>
  <tr>
    <td><img src="docs/screenshots/mobile-home.png" width="200" alt="Mobile Home"></td>
    <td><img src="docs/screenshots/mobile-voice.png" width="200" alt="Mobile Voice"></td>
    <td><img src="docs/screenshots/mobile-scan.png" width="200" alt="Mobile Scan"></td>
    <td><img src="docs/screenshots/mobile-entries.png" width="200" alt="Mobile Entries"></td>
  </tr>
</table>

<table>
  <tr>
    <th>Purchases</th>
    <th>ML forecast</th>
    <th>Login</th>
    <th>More</th>
  </tr>
  <tr>
    <td><img src="docs/screenshots/mobile-purchases.png" width="200" alt="Purchases"></td>
    <td><img src="docs/screenshots/mobile-forecast.png" width="200" alt="Forecast"></td>
    <td><img src="docs/screenshots/mobile-login.png" width="200" alt="Login"></td>
    <td><img src="docs/screenshots/mobile-more.png" width="200" alt="More"></td>
  </tr>
</table>

### Web dashboard

<img src="docs/screenshots/dashboard.png" width="700" alt="Web Dashboard">

---

## Mobile App

- **Capacitor Android App:** Wraps the React frontend with native microphone (`@capacitor/app`, `@capacitor/keyboard`) and rear camera (`@capacitor/camera`) support.
- **Mobile-First UI:** Bottom tab bar with `[+]` quick actions (`Speak`, `Scan bill`, `Purchase`, `Sale`, `Expense`), full-screen keyboard-aware form sheets, pull-to-refresh, and Indian compact currency formatting (`₹7.9L`).
- **Performance & Caching:** TanStack Query caching across screens, plus route-level `React.lazy` splitting and Vite `manualChunks` (reducing the main JS bundle from ~1 MB to 35 KB).
- **Download:** [Download Android APK](https://github.com/vivek-kumar-P/business-voice-ledger/releases/download/v1.0.0/app-release.apk)

---

## Demo Video

- **Watch the walkthrough:** [Demo Video (coming soon)](#)

---

## Architecture

```mermaid
flowchart LR
    U["React + Vite Frontend\n(Auth, Forms, Recharts, Mic, Camera)"] -->|"JWT Bearer"| API["FastAPI Backend\n(Auth, CRUD, Dashboard)"]
    API --> DB[("SQLite (dev) /\nPostgreSQL (prod)")]

    U -->|"Audio (webm/wav)"| W["Groq Whisper\n(whisper-large-v3-turbo)"]
    W -->|"Transcript"| D["DeepSeek LLM\n(JSON Extraction)"]
    D -->|"Draft + missing_fields"| U
    U -->|"User Review & Save"| API

    U -->|"Photo (jpg/png/webp)"| G["Gemini Flash\n(Vision + JSON Extraction)"]
    G -->|"Draft + doc_type"| U

    API -->|"90+ days sales"| P["Prophet Forecast\n(+ IN Holidays)"]
```

---

## Voice Pipeline

1. **Transcribe:** Browser `MediaRecorder` audio is sent to `POST /voice/parse-audio` and transcribed with Groq Whisper (`whisper-large-v3-turbo`), biased with the user's supplier names and garment terms.
2. **Extract & Romanize:** DeepSeek (`deepseek-chat`) converts spoken Hindi/Kannada/English into structured JSON and transliterates Devanagari/Kannada text (e.g., `"रवी भाई"` → `"Ravi Bhai"`) into Roman script.
3. **Deterministic Python Checks:** Python resolves relative dates (`"kal"`, `"कल"`, `"ನಿನ್ನೆ"`, `"3 din pehle"`, `"25th"`) against server `today`, fuzzy-matches suppliers per user, computes `missing_fields` via Pydantic, and returns a draft.
4. **Human-in-the-Loop:** Nothing is saved automatically — the user reviews/edits the pre-filled form and clicks **Save**.

---

## Bill Scanning

1. **Capture:** The green camera FAB (or the "Scan bill" sidebar link) opens a file picker — on mobile it defaults to the rear camera; on desktop it opens a file browser. JPEG / PNG / WebP up to 8 MB are accepted.
2. **Resize & Send:** The backend (Pillow) resizes the image to ≤ 1 600 px on the longest side and sends it to `POST /scan/parse-image`, which calls **Gemini Flash** (`gemini-3.7-flash`, configurable via `GEMINI_MODEL`).
3. **Extraction:** Gemini reads printed and handwritten text — including Hindi and Kannada — returning all fields in Roman script: line items (item, qty, unit, rate, amount), supplier/shop name, bill number, date, GST, discount, transport, and total.
4. **Context-Based Classification:** The user's own shop name is passed in the prompt. If the bill is from another shop → `purchase_bill`; if issued by the user's own shop → `sales`; standalone receipts → `expense`. The reason is noted in a confidence note.
5. **Reused Review Flow:** The extracted draft goes through the identical Python checks as voice — date resolution, supplier fuzzy matching (new/suggestions), category inference, Pydantic validation, `missing_fields`, and `confidence_notes`.
6. **Cross-Check:** If the sum of line items differs from the printed total, a prominent orange warning shows both numbers in the review modal.
7. **Human-in-the-Loop:** The same review modal used for voice shows the photo next to the form (side-by-side on desktop, collapsible on mobile) with tap-to-zoom. Nothing is saved until the user clicks **Save**.
8. **Reliability:** A hard 60 s timeout returns HTTP 504 with a friendly message; on 503 / 429 from Gemini the backend retries once with `GEMINI_FALLBACK_MODEL` (`gemini-3.5-flash`). Blurry or non-bill images return `doc_type: "unclear"` with a "Retake" prompt instead of an error.

> **Why a vision LLM instead of a CNN?**
> Training a CNN for bill OCR would require thousands of annotated bill images per layout. Indian garment-shop bills have no standard format — laser-printed, inkjet, hand-stamped, or fully handwritten — in four scripts (Devanagari, Kannada, Roman, and mixed). Gemini Flash handles all of these in one inference call, needs zero labeled training data, extracts structured JSON (including multilingual transliteration) in a single step, and generalises to any new bill layout without retraining.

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
| **Frontend** | React 18, Vite 6, Tailwind CSS v4, React Router v6, TanStack Query, Recharts (code-split) |
| **Mobile** | Capacitor 7 (Android), native mic & camera |
| **Voice AI** | Groq Whisper (`whisper-large-v3-turbo`), DeepSeek (`deepseek-chat`) |
| **Bill Scanning** | Gemini Flash (`gemini-3.7-flash`, `google-genai`), Pillow (resize + EXIF) |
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

# Copy .env.example to .env and add DEEPSEEK_API_KEY, GROQ_API_KEY, JWT_SECRET,
# GEMINI_API_KEY (for bill scanning), and optionally GEMINI_MODEL / GEMINI_FALLBACK_MODEL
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

## Deployment

- **Frontend:** [Vercel](https://vercel.com) (`frontend/` root, Vite build, SPA rewrites in `frontend/vercel.json`, `VITE_API_URL` pointing to Render).
- **Backend:** [Render](https://render.com) (`backend/` root via `render.yaml`, `alembic upgrade head && uvicorn app.main:app`, `/health` check, CORS via `FRONTEND_URL`).
- **Database:** [Neon](https://neon.tech) PostgreSQL (Singapore region), managed with Alembic migrations (`backend/alembic/`).
- **Cold-start note:** Render's free tier spins down after inactivity; the first request can take up to a minute to wake the server, so `/login` shows *"Waking up the server, this can take up to a minute…"* if a request takes more than 3 seconds.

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
│   │   ├── routers/             # auth, suppliers, purchases, sales, expenses, dashboard, voice, forecast, scan
│   │   └── services/            # auth, calculations, dashboard, voice, forecast, scan
│   ├── scripts/seed_data.py     # 24-month seasonal seed + demo user
│   ├── tests/                   # pytest suite (23 tests, in-memory SQLite)
│   ├── .env.example
│   ├── requirements.txt
│   └── requirements-dev.txt
├── frontend/
│   ├── android/                 # Capacitor Android project
│   └── src/
│       ├── api/client.js        # Fetch wrapper with Bearer JWT & 401 handler
│       ├── context/AuthContext.jsx
│       ├── queryClient.js       # TanStack Query client
│       ├── queryKeys.js         # Query key factory
│       ├── components/          # Layout, VoiceAssistant, ScanAssistant, ForecastWidget, Mobile* & forms
│       └── pages/               # Login, Register, Dashboard, Entries, Suppliers, Purchases, Sales, Expenses, Insights, Forecast, More
├── docs/screenshots/
├── CHECKLIST.md
├── PROGRESS.md
└── README.md
```

---

## Roadmap

- **Phase 7 — Bill Scanning:** ✅ Done — Gemini Flash vision, same review flow as voice, context-based purchase/sales detection, 60 s timeout + fallback model.
- **Phase 8 — Deployment:** ✅ Done — Neon PostgreSQL + Alembic, Render backend (`business-voice-ledger-api.onrender.com`), Vercel frontend, live-tested on laptop & phone.
- **Phase 9 — Android App:** ✅ Done — Capacitor 7 Android build, native mic/camera permissions, app icon & splash screen, tested on phone.
- **Phase 10 — Mobile UI & Performance:** ✅ Done — Mobile-first screens, full-screen form sheets, TanStack Query caching, route & vendor code splitting.
- **Phase 11 — WhatsApp Voice Input:** Next — Send voice notes directly from WhatsApp to log entries (Twilio or Cloud API).

---

## Author

**Vivek** — [GitHub](https://github.com/vivek-kumar-P) · [LinkedIn](https://www.linkedin.com/in/vivekkumar-p)
