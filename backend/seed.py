"""Idempotent seed script for PagPahiya Phase 1 demo ward (Indore)."""
from datetime import datetime, timedelta, timezone
from pathlib import Path
import sys
import uuid

from PIL import Image, ImageDraw

BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import ROOT_DIR, settings
from app.core.database import Base, SessionLocal, engine
from app.core.security import hash_device_id, hash_password
from app.models import (
    Agency,
    Case,
    CaseEvent,
    Confirmation,
    Photo,
    Place,
    Report,
    RoadSegment,
    Support,
    User,
)
from app.services.priority import compute_priority


def _ensure_sample_photos() -> tuple[list[Path], Path]:
    sample_dir = ROOT_DIR / "sample_data"
    sample_dir.mkdir(parents=True, exist_ok=True)
    specs = [
        ("demo_pothole.jpg", (180, 83, 9), "Demo Hazard Photo (Placeholder)"),
        ("demo_crossing.jpg", (29, 78, 216), "Demo Missing Crossing (Placeholder)"),
        ("demo_footpath.jpg", (185, 28, 28), "Demo Blocked Footpath (Placeholder)"),
        ("demo_repair_after.jpg", (21, 128, 61), "Demo After-Repair Photo (Placeholder)"),
    ]
    paths: list[Path] = []
    for fname, color, label in specs:
        p = sample_dir / fname
        if not p.exists():
            img = Image.new("RGB", (800, 500), color=color)
            draw = ImageDraw.Draw(img)
            draw.rectangle([24, 24, 776, 476], outline=(255, 255, 255), width=4)
            draw.text((48, 220), f"PagPahiya Sample: {label}", fill=(255, 255, 255))
            img.save(p, format="JPEG", quality=85)
        paths.append(p)
    return paths[:3], paths[3]


def _copy_to_uploads(src: Path) -> tuple[str, str]:
    file_id = uuid.uuid4().hex
    rel_full = f"photos/{file_id}.jpg"
    rel_thumb = f"thumbs/{file_id}_thumb.jpg"
    full_dest = settings.upload_path / rel_full
    thumb_dest = settings.upload_path / rel_thumb
    full_dest.parent.mkdir(parents=True, exist_ok=True)
    thumb_dest.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(src) as img:
        img.save(full_dest, format="JPEG", quality=85)
        thumb = img.copy()
        thumb.thumbnail((400, 400))
        thumb.save(thumb_dest, format="JPEG", quality=85)
    return rel_full, rel_thumb


