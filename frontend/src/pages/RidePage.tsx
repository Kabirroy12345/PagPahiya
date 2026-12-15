import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Navigation, Play, Volume2, VolumeX } from "lucide-react";
import { api } from "../api/client";
import { CATEGORY_LABEL } from "../lib/format";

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

const DEMO_ROUTE: Array<[number, number]> = [
  [22.7190, 75.8577],
  [22.7196, 75.8577],
  [22.7204, 75.8566],
  [22.7181, 75.8604],
  [22.7161, 75.8551],
  [22.7146, 75.8621],
];

export function RidePage() {
  const [riderHelmet, setRiderHelmet] = useState(false);
  const [pillionChecked, setPillionChecked] = useState(false);
  const [active, setActive] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [muted, setMuted] = useState(false);
  const [lastAlert, setLastAlert] = useState<string>("Ready. Press Start Ride or Simulate Ride.");
  const [currentPos, setCurrentPos] = useState<[number, number] | null>(null);

  const spokenIdsRef = useRef<Set<string>>(new Set());
  const prevPosRef = useRef<[number, number] | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const simTimerRef = useRef<number | null>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  const { data: casesData } = useQuery({
    queryKey: ["ride-cases"],
    queryFn: () => api.listCases({ page_size: 200 }),
  });
  const { data: roadworks } = useQuery({
    queryKey: ["ride-roadworks"],
    queryFn: () => api.getRoadworks(true),
  });

  const openCases = (casesData?.items || []).filter(
    (c) => c.status !== "verified_closed" && c.status !== "rejected"
  );

  const speak = (text: string) => {
    setLastAlert(text);
    if (!muted && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 1.05;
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

    // Check open cases within 150 m ahead
    const candidates: Array<{ key: string; msg: string; score: number }> = [];
    for (const c of openCases) {
      if (spokenIdsRef.current.has(c.public_id)) continue;
      const dist = haversineM(lat, lng, c.lat, c.lng);
      if (dist > 150) continue;
      if (effHeading !== null) {
        const b = bearingDeg(lat, lng, c.lat, c.lng);
        const diff = Math.abs(((b - effHeading + 540) % 360) - 180);
        if (diff > 75 && dist > 35) continue;
      }
      const isDarkBoost = darkTime && c.category === "poor_lighting";
      const priority = c.priority_score + (isDarkBoost ? 40 : 0);
      const catLabel = CATEGORY_LABEL[c.category] || c.category;
      const prefix = isDarkBoost ? "Dark spot ahead" : `${catLabel} ahead`;
      candidates.push({
        key: c.public_id,
        msg: `${prefix}, ${Math.round(dist)} meters: ${c.title}`,
        score: priority,
      });
    }

    for (const rw of roadworks || []) {
      const rwKey = `rw-${rw.id}`;
      if (spokenIdsRef.current.has(rwKey)) continue;
      const dist = haversineM(lat, lng, rw.lat, rw.lng);
      if (dist <= 150) {
        candidates.push({
          key: rwKey,
          msg: `Roadwork ahead, ${Math.round(dist)} meters: ${rw.title}`,
          score: 90,
        });
      }
    }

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
      setLastAlert("GPS is unavailable on this browser. Try Simulate Ride.");
      return;
    }
    spokenIdsRef.current.clear();
    prevPosRef.current = null;
    setActive(true);
    setSimulating(false);
    await requestWakeLock();
    speak("Ride mode started. Watching for hazards within 150 meters.");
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
    evaluatePosition(DEMO_ROUTE[0][0], DEMO_ROUTE[0][1], null);
    simTimerRef.current = window.setInterval(() => {
      idx += 1;
      if (idx >= DEMO_ROUTE.length) {
        stopRide();
        setLastAlert("Demo ride simulation complete.");
        return;
      }
      const [lat, lng] = DEMO_ROUTE[idx];
      evaluatePosition(lat, lng, null);
    }, 2500);
  };

  const checklistDone = riderHelmet && pillionChecked;

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0B2A5B]">Ride Mode</h1>
        <p className="text-sm text-[#64748B]">
          Spoken warnings ~150 m ahead of open hazards and roadworks. No location history is stored.
        </p>
      </div>

      {/* Helmet reminder (self-declared) */}
      {!active && (
        <section className="bg-white border border-[#E2E8F0] rounded p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#0B2A5B]">Helmet Safety Checklist</h2>
            <span className="text-xs text-[#64748B]">Self-declared checklist (not AI detection)</span>
          </div>
          <label className="flex items-center gap-3 min-h-[44px] cursor-pointer text-sm">
            <input
              type="checkbox"
              checked={riderHelmet}
              onChange={(e) => setRiderHelmet(e.target.checked)}
              className="w-5 h-5"
            />
            <span>Rider helmet strapped securely</span>
          </label>
          <label className="flex items-center gap-3 min-h-[44px] cursor-pointer text-sm">
            <input
              type="checkbox"
              checked={pillionChecked}
              onChange={(e) => setPillionChecked(e.target.checked)}
              className="w-5 h-5"
            />
            <span>Pillion rider (if any) is wearing a helmet</span>
          </label>
        </section>
      )}

      {/* Main status screen */}
      <section className="bg-[#0B2A5B] text-white rounded p-6 space-y-5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-blue-200">
            {simulating ? "Simulated Demo Ride (Indore)" : active ? "Live GPS Active" : "Standby"}
          </span>
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="min-h-[44px] min-w-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded bg-white/10 hover:bg-white/20 text-xs font-semibold"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            <span>{muted ? "Muted" : "Voice On"}</span>
          </button>
        </div>

        <div className="text-xl sm:text-2xl font-bold leading-snug min-h-[72px]">
          {lastAlert}
        </div>

        {currentPos && (
          <div className="text-xs text-blue-200">
            Position: {currentPos[0].toFixed(5)}, {currentPos[1].toFixed(5)}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-3">
          {!active ? (
            <>
              <button
                type="button"
                disabled={!checklistDone}
                onClick={startLiveRide}
                className="min-h-[52px] flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded bg-[#1D4ED8] text-white font-bold text-base disabled:opacity-40"
              >
                <Navigation className="w-5 h-5" />
                <span>Start Ride</span>
              </button>
              <button
                type="button"
                disabled={!checklistDone}
                onClick={startSimulatedRide}
                className="min-h-[52px] flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded bg-white text-[#0B2A5B] font-bold text-base disabled:opacity-40"
              >
                <Play className="w-5 h-5" />
                <span>Simulate Ride</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={stopRide}
              className="min-h-[52px] w-full rounded bg-[#B91C1C] text-white font-bold text-base"
            >
              Stop Ride
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
