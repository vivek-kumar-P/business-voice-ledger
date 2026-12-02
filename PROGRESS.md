# Progress Log

<!--
Format per entry:
## Phase X — YYYY-MM-DD
- **What was built:** ...
- **Key files created/changed:** ...
- **How to run/test:** ...

Update ONLY when a full phase is successfully completed and tested. Never after individual steps or runs.
-->

## Phase 1 — 2026-11-29

- **What was built:** Full data-entry layer for a garment-shop bookkeeping app — backend API + database models, Pydantic validation, seed data, and a React frontend with five working pages (Purchases, Sales, Expenses, Suppliers, Entries).
- **Key files created/changed:**
  - `backend/app/models.py` — 6 SQLAlchemy models: `Supplier`, `Purchase`, `PurchaseItem`, `SalesEntry`, `SalesItem`, `Expense`
  - `backend/app/schemas.py` — Pydantic Create/Update/Response schemas with validation (no negatives, no future dates, `amount_paid ≤ bill_total`, partial requires `amount_paid`)
  - `backend/app/services/calculations.py` — `compute_line_total`, `compute_bill_total`, `validate_and_resolve_payment`, `compute_sales_warning`, `apply_date_range`
  - `backend/app/routers/` — `suppliers.py`, `purchases.py`, `sales.py`, `expenses.py` (full CRUD, `?from=&to=` filters)
  - `backend/app/main.py` — FastAPI app with CORS for `localhost:5173`
  - `backend/scripts/seed_data.py` — `--reset` flag, 5 suppliers, 7 purchases, 14 sales entries, 7 expenses
  - `frontend/src/api/client.js` — fetch wrapper + `suppliersApi`, `purchasesApi`, `salesApi`, `expensesApi`
  - `frontend/src/pages/` — `Purchases.jsx`, `Sales.jsx`, `Expenses.jsx`, `Suppliers.jsx`, `Entries.jsx`
  - `frontend/src/components/` — `Layout.jsx`, `DateQuickPicker.jsx`, `AlertBanner.jsx`, `EditPurchaseModal.jsx`, `EditSalesModal.jsx`, `EditExpenseModal.jsx`
  - `frontend/src/utils/format.js` — `formatINR`, `getTodayStr`, `getYesterdayStr`
  - `README.md`, `AGENT_RULES.md`, `CHECKLIST.md`, `PROGRESS.md`, `ERROR_LOG.md`, `.gitignore`
- **How to run/test:**
  ```powershell
  # Terminal 1 — backend
  cd E:\business-voice-ledger\backend
  .\venv\Scripts\Activate.ps1
  python scripts\seed_data.py --reset   # optional: reset + seed
  uvicorn app.main:app --reload         # http://127.0.0.1:8000/docs

  # Terminal 2 — frontend
  cd E:\business-voice-ledger\frontend
  npm run dev                           # http://localhost:5173
  ```

## Phase 2 — 2026-11-29

- **What was built:** Full analytics dashboard — 6-month realistic seed generator, 10 read-only `/dashboard/*` API endpoints, and an interactive React + Recharts dashboard with period/supplier/category filters, period-over-period KPI comparisons, rule-based insights, 6 charts/tables, and item price history.
- **Key files created/changed:**
  - `backend/scripts/seed_data.py` — added `--months N` flag generating daily sales (weekday/weekend + Oct–Nov festive bump), 3–5 monthly purchase bills across all 5 suppliers, and recurring + random expenses
  - `backend/app/services/dashboard.py` — calculations for summary, period comparison, sales trend (`day`/`week`/`month`), top suppliers, top items & categories, cumulative supplier dues, expense breakdown, item price history, item names, and rule-based insights
  - `backend/app/routers/dashboard.py` — `GET /dashboard/{summary,compare,sales-trend,top-suppliers,top-items,supplier-dues,expense-breakdown,item-names,item-price-history,insights}` with optional `from`, `to`, `supplier_id`, `category` filters
  - `backend/app/main.py` — registered `dashboard.router`
  - `frontend/package.json` — added `recharts`
  - `frontend/src/api/client.js` — added `dashboardApi`
  - `frontend/src/pages/Dashboard.jsx` — period selector, supplier/category filters, "This period at a glance" insights card, 5 KPI cards with `↑/↓ %` comparison, Sales Trend line chart, Payment Split donut, Top Suppliers & Top Categories bar charts, Expense Breakdown donut, Supplier Dues table, and searchable Item Price History line chart
  - `frontend/src/components/Layout.jsx` & `frontend/src/App.jsx` — added `Dashboard` at top of sidebar and redirected `/` to `/dashboard`
