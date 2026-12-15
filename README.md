# PagPahiya — Protecting Two-Wheeler Riders and Pedestrians

**PagPahiya** (*pag* = foot, *pahiya* = wheel) is a public road safety web platform built by team **Safety-Wizards** for the **Road Safety Innovation Challenge and Hackathon 2027** under the theme **Protecting Two-Wheeler Riders and Pedestrians**.

## 1. Theme and Problem
In India in 2024, two-wheeler occupants accounted for 46.2% and pedestrians 20.6% of road deaths. Everyday hazards—missing crossings outside schools, blocked footpaths forcing pedestrians into traffic, dark stretches, and deep potholes—often go unfixed because citizens do not know which agency owns a road, and complaints can be closed as "resolved" while the spot remains dangerous.

## 2. Solution Overview
PagPahiya maintains one live **case** per danger spot and enforces **Proof of Safety**: **a serious case closes only when the measured danger goes down, not when a repair photo is uploaded.**
- **Spot & Rank**: Citizens report hazards without an account; a transparent score ranks severity, nearby schools/markets, supporters, age, and near-miss rate.
- **Assign & Escalate**: Cases auto-assign to Municipal, PWD, NHAI, or Panchayat road segments with band-based deadlines and automatic escalation.
- **Prove**: For high-risk crossing/junction/obstruction cases, staff upload before- and after-repair fixed-camera videos. A background worker counts walker crossings and near-misses (post-encroachment time ≤ 1.5 s), staff review blurred clips, and the case closes only when **both** citizen confirmation and a ≥ 30% reduction in near-miss rate pass.

## 3. How It Works (Architecture)
```
Citizen Browser (React 18 + TypeScript + Leaflet)
   │  X-Device-Id (localStorage), GPS / Pin, Photos, Confirmations
   ▼
FastAPI Backend (/api)
   ├── Services: geo (Haversine), priority, assignment, duplicates,
   │             lifecycle, escalation, photos, blurring,
   │             safety_geometry (pure PET/crossing math), safety_proof
   ├── SQLite DB (or PostgreSQL via psycopg) + Alembic migrations
   └── Single Background Video Worker (ProcessingJob queue)
         └── OpenCV + Ultralytics YOLO nano (CPU) + ByteTrack
               └── Blurred review clips (heads & plates blurred)
```
*Note on geospatial queries*: Distances use Haversine in `backend/app/services/geo.py`; PostGIS spatial queries are not yet used.

## 4. Setup and Run Without Docker
1. **Copy environment config**:
   ```powershell
   Copy-Item .env.example .env
   ```
   *(On Linux/Mac: `cp .env.example .env`)*
2. **Backend (Python 3.10+/3.11, SQLite)**:
   ```powershell
   cd backend
   python -m venv .venv
   .\.venv\Scripts\pip.exe install -r requirements.txt
   .\.venv\Scripts\alembic.exe upgrade head
   .\.venv\Scripts\python.exe seed.py
   .\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000
   ```
3. **Frontend (Node 22+)**:
   ```powershell
   cd frontend
   npm.cmd install
   npm.cmd run dev -- --host 127.0.0.1 --port 5173
   ```
   Open `http://localhost:5173` (API docs at `http://localhost:8000/docs`).
   *(Dockerfiles and `docker-compose.yml` are provided for reference, untested.)*

**Demo Logins (Indore Demo Ward — fictional demo data)**:
- Admin: `admin@indore.demo` / `Admin@PagPahiya2027!`
- Municipal Officer: `imc@indore.demo` / `Officer@PagPahiya2027!`
- PWD Officer: `pwd@indore.demo` / `Officer@PagPahiya2027!`
- NHAI Officer: `nhai@indore.demo` / `Officer@PagPahiya2027!`
- Panchayat Officer: `panchayat@indore.demo` / `Officer@PagPahiya2027!`

## 5. Data and Components
- **Backend**: FastAPI, SQLAlchemy 2, Alembic, Pydantic v2, `psycopg[binary]`, PyJWT, bcrypt, Pillow, APScheduler, slowapi, OpenCV (`opencv-python-headless`), Ultralytics YOLO (`yolov8n.pt`, AGPL-3.0) + ByteTrack, pytest, httpx.
- **Frontend**: React 18, TypeScript (strict), Vite, Tailwind CSS 3, TanStack Query, React Router 6, react-hook-form + zod, Leaflet + react-leaflet 4 + MarkerCluster, self-hosted Inter font.
- **Demo Seed**: `backend/seed.py` seeds 4 agencies, 5 staff accounts, 6 road segments (leaving one pocket uncovered), 8 places, and 22 demo cases including `repaired_still_risky` and `not_enough_data` examples labelled **Demo data (not computed from video)**.

## 6. Results (Measured Only)
- **Backend test suite (`pytest -v`)**: **24 passed, 1 skipped** (YOLO inference smoke test skipped when `models/yolov8n.pt` is absent).
- **Frontend build (`npm.cmd run build`)**: `tsc -b && vite build` exited with code **0**.
- **Near-miss detector evaluation (`scripts/evaluate.py`)**: See [docs/evaluation.md](docs/evaluation.md) — no hand-labelled real-world traffic videos have been evaluated yet.
- **Where it fails / limitations**:
  - `X-Device-Id` (`localStorage`) and browser GPS can be spoofed; rate limits mitigate casual abuse only.
  - Before/after video comparison requires a fixed camera viewpoint and similar time of day; heavy occlusion, night glare, or fewer than 30 walker crossings yield `not_enough_data`.
  - Automatic face/plate blurring can miss small or angled targets, so admins can draw extra blur boxes before approving citizen photos.

## 7. Demo Video and Pitch Deck
- **Demo Video**: *[To be added]*
- **Pitch Deck**: *[To be added]*

## 8. Team (Safety-Wizards)
- **Pulkit Agrawal**
- **Aritra Mahanty**
- **Kabir Roy**
- **Tejas Ranjeet**
