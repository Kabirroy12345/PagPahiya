import asyncio
import io
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi import UploadFile
from PIL import Image
from starlette.datastructures import Headers

from app.core.errors import AppError
from app.core.security import hash_device_id, hash_password
from app.models import Agency, Case, Place, Report, RoadSegment, Support, User
from app.services.assignment import admin_assign_case, auto_assign_case, maybe_shorten_deadline
from app.services.duplicates import find_duplicate_candidates, join_existing_case
from app.services.escalation import run_escalation
from app.services.lifecycle import confirm_repair, reject_case, start_work, submit_repair
from app.services.photos import process_and_save_photo
from app.services.priority import compute_priority


def _seed_agency_and_users(db):
    agency_a = Agency(name="Indore Municipal Corp", type="municipal")
    agency_b = Agency(name="PWD Indore", type="pwd")
    db.add_all([agency_a, agency_b])
    db.flush()

    admin = User(
        name="Admin User",
        email="admin@test.in",
        password_hash=hash_password("pass123"),
        role="admin",
        agency_id=None,
    )
    officer_a = User(
        name="Officer A",
        email="off_a@test.in",
        password_hash=hash_password("pass123"),
        role="officer",
        agency_id=agency_a.id,
    )
    officer_b = User(
        name="Officer B",
        email="off_b@test.in",
        password_hash=hash_password("pass123"),
        role="officer",
        agency_id=agency_b.id,
    )
    db.add_all([admin, officer_a, officer_b])
    db.commit()
    return agency_a, agency_b, admin, officer_a, officer_b


def test_priority_missing_factor_and_school_override(db_session):
    # School within 200 m of 22.7196, 75.8577
    school = Place(name="Demo School A", type="school", lat=22.7200, lng=75.8577)
    db_session.add(school)
    db_session.commit()

    # blocked_footpath has seriousness=70 (>=70) + school within 200m => forced High
    score, band, breakdown = compute_priority(
        db_session,
        category="blocked_footpath",
        lat=22.7196,
        lng=75.8577,
        supporters_count=1,
    )
    assert breakdown["factors"]["near_miss_or_crash"]["value"] is None
    assert breakdown["factors"]["near_miss_or_crash"]["status"] == "Not available yet"
    # Active weights: 0.25 + 0.25 + 0.15 = 0.65
    # Values: seriousness=70, exposure=70 (school), repeat_and_age=10
    expected = round((0.25 * 70 + 0.25 * 70 + 0.15 * 10) / 0.65, 2)
    assert score == expected
    assert band == "high"
    assert breakdown["override_applied"] is True

    # Low seriousness without school => not overridden
    score2, band2, breakdown2 = compute_priority(
        db_session,
        category="other",
        lat=22.8000,
        lng=75.9000,
        supporters_count=0,
    )
    assert breakdown2["override_applied"] is False
    assert band2 == "low"
    assert score2 < 40


def test_duplicate_radius_and_join(db_session):
    c1 = Case(
        public_id="PP-CASE-0001",
        category="pothole",
        title="Deep pothole",
        description="Dangerous for two wheelers",
        lat=22.7196,
        lng=75.8577,
        status="reported",
        priority_score=40.0,
        priority_band="medium",
    )
    db_session.add(c1)
    db_session.commit()

    # ~15 m away, same category -> found
    found = find_duplicate_candidates(db_session, 22.7197, 75.8577, "pothole")
    assert len(found) == 1
    assert found[0][0].id == c1.id

    # Different category -> not found
    assert find_duplicate_candidates(db_session, 22.7197, 75.8577, "poor_lighting") == []

    # ~200 m away -> not found
    assert find_duplicate_candidates(db_session, 22.7216, 75.8577, "pothole") == []

    # Join existing case
    case, report, added = join_existing_case(
        db_session,
        case=c1,
        description="Nearly skidded here",
        device_hash=hash_device_id("dev-1"),
    )
    assert added is True
    assert report.tracking_code.startswith("PP-TRK-")
    assert case.id == c1.id


