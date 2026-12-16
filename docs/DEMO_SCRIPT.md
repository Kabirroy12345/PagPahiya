# PagPahiya — 2-Minute Demo Video Script

> **Preparation Note**:
> - **Prepare earlier**: Run `.\backend\.venv\Scripts\python.exe backend\scripts\reset_demo.py --yes` before recording. If you have sample traffic videos in `sample_data/videos/`, run the Proof of Safety processing job beforehand (CPU inference takes tens of seconds per minute of video) or use the seeded `PP-CASE-0021` / `PP-CASE-0022` demo cases.
> - **Do live**: Citizen reporting (`/report`), Ride Mode simulation (`/ride`), Admin blur-box approval (`/admin`), Officer repair submission (`/staff`), and Citizen confirmation (`/track`).

## 0:00 – 0:20 | The Problem (20 s)
- **Visual**: Open `/` (Home) showing the headline *"A danger spot closes only when the danger goes down"* and live ward counts.
- **Narration**: "In India, two-wheeler riders and pedestrians make up over two-thirds of road deaths. Everyday hazards—missing school crossings, dark stretches, blocked footpaths—go unowned, or get marked 'resolved' after a single repair photo while the spot is still unsafe."

## 0:20 – 1:30 | Working Product Walkthrough (70 s)
1. **Citizen Report (`/report`, 15 s)**: Pick *Missing Crossing*, attach a photo (EXIF stripped + face/plate auto-blurred), pin outside Demo School A, check 30 m duplicates, submit, and copy the private `PP-TRK-...` code.
2. **Ride Mode & School Zones (`/ride` & `/schools`, 15 s)**: Show the self-declared Helmet Checklist, click **Simulate Ride** to hear the spoken 150 m warning ahead of hazards/roadworks, and open `/schools` to show 200 m school counts.
3. **Admin & Officer Workflow (`/admin` & `/staff`, 15 s)**: Sign in as `admin@indore.demo`, draw an extra blur box on the pending photo, and approve. Sign in as `imc@indore.demo`, click **Start Work**, and upload an after-repair photo.
4. **Proof of Safety (`/staff/cases/:id` & `/track`, 25 s)**: Upload before/after videos, draw the crossing zone polygon, review the blurred VP8 WebM clip, click **I reviewed the whole video**, and show the case either reopening (`repaired_still_risky`) or closing (`verified_closed`) once both citizen confirmation and ≥ 30% near-miss reduction pass.

## 1:30 – 2:00 | Impact & Next Steps (30 s)
- **Visual**: Open `/scorecard` and `/staff/committee` (printable report), then `/about`.
- **Narration**: "PagPahiya gives citizens a public agency scorecard, gives officers clear deadlines and committee reports, and ensures a dangerous spot only closes when real-world near-misses go down. Next: WhatsApp intake, offline reporting, and field evaluation with municipal wards."
