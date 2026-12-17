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
from app.core.config import settings
from app.core.database import Base, get_db
from app.core.security import hash_password
from app.main import app
from app.models import Agency, Case, NearMissEvent, ProcessingJob, SafetyVideo, User
from app.services.blurring import YUNET_MODEL_PATH, YOLO_WEIGHTS_PATH, auto_blur_photo_file
from app.services.safety_geometry import Track, TrackPoint, count_zone_crossings


def _make_jpeg_bytes(w=320, h=240) -> bytes:
    img = Image.new("RGB", (w, h), color=(50, 110, 190))
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


def _make_mp4_bytes(tmp_path: Path, name="vid.mp4", frames=12) -> bytes:
    p = tmp_path / name
    writer = cv2.VideoWriter(str(p), cv2.VideoWriter_fourcc(*"mp4v"), 10.0, (320, 240))
    for i in range(frames):
        frame = np.zeros((240, 320, 3), dtype=np.uint8)
        cv2.putText(frame, f"F{i}", (20, 120), cv2.FONT_HERSHEY_SIMPLEX, 1.0, (255, 255, 255), 2)
        writer.write(frame)
    writer.release()
    return p.read_bytes()


@pytest.fixture()
def p3_ctx(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "p3_test.db"
    engine = create_engine(
        f"sqlite:///{db_file.as_posix()}",
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(bind=engine)
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    upload_dir = tmp_path / "uploads"
    upload_dir.mkdir(parents=True, exist_ok=True)
    monkeypatch.setattr(settings, "UPLOAD_DIR", str(upload_dir))
    monkeypatch.setattr(settings, "DISABLE_BACKGROUND_WORKERS", True, raising=False)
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
    db.add(a1)
    db.flush()
    admin = User(name="Admin", email="adm@p3.in", password_hash=hash_password("pw"), role="admin")
    off1 = User(name="Off1", email="off1@p3.in", password_hash=hash_password("pw"), role="officer", agency_id=a1.id)
    db.add_all([admin, off1])
    db.commit()
    ids = {"a1": a1.id}
    db.close()

    with TestClient(app) as client:
        yield client, SessionLocal, tmp_path, ids

    app.dependency_overrides.clear()
    engine.dispose()


def _login(client: TestClient, email: str) -> str:
    r = client.post("/api/auth/login", json={"email": email, "password": "pw"})
    assert r.status_code == 200
    return r.json()["access_token"]


def test_b3_repair_photo_requires_admin_approval_for_blurring(p3_ctx):
    client, _, _, ids = p3_ctx
    adm_tok = _login(client, "adm@p3.in")
    off1_tok = _login(client, "off1@p3.in")

    r = client.post(
        "/api/reports",
        headers={"X-Device-Id": "dev-b3-p3"},
        data={
            "category": "pothole",
            "title": "Road pothole",
            "description": "Deep pothole near school",
            "lat": "22.7196",
            "lng": "75.8577",
        },
    )
    pub_id = r.json()["public_id"]
    client.post(f"/api/admin/cases/{pub_id}/assign", headers={"Authorization": f"Bearer {adm_tok}"}, json={"agency_id": ids["a1"]})
    client.post(f"/api/staff/cases/{pub_id}/start", headers={"Authorization": f"Bearer {off1_tok}"})
    client.post(
        f"/api/staff/cases/{pub_id}/repair",
        headers={"Authorization": f"Bearer {off1_tok}"},
        data={"note": "Repaired surface"},
        files={"photo": ("after.jpg", _make_jpeg_bytes(), "image/jpeg")},
    )

    # Repair photo must appear in admin pending queue for blur review before becoming public
    pending = client.get("/api/admin/photos/pending", headers={"Authorization": f"Bearer {adm_tok}"}).json()
    assert any(p["case_public_id"] == pub_id and p["kind"] == "repair" for p in pending)


def test_b4_b5_not_enough_data_confirm_and_explicit_video_review_required(p3_ctx):
    client, SessionLocal, _, ids = p3_ctx
    adm_tok = _login(client, "adm@p3.in")
    off1_tok = _login(client, "off1@p3.in")

    r = client.post(
        "/api/reports",
        headers={"X-Device-Id": "dev-b4"},
        data={
            "category": "missing_crossing",
            "title": "Crossing needed",
            "description": "Students cross fast two-wheelers",
            "lat": "22.7196",
            "lng": "75.8577",
        },
    )
    pub_id, trk = r.json()["public_id"], r.json()["tracking_code"]
    client.post(f"/api/admin/cases/{pub_id}/assign", headers={"Authorization": f"Bearer {adm_tok}"}, json={"agency_id": ids["a1"]})
    client.post(f"/api/staff/cases/{pub_id}/start", headers={"Authorization": f"Bearer {off1_tok}"})
    client.post(
        f"/api/staff/cases/{pub_id}/repair",
        headers={"Authorization": f"Bearer {off1_tok}"},
        data={"note": "Painted crossing"},
        files={"photo": ("after.jpg", _make_jpeg_bytes(), "image/jpeg")},
    )

    db = SessionLocal()
    c = db.query(Case).filter(Case.public_id == pub_id).first()
    c.requires_safety_proof = True
    c.status = "not_enough_data"
    now = datetime(2026, 12, 10, 9, 0, tzinfo=timezone.utc)
    vb = SafetyVideo(
        case_id=c.id, kind="before", repair_round=0, recorded_at=now - timedelta(days=2),
        duration_s=60, width=320, height=240, file_path="v/b.mp4", frame_path="f/b.jpg",
        walker_crossings=40, uploaded_by="Off1",
    )
    va = SafetyVideo(
        case_id=c.id, kind="after", repair_round=1, recorded_at=now,
        duration_s=60, width=320, height=240, file_path="v/a.mp4", frame_path="f/a.jpg",
        walker_crossings=40, uploaded_by="Off1",
    )
    db.add_all([vb, va])
    db.flush()
    db.add(ProcessingJob(video_id=vb.id, case_id=c.id, status="done", progress=100))
    db.add(ProcessingJob(video_id=va.id, case_id=c.id, status="done", progress=100))
    for i in range(4):
        db.add(NearMissEvent(video_id=vb.id, case_id=c.id, event_time_s=5.0 + i, pet_s=1.0, review_status="confirmed"))
    db.commit()
    vb_id, va_id = vb.id, va.id
    db.close()

    # Even with 0 detections in after video, verdict MUST stay awaiting_review until staff explicitly marks both videos reviewed!
    panel = client.get(f"/api/staff/cases/{pub_id}/safety-proof", headers={"Authorization": f"Bearer {off1_tok}"}).json()
    assert panel["comparison"]["verdict"] == "awaiting_review"

    # Citizen can confirm even while status is not_enough_data (stays not_enough_data until video review passes)
    r_conf = client.post(
        f"/api/cases/{pub_id}/confirm",
        headers={"X-Device-Id": "dev-b4"},
        json={"verdict": "fixed", "comment": "Looks fixed", "tracking_code": trk},
    )
    assert r_conf.status_code == 200
    assert r_conf.json()["status"] == "not_enough_data"

    # Now a different admin clicks "I reviewed the whole video" on both videos -> verdict becomes passed -> closes case!
    assert client.post(f"/api/staff/videos/{vb_id}/mark-reviewed", headers={"Authorization": f"Bearer {adm_tok}"}).status_code == 200
    r_mark_a = client.post(f"/api/staff/videos/{va_id}/mark-reviewed", headers={"Authorization": f"Bearer {adm_tok}"})
    assert r_mark_a.status_code == 200
    assert r_mark_a.json()["comparison"]["verdict"] == "passed"

    case_detail = client.get(f"/api/cases/{pub_id}").json()
    assert case_detail["status"] == "verified_closed"


def test_b7_duplicate_video_hash_and_recording_time_order(p3_ctx):
    client, _, tmp_path, ids = p3_ctx
    adm_tok = _login(client, "adm@p3.in")
    off1_tok = _login(client, "off1@p3.in")

    r = client.post(
        "/api/reports",
        headers={"X-Device-Id": "dev-b7-vid"},
        data={
            "category": "missing_crossing",
            "title": "Crossing needed",
            "description": "Students cross fast two-wheelers",
            "lat": "22.7196",
            "lng": "75.8577",
        },
    )
    pub_id = r.json()["public_id"]
    client.post(f"/api/admin/cases/{pub_id}/assign", headers={"Authorization": f"Bearer {adm_tok}"}, json={"agency_id": ids["a1"]})
    client.post(f"/api/staff/cases/{pub_id}/start", headers={"Authorization": f"Bearer {off1_tok}"})
    client.post(
        f"/api/staff/cases/{pub_id}/repair",
        headers={"Authorization": f"Bearer {off1_tok}"},
        data={"note": "Painted crossing"},
        files={"photo": ("after.jpg", _make_jpeg_bytes(), "image/jpeg")},
    )

    mp4 = _make_mp4_bytes(tmp_path, "same.mp4")

    # Before video recorded AFTER repair_submitted_at must be rejected
    future_iso = (datetime.now(timezone.utc) + timedelta(hours=2)).isoformat()
    r_bad_before = client.post(
        f"/api/staff/cases/{pub_id}/videos",
        headers={"Authorization": f"Bearer {off1_tok}"},
        data={"kind": "before", "recorded_at": future_iso},
        files={"file": ("before.mp4", mp4, "video/mp4")},
    )
    assert r_bad_before.status_code == 400

    # Valid before video recorded earlier than repair
    past_iso = (datetime.now(timezone.utc) - timedelta(hours=5)).isoformat()
    r_ok_before = client.post(
        f"/api/staff/cases/{pub_id}/videos",
        headers={"Authorization": f"Bearer {off1_tok}"},
        data={"kind": "before", "recorded_at": past_iso},
        files={"file": ("before.mp4", mp4, "video/mp4")},
    )
    assert r_ok_before.status_code == 201

    # Uploading the exact same video bytes as after video must be rejected (409)
    r_dup = client.post(
        f"/api/staff/cases/{pub_id}/videos",
        headers={"Authorization": f"Bearer {off1_tok}"},
        data={"kind": "after", "recorded_at": future_iso},
        files={"file": ("after.mp4", mp4, "video/mp4")},
    )
    assert r_dup.status_code == 409

    # Different video bytes recorded BEFORE repair must be rejected (400)
    mp4_2 = _make_mp4_bytes(tmp_path, "other.mp4", frames=15)
    r_bad_after = client.post(
        f"/api/staff/cases/{pub_id}/videos",
        headers={"Authorization": f"Bearer {off1_tok}"},
        data={"kind": "after", "recorded_at": past_iso},
        files={"file": ("after.mp4", mp4_2, "video/mp4")},
    )
    assert r_bad_after.status_code == 400


def test_b9_crossing_count_excludes_stationary_walkers():
    zone = [(0.0, 0.0), (100.0, 0.0), (100.0, 100.0), (0.0, 100.0)]
    # Walker standing still inside zone -> must NOT be counted as a crossing
    standing = Track(
        track_id=1,
        cls="person",
        points=[
            TrackPoint(frame_idx=i, time_s=i * 0.2, x=50.0 + (i % 2), y=50.0, bbox=(45, 30, 55, 50))
            for i in range(6)
        ],
    )
    # Walker whose path enters and exits / traverses across zone -> counted
    crossing = Track(
        track_id=2,
        cls="person",
        points=[
            TrackPoint(frame_idx=0, time_s=0.0, x=-10.0, y=50.0, bbox=(-15, 30, -5, 50)),
            TrackPoint(frame_idx=1, time_s=0.5, x=50.0, y=50.0, bbox=(45, 30, 55, 50)),
            TrackPoint(frame_idx=2, time_s=1.0, x=110.0, y=50.0, bbox=(105, 30, 115, 50)),
        ],
    )
    assert count_zone_crossings([standing, crossing], zone) == 1


@pytest.mark.skipif(
    not YUNET_MODEL_PATH.exists() or not YOLO_WEIGHTS_PATH.exists(),
    reason="YuNet or YOLO weights not downloaded; skipping auto-blur model test.",
)
def test_b2_yunet_and_yolo_blur_models_loaded(tmp_path: Path):
    full = tmp_path / "face_test.jpg"
    thumb = tmp_path / "face_thumb.jpg"
    Image.new("RGB", (320, 240), color=(200, 180, 160)).save(full, format="JPEG")
    ok, warn = auto_blur_photo_file(full, thumb)
    assert ok is True
    assert warn is None
    assert thumb.exists()
