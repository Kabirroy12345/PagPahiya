import type { PublicSafetySummary } from "../types";

export function SafetyProofSummary({ summary }: { summary?: PublicSafetySummary | null }) {
  if (!summary) return null;

  const verdictLabel: Record<string, string> = {
    awaiting_review: "Awaiting human review",
    passed: "Passed (danger reduced)",
    still_risky: "Still risky",
    not_enough_data: "Not enough data",
    closed_without_proof: "Closed without safety proof",
  };

  return (
    <section className="bg-white border border-[#E2E8F0] rounded p-5 sm:p-6 space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2 className="text-base font-bold text-[#0B2A5B]">Proof of Safety</h2>
        {summary.verdict && (
          <span className="px-2.5 py-1 rounded border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#0B2A5B]">
            {verdictLabel[summary.verdict] || summary.verdict}
          </span>
        )}
      </div>

      {summary.closed_without_proof_reason && (
        <div className="p-3 rounded bg-slate-100 border border-slate-300 text-sm text-[#1E293B]">
          <strong>Closed without safety proof:</strong> {summary.closed_without_proof_reason}
        </div>
      )}

      {summary.requires_safety_proof && summary.verdict !== "closed_without_proof" && (
        <div className="text-xs text-[#64748B] flex flex-wrap gap-4">
          <span>
            Citizen confirmation:{" "}
            <strong className={summary.citizen_confirmed ? "text-emerald-700" : "text-[#0B2A5B]"}>
              {summary.citizen_confirmed ? "Received" : "Missing"}
            </strong>
          </span>
          <span>
            Safety proof:{" "}
            <strong className={summary.verdict === "passed" ? "text-emerald-700" : "text-[#0B2A5B]"}>
              {summary.verdict === "passed" ? "Passed" : "Not passed yet"}
            </strong>
          </span>
        </div>
      )}

      {(summary.before_crossings !== null && summary.before_crossings !== undefined) ||
      (summary.after_crossings !== null && summary.after_crossings !== undefined) ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div className="p-3 rounded border border-[#E2E8F0] bg-[#F8FAFC] space-y-1">
            <div className="text-xs font-semibold text-[#0B2A5B]">Before Repair</div>
            <div>Walker crossings: <strong>{summary.before_crossings ?? "—"}</strong></div>
            <div>Confirmed near-misses: <strong>{summary.before_near_misses ?? "—"}</strong></div>
            <div>
              Rate per 100 crossings:{" "}
              <strong>{summary.before_rate_per_100 !== null && summary.before_rate_per_100 !== undefined ? summary.before_rate_per_100 : "—"}</strong>
            </div>
          </div>
          <div className="p-3 rounded border border-[#E2E8F0] bg-[#F8FAFC] space-y-1">
            <div className="text-xs font-semibold text-[#0B2A5B]">After Repair</div>
            <div>Walker crossings: <strong>{summary.after_crossings ?? "—"}</strong></div>
            <div>Confirmed near-misses: <strong>{summary.after_near_misses ?? "—"}</strong></div>
            <div>
              Rate per 100 crossings:{" "}
              <strong>{summary.after_rate_per_100 !== null && summary.after_rate_per_100 !== undefined ? summary.after_rate_per_100 : "—"}</strong>
            </div>
          </div>
        </div>
      ) : (
        <p className="text-sm text-[#64748B]">
          Before/after video counts are not available yet.
        </p>
      )}

      {summary.reduction_pct !== null && summary.reduction_pct !== undefined && (
        <p className="text-sm font-medium text-[#0B2A5B]">
          Measured change in near-miss rate: {summary.reduction_pct}% reduction.
        </p>
      )}
      <p className="text-xs text-[#64748B]">{summary.disclaimer}</p>
    </section>
  );
}
