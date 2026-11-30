# Multi-Touch Marketing Attribution Modeler

A production-quality marketing intelligence platform that computes multi-touch attribution (absorbing Markov chain and equal-split Shapley-style), ROAS analytics, conversion funnel, and customer journey exploration from a committed Excel dataset. The backend is a standalone FastAPI service; the frontend is a Next.js 16 dashboard with a dark graphite/cyan design system, smooth scrolling, adaptive cursor, and skeleton loading.

---

## Architecture

Frontend (Next.js 16, React 19, TypeScript, Tailwind 4)
- http://localhost:3000
- Overview / Data / Attribution / Comparison / ROAS / Funnel / Journeys / Insights
  |
  | REST (JSON)
  v
Backend (FastAPI, pandas, NumPy, OpenPyXL)
- http://localhost:8000
- GET /api/health, /api/analytics, /api/data
- POST /api/upload, /api/recalculate
- GET /api/export/cleaned
- Auto-loads backend/data/dataset.xlsx on startup
  |
  v
backend/data/dataset.xlsx
(500 journeys, Sep-Nov 2026)

---

## Repository Structure

project/
├── frontend/
│   ├── app/
│   │   ├── page.tsx                 # Overview
│   │   ├── data/page.tsx            # Data Management
│   │   ├── attribution/page.tsx     # Markov & Shapley
│   │   ├── comparison/page.tsx      # Model Comparison
│   │   ├── roas/page.tsx            # ROAS Analytics
│   │   ├── funnel/page.tsx          # Conversion Funnel
│   │   ├── journeys/page.tsx        # Journey Explorer
│   │   ├── insights/page.tsx        # Business Insights
│   │   ├── layout.tsx               # Root layout (Lenis + Cursor + AppShell)
│   │   └── globals.css              # Tailwind v4 design tokens
│   ├── components/
│   │   ├── layout/                  # Sidebar, TopNav, AppShell, PageTransition
│   │   ├── providers/               # LenisProvider, Cursor
│   │   └── ui/                      # Skeleton, KpiCard, Card, PageHeader
│   ├── lib/
│   │   ├── api.ts                   # Axios client + typed endpoints
│   │   ├── useAnalytics.ts          # Shared analytics hook (single fetch)
│   │   └── format.ts                # INR/percent/ROAS formatters
│   ├── public/
│   ├── package.json
│   ├── .env.example
│   └── tsconfig.json
│
├── backend/
│   ├── main.py                      # FastAPI app + endpoints + payload normalization
│   ├── analytics.py                 # All computations (Markov, Shapley, ROAS, funnel, insights)
│   ├── cleaning.py                  # 15-step cleaning pipeline + validation + quality score
│   ├── requirements.txt
│   ├── .env.example
│   └── data/
│       └── dataset.xlsx             # Committed dataset (500 rows)
│
└── README.md

---

## Local Development

### Backend
cd backend
pip install -r requirements.txt
uvicorn main:app --port 8000

- Automatically loads backend/data/dataset.xlsx on startup.
- No manual upload required.
- Health check: GET http://localhost:8000/api/health

### Frontend
cd frontend
npm install
cp .env.example .env.local
npm run dev

- Opens at http://localhost:3000
- Default NEXT_PUBLIC_API_URL falls back to http://localhost:8000

---

## API Reference

| Method | Path | Description |
|--------|------|-------------|
| GET | /api/health | Backend status, dataset filename, row count, last processed timestamp |
| GET | /api/analytics | Full analytics payload |
| GET | /api/data | Paginated, filtered cleaned records |
| POST | /api/upload | Upload .xlsx or .csv replacement dataset (in memory) |
| GET | /api/export/cleaned | Download cleaned dataset as CSV |
| POST | /api/recalculate | Recompute analytics for active dataset |

---

## Deployment

The project is a monorepo: Vercel builds `frontend/`, Render builds `backend/`. The dataset (`backend/data/dataset.xlsx`) is committed, so the backend boots with data automatically.

### Step 0 — Push to GitHub

```bash
cd "New folder"
git init
git add .
git commit -m "Multi-touch marketing attribution modeler"
git remote add origin <your-github-repo-url>
git push -u origin main
```

### Step 1 — Backend on Render

Option A (recommended): use the included `render.yaml` blueprint at the repo root — Render picks it up automatically.

Option B (manual) — New Web Service from the repo:

