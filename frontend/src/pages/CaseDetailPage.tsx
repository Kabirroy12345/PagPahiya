import { useState } from "react";
import { useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Crosshair, ThumbsUp, XCircle } from "lucide-react";
import { api, ApiError } from "../api/client";
import {
  AwaitingBadge,
  DemoBadge,
  EscalationBadge,
  PriorityBadge,
  StatusBadge,
} from "../components/Badges";
import { SafetyProofSummary } from "../components/SafetyProofSummary";
import { ErrorState, LoadingState } from "../components/States";
import { CATEGORY_LABEL, formatIST, getDueLabel, STATUS_LABEL } from "../lib/format";

const STEPPER_ORDER = [
  "reported",
  "assigned",
  "in_progress",
  "repair_submitted",
  "verified_closed",
];

export function CaseDetailPage() {
  const { publicId = "" } = useParams();
  const queryClient = useQueryClient();
  const [supportFeedback, setSupportFeedback] = useState<string | null>(null);
  const [supLat, setSupLat] = useState<string>("");
  const [supLng, setSupLng] = useState<string>("");
  const [supComment, setSupComment] = useState<string>("");
  const [supConfMsg, setSupConfMsg] = useState<string | null>(null);
  const [supConfErr, setSupConfErr] = useState<string | null>(null);

  const { data: c, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["case", publicId],
    queryFn: () => api.getCase(publicId),
    enabled: Boolean(publicId),
  });

  const supportMutation = useMutation({
    mutationFn: () => api.supportCase(publicId),
    onSuccess: (res) => {
      setSupportFeedback(
        res.already_supported
          ? "You already supported this danger spot."
          : "Support recorded. Priority score updated."
      );
      queryClient.invalidateQueries({ queryKey: ["case", publicId] });
    },
    onError: (err) => {
      setSupportFeedback(err instanceof ApiError ? err.message : "Could not record support.");
    },
  });

  const supporterConfirmMutation = useMutation({
    mutationFn: (verdict: "fixed" | "not_fixed") => {
      const latNum = Number(supLat);
      const lngNum = Number(supLng);
      if (!supLat || !supLng || Number.isNaN(latNum) || Number.isNaN(lngNum)) {
        throw new Error("Location (latitude and longitude within 100 m) is required to confirm.");
      }
      return api.confirmRepair(publicId, {
        verdict,
        comment: supComment,
        lat: latNum,
        lng: lngNum,
      });
    },
    onSuccess: () => {
      setSupConfErr(null);
      setSupComment("");
      setSupConfMsg("Confirmation recorded. Thank you for checking the spot.");
      queryClient.invalidateQueries({ queryKey: ["case", publicId] });
    },
    onError: (err) => {
      setSupConfMsg(null);
      setSupConfErr(err instanceof ApiError ? err.message : err instanceof Error ? err.message : "Confirmation failed.");
    },
  });

  const fillSupporterGps = () => {
    if (!navigator.geolocation) {
      setSupConfErr("GPS is not supported in this browser. Enter coordinates manually.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setSupLat(pos.coords.latitude.toFixed(6));
        setSupLng(pos.coords.longitude.toFixed(6));
        setSupConfErr(null);
      },
      () => setSupConfErr("Could not read GPS. Please allow location access or enter coordinates.")
    );
  };

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-8">
        <LoadingState message="Loading case details..." />
      </div>
    );
  }
  if (isError || !c) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-8">
        <ErrorState
          message={error instanceof Error ? error.message : "Case not found."}
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  const due = getDueLabel(c.due_at, c.status);
  const currentStepIdx = STEPPER_ORDER.indexOf(
    c.status === "reopened" ? "in_progress" : c.status
  );
  const factors = c.score_breakdown?.factors || {};

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Header card */}
      <section className="bg-white border border-[#E2E8F0] rounded p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-2">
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
            <div className="text-xs text-[#64748B] flex flex-wrap gap-x-4 gap-y-1">
              <span>Category: {CATEGORY_LABEL[c.category] || c.category}</span>
              <span>Agency: {c.agency_name || "Unassigned"}</span>
              <span>Location: {c.lat.toFixed(5)}, {c.lng.toFixed(5)}</span>
              {c.address_note && <span>Landmark: {c.address_note}</span>}
            </div>
          </div>

          <div className="flex flex-col items-stretch sm:items-end gap-2 shrink-0">
            <button
              type="button"
              disabled={supportMutation.isPending || c.has_supported}
              onClick={() => supportMutation.mutate()}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded bg-[#1D4ED8] text-white text-sm font-semibold disabled:opacity-50"
            >
              <ThumbsUp className="w-4 h-4" aria-hidden="true" />
              <span>
                {c.has_supported ? "Supported" : "I face this too"} ({c.supporters_count})
              </span>
            </button>
            {supportFeedback && (
              <span className="text-xs text-[#64748B]">{supportFeedback}</span>
            )}
          </div>
        </div>

        {/* Status stepper */}
        {c.status !== "rejected" ? (
          <div className="pt-2">
            {c.status === "reopened" && (
              <div className="mb-3 p-2.5 rounded bg-red-50 border border-red-200 text-xs font-semibold text-[#B91C1C]">
                Reopened (round {c.reopen_count}) — citizen feedback indicated the danger was not fixed.
              </div>
            )}
            <ol className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {STEPPER_ORDER.map((st, idx) => {
                const done = currentStepIdx >= idx;
                return (
                  <li
                    key={st}
                    className={`p-2.5 rounded border text-xs font-medium ${
                      done
                        ? "bg-[#0B2A5B] text-white border-[#0B2A5B]"
                        : "bg-[#F8FAFC] text-[#64748B] border-[#E2E8F0]"
                    }`}
                  >
                    {idx + 1}. {STATUS_LABEL[st]}
                  </li>
                );
              })}
            </ol>
          </div>
        ) : (
          <div className="p-3 rounded bg-slate-100 border border-slate-300 text-sm text-[#1E293B]">
            <strong>Rejected:</strong> {c.reject_reason}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[#E2E8F0] text-xs">
          <div>
            <span className="text-[#64748B] block">Reported</span>
            <span className="font-medium">{formatIST(c.created_at)}</span>
          </div>
          <div>
            <span className="text-[#64748B] block">Assigned</span>
            <span className="font-medium">{formatIST(c.assigned_at)}</span>
          </div>
          <div>
            <span className="text-[#64748B] block">Deadline</span>
            <span className={`font-semibold ${due.overdue ? "text-[#B91C1C]" : ""}`}>
              {due.text} ({formatIST(c.due_at)})
            </span>
          </div>
          <div>
            <span className="text-[#64748B] block">Closed</span>
            <span className="font-medium">{formatIST(c.closed_at)}</span>
          </div>
        </div>
      </section>

      {/* Supporter confirmation on ground (within 100 m) */}
      {(c.status === "repair_submitted" || c.status === "not_enough_data") && c.has_supported && (
        <section className="bg-white border-2 border-[#1D4ED8] rounded p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#0B2A5B]">
                Supporter On-Site Confirmation
              </h2>
              <p className="text-xs text-[#64748B]">
                Because you supported this case, you can confirm if the fix worked when within 100 m (2 supporters needed).
              </p>
            </div>
            <button
              type="button"
              onClick={fillSupporterGps}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded border border-[#E2E8F0] bg-slate-50 text-sm font-medium text-[#0B2A5B]"
            >
              <Crosshair className="w-4 h-4 text-[#1D4ED8]" />
              <span>Use my GPS</span>
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <input
              type="number"
              step="0.000001"
              placeholder="Latitude"
              value={supLat}
              onChange={(e) => setSupLat(e.target.value)}
              className="min-h-[44px] px-3 rounded border border-[#E2E8F0]"
            />
            <input
              type="number"
              step="0.000001"
              placeholder="Longitude"
              value={supLng}
              onChange={(e) => setSupLng(e.target.value)}
              className="min-h-[44px] px-3 rounded border border-[#E2E8F0]"
            />
          </div>
          <textarea
            rows={2}
            placeholder="Optional comment..."
            value={supComment}
            onChange={(e) => setSupComment(e.target.value)}
            className="w-full p-2.5 rounded border border-[#E2E8F0] text-sm"
          />
          {supConfErr && (
            <p role="alert" className="text-xs font-medium text-[#B91C1C]">
              {supConfErr}
            </p>
          )}
          {supConfMsg && <p className="text-xs font-medium text-emerald-700">{supConfMsg}</p>}
          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              disabled={supporterConfirmMutation.isPending}
              onClick={() => supporterConfirmMutation.mutate("fixed")}
              className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded bg-emerald-700 text-white text-sm font-semibold"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Fixed</span>
            </button>
            <button
              type="button"
              disabled={supporterConfirmMutation.isPending}
              onClick={() => supporterConfirmMutation.mutate("not_fixed")}
              className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded bg-[#B91C1C] text-white text-sm font-semibold"
            >
              <XCircle className="w-4 h-4" />
              <span>Still not fixed</span>
            </button>
          </div>
        </section>
      )}

      <SafetyProofSummary summary={c.safety_summary} />

      {/* Score breakdown */}
      <section className="bg-white border border-[#E2E8F0] rounded p-5 sm:p-6 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="text-base font-bold text-[#0B2A5B]">Transparent Priority Score Breakdown</h2>
          <PriorityBadge band={c.priority_band} score={c.priority_score} />
        </div>
        {c.score_breakdown?.override_applied && (
          <div className="p-3 rounded bg-red-50 border border-red-200 text-xs font-semibold text-[#B91C1C]">
            Override applied: {c.score_breakdown.override_reason}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
          {Object.entries(factors).map(([key, f]) => (
            <div key={key} className="p-3 rounded border border-[#E2E8F0] bg-[#F8FAFC] space-y-1">
              <div className="text-xs font-semibold text-[#0B2A5B] capitalize">
                {key.replace(/_/g, " ")}
              </div>
              <div className="text-xs text-[#64748B]">Weight: {Math.round(f.weight * 100)}%</div>
              <div className="text-base font-bold text-[#1E293B]">
                {f.value === null ? "Not available yet" : `${f.value} / 100`}
              </div>
              {f.nearby_places && f.nearby_places.length > 0 && (
                <ul className="text-xs text-[#64748B] pt-1 space-y-0.5">
                  {f.nearby_places.map((p, i) => (
                    <li key={i}>
                      {p.name} ({p.type}, {p.distance_m} m)
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Approved Photos */}
      <section className="bg-white border border-[#E2E8F0] rounded p-5 sm:p-6 space-y-3">
        <h2 className="text-base font-bold text-[#0B2A5B]">Approved Photos</h2>
        {(c.status === "repair_submitted" || c.status === "not_enough_data") &&
          !c.approved_photos.some((p) => p.kind === "repair") && (
            <div className="p-3 rounded bg-amber-50 border border-amber-200 text-xs font-medium text-amber-900">
              Repair photo awaiting privacy review.
            </div>
          )}
        {c.approved_photos.length === 0 ? (
          <p className="text-sm text-[#64748B]">
            No approved public photos yet. Citizen photos are reviewed by an admin before public display.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {c.approved_photos.map((p) => (
              <figure key={p.id} className="border border-[#E2E8F0] rounded overflow-hidden bg-[#F8FAFC]">
                <img
                  src={p.url}
                  alt={p.kind === "repair" ? "After repair photo" : "Reported hazard photo"}
                  className="w-full h-44 object-cover"
                />
                <figcaption className="px-3 py-2 text-xs font-medium text-[#0B2A5B] flex justify-between">
                  <span>{p.kind === "repair" ? "After Repair" : "Before (Reported)"}</span>
                  <span className="text-[#64748B]">{formatIST(p.created_at)}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        )}
      </section>

      {/* Public timeline */}
      <section className="bg-white border border-[#E2E8F0] rounded p-5 sm:p-6 space-y-3">
        <h2 className="text-base font-bold text-[#0B2A5B]">Public Timeline</h2>
        {c.events.length === 0 ? (
          <p className="text-sm text-[#64748B]">No timeline events yet.</p>
        ) : (
          <ol className="space-y-3">
            {c.events.map((ev) => (
              <li key={ev.id} className="border-l-2 border-[#1D4ED8] pl-3 py-0.5 text-sm">
                <div className="text-xs text-[#64748B]">
                  {formatIST(ev.created_at)} · <span className="font-medium text-[#0B2A5B]">{ev.actor}</span>
                </div>
                <div className="text-[#1E293B]">{ev.note}</div>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
