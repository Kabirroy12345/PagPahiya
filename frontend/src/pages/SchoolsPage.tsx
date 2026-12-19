import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { PlusCircle } from "lucide-react";
import { api } from "../api/client";
import { PriorityBadge, StatusBadge } from "../components/Badges";
import { EmptyState, ErrorState, LoadingState } from "../components/States";
import { AnimatedNumber, TextureCard } from "../components/ui/TextureCard";
import { LiquidGlassPanel } from "../components/ui/WatermelonControls";
import { PageHeading, SchoolZoneSign } from "../components/ui/RoadSafetySymbols";

const WALK_CHECKLIST = [
  { category: "missing_crossing", label: "Missing zebra crossing at school gate" },
  { category: "blocked_footpath", label: "Blocked footpath forcing children into traffic" },
  { category: "unsafe_junction", label: "Unsafe junction / blind turn near school" },
  { category: "poor_lighting", label: "Poor lighting for early/evening students" },
];

export function SchoolsPage() {
  const { data: schools, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["schools"],
    queryFn: api.getSchools,
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <LiquidGlassPanel>
        <PageHeading
          eyebrow="200 M CHILD-PRIORITY PERIMETERS"
          title="School Safety Zones"
          subtitle="Hazards within 200 m of each school and a guided safety-walk checklist for parents and teachers."
          symbol={<SchoolZoneSign className="w-8 h-8" />}
        />
      </LiquidGlassPanel>

      {isLoading ? (
        <LoadingState message="Loading school safety zones..." />
      ) : isError ? (
        <ErrorState
          message={error instanceof Error ? error.message : "Could not load school zones."}
          onRetry={() => refetch()}
        />
      ) : !schools || schools.length === 0 ? (
        <EmptyState title="No schools registered" description="Add school places to monitor 200 m safety zones." />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {schools.map((s) => (
            <TextureCard
              key={s.id}
              accent={s.overdue_count > 0 ? "crimson" : "cobalt"}
              beam={s.overdue_count > 0}
              innerClassName="p-5 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-extrabold text-[#07122b]">{s.name}</h2>
                  <p className="text-xs font-mono text-slate-500">
                    {s.lat.toFixed(5)}, {s.lng.toFixed(5)} · 200 m zone
                  </p>
                </div>
                <div className="flex gap-2 text-xs font-bold">
                  <span className="px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200 text-[#1D4ED8]">
                    Open: <AnimatedNumber value={s.open_count} />
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-red-50 border border-red-200 text-[#B91C1C]">
                    Overdue: <AnimatedNumber value={s.overdue_count} />
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700">
                    Fixed: <AnimatedNumber value={s.fixed_count} />
                  </span>
                </div>
              </div>

              {s.cases.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Nearby Cases
                  </div>
                  {s.cases.map((c) => (
                    <Link
                      key={c.id}
                      to={`/cases/${c.public_id}`}
                      className="flex items-center justify-between gap-2 p-3 rounded-xl border border-slate-200/80 bg-white/90 hover:border-blue-400 hover:shadow-sm transition-all text-xs"
                    >
                      <div>
                        <span className="font-mono font-bold text-[#07122b] mr-1.5">{c.public_id}</span>
                        <span className="font-medium text-slate-800">{c.title}</span>
                        <span className="text-slate-500 ml-1.5 whitespace-nowrap">({c.distance_m} m)</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <PriorityBadge band={c.priority_band} />
                        <StatusBadge status={c.status} />
                      </div>
                    </Link>
                  ))}
                </div>
              )}

              <div className="pt-3 border-t border-slate-200/80 space-y-2.5">
                <div className="text-xs font-bold uppercase tracking-wider text-[#07122b]">
                  Guided Safety-Walk Checklist
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {WALK_CHECKLIST.map((item) => (
                    <Link
                      key={item.category}
                      to={`/report?category=${item.category}&lat=${s.lat}&lng=${s.lng}&title=${encodeURIComponent(`${item.label} (${s.name})`)}`}
                      className="group min-h-[44px] flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200/90 bg-slate-50/80 hover:bg-blue-50/70 hover:border-blue-400 text-xs font-semibold text-slate-800 transition-all"
                    >
                      <PlusCircle className="w-4 h-4 text-[#1D4ED8] shrink-0 group-hover:scale-110 transition-transform" />
                      <span>{item.label}</span>
                    </Link>
                  ))}
                </div>
              </div>
            </TextureCard>
          ))}
        </div>
      )}
    </div>
  );
}
