import { useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Play, Upload } from "lucide-react";
import { api, ApiError } from "../api/client";
import {
  AwaitingBadge,
  DemoBadge,
  EscalationBadge,
  PriorityBadge,
  StatusBadge,
} from "../components/Badges";
import { SafetyProofPanel } from "../components/SafetyProofPanel";
import { SecureImage } from "../components/SecureMedia";
import { ErrorState, LoadingState } from "../components/States";
import { getStaffToken } from "../lib/device";
import { CATEGORY_LABEL, formatIST, getDueLabel } from "../lib/format";
import { TextureCard } from "../components/ui/TextureCard";
import { LiquidMetalButton } from "../components/ui/LiquidMetal";
import { useToast } from "../components/ui/Toast";

export function StaffCasePage() {
  const { id = "" } = useParams();
  const token = getStaffToken();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [repairNote, setRepairNote] = useState("");
  const [repairFile, setRepairFile] = useState<File | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data: me } = useQuery({
    queryKey: ["auth-me"],
    queryFn: api.getMe,
    enabled: Boolean(token),
    retry: false,
  });

  const { data: c, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["staff-case", id],
    queryFn: () => api.getStaffCase(id),
    enabled: Boolean(token && id),
    retry: false,
  });

  const startMutation = useMutation({
    mutationFn: () => api.startWork(id),
    onSuccess: () => {
      setActionError(null);
      toast("Case marked In Progress.", "success");
      queryClient.invalidateQueries({ queryKey: ["staff-case", id] });
      queryClient.invalidateQueries({ queryKey: ["staff-dashboard"] });
    },
    onError: (err) => {
      const msg = err instanceof ApiError ? err.message : "Could not start work.";
      setActionError(msg);
      toast(msg, "error");
    },
  });

  const repairMutation = useMutation({
    mutationFn: () => {
      if (!repairFile) throw new Error("After-photo is required.");
      const fd = new FormData();
      fd.append("note", repairNote);
      fd.append("photo", repairFile);
      return api.submitRepair(id, fd);
    },
    onSuccess: () => {
      setActionError(null);
      setRepairNote("");
      setRepairFile(null);
      toast("Repair photo submitted for citizen verification.", "success");
      queryClient.invalidateQueries({ queryKey: ["staff-case", id] });
      queryClient.invalidateQueries({ queryKey: ["staff-dashboard"] });
    },
    onError: (err) => {
      const msg = err instanceof ApiError ? err.message : "Could not submit repair.";
      setActionError(msg);
      toast(msg, "error");
    },
  });

  if (!token) return <Navigate to="/staff/login" replace />;
  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-8">
        <LoadingState message="Loading staff case view..." />
      </div>
    );
  }
  if (isError) {
    if (error instanceof ApiError && error.status === 403) {
      return <Navigate to="/access-denied" replace />;
    }
    return (
      <div className="max-w-5xl mx-auto px-4 py-8">
        <ErrorState
          message={error instanceof ApiError ? error.message : "Case not found."}
          onRetry={() => refetch()}
        />
      </div>
    );
  }
  if (!c) return null;

  const isAgencyOfficer =
    me?.role === "officer" && me.agency_id && me.agency_id === c.agency_id;
  const canStart =
    isAgencyOfficer &&
    (c.status === "assigned" ||
      c.status === "reopened" ||
      c.status === "repaired_still_risky" ||
      c.status === "not_enough_data");
  const canSubmitRepair = isAgencyOfficer && c.status === "in_progress";
  const due = getDueLabel(c.due_at, c.status);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <Link
        to="/staff"
        className="inline-flex items-center gap-1.5 text-sm font-bold text-[#1D4ED8] hover:underline"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Staff Dashboard</span>
      </Link>

      <TextureCard
        accent={c.priority_band === "high" ? "crimson" : c.priority_band === "medium" ? "amber" : "cobalt"}
        beam
        innerClassName="p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-mono text-xs font-bold text-[#07122b]">{c.public_id}</span>
          <PriorityBadge band={c.priority_band} score={c.priority_score} />
          <StatusBadge status={c.status} />
          <EscalationBadge level={c.escalation_level} />
          <AwaitingBadge awaiting={c.awaiting_confirmation} />
          {c.is_demo && <DemoBadge />}
        </div>
        <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[#07122b] tracking-tight">
          {c.title}
        </h1>
        <p className="text-sm text-slate-700 leading-relaxed">{c.description}</p>
        <div className="text-xs text-slate-500 flex flex-wrap gap-4 pt-3 border-t border-slate-200/80">
          <span>Category: <strong className="text-slate-700">{CATEGORY_LABEL[c.category] || c.category}</strong></span>
          <span>Agency: <strong className="text-slate-700">{c.agency_name || "Unassigned"}</strong></span>
          <span>Reports: <strong className="text-slate-700">{c.reports_count}</strong></span>
          <span>Supporters: <strong className="text-slate-700">{c.supporters_count}</strong></span>
          <span className={due.overdue ? "text-[#B91C1C] font-bold" : ""}>
            Deadline: {due.text} ({formatIST(c.due_at)})
          </span>
        </div>
      </TextureCard>

      {/* Allowed officer actions */}
      {(canStart || canSubmitRepair) && (
        <TextureCard accent="cobalt" beam innerClassName="p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-extrabold text-[#07122b]">Officer Actions</h2>

          {canStart && (
            <LiquidMetalButton
              type="button"
              variant="cobalt"
              size="md"
              disabled={startMutation.isPending}
              onClick={() => startMutation.mutate()}
            >
              <Play className="w-4 h-4" />
              <span>{startMutation.isPending ? "Starting..." : "Start Work (Mark In Progress)"}</span>
            </LiquidMetalButton>
          )}

          {canSubmitRepair && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                repairMutation.mutate();
              }}
              className="space-y-4"
            >
              <label className="block space-y-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Repair note (required)
                </span>
                <textarea
                  required
                  rows={3}
                  value={repairNote}
                  onChange={(e) => setRepairNote(e.target.value)}
                  placeholder="Describe what was fixed on site..."
                  className="w-full p-3.5 rounded-xl border border-slate-200 bg-white text-sm shadow-sm"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  After-repair photo (required)
                </span>
                <input
                  type="file"
                  required
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setRepairFile(e.target.files?.[0] || null)}
                  className="block w-full text-sm text-slate-600"
                />
              </label>

              <LiquidMetalButton
                type="submit"
                variant="cobalt"
                size="md"
                disabled={repairMutation.isPending || !repairFile || !repairNote.trim()}
              >
                <Upload className="w-4 h-4" />
                <span>{repairMutation.isPending ? "Submitting..." : "Submit Repair for Citizen Confirmation"}</span>
              </LiquidMetalButton>
            </form>
          )}

          {actionError && (
            <p role="alert" className="text-xs font-semibold text-[#B91C1C]">
              {actionError}
            </p>
          )}
        </TextureCard>
      )}

      {/* All photos (staff can see unapproved too) */}
      <TextureCard spotlight={false} innerClassName="p-5 sm:p-6 space-y-3">
        <h2 className="text-base font-extrabold text-[#07122b]">All Case Photos</h2>
        {c.all_photos.length === 0 ? (
          <p className="text-sm text-slate-500">No photos uploaded for this case.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {c.all_photos.map((p) => (
              <figure
                key={p.id}
                className="border border-slate-200/90 rounded-2xl overflow-hidden bg-slate-50 shadow-sm"
              >
                <SecureImage src={p.url} alt={p.kind} className="w-full h-44 object-cover" />
                <figcaption className="p-3 text-xs flex items-center justify-between bg-white">
                  <span className="font-bold capitalize text-[#07122b]">{p.kind}</span>
                  <span className={p.approved ? "text-emerald-700 font-semibold" : "text-amber-700 font-bold"}>
                    {p.approved ? "Approved" : "Pending approval"}
                  </span>
                </figcaption>
              </figure>
            ))}
          </div>
        )}
      </TextureCard>

      {/* Proof of Safety */}
      {me && <SafetyProofPanel caseId={c.public_id} userRole={me.role} userName={me.name} />}

      {/* Audit history */}
      <TextureCard spotlight={false} innerClassName="p-5 sm:p-6 space-y-3">
        <h2 className="text-base font-extrabold text-[#07122b]">Audit History</h2>
        <ol className="space-y-3">
          {c.events.map((ev) => (
            <li key={ev.id} className="border-l-2 border-[#1D4ED8] pl-3.5 text-sm">
              <div className="text-xs text-slate-500 font-medium">
                {formatIST(ev.created_at)} · <span className="font-mono">{ev.actor}</span> ·{" "}
                {ev.is_public ? "Public" : "Internal"}
              </div>
              <div className="text-slate-800 mt-0.5">{ev.note}</div>
            </li>
          ))}
        </ol>
      </TextureCard>
    </div>
  );
}
