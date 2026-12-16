from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, File, Form, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.api.deps import require_admin, require_staff
from app.api.serializers import serialize_staff_case_detail
from app.core.database import get_db
from app.core.errors import AppError
from app.models import (
    Case,
    CaseEvent,
    NearMissEvent,
    ProcessingJob,
    SafetyVideo,
    User,
)
from app.schemas import (
    CloseWithoutProofRequest,
    EventReviewRequest,
    ManualEventRequest,
    NearMissEventOut,
    ProcessingJobOut,
    SafetyProofPanelOut,
    SafetyVideoOut,
    StaffCaseDetailOut,
    ToggleSafetyProofRequest,
    ZonePolygonRequest,
)
from app.services.photos import resolve_upload_file
from app.services.safety_proof import (
    admin_close_without_proof,
    apply_safety_review_outcome,
    compute_case_safety_comparison,
)
from app.services.safety_worker import validate_and_save_video

router = APIRouter(tags=["safety-proof"])


def _find_case_for_staff(db: Session, case_id_or_public: str, user: User) -> Case:
    case = (
        db.query(Case)
        .filter(or_(Case.id == case_id_or_public, Case.public_id == case_id_or_public))
        .first()
    )
    if not case:
        raise AppError("NOT_FOUND", "Case not found.", status_code=404)
    if user.role == "officer" and case.agency_id != user.agency_id:
        raise AppError(
            "FORBIDDEN",
            "Officers can only access safety proof for cases assigned to their agency.",
            status_code=403,
        )
    return case


def _serialize_job(job: ProcessingJob) -> ProcessingJobOut:
    return ProcessingJobOut(
        id=job.id,
        video_id=job.video_id,
        status=job.status,
        progress=job.progress,
        error_message=job.error_message,
        created_at=job.created_at,
        started_at=job.started_at,
        finished_at=job.finished_at,
    )


def _serialize_event(ev: NearMissEvent) -> NearMissEventOut:
    return NearMissEventOut(
        id=ev.id,
        video_id=ev.video_id,
        event_time_s=ev.event_time_s,
        pet_s=ev.pet_s,
        walker_track_id=ev.walker_track_id,
        rider_track_id=ev.rider_track_id,
        clip_url=f"/api/staff/events/{ev.id}/clip" if ev.clip_path else None,
        review_status=ev.review_status,
        is_manual=ev.is_manual,
        reviewed_by=ev.reviewed_by,
        review_note=ev.review_note,
    )


def _serialize_video(v: SafetyVideo) -> SafetyVideoOut:
    latest_job = _serialize_job(v.jobs[-1]) if v.jobs else None
    return SafetyVideoOut(
        id=v.id,
        case_id=v.case_id,
        kind=v.kind,
        repair_round=v.repair_round,
        recorded_at=v.recorded_at,
        duration_s=v.duration_s,
        width=v.width,
        height=v.height,
        frame_url=f"/api/staff/videos/{v.id}/frame",
        zone_polygon=v.zone_polygon,
        walker_crossings=v.walker_crossings,
        uploaded_by=v.uploaded_by,
        reviewed_by=v.reviewed_by,
        reviewed_at=v.reviewed_at,
        latest_job=latest_job,
        events=[_serialize_event(e) for e in v.near_miss_events],
    )


@router.get("/staff/cases/{case_id}/safety-proof", response_model=SafetyProofPanelOut)
def get_safety_proof_panel(
    case_id: str,
    user: User = Depends(require_staff),
    db: Session = Depends(get_db),
) -> SafetyProofPanelOut:
    case = _find_case_for_staff(db, case_id, user)
    comp = compute_case_safety_comparison(db, case)
    videos = [_serialize_video(v) for v in case.safety_videos]
    return SafetyProofPanelOut(
        case_public_id=case.public_id,
        requires_safety_proof=case.requires_safety_proof,
        comparison=comp,
        videos=videos,
    )


