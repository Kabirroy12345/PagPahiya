from datetime import datetime, timedelta, timezone
import io
from pathlib import Path

import pytest
cv2 = pytest.importorskip("cv2")
from fastapi.testclient import TestClient
import numpy as np
from PIL import Image
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.api.deps import limiter
from app.core.config import ROOT_DIR, settings
from app.core.database import Base, get_db
from app.core.security import hash_password
from app.main import app
from app.models import (
    Agency,
    Case,
    NearMissEvent,
    ProcessingJob,
    SafetyVideo,
    User,
)
from app.services.escalation import recalculate_all_open_priorities
from app.services.safety_proof import apply_safety_review_outcome
from app.services.safety_worker import requeue_interrupted_jobs


def _make_jpeg_bytes() -> bytes:
    img = Image.new("RGB", (320, 240), color=(40, 100, 180))
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


def _make_mp4_bytes(tmp_path: Path, frames: int = 10) -> bytes:
    p = tmp_path / "sample.mp4"
    writer = cv2.VideoWriter(str(p), cv2.VideoWriter_fourcc(*"mp4v"), 10.0, (320, 240))
    for i in range(frames):
        frame = np.zeros((240, 320, 3), dtype=np.uint8)
        cv2.putText(frame, f"F{i}", (20, 120), cv2.FONT_HERSHEY_SIMPLEX, 1.0, (255, 255, 255), 2)
        writer.write(frame)
    writer.release()
    return p.read_bytes()


