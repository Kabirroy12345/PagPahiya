import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Search, XCircle } from "lucide-react";
import { api, ApiError } from "../api/client";
import { AwaitingBadge, PriorityBadge, StatusBadge } from "../components/Badges";
import { SafetyProofSummary } from "../components/SafetyProofSummary";
import { ErrorState, LoadingState } from "../components/States";
import { formatIST, getDueLabel } from "../lib/format";
import { LiquidGlassPanel } from "../components/ui/WatermelonControls";
import { TextureCard } from "../components/ui/TextureCard";
import { LiquidMetalButton } from "../components/ui/LiquidMetal";
import { PageHeading, VerifiedSafeShieldSign } from "../components/ui/RoadSafetySymbols";
import { useToast } from "../components/ui/Toast";
import { celebrateSafety } from "../lib/utils";

export function TrackPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCode = searchParams.get("code") || "";
  const [inputCode, setInputCode] = useState(initialCode);
  const [activeCode, setActiveCode] = useState(initialCode);
  const [comment, setComment] = useState("");
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  useEffect(() => {
    const q = searchParams.get("code") || "";
    if (q && q !== activeCode) {
      setInputCode(q);
      setActiveCode(q);
    }
  }, [searchParams, activeCode]);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["track", activeCode],
    queryFn: () => api.trackByCode(activeCode),
    enabled: Boolean(activeCode),
    retry: false,
  });

  const confirmMutation = useMutation({
    mutationFn: (verdict: "fixed" | "not_fixed") => {
      if (!data) throw new Error("No case loaded");
      return api.confirmRepair(data.public_id, {
        verdict,
        comment,
        tracking_code: activeCode,
      });
    },
    onSuccess: (updated, verdict) => {
      setConfirmError(null);
      setComment("");
      queryClient.invalidateQueries({ queryKey: ["track", activeCode] });
      if (updated.status === "verified_closed") {
        toast("Repair verified! Case is now safely closed.", "success");
        celebrateSafety("VERIFIED SAFE!");
      } else if (verdict === "fixed") {
        toast("Citizen confirmation recorded.", "success");
      } else {
        toast("Case reopened — agency notified that hazard persists.", "info");
      }
    },
    onError: (err) => {
      const msg = err instanceof ApiError ? err.message : "Confirmation failed.";
      setConfirmError(msg);
      toast(msg, "error");
    },
  });

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = inputCode.trim();
    if (!cleaned) return;
    setActiveCode(cleaned);
    setSearchParams({ code: cleaned });
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <LiquidGlassPanel className="space-y-4">
        <PageHeading
          eyebrow="PRIVATE CITIZEN VERIFICATION"
          title="Track Your Report"
          subtitle="Enter your private tracking code (e.g. PP-TRK-...) to inspect live status or confirm a repair."
          symbol={<VerifiedSafeShieldSign className="w-8 h-8" />}
        />

        <form onSubmit={handleLookup} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            aria-label="Tracking code"
            placeholder="PP-TRK-XXXXXXXX"
            value={inputCode}
            onChange={(e) => setInputCode(e.target.value)}
            className="flex-1 min-h-[46px] px-4 rounded-xl border border-slate-200 bg-white text-sm font-mono font-semibold shadow-sm"
          />
          <LiquidMetalButton type="submit" variant="cobalt" size="md">
            <Search className="w-4 h-4" aria-hidden="true" />
            <span>Track</span>
          </LiquidMetalButton>
        </form>
      </LiquidGlassPanel>

      {isLoading && <LoadingState message="Looking up tracking code..." />}
      {isError && (
        <ErrorState
          message={error instanceof ApiError ? error.message : "Tracking code not found."}
        />
      )}

      {data && (
        <div className="space-y-6">
          <TextureCard accent="cobalt" beam innerClassName="p-5 sm:p-6 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <Link
                to={`/cases/${data.public_id}`}
                className="font-mono text-sm font-bold text-[#1D4ED8] hover:underline"
              >
                {data.public_id}
              </Link>
              <div className="flex items-center gap-2 flex-wrap">
                <PriorityBadge band={data.priority_band} score={data.priority_score} />
                <StatusBadge status={data.status} />
                <AwaitingBadge awaiting={data.awaiting_confirmation} />
              </div>
            </div>
            <h2 className="text-xl font-extrabold text-[#07122b]">{data.title}</h2>
            <p className="text-sm text-slate-700 leading-relaxed">{data.description}</p>
            <div className="text-xs text-slate-500 flex flex-wrap gap-4 pt-2 border-t border-slate-200/70">
              <span>Agency: <strong className="text-slate-700">{data.agency_name || "Unassigned"}</strong></span>
              <span>Due: {getDueLabel(data.due_at, data.status).text} ({formatIST(data.due_at)})</span>
              <span>Reopens: {data.reopen_count}</span>
            </div>
          </TextureCard>

          <SafetyProofSummary summary={data.safety_summary} />

          {(data.status === "repair_submitted" || data.status === "not_enough_data") && (
            <TextureCard accent="amber" beam innerClassName="p-5 sm:p-6 space-y-4">
              <h3 className="text-base font-extrabold text-[#07122b]">
                Repair Submitted — Please Confirm on the Ground
              </h3>
              <p className="text-sm text-slate-600">
                Compare the before and after photos. This case closes only when you confirm the danger is gone.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Before (Reported)
                  </div>
                  {data.before_photos.length === 0 ? (
                    <div className="h-44 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center text-xs text-slate-500">
                      No approved before-photo
                    </div>
                  ) : (
                    data.before_photos.map((p) => (
                      <img
                        key={p.id}
                        src={p.url}
                        alt="Before repair"
                        className="w-full h-44 object-cover rounded-xl border border-slate-200 shadow-sm"
                      />
                    ))
                  )}
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    After (Repair Submitted)
                  </div>
                  {data.after_photos.length === 0 ? (
                    <div className="h-44 rounded-xl border border-amber-200 bg-amber-50 flex items-center justify-center text-xs font-semibold text-amber-900 px-3 text-center">
                      Repair photo awaiting privacy review
                    </div>
                  ) : (
                    data.after_photos.map((p) => (
                      <img
                        key={p.id}
                        src={p.url}
                        alt="After repair"
                        className="w-full h-44 object-cover rounded-xl border border-slate-200 shadow-sm"
                      />
                    ))
                  )}
                </div>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Comment (optional)
                </span>
                <textarea
                  rows={2}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Describe what you observe at the spot..."
                  className="w-full p-3 rounded-xl border border-slate-200 bg-white text-sm shadow-sm"
                />
              </label>

              {confirmError && (
                <p role="alert" className="text-xs text-[#B91C1C] font-semibold">
                  {confirmError}
                </p>
              )}

              <div className="flex flex-col sm:flex-row gap-3">
                <LiquidMetalButton
                  variant="emerald"
                  size="md"
                  disabled={confirmMutation.isPending}
                  onClick={() => confirmMutation.mutate("fixed")}
                  className="flex-1"
                >
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>Fixed</span>
                </LiquidMetalButton>
                <button
                  type="button"
                  disabled={confirmMutation.isPending}
                  onClick={() => confirmMutation.mutate("not_fixed")}
                  className="min-h-[46px] flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#B91C1C] hover:bg-red-800 text-white text-sm font-bold disabled:opacity-50 transition-colors"
                >
                  <XCircle className="w-4 h-4" aria-hidden="true" />
                  <span>Still not fixed</span>
                </button>
              </div>
            </TextureCard>
          )}

          <TextureCard spotlight={false} innerClassName="p-5 sm:p-6 space-y-3">
            <h3 className="text-base font-extrabold text-[#07122b]">Timeline</h3>
            <ol className="space-y-3">
              {data.events.map((ev) => (
                <li key={ev.id} className="border-l-2 border-[#1D4ED8] pl-3.5 text-sm">
                  <div className="text-xs text-slate-500 font-medium">
                    {formatIST(ev.created_at)} · <span className="font-mono">{ev.actor}</span>
                  </div>
                  <div className="text-slate-800 mt-0.5">{ev.note}</div>
                </li>
              ))}
            </ol>
          </TextureCard>
        </div>
      )}
    </div>
  );
}
