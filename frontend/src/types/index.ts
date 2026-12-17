export type PriorityBand = "high" | "medium" | "low";

export type CaseStatus =
  | "reported"
  | "assigned"
  | "in_progress"
  | "repair_submitted"
  | "repaired_still_risky"
  | "not_enough_data"
  | "verified_closed"
  | "reopened"
  | "rejected";

export interface CategoryMeta {
  key: string;
  label: string;
  seriousness: number;
}

export interface StatusMeta {
  key: string;
  label: string;
}

export interface MetaResponse {
  categories: CategoryMeta[];
  statuses: StatusMeta[];
  map_center: { lat: number; lng: number };
  map_zoom: number;
}

export interface PhotoOut {
  id: string;
  kind: "report" | "repair";
  approved: boolean;
  url: string;
  thumb_url: string;
  uploaded_by?: string | null;
  auto_blurred?: boolean;
  blur_warning?: string | null;
  created_at: string;
}

export interface CaseEventOut {
  id: string;
  actor: string;
  type: string;
  from_status?: string | null;
  to_status?: string | null;
  note: string;
  is_public: boolean;
  created_at: string;
}

export interface CaseSummary {
  id: string;
  public_id: string;
  category: string;
  title: string;
  lat: number;
  lng: number;
  address_note: string;
  status: CaseStatus;
  priority_score: number;
  priority_band: PriorityBand;
  agency_id?: string | null;
  agency_name?: string | null;
  due_at?: string | null;
  escalation_level: number;
  supporters_count: number;
  awaiting_confirmation: boolean;
  is_demo: boolean;
  requires_safety_proof?: boolean;
  safety_proof_verdict?: string | null;
  created_at: string;
}

export interface PublicSafetySummary {
  requires_safety_proof: boolean;
  verdict?: string | null;
  citizen_confirmed: boolean;
  closed_without_proof_reason?: string | null;
  before_crossings?: number | null;
  before_near_misses?: number | null;
  before_rate_per_100?: number | null;
  after_crossings?: number | null;
  after_near_misses?: number | null;
  after_rate_per_100?: number | null;
  reduction_pct?: number | null;
  disclaimer: string;
}

export interface ScoreFactor {
  weight: number;
  value: number | null;
  status: string;
  nearby_places?: Array<{
    name: string;
    type: string;
    distance_m: number;
    points: number;
  }>;
  supporters_count?: number;
  days_open?: number;
}

export interface ScoreBreakdown {
  factors?: Record<string, ScoreFactor>;
  active_weight_sum?: number;
  raw_score?: number;
  override_applied?: boolean;
  override_reason?: string | null;
}

export interface CaseDetail extends CaseSummary {
  description: string;
  score_breakdown: ScoreBreakdown;
  assigned_at?: string | null;
  repair_submitted_at?: string | null;
  closed_at?: string | null;
  reopen_count: number;
  repair_round: number;
  reject_reason?: string | null;
  near_miss_rate?: number | null;
  closed_without_proof_reason?: string | null;
  citizen_confirmed_at?: string | null;
  safety_summary?: PublicSafetySummary | null;
  approved_photos: PhotoOut[];
  events: CaseEventOut[];
  has_supported: boolean;
}

export interface StaffCaseDetail extends CaseDetail {
  all_photos: PhotoOut[];
  reports_count: number;
}

export interface NearbyCase {
  public_id: string;
  category: string;
  title: string;
  status: CaseStatus;
  priority_band: PriorityBand;
  distance_m: number;
  supporters_count: number;
}

export interface ReportCreateOut {
  public_id: string;
  tracking_code: string;
  status: CaseStatus;
  priority_band: PriorityBand;
  priority_score: number;
  joined_existing: boolean;
  message: string;
}

export interface SupportOut {
  public_id: string;
  supporters_count: number;
  priority_score: number;
  priority_band: PriorityBand;
  already_supported: boolean;
}

export interface TrackResponse {
  public_id: string;
  category: string;
  title: string;
  description: string;
  address_note: string;
  status: CaseStatus;
  priority_score: number;
  priority_band: PriorityBand;
  agency_name?: string | null;
  due_at?: string | null;
  escalation_level: number;
  repair_submitted_at?: string | null;
  awaiting_confirmation: boolean;
  reopen_count: number;
  requires_safety_proof?: boolean;
  safety_proof_verdict?: string | null;
  closed_without_proof_reason?: string | null;
  citizen_confirmed_at?: string | null;
  safety_summary?: PublicSafetySummary | null;
  before_photos: PhotoOut[];
  after_photos: PhotoOut[];
  events: CaseEventOut[];
}

