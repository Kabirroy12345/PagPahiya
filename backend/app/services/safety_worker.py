from datetime import datetime, timedelta, timezone
import hashlib
from pathlib import Path
import threading
import time
from typing import Dict, List, Optional, Tuple
import uuid

try:
    import cv2
except ImportError:
    cv2 = None  # type: ignore[assignment]
from fastapi import UploadFile
from sqlalchemy.orm import Session

from app.core.config import ROOT_DIR, settings
from app.core.database import SessionLocal
from app.core.errors import AppError
from app.models import Case, CaseEvent, NearMissEvent, ProcessingJob, SafetyVideo
from app.services.blurring import blur_frame_privacy
from app.services.safety_geometry import (
    Track,
    TrackPoint,
    bottom_center,
    count_zone_crossings,
    detect_near_misses,
    filter_riders_from_walkers,
    smooth_and_filter_tracks,
)
from app.services.settings_service import get_system_settings

MAX_VIDEO_BYTES = 200 * 1024 * 1024  # 200 MB
MAX_VIDEO_DURATION_S = 600.0  # 10 minutes
DEFAULT_YOLO_WEIGHTS = ROOT_DIR / "models" / "yolov8n.pt"


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


async def validate_and_save_video(upload: UploadFile) -> Tuple[str, str, float, int, int, str]:
    """Stream video up to 200 MB, compute SHA-256 hash, verify with OpenCV, check <=10 min, save first frame."""
    if cv2 is None:
        raise AppError(
            "ML_NOT_INSTALLED",
            "ML components not installed. Install backend/requirements-ml.txt to upload and process videos.",
            status_code=503,
        )
    vid_id = uuid.uuid4().hex
    rel_video = f"videos/{vid_id}.mp4"
    rel_frame = f"frames/{vid_id}_frame0.jpg"
    video_dest = settings.upload_path / rel_video
    frame_dest = settings.upload_path / rel_frame
    video_dest.parent.mkdir(parents=True, exist_ok=True)
    frame_dest.parent.mkdir(parents=True, exist_ok=True)

    total = 0
    chunk_size = 1024 * 1024
    hasher = hashlib.sha256()
    try:
        with open(video_dest, "wb") as out_f:
            while True:
                chunk = await upload.read(chunk_size)
                if not chunk:
                    break
                total += len(chunk)
                if total > MAX_VIDEO_BYTES:
                    raise AppError(
                        "FILE_TOO_LARGE",
                        "Video file exceeds 200 MB limit.",
                        status_code=400,
                    )
                hasher.update(chunk)
                out_f.write(chunk)
        if total == 0:
            raise AppError("INVALID_VIDEO", "Uploaded video is empty.", status_code=400)

        cap = cv2.VideoCapture(str(video_dest))
        if not cap.isOpened():
            cap.release()
            raise AppError(
                "INVALID_VIDEO",
                "Could not open video stream. Please upload a valid MP4 or MOV file.",
                status_code=400,
            )
        fps = float(cap.get(cv2.CAP_PROP_FPS) or 0.0)
        frame_count = float(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0.0)
        width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
        height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)
        ok, first_frame = cap.read()
        cap.release()

        if not ok or first_frame is None or width <= 0 or height <= 0:
            raise AppError(
                "INVALID_VIDEO",
                "Video contains no readable frames.",
                status_code=400,
            )

        duration_s = (frame_count / fps) if fps > 0 else 0.0
        if duration_s > MAX_VIDEO_DURATION_S:
            raise AppError(
                "VIDEO_TOO_LONG",
                f"Video is {int(duration_s)} s long; maximum allowed is 600 s (10 minutes).",
                status_code=400,
            )

        blurred_frame, _ = blur_frame_privacy(first_frame)
        cv2.imwrite(str(frame_dest), blurred_frame)
        return rel_video, rel_frame, round(duration_s, 2), width, height, hasher.hexdigest()
    except Exception:
        video_dest.unlink(missing_ok=True)
        frame_dest.unlink(missing_ok=True)
        raise


