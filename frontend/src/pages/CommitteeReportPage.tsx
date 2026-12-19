import { Navigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Printer } from "lucide-react";
import { api } from "../api/client";
import { PriorityBadge, StatusBadge } from "../components/Badges";
import { ErrorState, LoadingState } from "../components/States";
import { getStaffToken } from "../lib/device";
import { formatIST, getDueLabel } from "../lib/format";
import { LiquidGlassPanel } from "../components/ui/WatermelonControls";
import { TextureCard } from "../components/ui/TextureCard";
import { LiquidMetalButton } from "../components/ui/LiquidMetal";
import { PageHeading, VerifiedSafeShieldSign } from "../components/ui/RoadSafetySymbols";

export function CommitteeReportPage() {
  const token = getStaffToken();
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["committee-report"],
    queryFn: api.getCommitteeReport,
    enabled: Boolean(token),
  });

  if (!token) return <Navigate to="/staff/login" replace />;
  if (isLoading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-8">
        <LoadingState message="Generating monthly committee report..." />
      </div>
    );
  }
  if (isError || !data) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-8">
        <ErrorState message={error instanceof Error ? error.message : "Failed to load report."} />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <LiquidGlassPanel>
        <PageHeading
          eyebrow="OFFICIAL STATUTORY BRIEFING"
          title="Monthly Road Safety Committee Report"
          subtitle={`Scope: ${data.scope} · Generated: ${formatIST(data.generated_at)}`}
          symbol={<VerifiedSafeShieldSign className="w-8 h-8" />}
          actions={
            <div className="print:hidden">
              <LiquidMetalButton type="button" variant="cobalt" size="md" onClick={() => window.print()}>
                <Printer className="w-4 h-4" />
                <span>Print Report</span>
              </LiquidMetalButton>
            </div>
          }
        />
      </LiquidGlassPanel>

      <TextureCard accent="crimson" spotlight={false} innerClassName="p-0 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200/80 bg-red-50/50 flex items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#B91C1C]">
            Overdue Cases ({data.overdue_cases.length})
          </h2>
          <span className="text-xs text-slate-500">Past agency SLA deadline</span>
        </div>
        {data.overdue_cases.length === 0 ? (
          <p className="p-5 text-sm text-slate-600">No overdue cases.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200/80 text-[11px] uppercase tracking-wider text-slate-500 bg-white">
                  <th className="py-3 px-5">Case</th>
                  <th className="py-3 px-4">Agency</th>
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-5 text-right">Overdue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 bg-white/90">
                {data.overdue_cases.map((c) => (
                  <tr key={c.id} className="hover:bg-red-50/30 transition-colors">
                    <td className="py-3.5 px-5">
                      <span className="font-mono text-xs font-bold text-[#07122b] mr-2">{c.public_id}</span>
                      <span className="font-medium text-slate-800">{c.title}</span>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-medium text-slate-600 whitespace-nowrap">
                      {c.agency_name || "Unassigned"}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <PriorityBadge band={c.priority_band} score={c.priority_score} />
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="py-3.5 px-5 text-right text-xs font-bold text-[#B91C1C] whitespace-nowrap">
                      {getDueLabel(c.due_at, c.status).text}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </TextureCard>

      <TextureCard accent="cobalt" spotlight={false} innerClassName="p-5 sm:p-6 space-y-3">
        <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#07122b]">
          High-Priority Pedestrian Cases ({data.high_priority_pedestrian_cases.length})
        </h2>
        {data.high_priority_pedestrian_cases.length === 0 ? (
          <p className="text-sm text-slate-600">No high-priority pedestrian cases open.</p>
        ) : (
          <ul className="space-y-2.5 text-sm">
            {data.high_priority_pedestrian_cases.map((c) => (
              <li
                key={c.id}
                className="p-3.5 rounded-xl border border-slate-200/90 bg-slate-50/80 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <strong className="font-mono text-xs text-[#07122b] mr-2">{c.public_id}</strong>
                  <span className="font-medium text-slate-800">{c.title}</span>
                  <span className="text-xs text-slate-500 ml-2">({c.agency_name || "Unassigned"})</span>
                </div>
                <StatusBadge status={c.status} />
              </li>
            ))}
          </ul>
        )}
      </TextureCard>
    </div>
  );
}
