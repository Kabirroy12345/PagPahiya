import { Navigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Printer } from "lucide-react";
import { api } from "../api/client";
import { PriorityBadge, StatusBadge } from "../components/Badges";
import { ErrorState, LoadingState } from "../components/States";
import { getStaffToken } from "../lib/device";
import { formatIST, getDueLabel } from "../lib/format";

export function CommitteeReportPage() {
  const token = getStaffToken();
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["committee-report"],
    queryFn: api.getCommitteeReport,
    enabled: Boolean(token),
  });

  if (!token) return <Navigate to="/staff/login" replace />;
  if (isLoading) return <div className="max-w-5xl mx-auto px-4 py-8"><LoadingState message="Generating monthly committee report..." /></div>;
  if (isError || !data) return <div className="max-w-5xl mx-auto px-4 py-8"><ErrorState message={error instanceof Error ? error.message : "Failed to load report."} /></div>;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0B2A5B]">Monthly Road Safety Committee Report</h1>
          <p className="text-xs text-[#64748B]">
            Scope: {data.scope} · Generated: {formatIST(data.generated_at)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded bg-[#0B2A5B] text-white text-sm font-semibold print:hidden"
        >
          <Printer className="w-4 h-4" />
          <span>Print Report</span>
        </button>
      </div>

      <section className="bg-white border border-[#E2E8F0] rounded p-5 space-y-3">
        <h2 className="text-base font-bold text-[#B91C1C]">Overdue Cases ({data.overdue_cases.length})</h2>
        {data.overdue_cases.length === 0 ? (
          <p className="text-sm text-[#64748B]">No overdue cases.</p>
        ) : (
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-xs text-[#64748B]">
                <th className="py-2 pr-3">Case</th>
                <th className="py-2 pr-3">Agency</th>
                <th className="py-2 pr-3">Priority</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2">Overdue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {data.overdue_cases.map((c) => (
                <tr key={c.id}>
                  <td className="py-2.5 pr-3"><strong>{c.public_id}</strong> — {c.title}</td>
                  <td className="py-2.5 pr-3 text-xs">{c.agency_name || "Unassigned"}</td>
                  <td className="py-2.5 pr-3"><PriorityBadge band={c.priority_band} score={c.priority_score} /></td>
                  <td className="py-2.5 pr-3"><StatusBadge status={c.status} /></td>
                  <td className="py-2.5 text-xs font-semibold text-[#B91C1C]">{getDueLabel(c.due_at, c.status).text}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="bg-white border border-[#E2E8F0] rounded p-5 space-y-3">
        <h2 className="text-base font-bold text-[#0B2A5B]">
          High-Priority Pedestrian Cases ({data.high_priority_pedestrian_cases.length})
        </h2>
        {data.high_priority_pedestrian_cases.length === 0 ? (
          <p className="text-sm text-[#64748B]">No high-priority pedestrian cases open.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {data.high_priority_pedestrian_cases.map((c) => (
              <li key={c.id} className="p-3 rounded border border-[#E2E8F0] flex items-center justify-between gap-2">
                <span><strong>{c.public_id}</strong> — {c.title} ({c.agency_name || "Unassigned"})</span>
                <StatusBadge status={c.status} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