@router.post("/staff/cases/{case_id}/videos", response_model=SafetyVideoOut, status_code=201)
async def upload_safety_video(
    case_id: str,
    kind: str = Form(...),
    recorded_at: str = Form(...),
    file: UploadFile = File(...),
    user: User = Depends(require_staff),
    db: Session = Depends(get_db),
) -> SafetyVideoOut:
    case = _find_case_for_staff(db, case_id, user)
    if kind not in {"before", "after"}:
        raise AppError("VALIDATION_ERROR", "Video kind must be 'before' or 'after'.", status_code=400)

    try:
        rec_dt = datetime.fromisoformat(recorded_at.replace("Z", "+00:00"))
        if rec_dt.tzinfo is None:
            rec_dt = rec_dt.replace(tzinfo=timezone.utc)
    except ValueError as exc:
        raise AppError("VALIDATION_ERROR", "Invalid recorded_at ISO datetime.", status_code=400) from exc

    repair_round = 0 if kind == "before" else max(1, case.repair_round or 1)

    if case.repair_submitted_at is not None:
        rep_dt = (
            case.repair_submitted_at
            if case.repair_submitted_at.tzinfo
            else case.repair_submitted_at.replace(tzinfo=timezone.utc)
        )
        if kind == "before" and rec_dt >= rep_dt:
            raise AppError(
                "VALIDATION_ERROR",
                "Before video recording time must be earlier than the repair submission time.",
                status_code=400,
            )
        if kind == "after" and rec_dt <= rep_dt:
            raise AppError(
                "VALIDATION_ERROR",
                "After video recording time must be later than the repair submission time.",
                status_code=400,
            )

    if kind == "after":
        before_v = (
            db.query(SafetyVideo)
            .filter(SafetyVideo.case_id == case.id, SafetyVideo.kind == "before")
            .order_by(SafetyVideo.recorded_at.desc())
            .first()
        )
        if before_v:
            b_dt = (
                before_v.recorded_at
                if before_v.recorded_at.tzinfo
                else before_v.recorded_at.replace(tzinfo=timezone.utc)
            )
            if rec_dt <= b_dt:
                raise AppError(
                    "VALIDATION_ERROR",
                    "After video recording time must be later than the before video.",
                    status_code=400,
                )

    rel_video, rel_frame, duration_s, width, height, file_hash = await validate_and_save_video(file)

    dup = (
        db.query(SafetyVideo.id)
        .filter(SafetyVideo.case_id == case.id, SafetyVideo.file_hash == file_hash)
        .first()
    )
    if dup:
        from app.services.photos import delete_saved_photo

        delete_saved_photo(rel_video, rel_frame)
        raise AppError(
            "CONFLICT",
            "This exact video file has already been uploaded for this case.",
            status_code=409,
        )

    video = SafetyVideo(
        case_id=case.id,
        kind=kind,
        repair_round=repair_round,
        recorded_at=rec_dt,
        duration_s=duration_s,
        width=width,
        height=height,
        file_path=rel_video,
        frame_path=rel_frame,
        file_hash=file_hash,
        uploaded_by=user.name,
    )
    db.add(video)
    db.add(
        CaseEvent(
            case_id=case.id,
            actor=f"{user.role}:{user.name}",
            type="video_uploaded",
            from_status=case.status,
            to_status=case.status,
            note=f"Uploaded {kind} safety video (round {repair_round}, {duration_s} s).",
            is_public=False,
        )
    )
    db.commit()
    db.refresh(video)
    return _serialize_video(video)


@router.get("/staff/videos/{video_id}/frame")
def get_video_frame(
    video_id: str,
    user: User = Depends(require_staff),
    db: Session = Depends(get_db),
):
    video = db.query(SafetyVideo).filter(SafetyVideo.id == video_id).first()
    if not video:
        raise AppError("NOT_FOUND", "Video not found.", status_code=404)
    _find_case_for_staff(db, video.case_id, user)

    try:
        import cv2  # noqa: F401
        import ultralytics  # noqa: F401
    except ImportError as exc:
        raise AppError(
            "ML_NOT_INSTALLED",
            "ML components not installed. Install backend/requirements-ml.txt to process safety videos.",
            status_code=503,
        ) from exc
    path = resolve_upload_file(video.frame_path)
    return FileResponse(path, media_type="image/jpeg")


