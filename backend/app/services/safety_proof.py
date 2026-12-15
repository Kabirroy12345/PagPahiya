import math
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional

from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.models import Case, CaseEvent, NearMissEvent, ProcessingJob, SafetyVideo, User
from app.services.assignment import deadline_days_for_band, maybe_shorten_deadline
from app.services.priority import recalculate_case_priority
from app.services.safety_geometry import evaluate_before_after
from app.services.settings_service import get_system_settings

SAFETY_PROOF_DEFAULT_CATEGORIES = {
    "missing_crossing",
    "faded_crossing",
    "unsafe_junction",
    "obstruction_into_traffic",
}


def default_requires_safety_proof(category: str, band: str) -> bool:
    return band == "high" and category in SAFETY_PROOF_DEFAULT_CATEGORIES


def _latest_video(db: Session, case_id: str, kind: str, repair_round: Optional[int] = None) -> Optional[SafetyVideo]:
    q = db.query(SafetyVideo).filter(SafetyVideo.case_id == case_id, SafetyVideo.kind == kind)
    if repair_round is not None:
        q = q.filter(SafetyVideo.repair_round == repair_round)
    return q.order_by(SafetyVideo.created_at.desc()).first()


def _video_review_summary(db: Session, video: SafetyVideo) -> Dict[str, Any]:
    events = db.query(NearMissEvent).filter(NearMissEvent.video_id == video.id).all()
    pending = sum(1 for e in events if e.review_status == "pending")
    confirmed = sum(1 for e in events if e.review_status == "confirmed")
    false_det = sum(1 for e in events if e.review_status == "false_detection")
    rate = (
        round((confirmed / video.walker_crossings) * 100.0, 2)
        if video.walker_crossings > 0
        else None
    )
    latest_job = (
        db.query(ProcessingJob)
        .filter(ProcessingJob.video_id == video.id)
        .order_by(ProcessingJob.created_at.desc())
        .first()
    )
    return {
        "video_id": video.id,
        "kind": video.kind,
        "repair_round": video.repair_round,
        "recorded_at": video.recorded_at,
        "duration_s": video.duration_s,
        "walker_crossings": video.walker_crossings,
        "confirmed_near_misses": confirmed,
        "pending_events": pending,
        "false_detections": false_det,
        "rate_per_100": rate,
        "job_status": latest_job.status if latest_job else "not_started",
        "reviewed_by": video.reviewed_by,
        "reviewed_at": video.reviewed_at,
        "all_reviewed": (
            pending == 0
            and video.reviewed_at is not None
            and latest_job is not None
            and latest_job.status == "done"
        ),
    }


def compute_case_safety_comparison(db: Session, case: Case) -> Dict[str, Any]:
    """Compute side-by-side before/after comparison from reviewed videos."""
    cfg = get_system_settings(db)
    sp_cfg = cfg.get("safety_proof", {})
    min_crossings = int(sp_cfg.get("min_crossings", 30))
    min_reduction_pct = float(sp_cfg.get("min_reduction_pct", 30.0))

    before_v = _latest_video(db, case.id, "before")
    current_round = max(1, case.repair_round or 1)
    after_v = _latest_video(db, case.id, "after", repair_round=current_round)

    before_summary = _video_review_summary(db, before_v) if before_v else None
    after_summary = _video_review_summary(db, after_v) if after_v else None

    time_of_day_warning = None
    if before_v and after_v:
        b_mins = before_v.recorded_at.hour * 60 + before_v.recorded_at.minute
        a_mins = after_v.recorded_at.hour * 60 + after_v.recorded_at.minute
        diff = abs(b_mins - a_mins)
        diff = min(diff, 1440 - diff)
        if diff > 120:
            time_of_day_warning = (
                f"Recording times of day differ by {diff // 60}h {diff % 60}m (> 2 hours); "
                "traffic conditions may not be directly comparable."
            )

    if not before_summary or not after_summary:
        verdict = "not_enough_data"
        reason = "Both a before-repair video and an after-repair video for the current round are required."
        decision: Dict[str, Any] = {
            "verdict": verdict,
            "before_rate_per_100": before_summary["rate_per_100"] if before_summary else None,
            "after_rate_per_100": after_summary["rate_per_100"] if after_summary else None,
            "reduction_pct": None,
            "reason": reason,
        }
    elif not before_summary["all_reviewed"] or not after_summary["all_reviewed"]:
        decision = {
            "verdict": "awaiting_review",
            "before_rate_per_100": before_summary["rate_per_100"],
            "after_rate_per_100": after_summary["rate_per_100"],
            "reduction_pct": None,
            "reason": "All detected near-miss events in both videos must be reviewed first.",
        }
    else:
        decision = evaluate_before_after(
            before_crossings=before_summary["walker_crossings"],
            before_near_misses=before_summary["confirmed_near_misses"],
            after_crossings=after_summary["walker_crossings"],
            after_near_misses=after_summary["confirmed_near_misses"],
            min_crossings=min_crossings,
            min_reduction_pct=min_reduction_pct,
        )

    return {
        "requires_safety_proof": case.requires_safety_proof,
        "verdict": decision["verdict"],
        "reason": decision["reason"],
        "before_rate_per_100": decision["before_rate_per_100"],
        "after_rate_per_100": decision["after_rate_per_100"],
        "reduction_pct": decision["reduction_pct"],
        "before": before_summary,
        "after": after_summary,
        "time_of_day_warning": time_of_day_warning,
        "disclaimer": "This is a screening check based on video trajectories, not statistical proof.",
        "citizen_confirmed": case.citizen_confirmed_at is not None,
    }