- **How to run/test:**
  ```powershell
  # Terminal 1 — backend (with 6-month seed)
  cd E:\business-voice-ledger\backend
  .\venv\Scripts\Activate.ps1
  python scripts\seed_data.py --reset --months 6
  uvicorn app.main:app --reload         # http://127.0.0.1:8000/docs

  # Terminal 2 — frontend
  cd E:\business-voice-ledger\frontend
  npm run dev                           # http://localhost:5173
  ```

## Phase 3 — 2026-11-29

- **What was built:** End-to-end multilingual voice & text entry pipeline — Groq Whisper audio transcription (`whisper-large-v3-turbo`), DeepSeek JSON extraction (`deepseek-chat`) supporting English/Hindi/Kannada (including Devanagari/Kannada scripts, Indian numbers, relative dates, payment fractions, and fuzzy supplier matching), and a mobile-friendly Voice UI with floating mic, editable transcript/re-parse, "Type instead", and shared review forms.
- **Key files created/changed:**
  - `backend/requirements.txt` — added `openai`, `python-dotenv`, `python-multipart`
  - `backend/app/schemas.py` — added `VoiceParseRequest`
  - `backend/app/services/voice.py` — `transcribe_audio`, `parse_voice_text`, `resolve_date_phrase`, `match_supplier`, Pydantic draft validation
  - `backend/app/routers/voice.py` & `backend/app/main.py` — `POST /voice/parse`, `POST /voice/transcribe`, `POST /voice/parse-audio`
  - `backend/scripts/voice_samples.md` — 8 multilingual test sentences across purchase, sales, and expense
  - `frontend/src/api/client.js` — added `voiceApi` (`parse`, `parseAudio`) and `FormData` handling
  - `frontend/src/components/PurchaseForm.jsx`, `SalesForm.jsx`, `ExpenseForm.jsx` — reusable forms with `missing_fields` highlights and inline new-supplier creation
  - `frontend/src/pages/Purchases.jsx`, `Sales.jsx`, `Expenses.jsx` — refactored to use shared form components
  - `frontend/src/components/VoiceAssistant.jsx` & `Layout.jsx` — floating mic button (60s auto-stop), sidebar "Voice entry" trigger, review modal, and success banner
- **How to run/test:**
  ```powershell
  # Terminal 1 — backend (requires DEEPSEEK_API_KEY and GROQ_API_KEY in backend/.env)
  cd E:\business-voice-ledger\backend
  .\venv\Scripts\Activate.ps1
  uvicorn app.main:app --reload         # http://127.0.0.1:8000/docs

  # Terminal 2 — frontend
  cd E:\business-voice-ledger\frontend
  npm run dev                           # http://localhost:5173
  ```

## Phase 4 — 2026-11-29

- **What was built:** Next-month sales forecasting pipeline and Dashboard widget — 24-month seasonal seed data (Diwali, wedding season, monsoon dip, weekly patterns), Prophet (weekly + yearly seasonality + Indian holidays) with 3-month daily average baseline and YoY-scaled seasonal naive models, 2-month holdout backtesting (MAPE), in-memory caching with automatic invalidation on sales mutations, and a responsive Recharts forecast card on the Dashboard.
- **Key files created/changed:**
  - `backend/requirements.txt` — added `pandas`, `prophet`
  - `backend/scripts/seed_data.py` — added `_seasonal_multiplier` (Diwali Oct–Nov peak, wedding season Nov–Feb & Apr–May, monsoon dip Jul–Aug) and daily noise; seeded 24 months
  - `backend/app/services/forecast.py` — daily sales prep, Prophet / baseline / seasonal naive models, 2-month holdout MAPE backtest, `< 90` days guard, in-memory cache + invalidation
  - `backend/app/routers/forecast.py`, `backend/app/routers/sales.py`, `backend/app/main.py` — `GET /forecast/next-month`, `POST /forecast/retrain`, cache invalidation on sales create/update/delete
  - `frontend/src/api/client.js` — added `forecastApi` (`nextMonth`, `retrain`)
  - `frontend/src/components/ForecastWidget.jsx` & `frontend/src/pages/Dashboard.jsx` — "Next month forecast" card with predicted total/range, YoY & current-month % comparisons, model accuracy MAPE table, 90-day actuals + forecast band chart, Retrain button, and `insufficient_data` state
