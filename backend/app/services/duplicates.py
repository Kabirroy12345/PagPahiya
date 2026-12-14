import secrets
from typing import List, Tuple

from sqlalchemy.orm import Session

from app.models import Case, CaseEvent, Report, Support
from app.services.assignment import maybe_shorten_deadline
from app.services.geo import find_nearby_open_cases
from app.services.priority import recalculate_case_priority
from app.services.settings_service import get_system_settings


def generate_tracking_code(db: Session) -> str:
    while True:
        code = f"PP-TRK-{secrets.token_hex(4).upper()}"
        exists = db.query(Report.id).filter(Report.tracking_code == code).first()
        if not exists:
            return code


def find_duplicate_candidates(
    db: Session, lat: float, lng: float, category: str
) -> List[Tuple[Case, float]]:
    cfg = get_system_settings(db)
    radius_m = float(cfg["radii"]["duplicate_m"])
    return find_nearby_open_cases(db, lat, lng, category=category, radius_m=radius_m)


def join_existing_case(
    db: Session,
    *,
    case: Case,
    description: str,
    device_hash: str,
) -> Tuple[Case, Report, bool]:
    tracking_code = generate_tracking_code(db)
    report = Report(
        case_id=case.id,
        tracking_code=tracking_code,
        description=description,
        device_hash=device_hash,
    )
    db.add(report)

    existing_support = (
        db.query(Support)
        .filter(Support.case_id == case.id, Support.device_hash == device_hash)
        .first()
    )
    support_added = False
    if not existing_support:
        db.add(Support(case_id=case.id, device_hash=device_hash))
        support_added = True

    db.flush()
    prev_band = case.priority_band
    recalculate_case_priority(db, case)
    if case.priority_band != prev_band:
        maybe_shorten_deadline(db, case, case.priority_band)

    db.add(
        CaseEvent(
            case_id=case.id,
            actor="citizen",
            type="report_joined",
            from_status=case.status,
            to_status=case.status,
            note="Another citizen reported the same danger spot.",
            is_public=True,
        )
    )
    db.commit()
    db.refresh(case)
    db.refresh(report)
    return case, report, support_added
