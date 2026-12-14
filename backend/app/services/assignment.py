from datetime import datetime, timedelta, timezone
from typing import Optional

from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.models import Agency, Case, CaseEvent, RoadSegment
from app.services.geo import find_matching_road_segment
from app.services.settings_service import get_system_settings


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def deadline_days_for_band(db: Session, band: str) -> int:
    cfg = get_system_settings(db)
    days_map = cfg["deadline_days"]
    return int(days_map.get(band, days_map.get("low", 30)))


def compute_due_at(
    db: Session, band: str, from_dt: Optional[datetime] = None
) -> datetime:
    base = _ensure_utc(from_dt or datetime.now(timezone.utc))
    days = deadline_days_for_band(db, band)
    return base + timedelta(days=days)


def maybe_shorten_deadline(
    db: Session, case: Case, new_band: str, now: Optional[datetime] = None
) -> None:
    """If the band rises, the deadline may get shorter, never longer."""
    if case.due_at is None or case.status not in {"assigned", "in_progress", "reopened"}:
        return
    base = _ensure_utc(case.assigned_at or now or datetime.now(timezone.utc))
    candidate_due = compute_due_at(db, new_band, from_dt=base)
    current_due = _ensure_utc(case.due_at)
    if candidate_due < current_due:
        case.due_at = candidate_due


def auto_assign_case(
    db: Session, case: Case, now: Optional[datetime] = None
) -> bool:
    """Match case coordinates to road_segments; return True if assigned."""
    segment = find_matching_road_segment(db, case.lat, case.lng)
    if not segment:
        return False

    now_utc = _ensure_utc(now or datetime.now(timezone.utc))
    prev_status = case.status
    case.agency_id = segment.agency_id
    case.status = "assigned"
    case.assigned_at = now_utc
    case.due_at = compute_due_at(db, case.priority_band, from_dt=now_utc)

    db.add(
        CaseEvent(
            case_id=case.id,
            actor="system:assignment",
            type="status_changed",
            from_status=prev_status,
            to_status="assigned",
            note=f"Auto-assigned via road segment '{segment.name}'.",
            is_public=True,
        )
    )
    return True


def admin_assign_case(
    db: Session,
    *,
    case: Case,
    agency_id: str,
    actor_name: str,
    save_segment_name: Optional[str] = None,
    save_segment_radius_m: Optional[float] = None,
    now: Optional[datetime] = None,
) -> Case:
    if case.status != "reported":
        raise AppError(
            "INVALID_TRANSITION",
            f"Cannot assign case from status '{case.status}'. Only 'reported' cases can be assigned.",
            status_code=409,
        )

    agency = db.query(Agency).filter(Agency.id == agency_id).first()
    if not agency:
        raise AppError("NOT_FOUND", "Target agency not found.", status_code=404)

    now_utc = _ensure_utc(now or datetime.now(timezone.utc))
    case.agency_id = agency.id
    case.status = "assigned"
    case.assigned_at = now_utc
    case.due_at = compute_due_at(db, case.priority_band, from_dt=now_utc)

    note = f"Assigned to {agency.name} by admin."
    if save_segment_name and save_segment_radius_m:
        segment = RoadSegment(
            name=save_segment_name.strip(),
            center_lat=case.lat,
            center_lng=case.lng,
            radius_m=float(save_segment_radius_m),
            agency_id=agency.id,
        )
        db.add(segment)
        note += f" Saved new road segment '{segment.name}' ({int(segment.radius_m)} m)."

    db.add(
        CaseEvent(
            case_id=case.id,
            actor=actor_name,
            type="status_changed",
            from_status="reported",
            to_status="assigned",
            note=note,
            is_public=True,
        )
    )
    db.commit()
    db.refresh(case)
    return case
