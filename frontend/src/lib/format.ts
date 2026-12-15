import { CaseStatus, PriorityBand } from "../types";

export function formatIST(iso?: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso.endsWith("Z") || iso.includes("+") ? iso : `${iso}Z`);
  if (Number.isNaN(date.getTime())) return iso;
  return (
    new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(date) + " IST"
  );
}

export function getDueLabel(dueIso?: string | null, status?: CaseStatus): { text: string; overdue: boolean } {
  if (!dueIso || status === "verified_closed" || status === "rejected") {
    return { text: "—", overdue: false };
  }
  const due = new Date(dueIso.endsWith("Z") || dueIso.includes("+") ? dueIso : `${dueIso}Z`);
  const now = new Date();
  const diffMs = due.getTime() - now.getTime();
  const diffDays = Math.ceil(Math.abs(diffMs) / (1000 * 60 * 60 * 24));
  if (diffMs < 0) {
    return { text: `${diffDays}d overdue`, overdue: true };
  }
  if (diffDays === 0) {
    return { text: "Due today", overdue: false };
  }
  return { text: `${diffDays}d left`, overdue: false };
}

export const CATEGORY_LABEL: Record<string, string> = {
  unsafe_junction: "Unsafe Junction",
  missing_crossing: "Missing Crossing",
  obstruction_into_traffic: "Obstruction Into Traffic",
  blocked_footpath: "Blocked Footpath",
  poor_lighting: "Poor Lighting",
  faded_crossing: "Faded Crossing",
  pothole: "Pothole",
  damaged_footpath: "Damaged Footpath",
  other: "Other Danger",
};

export const STATUS_LABEL: Record<string, string> = {
  reported: "Reported",
  assigned: "Assigned",
  in_progress: "In Progress",
  repair_submitted: "Repair Submitted",
  repaired_still_risky: "Repaired (Still Risky)",
  not_enough_data: "Not Enough Data",
  verified_closed: "Verified Closed",
  reopened: "Reopened",
  rejected: "Rejected",
};

export const BAND_STYLE: Record<PriorityBand, { bg: string; text: string; border: string; marker: string; label: string; shape: string }> = {
  high: {
    bg: "bg-red-50",
    text: "text-[#B91C1C]",
    border: "border-red-200",
    marker: "#B91C1C",
    label: "High",
    shape: "▲",
  },
  medium: {
    bg: "bg-amber-50",
    text: "text-amber-800",
    border: "border-amber-200",
    marker: "#B45309",
    label: "Medium",
    shape: "◆",
  },
  low: {
    bg: "bg-slate-100",
    text: "text-slate-700",
    border: "border-slate-300",
    marker: "#334155",
    label: "Low",
    shape: "●",
  },
};
