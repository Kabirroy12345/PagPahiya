from datetime import datetime, timezone
import math
from statistics import median
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.deps import device_rate_limit_key, ip_rate_limit_key, limiter, require_staff
from app.api.serializers import serialize_case_summaries, serialize_case_summary
from app.core.database import get_db
from app.core.errors import AppError
from app.models import Agency, Case, Place, Roadwork, User
from app.services.geo import CLOSED_STATUSES, haversine_m

router = APIRouter(tags=["phase3-features"])


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _point_to_segment_distance_m(
    plat: float, plng: float, alat: float, alng: float, blat: float, blng: float
) -> float:
    """Approximate planar projection in meters near (plat, plng) for short route segments."""
    cos_lat = math.cos(math.radians(plat))
    m_per_deg_lat = 111_132.0
    m_per_deg_lng = 111_320.0 * max(0.1, cos_lat)

    px, py = 0.0, 0.0
    ax, ay = (alng - plng) * m_per_deg_lng, (alat - plat) * m_per_deg_lat
    bx, by = (blng - plng) * m_per_deg_lng, (blat - plat) * m_per_deg_lat

    dx, dy = bx - ax, by - ay
    len_sq = dx * dx + dy * dy
    if len_sq < 1e-9:
        return math.hypot(px - ax, py - ay)
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / len_sq))
    proj_x, proj_y = ax + t * dx, ay + t * dy
    return math.hypot(px - proj_x, py - proj_y)


# --- C3: School Safety Zones ---
@router.get("/schools")
def list_school_zones(db: Session = Depends(get_db)) -> List[Dict[str, Any]]:
    schools = db.query(Place).filter(Place.type == "school").order_by(Place.name).all()
    if not schools:
        return []
    now = datetime.now(timezone.utc)
    lat_delta = 200.0 / 111_000.0

    result: List[Dict[str, Any]] = []
    for s in schools:
        lng_delta = 200.0 / (111_000.0 * max(0.1, math.cos(math.radians(s.lat))))
        bbox_cases = (
            db.query(Case)
            .filter(
                Case.status != "rejected",
                Case.lat.between(s.lat - lat_delta, s.lat + lat_delta),
                Case.lng.between(s.lng - lng_delta, s.lng + lng_delta),
            )
            .all()
        )
        nearby = []
        open_count = 0
        overdue_count = 0
        fixed_count = 0
        for c in bbox_cases:
            dist = haversine_m(s.lat, s.lng, c.lat, c.lng)
            if dist <= 200.0:
                nearby.append((c, dist))
                if c.status == "verified_closed":
                    fixed_count += 1
                elif c.status not in CLOSED_STATUSES:
                    open_count += 1
                    if c.due_at and now > _ensure_utc(c.due_at):
                        overdue_count += 1

        nearby.sort(key=lambda item: item[1])
        serialized_nearby = serialize_case_summaries(db, [c for c, _ in nearby])
        result.append(
            {
                "id": s.id,
                "name": s.name,
                "lat": s.lat,
                "lng": s.lng,
                "open_count": open_count,
                "overdue_count": overdue_count,
                "fixed_count": fixed_count,
                "cases": [
                    {**summary.model_dump(), "distance_m": round(d, 1)}
                    for summary, (_, d) in zip(serialized_nearby, nearby)
                ],
            }
        )
    return result


# --- C4: Walk Check ---
class WalkCheckRequest(BaseModel):
    route: List[List[float]] = Field(..., min_length=2, max_length=100)


