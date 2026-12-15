from copy import deepcopy
from typing import Any, Dict

from sqlalchemy.orm import Session

from app.models import Setting

DEFAULT_SETTINGS: Dict[str, Any] = {
    "weights": {
        "near_miss_or_crash": 0.35,
        "seriousness": 0.25,
        "exposure": 0.25,
        "repeat_and_age": 0.15,
    },
    "thresholds": {
        "high": 65,
        "medium": 40,
    },
    "deadline_days": {
        "high": 7,
        "medium": 15,
        "low": 30,
    },
    "radii": {
        "duplicate_m": 30,
        "exposure_m": 200,
        "confirmation_m": 100,
    },
    "category_seriousness": {
        "unsafe_junction": 85,
        "missing_crossing": 80,
        "obstruction_into_traffic": 75,
        "blocked_footpath": 70,
        "poor_lighting": 65,
        "faded_crossing": 60,
        "pothole": 60,
        "damaged_footpath": 50,
        "other": 40,
    },
    "place_exposure": {
        "school": 70,
        "market": 50,
        "station": 45,
        "bus_stop": 30,
        "worship": 30,
    },
    "safety_proof": {
        "min_crossings": 30,
        "min_reduction_pct": 30.0,
        "pet_threshold_s": 1.5,
        "frame_stride": 2,
        "confidence": 0.35,
        "raw_video_retention_days": 14,
    },
}

SETTINGS_KEY = "system_config"


def _deep_merge(base: Dict[str, Any], override: Dict[str, Any]) -> Dict[str, Any]:
    merged = deepcopy(base)
    for k, v in override.items():
        if isinstance(v, dict) and isinstance(merged.get(k), dict):
            merged[k] = _deep_merge(merged[k], v)
        else:
            merged[k] = v
    return merged


def get_system_settings(db: Session) -> Dict[str, Any]:
    row = db.query(Setting).filter(Setting.key == SETTINGS_KEY).first()
    if not row:
        return deepcopy(DEFAULT_SETTINGS)
    return _deep_merge(DEFAULT_SETTINGS, row.value or {})


def update_system_settings(db: Session, patch: Dict[str, Any]) -> Dict[str, Any]:
    current = get_system_settings(db)
    updated = _deep_merge(current, patch)
    row = db.query(Setting).filter(Setting.key == SETTINGS_KEY).first()
    if not row:
        row = Setting(key=SETTINGS_KEY, value=updated)
        db.add(row)
    else:
        row.value = updated
    db.commit()
    db.refresh(row)
    return updated
