import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { TextureCard } from "./TextureCard";
import {
  DarkSpotLampSign,
  HelmetMandatorySign,
  SchoolZoneSign,
  VerifiedSafeShieldSign,
  ZebraCrossingSign,
} from "./RoadSafetySymbols";

interface ToolCardItem {
  to: string;
  title: string;
  badge: string;
  desc: string;
  Symbol: React.ComponentType<{ className?: string }>;
  accent: "cobalt" | "amber" | "emerald" | "crimson";
}

const TOOLS: ToolCardItem[] = [
  {
    to: "/ride",
    title: "Ride Mode HUD",
    badge: "150 m Voice Radar",
    desc: "Live moving radar map + mandatory helmet checklist + bilingual spoken hazard alerts.",
    Symbol: HelmetMandatorySign,
    accent: "amber",
  },
  {
    to: "/schools",
    title: "School Safety Zones",
    badge: "200 m Perimeter",
    desc: "Monitor hazards outside school gates and run guided safety-walk checklists with parents.",
    Symbol: SchoolZoneSign,
    accent: "cobalt",
  },
  {
    to: "/walk",
    title: "Pedestrian Walk Check",
    badge: "30 m Corridor Score",
    desc: "Inspect walking paths for missing zebra crossings, blocked footpaths, and dark stretches.",
    Symbol: ZebraCrossingSign,
    accent: "emerald",
  },
  {
    to: "/scorecard",
    title: "Public Agency Scorecard",
    badge: "Zero Blind Closures",
    desc: "Track open backlogs, overdue SLAs, median fix days, and verified closures per road agency.",
    Symbol: VerifiedSafeShieldSign,
    accent: "emerald",
  },
  {
    to: "/map",
    title: "Dark Spots & Live Map",
    badge: "Live Hazard Radar",
    desc: "Filter unlit night stretches, high-priority spots, and active roadworks across the ward.",
    Symbol: DarkSpotLampSign,
    accent: "crimson",
  },
];

/**
 * 3D Orbital Rotating Carousel for Citizen Safety Tools.
 * Auto-rotates smoothly with pause-on-hover, click-to-focus side cards, and prev/next controls.
 */
export function CitizenToolsCarousel() {
  const [activeIdx, setActiveIdx] = useState(1);
  const [autoPlay, setAutoPlay] = useState(true);
  const [hovered, setHovered] = useState(false);

  const count = TOOLS.length;

  useEffect(() => {
    if (!autoPlay || hovered) return;
    const timer = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % count);
    }, 3400);
    return () => window.clearInterval(timer);
  }, [autoPlay, hovered, count]);

  const step = (delta: number) => {
    setActiveIdx((prev) => (prev + delta + count) % count);
  };

  const getOffset = (idx: number) => {
    let diff = idx - activeIdx;
    if (diff > count / 2) diff -= count;
    if (diff < -count / 2) diff += count;
    return diff;
  };

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="relative space-y-5"
    >
      {/* 3D Perspective Stage with soft horizontal edge fade */}
      <div
        className="relative h-[265px] sm:h-[275px] w-full overflow-hidden flex items-center justify-center"
        style={{
          perspective: "1200px",
          maskImage: "linear-gradient(to right, transparent 0%, black 9%, black 91%, transparent 100%)",
          WebkitMaskImage: "linear-gradient(to right, transparent 0%, black 9%, black 91%, transparent 100%)",
        }}
      >
        {TOOLS.map((tool, idx) => {
          const offset = getOffset(idx);
          const isCenter = offset === 0;
          const abs = Math.abs(offset);
          const ToolSymbol = tool.Symbol;

          // 3D coverflow orbital math
          const x = offset * 335;
          const rotateY = offset * -24;
          const scale = isCenter ? 1 : abs === 1 ? 0.85 : 0.7;
          const opacity = isCenter ? 1 : abs === 1 ? 0.86 : 0.2;
          const zIndex = 30 - abs * 10;

          return (
            <motion.div
              key={tool.to}
              animate={{
                x,
                rotateY,
                scale,
                opacity,
                z: isCenter ? 40 : -abs * 80,
              }}
              transition={{ type: "spring", stiffness: 220, damping: 26 }}
              style={{
                zIndex,
                transformStyle: "preserve-3d",
              }}
              onClick={() => {
                if (!isCenter) setActiveIdx(idx);
              }}
              className={`absolute w-[90%] max-w-[370px] ${
                isCenter ? "cursor-default" : "cursor-pointer"
              }`}
            >
              <TextureCard
                accent={tool.accent}
                beam={isCenter}
                spotlight={isCenter}
                className="h-full shadow-2xl"
                innerClassName={`p-5 sm:p-6 min-h-[225px] flex flex-col justify-between transition-all ${
                  isCenter ? "bg-white" : "bg-white/90"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="h-12 w-12 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center shadow-sm">
                      <ToolSymbol className="w-8 h-8" />
                    </div>
                    <span className="rounded-full bg-slate-100 border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-700">
                      {tool.badge}
                    </span>
                  </div>

                  <h3 className="font-display text-lg font-extrabold text-[#07122b] mt-4">
                    {tool.title}
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed mt-1.5">
                    {tool.desc}
                  </p>
                </div>

                <div className="pt-3 mt-3 border-t border-slate-200/70 flex items-center justify-between">
                  {isCenter ? (
                    <Link
                      to={tool.to}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1D4ED8] hover:underline"
                    >
                      <span>Open {tool.title}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  ) : (
                    <span className="text-[11px] font-semibold text-slate-400">
                      Click to rotate forward
                    </span>
                  )}
                  <span className="font-mono text-[10px] font-bold text-slate-400">
                    0{idx + 1} / 0{count}
                  </span>
                </div>
              </TextureCard>
            </motion.div>
          );
        })}
      </div>

      {/* Controls Bar: Prev · Dots · Auto-Rotate Toggle · Next */}
      <div className="flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => step(-1)}
          aria-label="Rotate tools left"
          className="h-10 w-10 rounded-full bg-white hover:bg-slate-50 border border-slate-200 shadow-sm flex items-center justify-center text-[#07122b] transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-1.5 px-2">
          {TOOLS.map((t, i) => (
            <button
              key={t.to}
              type="button"
              onClick={() => setActiveIdx(i)}
              aria-label={`Focus ${t.title}`}
              className={`h-2 rounded-full transition-all duration-300 ${
                i === activeIdx
                  ? "w-7 bg-[#1D4ED8]"
                  : "w-2 bg-slate-300 hover:bg-slate-400"
              }`}
            />
          ))}
        </div>

        <button
          type="button"
          onClick={() => setAutoPlay((p) => !p)}
          aria-label={autoPlay ? "Pause rotation" : "Resume rotation"}
          title={autoPlay ? "Pause rotation" : "Resume rotation"}
          className="h-10 w-10 rounded-full bg-[#07122b] hover:bg-[#133575] text-white inline-flex items-center justify-center shadow-sm transition-colors"
        >
          {autoPlay ? (
            <Pause className="w-4 h-4 text-amber-300" />
          ) : (
            <Play className="w-4 h-4 text-emerald-300 ml-0.5" />
          )}
        </button>

        <button
          type="button"
          onClick={() => step(1)}
          aria-label="Rotate tools right"
          className="h-10 w-10 rounded-full bg-white hover:bg-slate-50 border border-slate-200 shadow-sm flex items-center justify-center text-[#07122b] transition-colors"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
