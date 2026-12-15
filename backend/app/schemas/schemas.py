from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, ConfigDict, Field, model_validator


class CategoryMeta(BaseModel):
    key: str
    label: str
    seriousness: int


class StatusMeta(BaseModel):
    key: str
    label: str


class MetaResponse(BaseModel):
    categories: List[CategoryMeta]
    statuses: List[StatusMeta]
    map_center: Dict[str, float]
    map_zoom: int


class PhotoOut(BaseModel):
    id: str
    kind: str
    approved: bool
    url: str
    thumb_url: str
    uploaded_by: Optional[str] = None
    auto_blurred: bool = False
    blur_warning: Optional[str] = None
    created_at: datetime


class CaseEventOut(BaseModel):
    id: str
    actor: str
    type: str
    from_status: Optional[str] = None
    to_status: Optional[str] = None
    note: str
    is_public: bool
    created_at: datetime


class CaseSummaryOut(BaseModel):
    id: str
    public_id: str
    category: str
    title: str
    lat: float
    lng: float
    address_note: str
    status: str
    priority_score: float
    priority_band: str
    agency_id: Optional[str] = None
    agency_name: Optional[str] = None
    due_at: Optional[datetime] = None
    escalation_level: int
    supporters_count: int
    awaiting_confirmation: bool
    is_demo: bool
    requires_safety_proof: bool = False
    safety_proof_verdict: Optional[str] = None
    created_at: datetime


class CaseListResponse(BaseModel):
    items: List[CaseSummaryOut]
    total: int
    page: int
    page_size: int


class PublicSafetySummaryOut(BaseModel):
    requires_safety_proof: bool
    verdict: Optional[str] = None
    citizen_confirmed: bool = False
    closed_without_proof_reason: Optional[str] = None
    before_crossings: Optional[int] = None
    before_near_misses: Optional[int] = None
    before_rate_per_100: Optional[float] = None
    after_crossings: Optional[int] = None
    after_near_misses: Optional[int] = None
    after_rate_per_100: Optional[float] = None
    reduction_pct: Optional[float] = None
    disclaimer: str = "This is a screening check based on video trajectories, not statistical proof."


class CaseDetailOut(CaseSummaryOut):
    description: str
    score_breakdown: Dict[str, Any]
    assigned_at: Optional[datetime] = None
    repair_submitted_at: Optional[datetime] = None
    closed_at: Optional[datetime] = None
    reopen_count: int
    repair_round: int
    reject_reason: Optional[str] = None
    near_miss_rate: Optional[float] = None
    closed_without_proof_reason: Optional[str] = None
    citizen_confirmed_at: Optional[datetime] = None
    safety_summary: Optional[PublicSafetySummaryOut] = None
    approved_photos: List[PhotoOut]
    events: List[CaseEventOut]
    has_supported: bool = False


class NearbyCaseOut(BaseModel):
    public_id: str
    category: str
    title: str
    status: str
    priority_band: str
    distance_m: float
    supporters_count: int


class ReportCreateOut(BaseModel):
    public_id: str
    tracking_code: str
    status: str
    priority_band: str
    priority_score: float
    joined_existing: bool
    message: str


class SupportOut(BaseModel):
    public_id: str
    supporters_count: int
    priority_score: float
    priority_band: str
    already_supported: bool


class TrackResponse(BaseModel):
    public_id: str
    category: str
    title: str
    description: str
    address_note: str
    status: str
    priority_score: float
    priority_band: str
    agency_name: Optional[str] = None
    due_at: Optional[datetime] = None
    escalation_level: int
    repair_submitted_at: Optional[datetime] = None
    awaiting_confirmation: bool
    reopen_count: int
    requires_safety_proof: bool = False
    safety_proof_verdict: Optional[str] = None
    closed_without_proof_reason: Optional[str] = None
    citizen_confirmed_at: Optional[datetime] = None
    safety_summary: Optional[PublicSafetySummaryOut] = None
    before_photos: List[PhotoOut]
    after_photos: List[PhotoOut]
    events: List[CaseEventOut]


class ConfirmRequest(BaseModel):
    verdict: str = Field(..., pattern="^(fixed|not_fixed)$")
    comment: str = ""
    tracking_code: Optional[str] = None
    lat: Optional[float] = None
    lng: Optional[float] = None


class PublicStatsOut(BaseModel):
    total_cases: int
    open_cases: int
    verified_closed: int
    overdue_cases: int
    awaiting_confirmation: int
    by_band: Dict[str, int]
    by_status: Dict[str, int]


class LoginRequest(BaseModel):
    email: str
    password: str


class UserOut(BaseModel):
    id: str
    name: str
    email: str
    role: str
    agency_id: Optional[str] = None
    agency_name: Optional[str] = None


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class StaffCaseDetailOut(CaseDetailOut):
    all_photos: List[PhotoOut]
    reports_count: int


class StaffDashboardOut(BaseModel):
    open_count: int
    overdue_count: int
    awaiting_confirmation_count: int
    verified_closed_count: int
    cases: List[CaseSummaryOut]


class AgencyOut(BaseModel):
    id: str
    name: str
    type: str


class AssignRequest(BaseModel):
    agency_id: str
    save_segment_name: Optional[str] = None
    save_segment_radius_m: Optional[float] = Field(default=None, ge=50, le=5000)


class RejectRequest(BaseModel):
    reason: str = Field(..., min_length=3)