@router.post("/walk/check")
@limiter.limit("30/minute", key_func=ip_rate_limit_key)
@limiter.limit("30/minute", key_func=device_rate_limit_key)
def check_walk_route(
    request: Request, body: WalkCheckRequest, db: Session = Depends(get_db)
) -> Dict[str, Any]:
    for pt in body.route:
        if len(pt) != 2 or not (-90.0 <= pt[0] <= 90.0) or not (-180.0 <= pt[1] <= 180.0):
            raise AppError("VALIDATION_ERROR", "Route points must be valid [lat, lng] pairs.", status_code=400)

    open_cases = db.query(Case).filter(~Case.status.in_(CLOSED_STATUSES)).all()
    matched_cases = []
    for c in open_cases:
        min_d = float("inf")
        for i in range(len(body.route) - 1):
            a, b = body.route[i], body.route[i + 1]
            d = _point_to_segment_distance_m(c.lat, c.lng, a[0], a[1], b[0], b[1])
            if d < min_d:
                min_d = d
        if min_d <= 30.0:
            matched_cases.append((c, min_d))

    matched_cases.sort(key=lambda item: item[1])

    now_utc = datetime.now(timezone.utc)
    active_works = (
        db.query(Roadwork)
        .filter(
            Roadwork.active.is_(True),
            Roadwork.start_date <= now_utc,
            Roadwork.end_date >= now_utc,
        )
        .all()
    )
    matched_works = []
    for rw in active_works:
        min_d = float("inf")
        for i in range(len(body.route) - 1):
            a, b = body.route[i], body.route[i + 1]
            d = _point_to_segment_distance_m(rw.lat, rw.lng, a[0], a[1], b[0], b[1])
            if d < min_d:
                min_d = d
        if min_d <= 30.0:
            matched_works.append(
                {
                    "id": rw.id,
                    "title": rw.title,
                    "diversion_note": rw.diversion_note,
                    "lat": rw.lat,
                    "lng": rw.lng,
                    "distance_m": round(min_d, 1),
                }
            )

    route_length_m = 0.0
    for i in range(len(body.route) - 1):
        a, b = body.route[i], body.route[i + 1]
        route_length_m += haversine_m(a[0], a[1], b[0], b[1])

    band_penalty = {"high": 25, "medium": 12, "low": 5}
    penalty = sum(band_penalty.get(c.priority_band, 5) for c, _ in matched_cases) + 15 * len(matched_works)
    safety_score = max(0, min(100, 100 - penalty))

    serialized_hazards = serialize_case_summaries(db, [c for c, _ in matched_cases])
    return {
        "hazards": [
            {**summary.model_dump(), "distance_m": round(d, 1)}
            for summary, (_, d) in zip(serialized_hazards, matched_cases)
        ],
        "roadworks": matched_works,
        "route_length_m": round(route_length_m, 1),
        "safety_score": safety_score,
        "disclaimer": "No reports here does not mean checked. Always watch for unreported hazards.",
    }


