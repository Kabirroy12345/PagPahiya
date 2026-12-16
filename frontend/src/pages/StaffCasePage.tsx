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

export function StaffCasePage() {
  const { id = "" } = useParams();
  const token = getStaffToken();
  const queryClient = useQueryClient();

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
      queryClient.invalidateQueries({ queryKey: ["staff-case", id] });
      queryClient.invalidateQueries({ queryKey: ["staff-dashboard"] });
    },
    onError: (err) => {
      setActionError(err instanceof ApiError ? err.message : "Could not start work.");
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
      queryClient.invalidateQueries({ queryKey: ["staff-case", id] });
      queryClient.invalidateQueries({ queryKey: ["staff-dashboard"] });
    },
    onError: (err) => {
      setActionError(err instanceof ApiError ? err.message : "Could not submit repair.");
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
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1D4ED8] hover:underline"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Staff Dashboard</span>
      </Link>

      <section className="bg-white border border-[#E2E8F0] rounded p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-bold text-[#0B2A5B]">{c.public_id}</span>
          <PriorityBadge band={c.priority_band} score={c.priority_score} />
          <StatusBadge status={c.status} />
          <EscalationBadge level={c.escalation_level} />
          <AwaitingBadge awaiting={c.awaiting_confirmation} />
          {c.is_demo && <DemoBadge />}
        </div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#0B2A5B]">{c.title}</h1>
        <p className="text-sm text-[#1E293B]">{c.description}</p>
        <div className="text-xs text-[#64748B] flex flex-wrap gap-4">
          <span>Category: {CATEGORY_LABEL[c.category] || c.category}</span>
          <span>Agency: {c.agency_name || "Unassigned"}</span>
          <span>Reports: {c.reports_count}</span>
          <span>Supporters: {c.supporters_count}</span>
          <span className={due.overdue ? "text-[#B91C1C] font-semibold" : ""}>
            Deadline: {due.text} ({formatIST(c.due_at)})
          </span>
        </div>
      </section>

      {/* Allowed officer actions */}
      {(canStart || canSubmitRepair) && (
        <section className="bg-white border-2 border-[#1D4ED8] rounded p-5 space-y-4">
          <h2 className="text-base font-bold text-[#0B2A5B]">Officer Actions</h2>

          {canStart && (
            <button
              type="button"
              disabled={startMutation.isPending}
              onClick={() => startMutation.mutate()}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2 rounded bg-[#1D4ED8] text-white text-sm font-semibold disabled:opacity-50"
            >
              <Play className="w-4 h-4" />
              <span>{startMutation.isPending ? "Starting..." : "Start Work (Mark In Progress)"}</span>
            </button>
          )}

          {canSubmitRepair && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                repairMutation.mutate();
              }}
              className="space-y-4"
            >
              <label className="block space-y-1">
                <span className="text-sm font-medium text-[#1E293B]">Repair note (required)</span>
                <textarea
                  required
                  rows={3}
                  value={repairNote}
                  onChange={(e) => setRepairNote(e.target.value)}
                  placeholder="Describe what was fixed on site..."
                  className="w-full p-3 rounded border border-[#E2E8F0] text-sm"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-sm font-medium text-[#1E293B]">After-repair photo (required)</span>
                <input
                  type="file"
                  required
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setRepairFile(e.target.files?.[0] || null)}
                  className="block w-full text-sm text-[#64748B]"
                />
              </label>

              <button
                type="submit"
                disabled={repairMutation.isPending || !repairFile || !repairNote.trim()}
                className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2 rounded bg-[#1D4ED8] text-white text-sm font-semibold disabled:opacity-50"
              >
                <Upload className="w-4 h-4" />
                <span>{repairMutation.isPending ? "Submitting..." : "Submit Repair for Citizen Confirmation"}</span>
              </button>
            </form>
          )}

          {actionError && (
            <p role="alert" className="text-xs font-medium text-[#B91C1C]">
              {actionError}
            </p>
          )}
        </section>
      )}

      {/* All photos (staff can see unapproved too) */}
      <section className="bg-white border border-[#E2E8F0] rounded p-5 space-y-3">
        <h2 className="text-base font-bold text-[#0B2A5B]">All Case Photos</h2>
        {c.all_photos.length === 0 ? (
          <p className="text-sm text-[#64748B]">No photos uploaded for this case.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {c.all_photos.map((p) => (
              <figure key={p.id} className="border border-[#E2E8F0] rounded overflow-hidden">
                <SecureImage src={p.url} alt={p.kind} className="w-full h-44 object-cover" />
                <figcaption className="p-2.5 text-xs flex items-center justify-between bg-[#F8FAFC]">
                  <span className="font-medium capitalize">{p.kind}</span>
                  <span className={p.approved ? "text-emerald-700" : "text-amber-700 font-semibold"}>
                    {p.approved ? "Approved" : "Pending approval"}
                  </span>
                </figcaption>
              </figure>
            ))}
          </div>
        )}
      </section>

      {/* Proof of Safety */}
      {me && <SafetyProofPanel caseId={c.public_id} userRole={me.role} userName={me.name} />}

      {/* Audit history */}
      <section className="bg-white border border-[#E2E8F0] rounded p-5 space-y-3">
        <h2 className="text-base font-bold text-[#0B2A5B]">Audit History</h2>
        <ol className="space-y-2.5">
          {c.events.map((ev) => (
            <li key={ev.id} className="border-l-2 border-[#0B2A5B] pl-3 text-sm">
              <div className="text-xs text-[#64748B]">
                {formatIST(ev.created_at)} · {ev.actor} · {ev.is_public ? "Public" : "Internal"}
              </div>
              <div>{ev.note}</div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
