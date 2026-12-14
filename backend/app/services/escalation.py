from datetime import datetime, timedelta, timezone
from typing import Dict, Optional

from sqlalchemy.orm import Session

from app.models import Case, CaseEvent
from app.services.assignment import maybe_shorten_deadline
from app.services.priority import recalculate_case_priority

ESCALATABLE_STATUSES = {
    "assigned",
    "in_progress",
    "reopened",
    "repaired_still_risky",
    "not_enough_data",
}
OPEN_STATUSES = {
    "reported",
    "assigned",
    "in_progress",
    "repair_submitted",
    "reopened",
    "repaired_still_risky",
    "not_enough_data",
}


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def run_escalation(
    db: Session,
    *,
    actor: str = "system:scheduler",
    now: Optional[datetime] = None,
) -> Dict[str, int]:
    """Check overdue cases and escalate level 0 -> 1 (>0d) or -> 2 (>7d). Idempotent."""
    now_utc = _ensure_utc(now or datetime.now(timezone.utc))
    candidates = (
        db.query(Case)
        .filter(
            Case.status.in_(ESCALATABLE_STATUSES),
            Case.due_at.is_not(None),
        )
        .all()
    )

    escalated_to_1 = 0
    escalated_to_2 = 0

    for case in candidates:
        due_utc = _ensure_utc(case.due_at)
        if now_utc <= due_utc:
            continue

        overdue_delta = now_utc - due_utc
        target_level = 2 if overdue_delta > timedelta(days=7) else 1

        if target_level > (case.escalation_level or 0):
            prev_level = case.escalation_level or 0
            case.escalation_level = target_level
            if target_level == 1:
                escalated_to_1 += 1
            else:
                escalated_to_2 += 1

            db.add(
                CaseEvent(
                    case_id=case.id,
                    actor=actor,
                    type="escalated",
                    from_status=case.status,
                    to_status=case.status,
                    note=f"Escalated from level {prev_level} to level {target_level} (overdue).",
                    is_public=True,
                )
            )

    db.commit()
    return {
        "checked": len(candidates),
        "escalated_to_1": escalated_to_1,
        "escalated_to_2": escalated_to_2,
    }


def recalculate_all_open_priorities(
    db: Session, now: Optional[datetime] = None
) -> int:
    open_cases = db.query(Case).filter(Case.status.in_(OPEN_STATUSES)).all()
    for case in open_cases:
        prev_band = case.priority_band
        recalculate_case_priority(db, case, now=now)
        if case.priority_band != prev_band:
            maybe_shorten_deadline(db, case, case.priority_band, now=now)
    db.commit()
    return len(open_cases)
