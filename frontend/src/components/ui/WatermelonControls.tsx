import React from "react";
import { motion } from "framer-motion";
import { cn } from "../../lib/utils";

export interface PillTabOption {
  value: string;
  label: string;
  badge?: string | number;
}

/**
 * Inspired by ui.watermelon.sh (Watermelon UI):
 * Shared-element spring morphing pill tabs using Framer Motion layoutId.
 */
export function MorphingPillTabs({
  options,
  value,
  onChange,
  layoutId = "watermelon-pill",
  className,
}: {
  options: PillTabOption[];
  value: string;
  onChange: (val: string) => void;
  layoutId?: string;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={cn(
        "inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-200/75 p-1 border border-slate-300/60 shadow-inner",
        className
      )}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              "relative min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors z-10 inline-flex items-center gap-1.5",
              active ? "text-white" : "text-slate-700 hover:text-[#0B2A5B]"
            )}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: "spring", stiffness: 460, damping: 32 }}
                className="absolute inset-0 -z-10 rounded-lg bg-gradient-to-b from-[#133575] to-[#081a3d] shadow-md"
              />
            )}
            <span>{opt.label}</span>
            {opt.badge !== undefined && (
              <span
                className={cn(
                  "px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums",
                  active ? "bg-white/20 text-white" : "bg-white text-slate-600"
                )}
              >
                {opt.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Tactile Watermelon UI spring toggle switch.
 */
export function SpringSwitch({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="group inline-flex items-center gap-3 min-h-[44px] text-left cursor-pointer"
    >
      <span
        className={cn(
          "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 border",
          checked
            ? "bg-gradient-to-r from-blue-600 to-indigo-600 border-blue-500 shadow-[0_0_16px_rgba(37,99,235,0.45)]"
            : "bg-slate-200 border-slate-300"
        )}
      >
        <motion.span
          layout
          transition={{ type: "spring", stiffness: 550, damping: 30 }}
          className={cn(
            "h-5 w-5 rounded-full bg-white shadow-md",
            checked ? "ml-auto" : "ml-0"
          )}
        />
      </span>
      <span className="leading-tight">
        <span className="block text-sm font-semibold text-[#0B2A5B]">{label}</span>
        {description && <span className="block text-xs text-slate-500">{description}</span>}
      </span>
    </button>
  );
}

/**
 * StyleUI + Ali Imam Liquid Glass container panel.
 */
export function LiquidGlassPanel({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "pp-liquid-glass rounded-2xl border border-white/80 p-5 sm:p-6",
        className
      )}
    >
      {children}
    </div>
  );
}
