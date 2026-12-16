"""Download YuNet face detector and YOLOv8n weights with size and SHA-256 verification."""
import hashlib
from pathlib import Path
import sys

import requests

ROOT_DIR = Path(__file__).resolve().parents[2]
MODELS_DIR = ROOT_DIR / "models"

MODELS = {
    "face_detection_yunet_2023mar.onnx": {
        "url": "https://github.com/opencv/opencv_zoo/raw/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx",
        "min_bytes": 150_000,
        "sha256": "8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4",
    },
    "yolov8n.pt": {
        "url": "https://github.com/ultralytics/assets/releases/download/v8.2.0/yolov8n.pt",
        "min_bytes": 5_000_000,
        "sha256": "f59b3d833e2ff32e194b5bb8e08d211dc7c5bdf144b90d2c8412c47ccfc83b36",
    },
}


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def download_all() -> None:
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    for name, spec in MODELS.items():
        dest = MODELS_DIR / name
        if dest.exists() and dest.stat().st_size >= spec["min_bytes"]:
            digest = sha256_file(dest)
            if spec["sha256"] is None or digest == spec["sha256"]:
                print(f"[OK] {name} already present ({dest.stat().st_size} bytes, sha256={digest[:12]}...)")
                continue

        print(f"Downloading {name} from {spec['url']} ...")
        tmp = dest.with_suffix(".tmp")
        with requests.get(spec["url"], stream=True, timeout=120) as resp:
            resp.raise_for_status()
            with open(tmp, "wb") as f:
                for chunk in resp.iter_content(chunk_size=65536):
                    if chunk:
                        f.write(chunk)
        size = tmp.stat().st_size
        if size < spec["min_bytes"]:
            tmp.unlink(missing_ok=True)
            raise RuntimeError(f"{name} size {size} bytes is smaller than expected {spec['min_bytes']}.")
        digest = sha256_file(tmp)
        if spec["sha256"] and digest != spec["sha256"]:
            tmp.unlink(missing_ok=True)
            raise RuntimeError(f"{name} SHA-256 mismatch: got {digest}, expected {spec['sha256']}.")
        tmp.replace(dest)
        print(f"[SAVED] {name} ({size} bytes, sha256={digest[:12]}...)")


if __name__ == "__main__":
    try:
        download_all()
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        sys.exit(1)
