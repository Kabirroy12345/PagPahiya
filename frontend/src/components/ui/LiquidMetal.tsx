import React, { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { cn } from "../../lib/utils";

type MetalVariant = "cobalt" | "silver" | "amber" | "emerald" | "crimson";

const RING_CONIC: Record<MetalVariant, string> = {
  cobalt:
    "conic-gradient(from 0deg, #93c5fd, #1d4ed8, #e0f2fe, #2563eb, #38bdf8, #1e3a8a, #93c5fd)",
  silver:
    "conic-gradient(from 0deg, #f8fafc, #64748b, #ffffff, #334155, #e2e8f0, #475569, #f8fafc)",
  amber:
    "conic-gradient(from 0deg, #fef08a, #d97706, #fffbeb, #b45309, #fbbf24, #92400e, #fef08a)",
  emerald:
    "conic-gradient(from 0deg, #a7f3d0, #059669, #ecfdf5, #047857, #34d399, #065f46, #a7f3d0)",
  crimson:
    "conic-gradient(from 0deg, #fecaca, #b91c1c, #fef2f2, #991b1b, #f87171, #7f1d1d, #fecaca)",
};

const CORE_STYLE: Record<MetalVariant, string> = {
  cobalt:
    "bg-gradient-to-b from-[#1e40af] via-[#1d4ed8] to-[#0f296e] text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.4)]",
  silver:
    "bg-gradient-to-b from-white via-slate-50 to-slate-200/90 text-[#0B2A5B] shadow-[inset_0_1px_1px_rgba(255,255,255,0.95)]",
  amber:
    "bg-gradient-to-b from-amber-400 via-amber-500 to-amber-600 text-slate-950 shadow-[inset_0_1px_1px_rgba(255,255,255,0.65)]",
  emerald:
    "bg-gradient-to-b from-emerald-500 via-emerald-600 to-emerald-800 text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.4)]",
  crimson:
    "bg-gradient-to-b from-red-600 via-red-700 to-red-900 text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.35)]",
};

interface LiquidMetalButtonProps {
  children: React.ReactNode;
  variant?: MetalVariant;
  to?: string;
  onClick?: () => void;
  disabled?: boolean;
  type?: "button" | "submit" | "reset";
  className?: string;
  size?: "sm" | "md" | "lg";
}

/**
 * Inspired by metal.jakubantalik.com (metal-fx):
 * Animated liquid-chrome metallic ring + cursor-tracking specular reflection + recessed tactile button core.
 */
export function LiquidMetalButton({
  children,
  variant = "cobalt",
  to,
  onClick,
  disabled,
  type = "button",
  className,
  size = "md",
}: LiquidMetalButtonProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [spot, setSpot] = useState({ x: 50, y: 50, active: false });

  const handleMouseMove = (e: React.MouseEvent) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    setSpot({
      x: ((e.clientX - rect.left) / rect.width) * 100,
      y: ((e.clientY - rect.top) / rect.height) * 100,
      active: true,
    });
  };

  const sizeClass =
    size === "sm"
      ? "min-h-[38px] px-3.5 py-1.5 text-xs"
      : size === "lg"
        ? "min-h-[52px] px-6 py-3 text-base"
        : "min-h-[44px] px-5 py-2.5 text-sm";

  const innerContent = (
    <motion.div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setSpot((s) => ({ ...s, active: false }))}
      whileHover={disabled ? undefined : { scale: 1.025, y: -1 }}
      whileTap={disabled ? undefined : { scale: 0.975 }}
      transition={{ type: "spring", stiffness: 450, damping: 24 }}
      className={cn(
        "group relative inline-flex rounded-xl p-[2px] overflow-hidden shadow-lg transition-shadow",
        disabled ? "opacity-40 pointer-events-none" : "hover:shadow-xl",
        className
      )}
    >
      {/* Spinning liquid-metal chrome border ring */}
      <span
        aria-hidden="true"
        className="pp-metal-conic pointer-events-none absolute left-1/2 top-1/2 h-[280%] w-[280%] opacity-90"
        style={{ background: RING_CONIC[variant] }}
      />

      {/* Core recessed button surface with cursor specular sheen */}
      <span
        className={cn(
          "relative z-10 inline-flex w-full items-center justify-center gap-2 rounded-[10px] font-semibold tracking-tight transition-all overflow-hidden",
          sizeClass,
          CORE_STYLE[variant]
        )}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-200"
          style={{
            opacity: spot.active ? 1 : 0,
            background: `radial-gradient(120px circle at ${spot.x}% ${spot.y}%, rgba(255,255,255,0.34), transparent 65%)`,
          }}
        />
        <span className="relative z-10 inline-flex items-center gap-2">{children}</span>
      </span>
    </motion.div>
  );

  if (to) {
    return (
      <Link to={to} className="inline-flex">
        {innerContent}
      </Link>
    );
  }

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className="inline-flex bg-transparent border-0 p-0 cursor-pointer disabled:cursor-not-allowed"
    >
      {innerContent}
    </button>
  );
}

/**
 * Chromatic liquid-metal status chip (metal-fx aesthetic).
 */
export function MetalChip({
  children,
  variant = "silver",
  className,
}: {
  children: React.ReactNode;
  variant?: MetalVariant;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "relative inline-flex isolate rounded-full p-[1.5px] overflow-hidden shadow-sm [clip-path:inset(0_round_9999px)]",
        className
      )}
    >
      <span
        aria-hidden="true"
        className="pp-metal-conic pointer-events-none absolute left-1/2 top-1/2 aspect-square w-[420px] opacity-85"
        style={{ background: RING_CONIC[variant] }}
      />
      <span className="relative z-10 inline-flex items-center gap-1.5 rounded-full bg-[#09142b] px-3 py-1 text-[11px] font-semibold tracking-wide text-slate-100">
        {children}
      </span>
    </span>
  );
}
