import math
from datetime import datetime, timedelta, timezone
from typing import Optional

from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.models import Case, CaseEvent, Confirmation, Photo, Report, Support, User
from app.services.assignment import deadline_days_for_band
from app.services.geo import haversine_m
from app.services.settings_service import get_system_settings

VALID_STATUSES = {
    "reported",
    "assigned",
    "in_progress",
    "repair_submitted",
    "verified_closed",
    "reopened",
    "repaired_still_risky",
    "not_enough_data",
    "rejected",
}

ALLOWED_TRANSITIONS = {
    "reported": {"assigned", "rejected"},
    "assigned": {"in_progress"},
    "in_progress": {"repair_submitted"},
    "reopened": {"in_progress"},
    "repaired_still_risky": {"in_progress"},
    "not_enough_data": {"in_progress", "repair_submitted", "verified_closed", "reopened"},
    "repair_submitted": {"verified_closed", "reopened", "repaired_still_risky", "not_enough_data"},
}


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def assert_transition_allowed(from_status: str, to_status: str) -> None:
    allowed = ALLOWED_TRANSITIONS.get(from_status, set())
    if to_status not in allowed:
        raise AppError(
            "INVALID_TRANSITION",
            f"Transition from '{from_status}' to '{to_status}' is not allowed.",
            status_code=409,
        )


def is_awaiting_confirmation(case: Case, now: Optional[datetime] = None) -> bool:
    if case.status != "repair_submitted" or case.repair_submitted_at is None:
        return False
    now_utc = _ensure_utc(now or datetime.now(timezone.utc))
    submitted_utc = _ensure_utc(case.repair_submitted_at)
    return (now_utc - submitted_utc) >= timedelta(days=7)


def reject_case(
    db: Session, *, case: Case, admin_user: User, reason: str
) -> Case:
    if admin_user.role != "admin":
        raise AppError("FORBIDDEN", "Only admins can reject a case.", status_code=403)
    assert_transition_allowed(case.status, "rejected")
    clean_reason = reason.strip()
    if not clean_reason:
        raise AppError(
            "VALIDATION_ERROR",
            "A reason is required to reject a case.",
            status_code=400,
            fields={"reason": "Reason is required"},
        )

    prev = case.status
    case.status = "rejected"
    case.reject_reason = clean_reason
    db.add(
        CaseEvent(
            case_id=case.id,
            actor=f"admin:{admin_user.name}",
            type="status_changed",
            from_status=prev,
            to_status="rejected",
            note=f"Rejected: {clean_reason}",
            is_public=True,
        )
    )
    db.commit()
    db.refresh(case)
    return case


def start_work(db: Session, *, case: Case, officer: User) -> Case:
    if officer.role != "officer":
        raise AppError("FORBIDDEN", "Only an agency officer can start work.", status_code=403)
    if case.agency_id != officer.agency_id:
        raise AppError(
            "FORBIDDEN",
            "You are restricted to cases assigned to your agency.",
            status_code=403,
        )
    assert_transition_allowed(case.status, "in_progress")

    prev = case.status
    case.status = "in_progress"
    db.add(
        CaseEvent(
            case_id=case.id,
            actor=f"officer:{officer.name}",
            type="status_changed",
            from_status=prev,
            to_status="in_progress",
            note="Officer started work on this danger spot.",
            is_public=True,
        )
    )
    db.commit()
    db.refresh(case)
    return case


def submit_repair(
    db: Session,
    *,
    case: Case,
    officer: User,
    note: str,
    file_path: str,
    thumb_path: str,
    auto_blurred: bool = True,
    blur_warning: Optional[str] = None,
    now: Optional[datetime] = None,
) -> Case:
    if officer.role != "officer":
        raise AppError("FORBIDDEN", "Only an agency officer can submit a repair.", status_code=403)
    if case.agency_id != officer.agency_id:
        raise AppError(
            "FORBIDDEN",
            "You are restricted to cases assigned to your agency.",
            status_code=403,
        )
    assert_transition_allowed(case.status, "repair_submitted")

    clean_note = note.strip()
    if not clean_note:
        raise AppError(
            "VALIDATION_ERROR",
            "A repair note is required.",
            status_code=400,
            fields={"note": "Repair note is required"},
        )

    now_utc = _ensure_utc(now or datetime.now(timezone.utc))
    prev = case.status
    case.status = "repair_submitted"
    case.repair_submitted_at = now_utc
    case.repair_round = (case.repair_round or 0) + 1
    case.citizen_confirmed_at = None
    case.safety_proof_verdict = None

    photo = Photo(
        case_id=case.id,
        report_id=None,
        kind="repair",
        file_path=file_path,
        thumb_path=thumb_path,
        approved=False,
        uploaded_by=officer.name,
        auto_blurred=auto_blurred,
        blur_warning=blur_warning,
    )
    db.add(photo)

    db.add(
        CaseEvent(
            case_id=case.id,
            actor=f"officer:{officer.name}",
            type="status_changed",
            from_status=prev,
            to_status="repair_submitted",
            note=f"Repair round {case.repair_round} submitted: {clean_note}",
            is_public=True,
        )
    )
    db.commit()
    db.refresh(case)
    return case