export interface PublicStats {
  total_cases: number;
  open_cases: number;
  verified_closed: number;
  overdue_cases: number;
  awaiting_confirmation: number;
  by_band: Record<string, number>;
  by_status: Record<string, number>;
}

export interface UserOut {
  id: string;
  name: string;
  email: string;
  role: "officer" | "admin";
  agency_id?: string | null;
  agency_name?: string | null;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: UserOut;
}

export interface StaffDashboard {
  open_count: number;
  overdue_count: number;
  awaiting_confirmation_count: number;
  verified_closed_count: number;
  cases: CaseSummary[];
}

export interface Agency {
  id: string;
  name: string;
  type: string;
}

export interface AdminPhoto extends PhotoOut {
  case_id: string;
  case_public_id: string;
  case_title: string;
}

export interface BlurBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ProcessingJob {
  id: string;
  video_id: string;
  status: "queued" | "running" | "done" | "failed";
  progress: number;
  error_message?: string | null;
  created_at: string;
  started_at?: string | null;
  finished_at?: string | null;
}

export interface NearMissEvent {
  id: string;
  video_id: string;
  event_time_s: number;
  pet_s: number;
  walker_track_id?: number | null;
  rider_track_id?: number | null;
  clip_url?: string | null;
  review_status: "pending" | "confirmed" | "false_detection";
  is_manual: boolean;
  reviewed_by?: string | null;
  review_note: string;
}

export interface SafetyVideo {
  id: string;
  case_id: string;
  kind: "before" | "after";
  repair_round: number;
  recorded_at: string;
  duration_s: number;
  width: number;
  height: number;
  frame_url: string;
  zone_polygon?: number[][] | null;
  walker_crossings: number;
  uploaded_by: string;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  latest_job?: ProcessingJob | null;
  events: NearMissEvent[];
}

export interface SafetyVideoComparisonSummary {
  video_id: string;
  kind: string;
  repair_round: number;
  recorded_at: string;
  duration_s: number;
  walker_crossings: number;
  confirmed_near_misses: number;
  pending_events: number;
  false_detections: number;
  rate_per_100?: number | null;
  job_status: string;
  all_reviewed: boolean;
}

export interface SafetyProofPanelData {
  case_public_id: string;
  requires_safety_proof: boolean;
  comparison: {
    requires_safety_proof: boolean;
    verdict: string;
    reason: string;
    before_rate_per_100?: number | null;
    after_rate_per_100?: number | null;
    reduction_pct?: number | null;
    before?: SafetyVideoComparisonSummary | null;
    after?: SafetyVideoComparisonSummary | null;
    time_of_day_warning?: string | null;
    disclaimer: string;
    citizen_confirmed: boolean;
  };
  videos: SafetyVideo[];
}

export interface SchoolZone {
  id: string;
  name: string;
  lat: number;
  lng: number;
  open_count: number;
  overdue_count: number;
  fixed_count: number;
  cases: Array<CaseSummary & { distance_m: number }>;
}

export interface Roadwork {
  id: string;
  title: string;
  description: string;
  lat: number;
  lng: number;
  start_date: string;
  end_date: string;
  diversion_note: string;
  agency_id: string;
  agency_name?: string | null;
  active: boolean;
  created_by: string;
}

export interface WalkCheckResult {
  hazards: Array<CaseSummary & { distance_m: number }>;
  roadworks: Array<{
    id: string;
    title: string;
    diversion_note: string;
    lat: number;
    lng: number;
    distance_m: number;
  }>;
  route_length_m?: number;
  safety_score?: number;
  disclaimer: string;
}

export interface ScorecardMetrics {
  total: number;
  open: number;
  overdue: number;
  median_days_to_fix?: number | null;
  verified_closed: number;
  reopened: number;
  closed_without_proof: number;
  demo_count: number;
}

export interface ScorecardData {
  include_demo: boolean;
  ward: ScorecardMetrics;
  agencies: Array<
    ScorecardMetrics & {
      agency_id: string;
      agency_name: string;
      agency_type: string;
    }
  >;
}

export interface CommitteeReportData {
  generated_at: string;
  scope: string;
  overdue_cases: CaseSummary[];
  high_priority_pedestrian_cases: CaseSummary[];
}

export interface ChatAction {
  label: string;
  to: string;
}

export interface ChatCaseRef {
  public_id: string;
  title: string;
  status: CaseStatus;
  priority_band: PriorityBand;
  priority_score: number;
}

export interface ChatResponse {
  reply: string;
  lang: "en" | "hi";
  cases: ChatCaseRef[];
  actions: ChatAction[];
  suggestions: string[];
}