def apply_safety_review_outcome(
    db: Session, case: Case, *, actor: str = "system:safety-proof", now: Optional[datetime] = None
) -> Dict[str, Any]:
    """Update case priority (near_miss_rate), safety_proof_verdict, and lifecycle status after event review."""
    now_utc = now or datetime.now(timezone.utc)
    cfg = get_system_settings(db)
    min_crossings = int(cfg.get("safety_proof", {}).get("min_crossings", 30))

    # Update case.near_miss_rate from latest fully reviewed video with enough crossings
    reviewed_videos = (
        db.query(SafetyVideo)
        .filter(SafetyVideo.case_id == case.id)
        .order_by(SafetyVideo.recorded_at.desc(), SafetyVideo.created_at.desc())
        .all()
    )
    for v in reviewed_videos:
        summary = _video_review_summary(db, v)
        if summary["all_reviewed"] and summary["walker_crossings"] >= min_crossings and summary["rate_per_100"] is not None:
            case.near_miss_rate = float(summary["rate_per_100"])
            prev_band = case.priority_band
            recalculate_case_priority(db, case, now=now_utc)
            if case.priority_band != prev_band:
                maybe_shorten_deadline(db, case, case.priority_band, now=now_utc)
            break

    comp = compute_case_safety_comparison(db, case)
    verdict = comp["verdict"]
    case.safety_proof_verdict = verdict

    if case.requires_safety_proof and case.status in {"repair_submitted", "not_enough_data"}:
        if verdict == "passed":
            if case.citizen_confirmed_at is not None:
                prev = case.status
                case.status = "verified_closed"
                case.closed_at = now_utc
                db.add(
                    CaseEvent(
                        case_id=case.id,
                        actor=actor,
                        type="status_changed",
                        from_status=prev,
                        to_status="verified_closed",
                        note="Both citizen confirmation and safety proof passed. Case verified closed.",
                        is_public=True,
                    )
                )
            else:
                db.add(
                    CaseEvent(
                        case_id=case.id,
                        actor=actor,
                        type="safety_proof_passed",
                        from_status=case.status,
                        to_status=case.status,
                        note="Safety proof passed. Waiting for citizen confirmation to close.",
                        is_public=True,
                    )
                )
        elif verdict == "still_risky":
            prev = case.status
            case.status = "repaired_still_risky"
            case.reopen_count = (case.reopen_count or 0) + 1
            case.escalation_level = 0
            band_days = deadline_days_for_band(db, case.priority_band)
            half_days = math.ceil(band_days / 2)
            case.due_at = now_utc + timedelta(days=half_days)
            db.add(
                CaseEvent(
                    case_id=case.id,
                    actor=actor,
                    type="status_changed",
                    from_status=prev,
                    to_status="repaired_still_risky",
                    note=f"Safety proof showed the spot is still risky. Escalation reset; new deadline in {half_days} days.",
                    is_public=True,
                )
            )
        elif verdict == "not_enough_data" and comp["before"] and comp["after"]:
            if comp["before"]["all_reviewed"] and comp["after"]["all_reviewed"]:
                prev = case.status
                case.status = "not_enough_data"
                db.add(
                    CaseEvent(
                        case_id=case.id,
                        actor=actor,
                        type="status_changed",
                        from_status=prev,
                        to_status="not_enough_data",
                        note=f"Not enough data for safety proof: {comp['reason']}",
                        is_public=True,
                    )
                )

    db.commit()
    db.refresh(case)
    return comp


def admin_close_without_proof(
    db: Session, *, case: Case, admin_user: User, reason: str, now: Optional[datetime] = None
) -> Case:
    if admin_user.role != "admin":
        raise AppError("FORBIDDEN", "Only admins can close without safety proof.", status_code=403)
    clean_reason = reason.strip()
    if len(clean_reason) < 5:
        raise AppError(
            "VALIDATION_ERROR",
            "A clear reason (at least 5 characters) is required.",
            status_code=400,
            fields={"reason": "Reason required"},
        )
    if case.status in {"verified_closed", "rejected"}:
        raise AppError("CONFLICT", f"Case is already '{case.status}'.", status_code=409)

    now_utc = now or datetime.now(timezone.utc)
    prev = case.status
    case.status = "verified_closed"
    case.safety_proof_verdict = "closed_without_proof"
    case.closed_without_proof_reason = clean_reason
    case.closed_at = now_utc

    db.add(
        CaseEvent(
            case_id=case.id,
            actor=f"admin:{admin_user.name}",
            type="status_changed",
            from_status=prev,
            to_status="verified_closed",
            note=f"Closed without safety proof: {clean_reason}",
            is_public=True,
        )
    )
    db.commit()
    db.refresh(case)
    return case
