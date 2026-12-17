from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, Query, Request, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy import desc, or_
from sqlalchemy.orm import Session

from app.api.deps import (
    device_rate_limit_key,
    get_device_hash,
    get_optional_user,
    ip_rate_limit_key,
    limiter,
)
from app.api.serializers import (
    build_public_safety_summary,
    serialize_case_detail,
    serialize_case_summaries,
    serialize_event,
    serialize_photo,
)
from app.core.config import settings
from app.core.database import get_db
from app.core.errors import AppError
from app.models import Case, CaseEvent, Photo, Report, Support, User
from app.schemas import (
    CaseDetailOut,
    CaseListResponse,
    CategoryMeta,
    ConfirmRequest,
    MetaResponse,
    NearbyCaseOut,
    PublicStatsOut,
    ReportCreateOut,
    StatusMeta,
    SupportOut,
    TrackResponse,
)
from app.services.assignment import auto_assign_case, maybe_shorten_deadline
from app.services.duplicates import (
    find_duplicate_candidates,
    generate_tracking_code,
    join_existing_case,
)
from app.services.geo import CLOSED_STATUSES, haversine_m
from app.services.lifecycle import confirm_repair, is_awaiting_confirmation
from app.services.photos import (
    MAX_FILES_PER_REPORT,
    delete_saved_photo,
    process_and_save_photo,
    resolve_upload_file,
)
from app.services.priority import compute_priority, recalculate_case_priority
from app.services.safety_proof import default_requires_safety_proof
from app.services.settings_service import get_system_settings

router = APIRouter(tags=["public"])

CATEGORY_LABELS = {
    "unsafe_junction": "Unsafe Junction",
    "missing_crossing": "Missing Crossing",
    "obstruction_into_traffic": "Obstruction Into Traffic",
    "blocked_footpath": "Blocked Footpath",
    "poor_lighting": "Poor Lighting",
    "faded_crossing": "Faded Crossing",
    "pothole": "Pothole",
    "damaged_footpath": "Damaged Footpath",
    "other": "Other Danger",
}

STATUS_LABELS = {
    "reported": "Reported",
    "assigned": "Assigned",
    "in_progress": "In Progress",
    "repair_submitted": "Repair Submitted",
    "repaired_still_risky": "Repaired (Still Risky)",
    "not_enough_data": "Not Enough Data",
    "verified_closed": "Verified Closed",
    "reopened": "Reopened",
    "rejected": "Rejected",
}


def _next_public_id(db: Session) -> str:
    count = db.query(Case).count() + 1
    while True:
        candidate = f"PP-CASE-{count:04d}"
        if not db.query(Case.id).filter(Case.public_id == candidate).first():
            return candidate
        count += 1


@router.get("/meta", response_model=MetaResponse)
def get_meta(db: Session = Depends(get_db)) -> MetaResponse:
    cfg = get_system_settings(db)
    seriousness = cfg["category_seriousness"]
    categories = [
        CategoryMeta(
            key=k,
            label=CATEGORY_LABELS.get(k, k.replace("_", " ").title()),
            seriousness=int(seriousness.get(k, 40)),
        )
        for k in CATEGORY_LABELS
    ]
    statuses = [
        StatusMeta(key=k, label=v) for k, v in STATUS_LABELS.items()
    ]
    return MetaResponse(
        categories=categories,
        statuses=statuses,
        map_center={"lat": settings.DEFAULT_MAP_LAT, "lng": settings.DEFAULT_MAP_LNG},
        map_zoom=settings.DEFAULT_MAP_ZOOM,
    )


