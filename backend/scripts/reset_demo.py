"""Reset the local SQLite demo database and uploads to a known clean demo state."""
import argparse
from datetime import datetime, timedelta, timezone
from pathlib import Path
import shutil
import subprocess
import sys

BACKEND_DIR = Path(__file__).resolve().parents[1]
ROOT_DIR = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import settings
from app.core.database import SessionLocal
from app.models import Agency, Roadwork
import seed as seed_module


def reset_demo(skip_confirm: bool = False) -> None:
    db_path = None
    if settings.is_sqlite:
        db_path = Path(settings.DATABASE_URL.replace("sqlite:///", ""))
        if not db_path.is_absolute():
            db_path = BACKEND_DIR / db_path

    upload_dir = settings.upload_path
    sample_videos_dir = ROOT_DIR / "sample_data" / "videos"

    if not skip_confirm:
        ans = input(
            f"This will delete '{db_path}' and files inside '{upload_dir}' "
            f"(keeping '{sample_videos_dir}' untouched). Continue? [y/N]: "
        )
        if ans.strip().lower() not in {"y", "yes"}:
            print("Cancelled.")
            return

    if db_path and db_path.exists():
        db_path.unlink()
        print(f"Deleted database: {db_path}")

    if upload_dir.exists():
        deleted_count = 0
        for item in upload_dir.iterdir():
            if item.is_dir():
                shutil.rmtree(item, ignore_errors=True)
            else:
                item.unlink(missing_ok=True)
            deleted_count += 1
        print(f"Cleared {deleted_count} item(s) from uploads folder: {upload_dir}")
    upload_dir.mkdir(parents=True, exist_ok=True)

    alembic_exe = BACKEND_DIR / ".venv" / "Scripts" / "alembic.exe"
    cmd = [str(alembic_exe) if alembic_exe.exists() else "alembic", "upgrade", "head"]
    subprocess.run(cmd, cwd=str(BACKEND_DIR), check=True)

    seed_module.seed()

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
    parser = argparse.ArgumentParser(description="Reset PagPahiya demo database and uploads.")
    parser.add_argument("--yes", action="store_true", help="Skip confirmation prompt.")
    args = parser.parse_args()
    reset_demo(skip_confirm=args.yes)