def confirm_repair(
    db: Session,
    *,
    case: Case,
    verdict: str,
    comment: str,
    device_hash: str,
    tracking_code: Optional[str] = None,
    lat: Optional[float] = None,
    lng: Optional[float] = None,
    now: Optional[datetime] = None,
) -> Case:
    if verdict not in {"fixed", "not_fixed"}:
        raise AppError(
            "VALIDATION_ERROR",
            "Verdict must be 'fixed' or 'not_fixed'.",
            status_code=400,
            fields={"verdict": "Must be fixed or not_fixed"},
        )

    assert_transition_allowed(
        case.status,
        "verified_closed" if verdict == "fixed" else "reopened",
    )

    is_reporter = False
    if tracking_code:
        report = (
            db.query(Report)
            .filter(
                Report.case_id == case.id,
                Report.tracking_code == tracking_code.strip(),
            )
            .first()
        )
        if not report:
            raise AppError(
                "FORBIDDEN",
                "Tracking code does not match this case.",
                status_code=403,
            )
        first_report = (
            db.query(Report)
            .filter(Report.case_id == case.id)
            .order_by(Report.created_at.asc(), Report.id.asc())
            .first()
        )
        if first_report and report.id == first_report.id:
            is_reporter = True
        else:
            # Joiners count as supporters and still require location within 100 m
            if lat is None or lng is None:
                raise AppError(
                    "FORBIDDEN",
                    "Only the original reporter can confirm without location. Joined reporters count as supporters and must be within 100 m.",
                    status_code=403,
                )
            cfg = get_system_settings(db)
            max_dist = float(cfg["radii"]["confirmation_m"])
            dist = haversine_m(lat, lng, case.lat, case.lng)
            if dist > max_dist:
                raise AppError(
                    "FORBIDDEN",
                    f"You must be within {int(max_dist)} m of the danger spot to confirm (currently {int(dist)} m away).",
                    status_code=403,
                )
    else:
        support = (
            db.query(Support)
            .filter(Support.case_id == case.id, Support.device_hash == device_hash)
            .first()
        )
        if not support:
            raise AppError(
                "FORBIDDEN",
                "Only the original reporter (with tracking code) or a supporter within 100 m can confirm.",
                status_code=403,
            )
        if lat is None or lng is None:
            raise AppError(
                "VALIDATION_ERROR",
                "Current location is required for supporter confirmation.",
                status_code=400,
                fields={"location": "Location is required"},
            )
        cfg = get_system_settings(db)
        max_dist = float(cfg["radii"]["confirmation_m"])
        dist = haversine_m(lat, lng, case.lat, case.lng)
        if dist > max_dist:
            raise AppError(
                "FORBIDDEN",
                f"You must be within {int(max_dist)} m of the danger spot to confirm (currently {int(dist)} m away).",
                status_code=403,
            )

    current_round = max(1, case.repair_round or 1)
    duplicate_conf = (
        db.query(Confirmation)
        .filter(
            Confirmation.case_id == case.id,
            Confirmation.repair_round == current_round,
            Confirmation.device_hash == device_hash,
        )
        .first()
    )
    if duplicate_conf:
        raise AppError(
            "CONFLICT",
            "You have already submitted confirmation for this repair round.",
            status_code=409,
        )

    conf = Confirmation(
        case_id=case.id,
        repair_round=current_round,
        device_hash=device_hash,
        verdict=verdict,
        is_reporter=is_reporter,
        comment=comment.strip(),
    )
    db.add(conf)
    db.flush()

    now_utc = _ensure_utc(now or datetime.now(timezone.utc))

    db.add(
        CaseEvent(
            case_id=case.id,
            actor="reporter" if is_reporter else "supporter",
            type="confirmation_recorded",
            from_status=case.status,
            to_status=case.status,
            note=f"{'Reporter' if is_reporter else 'Supporter'} marked repair as '{verdict}'"
            + (f": {comment.strip()}" if comment.strip() else "."),
            is_public=True,
        )
    )

    supporter_fixed_count = (
        db.query(Confirmation)
        .filter(
            Confirmation.case_id == case.id,
            Confirmation.repair_round == current_round,
            Confirmation.is_reporter.is_(False),
            Confirmation.verdict == "fixed",
        )
        .count()
    )
    supporter_not_fixed_count = (
        db.query(Confirmation)
        .filter(
            Confirmation.case_id == case.id,
            Confirmation.repair_round == current_round,
            Confirmation.is_reporter.is_(False),
            Confirmation.verdict == "not_fixed",
        )
        .count()
    )

    if (is_reporter and verdict == "fixed") or supporter_fixed_count >= 2:
        case.citizen_confirmed_at = now_utc
        if case.requires_safety_proof and case.safety_proof_verdict != "passed":
            db.add(
                CaseEvent(
                    case_id=case.id,
                    actor="system:confirmation",
                    type="citizen_confirmed",
                    from_status=case.status,
                    to_status=case.status,
                    note="Citizen confirmed fix. Waiting for Proof of Safety to pass before closing.",
                    is_public=True,
                )
            )
        else:
            prev_st = case.status
            case.status = "verified_closed"
            case.closed_at = now_utc
            db.add(
                CaseEvent(
                    case_id=case.id,
                    actor="system:confirmation",
                    type="status_changed",
                    from_status=prev_st,
                    to_status="verified_closed",
                    note="Fix verified by citizen confirmation.",
                    is_public=True,
                )
            )
    elif (is_reporter and verdict == "not_fixed") or supporter_not_fixed_count >= 2:
        prev_st = case.status
        case.status = "reopened"
        case.reopen_count = (case.reopen_count or 0) + 1
        case.escalation_level = 0
        band_days = deadline_days_for_band(db, case.priority_band)
        half_days = math.ceil(band_days / 2)
        case.due_at = now_utc + timedelta(days=half_days)
        db.add(
            CaseEvent(
                case_id=case.id,
                actor="system:confirmation",
                type="status_changed",
                from_status=prev_st,
                to_status="reopened",
                note=f"Case reopened (round {case.reopen_count}). Escalation level reset to 0. New deadline in {half_days} days.",
                is_public=True,
            )
        )

    db.commit()
    db.refresh(case)
    return case
