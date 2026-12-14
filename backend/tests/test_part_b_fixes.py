import io
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.api.deps import limiter
from app.core.config import Settings, settings
from app.core.database import Base, get_db
from app.core.security import hash_device_id, hash_password
from app.main import app
from app.models import Agency, Case, Place, Report, Support, User
from app.services.duplicates import join_existing_case
from app.services.escalation import recalculate_all_open_priorities
from app.services.lifecycle import confirm_repair


def _jpeg_bytes() -> bytes:
    img = Image.new("RGB", (200, 150), color=(40, 120, 200))
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


@pytest.fixture()
def client_ctx(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "part_b.db"
    engine = create_engine(
        f"sqlite:///{db_file.as_posix()}",
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(bind=engine)
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    upload_dir = tmp_path / "uploads"
    upload_dir.mkdir(parents=True, exist_ok=True)
    monkeypatch.setattr(settings, "UPLOAD_DIR", str(upload_dir))
    limiter.reset()

    def override_get_db():
        db = SessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db

    db = SessionLocal()
    a1 = Agency(name="IMC", type="municipal")
    a2 = Agency(name="PWD", type="pwd")
    db.add_all([a1, a2])
    db.flush()
    admin = User(name="Admin", email="admin@b.in", password_hash=hash_password("pw"), role="admin")
    off1 = User(name="Off1", email="off1@b.in", password_hash=hash_password("pw"), role="officer", agency_id=a1.id)
    off2 = User(name="Off2", email="off2@b.in", password_hash=hash_password("pw"), role="officer", agency_id=a2.id)
    db.add_all([admin, off1, off2])
    db.commit()
    ids = {"a1": a1.id, "a2": a2.id}
    db.close()

    with TestClient(app) as client:
        yield client, SessionLocal, upload_dir, ids

    app.dependency_overrides.clear()
    engine.dispose()


def _login(client: TestClient, email: str) -> str:
    r = client.post("/api/auth/login", json={"email": email, "password": "pw"})
    assert r.status_code == 200
    return r.json()["access_token"]


def test_b2_officer_blocked_from_other_agency_unapproved_photo(client_ctx):
    client, _, _, ids = client_ctx
    adm_tok = _login(client, "admin@b.in")
    off2_tok = _login(client, "off2@b.in")

    r = client.post(
        "/api/reports",
        headers={"X-Device-Id": "dev-b2"},
        data={
            "category": "pothole",
            "title": "Agency 1 pothole",
            "description": "Deep pothole near school",
            "lat": "22.7196",
            "lng": "75.8577",
        },
        files=[("photos", ("p.jpg", _jpeg_bytes(), "image/jpeg"))],
    )
    assert r.status_code == 201
    pub_id = r.json()["public_id"]

    # Assign to agency 1
    assert (
        client.post(
            f"/api/admin/cases/{pub_id}/assign",
            headers={"Authorization": f"Bearer {adm_tok}"},
            json={"agency_id": ids["a1"]},
        ).status_code
        == 200
    )

    pending = client.get("/api/admin/photos/pending", headers={"Authorization": f"Bearer {adm_tok}"}).json()
    photo_id = pending[0]["id"]

    # Officer 2 (agency 2) must get 403 on unapproved photo of agency 1
    r_file = client.get(f"/api/photos/{photo_id}/file", headers={"Authorization": f"Bearer {off2_tok}"})
    assert r_file.status_code == 403


def test_b3_join_restrictions_and_only_original_reporter_closes_alone(client_ctx):
    client, SessionLocal, _, ids = client_ctx
    adm_tok = _login(client, "admin@b.in")
    off1_tok = _login(client, "off1@b.in")

    # Original report
    r1 = client.post(
        "/api/reports",
        headers={"X-Device-Id": "orig-dev"},
        data={
            "category": "pothole",
            "title": "Original pothole",
            "description": "Original citizen description here",
            "lat": "22.7196",
            "lng": "75.8577",
        },
    )
    assert r1.status_code == 201
    pub_id = r1.json()["public_id"]

    # Joining with wrong category must fail
    r_bad_cat = client.post(
        "/api/reports",
        headers={"X-Device-Id": "join-dev"},
        data={
            "category": "poor_lighting",
            "title": "Wrong category join",
            "description": "Should fail because category differs",
            "lat": "22.7196",
            "lng": "75.8577",
            "join_case_id": pub_id,
        },
    )
    assert r_bad_cat.status_code in (400, 409)

    # Joining from >30m away must fail
    r_far = client.post(
        "/api/reports",
        headers={"X-Device-Id": "join-dev"},
        data={
            "category": "pothole",
            "title": "Too far join",
            "description": "Should fail because over 30m away",
            "lat": "22.7250",
            "lng": "75.8577",
            "join_case_id": pub_id,
        },
    )
    assert r_far.status_code in (400, 409)

    # Valid join within 30m, same category
    r_join = client.post(
        "/api/reports",
        headers={"X-Device-Id": "join-dev"},
        data={
            "category": "pothole",
            "title": "Valid join",
            "description": "I also nearly fell here yesterday",
            "lat": "22.7197",
            "lng": "75.8577",
            "join_case_id": pub_id,
        },
    )
    assert r_join.status_code == 201
    join_trk = r_join.json()["tracking_code"]

    # Assign, start, submit repair
    client.post(f"/api/admin/cases/{pub_id}/assign", headers={"Authorization": f"Bearer {adm_tok}"}, json={"agency_id": ids["a1"]})
    client.post(f"/api/staff/cases/{pub_id}/start", headers={"Authorization": f"Bearer {off1_tok}"})
    client.post(
        f"/api/staff/cases/{pub_id}/repair",
        headers={"Authorization": f"Bearer {off1_tok}"},
        data={"note": "Filled pothole"},
        files={"photo": ("after.jpg", _jpeg_bytes(), "image/jpeg")},
    )

    # Joiner's tracking code must NOT close the case alone
    r_conf = client.post(
        f"/api/cases/{pub_id}/confirm",
        headers={"X-Device-Id": "join-dev"},
        json={"verdict": "fixed", "comment": "Joiner trying to close", "tracking_code": join_trk},
    )
    assert r_conf.status_code != 200 or r_conf.json()["status"] != "verified_closed"


def test_b5_rate_limit_cannot_be_bypassed_by_changing_device_id(client_ctx):
    client, _, _, _ = client_ctx
    for i in range(5):
        r = client.post(
            "/api/reports",
            headers={"X-Device-Id": f"rotating-dev-{i}", "X-Forwarded-For": f"10.0.0.{i}"},
            data={
                "category": "pothole",
                "title": f"Pothole number {i}",
                "description": "Valid description length here",
                "lat": f"22.7{i}00",
                "lng": "75.8577",
            },
        )
        assert r.status_code == 201

    # 6th request from same real IP with new X-Device-Id and spoofed X-Forwarded-For must be rate-limited
    r6 = client.post(
        "/api/reports",
        headers={"X-Device-Id": "rotating-dev-99", "X-Forwarded-For": "10.0.0.99"},
        data={
            "category": "pothole",
            "title": "Pothole number 6",
            "description": "Valid description length here",
            "lat": "22.7900",
            "lng": "75.8577",
        },
    )
    assert r6.status_code == 429


def test_b6_validation_and_cleanup_on_failure(client_ctx):
    client, _, upload_dir, _ = client_ctx
    # lat=999 rejected
    r = client.post(
        "/api/reports",
        headers={"X-Device-Id": "val-dev"},
        data={
            "category": "pothole",
            "title": "Bad latitude",
            "description": "Valid description length here",
            "lat": "999",
            "lng": "75.8577",
        },
    )
    assert r.status_code in (400, 422)

    # Whitespace-only title rejected
    r2 = client.post(
        "/api/reports",
        headers={"X-Device-Id": "val-dev"},
        data={
            "category": "pothole",
            "title": "   ",
            "description": "Valid description length here",
            "lat": "22.7196",
            "lng": "75.8577",
        },
    )
    assert r2.status_code in (400, 422)

    # If 2nd photo is invalid, 1st saved photo must be cleaned up
    r3 = client.post(
        "/api/reports",
        headers={"X-Device-Id": "val-dev"},
        data={
            "category": "pothole",
            "title": "Partial fail",
            "description": "Valid description length here",
            "lat": "22.7196",
            "lng": "75.8577",
        },
        files=[
            ("photos", ("good.jpg", _jpeg_bytes(), "image/jpeg")),
            ("photos", ("bad.jpg", b"not-an-image", "image/jpeg")),
        ],
    )
    assert r3.status_code == 400
    saved_files = list((upload_dir / "photos").glob("*")) if (upload_dir / "photos").exists() else []
    assert saved_files == []


def test_b7_strict_admin_settings_validation(client_ctx):
    client, _, _, _ = client_ctx
    adm_tok = _login(client, "admin@b.in")
    adm_hdr = {"Authorization": f"Bearer {adm_tok}"}

    # Unknown key rejected
    r1 = client.put("/api/admin/settings", headers=adm_hdr, json={"unknown_key": 123})
    assert r1.status_code == 422

    # Weights not summing to 1 rejected
    r2 = client.put(
        "/api/admin/settings",
        headers=adm_hdr,
        json={"weights": {"near_miss_or_crash": 0.9, "seriousness": 0.9, "exposure": 0.1, "repeat_and_age": 0.1}},
    )
    assert r2.status_code == 422

    # medium >= high rejected
    r3 = client.put(
        "/api/admin/settings",
        headers=adm_hdr,
        json={"thresholds": {"high": 40, "medium": 60}},
    )
    assert r3.status_code == 422


def test_b8_b9_deadline_shortens_and_escalation_resets_on_reopen(client_ctx):
    _, SessionLocal, _, ids = client_ctx
    db = SessionLocal()
    now = datetime(2026, 12, 1, 10, 0, tzinfo=timezone.utc)
    db.add(Place(name="Demo Market", type="market", lat=22.7501, lng=75.8900))
    c = Case(
        public_id="PP-CASE-0500",
        category="unsafe_junction",  # seriousness 85 + market 50 + repeat 100 -> high
        title="Dark junction",
        description="Needs streetlamp",
        lat=22.7500,
        lng=75.8900,
        status="assigned",
        priority_score=50.0,
        priority_band="medium",
        agency_id=ids["a1"],
        assigned_at=now,
        due_at=now + timedelta(days=15),
        escalation_level=2,
        created_at=now - timedelta(days=30),
    )
    db.add(c)
    db.flush()
    rep_hash = hash_device_id("rep-b8")
    db.add(Report(case_id=c.id, tracking_code="PP-TRK-B8000001", description="d", device_hash=rep_hash))
    for i in range(10):
        db.add(Support(case_id=c.id, device_hash=hash_device_id(f"sup-b8-{i}")))
    db.commit()

    # Daily recalculation raises band to high -> due_at must shorten from 15d to 7d
    recalculate_all_open_priorities(db, now=now)
    db.refresh(c)
    assert c.priority_band == "high"
    assert c.due_at.replace(tzinfo=timezone.utc) == now + timedelta(days=7)

    # Reopen resets escalation_level to 0
    c.status = "repair_submitted"
    c.repair_round = 1
    db.commit()
    confirm_repair(
        db,
        case=c,
        verdict="not_fixed",
        comment="Still dark",
        device_hash=rep_hash,
        tracking_code="PP-TRK-B8000001",
        now=now,
    )
    db.refresh(c)
    assert c.status == "reopened"
    assert c.escalation_level == 0
    db.close()


def test_b11_default_secrets_rejected_outside_dev():
    with pytest.raises(ValueError):
        Settings(ENVIRONMENT="production", JWT_SECRET="change-me-to-a-long-random-secret-in-production")
    with pytest.raises(ValueError):
        Settings(ENVIRONMENT="production", DEVICE_HASH_SALT="dev-pagpahiya-device-salt-2027")