def test_assignment_and_unassigned_and_deadlines(db_session):
    agency_a, _, admin, _, _ = _seed_agency_and_users(db_session)
    seg = RoadSegment(
        name="MG Road Segment",
        center_lat=22.7196,
        center_lng=75.8577,
        radius_m=300.0,
        agency_id=agency_a.id,
    )
    db_session.add(seg)
    db_session.commit()

    now = datetime(2026, 12, 1, 10, 0, tzinfo=timezone.utc)
    c_match = Case(
        public_id="PP-CASE-0001",
        category="unsafe_junction",
        title="Blind turn",
        description="No mirror or sign",
        lat=22.7200,
        lng=75.8577,
        status="reported",
        priority_score=70.0,
        priority_band="high",
    )
    c_nomatch = Case(
        public_id="PP-CASE-0002",
        category="pothole",
        title="Outer ring pothole",
        description="Outside segments",
        lat=22.8000,
        lng=75.9500,
        status="reported",
        priority_score=35.0,
        priority_band="low",
    )
    db_session.add_all([c_match, c_nomatch])
    db_session.flush()

    assert auto_assign_case(db_session, c_match, now=now) is True
    assert c_match.status == "assigned"
    assert c_match.agency_id == agency_a.id
    assert c_match.due_at == now + timedelta(days=7)

    assert auto_assign_case(db_session, c_nomatch, now=now) is False
    assert c_nomatch.status == "reported"
    assert c_nomatch.agency_id is None

    # Admin assigns c_nomatch and saves segment
    admin_assign_case(
        db_session,
        case=c_nomatch,
        agency_id=agency_a.id,
        actor_name=f"admin:{admin.name}",
        save_segment_name="Outer Ring",
        save_segment_radius_m=200.0,
        now=now,
    )
    assert c_nomatch.status == "assigned"
    assert c_nomatch.due_at.replace(tzinfo=timezone.utc) == now + timedelta(days=30)

    # Band rises -> deadline shortens, never lengthens
    maybe_shorten_deadline(db_session, c_nomatch, "high", now=now)
    assert c_nomatch.due_at.replace(tzinfo=timezone.utc) == now + timedelta(days=7)
    maybe_shorten_deadline(db_session, c_nomatch, "low", now=now)
    assert c_nomatch.due_at.replace(tzinfo=timezone.utc) == now + timedelta(days=7)


def test_escalation_idempotent(db_session):
    agency_a, _, _, _, _ = _seed_agency_and_users(db_session)
    due = datetime(2026, 12, 1, 10, 0, tzinfo=timezone.utc)
    c1 = Case(
        public_id="PP-CASE-0001",
        category="pothole",
        title="Overdue 2 days",
        description="Test",
        lat=22.7196,
        lng=75.8577,
        status="assigned",
        priority_score=50.0,
        priority_band="medium",
        agency_id=agency_a.id,
        due_at=due,
    )
    c2 = Case(
        public_id="PP-CASE-0002",
        category="pothole",
        title="Overdue 9 days",
        description="Test",
        lat=22.7196,
        lng=75.8577,
        status="in_progress",
        priority_score=50.0,
        priority_band="medium",
        agency_id=agency_a.id,
        due_at=due - timedelta(days=7),
    )
    db_session.add_all([c1, c2])
    db_session.commit()

    run_time = due + timedelta(days=2)
    res1 = run_escalation(db_session, now=run_time)
    assert res1["escalated_to_1"] == 1
    assert res1["escalated_to_2"] == 1

    # Running twice must not duplicate events
    res2 = run_escalation(db_session, now=run_time)
    assert res2["escalated_to_1"] == 0
    assert res2["escalated_to_2"] == 0
    assert len(c1.events) == 1
    assert len(c2.events) == 1


