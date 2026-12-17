import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Navigation, Play, ShieldCheck, Square, Volume2, VolumeX } from "lucide-react";
import { api } from "../api/client";
import { CATEGORY_LABEL } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { RideRadarMap } from "../components/CaseMap";
import { ShaderLinesCanvas } from "../components/ui/ShaderLinesCanvas";
import { DotMatrixLoader } from "../components/ui/DotMatrix";
import { LiquidMetalButton } from "../components/ui/LiquidMetal";
import { TextureCard } from "../components/ui/TextureCard";
import { SpringSwitch } from "../components/ui/WatermelonControls";
import { HelmetMandatorySign, PageHeading } from "../components/ui/RoadSafetySymbols";
import { useToast } from "../components/ui/Toast";
import { celebrateSafety } from "../lib/utils";

function haversineM(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dp = ((lat2 - lat1) * Math.PI) / 180;
  const dl = ((lng2 - lng1) * Math.PI) / 180;
  const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function bearingDeg(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dl = ((lng2 - lng1) * Math.PI) / 180;
  const y = Math.sin(dl) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

function isAfterSunsetIST(): boolean {
  const hourStr = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    hour12: false,
  }).format(new Date());
  const hour = Number(hourStr);
  return hour >= 18 || hour < 6;
}

export function RidePage() {
  const { lang, t, formatRiderAlert } = useI18n();
  const { toast } = useToast();

  const [riderHelmet, setRiderHelmet] = useState(false);
  const [pillionChecked, setPillionChecked] = useState(false);
  const [active, setActive] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [muted, setMuted] = useState(false);
  const [lastAlert, setLastAlert] = useState<string>(
    "Ready. Complete helmet check, then start Live GPS or Simulate Route."
  );
  const [currentPos, setCurrentPos] = useState<[number, number] | null>(null);
  const [nearestDistM, setNearestDistM] = useState<number | null>(null);

  const spokenIdsRef = useRef<Set<string>>(new Set());
  const prevPosRef = useRef<[number, number] | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const simTimerRef = useRef<number | null>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  const { data: meta } = useQuery({ queryKey: ["meta"], queryFn: api.getMeta });
  const { data: casesData } = useQuery({
    queryKey: ["ride-cases"],
    queryFn: () => api.listCases({ page_size: 200 }),
  });
  const { data: roadworks } = useQuery({
    queryKey: ["ride-roadworks"],
    queryFn: () => api.getRoadworks(true),
  });

  const openCases = useMemo(
    () =>
      (casesData?.items || []).filter(
        (c) => c.status !== "verified_closed" && c.status !== "rejected"
      ),
    [casesData]
  );

  // Build simulation waypoints dynamically from live open ward cases (zero hardcoded route coordinates)
  const dynamicSimRoute = useMemo<Array<[number, number]>>(() => {
    const center: [number, number] = meta
      ? [meta.map_center.lat, meta.map_center.lng]
      : [22.7196, 75.8577];
    if (openCases.length === 0) {
      return [center];
    }
    const targets = openCases.slice(0, 5);
    const pts: Array<[number, number]> = [center];
    for (const c of targets) {
      // Approach point ~90m south of hazard, then pass through hazard zone
      pts.push([Number((c.lat - 0.0008).toFixed(6)), Number(c.lng.toFixed(6))]);
      pts.push([c.lat, c.lng]);
    }
    return pts;
  }, [meta, openCases]);

  const checklistDone = riderHelmet && pillionChecked;
  const celebratedChecklistRef = useRef(false);

  useEffect(() => {
    if (checklistDone && !celebratedChecklistRef.current) {
      celebratedChecklistRef.current = true;
      celebrateSafety("HELMET ON!");
    } else if (!checklistDone) {
      celebratedChecklistRef.current = false;
    }
  }, [checklistDone]);

  const speak = (text: string) => {
    setLastAlert(text);
    if (!muted && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang === "hi" ? "hi-IN" : "en-IN";
      u.rate = 1.04;
      window.speechSynthesis.speak(u);
    }
  };

  const evaluatePosition = (lat: number, lng: number, heading?: number | null) => {
    setCurrentPos([lat, lng]);
    let effHeading = heading ?? null;
    if (effHeading === null && prevPosRef.current) {
      const moved = haversineM(prevPosRef.current[0], prevPosRef.current[1], lat, lng);
      if (moved > 5) {
        effHeading = bearingDeg(prevPosRef.current[0], prevPosRef.current[1], lat, lng);
      }
    }
    prevPosRef.current = [lat, lng];

    const darkTime = isAfterSunsetIST();

    // Compute closest open hazard distance for live HUD meter
    let closest = Infinity;
    const candidates: Array<{ key: string; msg: string; score: number }> = [];
    for (const c of openCases) {
      const dist = haversineM(lat, lng, c.lat, c.lng);
      if (dist < closest) closest = dist;
      if (spokenIdsRef.current.has(c.public_id)) continue;
      if (dist > 150) continue;
      if (effHeading !== null) {
        const b = bearingDeg(lat, lng, c.lat, c.lng);
        const diff = Math.abs(((b - effHeading + 540) % 360) - 180);
        if (diff > 75 && dist > 35) continue;
      }
      const isDarkBoost = darkTime && c.category === "poor_lighting";
      const priority = c.priority_score + (isDarkBoost ? 40 : 0);
      const catLabel = CATEGORY_LABEL[c.category] || c.category;
      candidates.push({
        key: c.public_id,
        msg: formatRiderAlert({
          category: c.category,
          categoryLabel: catLabel,
          distanceM: dist,
          title: c.title,
          isDarkBoost,
        }),
        score: priority,
      });
    }

    for (const rw of roadworks || []) {
      const rwKey = `rw-${rw.id}`;
      const dist = haversineM(lat, lng, rw.lat, rw.lng);
      if (dist < closest) closest = dist;
      if (spokenIdsRef.current.has(rwKey)) continue;
      if (dist <= 150) {
        candidates.push({
          key: rwKey,
          msg: formatRiderAlert({
            category: "roadwork",
            categoryLabel: "Roadwork",
            distanceM: dist,
            title: rw.title,
            isDarkBoost: false,
            isRoadwork: true,
          }),
          score: 90,
        });
      }
    }

    setNearestDistM(Number.isFinite(closest) ? Math.round(closest) : null);

    if (candidates.length > 0) {
      candidates.sort((a, b) => b.score - a.score);
      const top = candidates[0];
      spokenIdsRef.current.add(top.key);
      speak(top.msg);
    }
  };

  const stopRide = () => {
    setActive(false);
    setSimulating(false);
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (simTimerRef.current !== null) {
      window.clearInterval(simTimerRef.current);
      simTimerRef.current = null;
    }
    if (wakeLockRef.current) {
      wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
    }
  };

  useEffect(() => () => stopRide(), []);

  const requestWakeLock = async () => {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const nav = navigator as any;
      if (nav.wakeLock?.request) {
        wakeLockRef.current = await nav.wakeLock.request("screen");
      }
    } catch {
      // Wake lock optional
    }
  };

  const startLiveRide = async () => {
    if (!navigator.geolocation) {
      setLastAlert("GPS is unavailable on this browser. Try Simulate Route.");
      toast("GPS unavailable on this browser.", "error");
      return;
    }
    spokenIdsRef.current.clear();
    prevPosRef.current = null;
    setActive(true);
    setSimulating(false);
    await requestWakeLock();
    speak(
      lang === "hi"
        ? "राइड मोड शुरू हो गया है। आगे 150 मीटर के खतरों की निगरानी चालू है।"
        : "Ride mode started. Watching for hazards within 150 meters."
    );
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => evaluatePosition(pos.coords.latitude, pos.coords.longitude, pos.coords.heading),
      () => setLastAlert("Waiting for GPS signal..."),
      { enableHighAccuracy: true, maximumAge: 3000 }
    );
  };

  const startSimulatedRide = async () => {
    spokenIdsRef.current.clear();
    prevPosRef.current = null;
    setActive(true);
    setSimulating(true);
    await requestWakeLock();
    let idx = 0;
    const route = dynamicSimRoute;
    evaluatePosition(route[0][0], route[0][1], null);
    simTimerRef.current = window.setInterval(() => {
      idx += 1;
      if (idx >= route.length) {
        stopRide();
        const doneMsg =
          lang === "hi"
            ? "राइड सिमुलेशन सुरक्षित रूप से पूरा हुआ।"
            : "Simulated route complete. Safe arrival!";
        setLastAlert(doneMsg);
        toast(doneMsg, "success");
        celebrateSafety("SAFE RIDE!");
        return;
      }
      const [lat, lng] = route[idx];
      evaluatePosition(lat, lng, null);
    }, 2200);
  };

  const mapCenter: [number, number] = meta
    ? [meta.map_center.lat, meta.map_center.lng]
    : [22.7196, 75.8577];

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 sm:py-8 space-y-6">
      <PageHeading
        eyebrow={`RIDER CO-PILOT · 150 M VOICE RADAR (${lang === "hi" ? "हिंदी" : "EN"})`}
        title={t("ride.title")}
        subtitle={t("ride.subtitle")}
        symbol={<HelmetMandatorySign className="w-8 h-8" />}
      />

      {/* Watermelon UI Tactile Helmet Checklist */}
      {!active && (
        <TextureCard accent={checklistDone ? "emerald" : "amber"} beam={checklistDone}>
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#07122b] flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-600" />
                <span>{t("ride.helmetTitle")}</span>
              </h2>
              <span className="text-xs font-medium text-slate-500">
                Self-declared checklist (not AI detection)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl bg-slate-50/90 border border-slate-200/80 px-4 py-2.5">
                <SpringSwitch
                  checked={riderHelmet}
                  onChange={setRiderHelmet}
                  label="Rider helmet strapped"
                  description="Chin strap fastened securely"
                />
              </div>
              <div className="rounded-xl bg-slate-50/90 border border-slate-200/80 px-4 py-2.5">
                <SpringSwitch
                  checked={pillionChecked}
                  onChange={setPillionChecked}
                  label="Pillion helmet checked"
                  description="Confirmed for passenger (if any)"
                />
              </div>
            </div>
          </div>
        </TextureCard>
      )}

      {/* Obsidian Cockpit HUD + Live Moving 150m Radar Map */}
      <motion.section
        layout
        className="pp-liquid-glass-dark relative overflow-hidden rounded-3xl border border-white/15 p-5 sm:p-7 text-white space-y-5"
      >
        <ShaderLinesCanvas className={active ? "opacity-90" : "opacity-45"} />

        <div className="relative z-10 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <DotMatrixLoader
                pattern={active ? "radar-arc" : "pulse-ladder"}
                tone={active ? "emerald" : "amber"}
                size={4}
              />
              <div>
                <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-slate-400">
                  Telemetry Mode
                </div>
                <div className="text-xs font-bold uppercase tracking-wider text-sky-300">
                  {simulating
                    ? "Simulated Route Active"
                    : active
                      ? "Live GPS Radar Active"
                      : `Standby · ${openCases.length} Hazards Loaded`}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {nearestDistM !== null && (
                <span
                  className={`px-3 py-1.5 rounded-xl font-mono text-xs font-bold border ${
                    nearestDistM <= 150
                      ? "bg-red-500/20 border-red-400/50 text-red-200 animate-pulse"
                      : "bg-white/10 border-white/15 text-sky-200"
                  }`}
                >
                  Nearest: {nearestDistM} m
                </span>
              )}
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold transition-colors"
              >
                {muted ? (
                  <VolumeX className="w-4 h-4 text-red-300" />
                ) : (
                  <Volume2 className="w-4 h-4 text-emerald-300" />
                )}
                <span>{muted ? "Muted" : "Voice On"}</span>
              </button>
            </div>
          </div>

          {/* Live Moving 150m Radar Map */}
          <RideRadarMap
            riderPos={currentPos}
            routeTrail={simulating ? dynamicSimRoute : []}
            cases={openCases}
            roadworks={roadworks || []}
            center={mapCenter}
          />

          {/* LED Alert Readout */}
          <div className="pp-led-matrix-bg rounded-2xl border border-slate-700/80 p-4 sm:p-5 min-h-[84px] flex items-center justify-between gap-4">
            <div className="text-base sm:text-xl font-bold leading-snug text-amber-200 font-mono">
              {lastAlert}
            </div>
          </div>

          {currentPos && (
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 px-3.5 py-1 text-xs font-mono text-sky-200">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>
                GPS {currentPos[0].toFixed(5)}, {currentPos[1].toFixed(5)}
              </span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3">
            {!active ? (
              <>
                <LiquidMetalButton
                  variant="cobalt"
                  size="lg"
                  disabled={!checklistDone}
                  onClick={startLiveRide}
                  className="flex-1"
                >
                  <Navigation className="w-5 h-5" />
                  <span>{t("ride.startLive")}</span>
                </LiquidMetalButton>
                <button
                  type="button"
                  disabled={!checklistDone}
                  onClick={startSimulatedRide}
                  className="min-h-[52px] flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-base disabled:opacity-40 transition-colors shadow-lg"
                >
                  <Play className="w-5 h-5" />
                  <span>{t("ride.simulate")}</span>
                </button>
              </>
            ) : (
              <LiquidMetalButton
                variant="crimson"
                size="lg"
                onClick={stopRide}
                className="w-full"
              >
                <Square className="w-4 h-4" />
                <span>{t("ride.stop")}</span>
              </LiquidMetalButton>
            )}
          </div>
        </div>
      </motion.section>
    </div>
  );
}
