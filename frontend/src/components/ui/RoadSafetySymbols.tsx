import React from "react";
import { cn } from "../../lib/utils";

/**
 * Custom PagPahiya Brand Emblem:
 * Road Shield + Pag (pedestrian zebra crossing stripes) + Pahiya (spoked two-wheeler wheel) + Beacon.
 */
export function PagPahiyaLogo({ className = "w-10 h-10" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="ppShieldGrad" x1="6" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#071636" />
          <stop offset="55%" stopColor="#1D4ED8" />
          <stop offset="100%" stopColor="#0284C7" />
        </linearGradient>
        <linearGradient id="ppWheelGrad" x1="15" y1="14" x2="33" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
      </defs>
      {/* Shield outline */}
      <path
        d="M24 3L41 9.8V22.8C41 33.7 33.7 42.2 24 45C14.3 42.2 7 33.7 7 22.8V9.8L24 3Z"
        fill="url(#ppShieldGrad)"
        stroke="#E2E8F0"
        strokeOpacity="0.45"
        strokeWidth="1.5"
      />
      {/* Top reflective beacon arc */}
      <path
        d="M17 11.2C19.1 10.1 21.5 9.5 24 9.5C26.5 9.5 28.9 10.1 31 11.2"
        stroke="#38BDF8"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeOpacity="0.85"
      />
      {/* Pahiya (two-wheeler spoked wheel) */}
      <circle cx="24" cy="22.5" r="8.2" stroke="url(#ppWheelGrad)" strokeWidth="2.6" />
      <path
        d="M24 14.8V30.2M16.3 22.5H31.7M18.6 17.1L29.4 27.9M29.4 17.1L18.6 27.9"
        stroke="#FEF3C7"
        strokeWidth="1.15"
        strokeOpacity="0.8"
      />
      <circle cx="24" cy="22.5" r="2.6" fill="#10B981" stroke="#FFFFFF" strokeWidth="1.2" />
      {/* Pag (pedestrian zebra-crossing bars at base) */}
      <rect x="14.5" y="33.5" width="4.5" height="2.4" rx="1.2" fill="#FFFFFF" />
      <rect x="21.75" y="33.5" width="4.5" height="2.4" rx="1.2" fill="#FFFFFF" />
      <rect x="29" y="33.5" width="4.5" height="2.4" rx="1.2" fill="#FFFFFF" />
    </svg>
  );
}

/** Indian IRC Cautionary Hazard Triangle Sign */
export function WarningTriangleSign({ className = "w-7 h-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <path
        d="M18 4L33 30H3L18 4Z"
        fill="#FEF2F2"
        stroke="#DC2626"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <path d="M18 13.5V21" stroke="#0F172A" strokeWidth="2.8" strokeLinecap="round" />
      <circle cx="18" cy="25.5" r="1.7" fill="#0F172A" />
    </svg>
  );
}

