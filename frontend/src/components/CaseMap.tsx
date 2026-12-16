import { useEffect } from "react";
import L from "leaflet";
import "leaflet.markercluster";
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { BAND_STYLE, CATEGORY_LABEL, STATUS_LABEL } from "../lib/format";
import type { CaseSummary, Roadwork } from "../types";

const DEFAULT_CENTER: [number, number] = [22.7196, 75.8577];

function createPriorityIcon(band: CaseSummary["priority_band"]) {
  const s = BAND_STYLE[band] || BAND_STYLE.low;
  return L.divIcon({
    className: "pp-marker-icon",
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: `<div style="width:28px;height:28px;border-radius:6px;background:${s.marker};color:#fff;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,0.35);">${s.shape}</div>`,
  });
}

function ClusterLayer({
  cases,
  onSelectCase,
}: {
  cases: CaseSummary[];
  onSelectCase?: (c: CaseSummary) => void;
}) {
  const map = useMap();

  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const clusterGroup = (L as any).markerClusterGroup({
      showCoverageOnHover: false,
      maxClusterRadius: 45,
    });

    cases.forEach((c) => {
      const marker = L.marker([c.lat, c.lng], {
        icon: createPriorityIcon(c.priority_band),
        title: `${c.public_id}: ${c.title}`,
      });

      const bandLabel = BAND_STYLE[c.priority_band]?.label || c.priority_band;
      const catLabel = CATEGORY_LABEL[c.category] || c.category;
      const statusLabel = STATUS_LABEL[c.status] || c.status;

      const popupHtml = `
        <div style="min-width:200px;font-family:Inter,sans-serif;">
          <div style="font-size:11px;color:#64748B;font-weight:600;">${c.public_id} · ${bandLabel}</div>
          <div style="font-size:14px;font-weight:600;color:#0B2A5B;margin:2px 0;">${c.title}</div>
          <div style="font-size:12px;color:#1E293B;">${catLabel} · ${statusLabel}</div>
          <a href="/cases/${c.public_id}" style="display:inline-block;margin-top:6px;font-size:12px;font-weight:600;color:#1D4ED8;text-decoration:underline;">View case</a>
        </div>
      `;
      marker.bindPopup(popupHtml);
      if (onSelectCase) {
        marker.on("click", () => onSelectCase(c));
      }
      clusterGroup.addLayer(marker);
    });

    map.addLayer(clusterGroup);
    return () => {
      map.removeLayer(clusterGroup);
    };
  }, [cases, map, onSelectCase]);

  return null;
}

const roadworkIcon = L.divIcon({
  className: "pp-marker-icon",
  iconSize: [28, 28],
  iconAnchor: [14, 14],
  html: `<div style="width:28px;height:28px;border-radius:6px;background:#D97706;color:#fff;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,0.35);">RW</div>`,
});

export function CaseClusterMap({
  cases,
  roadworks = [],
  center = DEFAULT_CENTER,
  zoom = 14,
  heightClass = "h-[480px]",
  onSelectCase,
}: {
  cases: CaseSummary[];
  roadworks?: Roadwork[];
  center?: [number, number];
  zoom?: number;
  heightClass?: string;
  onSelectCase?: (c: CaseSummary) => void;
}) {
  return (
    <div className={`w-full ${heightClass} rounded border border-[#E2E8F0] overflow-hidden bg-slate-100`}>
      <MapContainer center={center} zoom={zoom} className="w-full h-full z-10">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <ClusterLayer cases={cases} onSelectCase={onSelectCase} />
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

function RouteClickEvents({ onAddPoint }: { onAddPoint: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onAddPoint(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
    },
  });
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
    <div className="w-full h-[380px] rounded border border-[#E2E8F0] overflow-hidden bg-slate-100">
      <MapContainer center={center} zoom={15} className="w-full h-full z-10">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <RouteClickEvents onAddPoint={onAddPoint} />
        {route.length >= 2 && (
          <Polyline positions={route} pathOptions={{ color: "#1D4ED8", weight: 4 }} />
        )}
        {route.map((pt, idx) => (
          <Marker key={idx} position={pt} icon={pinIcon} />
        ))}
        {hazards.map((h) => (
          <Marker key={h.id} position={[h.lat, h.lng]} icon={createPriorityIcon(h.priority_band)}>
            <Popup>
              <div className="text-xs font-semibold">{h.public_id}: {h.title}</div>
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
    <div className={`w-full ${heightClass} rounded border border-[#E2E8F0] overflow-hidden bg-slate-100`}>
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
