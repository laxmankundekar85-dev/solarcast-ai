# SolarCast AI

**Satellite-Powered Solar Energy Forecasting and Financial Penalty Optimization System**

> *See the Clouds Coming. Predict the Power. Avoid the Penalty.*

---

## Overview

SolarCast AI connects satellite cloud tracking, computer vision optical flow, machine learning solar power forecasting (8 × 15-minute intervals = 2 hours), and a Monte Carlo + CVaR-95 financial commitment optimizer under configurable Indian grid (CERC/SERC DSM) rules.

### Core Innovation
Instead of optimizing solely for forecast accuracy, SolarCast AI optimizes **minimum expected financial loss while controlling deviation risk** and respecting gate-closure and intra-day schedule revision limits.

---

## Architecture

- **Frontend (`apps/frontend`)**: React 19, TypeScript, Vite, Tailwind CSS v4, Three.js / React Three Fiber / Drei, GSAP, Framer Motion, Recharts, Zustand, React Router (11 pages).
- **Backend (`apps/backend`)**: Python, FastAPI, Pydantic, SQLAlchemy (22 normalized tables), Alembic, ReportLab (PDF/CSV), bcrypt + JWT auth.
- **AI / ML**: OpenCV Farneback dense optical flow + adaptive cloud segmentation, XGBoost + Random Forest chronological forecasting with P10/P90 uncertainty bounds, Monte Carlo + CVaR-95 commitment optimizer, zero-leakage historical backtesting engine.
- **Database**: PostgreSQL + PostGIS (production via `docker-compose.yml`) with automatic SQLite fallback for immediate local execution.

---

## Data Provenance & Transparency

Every record and metric carries an explicit provenance status:
- `LIVE`: Open-Meteo 15-minute solar irradiance (`GHI`, `DNI`, `DHI`) & weather API.
- `HISTORICAL`: NASA GIBS WMTS public satellite tiles (MODIS Terra True Color, Himawari-8/9 Clean IR) & user-uploaded plant CSVs.
- `SIMULATED`: Sample solar plant generation datasets & demonstration INSAT-3DR frames when `MOSDAC_API_TOKEN` is absent.
- `ESTIMATED` / `FORECAST`: Model-generated predictions and CVaR financial optimization outputs.
- `UNAVAILABLE`: Credential-gated sources (e.g., ISRO MOSDAC) when credentials are not configured.

---

## Quick Start (Local Development)

### 1. Backend
```powershell
cd "apps/backend"
.venv\Scripts\python.exe -m alembic upgrade head
.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```
API Docs: `http://127.0.0.1:8000/docs`

### 2. Frontend
```powershell
cd "apps/frontend"
npm run dev
```
App URL: `http://localhost:5173`

### 3. Run Automated Tests
```powershell
cd "apps/backend"
.venv\Scripts\python.exe -m pytest app/tests/test_api_and_ml.py -v
```

---

## Missing Credentials & Production Setup
- **ISRO MOSDAC**: Set `MOSDAC_API_TOKEN` (or `MOSDAC_USERNAME` / `MOSDAC_PASSWORD`) in `.env` to enable live INSAT-3D/3DR/3DS HDF5 ingestion.
- **PostgreSQL + PostGIS**: Use `docker compose up --build` in production to run PostGIS, FastAPI, and Nginx-served Vite frontend.