@router.put("/staff/videos/{video_id}/zone", response_model=ProcessingJobOut)
def set_video_zone_and_queue(
    video_id: str,
    body: ZonePolygonRequest,
    user: User = Depends(require_staff),
    db: Session = Depends(get_db),
) -> ProcessingJobOut:
    video = db.query(SafetyVideo).filter(SafetyVideo.id == video_id).first()
    if not video:
        raise AppError("NOT_FOUND", "Video not found.", status_code=404)
    _find_case_for_staff(db, video.case_id, user)

    try:
        import cv2  # noqa: F401
        import ultralytics  # noqa: F401
    except ImportError as exc:
        raise AppError(
            "ML_NOT_INSTALLED",
            "ML components not installed. Install backend/requirements-ml.txt to process safety videos.",
            status_code=503,
        ) from exc

    for pt in body.zone_polygon:
        if len(pt) != 2 or not (0.0 <= pt[0] <= 1.0) or not (0.0 <= pt[1] <= 1.0):
            raise AppError(
                "VALIDATION_ERROR",
                "Each polygon point must be [x, y] normalized between 0.0 and 1.0.",
                status_code=400,
            )

    video.zone_polygon = body.zone_polygon
    job = ProcessingJob(
        video_id=video.id,
        case_id=video.case_id,
        status="queued",
        progress=0,
    )
    db.add(job)
    db.commit()
    db.refresh(job)
    return _serialize_job(job)


@router.get("/staff/jobs/{job_id}", response_model=ProcessingJobOut)
def get_job_status(
    job_id: str,
    user: User = Depends(require_staff),
    db: Session = Depends(get_db),
) -> ProcessingJobOut:
    job = db.query(ProcessingJob).filter(ProcessingJob.id == job_id).first()
    if not job:
        raise AppError("NOT_FOUND", "Processing job not found.", status_code=404)
    _find_case_for_staff(db, job.case_id, user)
    return _serialize_job(job)


@router.get("/staff/events/{event_id}/clip")
def get_event_clip(
    event_id: str,
    user: User = Depends(require_staff),
    db: Session = Depends(get_db),
):
    ev = db.query(NearMissEvent).filter(NearMissEvent.id == event_id).first()
    if not ev or not ev.clip_path:
        raise AppError("NOT_FOUND", "Review clip not found.", status_code=404)
    _find_case_for_staff(db, ev.case_id, user)
    path = resolve_upload_file(ev.clip_path)
    media_type = "video/webm" if path.suffix.lower() == ".webm" else "video/mp4"
    return FileResponse(path, media_type=media_type)


