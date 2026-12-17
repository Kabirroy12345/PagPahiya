import React, { useState } from "react";
import { motion } from "framer-motion";
import { TextureCard } from "./TextureCard";
import {
  HelmetMandatorySign,
  RoadworkConeSign,
  SchoolZoneSign,
  VerifiedSafeShieldSign,
  WarningTriangleSign,
} from "./RoadSafetySymbols";

interface RoadStep {
  num: number;
  title: string;
  desc: string;
  Symbol: React.ComponentType<{ className?: string }>;
  accent: "crimson" | "amber" | "cobalt" | "emerald";
  pinColor: string;
  pinRing: string;
  textColor: string;
  /** SVG anchor coordinates on the winding road (viewBox 0 0 1000 220) */
  cx: number;
  cy: number;
  position: "crest" | "valley";
}

const ROAD_STEPS: RoadStep[] = [
  {
    num: 1,
    title: "Spot",
    desc: "Citizens or delivery riders pin a road hazard with GPS & photo in seconds — no login required.",
    Symbol: WarningTriangleSign,
    accent: "crimson",
    pinColor: "#0F766E",
    pinRing: "#14B8A6",
    textColor: "#0F766E",
    cx: 100,
    cy: 76,
    position: "crest",
  },
  {
    num: 2,
    title: "Rank",
    desc: "Transparent scoring weighs severity, nearby schools/markets, supporters, and unresolved age.",
    Symbol: SchoolZoneSign,
    accent: "amber",
    pinColor: "#84CC16",
    pinRing: "#A3E635",
    textColor: "#4D7C0F",
    cx: 300,
    cy: 164,
    position: "valley",
  },
  {
    num: 3,
    title: "Warn",
    desc: "Two-wheeler riders hear 150 m spoken directional alerts (EN / हिंदी) and dark-spot warnings.",
    Symbol: HelmetMandatorySign,
    accent: "cobalt",
    pinColor: "#1D4ED8",
    pinRing: "#60A5FA",
    textColor: "#1D4ED8",
    cx: 500,
    cy: 76,
    position: "crest",
  },
  {
    num: 4,
    title: "Fix",
    desc: "Auto-routed to Municipal, PWD, NHAI, or Panchayat with SLA deadlines and automatic escalation.",
    Symbol: RoadworkConeSign,
    accent: "amber",
    pinColor: "#F59E0B",
    pinRing: "#FCD34D",
    textColor: "#B45309",
    cx: 700,
    cy: 164,
    position: "valley",
  },
  {
    num: 5,
    title: "Prove",
    desc: "Serious cases close only when citizen verification & video Proof of Safety show danger dropped.",
    Symbol: VerifiedSafeShieldSign,
    accent: "emerald",
    pinColor: "#059669",
    pinRing: "#34D399",
    textColor: "#047857",
    cx: 900,
    cy: 76,
    position: "crest",
  },
];

const ROAD_PATH =
  "M -30,136 C 25,94 60,76 100,76 C 180,76 220,164 300,164 C 380,164 420,76 500,76 C 580,76 620,164 700,164 C 780,164 820,76 900,76 C 940,76 975,94 1030,136";

