import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import { PriorityBadge, StatusBadge } from "../components/Badges";
import { EmptyState, ErrorState, LoadingState } from "../components/States";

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
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#0B2A5B]">School Safety Zones</h1>
        <p className="text-sm text-[#64748B]">
          Hazards within 200 m of each school and a guided safety-walk checklist for parents and teachers.
        </p>
      </div>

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
            <section key={s.id} className="bg-white border border-[#E2E8F0] rounded p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-[#0B2A5B]">{s.name}</h2>
                  <p className="text-xs text-[#64748B]">{s.lat.toFixed(5)}, {s.lng.toFixed(5)} · 200 m zone</p>
                </div>
                <div className="flex gap-2 text-xs font-semibold">
                  <span className="px-2 py-1 rounded bg-blue-50 text-[#1D4ED8]">Open: {s.open_count}</span>
                  <span className="px-2 py-1 rounded bg-red-50 text-[#B91C1C]">Overdue: {s.overdue_count}</span>
                  <span className="px-2 py-1 rounded bg-emerald-50 text-emerald-700">Fixed: {s.fixed_count}</span>
                </div>
              </div>

              {s.cases.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[#64748B]">Nearby Cases</div>
                  {s.cases.map((c) => (
                    <Link
                      key={c.id}
                      to={`/cases/${c.public_id}`}
                      className="flex items-center justify-between gap-2 p-2.5 rounded border border-[#E2E8F0] hover:border-[#1D4ED8] text-xs"
                    >
                      <div>
                        <span className="font-bold text-[#0B2A5B] mr-1.5">{c.public_id}</span>
                        <span>{c.title}</span>
                        <span className="text-[#64748B] ml-1.5">({c.distance_m} m)</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <PriorityBadge band={c.priority_band} />
                        <StatusBadge status={c.status} />
                      </div>
                    </Link>
                  ))}
                </div>
              )}

              <div className="pt-2 border-t border-[#E2E8F0] space-y-2">
                <div className="text-xs font-semibold text-[#0B2A5B]">Guided Safety-Walk Checklist</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {WALK_CHECKLIST.map((item) => (
                    <Link
                      key={item.category}
                      to={`/report?category=${item.category}&lat=${s.lat}&lng=${s.lng}&title=${encodeURIComponent(`${item.label} (${s.name})`)}`}
                      className="min-h-[44px] flex items-center px-3 py-2 rounded border border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#1D4ED8] text-xs font-medium text-[#1E293B]"
                    >
                      + Report: {item.label}
                    </Link>
                  ))}
                </div>
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
