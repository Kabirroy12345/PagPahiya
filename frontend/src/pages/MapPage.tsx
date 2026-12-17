import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { ArrowRight, Plus, RotateCcw, Search } from "lucide-react";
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
import { useI18n } from "../lib/i18n";
import { MorphingPillTabs, LiquidGlassPanel } from "../components/ui/WatermelonControls";
import { TextureCard } from "../components/ui/TextureCard";
import { LiquidMetalButton } from "../components/ui/LiquidMetal";
import { DotMatrixLoader } from "../components/ui/DotMatrix";
import { DarkSpotLampSign, PageHeading, WarningTriangleSign } from "../components/ui/RoadSafetySymbols";

const PRIORITY_TABS = [
  { value: "", label: "All" },
  { value: "high", label: "▲ High" },
  { value: "medium", label: "◆ Medium" },
  { value: "low", label: "● Low" },
];

export function MapPage() {
  const { t } = useI18n();
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [band, setBand] = useState("");
  const [searchText, setSearchText] = useState("");
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);

  const { data: meta } = useQuery({ queryKey: ["meta"], queryFn: api.getMeta });
  const { data: roadworks } = useQuery({
    queryKey: ["roadworks"],
    queryFn: () => api.getRoadworks(true),
  });
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["cases", { status, category, band, q: searchText }],
    queryFn: () =>
      api.listCases({
        status: status || undefined,
        category: category || undefined,
        band: band || undefined,
        q: searchText || undefined,
        page_size: 200,
      }),
  });

  const cases = data?.items || [];
  const darkActive = category === "poor_lighting";
  const hasActiveFilters = Boolean(status || category || band || searchText.trim());

  const resetFilters = () => {
    setStatus("");
    setCategory("");
    setBand("");
    setSearchText("");
    setSelectedCaseId(null);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      {/* Header + Watermelon Morphing Controls + Server-Backed Search */}
      <LiquidGlassPanel className="p-5 space-y-4">
        <PageHeading
          eyebrow="INTERACTIVE HAZARD RADAR"
          title={t("map.title")}
          subtitle="Click any card to focus its pin on the map, or open its full case timeline."
          symbol={<WarningTriangleSign className="w-8 h-8" />}
          actions={
            <div className="flex flex-wrap items-center gap-2.5">
              <MorphingPillTabs
                options={PRIORITY_TABS}
                value={band}
                onChange={setBand}
                layoutId="map-priority-pill"
              />
              <button
                type="button"
                onClick={() => setCategory(darkActive ? "" : "poor_lighting")}
                className={`min-h-[44px] inline-flex items-center gap-2 px-4 rounded-xl border text-xs sm:text-sm font-bold transition-all shadow-sm ${
                  darkActive
                    ? "bg-[#07122b] text-amber-300 border-amber-400/60 shadow-[0_0_18px_rgba(245,158,11,0.3)]"
                    : "bg-white/90 text-[#0B2A5B] border-slate-200 hover:border-blue-300"
                }`}
              >
                <DarkSpotLampSign className="w-5 h-5" />
                <span>Dark Spots</span>
              </button>
            </div>
          }
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 pt-2 border-t border-slate-200/70">
          {/* Real Server-Backed Search Input */}
          <div className="relative lg:col-span-4">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search danger spots"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder={t("map.searchPlaceholder")}
              className="w-full min-h-[42px] pl-10 pr-3 rounded-xl border border-slate-200 bg-white/95 text-sm font-medium text-slate-800 shadow-sm"
            />
          </div>

          <select
            aria-label="Filter by status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="lg:col-span-3 min-h-[42px] px-3.5 rounded-xl border border-slate-200 bg-white/95 text-sm font-medium text-slate-800 shadow-sm"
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
            className="lg:col-span-3 min-h-[42px] px-3.5 rounded-xl border border-slate-200 bg-white/95 text-sm font-medium text-slate-800 shadow-sm"
          >
            <option value="">All categories</option>
            {meta?.categories.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </select>

          <div className="lg:col-span-2 flex items-center justify-end gap-2">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                title="Reset filters"
                className="min-h-[42px] inline-flex items-center gap-1 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}
            <LiquidMetalButton to="/report" variant="cobalt" size="sm">
              <Plus className="w-3.5 h-3.5" />
              <span>Report</span>
            </LiquidMetalButton>
          </div>
        </div>
      </LiquidGlassPanel>

      {isLoading ? (
        <LoadingState message="Loading map and danger spots..." />
      ) : isError ? (
        <ErrorState
          message={error instanceof Error ? error.message : "Could not load cases."}
          onRetry={() => refetch()}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7">
            <TextureCard spotlight={false} beam innerClassName="p-2.5 bg-white">
              <div className="flex items-center justify-between px-2.5 pb-2 text-xs">
                <div className="flex items-center gap-2 font-semibold text-[#07122b]">
                  <DotMatrixLoader pattern="neon-drift" tone="cobalt" size={4} className="p-1" />
                  <span>
                    Showing <strong>{cases.length}</strong> danger spot(s)
                    {roadworks && roadworks.length > 0 && ` · ${roadworks.length} roadwork`}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-slate-500">
                  {meta ? `${meta.map_center.lat.toFixed(4)}, ${meta.map_center.lng.toFixed(4)}` : ""}
                </span>
              </div>
              <CaseClusterMap
                cases={cases}
                roadworks={roadworks || []}
                center={
                  meta ? [meta.map_center.lat, meta.map_center.lng] : [22.7196, 75.8577]
                }
                zoom={meta?.map_zoom || 14}
                heightClass="h-[380px] lg:h-[560px]"
                selectedCaseId={selectedCaseId}
                onSelectCase={(c) => setSelectedCaseId(c.public_id)}
              />
            </TextureCard>
          </div>

          <div className="lg:col-span-5 space-y-3 max-h-[615px] overflow-y-auto pr-1">
            {cases.length === 0 ? (
              <EmptyState
                title="No matching danger spots"
                description="Try clearing a filter or report a new hazard on this road."
                action={
                  <div className="flex items-center gap-2">
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                      >
                        Reset filters
                      </button>
                    )}
                    <LiquidMetalButton to="/report" variant="cobalt" size="sm">
                      Report a danger
                    </LiquidMetalButton>
                  </div>
                }
              />
            ) : (
              cases.map((c, idx) => {
                const due = getDueLabel(c.due_at, c.status);
                const isSelected = selectedCaseId === c.public_id;
                const cardAccent =
                  c.priority_band === "high"
                    ? "crimson"
                    : c.priority_band === "medium"
                      ? "amber"
                      : "cobalt";
                return (
                  <motion.div
                    key={c.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(idx * 0.02, 0.25), duration: 0.22 }}
                  >
                    <TextureCard
                      accent={cardAccent}
                      beam={isSelected}
                      innerClassName={`p-4 space-y-2 transition-colors cursor-pointer ${
                        isSelected ? "bg-blue-50/60" : "hover:bg-white"
                      }`}
                    >
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedCaseId(c.public_id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setSelectedCaseId(c.public_id);
                          }
                        }}
                        className="space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="font-mono text-xs font-bold text-[#07122b]">
                            {c.public_id}
                          </span>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <PriorityBadge band={c.priority_band} score={c.priority_score} />
                            <StatusBadge status={c.status} />
                          </div>
                        </div>
                        <h2 className="text-sm font-bold text-slate-900 leading-snug">
                          {c.title}
                        </h2>
                        <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="font-medium text-slate-700">
                            {CATEGORY_LABEL[c.category] || c.category}
                          </span>
                          <span>{c.agency_name || "Unassigned"}</span>
                          <span>{c.supporters_count} supporter(s)</span>
                          {due.text !== "—" && (
                            <span className={due.overdue ? "text-[#B91C1C] font-bold" : ""}>
                              {due.text}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/60 flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {c.is_demo && <DemoBadge />}
                          <EscalationBadge level={c.escalation_level} />
                          <AwaitingBadge awaiting={c.awaiting_confirmation} />
                        </div>
                        <Link
                          to={`/cases/${c.public_id}`}
                          className="inline-flex items-center gap-1 text-xs font-bold text-[#1D4ED8] hover:underline"
                        >
                          <span>Open Case</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </TextureCard>
                  </motion.div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