def _render_review_clip(
    video_path: Path,
    clip_dest: Path,
    event_time_s: float,
    walkers: List[Track],
    riders: List[Track],
    zone_px: List[Tuple[int, int]],
) -> Optional[Path]:
    """Render browser-playable VP8 WebM (or H.264 MP4) clip at real playback speed, keeping boxes on skipped frames."""
    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        return None
    fps = float(cap.get(cv2.CAP_PROP_FPS) or 15.0)
    if fps <= 0:
        fps = 15.0
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 640)
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 360)

    start_s = max(0.0, event_time_s - 2.0)
    end_s = event_time_s + 2.0
    start_frame = int(start_s * fps)
    end_frame = int(end_s * fps)

    clip_dest.parent.mkdir(parents=True, exist_ok=True)
    # Try VP8 WebM first (plays natively in Chrome/Firefox/Edge), then H.264 MP4, then mp4v
    writer = None
    actual_dest = clip_dest
    for codec, suffix in (("VP80", ".webm"), ("avc1", ".mp4"), ("mp4v", ".mp4")):
        candidate_dest = clip_dest.with_suffix(suffix)
        fourcc = cv2.VideoWriter_fourcc(*codec)
        w = cv2.VideoWriter(str(candidate_dest), fourcc, fps, (width, height))
        if w.isOpened():
            writer = w
            actual_dest = candidate_dest
            break
        w.release()
    if writer is None:
        cap.release()
        return None

    walker_by_frame: Dict[int, List[Tuple[float, float, float, float]]] = {}
    rider_by_frame: Dict[int, List[Tuple[float, float, float, float]]] = {}
    for w_tr in walkers:
        for pt in w_tr.points:
            walker_by_frame.setdefault(pt.frame_idx, []).append(pt.bbox)
    for r_tr in riders:
        for pt in r_tr.points:
            rider_by_frame.setdefault(pt.frame_idx, []).append(pt.bbox)

    last_p_boxes: List[Tuple[float, float, float, float]] = []
    last_v_boxes: List[Tuple[float, float, float, float]] = []
    cap.set(cv2.CAP_PROP_POS_FRAMES, start_frame)
    frame_idx = start_frame
    while frame_idx <= end_frame:
        ok, frame = cap.read()
        if not ok or frame is None:
            break
        if frame_idx in walker_by_frame:
            last_p_boxes = walker_by_frame[frame_idx]
        if frame_idx in rider_by_frame:
            last_v_boxes = rider_by_frame[frame_idx]

        frame, _ = blur_frame_privacy(frame, vehicle_boxes=last_v_boxes, person_boxes=last_p_boxes)

        if len(zone_px) >= 3:
            import numpy as np

            pts = np.array(zone_px, dtype=np.int32).reshape((-1, 1, 2))
            cv2.polylines(frame, [pts], isClosed=True, color=(216, 78, 29), thickness=2)

        for (x1, y1, x2, y2) in last_p_boxes:
            cv2.rectangle(frame, (int(x1), int(y1)), (int(x2), int(y2)), (34, 197, 94), 2)
        for (x1, y1, x2, y2) in last_v_boxes:
            cv2.rectangle(frame, (int(x1), int(y1)), (int(x2), int(y2)), (28, 28, 185), 2)

        writer.write(frame)
        frame_idx += 1

    writer.release()
    cap.release()
    return actual_dest


