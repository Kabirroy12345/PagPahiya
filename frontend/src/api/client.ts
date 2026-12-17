import { getOrCreateDeviceId, getStaffToken, setStaffToken } from "../lib/device";
import type {
  AdminPhoto,
  Agency,
  BlurBox,
  CaseDetail,
  CaseSummary,
  ChatResponse,
  CommitteeReportData,
  MetaResponse,
  NearbyCase,
  PhotoOut,
  ProcessingJob,
  PublicStats,
  ReportCreateOut,
  Roadwork,
  SafetyProofPanelData,
  SafetyVideo,
  SchoolZone,
  ScorecardData,
  StaffCaseDetail,
  StaffDashboard,
  SupportOut,
  TokenResponse,
  TrackResponse,
  UserOut,
  WalkCheckResult,
} from "../types";

export class ApiError extends Error {
  code: string;
  status: number;
  fields: Record<string, string>;

  constructor(code: string, message: string, status: number, fields: Record<string, string> = {}) {
    super(message);
    this.code = code;
    this.status = status;
    this.fields = fields;
  }
}

async function request<T>(
  path: string,
  options: RequestInit & { auth?: boolean } = {}
): Promise<T> {
  const { auth = false, headers: customHeaders, ...rest } = options;
  const headers = new Headers(customHeaders);
  headers.set("X-Device-Id", getOrCreateDeviceId());

  if (auth) {
    const token = getStaffToken();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  }

  const res = await fetch(`/api${path}`, { ...rest, headers });
  if (!res.ok) {
    if (res.status === 401 && auth) {
      setStaffToken(null);
    }
    let code = "HTTP_ERROR";
    let message = `Request failed (${res.status})`;
    let fields: Record<string, string> = {};
    try {
      const data = await res.json();
      if (data?.error) {
        code = data.error.code || code;
        message = data.error.message || message;
        fields = data.error.fields || {};
      }
    } catch {
      // ignore json parse error
    }
    throw new ApiError(code, message, res.status, fields);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getMeta: () => request<MetaResponse>("/meta"),
  getStats: () => request<PublicStats>("/stats/public"),
  listCases: (
    params: { status?: string; category?: string; band?: string; q?: string; page?: number; page_size?: number } = {}
  ) => {
    const qs = new URLSearchParams();
    if (params.status) qs.set("status", params.status);
    if (params.category) qs.set("category", params.category);
    if (params.band) qs.set("band", params.band);
    if (params.q && params.q.trim()) qs.set("q", params.q.trim());
    if (params.page) qs.set("page", String(params.page));
    if (params.page_size) qs.set("page_size", String(params.page_size));
    const q = qs.toString();
    return request<{ items: CaseSummary[]; total: number; page: number; page_size: number }>(
      `/cases${q ? `?${q}` : ""}`
    );
  },
  getCase: (publicId: string) => request<CaseDetail>(`/cases/${encodeURIComponent(publicId)}`),
  getNearbyCases: (lat: number, lng: number, category?: string) => {
    const qs = new URLSearchParams({ lat: String(lat), lng: String(lng) });
    if (category) qs.set("category", category);
    return request<NearbyCase[]>(`/cases/nearby?${qs.toString()}`);
  },
  submitReport: (formData: FormData) =>
    request<ReportCreateOut>("/reports", {
      method: "POST",
      body: formData,
    }),
  supportCase: (publicId: string) =>
    request<SupportOut>(`/cases/${encodeURIComponent(publicId)}/support`, {
      method: "POST",
    }),
  trackByCode: (code: string) =>
    request<TrackResponse>(`/track/${encodeURIComponent(code.trim())}`),
  confirmRepair: (
    publicId: string,
    payload: { verdict: "fixed" | "not_fixed"; comment: string; tracking_code?: string; lat?: number; lng?: number }
  ) =>
    request<CaseDetail>(`/cases/${encodeURIComponent(publicId)}/confirm`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  // Staff
  login: (email: string, password: string) =>
    request<TokenResponse>("/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    }),
  getMe: () => request<UserOut>("/auth/me", { auth: true }),
  getStaffDashboard: () => request<StaffDashboard>("/staff/dashboard", { auth: true }),
  getStaffCase: (id: string) => request<StaffCaseDetail>(`/staff/cases/${encodeURIComponent(id)}`, { auth: true }),
  startWork: (id: string) =>
    request<StaffCaseDetail>(`/staff/cases/${encodeURIComponent(id)}/start`, {
      method: "POST",
      auth: true,
    }),
  submitRepair: (id: string, formData: FormData) =>
    request<StaffCaseDetail>(`/staff/cases/${encodeURIComponent(id)}/repair`, {
      method: "POST",
      body: formData,
      auth: true,
    }),

  // Admin
  getAgencies: () => request<Agency[]>("/admin/agencies", { auth: true }),
  getPendingPhotos: () => request<AdminPhoto[]>("/admin/photos/pending", { auth: true }),
  assignCase: (
    id: string,
    payload: { agency_id: string; save_segment_name?: string; save_segment_radius_m?: number }
  ) =>
    request<StaffCaseDetail>(`/admin/cases/${encodeURIComponent(id)}/assign`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      auth: true,
    }),
  rejectCase: (id: string, reason: string) =>
    request<StaffCaseDetail>(`/admin/cases/${encodeURIComponent(id)}/reject`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason }),
      auth: true,
    }),
  approvePhoto: (photoId: string, manualBlurBoxes: BlurBox[] = []) =>
    request<PhotoOut>(`/admin/photos/${encodeURIComponent(photoId)}/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ manual_blur_boxes: manualBlurBoxes }),
      auth: true,
    }),
  getSettings: () => request<Record<string, unknown>>("/admin/settings", { auth: true }),
  updateSettings: (patch: Record<string, unknown>) =>
    request<Record<string, unknown>>("/admin/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
      auth: true,
    }),
  runEscalation: () =>
    request<{ checked: number; escalated_to_1: number; escalated_to_2: number }>(
      "/admin/escalation/run",
      { method: "POST", auth: true }
    ),

  // Proof of Safety
  getSafetyProof: (caseId: string) =>
    request<SafetyProofPanelData>(`/staff/cases/${encodeURIComponent(caseId)}/safety-proof`, {
      auth: true,
    }),
  uploadSafetyVideo: (caseId: string, formData: FormData) =>
    request<SafetyVideo>(`/staff/cases/${encodeURIComponent(caseId)}/videos`, {
      method: "POST",
      body: formData,
      auth: true,
    }),
  setVideoZone: (videoId: string, zonePolygon: number[][]) =>
    request<ProcessingJob>(`/staff/videos/${encodeURIComponent(videoId)}/zone`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ zone_polygon: zonePolygon }),
      auth: true,
    }),
  getJobStatus: (jobId: string) =>
    request<ProcessingJob>(`/staff/jobs/${encodeURIComponent(jobId)}`, { auth: true }),
  reviewEvent: (eventId: string, reviewStatus: "confirmed" | "false_detection", reviewNote: string) =>
    request<SafetyProofPanelData>(`/staff/events/${encodeURIComponent(eventId)}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ review_status: reviewStatus, review_note: reviewNote }),
      auth: true,
    }),
  addManualEvent: (videoId: string, eventTimeS: number, petS: number, reviewNote: string) =>
    request<SafetyProofPanelData>(`/staff/videos/${encodeURIComponent(videoId)}/events/manual`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event_time_s: eventTimeS, pet_s: petS, review_note: reviewNote }),
      auth: true,
    }),
  toggleSafetyProof: (caseId: string, requiresSafetyProof: boolean, reason: string) =>
    request<StaffCaseDetail>(`/admin/cases/${encodeURIComponent(caseId)}/safety-proof/toggle`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ requires_safety_proof: requiresSafetyProof, reason }),
      auth: true,
    }),
  closeWithoutProof: (caseId: string, reason: string) =>
    request<StaffCaseDetail>(`/admin/cases/${encodeURIComponent(caseId)}/close-without-proof`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason }),
      auth: true,
    }),
  markVideoReviewed: (videoId: string) =>
    request<SafetyProofPanelData>(`/staff/videos/${encodeURIComponent(videoId)}/mark-reviewed`, {
      method: "POST",
      auth: true,
    }),

  // Phase 3 features
  getSchools: () => request<SchoolZone[]>("/schools"),
  checkWalkRoute: (route: number[][]) =>
    request<WalkCheckResult>("/walk/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ route }),
    }),
  getScorecard: (includeDemo = true) =>
    request<ScorecardData>(`/scorecard?include_demo=${includeDemo}`),
  getRoadworks: (activeOnly = true) =>
    request<Roadwork[]>(`/roadworks?active_only=${activeOnly}`),
  createRoadwork: (payload: {
    title: string;
    description: string;
    lat: number;
    lng: number;
    start_date: string;
    end_date: string;
    diversion_note: string;
    agency_id?: string;
  }) =>
    request<Roadwork>("/staff/roadworks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      auth: true,
    }),
  deactivateRoadwork: (id: string) =>
    request<{ id: string; active: boolean }>(`/staff/roadworks/${encodeURIComponent(id)}/deactivate`, {
      method: "PATCH",
      auth: true,
    }),
  getCommitteeReport: () =>
    request<CommitteeReportData>("/staff/committee-report", { auth: true }),
  assistantChat: (message: string, lang: "en" | "hi" = "en") =>
    request<ChatResponse>("/assistant/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, lang }),
    }),
};
