import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BarChart3, CheckCircle2, PartyPopper, ShieldCheck } from "lucide-react";
import { api } from "../api/client";
import { DemoBadge } from "../components/Badges";
import { ErrorState, LoadingState } from "../components/States";
import { AnimatedNumber, TextureCard } from "../components/ui/TextureCard";
import { LiquidGlassPanel, SpringSwitch } from "../components/ui/WatermelonControls";
import { PageHeading, VerifiedSafeShieldSign } from "../components/ui/RoadSafetySymbols";
import { useI18n } from "../lib/i18n";
import { celebrateSafety } from "../lib/utils";

export function ScorecardPage() {
  const { t } = useI18n();
  const [includeDemo, setIncludeDemo] = useState(true);
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["scorecard", includeDemo],
    queryFn: () => api.getScorecard(includeDemo),
  });

  const maxAgencyTotal = data
    ? Math.max(1, ...data.agencies.map((a) => a.open + a.verified_closed))
    : 1;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <LiquidGlassPanel>
        <PageHeading
          eyebrow="CIVIC ACCOUNTABILITY LEDGER"
          title={t("scorecard.title")}
          subtitle="Transparent performance metrics per road agency and across the ward — zero blind closures."
          symbol={<VerifiedSafeShieldSign className="w-8 h-8" />}
          actions={
            <SpringSwitch
              checked={includeDemo}
              onChange={setIncludeDemo}
              label="Include demo data"
              description="Show seeded ward agencies"
            />
          }
        />
      </LiquidGlassPanel>

      {isLoading ? (
        <LoadingState message="Calculating agency scorecard..." />
      ) : isError || !data ? (
        <ErrorState
          message={error instanceof Error ? error.message : "Failed to load scorecard."}
          onRetry={() => refetch()}
        />
      ) : (
        <>
          {/* Ward Totals KPI Bento */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg font-extrabold text-[#07122b]">Ward Totals</h2>
                {data.ward.demo_count > 0 && <DemoBadge />}
              </div>
              <button
                type="button"
                onClick={() => celebrateSafety(`${data.ward.verified_closed} PROVEN!`)}
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3.5 py-1.5 text-xs font-bold text-emerald-800 transition-colors shadow-sm"
              >
                <PartyPopper className="w-3.5 h-3.5 text-emerald-600" />
                <span>Celebrate Verified Fixes</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
              <TextureCard accent="cobalt" innerClassName="p-4">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block">
                  Open
                </span>
                <div className="text-2xl font-extrabold text-[#07122b] mt-1">
                  <AnimatedNumber value={data.ward.open} />
                </div>
              </TextureCard>

              <TextureCard accent="crimson" beam={data.ward.overdue > 0} innerClassName="p-4">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-red-700 block">
                  Overdue
                </span>
                <div className="text-2xl font-extrabold text-[#B91C1C] mt-1">
                  <AnimatedNumber value={data.ward.overdue} />
                </div>
              </TextureCard>

              <TextureCard accent="amber" innerClassName="p-4">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block">
                  Median Days
                </span>
                <div className="text-2xl font-extrabold text-[#07122b] mt-1">
                  {data.ward.median_days_to_fix !== null && data.ward.median_days_to_fix !== undefined ? (
                    <AnimatedNumber value={data.ward.median_days_to_fix} decimals={1} />
                  ) : (
                    "—"
                  )}
                </div>
              </TextureCard>

              <TextureCard accent="emerald" beam innerClassName="p-4">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 block">
                  Verified Closed
                </span>
                <div className="text-2xl font-extrabold text-emerald-700 mt-1 flex items-center gap-1.5">
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  <AnimatedNumber value={data.ward.verified_closed} />
                </div>
              </TextureCard>

              <TextureCard accent="amber" innerClassName="p-4">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block">
                  Reopened
                </span>
                <div className="text-2xl font-extrabold text-amber-700 mt-1">
                  <AnimatedNumber value={data.ward.reopened} />
                </div>
              </TextureCard>

              <TextureCard accent="emerald" innerClassName="p-4">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block">
                  Closed w/o Proof
                </span>
                <div className="text-2xl font-extrabold text-[#07122b] mt-1 flex items-center gap-1.5">
                  <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
                  <AnimatedNumber value={data.ward.closed_without_proof} />
                </div>
              </TextureCard>
            </div>
          </section>

          {/* Visual Agency Backlog vs Verified Comparison Chart */}
          <TextureCard spotlight={false} innerClassName="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#1D4ED8]" />
                <h2 className="text-sm font-bold text-[#07122b] uppercase tracking-wider">
                  Agency Workload &amp; SLA Visual Comparison
                </h2>
              </div>
              <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Verified
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-blue-500" /> Open (On-Time)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-red-500" /> Overdue
                </span>
              </div>
            </div>

            <div className="space-y-3">
              {data.agencies.map((a) => {
                const onTimeOpen = Math.max(0, a.open - a.overdue);
                const wVerified = Math.round((a.verified_closed / maxAgencyTotal) * 100);
                const wOnTime = Math.round((onTimeOpen / maxAgencyTotal) * 100);
                const wOverdue = Math.round((a.overdue / maxAgencyTotal) * 100);
                return (
                  <div key={a.agency_id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#07122b]">{a.agency_name}</span>
                      <span className="font-mono text-slate-500">
                        {a.verified_closed} verified · {onTimeOpen} open · {a.overdue} overdue
                      </span>
                    </div>
                    <div className="h-3 w-full rounded-full bg-slate-100 border border-slate-200/80 overflow-hidden flex">
                      {wVerified > 0 && (
                        <div className="bg-emerald-500 h-full transition-all" style={{ width: `${wVerified}%` }} />
                      )}
                      {wOnTime > 0 && (
                        <div className="bg-blue-500 h-full transition-all" style={{ width: `${wOnTime}%` }} />
                      )}
                      {wOverdue > 0 && (
                        <div className="bg-red-500 h-full transition-all" style={{ width: `${wOverdue}%` }} />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </TextureCard>

          {/* Agency Breakdown Table */}
          <TextureCard spotlight={false} innerClassName="p-0 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200/80 flex items-center justify-between bg-slate-50/70">
              <h2 className="text-sm font-bold text-[#07122b] uppercase tracking-wider">
                Agency Breakdown ({data.agencies.length})
              </h2>
              <span className="text-xs text-slate-500">Live aggregated metrics</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200/80 text-[11px] uppercase tracking-wider text-slate-500 bg-white">
                    <th className="py-3 px-5">Agency</th>
                    <th className="py-3 px-4">Open</th>
                    <th className="py-3 px-4">Overdue</th>
                    <th className="py-3 px-4">SLA Health</th>
                    <th className="py-3 px-4">Median Fix (Days)</th>
                    <th className="py-3 px-4">Verified Closed</th>
                    <th className="py-3 px-4">Reopened</th>
                    <th className="py-3 px-5">Closed w/o Proof</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 bg-white/80">
                  {data.agencies.map((a) => {
                    const totalWork = Math.max(1, a.open + a.verified_closed);
                    const overduePct = Math.min(100, Math.round((a.overdue / totalWork) * 100));
                    const safePct = Math.min(100, Math.round((a.verified_closed / totalWork) * 100));
                    return (
                      <tr key={a.agency_id} className="hover:bg-blue-50/40 transition-colors">
                        <td className="py-3.5 px-5 font-bold text-[#07122b]">
                          <div>{a.agency_name}</div>
                          {a.demo_count > 0 && (
                            <span className="text-[11px] font-medium text-slate-500">
                              {a.demo_count} demo cases
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 font-semibold tabular-nums">{a.open}</td>
                        <td className="py-3.5 px-4 tabular-nums">
                          <span
                            className={
                              a.overdue > 0
                                ? "inline-flex items-center px-2 py-0.5 rounded-full bg-red-50 border border-red-200 text-[#B91C1C] font-bold text-xs"
                                : "text-slate-500"
                            }
                          >
                            {a.overdue}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 min-w-[130px]">
                          <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden flex">
                            <div className="bg-emerald-500 h-full" style={{ width: `${safePct}%` }} />
                            <div className="bg-red-500 h-full" style={{ width: `${overduePct}%` }} />
                          </div>
                          <div className="text-[10px] text-slate-500 mt-1 tabular-nums">
                            {safePct}% verified · {overduePct}% overdue
                          </div>
                        </td>
                        <td className="py-3.5 px-4 tabular-nums font-medium">
                          {a.median_days_to_fix ?? "—"}
                        </td>
                        <td className="py-3.5 px-4 tabular-nums">
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {a.verified_closed}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 tabular-nums font-medium">{a.reopened}</td>
                        <td className="py-3.5 px-5 tabular-nums">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
                            {a.closed_without_proof}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </TextureCard>
        </>
      )}
    </div>
  );
}