- **How to run/test:**
  ```powershell
  # Terminal 1 — backend (with 24-month seed)
  cd E:\business-voice-ledger\backend
  .\venv\Scripts\Activate.ps1
  python scripts\seed_data.py --reset --months 24
  uvicorn app.main:app --reload         # http://127.0.0.1:8000/docs

  # Terminal 2 — frontend
  cd E:\business-voice-ledger\frontend
  npm run dev                           # http://localhost:5173/dashboard
  ```

## Phase 5 — 2026-11-29

- **What was built:** Full login/auth layer with per-user data isolation — bcrypt password hashing, PyJWT tokens (7-day expiry), three auth endpoints, `get_current_user` dependency protecting all routes, per-user DB scoping across every table, and a React auth UI with login/register pages, protected routes, and a "Try demo account" shortcut.
- **Key files created/changed:**
  - `backend/app/models.py` — added `User` model; `user_id` FK + index on `Supplier`, `Purchase`, `SalesEntry`, `Expense`; supplier name unique per user (not globally)
  - `backend/app/schemas.py` — added `UserRegister`, `UserLogin`, `UserResponse`, `TokenResponse`
  - `backend/app/services/auth.py` — NEW: `hash_password`, `verify_password`, `create_access_token`, `get_current_user` dependency
  - `backend/app/routers/auth.py` — NEW: `POST /auth/register`, `POST /auth/login` (JSON + OAuth2 form), `GET /auth/me`
  - `backend/app/routers/suppliers.py`, `purchases.py`, `sales.py`, `expenses.py`, `dashboard.py`, `voice.py`, `forecast.py` — all endpoints protected with `get_current_user`; every query filtered by `user_id`; 404 (not 403) for other users' records
  - `backend/app/services/dashboard.py` — all 8 service functions accept and filter by `user_id`
  - `backend/app/services/voice.py` — supplier matching and Whisper prompt scoped per user
  - `backend/app/services/forecast.py` — forecast cache changed from single global to `dict[int, dict]` keyed by `user_id`
  - `backend/app/main.py` — registered `auth` router; custom OpenAPI schema injects OAuth2 password-flow for `/docs` Authorize button
  - `backend/scripts/seed_data.py` — creates demo user (`demo@ledger.app / demo1234`, shop "Sri Lakshmi Textiles") and seeds all 24-month data under that user; supports `--user EMAIL` flag
  - `frontend/src/context/AuthContext.jsx` — NEW: `AuthProvider`, `useAuth` hook, `login`/`register`/`logout`/`expireSession`, localStorage persistence, cross-tab sync
  - `frontend/src/api/client.js` — attaches `Authorization: Bearer <token>` to every request (JSON + FormData); global 401 handler calls `expireSession` → redirects to `/login`
  - `frontend/src/pages/Login.jsx` — NEW: centered card, email/password form, "Try demo account" button, session-expired banner, frontend validation
  - `frontend/src/pages/Register.jsx` — NEW: 5-field form with inline field errors and backend error display, mobile-friendly
  - `frontend/src/components/ProtectedRoute.jsx` — NEW: `ProtectedRoute` (unauthenticated → `/login`) + `PublicOnlyRoute` (authenticated → `/dashboard`)
  - `frontend/src/App.jsx` — all app routes wrapped in `ProtectedRoute`; `/login` and `/register` in `PublicOnlyRoute`; 401 handler wired via `useEffect`
  - `frontend/src/main.jsx` — wrapped in `<AuthProvider>`
  - `frontend/src/components/Layout.jsx` — shows shop name + user name in sidebar; Logout button clears auth and navigates to `/login`
- **How to run/test:**
  ```powershell
  # Terminal 1 — backend
  cd E:\business-voice-ledger\backend
  .\venv\Scripts\Activate.ps1
  python scripts\seed_data.py --reset --months 24   # creates demo user
  uvicorn app.main:app --reload                      # http://127.0.0.1:8000/docs

  # Terminal 2 — frontend
  cd E:\business-voice-ledger\frontend
  npm run dev                                        # http://localhost:5173
  ```
  - Demo login: `demo@ledger.app / demo1234` (or use the "Try demo account" button)
  - Register a new account at `/register`
  - Unauthenticated users are redirected to `/login`; logged-in users visiting `/login` go to `/dashboard`
  - User isolation: User B cannot see, edit, or delete User A's data (returns 404)

## Phase 7 � 2026-11-30

