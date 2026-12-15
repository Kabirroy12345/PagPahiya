import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import { CaseClusterMap } from "../components/CaseMap";
import {
  AwaitingBadge,
  DemoBadge,
  EscalationBadge,
  PriorityBadge,
  StatusBadge,
} from "../components/Badges";
import { EmptyState, ErrorState, LoadingState } from "../components/States";
import { CATEGORY_LABEL, getDueLabel } from "../lib/format";

export function MapPage() {
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [band, setBand] = useState("");

  const { data: meta } = useQuery({ queryKey: ["meta"], queryFn: api.getMeta });
  const { data: roadworks } = useQuery({
    queryKey: ["roadworks"],
    queryFn: () => api.getRoadworks(true),
  });
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["cases", { status, category, band }],
    queryFn: () =>
      api.listCases({
        status: status || undefined,
        category: category || undefined,
        band: band || undefined,
        page_size: 200,
      }),
  });

  const cases = data?.items || [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-4">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0B2A5B]">Live Danger Map</h1>
          <p className="text-sm text-[#64748B]">
            Markers show priority by colour and shape: ▲ High, ◆ Medium, ● Low.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <button
            type="button"
            onClick={() => setCategory(category === "poor_lighting" ? "" : "poor_lighting")}
            className={`min-h-[44px] px-3 rounded border text-sm font-semibold ${
              category === "poor_lighting"
                ? "bg-[#0B2A5B] text-white border-[#0B2A5B]"
                : "bg-white text-[#0B2A5B] border-[#E2E8F0]"
            }`}
          >
            Dark Spots
          </button>
          <select
            aria-label="Filter by status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="min-h-[44px] px-3 rounded border border-[#E2E8F0] bg-white text-sm"
          >
            <option value="">All statuses</option>
            {meta?.statuses.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="min-h-[44px] px-3 rounded border border-[#E2E8F0] bg-white text-sm"
          >
            <option value="">All categories</option>
            {meta?.categories.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by priority"
            value={band}
            onChange={(e) => setBand(e.target.value)}
            className="min-h-[44px] px-3 rounded border border-[#E2E8F0] bg-white text-sm"
          >
            <option value="">All priorities</option>
            <option value="high">High priority</option>
            <option value="medium">Medium priority</option>
            <option value="low">Low priority</option>
          </select>
        </div>
      </div>

      {isLoading ? (
        <LoadingState message="Loading map and danger spots..." />
      ) : isError ? (
        <ErrorState
          message={error instanceof Error ? error.message : "Could not load cases."}
          onRetry={() => refetch()}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7">
            <CaseClusterMap
              cases={cases}
              roadworks={roadworks || []}
              center={
                meta ? [meta.map_center.lat, meta.map_center.lng] : [22.7196, 75.8577]
              }
              zoom={meta?.map_zoom || 14}
              heightClass="h-[380px] lg:h-[560px]"
            />
          </div>

          <div className="lg:col-span-5 space-y-3 max-h-[560px] overflow-y-auto pr-1">
            {cases.length === 0 ? (
              <EmptyState
                title="No matching danger spots"
                description="Try clearing a filter or report a new hazard on this road."
                action={
                  <Link
                    to="/report"
                    className="min-h-[44px] inline-flex items-center px-4 py-2 rounded bg-[#1D4ED8] text-white text-sm font-semibold"
                  >
                    Report a danger
                  </Link>
                }
              />
            ) : (
              cases.map((c) => {
                const due = getDueLabel(c.due_at, c.status);
                return (
                  <Link
                    key={c.id}
                    to={`/cases/${c.public_id}`}
                    className="block bg-white border border-[#E2E8F0] rounded p-4 hover:border-[#1D4ED8] transition-colors space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-bold text-[#0B2A5B]">{c.public_id}</span>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <PriorityBadge band={c.priority_band} score={c.priority_score} />
                        <StatusBadge status={c.status} />
                      </div>
                    </div>
                    <h2 className="text-sm font-semibold text-[#1E293B]">{c.title}</h2>
                    <div className="text-xs text-[#64748B] flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span>{CATEGORY_LABEL[c.category] || c.category}</span>
                      <span>{c.agency_name || "Unassigned"}</span>
                      <span>{c.supporters_count} supporter(s)</span>
                      {due.text !== "—" && (
                        <span className={due.overdue ? "text-[#B91C1C] font-semibold" : ""}>
                          {due.text}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {c.is_demo && <DemoBadge />}
                      <EscalationBadge level={c.escalation_level} />
                      <AwaitingBadge awaiting={c.awaiting_confirmation} />
                    </div>
                  </Link>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