def process_video_job(db: Session, job: ProcessingJob) -> None:
    """Run YOLO nano + ByteTrack on CPU, compute near-misses, render blurred clips."""
    video = db.query(SafetyVideo).filter(SafetyVideo.id == job.video_id).first()
    if not video:
        job.status = "failed"
        job.error_message = "Associated video record not found."
        job.finished_at = datetime.now(timezone.utc)
        db.commit()
        return

    if not video.zone_polygon or len(video.zone_polygon) < 3:
        job.status = "failed"
        job.error_message = "Crossing zone polygon must be drawn before processing."
        job.finished_at = datetime.now(timezone.utc)
        db.commit()
        return

    video_path = (settings.upload_path / video.file_path).resolve()
    if not video_path.exists():
        job.status = "failed"
        job.error_message = "Raw video file is missing from storage."
        job.finished_at = datetime.now(timezone.utc)
        db.commit()
        return

    weights_path = DEFAULT_YOLO_WEIGHTS
    if not weights_path.exists():
        # Allow Ultralytics auto-download if weights not pre-cached, or fail clearly if offline
        weights_arg = "yolov8n.pt"
    else:
        weights_arg = str(weights_path)

    cfg = get_system_settings(db)
    sp_cfg = cfg.get("safety_proof", {})
    pet_threshold_s = float(sp_cfg.get("pet_threshold_s", 1.5))
    frame_stride = max(1, int(sp_cfg.get("frame_stride", 2)))
    conf_thresh = float(sp_cfg.get("confidence", 0.35))

    try:
        from ultralytics import YOLO
    except ImportError as exc:
        job.status = "failed"
        job.error_message = f"Ultralytics YOLO is not installed: {exc}"
        job.finished_at = datetime.now(timezone.utc)
        db.commit()
        return

    try:
        model = YOLO(weights_arg)
        cap = cv2.VideoCapture(str(video_path))
        if not cap.isOpened():
            raise RuntimeError("Could not open video for tracking.")
        fps = float(cap.get(cv2.CAP_PROP_FPS) or 15.0)
        if fps <= 0:
            fps = 15.0
        total_frames = max(1, int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 1))
        width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or video.width or 640)
        height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or video.height or 360)

        cls_names = {0: "person", 1: "bicycle", 3: "motorcycle"}
        tracks_by_id: Dict[int, Track] = {}

        frame_idx = 0
        while True:
            ok, frame = cap.read()
            if not ok or frame is None:
                break
            if frame_idx % frame_stride == 0:
                results = model.track(
                    frame,
                    persist=True,
                    tracker="bytetrack.yaml",
                    classes=[0, 1, 3],
                    conf=conf_thresh,
                    device="cpu",
                    verbose=False,
                )
                if results and results[0].boxes is not None and results[0].boxes.id is not None:
                    boxes_xyxy = results[0].boxes.xyxy.cpu().tolist()
                    ids = results[0].boxes.id.int().cpu().tolist()
                    clss = results[0].boxes.cls.int().cpu().tolist()
                    t_s = frame_idx / fps
                    for bbox, tid, cid in zip(boxes_xyxy, ids, clss):
                        cname = cls_names.get(int(cid))
                        if not cname:
                            continue
                        b = (float(bbox[0]), float(bbox[1]), float(bbox[2]), float(bbox[3]))
                        bx, by = bottom_center(b)
                        tr = tracks_by_id.setdefault(int(tid), Track(track_id=int(tid), cls=cname, points=[]))
                        tr.points.append(
                            TrackPoint(frame_idx=frame_idx, time_s=t_s, x=bx, y=by, bbox=b)
                        )

                prog = min(85, int((frame_idx / total_frames) * 85))
                if prog > job.progress + 5:
                    job.progress = prog
                    db.commit()

            frame_idx += 1

        cap.release()

        zone_px = [(float(pt[0]) * width, float(pt[1]) * height) for pt in video.zone_polygon]
        zone_int = [(int(x), int(y)) for x, y in zone_px]

        cleaned = smooth_and_filter_tracks(list(tracks_by_id.values()), window=3, min_points=3)
        walkers, two_wheelers = filter_riders_from_walkers(cleaned)
        crossings = count_zone_crossings(walkers, zone_px)
        candidates = detect_near_misses(
            walkers, two_wheelers, zone_px, pet_threshold_s=pet_threshold_s
        )

        # Clear any old auto-detected events for this video before saving fresh ones
        db.query(NearMissEvent).filter(
            NearMissEvent.video_id == video.id, NearMissEvent.is_manual.is_(False)
        ).delete()

        for idx_c, cand in enumerate(candidates):
            clip_rel_base = f"clips/{video.id}_{uuid.uuid4().hex[:8]}.webm"
            clip_dest = settings.upload_path / clip_rel_base
            actual_dest = _render_review_clip(
                video_path, clip_dest, cand.event_time_s, walkers, two_wheelers, zone_int
            )
            actual_rel = (
                str(actual_dest.relative_to(settings.upload_path)).replace("\\", "/")
                if actual_dest and actual_dest.exists()
                else None
            )
            db.add(
                NearMissEvent(
                    video_id=video.id,
                    case_id=video.case_id,
                    event_time_s=cand.event_time_s,
                    pet_s=cand.pet_s,
                    walker_track_id=cand.walker_track_id,
                    rider_track_id=cand.rider_track_id,
                    clip_path=actual_rel,
                    review_status="pending",
                    is_manual=False,
                )
            )
            if candidates:
                job.progress = min(98, 85 + int(((idx_c + 1) / len(candidates)) * 13))
                db.commit()

        video.walker_crossings = crossings
        job.status = "done"
        job.progress = 100
        job.finished_at = datetime.now(timezone.utc)

        case = db.query(Case).filter(Case.id == video.case_id).first()
        if case:
            case.safety_proof_verdict = "awaiting_review"
            db.add(
                CaseEvent(
                    case_id=case.id,
                    actor="system:safety-worker",
                    type="video_processed",
                    from_status=case.status,
                    to_status=case.status,
                    note=(
                        f"Processed {video.kind} video: {crossings} walker crossings, "
                        f"{len(candidates)} near-miss candidate(s) awaiting review."
                    ),
                    is_public=False,
                )
            )
        db.commit()
    except Exception as exc:
        job.status = "failed"
        job.error_message = str(exc)[:500]
        job.finished_at = datetime.now(timezone.utc)
        db.commit()