@router.post("/staff/videos/{video_id}/mark-reviewed", response_model=SafetyProofPanelOut)
def mark_video_reviewed(
    video_id: str,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> SafetyProofPanelOut:
    video = db.query(SafetyVideo).filter(SafetyVideo.id == video_id).first()
    if not video:
        raise AppError("NOT_FOUND", "Video not found.", status_code=404)
    if video.uploaded_by == user.name:
        raise AppError(
            "FORBIDDEN",
            "The person who uploaded a video cannot mark it as reviewed.",
            status_code=403,
        )
    case = _find_case_for_staff(db, video.case_id, user)
    video.reviewed_by = f"{user.role}:{user.name}"
    video.reviewed_at = datetime.now(timezone.utc)
    db.add(
        CaseEvent(
            case_id=case.id,
            actor=f"admin:{user.name}",
            type="video_reviewed",
            from_status=case.status,
            to_status=case.status,
            note=f"Admin {user.name} marked {video.kind} video (round {video.repair_round}) as fully reviewed.",
            is_public=False,
        )
    )
    db.flush()

    comp = apply_safety_review_outcome(db, case, actor=f"{user.role}:{user.name}")
    return SafetyProofPanelOut(
        case_public_id=case.public_id,
        requires_safety_proof=case.requires_safety_proof,
        comparison=comp,
        videos=[_serialize_video(v) for v in case.safety_videos],
    )


@router.post("/staff/events/{event_id}/review", response_model=SafetyProofPanelOut)
def review_near_miss_event(
    event_id: str,
    body: EventReviewRequest,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> SafetyProofPanelOut:
    ev = db.query(NearMissEvent).filter(NearMissEvent.id == event_id).first()
    if not ev:
        raise AppError("NOT_FOUND", "Event not found.", status_code=404)
    video = ev.video
    if video and video.uploaded_by == user.name:
        raise AppError(
            "FORBIDDEN",
            "The person who uploaded a video cannot review its events.",
            status_code=403,
        )
    clean_note = body.review_note.strip()
    if body.review_status == "false_detection" and len(clean_note) < 5:
        raise AppError(
            "VALIDATION_ERROR",
            "Marking an event as false detection requires a note of at least 5 characters.",
            status_code=400,
            fields={"review_note": "At least 5 characters required"},
        )
    case = _find_case_for_staff(db, ev.case_id, user)

    ev.review_status = body.review_status
    ev.review_note = clean_note
    ev.reviewed_by = f"{user.role}:{user.name}"
    if video:
        # Reset video reviewed state on any event change so it must be confirmed again
        video.reviewed_by = None
        video.reviewed_at = None
    db.add(
        CaseEvent(
            case_id=case.id,
            actor=f"admin:{user.name}",
            type="event_reviewed",
            from_status=case.status,
            to_status=case.status,
            note=f"Event at {ev.event_time_s}s marked {body.review_status}"
            + (f": {clean_note}" if clean_note else "."),
            is_public=False,
        )
    )
    db.flush()

    comp = apply_safety_review_outcome(db, case, actor=f"{user.role}:{user.name}")
    return SafetyProofPanelOut(
        case_public_id=case.public_id,
        requires_safety_proof=case.requires_safety_proof,
        comparison=comp,
        videos=[_serialize_video(v) for v in case.safety_videos],
    )


@router.post("/staff/videos/{video_id}/events/manual", response_model=SafetyProofPanelOut, status_code=201)
def add_manual_near_miss_event(
    video_id: str,
    body: ManualEventRequest,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> SafetyProofPanelOut:
    video = db.query(SafetyVideo).filter(SafetyVideo.id == video_id).first()
    if not video:
        raise AppError("NOT_FOUND", "Video not found.", status_code=404)
    if video.uploaded_by == user.name:
        raise AppError(
            "FORBIDDEN",
            "The person who uploaded a video cannot add manual events to it.",
            status_code=403,
        )
    case = _find_case_for_staff(db, video.case_id, user)

    db.add(
        NearMissEvent(
            video_id=video.id,
            case_id=case.id,
            event_time_s=body.event_time_s,
            pet_s=body.pet_s,
            review_status="confirmed",
            is_manual=True,
            reviewed_by=f"{user.role}:{user.name}",
            review_note=body.review_note.strip() or "Added manually during human review.",
        )
    )
    video.reviewed_by = None
    video.reviewed_at = None
    db.add(
        CaseEvent(
            case_id=case.id,
            actor=f"admin:{user.name}",
            type="event_reviewed",
            from_status=case.status,
            to_status=case.status,
            note=f"Manual near-miss added at {body.event_time_s}s (PET {body.pet_s}s).",
            is_public=False,
        )
    )
    db.flush()

    comp = apply_safety_review_outcome(db, case, actor=f"{user.role}:{user.name}")
    return SafetyProofPanelOut(
        case_public_id=case.public_id,
        requires_safety_proof=case.requires_safety_proof,
        comparison=comp,
        videos=[_serialize_video(v) for v in case.safety_videos],
    )


@router.post("/admin/cases/{case_id}/safety-proof/toggle", response_model=StaffCaseDetailOut)
def toggle_safety_proof(
    case_id: str,
    body: ToggleSafetyProofRequest,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> StaffCaseDetailOut:
    case = _find_case_for_staff(db, case_id, admin_user)
    case.requires_safety_proof = body.requires_safety_proof
    db.add(
        CaseEvent(
            case_id=case.id,
            actor=f"admin:{admin_user.name}",
            type="safety_proof_toggled",
            from_status=case.status,
            to_status=case.status,
            note=f"Set requires_safety_proof={body.requires_safety_proof}: {body.reason.strip()}",
            is_public=True,
        )
    )
    db.commit()
    db.refresh(case)
    return serialize_staff_case_detail(db, case)


@router.post("/admin/cases/{case_id}/close-without-proof", response_model=StaffCaseDetailOut)
def close_without_safety_proof(
    case_id: str,
    body: CloseWithoutProofRequest,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> StaffCaseDetailOut:
    case = _find_case_for_staff(db, case_id, admin_user)
    updated = admin_close_without_proof(db, case=case, admin_user=admin_user, reason=body.reason)
    return serialize_staff_case_detail(db, updated)
