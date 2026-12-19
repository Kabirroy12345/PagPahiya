<div align="center">

# PagPahiya — Protecting Two-Wheeler Riders & Pedestrians

### *"A danger spot closes only when the danger goes down."*

[![FastAPI](https://img.shields.io/badge/Backend-FastAPI_0.115-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React 18](https://img.shields.io/badge/Frontend-React_18_+_TypeScript-2563EB?style=for-the-badge&logo=react&logoColor=white)](https://react.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Styling-Tailwind_+_Framer_Motion-0EA5E9?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![OpenCV](https://img.shields.io/badge/Computer_Vision-OpenCV_+_YOLOv8_+_ByteTrack-F59E0B?style=for-the-badge&logo=opencv&logoColor=white)](https://opencv.org/)
[![Tests](https://img.shields.io/badge/Pytest-37_Passed_|_0_Failed-10B981?style=for-the-badge&logo=pytest&logoColor=white)](#9-verified-test--build-results)
[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL--3.0-B91C1C?style=for-the-badge)](LICENSE)

**Built by Team Safety-Wizards for the Road Safety Innovation Challenge & Hackathon 2027**  
*Pag (पग) = Foot · Pahiya (पहिया) = Wheel*

<br />

<img src="docs/screenshots/01-home-command.png" alt="PagPahiya Civic Road Safety Command Home" width="100%" />

</div>

---

## Application Screenshots

| Civic Command Home & Smart-City LED Signals | Winding Asphalt Road Loop & 3D Citizen Tools Carousel |
| :---: | :---: |
| ![Home Command](docs/screenshots/01-home-command.png) | ![Winding Road Loop & 3D Carousel](docs/screenshots/07-winding-road-loop.png) |
| **3D Citizen Tools & Zebra-Crossing Asphalt Footer** | **6-Step Citizen Hazard Intake Console** |
| ![3D Citizen Tools Carousel](docs/screenshots/02-citizen-tools-carousel.png) | ![Report Console](docs/screenshots/03-report-console.png) |
| **Interactive Live Danger Map & Server Search** | **Ride Mode Voice Radar HUD (150 m Live Map)** |
| ![Live Danger Map](docs/screenshots/04-live-danger-map.png) | ![Ride Mode HUD](docs/screenshots/05-ride-mode-radar.png) |

<p align="center">
  <strong>Public Agency Scorecard &amp; SLA Comparison</strong><br />
  <img src="docs/screenshots/06-agency-scorecard.png" alt="Public Agency Scorecard" width="85%" />
</p>

---

## 1. The Real-World Problem

In India (2024), **two-wheeler occupants accounted for 46.2%** and **pedestrians 20.6%** of all road fatalities—more than **two-thirds of road deaths**. Yet everyday life-threatening road hazards go unresolved because:

1. **Ownership confusion**: Citizens do not know whether a street belongs to the Municipal Corporation, PWD, NHAI, or Gram Panchayat.
2. **Blind ticket closures**: Complaints are routinely marked *"Resolved"* after a single contractor repair photo—even when vehicles still nearly hit pedestrians and riders every minute.
3. **Zero proactive rider alerts**: Two-wheeler riders and delivery partners have no real-time warning before entering dark stretches, broken crossings, or open roadworks.

---

## 2. The PagPahiya Solution — Proof of Safety

PagPahiya maintains **one live civic case per danger spot** and enforces a non-negotiable closing rule:

> **High-risk hazards close ONLY when BOTH (1) citizen on-ground confirmation AND (2) a ≥ 30% reduction in measured near-miss rate (Post-Encroachment Time `PET ≤ 1.5 s`) pass across before/after crossing videos.**

### Core Feature Suite

| Module | Route | Capabilities |
| :--- | :--- | :--- |
| **Civic Command Home** | `/` | Live Ward Telemetry, flanking **Smart-City IoT Traffic Signals** (synchronized to live ward stats), **Highway VMS LED Dot-Matrix Banner**, Proof-of-Safety Spotlight, and 5-Step Accountability Loop. |
| **6-Step Citizen Hazard Intake** | `/report` | Account-free reporting in ~60 s, **Delivery Rider One-Tap Stationary Quick Report**, visual severity index bars, EXIF-stripped photo upload, draggable GPS pin, 30 m duplicate detection/joining, private `PP-TRK-...` code, and `balloons-js` milestone celebration. |
| **Interactive Live Danger Map** | `/map` | Clustered OpenStreetMap markers (`▲ High`, `◆ Medium`, `● Low`), server-backed search (`GET /api/cases?q=`), **Dark Spots** filter, Roadworks Watch overlay, and bidirectional **List ↔ Map fly-to sync** with XSS-safe popups. |
| **Ride Mode Voice Radar HUD** | `/ride` | Self-declared Helmet Safety Checklist, **live moving 150 m Leaflet Radar Map**, spoken directional alerts in **English & Hindi (`EN | हिंदी`)** via Web Speech API, after-sunset dark-spot priority boost, Screen Wake Lock, and dynamic ward route simulation. |
| **School Safety Zones** | `/schools` | 200 m child-priority hazard perimeters around every registered school, open/overdue/fixed counters, and 1-tap guided parent/teacher safety-walk reporting checklist. |
| **Pedestrian Walk Check** | `/walk` | Tap any walking path (or 1-click school corridor check) to compute real **Walk Safety Score (`/100`)**, **Route Length (`m`)**, and every hazard/roadwork within a 30 m buffer. |
| **Public Agency Scorecard** | `/scorecard` | Live ward totals, **Agency Workload & SLA Visual Comparison Bar Chart**, median days to fix, reopened count, and `Closed Without Proof` accountability tracker. |
| **PagPahiya Mitra (Live AI/DB Bot)** | Floating Robot FAB | Real-time **database-backed bilingual (`EN | हिंदी`) Road Safety Assistant** (`POST /api/assistant/chat`) answering live `PP-CASE-XXXX` queries, dark spots, school zones, overdue SLAs, and Proof of Safety rules with clickable case cards. |
| **Track & Citizen Confirmation** | `/track`, `/cases/:id` | Private tracking lookup, animated 5-step lifecycle stepper, Before/After visual **PET Near-Miss Rate Bar**, transparent priority score factor breakdown, on-site 100 m supporter confirmation, and native Web Share alert link. |
| **Agency Officer & Admin Consoles** | `/staff`, `/admin`, `/staff/committee` | Role-isolated agency queues, SLA auto-escalation engine, Roadworks Watch publisher, printable Monthly Committee Report, Admin **manual privacy-blur box editor** (YuNet face + YOLO vehicle plate blurring), and before/after crossing-zone video Proof of Safety workbench. |

---

## 3. System Architecture

```mermaid
flowchart TB
    subgraph Client["Frontend SPA — React 18 · TypeScript · Tailwind · Framer Motion · Leaflet"]
        UI["Home · Live Map · Ride HUD · Schools · Walk · Scorecard · Report · Staff/Admin"]
        I18N["Bilingual EN / हिंदी Context + Web Speech TTS"]
        BOT["PagPahiya Mitra Floating Robot Assistant"]
    end

    subgraph API["FastAPI Backend (/api) + Security Headers + SlowAPI Rate Limiter"]
        PUB["Public API: /cases (with q search), /reports, /track, /stats/public"]
        FEAT["Phase 3 API: /schools, /walk/check (Safety Score), /scorecard, /roadworks"]
        CHAT["Assistant API: /assistant/chat (Live DB Query Engine)"]
        STAFF["Staff & Admin RBAC API: /auth, /staff/*, /admin/*"]
        SAFE["Proof of Safety API: /staff/cases/*/videos, /zone, /events/review"]
    end

    subgraph Services["Domain Services & Workers"]
        GEO["Geo Haversine · Priority Scoring · Auto-Assignment · Duplicate Join"]
        BLUR["Privacy Pipeline: EXIF Strip + OpenCV YuNet Face & YOLO Plate Blur"]
        WORKER["Background Video Worker: YOLOv8n + ByteTrack (lap) + PET <= 1.5s"]
        SCHED["APScheduler: Hourly SLA Escalation · Daily Priority & Video Cleanup"]
    end

    DB[("SQLite / PostgreSQL + Alembic Migrations")]
    FS[("Private Upload Vault (outside web root)")]

    UI --> PUB & FEAT & STAFF & SAFE
    I18N --> UI
    BOT --> CHAT
    PUB & FEAT & CHAT & STAFF & SAFE --> GEO & BLUR
    SAFE --> WORKER
    GEO & WORKER & SCHED --> DB
    BLUR & WORKER --> FS
```

---

## 4. UI & Design Engineering System

PagPahiya's interface blends civic-grade legibility with modern design-engineering micro-interactions:

- **Typography**: `Plus Jakarta Sans` display headings + `Inter` body UI + `Dancing Script` cursive brand wordmark (`PagPahiya`) + monospace LED telemetry readouts.
- **Custom Visual Assets**: Bespoke **PagPahiya SVG Shield + Wheel (*Pahiya*) + Crossing (*Pag*) Logo**, 7 authentic **Indian IRC Road-Safety SVG Signs**, flanking **Smart-City IoT LED Matrix Traffic Signals**, and a weathered **Dark Asphalt & Double-Yellow Zebra Crossing Footer**.
- **Interactive UI Components (`frontend/src/components/ui/`)**:
  - `LiquidMetal.tsx` — Cursor-tracking liquid-chrome metallic buttons & chromatic chips.
  - `DotMatrix.tsx` — Animated LED dot-grid loaders (`radar-arc`, `pulse-ladder`, `neon-drift`) & Highway VMS live ticker.
  - `ShaderLinesCanvas.tsx` — 60 fps flowing highway light-ribbon `<canvas>` backdrop.
  - `TextureCard.tsx` — Nested double-bezel machined cards with cursor-tracking radial spotlight, orbiting border beams, and spring `AnimatedNumber` counters.
  - `DynamicIsland.tsx` — Downward-expanding live Indore Ward telemetry pill + kinetic `RollingText`.
  - `WatermelonControls.tsx` — Shared-element `layoutId` spring `MorphingPillTabs`, tactile `SpringSwitch`, and `LiquidGlassPanel`.
  - `MagneticDock.tsx` — Scroll-triggered physics cursor-magnification quick-action dock (auto-hidden on Staff/Admin workspaces).
  - `SafetyChatbot.tsx` — Text-free circular Road-Safety Robot launcher opening the live DB-backed bilingual assistant.
  - `Toast.tsx` & `balloons-js` — Global animated toast stack and celebratory floating balloons on earned safety milestones.

---

## 5. Security & Performance Hardening

- **Stored XSS Prevention**: All citizen-submitted fields rendered inside Leaflet map popups are HTML-escaped via `escapeHtml(...)` and `encodeURIComponent(...)`.
- **HTTP Security Headers**: Middleware enforces `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(), microphone=()`.
- **Privacy by Default**: Citizen and repair photos have EXIF metadata stripped on upload, are stored outside the public web root, and remain inaccessible (`403 Forbidden`) to the public and other agencies until admin privacy-blur approval.
- **Orphaned File Cleanup**: Failed report or repair photo submissions automatically unlink temporary files from disk.
- **Role-Based Isolation & Anti-Spam**: JWT auth (`bcrypt` + PyJWT), strict agency isolation for officers, staff accounts blocked from citizen repair confirmations (`403`), dual per-IP & per-device `slowapi` rate limiting, and automatic client-side JWT eviction on `401`.
- **N+1 Query Elimination**: Batched `serialize_case_summaries(...)` uses a single `GROUP BY` aggregate query for supporter counts and batched agency lookup across list, dashboard, school, walk, and committee endpoints.

---

## 6. Quick Start (Native Windows / macOS / Linux — No Docker Required)

### Prerequisites
- **Python 3.10+** (verified on Python `3.13.9`)
- **Node.js 22+** (verified on Node `v24.8.0`)

### 1. Clone & Configure Environment
```bash
git clone https://github.com/Kabirroy12345/PagPahiya.git
cd PagPahiya
cp .env.example .env
```
*(Rotate `JWT_SECRET`, `DEVICE_HASH_SALT`, and seed passwords before deploying with `ENVIRONMENT=production`.)*

### 2. Backend Setup (FastAPI + SQLite + Alembic)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
# Optional full ML video inference (YOLO + ByteTrack):
# .\.venv\Scripts\pip.exe install -r requirements-ml.txt
# .\.venv\Scripts\python.exe scripts\download_models.py
.\.venv\Scripts\alembic.exe upgrade head
.\.venv\Scripts\python.exe seed.py
.\.venv\Scripts\python.exe scripts\check_setup.py
```

### 3. Frontend Setup (React + Vite)
```powershell
cd frontend
npm.cmd install
```

### 4. Launch Both Servers
```powershell
# From repository root (Windows one-command launcher):
.\start_dev.ps1
```
Or manually in two terminals:
- **Backend**: `uvicorn app.main:app --host 127.0.0.1 --port 8000` (Swagger UI: `http://127.0.0.1:8000/docs`)
- **Frontend**: `npm run dev -- --host 127.0.0.1 --port 5173` (App: `http://127.0.0.1:5173`)

---

## 7. Demo Credentials (Indore Seeded Ward)

The seed script populates **4 agencies**, **5 staff accounts**, **6 road segments**, **8 landmark places (including 2 schools)**, **1 active roadwork**, and **22 demo cases**:

| Role | Email | Password |
| :--- | :--- | :--- |
| **Platform Admin** | `admin@indore.demo` | `Admin@PagPahiya2027!` |
| **Municipal Officer (IMC)** | `imc@indore.demo` | `Officer@PagPahiya2027!` |
| **PWD Officer** | `pwd@indore.demo` | `Officer@PagPahiya2027!` |
| **NHAI Officer** | `nhai@indore.demo` | `Officer@PagPahiya2027!` |
| **Panchayat Officer** | `panchayat@indore.demo` | `Officer@PagPahiya2027!` |

---

## 8. Key API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Service health check + security headers |
| `GET` | `/api/meta` | Hazard categories, severity weights, statuses, map defaults |
| `GET` | `/api/stats/public` | Live ward totals, open/high/overdue/verified counts |
| `GET` | `/api/cases` | Filterable & searchable (`status`, `category`, `band`, `q`, `bbox`) paginated cases |
| `POST` | `/api/reports` | Citizen report submission (multipart photos, duplicate join, `PP-TRK` generation) |
| `GET` | `/api/track/{code}` | Private tracking lookup + before/after photos + Proof of Safety summary |
| `POST` | `/api/cases/{id}/confirm` | Citizen on-ground `fixed` / `not_fixed` repair verification |
| `GET` | `/api/schools` | 200 m school safety zone perimeters & nearby cases |
| `POST` | `/api/walk/check` | 30 m corridor hazard check + computed `safety_score` & `route_length_m` |
| `GET` | `/api/scorecard` | Public agency performance & accountability ledger |
| `POST` | `/api/assistant/chat` | Live DB-backed bilingual (`en`/`hi`) Road Safety Assistant |
| `POST` | `/api/auth/login` | Staff / Admin JWT authentication |
| `POST` | `/api/staff/cases/{id}/videos` | Upload before/after crossing videos for Proof of Safety analysis |

---

## 9. Verified Test & Build Results

- **Backend Test Suite (`pytest -v`)**: **37 passed, 3 skipped, 0 failed** (`test_api.py`, `test_services.py`, `test_safety_geometry.py`, `test_safety_proof_api.py`, `test_part_b_fixes.py`, `test_part_b_phase3.py`, `test_part_c_features.py`, `test_final_pass.py`, and `test_production_hardening.py`).
  - *3 skipped tests require optional `ultralytics`/YOLO weights or `scikit-image`.*
- **Dependency Integrity (`pip check`)**: `No broken requirements found.`
- **Frontend Type Check & Production Build (`tsc -b && vite build`)**: Exited with code `0` (`0` TypeScript errors, route-level lazy splitting enabled).
- **Live End-to-End Browser Verification**: Verified across Home, Map search/sync, Case Detail, Walk Check, Ride Mode Radar Map, Schools, Scorecard, Safety Bot, and Admin Console with `0` console errors and `0` failed `/api/*` requests.

---

## 10. Licences & Credits

Licensed under **AGPL-3.0** (see [LICENSE](LICENSE)) due to Ultralytics YOLO (`AGPL-3.0`). Map tiles © OpenStreetMap contributors (`ODbL`).

### Team Safety-Wizards
- **Kabir Roy**
- **Pulkit Agrawal**
- **Aritra Mahanty**
- **Tejas Ranjeet**
