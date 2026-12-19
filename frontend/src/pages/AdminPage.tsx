import { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Play, Save, ShieldCheck, Sliders, XCircle } from "lucide-react";
import { api, ApiError } from "../api/client";
import { PriorityBadge } from "../components/Badges";
import { SecureImage } from "../components/SecureMedia";
import { EmptyState, ErrorState, LoadingState } from "../components/States";
import { getStaffToken } from "../lib/device";
import { LiquidGlassPanel } from "../components/ui/WatermelonControls";
import { TextureCard } from "../components/ui/TextureCard";
import { LiquidMetalButton } from "../components/ui/LiquidMetal";
import { PageHeading, VerifiedSafeShieldSign } from "../components/ui/RoadSafetySymbols";
import { useToast } from "../components/ui/Toast";
import type { BlurBox } from "../types";

export function AdminPage() {
  const token = getStaffToken();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [selectedAgency, setSelectedAgency] = useState<Record<string, string>>({});
  const [segmentName, setSegmentName] = useState<Record<string, string>>({});
  const [segmentRadius, setSegmentRadius] = useState<Record<string, number>>({});
  const [rejectReason, setRejectReason] = useState<Record<string, string>>({});
  const [escalationMsg, setEscalationMsg] = useState<string | null>(null);
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [blurBoxes, setBlurBoxes] = useState<Record<string, BlurBox[]>>({});
  const [dragStart, setDragStart] = useState<Record<string, { x: number; y: number } | null>>({});

  const { data: me, isLoading: meLoading } = useQuery({
    queryKey: ["auth-me"],
    queryFn: api.getMe,
    enabled: Boolean(token),
    retry: false,
  });

  const isAdmin = me?.role === "admin";

  const { data: unassigned, isLoading: unassignedLoading } = useQuery({
    queryKey: ["admin-unassigned"],
    queryFn: () => api.listCases({ status: "reported", page_size: 100 }),
    enabled: isAdmin,
  });

  const { data: agencies } = useQuery({
    queryKey: ["admin-agencies"],
    queryFn: api.getAgencies,
    enabled: isAdmin,
  });

  const { data: pendingPhotos } = useQuery({
    queryKey: ["admin-pending-photos"],
    queryFn: api.getPendingPhotos,
    enabled: isAdmin,
  });

  const { data: settingsData } = useQuery({
    queryKey: ["admin-settings"],
    queryFn: api.getSettings,
    enabled: isAdmin,
  });

  const [highThreshold, setHighThreshold] = useState<string>("");
  const [medThreshold, setMedThreshold] = useState<string>("");
  const [highDays, setHighDays] = useState<string>("");
  const [medDays, setMedDays] = useState<string>("");
  const [lowDays, setLowDays] = useState<string>("");

  const assignMutation = useMutation({
    mutationFn: (casePublicId: string) => {
      const agencyId = selectedAgency[casePublicId];
      if (!agencyId) throw new Error("Select an agency first.");
      const name = segmentName[casePublicId]?.trim();
      const radius = segmentRadius[casePublicId] || 250;
      return api.assignCase(casePublicId, {
        agency_id: agencyId,
        ...(name ? { save_segment_name: name, save_segment_radius_m: radius } : {}),
      });
    },
    onSuccess: (_data, casePublicId) => {
      setAdminError(null);
      toast(`Assigned ${casePublicId} to road agency.`, "success");
      queryClient.invalidateQueries({ queryKey: ["admin-unassigned"] });
      queryClient.invalidateQueries({ queryKey: ["staff-dashboard"] });
    },
    onError: (err) => {
      const msg = err instanceof ApiError ? err.message : "Assign failed.";
      setAdminError(msg);
      toast(msg, "error");
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (casePublicId: string) => {
      const reason = rejectReason[casePublicId] || "";
      return api.rejectCase(casePublicId, reason);
    },
    onSuccess: (_data, casePublicId) => {
      setAdminError(null);
      toast(`Rejected ${casePublicId}.`, "info");
      queryClient.invalidateQueries({ queryKey: ["admin-unassigned"] });
    },
    onError: (err) => {
      const msg = err instanceof ApiError ? err.message : "Reject failed.";
      setAdminError(msg);
      toast(msg, "error");
    },
  });

  const approvePhotoMutation = useMutation({
    mutationFn: (photoId: string) => api.approvePhoto(photoId, blurBoxes[photoId] || []),
    onSuccess: (_data, photoId) => {
      setBlurBoxes((b) => {
        const next = { ...b };
        delete next[photoId];
        return next;
      });
      toast("Photo privacy-checked and approved for public display.", "success");
      queryClient.invalidateQueries({ queryKey: ["admin-pending-photos"] });
    },
    onError: (err) => {
      toast(err instanceof ApiError ? err.message : "Photo approval failed.", "error");
    },
  });

  const escalationMutation = useMutation({
    mutationFn: api.runEscalation,
    onSuccess: (res) => {
      const msg = `Checked ${res.checked} open cases: ${res.escalated_to_1} escalated to L1, ${res.escalated_to_2} escalated to L2.`;
      setEscalationMsg(msg);
      toast(msg, "success");
      queryClient.invalidateQueries({ queryKey: ["staff-dashboard"] });
    },
    onError: (err) => {
      toast(err instanceof ApiError ? err.message : "Escalation sweep failed.", "error");
    },
  });

  const settingsMutation = useMutation({
    mutationFn: () => {
      const cur = (settingsData || {}) as Record<string, Record<string, number>>;
      return api.updateSettings({
        thresholds: {
          high: Number(highThreshold || cur.thresholds?.high || 65),
          medium: Number(medThreshold || cur.thresholds?.medium || 40),
        },
        deadline_days: {
          high: Number(highDays || cur.deadline_days?.high || 7),
          medium: Number(medDays || cur.deadline_days?.medium || 15),
          low: Number(lowDays || cur.deadline_days?.low || 30),
        },
      });
    },
    onSuccess: () => {
      setSettingsMsg("Settings saved.");
      toast("Priority thresholds & SLA deadlines updated.", "success");
      queryClient.invalidateQueries({ queryKey: ["admin-settings"] });
    },
    onError: (err) => {
      toast(err instanceof ApiError ? err.message : "Failed to save settings.", "error");
    },
  });

  if (!token) return <Navigate to="/staff/login" replace />;
  if (meLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-8">
        <LoadingState message="Checking admin permissions..." />
      </div>
    );
  }
  if (!me) return <Navigate to="/staff/login" replace />;
  if (me.role !== "admin") return <Navigate to="/access-denied" replace />;

  const curSettings = (settingsData || {}) as Record<string, Record<string, number>>;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <LiquidGlassPanel>
        <PageHeading
          eyebrow="GOVERNANCE & MODERATION"
          title="Admin Console"
          subtitle="Assign unmatched danger spots, review privacy-blurred evidence photos, tune SLA rules, and run escalation sweeps."
          symbol={<VerifiedSafeShieldSign className="w-8 h-8" />}
          actions={
            <LiquidMetalButton
              type="button"
              variant="cobalt"
              size="md"
              disabled={escalationMutation.isPending}
              onClick={() => escalationMutation.mutate()}
            >
              <Play className="w-4 h-4" />
              <span>{escalationMutation.isPending ? "Running..." : "Run escalation now"}</span>
            </LiquidMetalButton>
          }
        />
      </LiquidGlassPanel>

      {escalationMsg && (
        <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-sm font-medium text-[#07122b] flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#1D4ED8] shrink-0" />
          <span>{escalationMsg}</span>
        </div>
      )}
      {adminError && <ErrorState message={adminError} />}

      {/* Unassigned Queue */}
      <TextureCard accent="cobalt" spotlight={false} innerClassName="p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-[#07122b]">
            Unassigned Queue ({unassigned?.items.length || 0})
          </h2>
          <span className="text-xs text-slate-500">Route unmatched pins to responsible road agencies</span>
        </div>

        {unassignedLoading ? (
          <LoadingState message="Loading unassigned cases..." />
        ) : !unassigned || unassigned.items.length === 0 ? (
          <EmptyState
            title="No unassigned cases"
            description="All reported cases have been matched to a road agency."
          />
        ) : (
          <div className="space-y-4">
            {unassigned.items.map((c) => (
              <div
                key={c.id}
                className="border border-slate-200/90 rounded-2xl p-4 space-y-3 bg-slate-50/80"
              >
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <Link
                      to={`/staff/cases/${c.public_id}`}
                      className="font-mono text-sm font-bold text-[#1D4ED8] hover:underline"
                    >
                      {c.public_id}
                    </Link>
                    <PriorityBadge band={c.priority_band} score={c.priority_score} />
                  </div>
                  <span className="font-mono text-xs text-slate-500">
                    {c.lat.toFixed(5)}, {c.lng.toFixed(5)}
                  </span>
                </div>
                <div className="text-sm font-bold text-[#07122b]">{c.title}</div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <select
                    aria-label={`Select agency for ${c.public_id}`}
                    value={selectedAgency[c.public_id] || ""}
                    onChange={(e) =>
                      setSelectedAgency((s) => ({ ...s, [c.public_id]: e.target.value }))
                    }
                    className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm shadow-sm"
                  >
                    <option value="">Choose agency...</option>
                    {agencies?.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>

                  <input
                    type="text"
                    placeholder="Optional: save road segment name"
                    value={segmentName[c.public_id] || ""}
                    onChange={(e) =>
                      setSegmentName((s) => ({ ...s, [c.public_id]: e.target.value }))
                    }
                    className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm shadow-sm"
                  />

                  <div className="flex gap-2">
                    <input
                      type="number"
                      min={50}
                      max={5000}
                      placeholder="Radius m"
                      value={segmentRadius[c.public_id] ?? 250}
                      onChange={(e) =>
                        setSegmentRadius((s) => ({
                          ...s,
                          [c.public_id]: Number(e.target.value),
                        }))
                      }
                      className="w-28 min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white text-sm font-mono shadow-sm"
                    />
                    <button
                      type="button"
                      disabled={!selectedAgency[c.public_id] || assignMutation.isPending}
                      onClick={() => assignMutation.mutate(c.public_id)}
                      className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-[#1D4ED8] hover:bg-blue-700 text-white text-sm font-bold disabled:opacity-40 transition-colors shadow-sm"
                    >
                      Assign
                    </button>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2 pt-2.5 border-t border-slate-200/80">
                  <input
                    type="text"
                    placeholder="Reject reason (if spam/invalid)..."
                    value={rejectReason[c.public_id] || ""}
                    onChange={(e) =>
                      setRejectReason((s) => ({ ...s, [c.public_id]: e.target.value }))
                    }
                    className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm shadow-sm"
                  />
                  <button
                    type="button"
                    disabled={!(rejectReason[c.public_id] || "").trim() || rejectMutation.isPending}
                    onClick={() => rejectMutation.mutate(c.public_id)}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-red-200 bg-white hover:bg-red-50 text-[#B91C1C] text-sm font-bold disabled:opacity-40 transition-colors"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>Reject</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </TextureCard>

      {/* Photo Approvals (Citizen & Repair separated) */}
      {[
        {
          title: "Pending Citizen Photos",
          items: (pendingPhotos || []).filter((p) => p.kind === "report"),
          emptyDesc: "All citizen photos have been reviewed.",
        },
        {
          title: "Pending Repair Photos",
          items: (pendingPhotos || []).filter((p) => p.kind === "repair"),
          emptyDesc: "All officer repair photos have been reviewed.",
        },
      ].map((group) => (
        <TextureCard key={group.title} spotlight={false} innerClassName="p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-extrabold text-[#07122b]">
              {group.title} ({group.items.length})
            </h2>
            <span className="text-xs text-slate-500">Privacy-first human verification gate</span>
          </div>
          {group.items.length === 0 ? (
            <EmptyState title={`No ${group.title.toLowerCase()}`} description={group.emptyDesc} />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {group.items.map((p) => {
                const boxes = blurBoxes[p.id] || [];
                const relPos = (e: React.MouseEvent<HTMLDivElement>) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  return {
                    x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
                    y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
                  };
                };
                return (
                  <div
                    key={p.id}
                    className="border border-slate-200/90 rounded-2xl overflow-hidden bg-slate-50/90 shadow-sm"
                  >
                    <div
                      className="relative cursor-crosshair select-none bg-slate-900"
                      title="Drag to draw an extra privacy blur box"
                      onMouseDown={(e) => {
                        const pt = relPos(e);
                        setDragStart((d) => ({ ...d, [p.id]: pt }));
                      }}
                      onMouseUp={(e) => {
                        const start = dragStart[p.id];
                        if (!start) return;
                        const end = relPos(e);
                        const bx = Math.min(start.x, end.x);
                        const by = Math.min(start.y, end.y);
                        const bw = Math.abs(end.x - start.x);
                        const bh = Math.abs(end.y - start.y);
                        setDragStart((d) => ({ ...d, [p.id]: null }));
                        if (bw > 0.02 && bh > 0.02) {
                          setBlurBoxes((b) => ({
                            ...b,
                            [p.id]: [...(b[p.id] || []), { x: bx, y: by, w: bw, h: bh }],
                          }));
                        }
                      }}
                    >
                      <SecureImage src={p.url} alt={p.case_title} className="w-full h-44 object-cover" />
                      {boxes.map((b, idx) => (
                        <div
                          key={idx}
                          style={{
                            left: `${b.x * 100}%`,
                            top: `${b.y * 100}%`,
                            width: `${b.w * 100}%`,
                            height: `${b.h * 100}%`,
                          }}
                          className="absolute bg-slate-900/65 border border-white pointer-events-none"
                        />
                      ))}
                    </div>
                    <div className="p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-bold text-[#07122b]">{p.case_public_id}</span>
                        {boxes.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setBlurBoxes((b) => ({ ...b, [p.id]: [] }))}
                            className="text-xs font-semibold text-[#1D4ED8] hover:underline"
                          >
                            Clear {boxes.length} blur box(es)
                          </button>
                        )}
                      </div>
                      <div className="text-xs font-semibold text-slate-700 truncate">{p.case_title}</div>
                      {p.blur_warning && (
                        <div className="p-2 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-medium text-amber-900">
                          {p.blur_warning}
                        </div>
                      )}
                      <p className="text-[11px] text-slate-500">
                        Drag on photo to add extra privacy blur boxes before approving.
                      </p>
                      <button
                        type="button"
                        disabled={approvePhotoMutation.isPending}
                        onClick={() => approvePhotoMutation.mutate(p.id)}
                        className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold transition-colors shadow-sm"
                      >
                        <Check className="w-4 h-4" />
                        <span>Approve Photo</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </TextureCard>
      ))}

      {/* Priority & Deadline Settings */}
      <TextureCard accent="amber" spotlight={false} innerClassName="p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Sliders className="w-4 h-4 text-[#1D4ED8]" />
          <h2 className="text-base font-extrabold text-[#07122b]">Priority &amp; Deadline Settings</h2>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-sm">
          <label className="block">
            <span className="text-xs font-semibold text-slate-600">High threshold</span>
            <input
              type="number"
              defaultValue={curSettings.thresholds?.high ?? 65}
              onChange={(e) => setHighThreshold(e.target.value)}
              className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white font-mono font-semibold shadow-sm"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-600">Medium threshold</span>
            <input
              type="number"
              defaultValue={curSettings.thresholds?.medium ?? 40}
              onChange={(e) => setMedThreshold(e.target.value)}
              className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white font-mono font-semibold shadow-sm"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-600">High days</span>
            <input
              type="number"
              defaultValue={curSettings.deadline_days?.high ?? 7}
              onChange={(e) => setHighDays(e.target.value)}
              className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white font-mono font-semibold shadow-sm"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-600">Medium days</span>
            <input
              type="number"
              defaultValue={curSettings.deadline_days?.medium ?? 15}
              onChange={(e) => setMedDays(e.target.value)}
              className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white font-mono font-semibold shadow-sm"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-600">Low days</span>
            <input
              type="number"
              defaultValue={curSettings.deadline_days?.low ?? 30}
              onChange={(e) => setLowDays(e.target.value)}
              className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white font-mono font-semibold shadow-sm"
            />
          </label>
        </div>
        <div className="flex items-center gap-3">
          <LiquidMetalButton
            type="button"
            variant="cobalt"
            size="md"
            disabled={settingsMutation.isPending}
            onClick={() => settingsMutation.mutate()}
          >
            <Save className="w-4 h-4" />
            <span>Save Settings</span>
          </LiquidMetalButton>
          {settingsMsg && <span className="text-xs text-emerald-700 font-bold">{settingsMsg}</span>}
        </div>
      </TextureCard>
    </div>
  );
}
