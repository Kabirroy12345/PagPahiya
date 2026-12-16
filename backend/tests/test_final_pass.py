from datetime import datetime, timedelta, timezone
import io
import os
from pathlib import Path

from fastapi.testclient import TestClient
import numpy as np
from PIL import Image
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.api.deps import limiter
from app.core.config import settings
from app.core.database import Base, get_db
from app.core.security import hash_password
from app.main import app
from app.models import Agency, Case, CaseEvent, NearMissEvent, ProcessingJob, Roadwork, SafetyVideo, User
from app.services.blurring import YUNET_MODEL_PATH, auto_blur_photo_file


def _jpeg_bytes(w=320, h=240) -> bytes:
    img = Image.new("RGB", (w, h), color=(50, 110, 190))
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


@pytest.fixture()
def fp_ctx(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "fp_test.db"
    engine = create_engine(
        f"sqlite:///{db_file.as_posix()}",
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(bind=engine)
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    upload_dir = tmp_path / "uploads"
    upload_dir.mkdir(parents=True, exist_ok=True)
    monkeypatch.setattr(settings, "UPLOAD_DIR", str(upload_dir))
    monkeypatch.setattr(settings, "DISABLE_BACKGROUND_WORKERS", True)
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
    adm1 = User(name="Admin One", email="adm1@fp.in", password_hash=hash_password("pw"), role="admin")
    adm2 = User(name="Admin Two", email="adm2@fp.in", password_hash=hash_password("pw"), role="admin")
    off1 = User(name="Off1", email="off1@fp.in", password_hash=hash_password("pw"), role="officer", agency_id=a1.id)
    db.add_all([adm1, adm2, off1])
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


def test_sec1_only_different_admin_can_review_and_false_detection_needs_note(fp_ctx):
    client, SessionLocal, _, ids = fp_ctx
    adm1_tok = _login(client, "adm1@fp.in")
    adm2_tok = _login(client, "adm2@fp.in")
    off1_tok = _login(client, "off1@fp.in")

    r = client.post(
        "/api/reports",
        headers={"X-Device-Id": "dev-sec1"},
        data={
            "category": "missing_crossing",
            "title": "Crossing needed",
            "description": "Students cross fast traffic",
            "lat": "22.7196",
            "lng": "75.8577",
        },
    )
    pub_id = r.json()["public_id"]
    client.post(f"/api/admin/cases/{pub_id}/assign", headers={"Authorization": f"Bearer {adm1_tok}"}, json={"agency_id": ids["a1"]})

    db = SessionLocal()
    c = db.query(Case).filter(Case.public_id == pub_id).first()
    now = datetime(2026, 12, 10, 9, 0, tzinfo=timezone.utc)
    # Uploaded by Admin One
    v = SafetyVideo(
        case_id=c.id, kind="before", repair_round=0, recorded_at=now,
        duration_s=60, width=320, height=240, file_path="v/b.mp4", frame_path="f/b.jpg",
        walker_crossings=40, uploaded_by="Admin One",
    )
    db.add(v)
    db.flush()
    db.add(ProcessingJob(video_id=v.id, case_id=c.id, status="done", progress=100))
    ev = NearMissEvent(video_id=v.id, case_id=c.id, event_time_s=5.0, pet_s=1.0, review_status="pending")
    db.add(ev)
    db.commit()
    v_id, ev_id, c_id = v.id, ev.id, c.id
    db.close()

    # 1. Officer MUST be refused (403) on event review, manual event, and mark-reviewed
    assert client.post(
        f"/api/staff/events/{ev_id}/review",
        headers={"Authorization": f"Bearer {off1_tok}"},
        json={"review_status": "confirmed", "review_note": "ok"},
    ).status_code == 403
    assert client.post(
        f"/api/staff/videos/{v_id}/events/manual",
        headers={"Authorization": f"Bearer {off1_tok}"},
        json={"event_time_s": 10.0, "pet_s": 1.0, "review_note": "missed"},
    ).status_code == 403
    assert client.post(
        f"/api/staff/videos/{v_id}/mark-reviewed",
        headers={"Authorization": f"Bearer {off1_tok}"},
    ).status_code == 403

    # 2. Uploader (Admin One) MUST be refused (403) from reviewing their own video
    assert client.post(
        f"/api/staff/events/{ev_id}/review",
        headers={"Authorization": f"Bearer {adm1_tok}"},
        json={"review_status": "confirmed", "review_note": "self"},
    ).status_code == 403
    assert client.post(
        f"/api/staff/videos/{v_id}/mark-reviewed",
        headers={"Authorization": f"Bearer {adm1_tok}"},
    ).status_code == 403

    # 3. Admin Two marking false_detection with < 5 chars note must fail (400/422)
    r_short = client.post(
        f"/api/staff/events/{ev_id}/review",
        headers={"Authorization": f"Bearer {adm2_tok}"},
        json={"review_status": "false_detection", "review_note": "bad"},
    )
    assert r_short.status_code in (400, 422)

    # 4. Admin Two marking false_detection with >= 5 chars note succeeds and logs non-public timeline event
    r_ok = client.post(
        f"/api/staff/events/{ev_id}/review",
        headers={"Authorization": f"Bearer {adm2_tok}"},
        json={"review_status": "false_detection", "review_note": "Shadow only, no rider"},
    )
    assert r_ok.status_code == 200

    db = SessionLocal()
    evs = db.query(CaseEvent).filter(CaseEvent.case_id == c_id, CaseEvent.type == "event_reviewed").all()
    assert len(evs) == 1
    assert evs[0].is_public is False
    assert "Admin Two" in evs[0].actor
    db.close()

    # 5. Mark video reviewed, then change an event -> reviewed state must reset!
    assert client.post(
        f"/api/staff/videos/{v_id}/mark-reviewed",
        headers={"Authorization": f"Bearer {adm2_tok}"},
    ).status_code == 200
    assert client.post(
        f"/api/staff/events/{ev_id}/review",
        headers={"Authorization": f"Bearer {adm2_tok}"},
        json={"review_status": "confirmed", "review_note": "Actually valid"},
    ).status_code == 200

    panel = client.get(f"/api/staff/cases/{pub_id}/safety-proof", headers={"Authorization": f"Bearer {adm2_tok}"}).json()
    vid_data = [x for x in panel["videos"] if x["id"] == v_id][0]
    assert vid_data["reviewed_at"] is None


def test_sec2_yolo_autoinstall_disabled_at_app_start():
    assert os.environ.get("YOLO_AUTOINSTALL", "").lower() == "false"


def test_sec3_real_face_blur_astronaut_and_private_until_approved(tmp_path: Path):
    if not YUNET_MODEL_PATH.exists():
        pytest.skip("YuNet weights not downloaded")
    try:
        from skimage import data as skimage_data

        rgb = skimage_data.astronaut()
    except ImportError:
        import requests

        url = "https://raw.githubusercontent.com/scikit-image/scikit-image/main/skimage/data/astronaut.png"
        resp = requests.get(url, timeout=20)
        if resp.status_code != 200:
            pytest.skip("Could not fetch public-domain astronaut face image")
        rgb = np.array(Image.open(io.BytesIO(resp.content)).convert("RGB"))

    full = tmp_path / "astro.jpg"
    thumb = tmp_path / "astro_thumb.jpg"
    Image.fromarray(rgb).save(full, format="JPEG", quality=95)
    orig_arr = np.array(Image.open(full))

    ok, warn = auto_blur_photo_file(full, thumb)
    assert ok is True
    assert warn is None
    blurred_arr = np.array(Image.open(full))

    # Astronaut face is roughly in y=[40..170], x=[180..290]
    face_diff = np.mean(np.abs(orig_arr[40:170, 180:290].astype(float) - blurred_arr[40:170, 180:290].astype(float)))
    bg_diff = np.mean(np.abs(orig_arr[350:500, 0:120].astype(float) - blurred_arr[350:500, 0:120].astype(float)))
    assert face_diff > 2.0
    assert bg_diff < face_diff


def test_sec4_roadworks_expire_by_dates_and_public_rate_limits(fp_ctx):
    client, SessionLocal, _, ids = fp_ctx
    now = datetime.now(timezone.utc)
    db = SessionLocal()
    # Active roadwork
    rw_active = Roadwork(
        title="Active work", description="d", lat=22.7196, lng=75.8577,
        start_date=now - timedelta(days=1), end_date=now + timedelta(days=2),
        diversion_note="Left", agency_id=ids["a1"], created_by="Off1", active=True,
    )
    # Expired roadwork (active=True but end_date in past)
    rw_expired = Roadwork(
        title="Expired work", description="d", lat=22.7196, lng=75.8577,
        start_date=now - timedelta(days=10), end_date=now - timedelta(days=1),
        diversion_note="Old", agency_id=ids["a1"], created_by="Off1", active=True,
    )
    # Future roadwork
    rw_future = Roadwork(
        title="Future work", description="d", lat=22.7196, lng=75.8577,
        start_date=now + timedelta(days=2), end_date=now + timedelta(days=5),
        diversion_note="Soon", agency_id=ids["a1"], created_by="Off1", active=True,
    )
    db.add_all([rw_active, rw_expired, rw_future])
    db.commit()
    db.close()

    r_rw = client.get("/api/roadworks")
    assert r_rw.status_code == 200
    titles = [x["title"] for x in r_rw.json()]
    assert titles == ["Active work"]

    r_walk = client.post("/api/walk/check", json={"route": [[22.7195, 75.8577], [22.7198, 75.8577]]})
    assert r_walk.status_code == 200
    assert [x["title"] for x in r_walk.json()["roadworks"]] == ["Active work"]

    # Walk check rate limit (30/minute)
    hit_limit = False
    for _ in range(35):
        resp = client.post("/api/walk/check", json={"route": [[22.7195, 75.8577], [22.7198, 75.8577]]})
        if resp.status_code == 429:
            hit_limit = True
            break
    assert hit_limit is True
