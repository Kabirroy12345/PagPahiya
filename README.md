# PagPahiya — Protecting Two-Wheeler Riders and Pedestrians

**PagPahiya** (*pag* = foot, *pahiya* = wheel) is a public road safety web platform built by team **Safety-Wizards** for the **Road Safety Innovation Challenge and Hackathon 2027** under the theme **Protecting Two-Wheeler Riders and Pedestrians**.

**Licence**: Licensed under **AGPL-3.0** (see [LICENSE](LICENSE)) due to Ultralytics YOLO (`AGPL-3.0`).

## 1. Theme and Problem
In India in 2024, two-wheeler occupants accounted for 46.2% and pedestrians 20.6% of road deaths. Everyday hazards—missing crossings outside schools, blocked footpaths forcing pedestrians into traffic, dark stretches, and deep potholes—often go unfixed because citizens do not know which agency owns a road, and complaints can be closed as "resolved" while the spot remains dangerous.

## 2. Solution Overview
PagPahiya maintains one live **case** per danger spot and enforces **Proof of Safety**: **a serious case closes only when the measured danger goes down, not when a repair photo is uploaded.**
- **Citizen Tools**: No-account hazard reporting (with Delivery Rider one-tap stationary quick report), Ride Mode (`/ride`) with a self-declared helmet checklist and spoken 150 m directional warnings (plus Indore demo simulation), School Safety Zones (`/schools`), Walk Check (`/walk`), Dark Spots filter, and a Public Agency Scorecard (`/scorecard`).
- **Agency & Admin Workflow**: Auto-assignment to Municipal, PWD, NHAI, or Panchayat road segments, band-based deadlines with automatic escalation, Roadworks Watch, a printable Monthly Committee Report (`/staff/committee`), and admin privacy-blur review on all citizen and repair photos.
- **Proof of Safety**: Staff upload before- and after-repair fixed-camera videos, draw the crossing zone polygon, review blurred VP8 WebM clips, and explicitly confirm *"I reviewed the whole video"*. High-risk cases close only when **both** citizen confirmation and a ≥ 30% reduction in near-miss rate (PET ≤ 1.5 s) pass.

## 3. How It Works (Architecture)
```
Citizen / Rider Browser (React 18 + TypeScript + Leaflet + Web Speech API)
   │  X-Device-Id (localStorage), GPS / Pin, Photos, Confirmations
   ▼
FastAPI Backend (/api)
   ├── Services: geo (Haversine), priority, assignment, duplicates,
   │             lifecycle, escalation, photos, blurring (YuNet + YOLO),
   │             safety_geometry (pure PET/crossing math), safety_proof
   ├── SQLite DB (or PostgreSQL via psycopg) + Alembic migrations
   └── Single Background Video Worker (ProcessingJob queue)
         └── OpenCV + Ultralytics YOLO nano (CPU) + ByteTrack (lap)
               └── Blurred VP8 WebM review clips (heads & plates blurred)
```
*Note on geospatial queries*: Distances use Haversine in `backend/app/services/geo.py`; PostGIS spatial queries are not yet used.

## 4. Setup and Run Without Docker
1. **Copy environment config** (rotate `JWT_SECRET`, `DEVICE_HASH_SALT`, and seed passwords before deploying):
   ```powershell
   Copy-Item .env.example .env
   ```
2. **Backend (Python 3.10+/3.11, SQLite)**:
   - Run the one-command Windows setup (`setup.ps1`) or manually:
   ```powershell
   cd backend
   python -m venv .venv
   .\.venv\Scripts\pip.exe install -r requirements.txt
   # Optional ML extras (YOLO, OpenCV, lap) for video & plate blurring:
   .\.venv\Scripts\pip.exe install -r requirements-ml.txt
   .\.venv\Scripts\python.exe scripts\download_models.py
   .\.venv\Scripts\python.exe scripts\reset_demo.py --yes
   .\.venv\Scripts\python.exe scripts\check_setup.py
   ```
3. **Frontend (Node 22+)**:
   ```powershell
   cd frontend
   npm.cmd install
   ```
