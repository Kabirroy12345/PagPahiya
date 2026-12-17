import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  AnimatePresence,
  MotionValue,
  motion,
  useMotionValue,
  useSpring,
  useTransform,
} from "framer-motion";
import {
  Award,
  Footprints,
  GraduationCap,
  Home,
  MapPin,
  Navigation,
  PartyPopper,
  PlusCircle,
  Search,
} from "lucide-react";
import { celebrateSafety, cn } from "../../lib/utils";

interface DockItemDef {
  to?: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  accent?: string;
  action?: () => void;
}

const DOCK_ITEMS: DockItemDef[] = [
  { to: "/", label: "Home", icon: Home },
  { to: "/report", label: "Report Danger", icon: PlusCircle, accent: "text-amber-400" },
  { to: "/map", label: "Live Map", icon: MapPin, accent: "text-sky-400" },
  { to: "/ride", label: "Ride Mode", icon: Navigation, accent: "text-emerald-400" },
  { to: "/schools", label: "School Zones", icon: GraduationCap },
  { to: "/walk", label: "Walk Check", icon: Footprints },
  { to: "/scorecard", label: "Scorecard", icon: Award, accent: "text-blue-400" },
  { to: "/track", label: "Track Code", icon: Search },
  {
    label: "Celebrate Safety!",
    icon: PartyPopper,
    accent: "text-pink-400",
    action: () => celebrateSafety("PAGPAHIYA!"),
  },
];

function DockIconButton({
  item,
  mouseX,
  isActive,
}: {
  item: DockItemDef;
  mouseX: MotionValue<number>;
  isActive: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState(false);

  const distance = useTransform(mouseX, (val) => {
    const bounds = ref.current?.getBoundingClientRect() ?? { x: 0, width: 0 };
    return val - bounds.x - bounds.width / 2;
  });

  const widthSync = useTransform(distance, [-110, 0, 110], [38, 54, 38]);
  const width = useSpring(widthSync, { mass: 0.12, stiffness: 220, damping: 16 });
  const Icon = item.icon;

  const content = (
    <motion.div
      ref={ref}
      style={{ width, height: width }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={cn(
        "relative flex items-center justify-center rounded-xl border transition-colors cursor-pointer select-none",
        isActive
          ? "bg-gradient-to-b from-blue-500 to-blue-700 border-blue-300/70 text-white shadow-[0_0_18px_rgba(59,130,246,0.55)]"
          : "bg-slate-900/90 border-slate-700/80 text-slate-200 hover:bg-slate-800 hover:border-slate-500"
      )}
    >
      <AnimatePresence>
        {hovered && (
          <motion.span
            initial={{ opacity: 0, y: 6, scale: 0.92 }}
            animate={{ opacity: 1, y: -6, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.92 }}
            transition={{ duration: 0.14 }}
            className="pointer-events-none absolute -top-9 whitespace-nowrap rounded-lg bg-[#050b18] border border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-white shadow-xl"
          >
            {item.label}
          </motion.span>
        )}
      </AnimatePresence>

      <Icon className={cn("w-4 h-4", isActive ? "text-white" : item.accent || "text-slate-200")} />

      {isActive && (
        <span className="absolute -bottom-1.5 h-1 w-3.5 rounded-full bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.95)]" />
      )}
    </motion.div>
  );

  if (item.to) {
    return (
      <Link to={item.to} aria-label={item.label}>
        {content}
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={item.action}
      aria-label={item.label}
      className="bg-transparent border-0 p-0"
    >
      {content}
    </button>
  );
}

/**
 * Componentry-inspired floating Magnetic Quick-Action Dock.
 * - Automatically hidden on /staff and /admin consoles to maximize table/video workspace.
 * - Appears smoothly on scroll (> 140px) so it never overlaps above-the-fold KPI cards at y=0.
 */
export function MagneticDock() {
  const mouseX = useMotionValue(Infinity);
  const location = useLocation();
  const [visible, setVisible] = useState(false);

  const isStaffWorkspace =
    location.pathname.startsWith("/staff") || location.pathname.startsWith("/admin");

  useEffect(() => {
    const onScroll = () => {
      setVisible(window.scrollY > 140);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [location.pathname]);

  if (isStaffWorkspace) return null;

  return (
    <div className="pointer-events-none fixed bottom-4 inset-x-0 z-40 hidden md:flex justify-center px-4 print:hidden">
      <AnimatePresence>
        {visible && (
          <motion.nav
            aria-label="Quick action dock"
            onMouseMove={(e) => mouseX.set(e.pageX)}
            onMouseLeave={() => mouseX.set(Infinity)}
            initial={{ y: 36, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 36, opacity: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
            className="pointer-events-auto pp-liquid-glass-dark flex items-end gap-1.5 rounded-2xl border border-white/15 px-2.5 py-1.5"
          >
            {DOCK_ITEMS.map((item) => {
              const isActive = item.to
                ? item.to === "/"
                  ? location.pathname === "/"
                  : location.pathname.startsWith(item.to)
                : false;
              return (
                <DockIconButton
                  key={item.label}
                  item={item}
                  mouseX={mouseX}
                  isActive={isActive}
                />
              );
            })}
          </motion.nav>
        )}
      </AnimatePresence>
    </div>
  );
}
