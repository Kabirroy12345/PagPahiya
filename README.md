# PagPahiya — Protecting Two-Wheeler Riders and Pedestrians

**PagPahiya** (*pag* = foot, *pahiya* = wheel) is a public road safety web platform built by team **Safety-Wizards** for the **Road Safety Innovation Challenge and Hackathon 2027** under the theme **Protecting Two-Wheeler Riders and Pedestrians**.

## The Problem
In India in 2024, two-wheeler occupants accounted for 46.2% and pedestrians 20.6% of road deaths. Everyday hazards—missing crossings outside schools, blocked footpaths forcing pedestrians into traffic, dark stretches, and deep potholes—often go unreported or unowned because citizens do not know which agency maintains a road, and complaints can be marked "resolved" while the spot remains dangerous.

## Who It Serves
- **Citizens** (no account required): two-wheeler riders, pillion passengers, pedestrians, and parents who report hazards, support existing cases ("I face this too"), track progress, and confirm or reject repairs.
- **Agency Officers**: Municipal Corporation, PWD, NHAI, and Panchayat staff who work exclusively on cases assigned to their agency.
- **Platform Admins**: Manage unassigned cases, approve citizen photos before public display, configure priority/deadline settings, and trigger escalation checks.

## Tech Stack
- **Frontend**: React 18, TypeScript (strict), Vite, Tailwind CSS 3, TanStack Query, React Router 6, react-hook-form + zod, Leaflet + react-leaflet 4 + MarkerCluster, self-hosted Inter font.
- **Backend**: Python, FastAPI, Uvicorn, SQLAlchemy 2, Alembic, Pydantic v2, PyJWT, bcrypt, Pillow, APScheduler, slowapi, pytest + httpx.
- **Database**: PostgreSQL 16 + PostGIS 3.4 (`docker-compose.yml`), with a SQLite + Haversine fallback behind the same `geo` service interface when Docker is unavailable.

## Setup from a Fresh Clone

1. **Configure environment**:
   ```bash
   cp .env.example .env
   ```
   *(On Windows PowerShell: `Copy-Item .env.example .env`)*

2. **Database (choose one)**:
   - **With Docker (PostgreSQL + PostGIS)**:
     ```bash
     docker compose up -d
     ```
     Update `DATABASE_URL` in `.env` to the PostgreSQL URL shown in `.env.example`.
   - **Without Docker (SQLite + Haversine)**:
     Keep the default `DATABASE_URL=sqlite:///./pagpahiya.db` in `.env`.

3. **Backend setup, migrations, and seed data**:
   ```bash
   cd backend
   python -m venv .venv
   # Windows: .venv\Scripts\activate  |  Linux/Mac: source .venv/bin/activate
   pip install -r requirements.txt
   alembic upgrade head
   python seed.py
   uvicorn app.main:app --reload --port 8000
   ```

4. **Frontend setup**:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   Open `http://localhost:5173`. API docs are at `http://localhost:8000/docs`.

## Demo Logins (Indore Demo Ward)
All demo cases are clearly badged **Demo data** and are fictional hackathon data. Passwords come from `.env` (`SEED_ADMIN_PASSWORD` / `SEED_OFFICER_PASSWORD`):
- **Admin**: `admin@indore.demo` / `Admin@PagPahiya2027!`
- **Municipal Officer**: `imc@indore.demo` / `Officer@PagPahiya2027!`
- **PWD Officer**: `pwd@indore.demo` / `Officer@PagPahiya2027!`
- **NHAI Officer**: `nhai@indore.demo` / `Officer@PagPahiya2027!`
- **Panchayat Officer**: `panchayat@indore.demo` / `Officer@PagPahiya2027!`

## 2-Minute Walkthrough
1. **Report (`/report`)**: Pick a category, attach a photo (EXIF is stripped automatically), pin a spot on the map, check for duplicates within 30 m, submit, and copy your `PP-TRK-...` tracking code.
2. **Admin (`/admin`)**: Sign in as `admin@indore.demo`, approve the citizen photo, and assign any unassigned case (optionally saving a new road segment).
3. **Officer (`/staff`)**: Sign in as the assigned agency's officer, open the case, click **Start Work**, and submit an after-repair photo + note.
4. **Citizen Confirmation (`/track`)**: Enter the `PP-TRK-...` code, compare before/after photos, click **Still not fixed** (case reopens with half the deadline), have the officer resubmit, then click **Fixed** to mark it **Verified Closed**.

## Limitations & Phase 2 Notes
- **Abuse & Spoofing**: `X-Device-Id` (stored in `localStorage` and hashed server-side) and browser GPS coordinates can be spoofed by a determined user. Rate limiting (5 reports/hour per device + IP) mitigates casual spam.
- **No Phase 2 features yet**: Video near-miss detection, face/plate blurring, voice alerts, and `repaired_still_risky` / `not_enough_data` statuses are reserved for Phase 2.

## Credits & Licences
See [docs/CREDITS.md](docs/CREDITS.md).
