from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Body, Depends
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.api.deps import require_admin
from app.api.serializers import serialize_photo, serialize_staff_case_detail
from app.core.database import get_db
from app.core.errors import AppError
from app.models import Agency, Case, CaseEvent, Photo, User
from app.schemas import (
    AdminPhotoOut,
    AgencyOut,
    ApprovePhotoRequest,
    AssignRequest,
    EscalationRunOut,
    PhotoOut,
    RejectRequest,
    SettingsUpdateRequest,
    StaffCaseDetailOut,
)
from app.services.assignment import admin_assign_case
from app.services.blurring import apply_manual_blur_to_photo
from app.services.escalation import run_escalation
from app.services.lifecycle import reject_case
from app.services.settings_service import get_system_settings, update_system_settings

router = APIRouter(prefix="/admin", tags=["admin"])


def _find_case(db: Session, case_id_or_public: str) -> Case:
    case = (
        db.query(Case)
        .filter(
            or_(Case.id == case_id_or_public, Case.public_id == case_id_or_public)
        )
        .first()
    )
    if not case:
        raise AppError("NOT_FOUND", "Case not found.", status_code=404)
    return case


@router.get("/agencies", response_model=List[AgencyOut])
def list_agencies(
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> List[AgencyOut]:
    agencies = db.query(Agency).order_by(Agency.name).all()
    return [AgencyOut(id=a.id, name=a.name, type=a.type) for a in agencies]


@router.get("/photos/pending", response_model=List[AdminPhotoOut])
def list_pending_photos(
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> List[AdminPhotoOut]:
    photos = (
        db.query(Photo)
        .filter(Photo.approved.is_(False))
        .order_by(Photo.created_at.desc())
        .all()
    )
    result: List[AdminPhotoOut] = []
    for p in photos:
        base = serialize_photo(p).model_dump()
        result.append(
            AdminPhotoOut(
                **base,
                case_id=p.case_id,
                case_public_id=p.case.public_id,
                case_title=p.case.title,
            )
        )
    return result


@router.post("/cases/{case_id}/assign", response_model=StaffCaseDetailOut)
def assign_case(
    case_id: str,
    body: AssignRequest,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> StaffCaseDetailOut:
    case = _find_case(db, case_id)
    updated = admin_assign_case(
        db,
        case=case,
        agency_id=body.agency_id,
        actor_name=f"admin:{admin_user.name}",
        save_segment_name=body.save_segment_name,
        save_segment_radius_m=body.save_segment_radius_m,
    )
    return serialize_staff_case_detail(db, updated)


@router.post("/cases/{case_id}/reject", response_model=StaffCaseDetailOut)
def admin_reject_case(
    case_id: str,
    body: RejectRequest,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> StaffCaseDetailOut:
    case = _find_case(db, case_id)
    updated = reject_case(db, case=case, admin_user=admin_user, reason=body.reason)
    return serialize_staff_case_detail(db, updated)


@router.post("/photos/{photo_id}/approve", response_model=PhotoOut)
def approve_photo(
    photo_id: str,
    body: Optional[ApprovePhotoRequest] = Body(default=None),
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> PhotoOut:
    photo = db.query(Photo).filter(Photo.id == photo_id).first()
    if not photo:
        raise AppError("NOT_FOUND", "Photo not found.", status_code=404)
    if body and body.manual_blur_boxes:
        boxes_data = [b.model_dump() for b in body.manual_blur_boxes]
        apply_manual_blur_to_photo(photo.file_path, photo.thumb_path, boxes_data)
        photo.manual_blur_boxes = boxes_data
    if not photo.approved:
        photo.approved = True
        db.add(
            CaseEvent(
                case_id=photo.case_id,
                actor=f"admin:{admin_user.name}",
                type="photo_approved",
                from_status=photo.case.status,
                to_status=photo.case.status,
                note="Citizen photo approved for public display.",
                is_public=False,
            )
        )
    db.commit()
    db.refresh(photo)
    return serialize_photo(photo)


@router.get("/settings")
def get_settings(
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    return get_system_settings(db)


@router.put("/settings")
def put_settings(
    patch: SettingsUpdateRequest,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    return update_system_settings(db, patch.model_dump(exclude_none=True))


@router.post("/escalation/run", response_model=EscalationRunOut)
def trigger_escalation(
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> EscalationRunOut:
    res = run_escalation(db, actor=f"admin:{admin_user.name}")
    return EscalationRunOut(**res)
