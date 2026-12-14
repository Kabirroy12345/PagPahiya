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
    img = Image.new("RGB", (400, 300), color=(30, 100, 200))
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


@pytest.fixture()
def api_client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "api_test.db"
    engine = create_engine(
        f"sqlite:///{db_file.as_posix()}",
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(bind=engine)
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    upload_dir = tmp_path / "uploads"
    upload_dir.mkdir(parents=True, exist_ok=True)
    monkeypatch.setattr(settings, "UPLOAD_DIR", str(upload_dir))

    # Reset slowapi limiter storage per test
    limiter.reset()

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db

    # Seed agencies & users
    db = TestingSessionLocal()
    a1 = Agency(name="IMC Indore", type="municipal")
    a2 = Agency(name="PWD Indore", type="pwd")
    db.add_all([a1, a2])
    db.flush()
    admin = User(
        name="Admin",
        email="admin@pagpahiya.in",
        password_hash=hash_password("adminpass"),
        role="admin",
    )
    off1 = User(
        name="Officer IMC",
        email="imc@pagpahiya.in",
        password_hash=hash_password("offpass"),
        role="officer",
        agency_id=a1.id,
    )
    off2 = User(
        name="Officer PWD",
        email="pwd@pagpahiya.in",
        password_hash=hash_password("offpass"),
        role="officer",
        agency_id=a2.id,
    )
    db.add_all([admin, off1, off2])
    db.commit()
    ids = {"a1": a1.id, "a2": a2.id}
    db.close()

    with TestClient(app) as client:
        yield client, ids

    app.dependency_overrides.clear()
    engine.dispose()


def _login(client: TestClient, email: str, password: str) -> str:
    res = client.post("/api/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200
    return res.json()["access_token"]


def test_full_api_lifecycle_and_privacy(api_client):
    client, ids = api_client

    # OpenAPI docs work
    docs_res = client.get("/docs")
    assert docs_res.status_code == 200

    # Meta & public stats
    assert client.get("/api/meta").status_code == 200
    assert client.get("/api/stats/public").status_code == 200

    # Citizen submits report with photo
    headers = {"X-Device-Id": "citizen-device-1"}
    res = client.post(
        "/api/reports",
        headers=headers,
        data={
            "category": "missing_crossing",
            "title": "No zebra crossing at gate",
            "description": "Students cross fast traffic",
            "lat": "22.7196",
            "lng": "75.8577",
            "address_note": "Near Demo Gate",
        },
        files=[("photos", ("spot.jpg", _make_jpeg_bytes(), "image/jpeg"))],
    )
    assert res.status_code == 201
    body = res.json()
    public_id = body["public_id"]
    tracking_code = body["tracking_code"]
    assert tracking_code.startswith("PP-TRK-")

    # Tracking code absent from public list & detail responses
    list_res = client.get("/api/cases")
    assert list_res.status_code == 200
    assert tracking_code not in list_res.text

    detail_res = client.get(f"/api/cases/{public_id}", headers=headers)
    assert detail_res.status_code == 200
    assert tracking_code not in detail_res.text
    assert detail_res.json()["approved_photos"] == []

    # Admin logs in, sees pending photo, approves it, and assigns case
    admin_tok = _login(client, "admin@pagpahiya.in", "adminpass")
    admin_hdr = {"Authorization": f"Bearer {admin_tok}"}

    pending = client.get("/api/admin/photos/pending", headers=admin_hdr).json()
    assert len(pending) == 1
    photo_id = pending[0]["id"]

    # Unapproved photo blocked for public
    assert client.get(f"/api/photos/{photo_id}/file").status_code == 403

    # Approve photo -> now visible to public
    assert client.post(f"/api/admin/photos/{photo_id}/approve", headers=admin_hdr).status_code == 200
    assert client.get(f"/api/photos/{photo_id}/file").status_code == 200

    # Assign case to IMC
    assign_res = client.post(
        f"/api/admin/cases/{public_id}/assign",
        headers=admin_hdr,
        json={"agency_id": ids["a1"]},
    )
    assert assign_res.status_code == 200
    assert assign_res.json()["status"] == "assigned"

    # PWD officer blocked from IMC case
    pwd_tok = _login(client, "pwd@pagpahiya.in", "offpass")
    assert (
        client.get(
            f"/api/staff/cases/{public_id}",
            headers={"Authorization": f"Bearer {pwd_tok}"},
        ).status_code
        == 403
    )

    # IMC officer starts work and submits repair
    imc_tok = _login(client, "imc@pagpahiya.in", "offpass")
    imc_hdr = {"Authorization": f"Bearer {imc_tok}"}

    assert client.post(f"/api/staff/cases/{public_id}/start", headers=imc_hdr).status_code == 200
    rep_res = client.post(
        f"/api/staff/cases/{public_id}/repair",
        headers=imc_hdr,
        data={"note": "Painted zebra crossing"},
        files={"photo": ("after.jpg", _make_jpeg_bytes(), "image/jpeg")},
    )
    assert rep_res.status_code == 200
    assert rep_res.json()["status"] == "repair_submitted"

    # Staff account cannot confirm
    staff_conf = client.post(
        f"/api/cases/{public_id}/confirm",
        headers=imc_hdr,
        json={"verdict": "fixed", "comment": "Self confirm", "tracking_code": tracking_code},
    )
    assert staff_conf.status_code == 403

    # Reporter rejects repair -> reopened
    rej_conf = client.post(
        f"/api/cases/{public_id}/confirm",
        headers=headers,
        json={"verdict": "not_fixed", "comment": "Too faint", "tracking_code": tracking_code},
    )
    assert rej_conf.status_code == 200
    assert rej_conf.json()["status"] == "reopened"

    # Officer reworks & submits round 2
    assert client.post(f"/api/staff/cases/{public_id}/start", headers=imc_hdr).status_code == 200
    assert (
        client.post(
            f"/api/staff/cases/{public_id}/repair",
            headers=imc_hdr,
            data={"note": "Thermoplastic strips added"},
            files={"photo": ("after2.jpg", _make_jpeg_bytes(), "image/jpeg")},
        ).status_code
        == 200
    )

    # Reporter confirms fixed -> verified_closed
    ok_conf = client.post(
        f"/api/cases/{public_id}/confirm",
        headers=headers,
        json={"verdict": "fixed", "comment": "Clear and safe now", "tracking_code": tracking_code},
    )
    assert ok_conf.status_code == 200
    assert ok_conf.json()["status"] == "verified_closed"


def test_report_rate_limit(api_client):
    client, _ = api_client
    headers = {"X-Device-Id": "rate-limit-device"}
    for i in range(5):
        res = client.post(
            "/api/reports",
            headers=headers,
            data={
                "category": "pothole",
                "title": f"Pothole {i}",
                "description": "Deep pothole",
                "lat": str(22.71 + i * 0.01),
                "lng": "75.8577",
                "address_note": "Road",
            },
        )
        assert res.status_code == 201

    res6 = client.post(
        "/api/reports",
        headers=headers,
        data={
            "category": "pothole",
            "title": "Pothole 6",
            "description": "Should be limited",
            "lat": "22.79",
            "lng": "75.8577",
            "address_note": "Road",
        },
    )
    assert res6.status_code == 429
    err = res6.json()["error"]
    assert err["code"] == "RATE_LIMITED"