| Setting | Value |
|---------|-------|
| Root Directory | `backend` |
| Runtime | Python |
| Build Command | `pip install -r requirements.txt` |
| Start Command | `uvicorn main:app --host 0.0.0.0 --port $PORT` |
| Health Check Path | `/api/health` |
| Env: `PYTHON_VERSION` | `3.13` |
| Env: `DATASET_FILENAME` | `data/dataset.xlsx` |
| Env: `CORS_ORIGINS` | `https://<your-app>.vercel.app` (set after frontend deploy) |

Verified locally: the start command binds `0.0.0.0` and `/api/health` returns 200.

### Step 2 — Frontend on Vercel

| Setting | Value |
|---------|-------|
| Import repository | your GitHub repo |
| Root Directory | `frontend` |
| Framework Preset | Next.js (auto-detected) |
| Env: `NEXT_PUBLIC_API_URL` | `https://<your-render-service>.onrender.com` |

Important: `NEXT_PUBLIC_API_URL` is inlined at build time — set it **before** the first deploy, and redeploy after changing it.

### Step 3 — Post-deploy verification

1. `GET https://<backend>/api/health` → `{"status":"ok","dataset_loaded":true,...}`
2. Open the frontend → sidebar shows "dataset active" + `dataset.xlsx`
3. If API calls fail with a CORS error in the browser console, set `CORS_ORIGINS` on Render to the exact Vercel origin (no trailing slash) and redeploy the backend

### Note

Deployment has **not** been performed from this environment — the steps above are verified against local behavior (build, start command, health check) but the live services are untested.
## Data

Dataset: backend/data/dataset.xlsx — Sheet: Attribution_Dataset
- 500 customer journeys, date range 2026-09-01 -> 2026-11-15
- 6 marketing channels: Direct, Email, Facebook, Google, Instagram, YouTube
- Columns: journey_id, date, customer_id, cookie_id, cookie_consent, device_type, city, product_id, product_name, category, unit_price_inr, journey, touchpoint_count, first_touch_channel, last_touch_channel, visited, product_viewed, added_to_cart, checkout_started, furthest_funnel_stage, converted, quantity, revenue_inr, ad_spend_inr, session_duration_sec
- 280 conversions (56% rate), total revenue 1,531,590 INR, total ad spend 88,949.56 INR, overall ROAS 17.22x

### Cleaning Pipeline (15 steps)
1. Remove exact duplicates
2. Validate journey IDs
3. Detect missing values
4. Standardise date formats
5. Convert currency strings (₹, commas) to numeric
6. Normalise binary funnel flags to 0/1
7. Normalise conversion flags
8. Trim whitespace from text fields
9. Standardise channel name variants
10. Parse journey strings into ordered sequences
11. Recalculate touchpoint counts, flag discrepancies
12. Validate first/last touch channels against sequences
13. Handle missing customer IDs
14. Replace missing/negative revenue & spend with 0 (documented rule)
15. Validate session duration & quantity

All steps logged with affected counts; original data never mutated.

### Quality Score
quality_score = 100 - (duplicate_pct*2 + missing_pct*3 + validation_issue_pct*5)
Clamped to [0, 100].

---

## Methodology Notes

Markov Attribution (Absorbing Chain)
- States: START, each channel, CONVERSION, NULL
- Transition counts from observed journey sequences (including repeated touchpoints)
- Fundamental matrix N = (I - Q)^(-1), absorption probabilities B = N @ R
- Baseline = P(START -> CONVERSION)
- Removal effect per channel: redirect incoming edges to NULL, recompute baseline, removal_effect = baseline - new_baseline
- Positive removal effects normalised to sum 100%

Shapley-Style Attribution
- Equal-split approximation (not exact game-theoretic Shapley value)
- For each converted journey: distinct channels = D; each channel receives 1/|D| credit
- Aggregated across all converted journeys

ROAS Analytics
- Overall ROAS = Total Revenue / Total Ad Spend
- Channel-level: journey revenue and spend split equally across distinct channels
- Documented in UI as an allocation assumption

Conversion Funnel
Visited -> Product Viewed -> Add to Cart -> Checkout Started -> Converted
Inconsistent sequences surfaced transparently.

---

## Limitations

- No database / no authentication — dataset state in process memory; restarts reset to committed Excel file. Upload processes in memory only.
- Shapley is an approximation — equal-split, not full coalition enumeration.
- Channel-level ROAS is allocated, not observed.
- Correlation != causation — attribution reflects statistical contribution, not proven incrementality.
- Single-worker backend; no horizontal scaling.
- No tests — time-constrained academic project.

---

## Commands Quick Reference

cd backend && pip install -r requirements.txt && uvicorn main:app --port 8000
cd frontend && npm install && npm run dev
cd frontend && npm run build
