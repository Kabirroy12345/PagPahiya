import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertTriangle, RotateCcw, Route, ShieldCheck } from "lucide-react";
import { api } from "../api/client";
import { RouteCheckMap } from "../components/CaseMap";
import { PriorityBadge, StatusBadge } from "../components/Badges";
import { LiquidGlassPanel } from "../components/ui/WatermelonControls";
import { AnimatedNumber, TextureCard } from "../components/ui/TextureCard";
import { PageHeading, ZebraCrossingSign } from "../components/ui/RoadSafetySymbols";

export function WalkPage() {
  const [route, setRoute] = useState<Array<[number, number]>>([]);

  const { data: meta } = useQuery({ queryKey: ["meta"], queryFn: api.getMeta });
  const { data: schools } = useQuery({ queryKey: ["schools"], queryFn: api.getSchools });

  const checkMutation = useMutation({
    mutationFn: (pts: Array<[number, number]>) => api.checkWalkRoute(pts),
  });

  const handleAddPoint = (lat: number, lng: number) => {
    const next: Array<[number, number]> = [...route, [lat, lng]];
    setRoute(next);
    if (next.length >= 2) {
      checkMutation.mutate(next);
    }
  };

  // Build a real walking corridor around the first registered school from the DB (zero hardcoded coordinates)
  const traceNearSchool = () => {
    const s = schools?.[0];
    if (!s) return;
    const pts: Array<[number, number]> = [
      [Number((s.lat - 0.0012).toFixed(6)), Number((s.lng - 0.0012).toFixed(6))],
      [Number(s.lat.toFixed(6)), Number(s.lng.toFixed(6))],
      [Number((s.lat + 0.0011).toFixed(6)), Number((s.lng + 0.0012).toFixed(6))],
    ];
    setRoute(pts);
    checkMutation.mutate(pts);
  };

  const res = checkMutation.data;
  const mapCenter: [number, number] = meta
    ? [meta.map_center.lat, meta.map_center.lng]
    : [22.7196, 75.8577];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5">
      <LiquidGlassPanel>
        <PageHeading
          eyebrow="PEDESTRIAN CORRIDOR AUDIT · 30 M BUFFER"
          title="Walk Check"
          subtitle="Tap 2 or more points along your walking route to inspect known hazards within 30 m."
          symbol={<ZebraCrossingSign className="w-8 h-8" />}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {schools && schools.length > 0 && (
                <button
                  type="button"
                  onClick={traceNearSchool}
                  className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#07122b] hover:bg-[#133575] text-white text-xs font-bold transition-colors shadow-sm"
                >
                  <Route className="w-3.5 h-3.5 text-amber-300" />
                  <span>Check {schools[0].name} Walk</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setRoute([]);
                  checkMutation.reset();
                }}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-sm"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear Route ({route.length} pts)</span>
              </button>
            </div>
          }
        />
      </LiquidGlassPanel>

      <div className="p-3.5 rounded-xl bg-amber-50/90 border border-amber-200/90 text-xs font-semibold text-amber-900 flex items-center gap-2">
        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
        <span>
          No reports here does not mean checked. PagPahiya only shows hazards reported by citizens or logged by agencies.
        </span>
      </div>

      <TextureCard spotlight={false} beam innerClassName="p-2.5 bg-white">
        <RouteCheckMap
          route={route}
          onAddPoint={handleAddPoint}
          hazards={res?.hazards || []}
          center={mapCenter}
        />
      </TextureCard>

      {res && (
        <div className="space-y-4">
          {/* Dynamic Walk Safety Score & Distance Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <TextureCard
              accent={(res.safety_score ?? 100) >= 80 ? "emerald" : (res.safety_score ?? 100) >= 50 ? "amber" : "crimson"}
              beam
              innerClassName="p-4"
            >
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Walk Safety Score
              </div>
              <div className="text-3xl font-extrabold text-[#07122b] mt-1 flex items-center gap-2">
                <ShieldCheck className="w-6 h-6 text-emerald-600" />
                <AnimatedNumber value={res.safety_score ?? 100} />
                <span className="text-sm font-semibold text-slate-400">/ 100</span>
              </div>
            </TextureCard>

            <TextureCard accent="cobalt" innerClassName="p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Route Length
              </div>
              <div className="text-3xl font-extrabold text-[#07122b] mt-1">
                <AnimatedNumber value={Math.round(res.route_length_m ?? 0)} />
                <span className="text-sm font-semibold text-slate-500 ml-1">m</span>
              </div>
            </TextureCard>

            <TextureCard accent={res.hazards.length + res.roadworks.length > 0 ? "crimson" : "emerald"} innerClassName="p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Hazards Within 30 m
              </div>
              <div className="text-3xl font-extrabold text-[#B91C1C] mt-1">
                <AnimatedNumber value={res.hazards.length + res.roadworks.length} />
              </div>
            </TextureCard>
          </div>

          <TextureCard spotlight={false} innerClassName="p-5 space-y-3">
            <h2 className="text-base font-bold text-[#07122b]">
              Known Hazards Within 30 m of Route ({res.hazards.length + res.roadworks.length})
            </h2>
            {res.hazards.length === 0 && res.roadworks.length === 0 ? (
              <p className="text-sm text-slate-600">
                No reported hazards found along this path. {res.disclaimer}
              </p>
            ) : (
              <div className="space-y-2">
                {res.hazards.map((h) => (
                  <Link
                    key={h.id}
                    to={`/cases/${h.public_id}`}
                    className="flex items-center justify-between gap-2 p-3 rounded-xl border border-slate-200/80 bg-white/90 hover:border-blue-400 hover:shadow-sm transition-all text-sm"
                  >
                    <div>
                      <span className="font-mono font-bold text-[#07122b] mr-2">{h.public_id}</span>
                      <span className="font-medium text-slate-800">{h.title}</span>
                      <span className="text-xs text-slate-500 ml-2">({h.distance_m} m from route)</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <PriorityBadge band={h.priority_band} />
                      <StatusBadge status={h.status} />
                    </div>
                  </Link>
                ))}
                {res.roadworks.map((rw) => (
                  <div
                    key={rw.id}
                    className="p-3 rounded-xl border border-amber-200 bg-amber-50 text-sm text-amber-950"
                  >
                    <strong>Roadwork:</strong> {rw.title} ({rw.distance_m} m) — {rw.diversion_note}
                  </div>
                ))}
              </div>
            )}
          </TextureCard>
        </div>
      )}
    </div>
  );
}
