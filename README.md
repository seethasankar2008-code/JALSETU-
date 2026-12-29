# JALSETU AI — Unified GIS-Enabled Digital Twin and Smart Water Resource Intelligence Platform

**Software-Only • Bilingual (English + தமிழ்) • UN SDG 6 Aligned**

JALSETU AI integrates **Geographic Information Systems (GIS)**, a **computational Digital Twin water-balance simulator**, and **transparent Smart Systems intelligence** (AQUIFER-X groundwater analysis, JALSETU Community Water Security, BIS IS 10500 water-quality tracking, OpenCV image screening, and rule-based risk triage) inside one unified data architecture.

---

## 1. Key Guarantees & Honesty Principles

- **Software-Only (Zero Compulsory Hardware):** Requires no IoT sensors, gateways, embedded boards, or field hardware. Uses public reference data, manual verified entries, and CSV/GeoJSON imports. Sensor feeds remain an optional future extension.
- **Complete English & Tamil Localization:** Centralized typed dictionary (`frontend/src/i18n/en.ts`, `ta.ts`) with exact **404 / 404 key parity**, natural public-service Tamil (no Tanglish), Noto Sans Tamil typography, localized number/date/unit formatting (`en-IN` / `ta-IN`), and seamless language switching without losing route or form state.
- **Strict Visual Asset Policy:** 100% Lucide React icons (zero emoji icons, zero AI-generated icons). Authentic environmental photographs downloaded from **Wikimedia Commons** with verified photographer attribution and Creative Commons licenses (see `frontend/public/images/credits.json`).
- **Scientific & AI Integrity:**
  - Deterministic **OpenCV** pixel-feature screening runs locally on uploaded report images (explicitly labeled as non-ML heuristic screening, `confidence_score = null`).
  - Optional **Google Gemini Vision** and **Translation** integrations are controlled solely by `.env` credentials (`GEMINI_API_KEY`, `TRANSLATION_PROVIDER`). When unconfigured, the API returns an explicit `unavailable` state — **never** fabricated outputs.
  - Mandatory drinking-water laboratory-testing warning accompanies all visual screening results.
  - Every metric carries explicit provenance (`verified_reference`, `measured`, `imported`, `manually_verified`, `estimated`, `simulated`, `demonstration`, `citizen_reported`, `unavailable`).

---

## 2. Pilot Region

**Chembarambakkam – Adyar & Kosasthalaiyar Pilot Corridor (Tamil Nadu, India)**
- **Verified Public Reference Inputs:**
  - **Chembarambakkam Lake:** `13.01158° N, 80.06063° E` | Full capacity `3,645 mcft` (`~103.2 MCM`), spread `25.51 km²`, FTL `85.40 ft`
  - **Poondi Reservoir (Sathyamoorthy Sagar):** `13.1850° N, 79.8600° E` | Full capacity `3,231 mcft` (`~91.5 MCM`)
  - **Puzhal Reservoir (Red Hills):** `13.16667° N, 80.17153° E` | Full capacity `3,300 mcft` (`~93.4 MCM`)
  - **Cholavaram Reservoir (Sholavaram):** `13.22757° N, 80.15024° E` | Full capacity `1,081 mcft` (`~30.6 MCM`)
  - **IMD Normal Annual Rainfall Reference:** Tiruvallur `1,152 mm`, Kancheepuram `1,159 mm`, Chennai `~1,275 mm`
- **Demonstration Data:** Current reservoir storage snapshots, 18-month groundwater time series, lab water-quality samples, schematic polygons, and seeded demo reports are visibly tagged **`demonstration`**.

---

## 3. Architecture

- **Backend (`backend/`):** Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2.0, OpenCV (`opencv-python-headless`), NumPy, HTTPX, PBKDF2-SHA256 salted password hashing, HMAC-SHA256 signed JWT tokens, sliding-window rate limiting, 21 normalized relational entities.
  - Default local DB: SQLite (`backend/jalsetu.db`, auto-initialized and seeded on startup).
  - Production PostgreSQL + PostGIS: reference DDL in `backend/schema_postgis.sql` + `docker-compose.yml`.
- **Frontend (`frontend/`):** React 18, TypeScript (strict), Vite 6, Tailwind CSS 3, Lucide React, Leaflet + OpenStreetMap, Recharts, React Router 6.

---

## 4. Quick Start (Local)

### Backend
```powershell
cd backend
python -m uvicorn app.main:app --reload --port 8000
```
Open API docs at `http://127.0.0.1:8000/docs`.

### Frontend
```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```
Open the app at `http://localhost:5173`. Vite proxies `/api` and `/uploads` to `http://127.0.0.1:8000`.

### Environment Variables
Copy `.env.example` to `.env` to configure optional `DATABASE_URL` (PostgreSQL/PostGIS), `GEMINI_API_KEY`, or `TRANSLATION_PROVIDER` (`none | libretranslate | gemini`).

### Tests
```powershell
cd backend
python -m pytest -v
```

---

## 5. Pilot Demo Credentials (For Role-Based Testing)

Anonymous citizen reporting **never** requires an account.

| Role | Email | Password |
|------|-------|----------|
| Government Authority | `authority@jalsetu.local` | `JalsetuAuth!2026` |
| Field Officer | `officer@jalsetu.local` | `JalsetuOfficer!2026` |
| System Administrator | `admin@jalsetu.local` | `JalsetuAdmin!2026` |
| Citizen | `citizen@jalsetu.local` | `JalsetuCitizen!2026` |

Sample anonymous report lookup (Track Report page):
- Tracking ID: `JLS-2026-100102`
- Private Token: `DEMO-TOKEN-100102-TAMIL`

---

## 6. Judge Demonstration Workflow

1. Open **Report an Issue**, pick a location on the Leaflet map, optionally dictate in **தமிழ்** or **English** (Web Speech API), attach a water photo, and submit anonymously.
2. Inspect the live **OpenCV** pixel-screening output (plus mandatory laboratory-testing warning) and save the unique Tracking ID + Private Token.
3. Open **GIS Explorer** to confirm the saved report coordinates appear alongside verified reservoirs, groundwater stations, and risk zones.
4. Open **Digital Twin**, run **Reduced Rainfall (-30%)**, then switch to **Recharge Intervention**, confirming all storage, groundwater depth, deficit month, and recommendation charts change mathematically.
5. Sign in as **Authority** (`authority@jalsetu.local`), open **Complaints**, review the submitted report & OpenCV indicators, verify it, assign a department, and update status.
6. Return to **Track Report** with the saved ID + Token to confirm the updated status and timeline.