def seed() -> None:
    Base.metadata.create_all(bind=engine)
    before_samples, after_sample = _ensure_sample_photos()
    db = SessionLocal()

    try:
        # 1. Agencies (4)
        agencies_spec = [
            ("Indore Municipal Corporation (Demo)", "municipal", "imc@indore.demo"),
            ("MP PWD Indore Division (Demo)", "pwd", "pwd@indore.demo"),
            ("NHAI Corridor Unit (Demo)", "nhai", "nhai@indore.demo"),
            ("Indore Gram Panchayat (Demo)", "panchayat", "panchayat@indore.demo"),
        ]
        agencies: dict[str, Agency] = {}
        for name, atype, _ in agencies_spec:
            ag = db.query(Agency).filter(Agency.name == name).first()
            if not ag:
                ag = Agency(name=name, type=atype)
                db.add(ag)
                db.flush()
            agencies[atype] = ag

        # 2. Users: 1 admin + 1 officer per agency
        admin_email = "admin@indore.demo"
        if not db.query(User).filter(User.email == admin_email).first():
            db.add(
                User(
                    name="Demo Ward Admin",
                    email=admin_email,
                    password_hash=hash_password(settings.SEED_ADMIN_PASSWORD),
                    role="admin",
                    agency_id=None,
                    active=True,
                )
            )
        for name, atype, email in agencies_spec:
            if not db.query(User).filter(User.email == email).first():
                db.add(
                    User(
                        name=f"{atype.upper()} Officer",
                        email=email,
                        password_hash=hash_password(settings.SEED_OFFICER_PASSWORD),
                        role="officer",
                        agency_id=agencies[atype].id,
                        active=True,
                    )
                )

        # 3. 6 Road Segments (leaving north-east pocket around 22.7285, 75.8685 uncovered)
        segments_spec = [
            ("Central Ward MG Road", 22.7196, 75.8577, 400.0, "municipal"),
            ("School Zone South", 22.7160, 75.8550, 350.0, "municipal"),
            ("PWD Arterial Link", 22.7225, 75.8520, 450.0, "pwd"),
            ("PWD Ring Approach", 22.7145, 75.8620, 400.0, "pwd"),
            ("NHAI Bypass Stretch", 22.7115, 75.8580, 500.0, "nhai"),
            ("Panchayat Feeder Lane", 22.7240, 75.8615, 300.0, "panchayat"),
        ]
        for sname, slat, slng, srad, atype in segments_spec:
            if not db.query(RoadSegment).filter(RoadSegment.name == sname).first():
                db.add(
                    RoadSegment(
                        name=sname,
                        center_lat=slat,
                        center_lng=slng,
                        radius_m=srad,
                        agency_id=agencies[atype].id,
                    )
                )

        # 4. 8 Fictional Places
        places_spec = [
            ("Demo School A", "school", 22.7198, 75.8579),
            ("Demo School B", "school", 22.7162, 75.8552),
            ("Demo Market Chowk", "market", 22.7205, 75.8565),
            ("Demo Bus Stop North", "bus_stop", 22.7228, 75.8524),
            ("Demo Bus Stop South", "bus_stop", 22.7148, 75.8618),
            ("Demo Railway Station", "station", 22.7180, 75.8605),
            ("Demo Temple Corner", "worship", 22.7238, 75.8612),
            ("Demo Market East", "market", 22.7282, 75.8680),
        ]
        for pname, ptype, plat, plng in places_spec:
            if not db.query(Place).filter(Place.name == pname).first():
                db.add(Place(name=pname, type=ptype, lat=plat, lng=plng))

        db.commit()

        # 5. 20 Demo Cases across all statuses and priorities (including overdue)
        if db.query(Case).filter(Case.is_demo.is_(True)).count() >= 20:
            print("Seed already present (20+ demo cases). Nothing to duplicate.")
            return

        now = datetime.now(timezone.utc)
        demo_cases = [
            ("PP-CASE-0001", "missing_crossing", "No zebra crossing outside Demo School A", 22.7197, 75.8578, "assigned", "municipal", 3, 2, 1),
            ("PP-CASE-0002", "unsafe_junction", "Blind turn at Demo Market Chowk", 22.7204, 75.8566, "in_progress", "municipal", -3, 4, 2),
            ("PP-CASE-0003", "blocked_footpath", "Vendors & parked bikes blocking footpath", 22.7161, 75.8551, "assigned", "municipal", -9, 5, 1),
            ("PP-CASE-0004", "pothole", "Deep crater on two-wheeler lane", 22.7224, 75.8521, "repair_submitted", "pwd", 5, 2, 3),
            ("PP-CASE-0005", "poor_lighting", "Dark stretch near Demo Bus Stop South", 22.7146, 75.8621, "repair_submitted", "pwd", 4, 1, 10),
            ("PP-CASE-0006", "faded_crossing", "Faded pedestrian stripes at station road", 22.7181, 75.8604, "verified_closed", "municipal", 10, 3, 0),
            ("PP-CASE-0007", "obstruction_into_traffic", "Construction debris jutting into lane", 22.7116, 75.8581, "reopened", "nhai", 3, 4, 1),
            ("PP-CASE-0008", "damaged_footpath", "Broken slab over open drain", 22.7239, 75.8614, "assigned", "panchayat", 12, 1, 0),
            ("PP-CASE-0009", "pothole", "Uncovered pocket pothole near Demo Market East", 22.7285, 75.8685, "reported", None, None, 2, 0),
            ("PP-CASE-0010", "missing_crossing", "Uncovered crossing request in northeast pocket", 22.7286, 75.8682, "reported", None, None, 1, 0),
            ("PP-CASE-0011", "other", "Duplicate test report spam", 22.7241, 75.8616, "rejected", None, None, 1, 0),
            ("PP-CASE-0012", "unsafe_junction", "Missing convex mirror at school corner", 22.7163, 75.8553, "in_progress", "municipal", -2, 3, 1),
            ("PP-CASE-0013", "poor_lighting", "Non-working streetlamp on feeder lane", 22.7242, 75.8617, "assigned", "panchayat", 14, 1, 0),
            ("PP-CASE-0014", "pothole", "Wheel-trap pothole near bypass merge", 22.7118, 75.8583, "in_progress", "nhai", -8, 4, 2),
            ("PP-CASE-0015", "blocked_footpath", "Utility pole blocking wheelchair & stroller path", 22.7195, 75.8576, "verified_closed", "municipal", 7, 2, 0),
            ("PP-CASE-0016", "faded_crossing", "Faded crossing outside Demo Bus Stop North", 22.7227, 75.8523, "assigned", "pwd", 10, 2, 0),
            ("PP-CASE-0017", "damaged_footpath", "Uneven paver blocks tripping pedestrians", 22.7202, 75.8568, "in_progress", "municipal", 6, 2, 0),
            ("PP-CASE-0018", "obstruction_into_traffic", "Low-hanging cable across two-wheeler lane", 22.7147, 75.8619, "reopened", "pwd", -1, 3, 1),
            ("PP-CASE-0019", "other", "Standing water on curve", 22.7237, 75.8611, "assigned", "panchayat", 20, 1, 0),
            ("PP-CASE-0020", "missing_crossing", "Pedestrian refuge needed at arterial link", 22.7223, 75.8519, "repair_submitted", "pwd", 6, 3, 2),
        ]

        # Phase 2 demo examples for new statuses (clearly labelled not computed from video)
        phase2_demo_cases = [
            ("PP-CASE-0021", "missing_crossing", "Demo data (not computed from video): High-speed crossing still risky", 22.7199, 75.8580, "repaired_still_risky", "municipal", 3, 4, 2),
            ("PP-CASE-0022", "unsafe_junction", "Demo data (not computed from video): Junction awaiting enough crossings", 22.7206, 75.8568, "not_enough_data", "municipal", 4, 3, 1),
        ]
        demo_cases.extend(phase2_demo_cases)

        for idx, (pub_id, cat, title, lat, lng, st, ag_type, due_offset, sup_count, age_days) in enumerate(demo_cases):
            if db.query(Case).filter(Case.public_id == pub_id).first():
                continue

            created_dt = now - timedelta(days=max(1, age_days + 2))
            score, band, breakdown = compute_priority(
                db,
                category=cat,
                lat=lat,
                lng=lng,
                supporters_count=sup_count,
                created_at=created_dt,
                now=now,
            )

            esc_level = 0
            due_dt = None
            if due_offset is not None:
                due_dt = now + timedelta(days=due_offset)
                if st in {"assigned", "in_progress", "reopened"} and due_offset < 0:
                    esc_level = 2 if abs(due_offset) > 7 else 1

            c = Case(
                public_id=pub_id,
                category=cat,
                title=title,
                description=f"Demo incident ({pub_id}): {title}. Marked as demo data for evaluation.",
                lat=lat,
                lng=lng,
                address_note="Indore Demo Ward",
                status=st,
                priority_score=score,
                priority_band=band,
                score_breakdown=breakdown,
                agency_id=agencies[ag_type].id if ag_type else None,
                assigned_at=(created_dt + timedelta(hours=1)) if ag_type else None,
                due_at=due_dt,
                escalation_level=esc_level,
                repair_submitted_at=(now - timedelta(days=age_days)) if st in {"repair_submitted", "verified_closed"} else None,
                closed_at=now if st == "verified_closed" else None,
                reopen_count=1 if st in {"reopened", "repaired_still_risky"} else 0,
                repair_round=1 if st in {"repair_submitted", "verified_closed", "reopened", "repaired_still_risky", "not_enough_data"} else 0,
                reject_reason="Demo rejected spam entry" if st == "rejected" else None,
                requires_safety_proof=st in {"repaired_still_risky", "not_enough_data"},
                safety_proof_verdict=(
                    "still_risky" if st == "repaired_still_risky"
                    else "not_enough_data" if st == "not_enough_data"
                    else None
                ),
                is_demo=True,
                created_at=created_dt,
            )
            db.add(c)
            db.flush()

            rep = Report(
                case_id=c.id,
                tracking_code=f"PP-TRK-DEMO{idx+1:04d}",
                description=c.description,
                device_hash=hash_device_id(f"demo-reporter-{idx}"),
            )
            db.add(rep)
            db.flush()

            for s_i in range(sup_count):
                db.add(
                    Support(
                        case_id=c.id,
                        device_hash=hash_device_id(f"demo-sup-{idx}-{s_i}"),
                    )
                )

            rel_full, rel_thumb = _copy_to_uploads(before_samples[idx % len(before_samples)])
            db.add(
                Photo(
                    case_id=c.id,
                    report_id=rep.id,
                    kind="report",
                    file_path=rel_full,
                    thumb_path=rel_thumb,
                    approved=(st != "reported"),
                    uploaded_by="demo-citizen",
                )
            )
            if st in {"repair_submitted", "verified_closed"}:
                r_full, r_thumb = _copy_to_uploads(after_sample)
                db.add(
                    Photo(
                        case_id=c.id,
                        report_id=None,
                        kind="repair",
                        file_path=r_full,
                        thumb_path=r_thumb,
                        approved=(st == "verified_closed"),
                        uploaded_by="demo-officer",
                        auto_blurred=True,
                    )
                )

            db.add(
                CaseEvent(
                    case_id=c.id,
                    actor="demo-seed",
                    type="case_reported",
                    from_status=None,
                    to_status=st,
                    note=f"Demo case initialized in '{st}' state.",
                    is_public=True,
                )
            )
            if st == "verified_closed":
                db.add(
                    Confirmation(
                        case_id=c.id,
                        repair_round=1,
                        device_hash=hash_device_id(f"demo-reporter-{idx}"),
                        verdict="fixed",
                        is_reporter=True,
                        comment="Verified fixed in demo data.",
                    )
                )

        db.commit()
        print("Seeded PagPahiya demo ward successfully (4 agencies, 5 staff, 6 segments, 8 places, 20 cases).")
    finally:
        db.close()


if __name__ == "__main__":
    seed()
