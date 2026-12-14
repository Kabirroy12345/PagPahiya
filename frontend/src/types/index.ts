export type PriorityBand = "high" | "medium" | "low";

export type CaseStatus =
  | "reported"
  | "assigned"
  | "in_progress"
  | "repair_submitted"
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
  created_at: string;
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
