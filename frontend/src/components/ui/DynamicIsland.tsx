import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  MapPin,
  Navigation,
  PartyPopper,
  Radio,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../api/client";
import { celebrateSafety, cn } from "../../lib/utils";

/**
 * Inspired by skiper-ui.com (Dynamic Island):
 * Compact live road-safety pill anchored cleanly in the header that expands downward
 * with liquid spring physics into an actionable ward hub without ever clipping above y=0.
 */
export function SafetyDynamicIsland() {
  const [expanded, setExpanded] = useState(false);
  const location = useLocation();
  const wrapperRef = useRef<HTMLDivElement>(null);

  const { data: stats } = useQuery({
    queryKey: ["public-stats"],
    queryFn: api.getStats,
  });

  // Auto-collapse on navigation
  useEffect(() => {
    setExpanded(false);
  }, [location.pathname]);

  // Close when clicking outside
  useEffect(() => {
    if (!expanded) return;
    const onPointerDown = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setExpanded(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [expanded]);

  const openCount = stats?.open_cases ?? 0;
  const highCount = stats?.by_band?.high ?? 0;
  const overdueCount = stats?.overdue_cases ?? 0;
  const verifiedCount = stats?.verified_closed ?? 0;

  return (
    <div ref={wrapperRef} className="relative z-50 h-8 flex items-center">
      {/* Invisible spacer keeps header width stable while the expanding island floats downward */}
      <div className="invisible pointer-events-none flex items-center gap-2.5 px-3.5 py-1.5 text-xs font-medium whitespace-nowrap">
        <span className="h-2 w-2" />
        <span className="hidden xl:inline">Indore Live</span>
        <span>{openCount} Open</span>
        <span>·</span>
        <span>{highCount} High</span>
        <span className="w-3.5 h-3.5" />
      </div>

      <motion.div
        layout
        transition={{ type: "spring", stiffness: 420, damping: 32 }}
        className={cn(
          "absolute right-0 top-0 bg-[#071024] text-white border border-slate-700/80 shadow-[0_14px_38px_-8px_rgba(2,6,23,0.75)] overflow-hidden",
          expanded ? "rounded-2xl min-w-[300px]" : "rounded-full"
        )}
      >
        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          aria-expanded={expanded}
          className="flex items-center justify-between gap-2.5 px-3.5 h-8 text-xs font-medium hover:bg-white/5 transition-colors w-full whitespace-nowrap"
        >
          <span className="inline-flex items-center gap-2">
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-400" />
            </span>
            <span className="font-mono text-[11px] uppercase tracking-wider text-slate-300 hidden xl:inline">
              Indore Live
            </span>
            <span className="font-semibold text-white tabular-nums">{openCount} Open</span>
            <span className="text-slate-600">·</span>
            <span className="text-red-300 font-semibold tabular-nums">{highCount} High</span>
          </span>
          <ChevronDown
            className={cn(
              "w-3.5 h-3.5 text-slate-400 transition-transform duration-200 shrink-0",
              expanded && "rotate-180"
            )}
          />
        </button>

        <AnimatePresence initial={false}>
          {expanded && (
            <motion.div
              key="island-panel"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className="px-4 pb-3.5 pt-2.5 border-t border-slate-800/90 space-y-3"
            >
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-slate-900/90 border border-slate-800 px-2 py-1.5">
                  <div className="text-[10px] text-slate-400 uppercase">Overdue</div>
                  <div className="text-sm font-bold text-red-400 tabular-nums">{overdueCount}</div>
                </div>
                <div className="rounded-lg bg-slate-900/90 border border-slate-800 px-2 py-1.5">
                  <div className="text-[10px] text-slate-400 uppercase">Verified</div>
                  <div className="text-sm font-bold text-emerald-400 tabular-nums">
                    {verifiedCount}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-900/90 border border-slate-800 px-2 py-1.5">
                  <div className="text-[10px] text-slate-400 uppercase">Total</div>
                  <div className="text-sm font-bold text-sky-300 tabular-nums">
                    {stats?.total_cases ?? 0}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <Link
                  to="/map"
                  onClick={() => setExpanded(false)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600/90 hover:bg-blue-500 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>Map</span>
                </Link>
                <Link
                  to="/ride"
                  onClick={() => setExpanded(false)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 px-2.5 py-1.5 text-[11px] font-semibold text-slate-100 transition-colors"
                >
                  <Navigation className="w-3.5 h-3.5 text-amber-400" />
                  <span>Ride</span>
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    celebrateSafety(`${verifiedCount} FIXED!`);
                    setExpanded(false);
                  }}
                  title="Celebrate verified road safety fixes!"
                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600/90 hover:bg-emerald-500 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors"
                >
                  <PartyPopper className="w-3.5 h-3.5" />
                  <span>Cheers</span>
                </button>
              </div>
              <div className="flex items-center justify-between text-[10px] text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <Radio className="w-3 h-3 text-emerald-400" /> Proof of Safety active
                </span>
                <span className="inline-flex items-center gap-1">
                  {overdueCount > 0 ? (
                    <>
                      <AlertTriangle className="w-3 h-3 text-amber-400" /> Auto-escalation on
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3 h-3 text-emerald-400" /> All SLA on track
                    </>
                  )}
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}

/**
 * Inspired by skiper-ui.com: kinetic vertical rolling text on hover.
 */
export function RollingText({ text, className }: { text: string; className?: string }) {
  return (
    <span className={cn("group/roll relative inline-block overflow-hidden align-bottom", className)}>
      <span className="block transition-transform duration-300 ease-out group-hover/roll:-translate-y-full">
        {text}
      </span>
      <span
        aria-hidden="true"
        className="absolute inset-0 block translate-y-full transition-transform duration-300 ease-out group-hover/roll:translate-y-0"
      >
        {text}
      </span>
    </span>
  );
}
