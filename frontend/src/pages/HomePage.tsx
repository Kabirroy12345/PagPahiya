import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  MapPin,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import { api } from "../api/client";
import { ErrorState, LoadingState } from "../components/States";

const LOOP_STEPS = [
  {
    num: "1",
    title: "Spot",
    desc: "A citizen reports the road danger with a photo and exact pin.",
    icon: MapPin,
  },
  {
    num: "2",
    title: "Rank",
    desc: "A transparent score weighs seriousness, nearby schools/markets, supporters, and age.",
    icon: ClipboardList,
  },
  {
    num: "3",
    title: "Warn",
    desc: "Two-wheeler riders and pedestrians see active danger spots on the live map.",
    icon: AlertTriangle,
  },
  {
    num: "4",
    title: "Fix",
    desc: "Assigned to the responsible road agency with a strict deadline and escalation.",
    icon: Wrench,
  },
  {
    num: "5",
    title: "Prove",
    desc: "A case closes only when citizens on the ground confirm the danger is fixed.",
    icon: ShieldCheck,
  },
];

export function HomePage() {
  const { data: stats, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["public-stats"],
    queryFn: api.getStats,
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-10">
      {/* Hero */}
      <section className="bg-white border border-[#E2E8F0] rounded p-6 sm:p-10 shadow-sm">
        <div className="max-w-3xl space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded bg-slate-100 border border-[#E2E8F0] text-xs font-semibold text-[#0B2A5B]">
            Civic Road Safety Platform · Two-Wheelers &amp; Pedestrians
          </div>
          <h1 className="text-2xl sm:text-4xl font-bold text-[#0B2A5B] leading-tight">
            A danger spot closes only when the danger goes down
          </h1>
          <p className="text-base text-[#1E293B] leading-relaxed">
            PagPahiya connects riders, walkers, and parents with the exact road agency responsible for
            each hazard—tracking every spot from citizen report to verified repair.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <Link
              to="/report"
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded bg-[#1D4ED8] text-white font-semibold text-sm hover:bg-blue-800 transition-colors"
            >
              <span>Report a danger</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
            <Link
              to="/map"
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded bg-white border border-[#E2E8F0] text-[#0B2A5B] font-semibold text-sm hover:bg-slate-50 transition-colors"
            >
              <MapPin className="w-4 h-4" aria-hidden="true" />
              <span>View map</span>
            </Link>
            <Link
              to="/track"
              className="min-h-[44px] inline-flex items-center justify-center px-5 py-2.5 rounded bg-white border border-[#E2E8F0] text-[#1E293B] font-medium text-sm hover:bg-slate-50 transition-colors"
            >
              Track a report code
            </Link>
          </div>
        </div>
      </section>

      {/* Live counts */}
      <section aria-labelledby="live-counts-heading" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 id="live-counts-heading" className="text-lg font-bold text-[#0B2A5B]">
            Live Ward Status
          </h2>
          <span className="text-xs text-[#64748B]">Updated from active cases</span>
        </div>

        {isLoading ? (
          <LoadingState message="Loading live ward counts..." />
        ) : isError ? (
          <ErrorState
            message={error instanceof Error ? error.message : "Failed to load stats."}
            onRetry={() => refetch()}
          />
        ) : stats ? (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="bg-white border border-[#E2E8F0] rounded p-4">
              <div className="text-xs font-medium text-[#64748B]">Total Cases</div>
              <div className="text-2xl font-bold text-[#0B2A5B] mt-1">{stats.total_cases}</div>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded p-4">
              <div className="text-xs font-medium text-[#64748B]">Open Hazards</div>
              <div className="text-2xl font-bold text-[#1D4ED8] mt-1">{stats.open_cases}</div>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded p-4">
              <div className="text-xs font-medium text-[#64748B]">High Priority</div>
              <div className="text-2xl font-bold text-[#B91C1C] mt-1">{stats.by_band.high || 0}</div>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded p-4">
              <div className="text-xs font-medium text-[#64748B]">Overdue</div>
              <div className="text-2xl font-bold text-[#B91C1C] mt-1">{stats.overdue_cases}</div>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded p-4 col-span-2 lg:col-span-1">
              <div className="text-xs font-medium text-[#64748B]">Verified Closed</div>
              <div className="text-2xl font-bold text-emerald-700 mt-1 flex items-center gap-1.5">
                <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                <span>{stats.verified_closed}</span>
              </div>
            </div>
          </div>
        ) : null}
      </section>

      {/* Five-step loop */}
      <section aria-labelledby="loop-heading" className="space-y-4">
        <h2 id="loop-heading" className="text-lg font-bold text-[#0B2A5B]">
          How One Danger Spot Moves Through the Loop
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {LOOP_STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <div
                key={step.num}
                className="bg-white border border-[#E2E8F0] rounded p-5 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center justify-center w-7 h-7 rounded bg-[#0B2A5B] text-white text-xs font-bold">
                    {step.num}
                  </span>
                  <Icon className="w-5 h-5 text-[#1D4ED8]" aria-hidden="true" />
                </div>
                <h3 className="text-base font-semibold text-[#0B2A5B] mt-1">{step.title}</h3>
                <p className="text-sm text-[#64748B] leading-snug">{step.desc}</p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
