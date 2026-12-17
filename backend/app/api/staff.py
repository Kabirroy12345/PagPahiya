from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, Query, Request, UploadFile
from sqlalchemy import desc, or_
from sqlalchemy.orm import Session

from app.api.deps import ip_rate_limit_key, limiter, require_staff
from app.api.serializers import serialize_case_summaries, serialize_staff_case_detail
from app.core.database import get_db
from app.core.errors import AppError
from app.core.security import create_access_token, verify_password
from app.models import Case, User
from app.schemas import (
    CaseListResponse,
    LoginRequest,
    StaffCaseDetailOut,
    StaffDashboardOut,
    TokenResponse,
    UserOut,
)
from app.services.lifecycle import is_awaiting_confirmation, start_work, submit_repair
from app.services.photos import delete_saved_photo, process_and_save_photo

router = APIRouter(tags=["staff"])


def _find_case_for_staff(db: Session, case_id_or_public: str, user: User) -> Case:
    case = (
        db.query(Case)
        .filter(
            or_(Case.id == case_id_or_public, Case.public_id == case_id_or_public)
        )
        .first()
    )
    if not case:
        raise AppError("NOT_FOUND", "Case not found.", status_code=404)
    if user.role == "officer" and case.agency_id != user.agency_id:
        raise AppError(
            "FORBIDDEN",
            "Officers can only access cases assigned to their own agency.",
            status_code=403,
        )
    return case


def _user_out(user: User) -> UserOut:
    return UserOut(
        id=user.id,
        name=user.name,
        email=user.email,
        role=user.role,
        agency_id=user.agency_id,
        agency_name=user.agency.name if user.agency else None,
    )


@router.post("/auth/login", response_model=TokenResponse)
@limiter.limit("10/minute", key_func=ip_rate_limit_key)
def login(request: Request, body: LoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    user = db.query(User).filter(User.email == body.email.strip().lower()).first()
    if not user or not user.active or not verify_password(body.password, user.password_hash):
        raise AppError("UNAUTHORIZED", "Invalid email or password.", status_code=401)
    token = create_access_token(
        subject=user.id,
        extra={"role": user.role, "agency_id": user.agency_id},
    )
    return TokenResponse(access_token=token, user=_user_out(user))


@router.get("/auth/me", response_model=UserOut)
def get_me(user: User = Depends(require_staff)) -> UserOut:
    return _user_out(user)


@router.get("/staff/dashboard", response_model=StaffDashboardOut)
def staff_dashboard(
    user: User = Depends(require_staff),
    db: Session = Depends(get_db),
) -> StaffDashboardOut:
    query = db.query(Case)
    if user.role == "officer":
        query = query.filter(Case.agency_id == user.agency_id)

    cases = query.order_by(desc(Case.priority_score), desc(Case.created_at)).all()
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

    open_count = 0
    overdue_count = 0
    awaiting_count = 0
    closed_count = 0

    for c in cases:
        if c.status in open_statuses:
            open_count += 1
        if c.status == "verified_closed":
            closed_count += 1
        if c.status in {"assigned", "in_progress", "reopened"} and c.due_at is not None:
            due = c.due_at if c.due_at.tzinfo else c.due_at.replace(tzinfo=timezone.utc)
            if now > due:
                overdue_count += 1
        if is_awaiting_confirmation(c, now=now):
            awaiting_count += 1

    return StaffDashboardOut(
        open_count=open_count,
        overdue_count=overdue_count,
        awaiting_confirmation_count=awaiting_count,
        verified_closed_count=closed_count,
        cases=serialize_case_summaries(db, cases),
    )


@router.get("/staff/cases", response_model=CaseListResponse)
def list_staff_cases(
    status: Optional[str] = Query(default=None),
    band: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=200),
    user: User = Depends(require_staff),
    db: Session = Depends(get_db),
) -> CaseListResponse:
    query = db.query(Case)
    if user.role == "officer":
        query = query.filter(Case.agency_id == user.agency_id)
    if status:
        query = query.filter(Case.status == status)
    if band:
        query = query.filter(Case.priority_band == band)
    if category:
        query = query.filter(Case.category == category)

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


@router.get("/staff/cases/{case_id}", response_model=StaffCaseDetailOut)
def get_staff_case(
    case_id: str,
    user: User = Depends(require_staff),
    db: Session = Depends(get_db),
) -> StaffCaseDetailOut:
    case = _find_case_for_staff(db, case_id, user)
    return serialize_staff_case_detail(db, case)


@router.post("/staff/cases/{case_id}/start", response_model=StaffCaseDetailOut)
def start_case_work(
    case_id: str,
    user: User = Depends(require_staff),
    db: Session = Depends(get_db),
) -> StaffCaseDetailOut:
    case = _find_case_for_staff(db, case_id, user)
    updated = start_work(db, case=case, officer=user)
    return serialize_staff_case_detail(db, updated)


@router.post("/staff/cases/{case_id}/repair", response_model=StaffCaseDetailOut)
async def submit_case_repair(
    case_id: str,
    note: str = Form(...),
    photo: UploadFile = File(...),
    user: User = Depends(require_staff),
    db: Session = Depends(get_db),
) -> StaffCaseDetailOut:
    case = _find_case_for_staff(db, case_id, user)
    rel_full, rel_thumb, auto_blurred, blur_warn = await process_and_save_photo(photo)
    try:
        updated = submit_repair(
            db,
            case=case,
            officer=user,
            note=note,
            file_path=rel_full,
            thumb_path=rel_thumb,
            auto_blurred=auto_blurred,
            blur_warning=blur_warn,
        )
        return serialize_staff_case_detail(db, updated)
    except Exception:
        delete_saved_photo(rel_full, rel_thumb)
        raise
