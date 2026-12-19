import { BAND_STYLE, STATUS_LABEL } from "../lib/format";
import type { CaseStatus, PriorityBand } from "../types";

export function PriorityBadge({ band, score }: { band: PriorityBand; score?: number }) {
  const s = BAND_STYLE[band] || BAND_STYLE.low;
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-bold tracking-tight whitespace-nowrap shadow-[inset_0_1px_0_rgba(255,255,255,0.7)] ${s.bg} ${s.text} ${s.border}`}
    >
      <span aria-hidden="true">{s.shape}</span>
      <span>{s.label}</span>
      {score !== undefined && (
        <span className="font-mono font-semibold opacity-85">{Math.round(score)}</span>
      )}
    </span>
  );
}

export function StatusBadge({ status }: { status: CaseStatus }) {
  const styles: Record<string, { pill: string; dot: string }> = {
    reported: { pill: "bg-slate-100 text-slate-700 border-slate-300/80", dot: "bg-slate-400" },
    assigned: { pill: "bg-blue-50 text-[#1D4ED8] border-blue-200/90", dot: "bg-blue-500" },
    in_progress: { pill: "bg-indigo-50 text-indigo-800 border-indigo-200/90", dot: "bg-indigo-500 animate-pulse" },
    repair_submitted: { pill: "bg-amber-50 text-amber-800 border-amber-200/90", dot: "bg-amber-500" },
    repaired_still_risky: { pill: "bg-red-50 text-[#B91C1C] border-red-200/90", dot: "bg-red-500 animate-pulse" },
    not_enough_data: { pill: "bg-amber-50 text-amber-800 border-amber-200/90", dot: "bg-amber-500" },
    verified_closed: { pill: "bg-emerald-50 text-emerald-800 border-emerald-200/90", dot: "bg-emerald-500" },
    reopened: { pill: "bg-red-50 text-[#B91C1C] border-red-200/90", dot: "bg-red-500" },
    rejected: { pill: "bg-slate-100 text-slate-500 border-slate-300/80", dot: "bg-slate-400" },
  };
  const st = styles[status] || styles.reported;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold whitespace-nowrap ${st.pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} aria-hidden="true" />
      <span>{STATUS_LABEL[status] || status}</span>
    </span>
  );
}

export function DemoBadge() {
  return (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full border border-slate-300/80 bg-slate-100/90 text-slate-600 text-[11px] font-semibold whitespace-nowrap">
      Demo data
    </span>
  );
}

export function EscalationBadge({ level }: { level: number }) {
  if (!level || level <= 0) return null;
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-red-300/90 bg-red-50 text-[#B91C1C] text-[11px] font-bold whitespace-nowrap">
      <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-ping" aria-hidden="true" />
      <span>Escalated L{level}</span>
    </span>
  );
}

export function AwaitingBadge({ awaiting }: { awaiting: boolean }) {
  if (!awaiting) return null;
  return (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full border border-amber-300/90 bg-amber-50 text-amber-800 text-[11px] font-semibold whitespace-nowrap">
      Awaiting confirmation
    </span>
  );
}
