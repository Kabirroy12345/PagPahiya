from typing import Any, Dict, List, Optional, Sequence
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models import Agency, Case, CaseEvent, Photo, Support
from app.schemas import (
    CaseDetailOut,
    CaseEventOut,
    CaseSummaryOut,
    PhotoOut,
    PublicSafetySummaryOut,
    StaffCaseDetailOut,
)
from app.services.lifecycle import is_awaiting_confirmation
from app.services.safety_proof import compute_case_safety_comparison


def serialize_photo(photo: Photo) -> PhotoOut:
    return PhotoOut(
        id=photo.id,
        kind=photo.kind,
        approved=photo.approved,
        url=f"/api/photos/{photo.id}/file",
        thumb_url=f"/api/photos/{photo.id}/thumb",
        uploaded_by=photo.uploaded_by,
        auto_blurred=photo.auto_blurred,
        blur_warning=photo.blur_warning,
        created_at=photo.created_at,
    )


def serialize_event(ev: CaseEvent) -> CaseEventOut:
    return CaseEventOut(
        id=ev.id,
        actor=ev.actor,
        type=ev.type,
        from_status=ev.from_status,
        to_status=ev.to_status,
        note=ev.note,
        is_public=ev.is_public,
        created_at=ev.created_at,
    )


_UNSET = object()


def serialize_case_summary(
    db: Session,
    case: Case,
    supporters_count: Optional[int] = None,
    agency_name: Any = _UNSET,
) -> CaseSummaryOut:
    if supporters_count is None:
        supporters_count = db.query(Support).filter(Support.case_id == case.id).count()
    resolved_agency_name = (
        (case.agency.name if case.agency else None)
        if agency_name is _UNSET
        else agency_name
    )
    return CaseSummaryOut(
        id=case.id,
        public_id=case.public_id,
        category=case.category,
        title=case.title,
        lat=case.lat,
        lng=case.lng,
        address_note=case.address_note,
        status=case.status,
        priority_score=case.priority_score,
        priority_band=case.priority_band,
        agency_id=case.agency_id,
        agency_name=resolved_agency_name,
        due_at=case.due_at,
        escalation_level=case.escalation_level,
        supporters_count=supporters_count,
        awaiting_confirmation=is_awaiting_confirmation(case),
        is_demo=case.is_demo,
        requires_safety_proof=case.requires_safety_proof,
        safety_proof_verdict=case.safety_proof_verdict,
        created_at=case.created_at,
    )


def serialize_case_summaries(db: Session, cases: Sequence[Case]) -> List[CaseSummaryOut]:
    """Batch-serialize Case summaries with O(1) queries instead of N+1 support/agency lookups."""
    if not cases:
        return []
    case_ids = [c.id for c in cases]
    support_rows = (
        db.query(Support.case_id, func.count(Support.id))
        .filter(Support.case_id.in_(case_ids))
        .group_by(Support.case_id)
        .all()
    )
    support_map: Dict[str, int] = {cid: int(cnt) for cid, cnt in support_rows}

    agency_ids = {c.agency_id for c in cases if c.agency_id}
    agency_map: Dict[str, str] = {}
    if agency_ids:
        for ag_id, ag_name in (
            db.query(Agency.id, Agency.name).filter(Agency.id.in_(agency_ids)).all()
        ):
            agency_map[ag_id] = ag_name

    return [
        serialize_case_summary(
            db,
            c,
            supporters_count=support_map.get(c.id, 0),
            agency_name=agency_map.get(c.agency_id) if c.agency_id else None,
        )
        for c in cases
    ]


def build_public_safety_summary(db: Session, case: Case) -> Optional[PublicSafetySummaryOut]:
    if not case.requires_safety_proof and not case.safety_videos and not case.safety_proof_verdict:
        return None
    comp = compute_case_safety_comparison(db, case)
    before = comp.get("before") or {}
    after = comp.get("after") or {}
    return PublicSafetySummaryOut(
        requires_safety_proof=case.requires_safety_proof,
        verdict=case.safety_proof_verdict or comp.get("verdict"),
        citizen_confirmed=case.citizen_confirmed_at is not None,
        closed_without_proof_reason=case.closed_without_proof_reason,
        before_crossings=before.get("walker_crossings"),
        before_near_misses=before.get("confirmed_near_misses"),
        before_rate_per_100=comp.get("before_rate_per_100"),
        after_crossings=after.get("walker_crossings"),
        after_near_misses=after.get("confirmed_near_misses"),
        after_rate_per_100=comp.get("after_rate_per_100"),
        reduction_pct=comp.get("reduction_pct"),
    )


def serialize_case_detail(
    db: Session,
    case: Case,
    device_hash: Optional[str] = None,
) -> CaseDetailOut:
    summary = serialize_case_summary(db, case)
    approved_photos: List[PhotoOut] = [
        serialize_photo(p) for p in case.photos if p.approved
    ]
    public_events: List[CaseEventOut] = [
        serialize_event(ev) for ev in case.events if ev.is_public
    ]
    has_supported = False
    if device_hash:
        has_supported = (
            db.query(Support.id)
            .filter(Support.case_id == case.id, Support.device_hash == device_hash)
            .first()
            is not None
        )
    return CaseDetailOut(
        **summary.model_dump(),
        description=case.description,
        score_breakdown=case.score_breakdown or {},
        assigned_at=case.assigned_at,
        repair_submitted_at=case.repair_submitted_at,
        closed_at=case.closed_at,
        reopen_count=case.reopen_count,
        repair_round=case.repair_round,
        reject_reason=case.reject_reason,
        near_miss_rate=case.near_miss_rate,
        closed_without_proof_reason=case.closed_without_proof_reason,
        citizen_confirmed_at=case.citizen_confirmed_at,
        safety_summary=build_public_safety_summary(db, case),
        approved_photos=approved_photos,
        events=public_events,
        has_supported=has_supported,
    )


def serialize_staff_case_detail(db: Session, case: Case) -> StaffCaseDetailOut:
    detail = serialize_case_detail(db, case)
    all_photos = [serialize_photo(p) for p in case.photos]
    all_events = [serialize_event(ev) for ev in case.events]
    data = detail.model_dump()
    data["events"] = all_events
    return StaffCaseDetailOut(
        **data,
        all_photos=all_photos,
        reports_count=len(case.reports),
    )
