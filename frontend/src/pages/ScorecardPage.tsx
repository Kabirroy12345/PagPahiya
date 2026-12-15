import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import { DemoBadge } from "../components/Badges";
import { ErrorState, LoadingState } from "../components/States";

export function ScorecardPage() {
  const [includeDemo, setIncludeDemo] = useState(true);
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["scorecard", includeDemo],
    queryFn: () => api.getScorecard(includeDemo),
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0B2A5B]">Public Agency Scorecard</h1>
          <p className="text-sm text-[#64748B]">
            Accountability metrics per road agency and across the ward.
          </p>
        </div>
        <label className="inline-flex items-center gap-2 text-sm font-medium min-h-[44px] cursor-pointer">
          <input
            type="checkbox"
            checked={includeDemo}
            onChange={(e) => setIncludeDemo(e.target.checked)}
            className="w-4 h-4"
          />
          <span>Include demo data</span>
        </label>
      </div>

      {isLoading ? (
        <LoadingState message="Calculating agency scorecard..." />
      ) : isError || !data ? (
        <ErrorState
          message={error instanceof Error ? error.message : "Failed to load scorecard."}
          onRetry={() => refetch()}
        />
      ) : (
        <>
          <section className="bg-white border border-[#E2E8F0] rounded p-5 space-y-3">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-[#0B2A5B]">Ward Totals</h2>
              {data.ward.demo_count > 0 && <DemoBadge />}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 text-sm">
              <div><span className="text-xs text-[#64748B] block">Open</span><strong>{data.ward.open}</strong></div>
              <div><span className="text-xs text-[#64748B] block">Overdue</span><strong className="text-[#B91C1C]">{data.ward.overdue}</strong></div>
              <div><span className="text-xs text-[#64748B] block">Median days to fix</span><strong>{data.ward.median_days_to_fix ?? "—"}</strong></div>
              <div><span className="text-xs text-[#64748B] block">Verified closed</span><strong className="text-emerald-700">{data.ward.verified_closed}</strong></div>
              <div><span className="text-xs text-[#64748B] block">Reopened</span><strong>{data.ward.reopened}</strong></div>
              <div><span className="text-xs text-[#64748B] block">Closed w/o proof</span><strong>{data.ward.closed_without_proof}</strong></div>
            </div>
          </section>

          <section className="bg-white border border-[#E2E8F0] rounded p-5 overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-xs text-[#64748B]">
                  <th className="py-2.5 pr-4">Agency</th>
                  <th className="py-2.5 pr-4">Open</th>
                  <th className="py-2.5 pr-4">Overdue</th>
                  <th className="py-2.5 pr-4">Median Fix (Days)</th>
                  <th className="py-2.5 pr-4">Verified Closed</th>
                  <th className="py-2.5 pr-4">Reopened</th>
                  <th className="py-2.5">Closed w/o Proof</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {data.agencies.map((a) => (
                  <tr key={a.agency_id}>
                    <td className="py-3 pr-4 font-semibold text-[#0B2A5B]">
                      {a.agency_name}
                      {a.demo_count > 0 && (
                        <span className="ml-2 text-[11px] font-normal text-[#64748B]">({a.demo_count} demo)</span>
                      )}
                    </td>
                    <td className="py-3 pr-4">{a.open}</td>
                    <td className="py-3 pr-4 text-[#B91C1C] font-semibold">{a.overdue}</td>
                    <td className="py-3 pr-4">{a.median_days_to_fix ?? "—"}</td>
                    <td className="py-3 pr-4 text-emerald-700 font-semibold">{a.verified_closed}</td>
                    <td className="py-3 pr-4">{a.reopened}</td>
                    <td className="py-3">{a.closed_without_proof}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </div>
  );
}