# --- C5: Public Scorecard ---
@router.get("/scorecard")
def get_public_scorecard(
    include_demo: bool = Query(default=True),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    agencies = db.query(Agency).order_by(Agency.name).all()
    q = db.query(Case)
    if not include_demo:
        q = q.filter(Case.is_demo.is_(False))
    cases = q.all()
    now = datetime.now(timezone.utc)

    def _compute_metrics(subset: List[Case]) -> Dict[str, Any]:
        open_c = 0
        overdue_c = 0
        closed_c = 0
        reopened_c = 0
        no_proof_c = 0
        demo_c = 0
        fix_days: List[float] = []

        for c in subset:
            if c.is_demo:
                demo_c += 1
            if c.reopen_count > 0 or c.status in {"reopened", "repaired_still_risky"}:
                reopened_c += 1
            if c.safety_proof_verdict == "closed_without_proof":
                no_proof_c += 1
            if c.status == "verified_closed":
                closed_c += 1
                if c.closed_at and c.created_at:
                    delta = _ensure_utc(c.closed_at) - _ensure_utc(c.created_at)
                    fix_days.append(max(0.0, delta.total_seconds() / 86400.0))
            elif c.status not in CLOSED_STATUSES:
                open_c += 1
                if c.due_at and now > _ensure_utc(c.due_at):
                    overdue_c += 1

        return {
            "total": len(subset),
            "open": open_c,
            "overdue": overdue_c,
            "median_days_to_fix": round(median(fix_days), 1) if fix_days else None,
            "verified_closed": closed_c,
            "reopened": reopened_c,
            "closed_without_proof": no_proof_c,
            "demo_count": demo_c,
        }

    agency_rows = []
    for ag in agencies:
        ag_cases = [c for c in cases if c.agency_id == ag.id]
        agency_rows.append(
            {
                "agency_id": ag.id,
                "agency_name": ag.name,
                "agency_type": ag.type,
                **_compute_metrics(ag_cases),
            }
        )

    return {
        "include_demo": include_demo,
        "ward": _compute_metrics(cases),
        "agencies": agency_rows,
    }


# --- C6: Roadworks Watch ---
class RoadworkCreateRequest(BaseModel):
    title: str = Field(..., min_length=4, max_length=160)
    description: str = ""
    lat: float = Field(..., ge=-90.0, le=90.0)
    lng: float = Field(..., ge=-180.0, le=180.0)
    start_date: datetime
    end_date: datetime
    diversion_note: str = ""
    agency_id: Optional[str] = None


@router.get("/roadworks")
def list_roadworks(
    active_only: bool = Query(default=True),
    db: Session = Depends(get_db),
) -> List[Dict[str, Any]]:
    q = db.query(Roadwork)
    if active_only:
        now_utc = datetime.now(timezone.utc)
        q = q.filter(
            Roadwork.active.is_(True),
            Roadwork.start_date <= now_utc,
            Roadwork.end_date >= now_utc,
        )
    works = q.order_by(Roadwork.start_date.desc()).all()
    return [
        {
            "id": w.id,
            "title": w.title,
            "description": w.description,
            "lat": w.lat,
            "lng": w.lng,
            "start_date": w.start_date,
            "end_date": w.end_date,
            "diversion_note": w.diversion_note,
            "agency_id": w.agency_id,
            "agency_name": w.agency.name if w.agency else None,
            "active": w.active,
            "created_by": w.created_by,
        }
        for w in works
    ]


@router.post("/staff/roadworks", status_code=201)
def create_roadwork(
    body: RoadworkCreateRequest,
    user: User = Depends(require_staff),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    agency_id = user.agency_id if user.role == "officer" else body.agency_id
    if not agency_id:
        raise AppError("VALIDATION_ERROR", "agency_id is required.", status_code=400)
    if body.end_date < body.start_date:
        raise AppError("VALIDATION_ERROR", "end_date must be after start_date.", status_code=400)

    rw = Roadwork(
        title=body.title.strip(),
        description=body.description.strip(),
        lat=body.lat,
        lng=body.lng,
        start_date=_ensure_utc(body.start_date),
        end_date=_ensure_utc(body.end_date),
        diversion_note=body.diversion_note.strip(),
        agency_id=agency_id,
        created_by=user.name,
        active=True,
    )
    db.add(rw)
    db.commit()
    db.refresh(rw)
    return {
        "id": rw.id,
        "title": rw.title,
        "lat": rw.lat,
        "lng": rw.lng,
        "start_date": rw.start_date,
        "end_date": rw.end_date,
        "diversion_note": rw.diversion_note,
        "agency_id": rw.agency_id,
        "agency_name": rw.agency.name if rw.agency else None,
        "active": rw.active,
    }


@router.patch("/staff/roadworks/{roadwork_id}/deactivate")
def deactivate_roadwork(
    roadwork_id: str,
    user: User = Depends(require_staff),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    rw = db.query(Roadwork).filter(Roadwork.id == roadwork_id).first()
    if not rw:
        raise AppError("NOT_FOUND", "Roadwork not found.", status_code=404)
    if user.role == "officer" and rw.agency_id != user.agency_id:
        raise AppError("FORBIDDEN", "Restricted to your agency.", status_code=403)
    rw.active = False
    db.commit()
    return {"id": rw.id, "active": False}


# --- C9: Monthly Committee Report ---
PEDESTRIAN_CATEGORIES = {
    "missing_crossing",
    "faded_crossing",
    "blocked_footpath",
    "damaged_footpath",
    "unsafe_junction",
    "poor_lighting",
}


@router.get("/staff/committee-report")
def get_committee_report(
    user: User = Depends(require_staff),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    q = db.query(Case).filter(~Case.status.in_(CLOSED_STATUSES))
    if user.role == "officer":
        q = q.filter(Case.agency_id == user.agency_id)
    cases = q.order_by(Case.priority_score.desc()).all()
    now = datetime.now(timezone.utc)

    serialized_all = serialize_case_summaries(db, cases)
    overdue_cases = []
    high_pedestrian_cases = []
    for c, summary_obj in zip(cases, serialized_all):
        is_overdue = bool(c.due_at and now > _ensure_utc(c.due_at))
        summary = summary_obj.model_dump()
        if is_overdue:
            overdue_cases.append(summary)
        if c.priority_band == "high" and c.category in PEDESTRIAN_CATEGORIES:
            high_pedestrian_cases.append(summary)

    return {
        "generated_at": now.isoformat(),
        "scope": user.agency.name if (user.role == "officer" and user.agency) else "All Agencies",
        "overdue_cases": overdue_cases,
        "high_priority_pedestrian_cases": high_pedestrian_cases,
    }
