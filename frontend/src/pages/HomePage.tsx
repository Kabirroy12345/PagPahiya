import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  MapPin,
  Navigation,
  PartyPopper,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { api } from "../api/client";
import { PriorityBadge, StatusBadge } from "../components/Badges";
import { ErrorState, LoadingState } from "../components/States";
import { ShaderLinesCanvas } from "../components/ui/ShaderLinesCanvas";
import { LiquidMetalButton, MetalChip } from "../components/ui/LiquidMetal";
import { DotMatrixBanner } from "../components/ui/DotMatrix";
import { AnimatedNumber, TextureCard } from "../components/ui/TextureCard";
import { RollingText } from "../components/ui/DynamicIsland";
import {
  DarkSpotLampSign,
  HelmetMandatorySign,
  PagPahiyaLogo,
  RoadworkConeSign,
  SchoolZoneSign,
  SectionHeading,
  TrafficSignalPost,
  VerifiedSafeShieldSign,
  WarningTriangleSign,
  ZebraCrossingSign,
} from "../components/ui/RoadSafetySymbols";
import { useI18n } from "../lib/i18n";
import { CATEGORY_LABEL } from "../lib/format";
import { celebrateSafety } from "../lib/utils";

const LOOP_STEPS = [
  {
    num: "01",
    title: "Spot",
    desc: "Citizens or delivery riders pin a road hazard with GPS & photo in seconds — no login required.",
    Symbol: WarningTriangleSign,
    accent: "crimson" as const,
  },
  {
    num: "02",
    title: "Rank",
    desc: "Transparent scoring weighs severity, nearby schools/markets, supporters, and unresolved age.",
    Symbol: SchoolZoneSign,
    accent: "amber" as const,
  },
  {
    num: "03",
    title: "Warn",
    desc: "Two-wheeler riders hear 150 m spoken directional alerts (EN / हिंदी) and dark-spot warnings.",
    Symbol: HelmetMandatorySign,
    accent: "cobalt" as const,
  },
  {
    num: "04",
    title: "Fix",
    desc: "Auto-routed to Municipal, PWD, NHAI, or Panchayat with SLA deadlines and automatic escalation.",
    Symbol: RoadworkConeSign,
    accent: "amber" as const,
  },
  {
    num: "05",
    title: "Prove",
    desc: "Serious cases close only when citizen verification & video Proof of Safety show danger dropped.",
    Symbol: VerifiedSafeShieldSign,
    accent: "emerald" as const,
  },
];

const CITIZEN_TOOLS = [
  {
    to: "/ride",
    title: "Ride Mode HUD",
    badge: "150 m Voice Radar",
    desc: "Live moving radar map + mandatory helmet checklist + bilingual spoken hazard alerts.",
    Symbol: HelmetMandatorySign,
    accent: "amber" as const,
  },
  {
    to: "/schools",
    title: "School Safety Zones",
    badge: "200 m Perimeter",
    desc: "Monitor hazards outside school gates and run guided safety-walk checklists with parents.",
    Symbol: SchoolZoneSign,
    accent: "cobalt" as const,
  },
  {
    to: "/walk",
    title: "Pedestrian Walk Check",
    badge: "30 m Corridor Score",
    desc: "Inspect walking paths for missing zebra crossings, blocked footpaths, and dark stretches.",
    Symbol: ZebraCrossingSign,
    accent: "emerald" as const,
  },
];

