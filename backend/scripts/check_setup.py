"""Check Python, ML packages, model weights, DB migration status, and upload writability."""
import importlib
from pathlib import Path
import sys

BACKEND_DIR = Path(__file__).resolve().parents[1]
ROOT_DIR = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from alembic.config import Config
from alembic.runtime.migration import MigrationContext
from alembic.script import ScriptDirectory
from app.core.config import settings
from app.core.database import engine


def main() -> int:
    print(f"Python: {sys.version.split()[0]}")
    print(f"Database URL: {settings.DATABASE_URL}")

    # ML packages
    for pkg in ("cv2", "ultralytics", "lap"):
        try:
            mod = importlib.import_module(pkg)
            ver = getattr(mod, "__version__", "installed")
            print(f"[OK] {pkg}: {ver}")
        except ImportError:
            print(f"[MISSING] {pkg}: not installed (install backend/requirements-ml.txt for video/plate ML)")

    # Model files
    models_dir = ROOT_DIR / "models"
    for fname in ("face_detection_yunet_2023mar.onnx", "yolov8n.pt"):
        p = models_dir / fname
        if p.exists():
            print(f"[OK] model {fname}: {p.stat().st_size} bytes")
        else:
            print(f"[MISSING] model {fname}: run 'python scripts/download_models.py'")

    # DB migration status
    try:
        alembic_cfg = Config(str(BACKEND_DIR / "alembic.ini"))
        alembic_cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
        script = ScriptDirectory.from_config(alembic_cfg)
        head_rev = script.get_current_head()
        with engine.connect() as conn:
            ctx = MigrationContext.configure(conn)
            cur_rev = ctx.get_current_revision()
        status = "up-to-date" if cur_rev == head_rev else f"behind (current={cur_rev}, head={head_rev})"
        print(f"[DB] Alembic migration: {status}")
    except Exception as exc:
        print(f"[DB] Error checking migrations: {exc}")

    # Upload directory writable
    try:
        up = settings.upload_path
        probe = up / ".write_test"
        probe.write_text("ok", encoding="utf-8")
        probe.unlink(missing_ok=True)
        print(f"[OK] Upload folder writable: {up}")
    except Exception as exc:
        print(f"[FAIL] Upload folder not writable ({settings.upload_path}): {exc}")
        return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
