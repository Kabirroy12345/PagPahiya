import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Search, XCircle } from "lucide-react";
import { api, ApiError } from "../api/client";
import { AwaitingBadge, PriorityBadge, StatusBadge } from "../components/Badges";
import { SafetyProofSummary } from "../components/SafetyProofSummary";
import { ErrorState, LoadingState } from "../components/States";
import { formatIST, getDueLabel } from "../lib/format";

export function TrackPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCode = searchParams.get("code") || "";
  const [inputCode, setInputCode] = useState(initialCode);
  const [activeCode, setActiveCode] = useState(initialCode);
  const [comment, setComment] = useState("");
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const queryClient = useQueryClient();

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
    onSuccess: () => {
      setConfirmError(null);
      setComment("");
      queryClient.invalidateQueries({ queryKey: ["track", activeCode] });
    },
    onError: (err) => {
      setConfirmError(err instanceof ApiError ? err.message : "Confirmation failed.");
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
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#0B2A5B]">Track Your Report</h1>
        <p className="text-sm text-[#64748B]">
          Enter your private tracking code (e.g. PP-TRK-...) to view status or confirm a repair.
        </p>
      </div>

      <form onSubmit={handleLookup} className="bg-white border border-[#E2E8F0] rounded p-4 flex flex-col sm:flex-row gap-3">
        <input
          type="text"
          aria-label="Tracking code"
          placeholder="PP-TRK-XXXXXXXX"
          value={inputCode}
          onChange={(e) => setInputCode(e.target.value)}
          className="flex-1 min-h-[44px] px-3 rounded border border-[#E2E8F0] text-sm font-mono"
        />
        <button
          type="submit"
          className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2 rounded bg-[#1D4ED8] text-white text-sm font-semibold"
        >
          <Search className="w-4 h-4" aria-hidden="true" />
          <span>Track</span>
        </button>
      </form>

      {isLoading && <LoadingState message="Looking up tracking code..." />}
      {isError && (
        <ErrorState
          message={error instanceof ApiError ? error.message : "Tracking code not found."}
        />
      )}

      {data && (
        <div className="space-y-6">
          <section className="bg-white border border-[#E2E8F0] rounded p-5 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <Link to={`/cases/${data.public_id}`} className="text-sm font-bold text-[#1D4ED8] hover:underline">
                {data.public_id}
              </Link>
              <div className="flex items-center gap-2 flex-wrap">
                <PriorityBadge band={data.priority_band} score={data.priority_score} />
                <StatusBadge status={data.status} />
                <AwaitingBadge awaiting={data.awaiting_confirmation} />
              </div>
            </div>
            <h2 className="text-lg font-bold text-[#0B2A5B]">{data.title}</h2>
            <p className="text-sm text-[#1E293B]">{data.description}</p>
            <div className="text-xs text-[#64748B] flex flex-wrap gap-4">
              <span>Agency: {data.agency_name || "Unassigned"}</span>
              <span>Due: {getDueLabel(data.due_at, data.status).text} ({formatIST(data.due_at)})</span>
              <span>Reopens: {data.reopen_count}</span>
            </div>
          </section>

          <SafetyProofSummary summary={data.safety_summary} />

          {(data.status === "repair_submitted" || data.status === "not_enough_data") && (
            <section className="bg-white border-2 border-[#1D4ED8] rounded p-5 space-y-4">
              <h3 className="text-base font-bold text-[#0B2A5B]">
                Repair Submitted — Please Confirm on the Ground
              </h3>
              <p className="text-sm text-[#64748B]">
                Compare the before and after photos. This case will only close if you confirm the danger is gone.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[#0B2A5B]">Before (Reported)</div>
                  {data.before_photos.length === 0 ? (
                    <div className="h-40 rounded border border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-center text-xs text-[#64748B]">
                      No approved before-photo
                    </div>
                  ) : (
                    data.before_photos.map((p) => (
                      <img key={p.id} src={p.url} alt="Before repair" className="w-full h-44 object-cover rounded border border-[#E2E8F0]" />
                    ))
                  )}
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[#0B2A5B]">After (Repair Submitted)</div>
                  {data.after_photos.length === 0 ? (
                    <div className="h-40 rounded border border-amber-200 bg-amber-50 flex items-center justify-center text-xs font-medium text-amber-900 px-3 text-center">
                      Repair photo awaiting privacy review
                    </div>
                  ) : (
                    data.after_photos.map((p) => (
                      <img key={p.id} src={p.url} alt="After repair" className="w-full h-44 object-cover rounded border border-[#E2E8F0]" />
                    ))
                  )}
                </div>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#1E293B]">Comment (optional)</span>
                <textarea
                  rows={2}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Describe what you observe at the spot..."
                  className="w-full p-2.5 rounded border border-[#E2E8F0] text-sm"
                />
              </label>

              {confirmError && (
                <p role="alert" className="text-xs text-[#B91C1C] font-medium">{confirmError}</p>
              )}

              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  disabled={confirmMutation.isPending}
                  onClick={() => confirmMutation.mutate("fixed")}
                  className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>Fixed</span>
                </button>
                <button
                  type="button"
                  disabled={confirmMutation.isPending}
                  onClick={() => confirmMutation.mutate("not_fixed")}
                  className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded bg-[#B91C1C] text-white text-sm font-semibold hover:bg-red-800 disabled:opacity-50"
                >
                  <XCircle className="w-4 h-4" aria-hidden="true" />
                  <span>Still not fixed</span>
                </button>
              </div>
            </section>
          )}

          <section className="bg-white border border-[#E2E8F0] rounded p-5 space-y-3">
            <h3 className="text-base font-bold text-[#0B2A5B]">Timeline</h3>
            <ol className="space-y-2.5">
              {data.events.map((ev) => (
                <li key={ev.id} className="border-l-2 border-[#1D4ED8] pl-3 text-sm">
                  <div className="text-xs text-[#64748B]">
                    {formatIST(ev.created_at)} · {ev.actor}
                  </div>
                  <div>{ev.note}</div>
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}
    </div>
  );
}