4. **Start both servers (Windows one-command launcher)**:
   ```powershell
   .\start_dev.ps1
   ```
   Open `http://localhost:5173` (API docs at `http://localhost:8000/docs`).
   *Phone testing note*: Browser GPS geolocation and Screen Wake Lock require **HTTPS** or **`localhost`**.

**Demo Logins (Indore Demo Ward — fictional demo data)**:
- Admin: `admin@indore.demo` / `Admin@PagPahiya2027!`
- Municipal Officer: `imc@indore.demo` / `Officer@PagPahiya2027!`
- PWD Officer: `pwd@indore.demo` / `Officer@PagPahiya2027!`
- NHAI Officer: `nhai@indore.demo` / `Officer@PagPahiya2027!`
- Panchayat Officer: `panchayat@indore.demo` / `Officer@PagPahiya2027!`

## 5. Data and Components (with Licences)
- **Backend**: FastAPI (MIT), Uvicorn (BSD-3), SQLAlchemy 2 (MIT), Alembic (MIT), Pydantic v2 (MIT), `psycopg[binary]` (LGPL-3.0), PyJWT (MIT), bcrypt (Apache-2.0), Pillow (HPND), APScheduler (MIT), slowapi (MIT), OpenCV (Apache-2.0) + OpenCV YuNet (MIT), Ultralytics YOLO + ByteTrack (**AGPL-3.0**), `lap` (BSD-2-Clause), pytest (MIT), httpx (BSD-3).
- **Frontend**: React 18 (MIT), TypeScript (Apache-2.0), Vite (MIT), Tailwind CSS 3 (MIT), TanStack Query (MIT), React Router 6 (MIT), react-hook-form (MIT), zod (MIT), Leaflet & react-leaflet & MarkerCluster (BSD-2-Clause / MIT), lucide-react (ISC), Inter Font (OFL-1.1), OpenStreetMap tiles (ODbL).
- **Demo Seed**: `backend/scripts/reset_demo.py` & `backend/seed.py` create 4 agencies, 5 staff accounts, 6 road segments, 8 places, 1 active roadwork, and 22 demo cases including `repaired_still_risky` and `not_enough_data` examples labelled **Demo data (not computed from video)**.

## 6. Results (Measured Only)
- **Backend test suite (`pytest -v` on fresh DB)**: **34 passed, 1 skipped** (`test_sec3_real_face_blur_astronaut_and_private_until_approved` skipped because `scikit-image` could not be downloaded over PyPI in this session). `pip check`: **No broken requirements found.**
- **Frontend build (`npm.cmd run build`)**: `tsc -b && vite build` exited with code **0** (main bundle `224.13 kB` / `71.62 kB` gzip via `React.lazy` route splitting).
- **Real traffic video (`sample_data/videos/`)**: **Not tested** (no video placed in `sample_data/videos/`). See [docs/evaluation.md](docs/evaluation.md).
- **Where it fails / limitations**:
  - `X-Device-Id` (`localStorage`) and browser GPS can be spoofed; per-IP and per-device rate limits mitigate casual spam only.
  - Video comparison requires a fixed camera viewpoint and similar time of day; occlusion, night glare, or < 30 walker crossings yield `not_enough_data`.
  - Vehicle number-plate blurring is a conservative approximation (blurs the bottom 35% of each detected vehicle box) and auto-blurring can miss small or angled faces/plates, so both citizen and repair photos stay private until an admin reviews them and optionally draws extra blur boxes.
  - Only `opencv-python-headless` (`5.1.0.95`) is kept in `requirements-ml.txt` (avoiding duplicate OpenCV builds). See [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) for Windows setup notes.

## 7. Demo Video and Pitch Deck
- **Demo Video**: *[To be added — script at [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md)]*
- **Pitch Deck**: *[To be added]*

## 8. Team (Safety-Wizards)
- **Pulkit Agrawal**
- **Aritra Mahanty**
- **Kabir Roy**
- **Tejas Ranjeet**