@pytest.fixture()
def sp_ctx(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "sp_test.db"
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
    admin = User(name="Admin", email="adm@sp.in", password_hash=hash_password("pw"), role="admin")
    off1 = User(name="Off1", email="off1@sp.in", password_hash=hash_password("pw"), role="officer", agency_id=a1.id)
    off2 = User(name="Off2", email="off2@sp.in", password_hash=hash_password("pw"), role="officer", agency_id=a2.id)
    db.add_all([admin, off1, off2])
    db.commit()
    ids = {"a1": a1.id, "a2": a2.id}
    db.close()

    with TestClient(app) as client:
        yield client, SessionLocal, tmp_path, ids

    app.dependency_overrides.clear()
    engine.dispose()


def _login(client: TestClient, email: str) -> str:
    r = client.post("/api/auth/login", json={"email": email, "password": "pw"})
    assert r.status_code == 200
    return r.json()["access_token"]


def _setup_high_crossing_case(client: TestClient, adm_tok: str, off1_tok: str, a1_id: str, dev_id: str) -> tuple[str, str]:
    r = client.post(
        "/api/reports",
        headers={"X-Device-Id": dev_id},
        data={
            "category": "missing_crossing",
            "title": "School crossing missing",
            "description": "High speed two wheelers near crossing",
            "lat": "22.7196",
            "lng": "75.8577",
        },
    )
    assert r.status_code == 201
    pub_id, trk = r.json()["public_id"], r.json()["tracking_code"]

    client.post(f"/api/admin/cases/{pub_id}/assign", headers={"Authorization": f"Bearer {adm_tok}"}, json={"agency_id": a1_id})
    client.post(f"/api/staff/cases/{pub_id}/start", headers={"Authorization": f"Bearer {off1_tok}"})
    client.post(
        f"/api/staff/cases/{pub_id}/repair",
        headers={"Authorization": f"Bearer {off1_tok}"},
        data={"note": "Painted crossing"},
        files={"photo": ("after.jpg", _make_jpeg_bytes(), "image/jpeg")},
    )
    return pub_id, trk


def test_video_upload_permissions_and_corrupt_rejection(sp_ctx):
    client, _, tmp_path, ids = sp_ctx
    adm_tok = _login(client, "adm@sp.in")
    off1_tok = _login(client, "off1@sp.in")
    off2_tok = _login(client, "off2@sp.in")

    pub_id, _ = _setup_high_crossing_case(client, adm_tok, off1_tok, ids["a1"], "dev-sp-1")

    # Corrupt non-video rejected
    r_bad = client.post(
        f"/api/staff/cases/{pub_id}/videos",
        headers={"Authorization": f"Bearer {off1_tok}"},
        data={"kind": "before", "recorded_at": "2026-12-10T09:00:00Z"},
        files={"file": ("fake.mp4", b"not a real video", "video/mp4")},
    )
    assert r_bad.status_code == 400

    # Officer from agency 2 blocked
    mp4 = _make_mp4_bytes(tmp_path)
    r_forbid = client.post(
        f"/api/staff/cases/{pub_id}/videos",
        headers={"Authorization": f"Bearer {off2_tok}"},
        data={"kind": "before", "recorded_at": "2026-12-10T09:00:00Z"},
        files={"file": ("before.mp4", mp4, "video/mp4")},
    )
    assert r_forbid.status_code == 403

    # Officer 1 uploads valid video and sets zone
    r_ok = client.post(
        f"/api/staff/cases/{pub_id}/videos",
        headers={"Authorization": f"Bearer {off1_tok}"},
        data={"kind": "before", "recorded_at": "2026-12-10T09:00:00Z"},
        files={"file": ("before.mp4", mp4, "video/mp4")},
    )
    assert r_ok.status_code == 201
    vid_id = r_ok.json()["id"]

    # Frame accessible to off1, forbidden to off2
    assert client.get(f"/api/staff/videos/{vid_id}/frame", headers={"Authorization": f"Bearer {off1_tok}"}).status_code == 200
    assert client.get(f"/api/staff/videos/{vid_id}/frame", headers={"Authorization": f"Bearer {off2_tok}"}).status_code == 403


def test_both_closing_orders_still_risky_and_priority_persistence(sp_ctx):
    client, SessionLocal, tmp_path, ids = sp_ctx
    adm_tok = _login(client, "adm@sp.in")
    off1_tok = _login(client, "off1@sp.in")

    # Case A: Citizen confirms FIRST, then Safety Proof passes -> verified_closed
    pub_a, trk_a = _setup_high_crossing_case(client, adm_tok, off1_tok, ids["a1"], "dev-order-a")
    db = SessionLocal()
    case_a = db.query(Case).filter(Case.public_id == pub_a).first()
    case_a.requires_safety_proof = True
    db.commit()
    db.close()

    # Citizen confirms fixed first -> stays repair_submitted because safety proof hasn't passed
    r_cit = client.post(
        f"/api/cases/{pub_a}/confirm",
        headers={"X-Device-Id": "dev-order-a"},
        json={"verdict": "fixed", "comment": "Looks painted", "tracking_code": trk_a},
    )
    assert r_cit.status_code == 200
    assert r_cit.json()["status"] == "repair_submitted"
    assert r_cit.json()["citizen_confirmed_at"] is not None

    # Create before (40 crossings, 4 near-misses = 10/100) and after (40 crossings, 1 near-miss = 2.5/100)
    db = SessionLocal()
    case_a = db.query(Case).filter(Case.public_id == pub_a).first()
    now = datetime(2026, 12, 10, 9, 0, tzinfo=timezone.utc)
    vb = SafetyVideo(
        case_id=case_a.id, kind="before", repair_round=0, recorded_at=now,
        duration_s=60, width=320, height=240, file_path="v/b.mp4", frame_path="f/b.jpg",
        walker_crossings=40, uploaded_by="Off1", reviewed_by="Off1", reviewed_at=now,
    )
    va = SafetyVideo(
        case_id=case_a.id, kind="after", repair_round=1, recorded_at=now + timedelta(hours=1),
        duration_s=60, width=320, height=240, file_path="v/a.mp4", frame_path="f/a.jpg",
        walker_crossings=40, uploaded_by="Off1", reviewed_by="Off1", reviewed_at=now,
    )
    db.add_all([vb, va])
    db.flush()
    db.add(ProcessingJob(video_id=vb.id, case_id=case_a.id, status="done", progress=100))
    db.add(ProcessingJob(video_id=va.id, case_id=case_a.id, status="done", progress=100))
    for i in range(4):
        db.add(NearMissEvent(video_id=vb.id, case_id=case_a.id, event_time_s=5.0 + i, pet_s=1.0, review_status="confirmed"))
    ev_after = NearMissEvent(video_id=va.id, case_id=case_a.id, event_time_s=8.0, pet_s=1.1, review_status="pending")
    db.add(ev_after)
    db.commit()
    ev_after_id = ev_after.id
    va_id = va.id
    db.close()

    # Reviewing last pending event by admin -> resets video reviewed state, then admin marks video reviewed -> passes (75% reduction) -> closes Case A!
    r_rev = client.post(
        f"/api/staff/events/{ev_after_id}/review",
        headers={"Authorization": f"Bearer {adm_tok}"},
        json={"review_status": "confirmed", "review_note": "Confirmed 1 event"},
    )
    assert r_rev.status_code == 200
    r_mark = client.post(
        f"/api/staff/videos/{va_id}/mark-reviewed",
        headers={"Authorization": f"Bearer {adm_tok}"},
    )
    assert r_mark.status_code == 200
    assert r_mark.json()["comparison"]["verdict"] == "passed"

    case_a_detail = client.get(f"/api/cases/{pub_a}").json()
    assert case_a_detail["status"] == "verified_closed"
    # near_miss_rate preserved across daily priority recalculation
    db = SessionLocal()
    case_a = db.query(Case).filter(Case.public_id == pub_a).first()
    assert case_a.near_miss_rate == 2.5
    recalculate_all_open_priorities(db)
    db.refresh(case_a)
    assert case_a.near_miss_rate == 2.5
    db.close()

    # Case B: Safety Proof passes FIRST, then Citizen confirms -> verified_closed
    pub_b, trk_b = _setup_high_crossing_case(client, adm_tok, off1_tok, ids["a1"], "dev-order-b")
    db = SessionLocal()
    case_b = db.query(Case).filter(Case.public_id == pub_b).first()
    case_b.requires_safety_proof = True
    vb2 = SafetyVideo(
        case_id=case_b.id, kind="before", repair_round=0, recorded_at=now,
        duration_s=60, width=320, height=240, file_path="v/b2.mp4", frame_path="f/b2.jpg",
        walker_crossings=40, uploaded_by="Off1", reviewed_by="Off1", reviewed_at=now,
    )
    va2 = SafetyVideo(
        case_id=case_b.id, kind="after", repair_round=1, recorded_at=now,
        duration_s=60, width=320, height=240, file_path="v/a2.mp4", frame_path="f/a2.jpg",
        walker_crossings=40, uploaded_by="Off1", reviewed_by="Off1", reviewed_at=now,
    )
    db.add_all([vb2, va2])
    db.flush()
    db.add(ProcessingJob(video_id=vb2.id, case_id=case_b.id, status="done", progress=100))
    db.add(ProcessingJob(video_id=va2.id, case_id=case_b.id, status="done", progress=100))
    for i in range(4):
        db.add(NearMissEvent(video_id=vb2.id, case_id=case_b.id, event_time_s=5.0 + i, pet_s=1.0, review_status="confirmed"))
    db.commit()
    comp_b = apply_safety_review_outcome(db, case_b)
    assert comp_b["verdict"] == "passed"
    assert case_b.status == "repair_submitted"  # Waiting for citizen
    db.close()

    r_cit_b = client.post(
        f"/api/cases/{pub_b}/confirm",
        headers={"X-Device-Id": "dev-order-b"},
        json={"verdict": "fixed", "comment": "Safe now", "tracking_code": trk_b},
    )
    assert r_cit_b.status_code == 200
    assert r_cit_b.json()["status"] == "verified_closed"


def test_repaired_still_risky_and_requeue_interrupted_jobs(sp_ctx):
    client, SessionLocal, _, ids = sp_ctx
    adm_tok = _login(client, "adm@sp.in")
    off1_tok = _login(client, "off1@sp.in")

    pub_id, _ = _setup_high_crossing_case(client, adm_tok, off1_tok, ids["a1"], "dev-risky")
    db = SessionLocal()
    c = db.query(Case).filter(Case.public_id == pub_id).first()
    c.requires_safety_proof = True
    c.escalation_level = 2
    now = datetime(2026, 12, 10, 9, 0, tzinfo=timezone.utc)
    vb = SafetyVideo(
        case_id=c.id, kind="before", repair_round=0, recorded_at=now,
        duration_s=60, width=320, height=240, file_path="v/rb.mp4", frame_path="f/rb.jpg",
        walker_crossings=40, uploaded_by="Off1", reviewed_by="Off1", reviewed_at=now,
    )
    va = SafetyVideo(
        case_id=c.id, kind="after", repair_round=1, recorded_at=now,
        duration_s=60, width=320, height=240, file_path="v/ra.mp4", frame_path="f/ra.jpg",
        walker_crossings=40, uploaded_by="Off1", reviewed_by="Off1", reviewed_at=now,
    )
    db.add_all([vb, va])
    db.flush()
    j1 = ProcessingJob(video_id=vb.id, case_id=c.id, status="done", progress=100)
    j2 = ProcessingJob(video_id=va.id, case_id=c.id, status="done", progress=100)
    j_stuck = ProcessingJob(video_id=vb.id, case_id=c.id, status="running", progress=45, created_at=now - timedelta(minutes=5))
    # Keep j_done as latest on vb/va for review, test requeue on a separate job
    db.add_all([j_stuck, j1, j2])
    for i in range(4):
        db.add(NearMissEvent(video_id=vb.id, case_id=c.id, event_time_s=5.0 + i, pet_s=1.0, review_status="confirmed"))
        db.add(NearMissEvent(video_id=va.id, case_id=c.id, event_time_s=5.0 + i, pet_s=1.0, review_status="confirmed"))
    db.commit()

    # Requeue interrupted job
    assert requeue_interrupted_jobs(db) == 1
    db.refresh(j_stuck)
    assert j_stuck.status == "queued"

    # Outcome is still_risky -> repaired_still_risky, escalation reset
    comp = apply_safety_review_outcome(db, c)
    assert comp["verdict"] == "still_risky"
    assert c.status == "repaired_still_risky"
    assert c.escalation_level == 0
    db.close()

    # Officer can start work again from repaired_still_risky
    r_start = client.post(f"/api/staff/cases/{pub_id}/start", headers={"Authorization": f"Bearer {off1_tok}"})
    assert r_start.status_code == 200
    assert r_start.json()["status"] == "in_progress"

    # Admin can close without proof with reason
    r_close = client.post(
        f"/api/admin/cases/{pub_id}/close-without-proof",
        headers={"Authorization": f"Bearer {adm_tok}"},
        json={"reason": "Camera pole removed permanently by utility"},
    )
    assert r_close.status_code == 200
    assert r_close.json()["status"] == "verified_closed"
    assert r_close.json()["safety_proof_verdict"] == "closed_without_proof"


@pytest.mark.skipif(
    not (ROOT_DIR / "models" / "yolov8n.pt").exists(),
    reason="YOLO weights not pre-downloaded; skipping model inference test in CI.",
)
def test_yolo_model_inference_smoke(tmp_path: Path):
    from ultralytics import YOLO

    model = YOLO(str(ROOT_DIR / "models" / "yolov8n.pt"))
    img = np.zeros((320, 320, 3), dtype=np.uint8)
    res = model.predict(img, device="cpu", verbose=False)
    assert len(res) == 1
