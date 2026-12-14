from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

import cv2
import numpy as np
from PIL import Image

from app.core.config import ROOT_DIR, settings

YUNET_MODEL_PATH = ROOT_DIR / "models" / "face_detection_yunet_2023mar.onnx"


def _blur_region(img: np.ndarray, x1: int, y1: int, x2: int, y2: int) -> None:
    h, w = img.shape[:2]
    x1c = max(0, min(w - 1, x1))
    y1c = max(0, min(h - 1, y1))
    x2c = max(x1c + 1, min(w, x2))
    y2c = max(y1c + 1, min(h, y2))
    roi = img[y1c:y2c, x1c:x2c]
    if roi.size == 0:
        return
    kw = max(15, ((x2c - x1c) // 3) | 1)
    kh = max(15, ((y2c - y1c) // 3) | 1)
    img[y1c:y2c, x1c:x2c] = cv2.GaussianBlur(roi, (kw, kh), 0)


def detect_faces_bgr(img: np.ndarray) -> List[Tuple[int, int, int, int]]:
    """Detect faces using OpenCV YuNet if available, falling back to Haar cascade."""
    h, w = img.shape[:2]
    boxes: List[Tuple[int, int, int, int]] = []

    if YUNET_MODEL_PATH.exists() and hasattr(cv2, "FaceDetectorYN_create"):
        try:
            detector = cv2.FaceDetectorYN_create(
                str(YUNET_MODEL_PATH), "", (w, h), score_threshold=0.6, nms_threshold=0.3
            )
            _, faces = detector.detect(img)
            if faces is not None:
                for f in faces:
                    fx, fy, fw, fh = int(f[0]), int(f[1]), int(f[2]), int(f[3])
                    boxes.append((fx, fy, fx + fw, fy + fh))
            return boxes
        except Exception:
            pass

    haar_path = Path(cv2.data.haarcascades) / "haarcascade_frontalface_default.xml"
    if haar_path.exists():
        cascade = cv2.CascadeClassifier(str(haar_path))
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        detected = cascade.detectMultiScale(gray, scaleFactor=1.15, minNeighbors=4, minSize=(20, 20))
        for (fx, fy, fw, fh) in detected:
            boxes.append((int(fx), int(fy), int(fx + fw), int(fy + fh)))

    return boxes


def blur_frame_privacy(
    frame_bgr: np.ndarray,
    *,
    vehicle_boxes: Optional[Sequence[Tuple[float, float, float, float]]] = None,
    person_boxes: Optional[Sequence[Tuple[float, float, float, float]]] = None,
    manual_boxes: Optional[Sequence[Dict[str, Any]]] = None,
) -> np.ndarray:
    """Blur detected faces, head regions of person boxes, likely plate areas of vehicles, and manual boxes."""
    out = frame_bgr.copy()
    h, w = out.shape[:2]

    for (x1, y1, x2, y2) in detect_faces_bgr(out):
        _blur_region(out, x1, y1, x2, y2)

    # Blur upper 25% of detected person boxes (heads) for review clips
    if person_boxes:
        for (px1, py1, px2, py2) in person_boxes:
            head_y2 = py1 + 0.28 * (py2 - py1)
            _blur_region(out, int(px1), int(py1), int(px2), int(head_y2))

    # Blur lower 35% of vehicle boxes (likely number plate area)
    if vehicle_boxes:
        for (vx1, vy1, vx2, vy2) in vehicle_boxes:
            plate_y1 = vy1 + 0.65 * (vy2 - vy1)
            _blur_region(out, int(vx1), int(plate_y1), int(vx2), int(vy2))

    # Apply normalized [0..1] manual blur boxes {x, y, w, h}
    if manual_boxes:
        for b in manual_boxes:
            bx = float(b.get("x", 0))
            by = float(b.get("y", 0))
            bw = float(b.get("w", 0))
            bh = float(b.get("h", 0))
            if bw > 0 and bh > 0:
                _blur_region(
                    out,
                    int(bx * w),
                    int(by * h),
                    int((bx + bw) * w),
                    int((by + bh) * h),
                )

    return out


def auto_blur_photo_file(full_path: Path, thumb_path: Path) -> None:
    """Run face blurring on a saved photo file and regenerate its thumbnail."""
    img_bgr = cv2.imread(str(full_path))
    if img_bgr is None:
        return
    blurred = blur_frame_privacy(img_bgr)
    cv2.imwrite(str(full_path), blurred)
    with Image.open(full_path) as pil_img:
        thumb = pil_img.copy()
        thumb.thumbnail((400, 400), Image.Resampling.LANCZOS)
        thumb.save(thumb_path, quality=85)


def apply_manual_blur_to_photo(
    rel_full: str,
    rel_thumb: str,
    manual_boxes: Sequence[Dict[str, Any]],
) -> None:
    if not manual_boxes:
        return
    base = settings.upload_path.resolve()
    full_path = (base / rel_full).resolve()
    thumb_path = (base / rel_thumb).resolve()
    if not full_path.exists():
        return
    img_bgr = cv2.imread(str(full_path))
    if img_bgr is None:
        return
    blurred = blur_frame_privacy(img_bgr, manual_boxes=manual_boxes)
    cv2.imwrite(str(full_path), blurred)
    with Image.open(full_path) as pil_img:
        thumb = pil_img.copy()
        thumb.thumbnail((400, 400), Image.Resampling.LANCZOS)
        thumb.save(thumb_path, quality=85)
