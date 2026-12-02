# Project Checklist

## Phase 1: Forms + DB
- [x] 1. Backend setup + DB models
- [x] 2. CRUD API endpoints + validation
- [x] 3. Seed data script
- [x] 4. Frontend setup + Suppliers page
- [x] 5. Purchases tab
- [x] 6. Sales + Expenses tabs
- [x] 7. Entries list + README

## Phase 2: Dashboard
- [x] 1. Extended seed data + dashboard summary API
- [x] 2. Dashboard page: KPI cards + charts
- [x] 3. Filters, month comparison, summary text

## Phase 3: Voice Input
- [x] 1. Text → JSON extraction API (DeepSeek)
- [x] 2. Audio → text (Groq Whisper)
- [x] 3. Voice UI: mic button + editable review + save

## Phase 4: ML Forecast
- [x] 1. Forecast backend: data prep, models, backtest, API
- [x] 2. Forecast widget on dashboard

## Phase 5: Login/Auth
- [x] 1. Backend auth + per-user data
- [x] 2. Frontend login + protected routes

## Phase 6: Portfolio polish
- [x] 1. Code cleanup + automated tests
- [x] 2. README + architecture diagram + docs
- [ ] 3. Screenshots, demo video, GitHub push (done by me)

## Phase 7: Bill scanning
- [x] 1. Image → draft API (Gemini vision)
- [x] 2. Scan UI + review + save

## Phase 8: Deployment (Vercel + Render + Neon Postgres)
- [x] 1. Postgres-ready backend + Alembic migrations + seed demo data on Neon
- [x] 2. Render backend deploy (render.yaml, start command, health check)
- [x] 3. Vercel frontend deploy (VITE_API_URL env, SPA rewrites, CORS)
- [x] 4. Live end-to-end test (login, voice, scan, dashboard, forecast on phone)

## Phase 9: Android app (Capacitor)
- [x] 1. Capacitor setup + Android project
- [x] 2. Native permissions: mic + camera (bill scan)
- [x] 3. App icon, splash screen, app name
- [x] 4. Build + test on my phone
- [ ] 5. Signed release APK + GitHub Release

## Phase 10: Mobile UI redesign
- [x] 1. App shell + Home
- [x] 2. Voice review
- [x] 3. Scan flow
- [x] 4. Purchase form
- [x] 5. Sales form
- [x] 6. Expense form
- [ ] 7. Entries (built, pending phone test)
- [ ] 8. Suppliers (built, pending phone test)
- [ ] 9. Forecast & Insights screens (built, pending phone test)
- [ ] 10. Login/Register (built, pending phone test)
- [ ] 11. More page (built, pending phone test)

## Phase 11: WhatsApp voice input
- [ ] Twilio or WhatsApp voice-note input (optional, later)
