import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet.markercluster";
import {
  Circle,
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import { BAND_STYLE, CATEGORY_LABEL, STATUS_LABEL } from "../lib/format";
import type { CaseSummary, Roadwork } from "../types";

const DEFAULT_CENTER: [number, number] = [22.7196, 75.8577];

/** Escape untrusted text before inserting into Leaflet popup HTML (prevents stored XSS). */
export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function createPriorityIcon(band: CaseSummary["priority_band"], highlighted = false) {
  const s = BAND_STYLE[band] || BAND_STYLE.low;
  const ring = highlighted
    ? "box-shadow:0 0 0 4px rgba(37,99,235,0.45),0 4px 12px rgba(0,0,0,0.45);transform:scale(1.18);"
    : "box-shadow:0 1px 4px rgba(0,0,0,0.35);";
  return L.divIcon({
    className: "pp-marker-icon",
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: `<div style="width:28px;height:28px;border-radius:7px;background:${s.marker};color:#fff;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;border:2px solid #fff;${ring}">${s.shape}</div>`,
  });
}

function ClusterLayer({
  cases,
  selectedCaseId,
  onSelectCase,
}: {
  cases: CaseSummary[];
  selectedCaseId?: string | null;
  onSelectCase?: (c: CaseSummary) => void;
}) {
  const map = useMap();
  const markersRef = useRef<Map<string, L.Marker>>(new Map());

  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const clusterGroup = (L as any).markerClusterGroup({
      showCoverageOnHover: false,
      maxClusterRadius: 45,
    });
    const mapByPublicId = new Map<string, L.Marker>();

    cases.forEach((c) => {
      const marker = L.marker([c.lat, c.lng], {
        icon: createPriorityIcon(c.priority_band, c.public_id === selectedCaseId),
        title: `${c.public_id}: ${c.title}`,
      });

      const bandLabel = escapeHtml(BAND_STYLE[c.priority_band]?.label || c.priority_band);
      const catLabel = escapeHtml(CATEGORY_LABEL[c.category] || c.category);
      const statusLabel = escapeHtml(STATUS_LABEL[c.status] || c.status);
      const safeId = escapeHtml(c.public_id);
      const safeTitle = escapeHtml(c.title);
      const encodedId = encodeURIComponent(c.public_id);

      const popupHtml = `
        <div style="min-width:210px;font-family:Inter,sans-serif;">
          <div style="font-size:11px;color:#64748B;font-weight:700;">${safeId} · ${bandLabel}</div>
          <div style="font-size:14px;font-weight:700;color:#07122b;margin:3px 0;line-height:1.3;">${safeTitle}</div>
          <div style="font-size:12px;color:#334155;">${catLabel} · ${statusLabel}</div>
          <a href="/cases/${encodedId}" style="display:inline-block;margin-top:8px;padding:4px 10px;border-radius:6px;background:#1D4ED8;font-size:12px;font-weight:600;color:#fff;text-decoration:none;">Open Case &rarr;</a>
        </div>
      `;
      marker.bindPopup(popupHtml);
      if (onSelectCase) {
        marker.on("click", () => onSelectCase(c));
      }
      mapByPublicId.set(c.public_id, marker);
      clusterGroup.addLayer(marker);
    });

    markersRef.current = mapByPublicId;
    map.addLayer(clusterGroup);
    return () => {
      map.removeLayer(clusterGroup);
    };
  }, [cases, map, onSelectCase, selectedCaseId]);

  // Smoothly fly to and open popup when selected from the sidebar list
  useEffect(() => {
    if (!selectedCaseId) return;
    const targetCase = cases.find((c) => c.public_id === selectedCaseId);
    if (!targetCase) return;
    map.flyTo([targetCase.lat, targetCase.lng], Math.max(map.getZoom(), 16), {
      duration: 0.65,
    });
    const marker = markersRef.current.get(selectedCaseId);
    if (marker) {
      const timer = window.setTimeout(() => {
        marker.openPopup();
      }, 450);
      return () => window.clearTimeout(timer);
    }
  }, [selectedCaseId, cases, map]);

  return null;
}

const roadworkIcon = L.divIcon({
  className: "pp-marker-icon",
  iconSize: [28, 28],
  iconAnchor: [14, 14],
  html: `<div style="width:28px;height:28px;border-radius:7px;background:#D97706;color:#fff;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,0.35);">RW</div>`,
});

const riderIcon = L.divIcon({
  className: "pp-marker-icon",
  iconSize: [26, 26],
  iconAnchor: [13, 13],
  html: `<div style="width:26px;height:26px;border-radius:9999px;background:#10B981;border:3px solid #fff;box-shadow:0 0 0 6px rgba(16,185,129,0.28),0 2px 8px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;color:#fff;font-size:11px;font-weight:800;">●</div>`,
});

