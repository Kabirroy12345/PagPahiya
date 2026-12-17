import React, { useEffect, useRef, useState } from "react";
import { useSpring } from "framer-motion";
import { cn } from "../../lib/utils";

interface TextureCardProps {
  children: React.ReactNode;
  className?: string;
  innerClassName?: string;
  dark?: boolean;
  spotlight?: boolean;
  beam?: boolean;
  accent?: "cobalt" | "amber" | "emerald" | "crimson";
}

const SPOT_RGBA = {
  cobalt: "rgba(59, 130, 246, 0.16)",
  amber: "rgba(245, 158, 11, 0.18)",
  emerald: "rgba(16, 185, 129, 0.17)",
  crimson: "rgba(239, 68, 68, 0.17)",
};

const BEAM_GRAD = {
  cobalt: "from-blue-500/45 via-sky-300/60 to-indigo-500/45",
  amber: "from-amber-400/55 via-yellow-200/70 to-orange-500/50",
  emerald: "from-emerald-400/55 via-teal-200/70 to-emerald-600/50",
  crimson: "from-red-500/55 via-rose-300/65 to-orange-500/45",
};

/**
 * Combines Cult UI's nested-bezel TextureCard + Componentry's cursor Spotlight & Border Beam.
 */
export function TextureCard({
  children,
  className,
  innerClassName,
  dark = false,
  spotlight = true,
  beam = false,
  accent = "cobalt",
}: TextureCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: 0, y: 0, visible: false });

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!spotlight || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    setPos({ x: e.clientX - rect.left, y: e.clientY - rect.top, visible: true });
  };

  return (
    <div
      ref={ref}
      onMouseMove={handleMove}
      onMouseLeave={() => setPos((p) => ({ ...p, visible: false }))}
      className={cn(
        "group relative rounded-2xl p-[1.5px] transition-all duration-300",
        beam
          ? cn("bg-gradient-to-r pp-beam-gradient", BEAM_GRAD[accent])
          : dark
            ? "bg-gradient-to-b from-slate-700/80 via-slate-800/80 to-slate-900/90"
            : "bg-gradient-to-b from-slate-200/90 via-slate-200/70 to-slate-300/80 hover:from-blue-300/80 hover:to-slate-300/90",
        "shadow-[0_10px_30px_-16px_rgba(11,42,91,0.18)] hover:shadow-[0_18px_40px_-16px_rgba(29,78,216,0.22)]",
        className
      )}
    >
      {/* Cult UI inner machined bezel */}
      <div
        className={cn(
          "relative h-full w-full overflow-hidden rounded-[14.5px] border p-5 transition-colors",
          dark
            ? "bg-[#081124]/95 border-white/10 text-slate-100 pp-texture-dark"
            : "bg-white/92 border-white/80 text-[#0f172a] pp-texture-surface backdrop-blur-md",
          innerClassName
        )}
      >
        {spotlight && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-px rounded-[14.5px] transition-opacity duration-300"
            style={{
              opacity: pos.visible ? 1 : 0,
              background: `radial-gradient(240px circle at ${pos.x}px ${pos.y}px, ${SPOT_RGBA[accent]}, transparent 70%)`,
            }}
          />
        )}
        <div className="relative z-10">{children}</div>
      </div>
    </div>
  );
}

/**
 * Smooth spring-animated numeric counter (Cult UI / StyleUI KPI aesthetic).
 */
export function AnimatedNumber({
  value,
  decimals = 0,
  className,
}: {
  value: number;
  decimals?: number;
  className?: string;
}) {
  const spring = useSpring(0, { stiffness: 120, damping: 20, mass: 0.8 });
  const [display, setDisplay] = useState<string>(value.toFixed(decimals));

  useEffect(() => {
    spring.set(value);
  }, [spring, value]);

  useEffect(() => {
    const unsub = spring.on("change", (latest) => {
      setDisplay(decimals > 0 ? latest.toFixed(decimals) : String(Math.round(latest)));
    });
    return () => unsub();
  }, [spring, decimals]);

  return <span className={cn("tabular-nums", className)}>{display}</span>;
}