def test_lifecycle_transitions_agency_isolation_and_confirmations(db_session):
    agency_a, agency_b, admin, officer_a, officer_b = _seed_agency_and_users(db_session)
    c = Case(
        public_id="PP-CASE-0001",
        category="missing_crossing",
        title="School crossing",
        description="Missing zebra crossing",
        lat=22.7196,
        lng=75.8577,
        status="reported",
        priority_score=75.0,
        priority_band="high",
    )
    db_session.add(c)
    db_session.flush()

    rep_hash = hash_device_id("reporter-dev")
    sup1_hash = hash_device_id("supporter-1")
    sup2_hash = hash_device_id("supporter-2")
    db_session.add(Report(case_id=c.id, tracking_code="PP-TRK-AAAA1111", description="d", device_hash=rep_hash))
    db_session.add(Support(case_id=c.id, device_hash=sup1_hash))
    db_session.add(Support(case_id=c.id, device_hash=sup2_hash))
    db_session.commit()

    # Invalid transition: reported -> in_progress
    with pytest.raises(AppError) as exc:
        c.agency_id = agency_a.id
        start_work(db_session, case=c, officer=officer_a)
    assert exc.value.status_code == 409

    c.agency_id = None
    admin_assign_case(db_session, case=c, agency_id=agency_a.id, actor_name="admin")

    # Officer from another agency blocked
    with pytest.raises(AppError) as exc2:
        start_work(db_session, case=c, officer=officer_b)
    assert exc2.value.status_code == 403

    start_work(db_session, case=c, officer=officer_a)
    assert c.status == "in_progress"

    submit_repair(
        db_session,
        case=c,
        officer=officer_a,
        note="Painted crossing",
        file_path="photos/rep1.jpg",
        thumb_path="thumbs/rep1.jpg",
    )
    assert c.status == "repair_submitted"
    assert c.repair_round == 1

    # Supporter > 100 m away blocked
    with pytest.raises(AppError) as exc3:
        confirm_repair(
            db_session,
            case=c,
            verdict="fixed",
            comment="Far",
            device_hash=sup1_hash,
            lat=22.7300,
            lng=75.8577,
        )
    assert exc3.value.status_code == 403

    # Reporter says not_fixed -> reopens with half deadline (ceil(7/2)=4 days)
    confirm_repair(
        db_session,
        case=c,
        verdict="not_fixed",
        comment="Paint already faded",
        device_hash=rep_hash,
        tracking_code="PP-TRK-AAAA1111",
    )
    assert c.status == "reopened"
    assert c.reopen_count == 1

    # Reopened -> in_progress -> repair_submitted (round 2)
    start_work(db_session, case=c, officer=officer_a)
    submit_repair(
        db_session,
        case=c,
        officer=officer_a,
        note="Thermoplastic paint applied",
        file_path="photos/rep2.jpg",
        thumb_path="thumbs/rep2.jpg",
    )
    assert c.repair_round == 2

    # 1 supporter confirms fixed -> stays repair_submitted
    confirm_repair(
        db_session,
        case=c,
        verdict="fixed",
        comment="Looks good",
        device_hash=sup1_hash,
        lat=22.7196,
        lng=75.8577,
    )
    assert c.status == "repair_submitted"

    # 2nd supporter confirms fixed -> verified_closed
    confirm_repair(
        db_session,
        case=c,
        verdict="fixed",
        comment="Verified",
        device_hash=sup2_hash,
        lat=22.7197,
        lng=75.8577,
    )
    assert c.status == "verified_closed"


def test_reject_requires_reason(db_session):
    _, _, admin, _, _ = _seed_agency_and_users(db_session)
    c = Case(
        public_id="PP-CASE-0099",
        category="other",
        title="Spam",
        description="Spam",
        lat=22.7196,
        lng=75.8577,
        status="reported",
        priority_score=20.0,
        priority_band="low",
    )
    db_session.add(c)
    db_session.commit()

    with pytest.raises(AppError):
        reject_case(db_session, case=c, admin_user=admin, reason="   ")

    reject_case(db_session, case=c, admin_user=admin, reason="Duplicate test spam")
    assert c.status == "rejected"


def test_photo_validation_and_exif_removal(temp_upload_dir: Path):
    # 1. Fake image rejected
    fake_upload = UploadFile(
        file=io.BytesIO(b"not an image at all"),
        filename="fake.jpg",
        headers=Headers({"content-type": "image/jpeg"}),
    )
    with pytest.raises(AppError) as exc:
        asyncio.run(process_and_save_photo(fake_upload))
    assert exc.value.code == "INVALID_IMAGE"

    # 2. Real JPEG with EXIF -> EXIF stripped and resized
    img = Image.new("RGB", (2400, 1200), color=(20, 80, 160))
    exif = img.getexif()
    exif[0x010F] = "FakeCameraMaker"  # Make tag
    buf = io.BytesIO()
    img.save(buf, format="JPEG", exif=exif.tobytes())
    buf.seek(0)

    real_upload = UploadFile(
        file=buf,
        filename="road.jpg",
        headers=Headers({"content-type": "image/jpeg"}),
    )
    rel_full, rel_thumb, _, _ = asyncio.run(process_and_save_photo(real_upload))

    saved_full = temp_upload_dir / rel_full
    saved_thumb = temp_upload_dir / rel_thumb
    assert saved_full.exists()
    assert saved_thumb.exists()

    with Image.open(saved_full) as out_img:
        assert max(out_img.size) <= 1600
        assert len(out_img.getexif()) == 0