- **What was built:** Bill scanning � point your phone camera at any supplier bill, receipt, or daily cash summary and the app reads it (printed or handwritten, Hindi/Kannada/English) and pre-fills the same review form used by voice entry.
  - **Step 1 � Backend** (`POST /scan/parse-image`): Pillow resizes the upload (<=1600 px); Gemini Flash (`gemini-3.7-flash`) extracts all line items, supplier name, bill number, date, GST, discount, transport, and total and returns structured JSON in one inference call. The user's shop name is included in the prompt so the model can distinguish purchase bills from the user's own sales slips. All post-extraction logic (date resolution, supplier fuzzy match, Pydantic validation, `missing_fields`, `confidence_notes`) is reused from the voice service via the shared `build_draft_from_extracted()` helper. A line-item cross-check compares the sum of items to the printed total and surfaces any mismatch as a prominent warning. Hard 60 s timeout -> HTTP 504; 503/429 retries once with `GEMINI_FALLBACK_MODEL` (`gemini-3.5-flash`). Unclear/blurry images return `doc_type: "unclear"` with a friendly retake prompt.
  - **Step 2 � Frontend** (`ScanAssistant.jsx`): Green camera FAB next to the mic FAB on every page, plus a "Scan bill" sidebar link. File input uses `capture="environment"` for rear camera on mobile; desktop opens file picker. After upload: photo preview -> "Reading bill..." spinner -> same review modal as voice (type switcher, pre-filled form, red missing fields, yellow notes, orange total-mismatch warning). Photo shown side-by-side with the form on desktop (collapsible on mobile) with tap-to-zoom lightbox. Retake / Choose Another / Save / Cancel buttons. Friendly messages for 504 timeouts, unclear images, and API errors.

- **Key files created/changed:**
  - `backend/app/services/scan.py` � NEW: Gemini vision call, image prep, Title Case normalisation, cross-check, fallback model, timeout
  - `backend/app/routers/scan.py` � NEW: POST /scan/parse-image, auth-protected
  - `backend/app/services/voice.py` � extracted `build_draft_from_extracted(raw, db, user_id, source)` as shared helper
  - `backend/app/schemas.py` � source Literals updated to Literal["form", "voice", "scan"]
  - `backend/app/main.py` � registers scan router
  - `frontend/src/components/ScanAssistant.jsx` � NEW: full camera/scan UI
  - `frontend/src/components/Layout.jsx` � added camera FAB + sidebar link + ScanAssistant mount
  - `frontend/src/api/client.js` � added `scanApi.parseImage(file)`
  - `backend/tests/test_scan.py` � NEW: 5 pytest tests (Gemini mocked; covers auth, wrong type, oversize, purchase bill with resize + cross-check, unclear image, jfif, 504 timeout)
  - `backend/.env.example` � added GEMINI_API_KEY, GEMINI_MODEL, GEMINI_FALLBACK_MODEL
  - `backend/requirements.txt` � added google-genai, pillow

- **How to run/test:**
  ```powershell
  # Backend
  cd E:\business-voice-ledger\backend
  .\venv\Scripts\Activate.ps1
  uvicorn app.main:app --reload   # http://127.0.0.1:8000/docs

  # Open /docs -> POST /scan/parse-image -> Authorize -> upload any bill photo
  # Or use the camera FAB in the running frontend (http://localhost:5173)

  # Automated tests (22 tests, Gemini mocked)
  pytest                          # 22 passed
  ```
  - Real scan on `backend/tests/samples/2.jpg` returned `purchase_bill` in ~8.9 s with correct line items, supplier name (Title Case), and cross-check note.

## Phase 8 � 2026-11-30

- **What was built:** Full cloud deployment across Neon Postgres, Render, and Vercel with HTTPS, Alembic migrations, production CORS, and cold-start UX.
  - **Step 1 � Postgres & Alembic:** Added `postgres://` -> `postgresql+psycopg2://` URL normalization and `pool_pre_ping=True` in `backend/app/database.py`. Added `GET /health` and `FRONTEND_URL` CORS origin in `backend/app/main.py`. Initialized Alembic (`backend/alembic/`) with initial schema migration adjusted for Postgres defaults, migrated Neon (Singapore), and seeded 24 months of demo data.
  - **Step 2 � Render Backend:** Created `render.yaml` (free Python 3.12.10 web service, `rootDir: backend`, `alembic upgrade head && uvicorn`, `healthCheckPath: /health`). Pinned production packages in `backend/requirements.txt`; skipped `Base.metadata.create_all` on Postgres; added 45 s timeout and `MemoryError`/`TimeoutError` baseline fallback in `backend/app/services/forecast.py`. Live at `https://business-voice-ledger-api.onrender.com`.
  - **Step 3 � Vercel Frontend:** Updated `frontend/src/api/client.js` and `frontend/src/context/AuthContext.jsx` to use `VITE_API_URL` (fallback `http://127.0.0.1:8000`). Added `frontend/.env.example` and `frontend/vercel.json` SPA rewrites. Added 3 s cold-start banner (*"Waking up the server, this can take up to a minute..."*) in `frontend/src/pages/Login.jsx`.
  - **Step 4 � Live E2E Verification:** Tested login, voice, bill scan, dashboard, and forecast live on both laptop and phone.

