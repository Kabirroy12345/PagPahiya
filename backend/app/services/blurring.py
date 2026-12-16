from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

try:
    import cv2
except ImportError:
    cv2 = None  # type: ignore[assignment]
import numpy as np
from PIL import Image

from app.core.config import ROOT_DIR, settings

YUNET_MODEL_PATH = ROOT_DIR / "models" / "face_detection_yunet_2023mar.onnx"
YOLO_WEIGHTS_PATH = ROOT_DIR / "models" / "yolov8n.pt"
VEHICLE_COCO_CLASSES = [1, 2, 3, 5, 7]  # bicycle, car, motorcycle, bus, truck


@lru_cache(maxsize=1)
def _get_cached_yunet() -> Any:
    if cv2 is None or not YUNET_MODEL_PATH.exists() or not hasattr(cv2, "FaceDetectorYN_create"):
        return None
    return cv2.FaceDetectorYN_create(
        str(YUNET_MODEL_PATH), "", (320, 320), score_threshold=0.55, nms_threshold=0.3
    )


@lru_cache(maxsize=1)
def _get_cached_yolo() -> Any:
    if not YOLO_WEIGHTS_PATH.exists():
        return None
    from ultralytics import YOLO

    return YOLO(str(YOLO_WEIGHTS_PATH))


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


def detect_faces_bgr(img: np.ndarray) -> Tuple[List[Tuple[int, int, int, int]], Optional[str]]:
    """Detect faces using cached OpenCV YuNet. Returns (boxes, warning_if_unavailable)."""
    if cv2 is None:
        return [], "ML components not installed (OpenCV missing); inspect manually."
    if not YUNET_MODEL_PATH.exists():
        return [], "Face detector (YuNet) weights not downloaded; inspect manually."
    if not hasattr(cv2, "FaceDetectorYN_create"):
        return [], "OpenCV FaceDetectorYN unavailable in this build; inspect manually."

    h, w = img.shape[:2]
    try:
        detector = _get_cached_yunet()
        if detector is None:
            return [], "Face detector (YuNet) unavailable; inspect manually."
        detector.setInputSize((w, h))
        _, faces = detector.detect(img)
        boxes: List[Tuple[int, int, int, int]] = []
        if faces is not None:
            for f in faces:
                fx, fy, fw, fh = int(f[0]), int(f[1]), int(f[2]), int(f[3])
                boxes.append((fx, fy, fx + fw, fy + fh))
        return boxes, None
    except Exception as exc:
        return [], f"Face detection failed ({exc}); inspect manually."


def detect_vehicles_bgr(img: np.ndarray) -> Tuple[List[Tuple[float, float, float, float]], Optional[str]]:
    """Detect vehicles in photos using cached YOLO nano so number plates can be blurred."""
    if not YOLO_WEIGHTS_PATH.exists():
        return [], "Vehicle detector (YOLO) weights not downloaded; inspect number plates manually."
    try:
        model = _get_cached_yolo()
        if model is None:
            return [], "Vehicle detector (YOLO) unavailable; inspect manually."
        results = model.predict(
            img, classes=VEHICLE_COCO_CLASSES, conf=0.30, device="cpu", verbose=False
        )
        boxes: List[Tuple[float, float, float, float]] = []
        if results and results[0].boxes is not None:
            for b in results[0].boxes.xyxy.cpu().tolist():
                boxes.append((float(b[0]), float(b[1]), float(b[2]), float(b[3])))
        return boxes, None
    except ImportError:
        return [], "ML components not installed (Ultralytics missing); inspect number plates manually."
    except Exception as exc:
        return [], f"Vehicle plate detection failed ({exc}); inspect manually."


def blur_frame_privacy(
    frame_bgr: np.ndarray,
    *,
    vehicle_boxes: Optional[Sequence[Tuple[float, float, float, float]]] = None,
    person_boxes: Optional[Sequence[Tuple[float, float, float, float]]] = None,
    manual_boxes: Optional[Sequence[Dict[str, Any]]] = None,
    run_face_detector: bool = True,
) -> Tuple[np.ndarray, Optional[str]]:
    """Blur detected faces, head regions, likely plate areas of vehicles, and manual boxes."""
    out = frame_bgr.copy()
    h, w = out.shape[:2]
    warnings: List[str] = []

    if run_face_detector:
        face_boxes, face_warn = detect_faces_bgr(out)
        if face_warn:
            warnings.append(face_warn)
        for (x1, y1, x2, y2) in face_boxes:
            _blur_region(out, x1, y1, x2, y2)

    if person_boxes:
        for (px1, py1, px2, py2) in person_boxes:
            head_y2 = py1 + 0.28 * (py2 - py1)
            _blur_region(out, int(px1), int(py1), int(px2), int(head_y2))

    if vehicle_boxes:
        for (vx1, vy1, vx2, vy2) in vehicle_boxes:
            plate_y1 = vy1 + 0.65 * (vy2 - vy1)
            _blur_region(out, int(vx1), int(plate_y1), int(vx2), int(vy2))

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

    return out, (" ".join(warnings) if warnings else None)


def auto_blur_photo_file(full_path: Path, thumb_path: Path) -> Tuple[bool, Optional[str]]:
    """Run face and vehicle plate blurring on a saved photo. Returns (auto_blurred_ok, warning)."""
    img_bgr = cv2.imread(str(full_path))
    if img_bgr is None:
        return False, "Could not decode image for privacy blurring."

    vehicle_boxes, veh_warn = detect_vehicles_bgr(img_bgr)
    blurred, face_warn = blur_frame_privacy(
        img_bgr, vehicle_boxes=vehicle_boxes, run_face_detector=True
    )
    cv2.imwrite(str(full_path), blurred)
    with Image.open(full_path) as pil_img:
        thumb = pil_img.copy()
        thumb.thumbnail((400, 400), Image.Resampling.LANCZOS)
        thumb.save(thumb_path, quality=85)

    warnings = [w for w in (face_warn, veh_warn) if w]
    if warnings:
        return False, " ".join(warnings)
    return True, None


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
    blurred, _ = blur_frame_privacy(
        img_bgr, manual_boxes=manual_boxes, run_face_detector=False
    )
    cv2.imwrite(str(full_path), blurred)
    with Image.open(full_path) as pil_img:
        thumb = pil_img.copy()
        thumb.thumbnail((400, 400), Image.Resampling.LANCZOS)
        thumb.save(thumb_path, quality=85)
