import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { api } from "../api/client";
import { RouteCheckMap } from "../components/CaseMap";
import { PriorityBadge, StatusBadge } from "../components/Badges";

export function WalkPage() {
  const [route, setRoute] = useState<Array<[number, number]>>([]);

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

  const res = checkMutation.data;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0B2A5B]">Walk Check</h1>
          <p className="text-sm text-[#64748B]">
            Tap 2 or more points along your walking route to see known problems within 30 m.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setRoute([]);
            checkMutation.reset();
          }}
          className="min-h-[44px] px-4 py-2 rounded border border-[#E2E8F0] bg-white text-sm font-medium"
        >
          Clear Route ({route.length} pts)
        </button>
      </div>

      <div className="p-3.5 rounded bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900">
        No reports here does not mean checked. PagPahiya only shows hazards reported by citizens or logged by agencies.
      </div>

      <RouteCheckMap
        route={route}
        onAddPoint={handleAddPoint}
        hazards={res?.hazards || []}
      />

      {res && (
        <section className="bg-white border border-[#E2E8F0] rounded p-5 space-y-3">
          <h2 className="text-base font-bold text-[#0B2A5B]">
            Known Hazards Within 30 m of Route ({res.hazards.length + res.roadworks.length})
          </h2>
          {res.hazards.length === 0 && res.roadworks.length === 0 ? (
            <p className="text-sm text-[#64748B]">
              No reported hazards found along this path. {res.disclaimer}
            </p>
          ) : (
            <div className="space-y-2">
              {res.hazards.map((h) => (
                <Link
                  key={h.id}
                  to={`/cases/${h.public_id}`}
                  className="flex items-center justify-between gap-2 p-3 rounded border border-[#E2E8F0] hover:border-[#1D4ED8] text-sm"
                >
                  <div>
                    <span className="font-bold text-[#0B2A5B] mr-2">{h.public_id}</span>
                    <span>{h.title}</span>
                    <span className="text-xs text-[#64748B] ml-2">({h.distance_m} m from route)</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <PriorityBadge band={h.priority_band} />
                    <StatusBadge status={h.status} />
                  </div>
                </Link>
              ))}
              {res.roadworks.map((rw) => (
                <div key={rw.id} className="p-3 rounded border border-amber-200 bg-amber-50 text-sm">
                  <strong>Roadwork:</strong> {rw.title} ({rw.distance_m} m) — {rw.diversion_note}
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
