from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from app.models import Case, Support
from app.services.geo import find_places_within_radius
from app.services.settings_service import get_system_settings


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def compute_priority(
    db: Session,
    *,
    category: str,
    lat: float,
    lng: float,
    supporters_count: int,
    created_at: Optional[datetime] = None,
    near_miss_value: Optional[float] = None,
    now: Optional[datetime] = None,
) -> Tuple[float, str, Dict[str, Any]]:
    """Compute transparent priority score, band, and breakdown."""
    cfg = get_system_settings(db)
    weights = cfg["weights"]
    thresholds = cfg["thresholds"]
    exposure_radius = float(cfg["radii"]["exposure_m"])
    seriousness_map = cfg["category_seriousness"]
    place_scores = cfg["place_exposure"]

    now_utc = _ensure_utc(now or datetime.now(timezone.utc))
    created_utc = _ensure_utc(created_at or now_utc)
    days_open = max(0, (now_utc - created_utc).days)

    seriousness_val = float(seriousness_map.get(category, seriousness_map.get("other", 40)))

    nearby_places = find_places_within_radius(db, lat, lng, exposure_radius)
    exposure_raw = 0.0
    has_school_nearby = False
    matched_places: List[Dict[str, Any]] = []
    for place, dist_m in nearby_places:
        pts = float(place_scores.get(place.type, 0))
        exposure_raw += pts
        if place.type == "school":
            has_school_nearby = True
        matched_places.append(
            {
                "name": place.name,
                "type": place.type,
                "distance_m": round(dist_m, 1),
                "points": pts,
            }
        )
    exposure_val = min(100.0, exposure_raw)

    repeat_and_age_val = float(min(100, supporters_count * 10 + days_open * 3))

    factors = {
        "near_miss_or_crash": {
            "weight": float(weights["near_miss_or_crash"]),
            "value": near_miss_value,
            "status": "Available" if near_miss_value is not None else "Not available yet",
        },
        "seriousness": {
            "weight": float(weights["seriousness"]),
            "value": seriousness_val,
            "status": "Available",
        },
        "exposure": {
            "weight": float(weights["exposure"]),
            "value": exposure_val,
            "status": "Available",
            "nearby_places": matched_places,
        },
        "repeat_and_age": {
            "weight": float(weights["repeat_and_age"]),
            "value": repeat_and_age_val,
            "status": "Available",
            "supporters_count": supporters_count,
            "days_open": days_open,
        },
    }

    weighted_sum = 0.0
    active_weight_sum = 0.0
    for f in factors.values():
        if f["value"] is not None:
            weighted_sum += f["weight"] * float(f["value"])
            active_weight_sum += f["weight"]

    score = round(weighted_sum / active_weight_sum, 2) if active_weight_sum > 0 else 0.0

    override_applied = seriousness_val >= 70.0 and has_school_nearby
    override_reason = (
        "Seriousness >= 70 with a school within 200 m -> forced High priority"
        if override_applied
        else None
    )

    if override_applied or score >= float(thresholds["high"]):
        band = "high"
    elif score >= float(thresholds["medium"]):
        band = "medium"
    else:
        band = "low"

    breakdown: Dict[str, Any] = {
        "factors": factors,
        "active_weight_sum": round(active_weight_sum, 4),
        "raw_score": score,
        "override_applied": override_applied,
        "override_reason": override_reason,
    }
    return score, band, breakdown


def recalculate_case_priority(db: Session, case: Case, now: Optional[datetime] = None) -> Case:
    supporters_count = db.query(Support).filter(Support.case_id == case.id).count()
    near_miss_val = (
        min(100.0, round(case.near_miss_rate * 10.0, 2))
        if case.near_miss_rate is not None
        else None
    )
    score, band, breakdown = compute_priority(
        db,
        category=case.category,
        lat=case.lat,
        lng=case.lng,
        supporters_count=supporters_count,
        created_at=case.created_at,
        near_miss_value=near_miss_val,
        now=now,
    )
    case.priority_score = score
    case.priority_band = band
    case.score_breakdown = breakdown
    return case