export function HomePage() {
  const { t } = useI18n();
  const [signalPhase, setSignalPhase] = useState<"red" | "amber" | "green">("red");
  const cycleSignal = () =>
    setSignalPhase((cur) => (cur === "red" ? "amber" : cur === "amber" ? "green" : "red"));
  const { data: stats, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["public-stats"],
    queryFn: api.getStats,
  });

  const { data: casesData } = useQuery({
    queryKey: ["featured-proof-cases"],
    queryFn: () => api.listCases({ page_size: 50 }),
  });

  const proofShowcase = (casesData?.items || [])
    .filter(
      (c) =>
        c.status === "repaired_still_risky" ||
        c.status === "verified_closed" ||
        c.status === "not_enough_data"
    )
    .slice(0, 3);

  const vmsItems = stats
    ? [
        { label: "ACTIVE HAZARDS", value: `${stats.open_cases} OPEN` },
        {
          label: "HIGH PRIORITY",
          value: `${stats.by_band.high || 0} CRITICAL`,
          alert: (stats.by_band.high || 0) > 0,
        },
        {
          label: "OVERDUE SLA",
          value: `${stats.overdue_cases} ESCALATING`,
          alert: stats.overdue_cases > 0,
        },
        { label: "VERIFIED SAFE", value: `${stats.verified_closed} CLOSED WITH PROOF` },
        { label: "PROTOCOL", value: "NO BLIND CLOSURES · PET <= 1.5s" },
      ]
    : [
        { label: "STATUS", value: "SYNCING LIVE WARD TELEMETRY..." },
        { label: "PROTOCOL", value: "PROOF OF SAFETY ACTIVE" },
      ];

  return (
    <div className="py-5 sm:py-7 space-y-8">
      {/* HERO FLANKED BY 2 REALISTIC TRAFFIC SIGNAL RED LIGHTS IN LEFT & RIGHT MARGINS */}
      <div className="max-w-[1520px] mx-auto px-3 sm:px-6 flex items-center justify-center gap-4 xl:gap-7">
        <div className="hidden lg:flex shrink-0">
          <TrafficSignalPost
            side="left"
            activeLight={signalPhase}
            badgeText={
              signalPhase === "red" && stats
                ? `HI ${stats.by_band.high || 0}`
                : signalPhase === "amber" && stats
                  ? `OPN ${stats.open_cases}`
                  : stats
                    ? `OK ${stats.verified_closed}`
                    : undefined
            }
            onToggle={cycleSignal}
          />
        </div>

        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: "easeOut" }}
          className="pp-liquid-glass-dark relative flex-1 max-w-7xl overflow-hidden rounded-3xl border border-white/15 p-6 sm:p-9 text-white"
        >
        <ShaderLinesCanvas />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-blue-500/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-amber-500/20 blur-3xl"
        />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-7 items-center">
          <div className="lg:col-span-8 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <MetalChip variant="amber">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>{t("hero.badge")}</span>
              </MetalChip>
              <MetalChip variant="emerald">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span>{t("hero.proofBadge")}</span>
              </MetalChip>
            </div>

            <h1 className="font-display text-3xl sm:text-4xl lg:text-[46px] font-extrabold tracking-[-0.032em] leading-[1.08] text-white">
              {t("hero.titlePrefix")}{" "}
              <span className="bg-gradient-to-r from-amber-300 via-sky-300 to-emerald-300 bg-clip-text text-transparent">
                {t("hero.titleAccent")}
              </span>
            </h1>

            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
              {t("hero.subtitle")}
            </p>

            {/* Primary + Secondary CTAs */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <LiquidMetalButton to="/report" variant="cobalt" size="md">
                <RollingText text={t("hero.ctaReport")} />
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </LiquidMetalButton>

              <Link
                to="/map"
                className="min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-white/12 hover:bg-white/20 border border-white/25 text-white font-semibold text-sm backdrop-blur-md transition-all whitespace-nowrap"
              >
                <MapPin className="w-4 h-4 text-sky-300" aria-hidden="true" />
                <span>{t("hero.ctaMap")}</span>
              </Link>

              <Link
                to="/ride"
                className="min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-300/35 text-amber-200 font-semibold text-sm transition-all whitespace-nowrap"
              >
                <Navigation className="w-4 h-4 text-amber-300" aria-hidden="true" />
                <span>{t("hero.ctaRide")}</span>
              </Link>

              <Link
                to="/track"
                className="min-h-[46px] inline-flex items-center justify-center px-3 py-2 rounded-xl text-sm font-semibold text-slate-300 hover:text-white hover:bg-white/10 transition-colors whitespace-nowrap"
              >
                {t("hero.ctaTrack")}
              </Link>
            </div>
          </div>

          {/* Right-hand Proof of Safety telemetry card with Indian Road Safety Symbols */}
          <div className="lg:col-span-4">
            <div className="rounded-2xl border border-white/15 bg-slate-950/65 backdrop-blur-xl p-5 space-y-3.5 shadow-2xl">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <PagPahiyaLogo className="w-7 h-7" />
                  <span className="text-[11px] font-mono uppercase tracking-[0.18em] text-amber-300">
                    Safety Gate Rule
                  </span>
                </div>
                <span className="rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                  ENFORCED
                </span>
              </div>
              <div className="space-y-2 text-xs sm:text-sm">
                <div className="flex items-center justify-between gap-2 rounded-xl bg-white/5 border border-white/10 px-3 py-2">
                  <span className="text-slate-300">Near-miss drop</span>
                  <span className="font-mono font-bold text-emerald-300 whitespace-nowrap">&ge; 30% PET</span>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-xl bg-white/5 border border-white/10 px-3 py-2">
                  <span className="text-slate-300">Citizen check</span>
                  <span className="font-mono font-bold text-sky-300 whitespace-nowrap">REQUIRED</span>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-xl bg-white/5 border border-white/10 px-3 py-2">
                  <span className="text-slate-300">Rider warning</span>
                  <span className="font-mono font-bold text-amber-300 whitespace-nowrap">150 m VOICE</span>
                </div>
              </div>
              {/* Authentic Road Safety Sign Strip */}
              <div className="flex items-center justify-between pt-1.5 border-t border-white/10">
                <HelmetMandatorySign className="w-6 h-6" />
                <ZebraCrossingSign className="w-6 h-6" />
                <SchoolZoneSign className="w-6 h-6" />
                <DarkSpotLampSign className="w-6 h-6" />
                <WarningTriangleSign className="w-6 h-6" />
                <VerifiedSafeShieldSign className="w-6 h-6" />
              </div>
            </div>
          </div>
        </div>
        </motion.section>

        <div className="hidden lg:flex shrink-0">
          <TrafficSignalPost
            side="right"
            activeLight={signalPhase}
            badgeText={
              signalPhase === "red" && stats
                ? `SLA ${stats.overdue_cases}`
                : signalPhase === "amber"
                  ? "SLOW"
                  : "SAFE"
            }
            onToggle={cycleSignal}
          />
        </div>
      </div>

      {/* Main Content Container */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
      {/* DOT MATRIX HIGHWAY VMS LIVE TICKER */}
      <DotMatrixBanner items={vmsItems} tone="amber" />

      {/* LIVE WARD STATUS + RESTORED BALLOONS-JS CELEBRATION */}
      <section aria-labelledby="live-counts-heading" className="space-y-4">
        <SectionHeading
          eyebrow="LIVE WARD TELEMETRY"
          title={t("ward.heading")}
          subtitle={t("ward.subheading")}
          symbol={<WarningTriangleSign className="w-6 h-6" />}
          right={
            <div className="flex items-center gap-2.5">
              {stats && (
                <button
                  type="button"
                  onClick={() => celebrateSafety(`${stats.verified_closed} SAFE!`)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3.5 py-1.5 text-xs font-bold text-emerald-800 transition-colors shadow-sm"
                >
                  <PartyPopper className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Celebrate Verified Fixes</span>
                </button>
              )}
              <Link
                to="/scorecard"
                className="inline-flex items-center gap-1 text-xs font-bold text-[#1D4ED8] hover:underline"
              >
                <span>Scorecard</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          }
        />

        {isLoading ? (
          <LoadingState message="Loading live ward counts..." />
        ) : isError ? (
          <ErrorState
            message={error instanceof Error ? error.message : "Failed to load stats."}
            onRetry={() => refetch()}
          />
        ) : stats ? (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
            <TextureCard accent="cobalt" innerClassName="p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                {t("ward.total")}
              </div>
              <div className="text-3xl font-extrabold text-[#07122b] mt-1.5">
                <AnimatedNumber value={stats.total_cases} />
              </div>
              <div className="text-[11px] text-slate-500 mt-1">Tracked across ward agencies</div>
            </TextureCard>

            <TextureCard accent="cobalt" innerClassName="p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                {t("ward.open")}
              </div>
              <div className="text-3xl font-extrabold text-[#1D4ED8] mt-1.5">
                <AnimatedNumber value={stats.open_cases} />
              </div>
              <div className="text-[11px] text-blue-700/80 mt-1">Visible on Live Map</div>
            </TextureCard>

            <TextureCard accent="crimson" beam={(stats.by_band.high || 0) > 0} innerClassName="p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-red-700/90">
                  {t("ward.high")}
                </span>
                <span className="h-2 w-2 rounded-full bg-red-500 animate-ping" />
              </div>
              <div className="text-3xl font-extrabold text-[#B91C1C] mt-1.5">
                <AnimatedNumber value={stats.by_band.high || 0} />
              </div>
              <div className="text-[11px] text-red-700/80 mt-1">Requires Proof of Safety</div>
            </TextureCard>

            <TextureCard accent="amber" beam={stats.overdue_cases > 0} innerClassName="p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-amber-800/90">
                {t("ward.overdue")}
              </div>
              <div className="text-3xl font-extrabold text-[#B91C1C] mt-1.5">
                <AnimatedNumber value={stats.overdue_cases} />
              </div>
              <div className="text-[11px] text-amber-800/80 mt-1">Auto-escalation triggered</div>
            </TextureCard>

            <TextureCard
              accent="emerald"
              beam
              className="col-span-2 lg:col-span-1 cursor-pointer"
              innerClassName="p-4"
            >
              <button
                type="button"
                onClick={() => celebrateSafety(`${stats.verified_closed} VERIFIED!`)}
                className="w-full text-left bg-transparent border-0 p-0 cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                    {t("ward.closed")}
                  </span>
                  <PartyPopper className="w-4 h-4 text-emerald-600" />
                </div>
                <div className="text-3xl font-extrabold text-emerald-700 mt-1.5 flex items-center gap-2">
                  <CheckCircle2 className="w-6 h-6 shrink-0" aria-hidden="true" />
                  <AnimatedNumber value={stats.verified_closed} />
                </div>
                <div className="text-[11px] text-emerald-700/80 mt-1">Click to celebrate!</div>
              </button>
            </TextureCard>
          </div>
        ) : null}
      </section>

      {/* PROOF OF SAFETY IN ACTION */}
      {proofShowcase.length > 0 && (
        <section aria-labelledby="proof-spotlight-heading" className="space-y-4">
          <SectionHeading
            eyebrow="VERIFIED ACCOUNTABILITY"
            title="Proof of Safety in Action"
            subtitle="Live cases where measured risk decided whether a danger spot closed or stayed open"
            symbol={<VerifiedSafeShieldSign className="w-6 h-6" />}
            right={
              <Link to="/map" className="text-xs font-bold text-[#1D4ED8] hover:underline">
                Explore all cases &rarr;
              </Link>
            }
          />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {proofShowcase.map((c) => {
              const isSafe = c.status === "verified_closed";
              const isRisky = c.status === "repaired_still_risky";
              return (
                <Link key={c.id} to={`/cases/${c.public_id}`} className="group block">
                  <TextureCard
                    accent={isSafe ? "emerald" : isRisky ? "crimson" : "amber"}
                    beam={isSafe || isRisky}
                    className="h-full"
                    innerClassName="p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-mono text-xs font-bold text-[#07122b]">{c.public_id}</span>
                      <StatusBadge status={c.status} />
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 group-hover:text-[#1D4ED8] transition-colors leading-snug">
                      {c.title}
                    </h3>
                    <div className="flex items-center justify-between text-xs text-slate-500 pt-1 border-t border-slate-200/70">
                      <span>{CATEGORY_LABEL[c.category] || c.category}</span>
                      <PriorityBadge band={c.priority_band} score={c.priority_score} />
                    </div>
                    <div className="text-[11px] font-semibold flex items-center gap-1.5 text-slate-600">
                      {isSafe ? (
                        <>
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span className="text-emerald-700">Verified safe &amp; closed</span>
                        </>
                      ) : isRisky ? (
                        <>
                          <ShieldAlert className="w-3.5 h-3.5 text-red-600 shrink-0" />
                          <span className="text-red-700">Repair photo rejected — risk still high</span>
                        </>
                      ) : (
                        <>
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <span className="text-amber-700">Awaiting additional crossing evidence</span>
                        </>
                      )}
                    </div>
                  </TextureCard>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* FIVE-STEP LOOP WITH AUTHENTIC ROAD SAFETY SYMBOLS */}
      <section aria-labelledby="loop-heading" className="space-y-4">
        <SectionHeading
          eyebrow="END-TO-END WORKFLOW"
          title="How One Danger Spot Moves Through the Loop"
          subtitle="Structured civic accountability from street-level pin to verified risk reduction"
          symbol={<RoadworkConeSign className="w-6 h-6" />}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {LOOP_STEPS.map((step, index) => {
            const StepSymbol = step.Symbol;
            return (
              <motion.div
                key={step.num}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05, duration: 0.3 }}
                whileHover={{ y: -3 }}
              >
                <TextureCard accent={step.accent} className="h-full" innerClassName="p-5 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center justify-center h-8 px-2.5 rounded-lg bg-[#07122b] text-white font-mono text-xs font-bold shadow-sm">
                      {step.num}
                    </span>
                    <StepSymbol className="w-8 h-8" />
                  </div>
                  <h3 className="font-display text-base font-bold text-[#07122b]">{step.title}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{step.desc}</p>
                </TextureCard>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* CITIZEN TOOLS BENTO */}
      <section aria-labelledby="tools-heading" className="space-y-4">
        <SectionHeading
          eyebrow="PUBLIC SAFETY SUITE"
          title="Citizen Safety Tools"
          subtitle="Built for two-wheeler riders, school parents, and everyday pedestrians"
          symbol={<ZebraCrossingSign className="w-6 h-6" />}
        />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {CITIZEN_TOOLS.map((tool) => {
            const ToolSymbol = tool.Symbol;
            return (
              <Link key={tool.to} to={tool.to} className="group block">
                <TextureCard accent={tool.accent} className="h-full">
                  <div className="flex items-start justify-between gap-3">
                    <div className="h-12 w-12 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                      <ToolSymbol className="w-8 h-8" />
                    </div>
                    <span className="rounded-full bg-slate-100 border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
                      {tool.badge}
                    </span>
                  </div>
                  <h3 className="font-display text-base font-bold text-[#07122b] mt-4 flex items-center gap-1.5 group-hover:text-[#1D4ED8] transition-colors">
                    <span>{tool.title}</span>
                    <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed mt-1.5">{tool.desc}</p>
                </TextureCard>
              </Link>
            );
          })}
        </div>
      </section>
      </div>
    </div>
  );
}