class AdminPhotoOut(PhotoOut):
    case_id: str
    case_public_id: str
    case_title: str


class EscalationRunOut(BaseModel):
    checked: int
    escalated_to_1: int
    escalated_to_2: int


class WeightsSettingsSchema(BaseModel):
    model_config = ConfigDict(extra="forbid")
    near_miss_or_crash: float = Field(..., ge=0.0, le=1.0)
    seriousness: float = Field(..., ge=0.0, le=1.0)
    exposure: float = Field(..., ge=0.0, le=1.0)
    repeat_and_age: float = Field(..., ge=0.0, le=1.0)

    @model_validator(mode="after")
    def _sum_is_one(self) -> "WeightsSettingsSchema":
        total = self.near_miss_or_crash + self.seriousness + self.exposure + self.repeat_and_age
        if abs(total - 1.0) > 1e-4:
            raise ValueError("Weights must sum to 1.0.")
        return self


class ThresholdsSettingsSchema(BaseModel):
    model_config = ConfigDict(extra="forbid")
    high: float = Field(..., gt=0, le=100)
    medium: float = Field(..., ge=0, lt=100)

    @model_validator(mode="after")
    def _medium_below_high(self) -> "ThresholdsSettingsSchema":
        if self.medium >= self.high:
            raise ValueError("Medium threshold must be strictly below High threshold.")
        return self


class DeadlineDaysSettingsSchema(BaseModel):
    model_config = ConfigDict(extra="forbid")
    high: int = Field(..., gt=0, le=365)
    medium: int = Field(..., gt=0, le=365)
    low: int = Field(..., gt=0, le=365)


class RadiiSettingsSchema(BaseModel):
    model_config = ConfigDict(extra="forbid")
    duplicate_m: float = Field(..., gt=0, le=5000)
    exposure_m: float = Field(..., gt=0, le=5000)
    confirmation_m: float = Field(..., gt=0, le=5000)


class SafetyProofSettingsSchema(BaseModel):
    model_config = ConfigDict(extra="forbid")
    min_crossings: int = Field(..., gt=0, le=1000)
    min_reduction_pct: float = Field(..., gt=0, le=100)
    pet_threshold_s: float = Field(..., gt=0, le=10.0)
    frame_stride: int = Field(..., ge=1, le=30)
    confidence: float = Field(..., gt=0.05, le=0.95)
    raw_video_retention_days: int = Field(..., ge=1, le=365)


class SettingsUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    weights: Optional[WeightsSettingsSchema] = None
    thresholds: Optional[ThresholdsSettingsSchema] = None
    deadline_days: Optional[DeadlineDaysSettingsSchema] = None
    radii: Optional[RadiiSettingsSchema] = None
    safety_proof: Optional[SafetyProofSettingsSchema] = None
    category_seriousness: Optional[Dict[str, float]] = None
    place_exposure: Optional[Dict[str, float]] = None


class BlurBoxSchema(BaseModel):
    x: float = Field(..., ge=0.0, le=1.0)
    y: float = Field(..., ge=0.0, le=1.0)
    w: float = Field(..., gt=0.0, le=1.0)
    h: float = Field(..., gt=0.0, le=1.0)


class ApprovePhotoRequest(BaseModel):
    manual_blur_boxes: List[BlurBoxSchema] = Field(default_factory=list)


class ProcessingJobOut(BaseModel):
    id: str
    video_id: str
    status: str
    progress: int
    error_message: Optional[str] = None
    created_at: datetime
    started_at: Optional[datetime] = None
    finished_at: Optional[datetime] = None


class NearMissEventOut(BaseModel):
    id: str
    video_id: str
    event_time_s: float
    pet_s: float
    walker_track_id: Optional[int] = None
    rider_track_id: Optional[int] = None
    clip_url: Optional[str] = None
    review_status: str
    is_manual: bool
    reviewed_by: Optional[str] = None
    review_note: str


class SafetyVideoOut(BaseModel):
    id: str
    case_id: str
    kind: str
    repair_round: int
    recorded_at: datetime
    duration_s: float
    width: int
    height: int
    frame_url: str
    zone_polygon: Optional[List[List[float]]] = None
    walker_crossings: int
    uploaded_by: str
    reviewed_by: Optional[str] = None
    reviewed_at: Optional[datetime] = None
    latest_job: Optional[ProcessingJobOut] = None
    events: List[NearMissEventOut] = Field(default_factory=list)


class SafetyProofPanelOut(BaseModel):
    case_public_id: str
    requires_safety_proof: bool
    comparison: Dict[str, Any]
    videos: List[SafetyVideoOut]


class ZonePolygonRequest(BaseModel):
    zone_polygon: List[List[float]] = Field(..., min_length=3, max_length=20)


class EventReviewRequest(BaseModel):
    review_status: str = Field(..., pattern="^(confirmed|false_detection)$")
    review_note: str = ""


class ManualEventRequest(BaseModel):
    event_time_s: float = Field(..., ge=0.0, le=600.0)
    pet_s: float = Field(..., ge=0.0, le=10.0)
    review_note: str = ""


class ToggleSafetyProofRequest(BaseModel):
    requires_safety_proof: bool
    reason: str = Field(..., min_length=5, max_length=500)


class CloseWithoutProofRequest(BaseModel):
    reason: str = Field(..., min_length=5, max_length=500)