- **Key files created/changed:**
  - `render.yaml` � NEW: Render Blueprint config
  - `backend/alembic.ini`, `backend/alembic/env.py`, `backend/alembic/versions/fa1453aadb58_initial_schema.py` � NEW: Alembic migration setup
  - `backend/app/database.py` � Postgres URL normalization + `pool_pre_ping`
  - `backend/app/main.py` � `GET /health`, `FRONTEND_URL` CORS, SQLite-only `create_all`
  - `backend/app/services/forecast.py` � 45 s Prophet timeout + `MemoryError`/`TimeoutError` fallback
  - `backend/requirements.txt` � pinned production versions + `alembic`, `psycopg2-binary`
  - `backend/.env.example` � added `NEON_DATABASE_URL`, `FRONTEND_URL`
  - `frontend/vercel.json` � NEW: SPA rewrites
  - `frontend/.env.example` � NEW: `VITE_API_URL` placeholder
  - `frontend/src/api/client.js`, `frontend/src/context/AuthContext.jsx` � `VITE_API_URL` base URL
  - `frontend/src/pages/Login.jsx` � 3 s Render cold-start wake-up banner

- **How to run/test:**
  - Backend health: `https://business-voice-ledger-api.onrender.com/health` -> `{"status":"ok"}`
  - Demo login: `demo@ledger.app / demo1234`
  - Local tests: `pytest -q` (22 passed) and `npm run build` (passed)

## Phase 10 — Mobile UI Redesign & Performance Pass
- **What was built:**
  - Mobile-first UI (< 768 px, desktop unchanged): bottom tab bar with [+] quick actions, pull-to-refresh, Home KPI & trend view, full-screen Voice/Scan review and Purchase/Sales/Expense form sheets with sticky keyboard-aware footers and discard/delete confirm sheets.
  - Mobile Entries (search, type chips with session memory, date/supplier filter bottom sheet, grouped date headers, totals strip, 30-row infinite load) and Mobile Suppliers (search, sort chips, amount owed vs Settled, full-screen detail with Call/WhatsApp/Edit and last 10 purchases via `GET /purchases?supplier_id=&limit=`).
  - Mobile Forecast (hero card, 30-day actuals + forecast chart, collapsible accuracy card, Retrain) and Mobile Insights (period chips, filter sheet, 5 stacked ~180 px chart cards).
  - Updated Login/Register (44 px inputs, password eye toggle, remembered email, wake-up progress) and More (profile card, grouped links, About version from `package.json`, logout confirm sheet).
  - Performance pass: `React.lazy` + `Suspense` routes, lazy `VoiceAssistant`/`ScanAssistant`, Vite `manualChunks` (`index` 999.75 kB -> 35.55 kB).
- **Files added/changed:**
  - `backend/app/routers/purchases.py`, `backend/tests/test_validation.py` — `supplier_id` & `limit` filter + test
  - `frontend/src/components/MobileHome.jsx`, `MobileEntryReview.jsx`, `MobileLedgerFormSheet.jsx`, `MobileLedgerList.jsx`, `MobileEntries.jsx`, `MobileSuppliers.jsx`, `MobileForecast.jsx`, `MobileInsights.jsx`
  - `frontend/src/pages/Entries.jsx`, `Suppliers.jsx`, `Forecast.jsx`, `Insights.jsx`, `Login.jsx`, `Register.jsx`, `More.jsx`, `Purchases.jsx`, `Sales.jsx`, `Expenses.jsx`
  - `frontend/src/App.jsx`, `frontend/src/components/Layout.jsx`, `frontend/vite.config.js`, `frontend/src/api/client.js`, `frontend/src/queryKeys.js`
- **How to run/test:**
  - Backend tests: `pytest -q` (23 passed)
  - Android build & sync: `npm run android:sync` (passed; tested on phone)
