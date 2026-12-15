"""Reset the local SQLite demo database and uploads to a known clean demo state."""
from datetime import datetime, timedelta, timezone
from pathlib import Path
import shutil
import subprocess
import sys

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import settings
from app.core.database import SessionLocal
from app.models import Agency, Roadwork
import seed as seed_module


def reset_demo() -> None:
    # 1. Remove local SQLite DB if present
    if settings.is_sqlite:
        db_path = Path(settings.DATABASE_URL.replace("sqlite:///", ""))
        if not db_path.is_absolute():
            db_path = BACKEND_DIR / db_path
        if db_path.exists():
            db_path.unlink()
            print(f"Removed {db_path}")

    # 2. Clear uploads directory
    upload_dir = settings.upload_path
    if upload_dir.exists():
        shutil.rmtree(upload_dir, ignore_errors=True)
    upload_dir.mkdir(parents=True, exist_ok=True)

    # 3. Run Alembic upgrade head
    alembic_exe = BACKEND_DIR / ".venv" / "Scripts" / "alembic.exe"
    cmd = [str(alembic_exe) if alembic_exe.exists() else "alembic", "upgrade", "head"]
    subprocess.run(cmd, cwd=str(BACKEND_DIR), check=True)

    # 4. Run seed
    seed_module.seed()

    # 5. Seed one active demo roadwork for Ride Mode / Map / Walk Check
    db = SessionLocal()
    try:
        imc = db.query(Agency).filter(Agency.type == "municipal").first()
        if imc and not db.query(Roadwork).first():
            now = datetime.now(timezone.utc)
            db.add(
                Roadwork(
                    title="Demo Culvert Repair (MG Road)",
                    description="Demo roadwork: left lane closed with temporary cones.",
                    lat=22.7192,
                    lng=75.8577,
                    start_date=now - timedelta(days=1),
                    end_date=now + timedelta(days=6),
                    diversion_note="Slow down and use right lane.",
                    agency_id=imc.id,
                    created_by="Demo Reset",
                    active=True,
                )
            )
            db.commit()
    finally:
        db.close()
    print("Demo reset complete.")


if __name__ == "__main__":
    reset_demo()
