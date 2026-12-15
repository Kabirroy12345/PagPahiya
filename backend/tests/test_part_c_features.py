from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.api.deps import limiter
from app.core.config import settings
from app.core.database import Base, get_db
from app.core.security import hash_password
from app.main import app
from app.models import Agency, Case, Place, User


@pytest.fixture()
def c_ctx(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "part_c.db"
    engine = create_engine(
        f"sqlite:///{db_file.as_posix()}",
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(bind=engine)
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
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
    off = User(name="Off1", email="off@c.in", password_hash=hash_password("pw"), role="officer", agency_id=a1.id)
    school = Place(name="Demo School C", type="school", lat=22.7196, lng=75.8577)
    now = datetime.now(timezone.utc)
    c1 = Case(
        public_id="PP-CASE-C001",
        category="missing_crossing",
        title="Missing school crossing",
        description="School crossing hazard",
        lat=22.7197,
        lng=75.8577,
        status="assigned",
        priority_score=80.0,
        priority_band="high",
        agency_id=a1.id,
        due_at=now - timedelta(days=2),
        is_demo=False,
    )
    db.add_all([off, school, c1])
    db.commit()
    db.close()

    with TestClient(app) as client:
        yield client

    app.dependency_overrides.clear()
    engine.dispose()


def test_schools_walk_scorecard_roadworks_and_committee_report(c_ctx: TestClient):
    # Schools
    r_schools = c_ctx.get("/api/schools")
    assert r_schools.status_code == 200
    schools = r_schools.json()
    assert len(schools) == 1
    assert schools[0]["open_count"] == 1
    assert schools[0]["overdue_count"] == 1

    # Walk check within 30m of PP-CASE-C001
    r_walk = c_ctx.post("/api/walk/check", json={"route": [[22.7195, 75.8577], [22.7199, 75.8577]]})
    assert r_walk.status_code == 200
    assert len(r_walk.json()["hazards"]) == 1
    assert "No reports here does not mean checked" in r_walk.json()["disclaimer"]

    # Scorecard
    r_sc = c_ctx.get("/api/scorecard")
    assert r_sc.status_code == 200
    assert r_sc.json()["ward"]["open"] == 1
    assert r_sc.json()["ward"]["overdue"] == 1

    # Officer creates roadwork & views committee report
    tok = c_ctx.post("/api/auth/login", json={"email": "off@c.in", "password": "pw"}).json()["access_token"]
    hdr = {"Authorization": f"Bearer {tok}"}

    now = datetime.now(timezone.utc)
    r_rw = c_ctx.post(
        "/api/staff/roadworks",
        headers=hdr,
        json={
            "title": "Drainage trench on MG Road",
            "description": "Half lane dug up",
            "lat": 22.7196,
            "lng": 75.8577,
            "start_date": now.isoformat(),
            "end_date": (now + timedelta(days=5)).isoformat(),
            "diversion_note": "Use parallel lane",
        },
    )
    assert r_rw.status_code == 201
    rw_id = r_rw.json()["id"]

    assert len(c_ctx.get("/api/roadworks").json()) == 1
    r_rep = c_ctx.get("/api/staff/committee-report", headers=hdr)
    assert r_rep.status_code == 200
    assert len(r_rep.json()["overdue_cases"]) == 1
    assert len(r_rep.json()["high_priority_pedestrian_cases"]) == 1

    assert c_ctx.patch(f"/api/staff/roadworks/{rw_id}/deactivate", headers=hdr).status_code == 200
    assert len(c_ctx.get("/api/roadworks").json()) == 0