export function CaseClusterMap({
  cases,
  roadworks = [],
  center = DEFAULT_CENTER,
  zoom = 14,
  heightClass = "h-[480px]",
  selectedCaseId,
  onSelectCase,
}: {
  cases: CaseSummary[];
  roadworks?: Roadwork[];
  center?: [number, number];
  zoom?: number;
  heightClass?: string;
  selectedCaseId?: string | null;
  onSelectCase?: (c: CaseSummary) => void;
}) {
  return (
    <div className={`w-full ${heightClass} rounded-xl border border-slate-200/80 overflow-hidden bg-slate-100`}>
      <MapContainer center={center} zoom={zoom} className="w-full h-full z-10">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <ClusterLayer
          cases={cases}
          selectedCaseId={selectedCaseId}
          onSelectCase={onSelectCase}
        />
        {roadworks.map((rw) => (
          <Marker key={rw.id} position={[rw.lat, rw.lng]} icon={roadworkIcon}>
            <Popup>
              <div className="text-xs space-y-1.5">
                <div className="font-bold text-amber-800">Roadwork: {rw.title}</div>
                {rw.diversion_note && <div>Diversion: {rw.diversion_note}</div>}
                <a
                  href={`/report?category=obstruction_into_traffic&lat=${rw.lat}&lng=${rw.lng}&title=${encodeURIComponent(`Missing barrier at roadwork: ${rw.title}`)}`}
                  className="inline-block font-semibold text-[#1D4ED8] underline"
                >
                  Report a problem here
                </a>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}

function FollowRider({ pos }: { pos: [number, number] | null }) {
  const map = useMap();
  useEffect(() => {
    if (pos) {
      map.flyTo(pos, Math.max(map.getZoom(), 16), { duration: 0.6 });
    }
  }, [pos, map]);
  return null;
}

/**
 * Live moving rider radar map with 150 m hazard detection perimeter for Ride Mode.
 */
export function RideRadarMap({
  riderPos,
  routeTrail = [],
  cases = [],
  roadworks = [],
  center = DEFAULT_CENTER,
}: {
  riderPos: [number, number] | null;
  routeTrail?: Array<[number, number]>;
  cases: CaseSummary[];
  roadworks?: Roadwork[];
  center?: [number, number];
}) {
  const mapCenter = riderPos || center;
  return (
    <div className="w-full h-[280px] sm:h-[320px] rounded-2xl border border-white/15 overflow-hidden bg-slate-900">
      <MapContainer center={mapCenter} zoom={15} className="w-full h-full z-10">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FollowRider pos={riderPos} />
        {routeTrail.length >= 2 && (
          <Polyline
            positions={routeTrail}
            pathOptions={{ color: "#38BDF8", weight: 4, dashArray: "6 6" }}
          />
        )}
        {riderPos && (
          <>
            <Circle
              center={riderPos}
              radius={150}
              pathOptions={{
                color: "#F59E0B",
                fillColor: "#F59E0B",
                fillOpacity: 0.14,
                weight: 2,
              }}
            />
            <Marker position={riderPos} icon={riderIcon}>
              <Popup>
                <div className="text-xs font-bold text-emerald-800">
                  Active Rider · 150 m Radar Perimeter
                </div>
              </Popup>
            </Marker>
          </>
        )}
        {cases.map((c) => (
          <Marker
            key={c.id}
            position={[c.lat, c.lng]}
            icon={createPriorityIcon(c.priority_band)}
          >
            <Popup>
              <div className="text-xs space-y-1">
                <div className="font-bold text-[#07122b]">{c.public_id}</div>
                <div>{c.title}</div>
              </div>
            </Popup>
          </Marker>
        ))}
        {roadworks.map((rw) => (
          <Marker key={rw.id} position={[rw.lat, rw.lng]} icon={roadworkIcon}>
            <Popup>
              <div className="text-xs font-bold text-amber-800">Roadwork: {rw.title}</div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}

function RouteClickEvents({ onAddPoint }: { onAddPoint: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onAddPoint(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
    },
  });
  return null;
}

function FitRouteBounds({ route }: { route: Array<[number, number]> }) {
  const map = useMap();
  useEffect(() => {
    if (route.length >= 2) {
      map.fitBounds(L.latLngBounds(route), { padding: [40, 40], maxZoom: 16 });
    }
  }, [route, map]);
  return null;
}

export function RouteCheckMap({
  route,
  onAddPoint,
  hazards = [],
  center = DEFAULT_CENTER,
}: {
  route: Array<[number, number]>;
  onAddPoint: (lat: number, lng: number) => void;
  hazards?: CaseSummary[];
  center?: [number, number];
}) {
  return (
    <div className="w-full h-[380px] rounded-xl border border-slate-200/80 overflow-hidden bg-slate-100">
      <MapContainer center={center} zoom={15} className="w-full h-full z-10">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <RouteClickEvents onAddPoint={onAddPoint} />
        <FitRouteBounds route={route} />
        {route.length >= 2 && (
          <Polyline positions={route} pathOptions={{ color: "#1D4ED8", weight: 4 }} />
        )}
        {route.map((pt, idx) => (
          <Marker key={idx} position={pt} icon={pinIcon} />
        ))}
        {hazards.map((h) => (
          <Marker key={h.id} position={[h.lat, h.lng]} icon={createPriorityIcon(h.priority_band)}>
            <Popup>
              <div className="text-xs font-semibold">
                {h.public_id}: {h.title}
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}

function PinEvents({ onChange }: { onChange: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onChange(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
    },
  });
  return null;
}

function RecenterMap({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng]);
  }, [lat, lng, map]);
  return null;
}

const pinIcon = L.divIcon({
  className: "pp-marker-icon",
  iconSize: [32, 32],
  iconAnchor: [16, 32],
  html: `<div style="width:24px;height:24px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:#1D4ED8;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.4);"></div>`,
});

export function DraggablePinMap({
  lat,
  lng,
  onChange,
  heightClass = "h-72",
}: {
  lat: number;
  lng: number;
  onChange: (lat: number, lng: number) => void;
  heightClass?: string;
}) {
  return (
    <div className={`w-full ${heightClass} rounded-xl border border-slate-200/80 overflow-hidden bg-slate-100`}>
      <MapContainer center={[lat, lng]} zoom={16} className="w-full h-full z-10">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <RecenterMap lat={lat} lng={lng} />
        <PinEvents onChange={onChange} />
        <Marker
          position={[lat, lng]}
          draggable
          icon={pinIcon}
          eventHandlers={{
            dragend(e) {
              const m = e.target as L.Marker;
              const pos = m.getLatLng();
              onChange(Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6)));
            },
          }}
        />
      </MapContainer>
    </div>
  );
}