function StepCard({
  step,
  active,
  onFocus,
}: {
  step: RoadStep;
  active: boolean;
  onFocus: () => void;
}) {
  const StepSymbol = step.Symbol;
  return (
    <motion.div
      onMouseEnter={onFocus}
      whileHover={{ y: -3 }}
      transition={{ duration: 0.2 }}
      className="h-full"
    >
      <TextureCard
        accent={step.accent}
        beam={active}
        className="h-full"
        innerClassName={`p-4 flex flex-col gap-2 transition-colors ${
          active ? "bg-white" : "bg-white/90"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className="inline-flex h-6 w-6 items-center justify-center rounded-full text-white font-mono text-xs font-extrabold shadow-sm"
              style={{ backgroundColor: step.pinColor }}
            >
              {step.num}
            </span>
            <h3 className="font-display text-sm sm:text-base font-extrabold text-[#07122b]">
              {step.title}
            </h3>
          </div>
          <StepSymbol className="w-6 h-6 shrink-0" />
        </div>
        <p className="text-xs text-slate-600 leading-relaxed">{step.desc}</p>
      </TextureCard>
    </motion.div>
  );
}

/**
 * Winding Asphalt Highway Road Journey Infographic with 5 Teardrop GPS Pins (1–5).
 * Mirrors a sinusoidal road timeline with pins perched on every crest and valley.
 */
export function SafetyRoadLoop() {
  const [activeStep, setActiveStep] = useState<number>(3);

  return (
    <div className="space-y-4">
      {/* DESKTOP VIEW: Winding Asphalt Road + Alternating Cards */}
      <div className="hidden lg:block">
        {/* Top Row: Step 2 & Step 4 cards aligned above Valleys */}
        <div className="grid grid-cols-5 gap-4 mb-2">
          <div />
          <div>
            <StepCard
              step={ROAD_STEPS[1]}
              active={activeStep === 2}
              onFocus={() => setActiveStep(2)}
            />
          </div>
          <div />
          <div>
            <StepCard
              step={ROAD_STEPS[3]}
              active={activeStep === 4}
              onFocus={() => setActiveStep(4)}
            />
          </div>
          <div />
        </div>

        {/* Sinusoidal Winding Asphalt Road with Teardrop GPS Pins */}
        <div className="relative w-full">
          <svg
            viewBox="0 0 1000 225"
            className="w-full h-auto overflow-visible select-none"
            role="img"
            aria-label="5-step winding road safety journey: 1 Spot, 2 Rank, 3 Warn, 4 Fix, 5 Prove"
          >
            <defs>
              <filter id="ppRoadShadow" x="-10%" y="-20%" width="120%" height="150%">
                <feDropShadow dx="0" dy="10" stdDeviation="8" floodColor="#07122b" floodOpacity="0.22" />
              </filter>
              <filter id="ppPinShadow" x="-30%" y="-20%" width="160%" height="160%">
                <feDropShadow dx="0" dy="4" stdDeviation="3.5" floodColor="#07122b" floodOpacity="0.32" />
              </filter>
              <linearGradient id="ppAsphaltGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#1E293B" />
                <stop offset="50%" stopColor="#0F172A" />
                <stop offset="100%" stopColor="#1E293B" />
              </linearGradient>
            </defs>

            {/* Dotted vertical guide connectors to cards */}
            {ROAD_STEPS.map((s) =>
              s.position === "valley" ? (
                <line
                  key={`line-${s.num}`}
                  x1={s.cx}
                  y1={0}
                  x2={s.cx}
                  y2={s.cy - 68}
                  stroke={activeStep === s.num ? s.pinColor : "#CBD5E1"}
                  strokeWidth={activeStep === s.num ? 2.2 : 1.5}
                  strokeDasharray="4 4"
                />
              ) : (
                <line
                  key={`line-${s.num}`}
                  x1={s.cx}
                  y1={s.cy + 28}
                  x2={s.cx}
                  y2={225}
                  stroke={activeStep === s.num ? s.pinColor : "#CBD5E1"}
                  strokeWidth={activeStep === s.num ? 2.2 : 1.5}
                  strokeDasharray="4 4"
                />
              )
            )}

            {/* Outer shoulder highlight */}
            <path
              d={ROAD_PATH}
              fill="none"
              stroke="#334155"
              strokeWidth="54"
              strokeLinecap="round"
              filter="url(#ppRoadShadow)"
            />

            {/* Main dark asphalt road surface */}
            <path
              d={ROAD_PATH}
              fill="none"
              stroke="url(#ppAsphaltGrad)"
              strokeWidth="46"
              strokeLinecap="round"
            />

            {/* Animated white dashed highway centerline */}
            <path
              d={ROAD_PATH}
              fill="none"
              stroke="#F8FAFC"
              strokeWidth="3.5"
              strokeDasharray="14 14"
              strokeLinecap="round"
              className="pp-road-dash-anim"
            />

            {/* 5 Teardrop Map Pins perched directly on the road crests & valleys */}
            {ROAD_STEPS.map((s) => {
              const isAct = activeStep === s.num;
              // Tip of pin sits right at (s.cx, s.cy - 4)
              const tipY = s.cy - 4;
              return (
                <g
                  key={s.num}
                  transform={`translate(${s.cx}, ${tipY}) scale(${isAct ? 1.12 : 1})`}
                  onMouseEnter={() => setActiveStep(s.num)}
                  onClick={() => setActiveStep(s.num)}
                  style={{ cursor: "pointer", transition: "transform 200ms ease" }}
                  filter="url(#ppPinShadow)"
                >
                  {/* Ambient active glow halo */}
                  {isAct && (
                    <circle
                      cx="0"
                      cy="-44"
                      r="34"
                      fill={s.pinRing}
                      fillOpacity="0.28"
                    />
                  )}

                  {/* Teardrop Pin Body */}
                  <path
                    d="M 0,0 C -14,-18 -27,-30 -27,-45 A 27,27 0 1,1 27,-45 C 27,-30 14,-18 0,0 Z"
                    fill={s.pinColor}
                    stroke="#FFFFFF"
                    strokeWidth="2.5"
                  />

                  {/* Crisp White Inner Medallion */}
                  <circle cx="0" cy="-45" r="18" fill="#FFFFFF" />

                  {/* Step Numeral */}
                  <text
                    x="0"
                    y="-38"
                    textAnchor="middle"
                    fill={s.textColor}
                    fontSize="20"
                    fontWeight="800"
                    fontFamily="Plus Jakarta Sans, Inter, sans-serif"
                  >
                    {s.num}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Bottom Row: Step 1, Step 3 & Step 5 cards aligned below Crests */}
        <div className="grid grid-cols-5 gap-4 mt-2">
          <div>
            <StepCard
              step={ROAD_STEPS[0]}
              active={activeStep === 1}
              onFocus={() => setActiveStep(1)}
            />
          </div>
          <div />
          <div>
            <StepCard
              step={ROAD_STEPS[2]}
              active={activeStep === 3}
              onFocus={() => setActiveStep(3)}
            />
          </div>
          <div />
          <div>
            <StepCard
              step={ROAD_STEPS[4]}
              active={activeStep === 5}
              onFocus={() => setActiveStep(5)}
            />
          </div>
        </div>
      </div>

      {/* MOBILE / TABLET VIEW: Vertical Asphalt Road Strip + Teardrop Badges */}
      <div className="lg:hidden relative pl-10 space-y-4">
        <div
          aria-hidden="true"
          className="absolute left-4 top-2 bottom-2 w-4 -translate-x-1/2 rounded-full bg-[#0F172A] border border-slate-700 overflow-hidden flex justify-center"
        >
          <div className="h-full border-l-2 border-dashed border-white/85" />
        </div>
        {ROAD_STEPS.map((s) => (
          <div key={s.num} className="relative">
            <span
              className="absolute -left-10 top-4 flex h-8 w-8 items-center justify-center rounded-full text-white font-mono text-xs font-extrabold border-2 border-white shadow-md"
              style={{ backgroundColor: s.pinColor }}
            >
              {s.num}
            </span>
            <StepCard
              step={s}
              active={activeStep === s.num}
              onFocus={() => setActiveStep(s.num)}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
