import { BAND_STYLE, STATUS_LABEL } from "../lib/format";
import type { CaseStatus, PriorityBand } from "../types";

export function PriorityBadge({ band, score }: { band: PriorityBand; score?: number }) {
  const s = BAND_STYLE[band] || BAND_STYLE.low;
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-xs font-semibold ${s.bg} ${s.text} ${s.border}`}
    >
      <span aria-hidden="true">{s.shape}</span>
      <span>{s.label}</span>
      {score !== undefined && <span className="font-normal">({Math.round(score)})</span>}
    </span>
  );
}

export function StatusBadge({ status }: { status: CaseStatus }) {
  const styles: Record<string, string> = {
    reported: "bg-slate-100 text-slate-700 border-slate-300",
    assigned: "bg-blue-50 text-[#1D4ED8] border-blue-200",
    in_progress: "bg-indigo-50 text-indigo-800 border-indigo-200",
    repair_submitted: "bg-amber-50 text-amber-800 border-amber-200",
    repaired_still_risky: "bg-red-50 text-[#B91C1C] border-red-200",
    not_enough_data: "bg-amber-50 text-amber-800 border-amber-200",
    verified_closed: "bg-emerald-50 text-emerald-800 border-emerald-200",
    reopened: "bg-red-50 text-[#B91C1C] border-red-200",
    rejected: "bg-slate-100 text-slate-500 border-slate-300",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded border text-xs font-medium ${
        styles[status] || styles.reported
      }`}
    >
      {STATUS_LABEL[status] || status}
    </span>
  );
}

export function DemoBadge() {
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded border border-slate-300 bg-slate-100 text-[#64748B] text-xs font-medium">
      Demo data
    </span>
  );
}

export function EscalationBadge({ level }: { level: number }) {
  if (!level || level <= 0) return null;
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded border border-red-200 bg-red-50 text-[#B91C1C] text-xs font-semibold">
      Escalated L{level}
    </span>
  );
}

export function AwaitingBadge({ awaiting }: { awaiting: boolean }) {
  if (!awaiting) return null;
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded border border-amber-200 bg-amber-50 text-amber-800 text-xs font-medium">
      Awaiting confirmation
    </span>
  );
}