/** Mandatory Blue Circular Helmet Rider Sign */
export function HelmetMandatorySign({ className = "w-7 h-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <circle cx="18" cy="18" r="15" fill="#1D4ED8" stroke="#FFFFFF" strokeWidth="2" />
      <path
        d="M10.5 20.5C10.5 14.5 14 10.5 18.8 10.5C23.5 10.5 26.5 13.8 26.5 18.5V21.5C26.5 23.2 25.1 24.5 23.4 24.5H13.5C11.8 24.5 10.5 23.2 10.5 21.5V20.5Z"
        fill="#FFFFFF"
      />
      <path d="M19.5 14.8H26.2V19H20.8C19.8 19 19.2 18.2 19.3 17.2L19.5 14.8Z" fill="#0B2A5B" />
      <path d="M13 24.5L15.5 27.2H20.5" stroke="#FDE047" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/** Indian IRC School Crossing Cautionary Sign */
export function SchoolZoneSign({ className = "w-7 h-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <path
        d="M18 4L33 30H3L18 4Z"
        fill="#FFFBEB"
        stroke="#DC2626"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <circle cx="15.5" cy="15.5" r="2.1" fill="#0F172A" />
      <path d="M15.5 18.2V23.2M15.5 19.8L12.5 22M15.5 23.2L13 27M15.5 23.2L18 27" stroke="#0F172A" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="21.5" cy="17.2" r="1.7" fill="#0F172A" />
      <path d="M21.5 19.5V23.5M21.5 23.5L19.8 27M21.5 23.5L23.5 27" stroke="#0F172A" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

/** Informatory Blue Zebra Crossing / Pedestrian Sign */
export function ZebraCrossingSign({ className = "w-7 h-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <rect x="3" y="3" width="30" height="30" rx="7" fill="#1D4ED8" stroke="#FFFFFF" strokeWidth="2" />
      <path d="M18 8L28.5 26H7.5L18 8Z" fill="#FFFFFF" />
      <circle cx="18" cy="14" r="1.8" fill="#0B2A5B" />
      <path d="M18 16.5V20.5M18 18L15.5 19.8M18 18L20.5 19.8M18 20.5L16 24M18 20.5L20.2 24" stroke="#0B2A5B" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M10.5 25H13.5M16.5 25H19.5M22.5 25H25.5" stroke="#0B2A5B" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/** Dark Spot / Streetlight Outage Sign */
export function DarkSpotLampSign({ className = "w-7 h-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <circle cx="18" cy="18" r="15" fill="#0F172A" stroke="#F59E0B" strokeWidth="2.2" />
      <path d="M13 28V12.5C13 10.6 14.6 9 16.5 9H22.5" stroke="#CBD5E1" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M20.5 9H25.5L24.5 12H21.5L20.5 9Z" fill="#F59E0B" />
      <path d="M19.5 15L17.5 19M23 15.5V19.5M26.5 15L28 19" stroke="#FDE047" strokeWidth="1.5" strokeLinecap="round" strokeDasharray="2 2" />
    </svg>
  );
}

/** Reflective Highway Roadwork Cone Sign */
export function RoadworkConeSign({ className = "w-7 h-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <path d="M18 5L27.5 28H8.5L18 5Z" fill="#F97316" stroke="#9A3412" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M14.3 14.5H21.7L23 18H13L14.3 14.5Z" fill="#FFFFFF" />
      <path d="M11.6 21.5H24.4L25.6 24.8H10.4L11.6 21.5Z" fill="#FFFFFF" />
      <rect x="6" y="28" width="24" height="3.2" rx="1.6" fill="#0F172A" />
    </svg>
  );
}

/** Emerald Verified Safe Highway Shield Sign */
export function VerifiedSafeShieldSign({ className = "w-7 h-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <path
        d="M18 3.5L30.5 8.5V18C30.5 25.8 25.2 31.8 18 33.8C10.8 31.8 5.5 25.8 5.5 18V8.5L18 3.5Z"
        fill="#059669"
        stroke="#A7F3D0"
        strokeWidth="2"
      />
      <path
        d="M12.5 18.5L16.2 22.2L24 14.2"
        stroke="#FFFFFF"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Advanced Smart-City IoT LED Matrix Traffic Light Signal Pillar.
 * Features brushed gunmetal aluminum chassis, integrated digital LED status header,
 * recessed cylindrical sun-hood visors, authentic LED diode-grid lenses, and striped smart-pole.
 */
export function TrafficSignalPost({
  side,
  activeLight = "red",
  badgeText,
  onToggle,
}: {
  side: "left" | "right";
  activeLight?: "red" | "amber" | "green";
  badgeText?: string;
  onToggle?: () => void;
}) {
  const redOn = activeLight === "red";
  const amberOn = activeLight === "amber";
  const greenOn = activeLight === "green";

  const statusLabel = badgeText || (redOn ? "STOP" : amberOn ? "SLOW" : "SAFE");

  return (
    <button
      type="button"
      onClick={onToggle}
      title={
        redOn
          ? "Smart Signal: RED — Active high-priority hazards (click to cycle signal)"
          : amberOn
            ? "Smart Signal: AMBER — Caution near schools & dark zones (click to cycle)"
            : "Smart Signal: GREEN — Verified Proof of Safety target (click to cycle)"
      }
      aria-label={`${side} traffic signal light (${activeLight})`}
      className="group relative flex flex-col items-center justify-center select-none bg-transparent border-0 p-0 cursor-pointer focus-visible:outline-none"
    >
      {/* Volumetric ambient LED bloom */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute -inset-8 rounded-full blur-3xl transition-all duration-500 ${
          redOn
            ? "bg-red-500/32 opacity-95"
            : amberOn
              ? "bg-amber-400/32 opacity-95"
              : "bg-emerald-500/32 opacity-95"
        }`}
      />

      <div className="relative z-10 flex flex-col items-center">
        {/* Top IoT telemetry antenna & solar sensor cap */}
        <div className="flex flex-col items-center">
          <span
            className={`h-2 w-2 rounded-full mb-0.5 ${
              redOn
                ? "bg-red-400 shadow-[0_0_8px_rgba(248,113,113,0.95)] animate-ping"
                : amberOn
                  ? "bg-amber-300 shadow-[0_0_8px_rgba(251,191,36,0.95)]"
                  : "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.95)]"
            }`}
          />
          <div className="h-2.5 w-11 rounded-t-xl bg-gradient-to-b from-slate-500 via-slate-700 to-slate-900 border-x border-t border-slate-400/50" />
        </div>

        {/* Machined Smart-City Aluminum Signal Chassis */}
        <div className="relative flex flex-col items-center gap-3 rounded-[24px] bg-gradient-to-b from-[#1e293b] via-[#0b1324] to-[#040812] px-3 py-3.5 border border-slate-600/80 shadow-[0_26px_54px_-12px_rgba(2,6,23,0.82),inset_0_1px_1px_rgba(255,255,255,0.22)] group-hover:scale-[1.03] transition-transform">
          {/* Corner hex rivets */}
          <span aria-hidden="true" className="absolute top-2 left-2 h-1 w-1 rounded-full bg-slate-500" />
          <span aria-hidden="true" className="absolute top-2 right-2 h-1 w-1 rounded-full bg-slate-500" />
          <span aria-hidden="true" className="absolute bottom-2 left-2 h-1 w-1 rounded-full bg-slate-500" />
          <span aria-hidden="true" className="absolute bottom-2 right-2 h-1 w-1 rounded-full bg-slate-500" />

          {/* Digital LED Matrix Status Display */}
          <div className="pp-led-matrix-bg w-full rounded-lg border border-slate-700/90 px-2 py-1 text-center shadow-inner">
            <span
              className={`block font-mono text-[10px] font-extrabold tracking-[0.2em] ${
                redOn
                  ? "text-red-400 drop-shadow-[0_0_6px_rgba(248,113,113,0.95)]"
                  : amberOn
                    ? "text-amber-300 drop-shadow-[0_0_6px_rgba(251,191,36,0.95)]"
                    : "text-emerald-300 drop-shadow-[0_0_6px_rgba(52,211,153,0.95)]"
              }`}
            >
              {statusLabel}
            </span>
          </div>

          {/* 3 Recessed Hooded LED Matrix Lenses */}
          {[
            {
              key: "red",
              on: redOn,
              housingBg: "bg-[#1a070b]",
              litClass:
                "bg-gradient-to-br from-rose-300 via-red-500 to-red-700 shadow-[0_0_26px_7px_rgba(239,68,68,0.95),inset_0_2px_6px_rgba(255,255,255,0.65)]",
              offClass: "bg-red-950/65 opacity-45",
              dotColor: "rgba(255,220,220,0.45)",
            },
            {
              key: "amber",
              on: amberOn,
              housingBg: "bg-[#1a1305]",
              litClass:
                "bg-gradient-to-br from-yellow-200 via-amber-400 to-amber-600 shadow-[0_0_26px_7px_rgba(245,158,11,0.95),inset_0_2px_6px_rgba(255,255,255,0.7)]",
              offClass: "bg-amber-950/65 opacity-40",
              dotColor: "rgba(255,248,200,0.45)",
            },
            {
              key: "green",
              on: greenOn,
              housingBg: "bg-[#051a12]",
              litClass:
                "bg-gradient-to-br from-emerald-200 via-emerald-500 to-emerald-700 shadow-[0_0_26px_7px_rgba(16,185,129,0.95),inset_0_2px_6px_rgba(255,255,255,0.65)]",
              offClass: "bg-emerald-950/65 opacity-40",
              dotColor: "rgba(210,255,235,0.45)",
            },
          ].map((lens) => (
            <div key={lens.key} className="relative">
              {/* Curved 3D upper sun-hood visor */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-1.5 -inset-x-1 h-5 rounded-t-full border-t-[3px] border-x-2 border-slate-700 bg-gradient-to-b from-slate-900/90 to-transparent z-20"
              />
              {/* Outer beveled ring */}
              <div
                className={`relative h-12 w-12 xl:h-14 xl:w-14 rounded-full ${lens.housingBg} p-1.5 border-2 border-slate-700/90 shadow-[inset_0_4px_10px_rgba(0,0,0,0.9)] overflow-hidden`}
              >
                {/* Glowing LED core with diode dot-matrix texture */}
                <span
                  className={`relative block h-full w-full rounded-full transition-all duration-300 overflow-hidden ${
                    lens.on ? `${lens.litClass} animate-pulse` : lens.offClass
                  }`}
                >
                  {/* Realistic LED diode grid inside lens */}
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full"
                    style={{
                      backgroundImage: `radial-gradient(${lens.dotColor} 1.1px, transparent 1.1px)`,
                      backgroundSize: "5px 5px",
                    }}
                  />
                  {/* Curved glass specular reflection */}
                  <span
                    aria-hidden="true"
                    className="absolute top-1 left-2 right-2 h-2.5 rounded-full bg-gradient-to-b from-white/55 to-transparent"
                  />
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Metallic Smart-Pole Collar + Reflective Highway Chevrons */}
        <div className="h-2.5 w-7 rounded-b-md bg-gradient-to-b from-slate-600 to-slate-800 border-x border-b border-slate-500/60" />
        <div className="h-16 w-4 bg-gradient-to-r from-slate-800 via-slate-500 to-slate-900 border-x border-slate-700 flex flex-col justify-evenly overflow-hidden shadow-md">
          <span className="block h-2 w-full bg-amber-400/95 -skew-y-12" />
          <span className="block h-2 w-full bg-amber-400/95 -skew-y-12" />
          <span className="block h-2 w-full bg-amber-400/95 -skew-y-12" />
        </div>
        {/* Bolted steel base flange */}
        <div className="h-2.5 w-12 rounded-full bg-gradient-to-r from-slate-700 via-slate-500 to-slate-800 border border-slate-600 shadow-lg" />
      </div>
    </button>
  );
}

/**
 * Executive editorial PageHeading with road-safety icon, eyebrow kicker, display typography, and accent rule.
 */
export function PageHeading({
  eyebrow,
  title,
  subtitle,
  symbol,
  actions,
  dark = false,
  className,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  symbol?: React.ReactNode;
  actions?: React.ReactNode;
  dark?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col lg:flex-row lg:items-center justify-between gap-4", className)}>
      <div className="flex items-start gap-3.5">
        {symbol && (
          <div
            className={cn(
              "mt-0.5 flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border shadow-sm",
              dark
                ? "bg-white/10 border-white/15"
                : "bg-gradient-to-br from-white to-slate-100 border-slate-200/90"
            )}
          >
            {symbol}
          </div>
        )}
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "h-1.5 w-6 rounded-full",
                dark ? "bg-amber-400" : "bg-gradient-to-r from-[#1D4ED8] to-sky-400"
              )}
            />
            <span
              className={cn(
                "font-mono text-[11px] font-bold uppercase tracking-[0.18em]",
                dark ? "text-amber-300" : "text-[#1D4ED8]"
              )}
            >
              {eyebrow}
            </span>
          </div>
          <h1
            className={cn(
              "font-display text-2xl sm:text-3xl font-extrabold tracking-[-0.03em] leading-[1.12]",
              dark ? "text-white" : "text-[#07122b]"
            )}
          >
            {title}
          </h1>
          {subtitle && (
            <p className={cn("text-sm leading-relaxed max-w-2xl", dark ? "text-slate-300" : "text-slate-600")}>
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {actions && <div className="shrink-0">{actions}</div>}
    </div>
  );
}

/**
 * Structured SectionHeading with road-safety emblem and crisp executive typography.
 */
export function SectionHeading({
  eyebrow,
  title,
  subtitle,
  symbol,
  right,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  symbol?: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex items-center gap-3">
        {symbol && (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white border border-slate-200/90 shadow-sm">
            {symbol}
          </div>
        )}
        <div>
          {eyebrow && (
            <div className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#1D4ED8]">
              {eyebrow}
            </div>
          )}
          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#07122b] tracking-[-0.025em] leading-tight">
            {title}
          </h2>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
      </div>
      {right}
    </div>
  );
}