def requeue_interrupted_jobs(db: Session) -> int:
    """Re-queue any jobs left in 'running' state after a server restart."""
    stuck = db.query(ProcessingJob).filter(ProcessingJob.status == "running").all()
    for j in stuck:
        j.status = "queued"
        j.progress = 0
    if stuck:
        db.commit()
    return len(stuck)


def cleanup_old_raw_videos(db: Session, now: Optional[datetime] = None) -> int:
    """Delete raw video files after retention_days once a case is closed."""
    cfg = get_system_settings(db)
    retention_days = int(cfg.get("safety_proof", {}).get("raw_video_retention_days", 14))
    now_utc = _ensure_utc(now or datetime.now(timezone.utc))
    cutoff = now_utc - timedelta(days=retention_days)

    videos = (
        db.query(SafetyVideo)
        .join(Case, SafetyVideo.case_id == Case.id)
        .filter(
            Case.closed_at.is_not(None),
            Case.closed_at <= cutoff,
            SafetyVideo.raw_deleted_at.is_(None),
        )
        .all()
    )
    deleted = 0
    for v in videos:
        p = (settings.upload_path / v.file_path).resolve()
        if p.exists():
            p.unlink(missing_ok=True)
        v.raw_deleted_at = now_utc
        deleted += 1
    if deleted:
        db.commit()
    return deleted


class VideoBackgroundWorker:
    def __init__(self) -> None:
        self._stop_event = threading.Event()
        self._thread: Optional[threading.Thread] = None

    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        db = SessionLocal()
        try:
            requeue_interrupted_jobs(db)
        finally:
            db.close()

        self._stop_event.clear()
        self._thread = threading.Thread(target=self._loop, daemon=True, name="pagpahiya-video-worker")
        self._thread.start()

    def stop(self) -> None:
        self._stop_event.set()
        if self._thread and self._thread.is_alive():
            self._thread.join(timeout=2.0)

    def _loop(self) -> None:
        while not self._stop_event.is_set():
            db = SessionLocal()
            try:
                job = (
                    db.query(ProcessingJob)
                    .filter(ProcessingJob.status == "queued")
                    .order_by(ProcessingJob.created_at.asc())
                    .first()
                )
                if job:
                    job.status = "running"
                    job.started_at = datetime.now(timezone.utc)
                    job.progress = 5
                    db.commit()
                    process_video_job(db, job)
                else:
                    time.sleep(1.5)
            except Exception:
                time.sleep(2.0)
            finally:
                db.close()


video_worker = VideoBackgroundWorker()