@router.get("/cases", response_model=CaseListResponse)
@limiter.limit("60/minute", key_func=ip_rate_limit_key)
def list_cases(
    request: Request,
    status: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    band: Optional[str] = Query(default=None),
    q: Optional[str] = Query(default=None, max_length=120, description="Search public_id, title, or landmark"),
    bbox: Optional[str] = Query(default=None, description="minLng,minLat,maxLng,maxLat"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=200),
    db: Session = Depends(get_db),
) -> CaseListResponse:
    query = db.query(Case)
    if status:
        query = query.filter(Case.status == status)
    if category:
        query = query.filter(Case.category == category)
    if band:
        query = query.filter(Case.priority_band == band)
    if q and q.strip():
        term = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Case.public_id.ilike(term),
                Case.title.ilike(term),
                Case.address_note.ilike(term),
            )
        )
    if bbox:
        try:
            parts = [float(p.strip()) for p in bbox.split(",")]
            if len(parts) != 4:
                raise ValueError
            min_lng, min_lat, max_lng, max_lat = parts
            query = query.filter(
                Case.lat.between(min_lat, max_lat),
                Case.lng.between(min_lng, max_lng),
            )
        except ValueError as exc:
            raise AppError(
                "VALIDATION_ERROR",
                "bbox must be 'minLng,minLat,maxLng,maxLat'.",
                status_code=400,
                fields={"bbox": "Invalid bounding box"},
            ) from exc

    total = query.count()
    items = (
        query.order_by(desc(Case.priority_score), desc(Case.created_at))
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return CaseListResponse(
        items=serialize_case_summaries(db, items),
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/cases/nearby", response_model=List[NearbyCaseOut])
@limiter.limit("60/minute", key_func=ip_rate_limit_key)
def nearby_cases(
    request: Request,
    lat: float = Query(...),
    lng: float = Query(...),
    category: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
) -> List[NearbyCaseOut]:
    if category:
        matches = find_duplicate_candidates(db, lat, lng, category)
    else:
        from app.services.geo import find_nearby_open_cases

        matches = find_nearby_open_cases(db, lat, lng, category=None, radius_m=30.0)

    result: List[NearbyCaseOut] = []
    for case, dist_m in matches:
        supporters_count = db.query(Support).filter(Support.case_id == case.id).count()
        result.append(
            NearbyCaseOut(
                public_id=case.public_id,
                category=case.category,
                title=case.title,
                status=case.status,
                priority_band=case.priority_band,
                distance_m=round(dist_m, 1),
                supporters_count=supporters_count,
            )
        )
    return result


@router.get("/cases/{public_id}", response_model=CaseDetailOut)
def get_case(
    public_id: str,
    device_hash: str = Depends(get_device_hash),
    db: Session = Depends(get_db),
) -> CaseDetailOut:
    case = db.query(Case).filter(Case.public_id == public_id).first()
    if not case:
        raise AppError("NOT_FOUND", "Case not found.", status_code=404)
    return serialize_case_detail(db, case, device_hash=device_hash)


@router.post("/reports", response_model=ReportCreateOut, status_code=201)
@limiter.limit("5/hour", key_func=ip_rate_limit_key)
@limiter.limit("5/hour", key_func=device_rate_limit_key)
async def create_report(
    request: Request,
    category: str = Form(...),
    title: str = Form(...),
    description: str = Form(...),
    lat: float = Form(...),
    lng: float = Form(...),
    address_note: str = Form(""),
    join_case_id: Optional[str] = Form(default=None),
    photos: List[UploadFile] = File(default=[]),
    device_hash: str = Depends(get_device_hash),
    db: Session = Depends(get_db),
) -> ReportCreateOut:
    if category not in CATEGORY_LABELS:
        raise AppError(
            "VALIDATION_ERROR",
            "Invalid category.",
            status_code=400,
            fields={"category": "Unsupported category"},
        )
    clean_title = title.strip()
    clean_desc = description.strip()
    if len(clean_title) < 4 or len(clean_title) > 160:
        raise AppError(
            "VALIDATION_ERROR",
            "Title must be between 4 and 160 characters.",
            status_code=400,
            fields={"title": "Must be 4-160 characters"},
        )
    if len(clean_desc) < 10 or len(clean_desc) > 2000:
        raise AppError(
            "VALIDATION_ERROR",
            "Description must be between 10 and 2000 characters.",
            status_code=400,
            fields={"description": "Must be 10-2000 characters"},
        )
    if not (-90.0 <= lat <= 90.0) or not (-180.0 <= lng <= 180.0):
        raise AppError(
            "VALIDATION_ERROR",
            "Coordinates out of range (lat -90..90, lng -180..180).",
            status_code=400,
            fields={"lat": "Must be -90..90", "lng": "Must be -180..180"},
        )
    if len(photos) > MAX_FILES_PER_REPORT:
        raise AppError(
            "VALIDATION_ERROR",
            f"At most {MAX_FILES_PER_REPORT} photos are allowed per report.",
            status_code=400,
            fields={"photos": f"Max {MAX_FILES_PER_REPORT} photos"},
        )

    saved_photos = []
    try:
        for up in photos:
            if up.filename:
                saved_photos.append(await process_and_save_photo(up))

        if join_case_id:
            existing = db.query(Case).filter(Case.public_id == join_case_id).first()
            if not existing:
                raise AppError("NOT_FOUND", "Case to join not found.", status_code=404)
            if existing.status in CLOSED_STATUSES:
                raise AppError("CONFLICT", "Cannot join a closed or rejected case.", status_code=409)
            if existing.category != category:
                raise AppError(
                    "VALIDATION_ERROR",
                    "Joined report must have the same category as the existing case.",
                    status_code=400,
                    fields={"category": "Category mismatch"},
                )
            cfg = get_system_settings(db)
            dup_radius = float(cfg["radii"]["duplicate_m"])
            if haversine_m(lat, lng, existing.lat, existing.lng) > dup_radius:
                raise AppError(
                    "VALIDATION_ERROR",
                    f"Joined report must be within {int(dup_radius)} m of the existing case.",
                    status_code=400,
                    fields={"location": f"Must be within {int(dup_radius)} m"},
                )

            case, report, _ = join_existing_case(
                db, case=existing, description=clean_desc, device_hash=device_hash
            )
            for rel_full, rel_thumb, auto_blurred, blur_warn in saved_photos:
                db.add(
                    Photo(
                        case_id=case.id,
                        report_id=report.id,
                        kind="report",
                        file_path=rel_full,
                        thumb_path=rel_thumb,
                        approved=False,
                        uploaded_by="citizen",
                        auto_blurred=auto_blurred,
                        blur_warning=blur_warn,
                    )
                )
            db.commit()
            return ReportCreateOut(
                public_id=case.public_id,
                tracking_code=report.tracking_code,
                status=case.status,
                priority_band=case.priority_band,
                priority_score=case.priority_score,
                joined_existing=True,
                message="Added your report and support to the existing danger spot.",
            )

        public_id = _next_public_id(db)
        score, band, breakdown = compute_priority(
            db,
            category=category,
            lat=lat,
            lng=lng,
            supporters_count=1,
        )
        case = Case(
            public_id=public_id,
            category=category,
            title=clean_title,
            description=clean_desc,
            lat=lat,
            lng=lng,
            address_note=address_note.strip()[:255],
            status="reported",
            priority_score=score,
            priority_band=band,
            score_breakdown=breakdown,
            requires_safety_proof=default_requires_safety_proof(category, band),
            is_demo=False,
        )
        db.add(case)
        db.flush()

        tracking_code = generate_tracking_code(db)
        report = Report(
            case_id=case.id,
            tracking_code=tracking_code,
            description=clean_desc,
            device_hash=device_hash,
        )
        db.add(report)
        db.add(Support(case_id=case.id, device_hash=device_hash))
        db.add(
            CaseEvent(
                case_id=case.id,
                actor="citizen",
                type="case_reported",
                from_status=None,
                to_status="reported",
                note="Citizen reported a danger spot.",
                is_public=True,
            )
        )
        db.flush()

        for rel_full, rel_thumb, auto_blurred, blur_warn in saved_photos:
            db.add(
                Photo(
                    case_id=case.id,
                    report_id=report.id,
                    kind="report",
                    file_path=rel_full,
                    thumb_path=rel_thumb,
                    approved=False,
                    uploaded_by="citizen",
                    auto_blurred=auto_blurred,
                    blur_warning=blur_warn,
                )
            )

        auto_assign_case(db, case)
        db.commit()
        db.refresh(case)

        return ReportCreateOut(
            public_id=case.public_id,
            tracking_code=tracking_code,
            status=case.status,
            priority_band=case.priority_band,
            priority_score=case.priority_score,
            joined_existing=False,
            message="Report submitted. Save your tracking code to follow progress and confirm repairs.",
        )
    except Exception:
        for rel_full, rel_thumb, _, _ in saved_photos:
            delete_saved_photo(rel_full, rel_thumb)
        raise


@router.post("/cases/{public_id}/support", response_model=SupportOut)
@limiter.limit("20/minute", key_func=ip_rate_limit_key)
@limiter.limit("20/minute", key_func=device_rate_limit_key)
def support_case(
    request: Request,
    public_id: str,
    device_hash: str = Depends(get_device_hash),
    db: Session = Depends(get_db),
) -> SupportOut:
    case = db.query(Case).filter(Case.public_id == public_id).first()
    if not case:
        raise AppError("NOT_FOUND", "Case not found.", status_code=404)

    existing = (
        db.query(Support)
        .filter(Support.case_id == case.id, Support.device_hash == device_hash)
        .first()
    )
    already_supported = existing is not None
    if not existing:
        db.add(Support(case_id=case.id, device_hash=device_hash))
        db.flush()
        prev_band = case.priority_band
        recalculate_case_priority(db, case)
        if case.priority_band != prev_band:
            maybe_shorten_deadline(db, case, case.priority_band)
        db.add(
            CaseEvent(
                case_id=case.id,
                actor="citizen",
                type="support_added",
                from_status=case.status,
                to_status=case.status,
                note="Another citizen confirmed they face this danger too.",
                is_public=True,
            )
        )
        db.commit()
        db.refresh(case)

    supporters_count = db.query(Support).filter(Support.case_id == case.id).count()
    return SupportOut(
        public_id=case.public_id,
        supporters_count=supporters_count,
        priority_score=case.priority_score,
        priority_band=case.priority_band,
        already_supported=already_supported,
    )


@router.get("/track/{tracking_code}", response_model=TrackResponse)
def track_by_code(
    tracking_code: str,
    db: Session = Depends(get_db),
) -> TrackResponse:
    report = (
        db.query(Report)
        .filter(Report.tracking_code == tracking_code.strip())
        .first()
    )
    if not report:
        raise AppError("NOT_FOUND", "Tracking code not found.", status_code=404)

    case = report.case
    before_photos = [
        serialize_photo(p) for p in case.photos if p.kind == "report" and p.approved
    ]
    after_photos = [
        serialize_photo(p) for p in case.photos if p.kind == "repair" and p.approved
    ]
    public_events = [serialize_event(ev) for ev in case.events if ev.is_public]
    return TrackResponse(
        public_id=case.public_id,
        category=case.category,
        title=case.title,
        description=case.description,
        address_note=case.address_note,
        status=case.status,
        priority_score=case.priority_score,
        priority_band=case.priority_band,
        agency_name=case.agency.name if case.agency else None,
        due_at=case.due_at,
        escalation_level=case.escalation_level,
        repair_submitted_at=case.repair_submitted_at,
        awaiting_confirmation=is_awaiting_confirmation(case),
        reopen_count=case.reopen_count,
        requires_safety_proof=case.requires_safety_proof,
        safety_proof_verdict=case.safety_proof_verdict,
        closed_without_proof_reason=case.closed_without_proof_reason,
        citizen_confirmed_at=case.citizen_confirmed_at,
        safety_summary=build_public_safety_summary(db, case),
        before_photos=before_photos,
        after_photos=after_photos,
        events=public_events,
    )


@router.post("/cases/{public_id}/confirm", response_model=CaseDetailOut)
@limiter.limit("20/minute", key_func=ip_rate_limit_key)
@limiter.limit("20/minute", key_func=device_rate_limit_key)
def confirm_case_repair(
    request: Request,
    public_id: str,
    body: ConfirmRequest,
    device_hash: str = Depends(get_device_hash),
    staff_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
) -> CaseDetailOut:
    if staff_user is not None:
        raise AppError(
            "FORBIDDEN",
            "Staff accounts can never confirm repairs.",
            status_code=403,
        )
    case = db.query(Case).filter(Case.public_id == public_id).first()
    if not case:
        raise AppError("NOT_FOUND", "Case not found.", status_code=404)

    updated = confirm_repair(
        db,
        case=case,
        verdict=body.verdict,
        comment=body.comment,
        device_hash=device_hash,
        tracking_code=body.tracking_code,
        lat=body.lat,
        lng=body.lng,
    )
    return serialize_case_detail(db, updated, device_hash=device_hash)


@router.get("/stats/public", response_model=PublicStatsOut)
@limiter.limit("60/minute", key_func=ip_rate_limit_key)
def public_stats(request: Request, db: Session = Depends(get_db)) -> PublicStatsOut:
    all_cases = db.query(Case).all()
    now = datetime.now(timezone.utc)
    open_statuses = {
        "reported",
        "assigned",
        "in_progress",
        "repair_submitted",
        "reopened",
        "repaired_still_risky",
        "not_enough_data",
    }

    by_band = {"high": 0, "medium": 0, "low": 0}
    by_status: dict[str, int] = {}
    open_cases = 0
    verified_closed = 0
    overdue_cases = 0
    awaiting_conf = 0

    for c in all_cases:
        by_band[c.priority_band] = by_band.get(c.priority_band, 0) + 1
        by_status[c.status] = by_status.get(c.status, 0) + 1
        if c.status in open_statuses:
            open_cases += 1
        if c.status == "verified_closed":
            verified_closed += 1
        if c.status in {"assigned", "in_progress", "reopened"} and c.due_at is not None:
            due = c.due_at if c.due_at.tzinfo else c.due_at.replace(tzinfo=timezone.utc)
            if now > due:
                overdue_cases += 1
        if is_awaiting_confirmation(c, now=now):
            awaiting_conf += 1

    return PublicStatsOut(
        total_cases=len(all_cases),
        open_cases=open_cases,
        verified_closed=verified_closed,
        overdue_cases=overdue_cases,
        awaiting_confirmation=awaiting_conf,
        by_band=by_band,
        by_status=by_status,
    )


def _assert_can_view_photo(photo: Photo, staff_user: Optional[User]) -> None:
    if photo.approved:
        return
    if staff_user is None:
        raise AppError("FORBIDDEN", "Photo pending admin approval.", status_code=403)
    if staff_user.role == "officer" and photo.case.agency_id != staff_user.agency_id:
        raise AppError(
            "FORBIDDEN",
            "Officers can only view unapproved photos for their own agency.",
            status_code=403,
        )


@router.get("/photos/{photo_id}/file")
def get_photo_file(
    photo_id: str,
    staff_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    photo = db.query(Photo).filter(Photo.id == photo_id).first()
    if not photo:
        raise AppError("NOT_FOUND", "Photo not found.", status_code=404)
    _assert_can_view_photo(photo, staff_user)
    path = resolve_upload_file(photo.file_path)
    return FileResponse(path)


@router.get("/photos/{photo_id}/thumb")
def get_photo_thumb(
    photo_id: str,
    staff_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    photo = db.query(Photo).filter(Photo.id == photo_id).first()
    if not photo:
        raise AppError("NOT_FOUND", "Photo not found.", status_code=404)
    _assert_can_view_photo(photo, staff_user)
    path = resolve_upload_file(photo.thumb_path)
    return FileResponse(path)
