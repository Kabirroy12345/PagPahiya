import { CheckCircle2, ShieldAlert, ShieldCheck } from "lucide-react";
import type { PublicSafetySummary } from "../types";
import { TextureCard } from "./ui/TextureCard";

export function SafetyProofSummary({ summary }: { summary?: PublicSafetySummary | null }) {
  if (!summary) return null;

  const verdictLabel: Record<string, string> = {
    awaiting_review: "Awaiting human review",
    passed: "Passed (danger reduced)",
    still_risky: "Still risky",
    not_enough_data: "Not enough data",
    closed_without_proof: "Closed without safety proof",
  };

  const accent =
    summary.verdict === "passed"
      ? "emerald"
      : summary.verdict === "still_risky"
        ? "crimson"
        : "amber";

  const beforeRate = summary.before_rate_per_100 ?? null;
  const afterRate = summary.after_rate_per_100 ?? null;
  const maxRate = Math.max(1, beforeRate ?? 0, afterRate ?? 0);

  return (
    <TextureCard accent={accent} beam={summary.verdict === "passed" || summary.verdict === "still_risky"} innerClassName="p-5 sm:p-6 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          {summary.verdict === "passed" ? (
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
          ) : (
            <ShieldAlert className="w-5 h-5 text-amber-600" />
          )}
          <h2 className="text-base font-extrabold text-[#07122b]">Proof of Safety</h2>
        </div>
        {summary.verdict && (
          <span
            className={`px-3 py-1 rounded-full border text-xs font-bold ${
              summary.verdict === "passed"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : summary.verdict === "still_risky"
                  ? "bg-red-50 border-red-200 text-[#B91C1C]"
                  : "bg-amber-50 border-amber-200 text-amber-800"
            }`}
          >
            {verdictLabel[summary.verdict] || summary.verdict}
          </span>
        )}
      </div>

      {summary.closed_without_proof_reason && (
        <div className="p-3 rounded-xl bg-slate-100 border border-slate-300 text-sm text-slate-800">
          <strong>Closed without safety proof:</strong> {summary.closed_without_proof_reason}
        </div>
      )}

      {summary.requires_safety_proof && summary.verdict !== "closed_without_proof" && (
        <div className="text-xs text-slate-600 flex flex-wrap gap-4">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2
              className={`w-3.5 h-3.5 ${summary.citizen_confirmed ? "text-emerald-600" : "text-slate-400"}`}
            />
            Citizen confirmation:{" "}
            <strong className={summary.citizen_confirmed ? "text-emerald-700" : "text-[#07122b]"}>
              {summary.citizen_confirmed ? "Received" : "Missing"}
            </strong>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2
              className={`w-3.5 h-3.5 ${summary.verdict === "passed" ? "text-emerald-600" : "text-slate-400"}`}
            />
            Safety proof:{" "}
            <strong className={summary.verdict === "passed" ? "text-emerald-700" : "text-[#07122b]"}>
              {summary.verdict === "passed" ? "Passed" : "Not passed yet"}
            </strong>
          </span>
        </div>
      )}

      {(summary.before_crossings !== null && summary.before_crossings !== undefined) ||
      (summary.after_crossings !== null && summary.after_crossings !== undefined) ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/80 space-y-1.5">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Before Repair
              </div>
              <div>
                Walker crossings: <strong className="tabular-nums">{summary.before_crossings ?? "—"}</strong>
              </div>
              <div>
                Confirmed near-misses: <strong className="tabular-nums">{summary.before_near_misses ?? "—"}</strong>
              </div>
              <div>
                Rate per 100 crossings:{" "}
                <strong className="font-mono text-[#07122b]">
                  {beforeRate !== null ? beforeRate : "—"}
                </strong>
              </div>
            </div>
            <div className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/80 space-y-1.5">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                After Repair
              </div>
              <div>
                Walker crossings: <strong className="tabular-nums">{summary.after_crossings ?? "—"}</strong>
              </div>
              <div>
                Confirmed near-misses: <strong className="tabular-nums">{summary.after_near_misses ?? "—"}</strong>
              </div>
              <div>
                Rate per 100 crossings:{" "}
                <strong className="font-mono text-[#07122b]">
                  {afterRate !== null ? afterRate : "—"}
                </strong>
              </div>
            </div>
          </div>

          {/* Visual Before vs After Near-Miss Rate Bar */}
          {beforeRate !== null && afterRate !== null && (
            <div className="p-4 rounded-xl bg-slate-950 text-white space-y-2.5 border border-slate-800">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono uppercase tracking-wider text-slate-400">
                  Measured Near-Miss Rate (PET &le; 1.5 s)
                </span>
                {summary.reduction_pct !== null && summary.reduction_pct !== undefined && (
                  <span
                    className={`font-mono font-bold ${
                      summary.reduction_pct >= 30 ? "text-emerald-400" : "text-red-400"
                    }`}
                  >
                    {summary.reduction_pct >= 0 ? `-${summary.reduction_pct}%` : `+${Math.abs(summary.reduction_pct)}%`} (target &ge; 30% drop)
                  </span>
                )}
              </div>
              <div className="space-y-1.5 text-xs">
                <div className="flex items-center gap-3">
                  <span className="w-12 text-slate-400">Before</span>
                  <div className="flex-1 h-2.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-400"
                      style={{ width: `${Math.round((beforeRate / maxRate) * 100)}%` }}
                    />
                  </div>
                  <span className="w-10 text-right font-mono">{beforeRate}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="w-12 text-slate-400">After</span>
                  <div className="flex-1 h-2.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        (summary.reduction_pct ?? 0) >= 30 ? "bg-emerald-400" : "bg-red-400"
                      }`}
                      style={{ width: `${Math.round((afterRate / maxRate) * 100)}%` }}
                    />
                  </div>
                  <span className="w-10 text-right font-mono">{afterRate}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <p className="text-sm text-slate-500">
          Before/after video counts are not available yet.
        </p>
      )}

      {summary.reduction_pct !== null && summary.reduction_pct !== undefined && (
        <p className="text-sm font-bold text-[#07122b]">
          Measured change in near-miss rate: {summary.reduction_pct}% reduction.
        </p>
      )}
      <p className="text-xs text-slate-500">{summary.disclaimer}</p>
    </TextureCard>
  );
}
