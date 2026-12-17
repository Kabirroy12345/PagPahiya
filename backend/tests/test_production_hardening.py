import io
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.api.deps import limiter
from app.core.config import settings
from app.core.database import Base, get_db
from app.core.security import hash_password
from app.main import app
from app.models import Agency, User


def _make_jpeg_bytes() -> bytes:
    img = Image.new("RGB", (64, 64), color=(180, 90, 40))
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


@pytest.fixture()
def hardening_ctx(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "hardening_test.db"
    engine = create_engine(
        f"sqlite:///{db_file.as_posix()}",
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(bind=engine)
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    upload_dir = tmp_path / "uploads"
    upload_dir.mkdir(parents=True, exist_ok=True)
    monkeypatch.setattr(settings, "UPLOAD_DIR", str(upload_dir))
    limiter.reset()

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db

    db = TestingSessionLocal()
    a1 = Agency(name="IMC Hardening", type="municipal")
    db.add(a1)
    db.flush()
    admin = User(
        name="Admin Test",
        email="admin@hardening.test",
        password_hash=hash_password("AdminPass@2027!"),
        role="admin",
    )
    officer = User(
        name="Officer Test",
        email="officer@hardening.test",
        password_hash=hash_password("OfficerPass@2027!"),
        role="officer",
        agency_id=a1.id,
    )
    db.add_all([admin, officer])
    db.commit()
    a1_id = a1.id
    db.close()

    with TestClient(app) as client:
        yield client, upload_dir, a1_id

    app.dependency_overrides.clear()
    engine.dispose()


def test_security_headers_present(hardening_ctx):
    client, _, _ = hardening_ctx
    res = client.get("/health")
    assert res.status_code == 200
    assert res.headers.get("x-content-type-options") == "nosniff"
    assert res.headers.get("x-frame-options") == "DENY"
    assert res.headers.get("referrer-policy") == "strict-origin-when-cross-origin"
    assert "camera=()" in (res.headers.get("permissions-policy") or "")


def test_cases_server_side_search_and_sqli_safety(hardening_ctx):
    client, _, _ = hardening_ctx
    r1 = client.post(
        "/api/reports",
        data={
            "category": "pothole",
            "title": "Deep Pothole near Rajwada Arch",
            "description": "Large pothole causing two-wheeler skids near Rajwada gate.",
            "lat": "22.7196",
            "lng": "75.8577",
            "address_note": "Rajwada Circle North",
        },
        headers={"X-Device-Id": "search-dev-1"},
    )
    assert r1.status_code == 201
    pub_id = r1.json()["public_id"]

    r2 = client.post(
        "/api/reports",
        data={
            "category": "poor_lighting",
            "title": "Unlit Stretch near Palasia Square",
            "description": "Streetlights completely dark along pedestrian walkway.",
            "lat": "22.7244",
            "lng": "75.8839",
            "address_note": "Palasia Main Road",
        },
        headers={"X-Device-Id": "search-dev-2"},
    )
    assert r2.status_code == 201

    res_title = client.get("/api/cases", params={"q": "Rajwada"})
    assert res_title.status_code == 200
    ids = [item["public_id"] for item in res_title.json()["items"]]
    assert ids == [pub_id]

    res_id = client.get("/api/cases", params={"q": pub_id})
    assert res_id.status_code == 200
    assert [item["public_id"] for item in res_id.json()["items"]] == [pub_id]

    res_sqli = client.get("/api/cases", params={"q": "' OR 1=1 --"})
    assert res_sqli.status_code == 200
    assert res_sqli.json()["items"] == []


def test_walk_check_computes_dynamic_distance_and_safety_score(hardening_ctx):
    client, _, _ = hardening_ctx
    empty_res = client.post(
        "/api/walk/check",
        json={"route": [[22.6000, 75.7000], [22.6020, 75.7000]]},
    )
    assert empty_res.status_code == 200
    empty_body = empty_res.json()
    assert empty_body["safety_score"] == 100
    assert empty_body["route_length_m"] > 200

    rep = client.post(
        "/api/reports",
        data={
            "category": "missing_crossing",
            "title": "Missing School Gate Crossing",
            "description": "Students crossing fast two-wheeler road without markings.",
            "lat": "22.6105",
            "lng": "75.7100",
            "address_note": "School Gate Walk",
        },
        headers={"X-Device-Id": "walk-dev-1"},
    )
    assert rep.status_code == 201

    hazard_res = client.post(
        "/api/walk/check",
        json={"route": [[22.6100, 75.7100], [22.6110, 75.7100]]},
    )
    assert hazard_res.status_code == 200
    hazard_body = hazard_res.json()
    assert len(hazard_body["hazards"]) == 1
    assert hazard_body["safety_score"] < 100
    assert hazard_body["route_length_m"] > 100


def test_repair_upload_cleans_up_photo_on_invalid_transition(hardening_ctx):
    client, upload_dir, agency_id = hardening_ctx
    rep = client.post(
        "/api/reports",
        data={
            "category": "pothole",
            "title": "Pothole Near Market Entrance",
            "description": "Deep crater on two-wheeler lane near main market.",
            "lat": "22.7196",
            "lng": "75.8577",
        },
        headers={"X-Device-Id": "cleanup-dev-1"},
    )
    assert rep.status_code == 201
    pub_id = rep.json()["public_id"]

    adm_login = client.post(
        "/api/auth/login",
        json={"email": "admin@hardening.test", "password": "AdminPass@2027!"},
    )
    assert adm_login.status_code == 200
    adm_tok = adm_login.json()["access_token"]

    # Assign case to agency_id so officer owns it (status='assigned', NOT 'in_progress')
    assign = client.post(
        f"/api/admin/cases/{pub_id}/assign",
        headers={"Authorization": f"Bearer {adm_tok}"},
        json={"agency_id": agency_id},
    )
    assert assign.status_code == 200

    off_login = client.post(
        "/api/auth/login",
        json={"email": "officer@hardening.test", "password": "OfficerPass@2027!"},
    )
    assert off_login.status_code == 200
    off_tok = off_login.json()["access_token"]

    photos_dir = upload_dir / "photos"
    before_files = set(photos_dir.iterdir()) if photos_dir.exists() else set()

    # 1) Admin forbidden (403) -> must clean up uploaded photo
    res_adm = client.post(
        f"/api/staff/cases/{pub_id}/repair",
        headers={"Authorization": f"Bearer {adm_tok}"},
        data={"note": "Admin attempt"},
        files={"photo": ("repair.jpg", _make_jpeg_bytes(), "image/jpeg")},
    )
    assert res_adm.status_code == 403
    assert (set(photos_dir.iterdir()) if photos_dir.exists() else set()) == before_files

    # 2) Officer submits repair before start_work (400/409) -> must clean up uploaded photo
    res_off = client.post(
        f"/api/staff/cases/{pub_id}/repair",
        headers={"Authorization": f"Bearer {off_tok}"},
        data={"note": "Attempted repair before starting work"},
        files={"photo": ("repair.jpg", _make_jpeg_bytes(), "image/jpeg")},
    )
    assert res_off.status_code in (400, 409)
    assert (set(photos_dir.iterdir()) if photos_dir.exists() else set()) == before_files


def test_assistant_chat_queries_live_database_in_en_and_hi(hardening_ctx):
    client, _, _ = hardening_ctx

    rep = client.post(
        "/api/reports",
        data={
            "category": "poor_lighting",
            "title": "Dark Unlit Stretch Near Station",
            "description": "Streetlights broken along busy two-wheeler corridor.",
            "lat": "22.7196",
            "lng": "75.8577",
            "address_note": "Station Road",
        },
        headers={"X-Device-Id": "chat-dev-1"},
    )
    assert rep.status_code == 201
    pub_id = rep.json()["public_id"]

    # 1) Exact case ID lookup
    r_case = client.post("/api/assistant/chat", json={"message": f"Status of {pub_id}?", "lang": "en"})
    assert r_case.status_code == 200
    body = r_case.json()
    assert pub_id in body["reply"]
    assert any(c["public_id"] == pub_id for c in body["cases"])

    # 2) Dark spots query
    r_dark = client.post("/api/assistant/chat", json={"message": "Active dark spots", "lang": "en"})
    assert r_dark.status_code == 200
    assert "1 active unlit Dark Spots" in r_dark.json()["reply"]

    # 3) Bilingual Hindi response
    r_hi = client.post("/api/assistant/chat", json={"message": "प्रूफ़ ऑफ़ सेफ्टी क्या है?", "lang": "hi"})
    assert r_hi.status_code == 200
    assert r_hi.json()["lang"] == "hi"
    assert "30%" in r_hi.json()["reply"]

    # 4) Validation rejects empty message
    r_empty = client.post("/api/assistant/chat", json={"message": "", "lang": "en"})
    assert r_empty.status_code == 422
