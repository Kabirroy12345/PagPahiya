import { useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Languages, LogOut, Menu, X } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/client";
import { getStaffToken, setStaffToken } from "../lib/device";
import { useI18n } from "../lib/i18n";
import { SafetyDynamicIsland } from "./ui/DynamicIsland";
import { MagneticDock } from "./ui/MagneticDock";
import {
  HelmetMandatorySign,
  PagPahiyaLogo,
  SchoolZoneSign,
  VerifiedSafeShieldSign,
  ZebraCrossingSign,
} from "./ui/RoadSafetySymbols";
import { SafetyChatbot } from "./ui/SafetyChatbot";
import { cn } from "../lib/utils";

const PRIMARY_LINKS = [
  { to: "/", labelKey: "nav.home", end: true },
  { to: "/report", labelKey: "nav.report" },
  { to: "/map", labelKey: "nav.map" },
  { to: "/ride", labelKey: "nav.ride" },
  { to: "/schools", labelKey: "nav.schools" },
  { to: "/walk", labelKey: "nav.walk" },
  { to: "/scorecard", labelKey: "nav.scorecard" },
  { to: "/track", labelKey: "nav.track" },
  { to: "/about", labelKey: "nav.about" },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { lang, setLang, t } = useI18n();
  const hasToken = Boolean(getStaffToken());

  const { data: me } = useQuery({
    queryKey: ["auth-me"],
    queryFn: api.getMe,
    enabled: hasToken,
    retry: false,
  });

  const handleLogout = () => {
    setStaffToken(null);
    queryClient.removeQueries({ queryKey: ["auth-me"] });
    navigate("/");
  };

  const mobileLinkClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      "min-h-[44px] inline-flex items-center px-3.5 py-2 rounded-xl text-sm font-semibold transition-all",
      isActive
        ? "bg-[#0B2A5B] text-white shadow-sm"
        : "text-[#1E293B] hover:bg-slate-100"
    );

  return (
    <div className="min-h-screen flex flex-col text-[#0f172a]">
      <header className="pp-liquid-glass border-b border-slate-200/80 sticky top-0 z-30 print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2.5">
          {/* Custom PagPahiya Brand Logo */}
          <Link
            to="/"
            className="group flex items-center gap-2.5 text-[#0B2A5B] font-bold text-lg tracking-tight min-h-[44px] shrink-0"
          >
            <PagPahiyaLogo className="w-10 h-10 drop-shadow-sm group-hover:scale-105 transition-transform" />
            <div className="leading-none">
              <span className="block font-cursive font-bold tracking-normal text-[#07122b] text-[26px] leading-[1.05]">
                PagPahiya
              </span>
              <span className="hidden sm:block text-[9.5px] font-mono font-bold uppercase tracking-[0.18em] text-[#1D4ED8] mt-0.5">
                {t("brand.tagline")}
              </span>
            </div>
          </Link>

          {/* Watermelon UI morphing pill navigation */}
          <nav
            className="hidden lg:flex items-center gap-0.5 rounded-full bg-slate-100/85 border border-slate-200/80 p-1 shadow-inner"
            aria-label="Main navigation"
          >
            {PRIMARY_LINKS.map((item) => {
              const isActive = item.end
                ? location.pathname === item.to
                : location.pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={cn(
                    "relative px-2.5 py-1.5 rounded-full text-xs font-semibold transition-colors z-10 whitespace-nowrap",
                    isActive ? "text-white" : "text-slate-600 hover:text-[#0B2A5B]"
                  )}
                >
                  {isActive && (
                    <motion.span
                      layoutId="pp-nav-pill"
                      transition={{ type: "spring", stiffness: 460, damping: 34 }}
                      className="absolute inset-0 -z-10 rounded-full bg-gradient-to-b from-[#133575] to-[#071636] shadow-sm"
                    />
                  )}
                  {t(item.labelKey)}
                </Link>
              );
            })}

            {me ? (
              <>
                <Link
                  to="/staff"
                  className={cn(
                    "relative px-2.5 py-1.5 rounded-full text-xs font-semibold transition-colors z-10",
                    location.pathname.startsWith("/staff")
                      ? "text-white"
                      : "text-slate-600 hover:text-[#0B2A5B]"
                  )}
                >
                  {location.pathname.startsWith("/staff") && (
                    <motion.span
                      layoutId="pp-nav-pill"
                      transition={{ type: "spring", stiffness: 460, damping: 34 }}
                      className="absolute inset-0 -z-10 rounded-full bg-gradient-to-b from-[#133575] to-[#071636] shadow-sm"
                    />
                  )}
                  {t("nav.staff")}
                </Link>
                {me.role === "admin" && (
                  <Link
                    to="/admin"
                    className={cn(
                      "relative px-2.5 py-1.5 rounded-full text-xs font-semibold transition-colors z-10",
                      location.pathname.startsWith("/admin")
                        ? "text-white"
                        : "text-slate-600 hover:text-[#0B2A5B]"
                    )}
                  >
                    {location.pathname.startsWith("/admin") && (
                      <motion.span
                        layoutId="pp-nav-pill"
                        transition={{ type: "spring", stiffness: 460, damping: 34 }}
                        className="absolute inset-0 -z-10 rounded-full bg-gradient-to-b from-[#133575] to-[#071636] shadow-sm"
                      />
                    )}
                    {t("nav.admin")}
                  </Link>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Sign out"
                  aria-label="Sign out"
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-full text-xs font-semibold text-slate-500 hover:text-red-600 hover:bg-white/70 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </>
            ) : (
              <Link
                to="/staff/login"
                className={cn(
                  "relative px-2.5 py-1.5 rounded-full text-xs font-semibold transition-colors z-10",
                  location.pathname.startsWith("/staff")
                    ? "text-white"
                    : "text-slate-600 hover:text-[#0B2A5B]"
                )}
              >
                {location.pathname.startsWith("/staff") && (
                  <motion.span
                    layoutId="pp-nav-pill"
                    transition={{ type: "spring", stiffness: 460, damping: 34 }}
                    className="absolute inset-0 -z-10 rounded-full bg-gradient-to-b from-[#133575] to-[#071636] shadow-sm"
                  />
                )}
                {t("nav.staff")}
              </Link>
            )}
          </nav>

          {/* Language toggle (EN / हिंदी) + Skiper Dynamic Island + mobile toggle */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLang(lang === "en" ? "hi" : "en")}
              aria-label={lang === "en" ? "Switch to Hindi" : "Switch to English"}
              className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-slate-200/90 bg-white/90 hover:border-blue-300 text-xs font-bold text-[#07122b] shadow-sm transition-colors"
            >
              <Languages className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
              <span>{lang === "en" ? "हिंदी" : "EN"}</span>
            </button>

            <div className="hidden md:block">
              <SafetyDynamicIsland />
            </div>

            <button
              type="button"
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((o) => !o)}
              className="lg:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white/90 text-[#0B2A5B] shadow-sm"
            >
              {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        <AnimatePresence>
          {menuOpen && (
            <motion.nav
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className="lg:hidden overflow-hidden border-t border-slate-200 bg-white/95 backdrop-blur-xl px-4 py-3 flex flex-col gap-1"
              aria-label="Mobile navigation"
            >
              {PRIMARY_LINKS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setMenuOpen(false)}
                  className={mobileLinkClass}
                >
                  {t(item.labelKey)}
                </NavLink>
              ))}
              {me ? (
                <>
                  <NavLink to="/staff" onClick={() => setMenuOpen(false)} className={mobileLinkClass}>
                    {t("nav.staff")} Dashboard
                  </NavLink>
                  {me.role === "admin" && (
                    <NavLink to="/admin" onClick={() => setMenuOpen(false)} className={mobileLinkClass}>
                      {t("nav.admin")} Console
                    </NavLink>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      handleLogout();
                    }}
                    className="min-h-[44px] text-left px-3.5 py-2 rounded-xl text-sm font-medium text-slate-500 hover:bg-slate-100"
                  >
                    Sign out ({me.name})
                  </button>
                </>
              ) : (
                <NavLink to="/staff/login" onClick={() => setMenuOpen(false)} className={mobileLinkClass}>
                  Staff Login
                </NavLink>
              )}
            </motion.nav>
          )}
        </AnimatePresence>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="pp-asphalt-road relative mt-14 overflow-hidden text-slate-200 print:bg-white print:text-slate-700">
        {/* Double Yellow Highway Stop Lines */}
        <div aria-hidden="true" className="w-full space-y-1.5 pt-2">
          <div className="h-[4px] w-full bg-gradient-to-r from-amber-500/80 via-yellow-400 to-amber-500/80 shadow-[0_0_12px_rgba(250,204,21,0.45)]" />
          <div className="h-[4px] w-full bg-gradient-to-r from-amber-500/75 via-yellow-400/95 to-amber-500/75 shadow-[0_0_10px_rgba(250,204,21,0.35)]" />
        </div>

        {/* Footer Info Row — right padding clears the floating Robot FAB */}
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 pr-20 sm:pr-24 pt-5 pb-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 flex-wrap">
            <PagPahiyaLogo className="w-7 h-7 shrink-0" />
            <span className="font-cursive font-bold text-amber-300 text-xl leading-none">
              PagPahiya
            </span>
            <span className="text-slate-300">
              — Built by Safety-Wizards · Road Safety Innovation Challenge &amp; Hackathon 2027.
            </span>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-1.5 print:hidden">
              <HelmetMandatorySign className="w-5 h-5" />
              <ZebraCrossingSign className="w-5 h-5" />
              <SchoolZoneSign className="w-5 h-5" />
              <VerifiedSafeShieldSign className="w-5 h-5" />
            </div>
            <span className="text-slate-400">
              Map data &copy; OpenStreetMap contributors. All times shown in IST.
            </span>
          </div>
        </div>

        {/* Bold Slanted Yellow Zebra Crossing Asphalt Strip at Page End */}
        <div aria-hidden="true" className="relative w-full h-24 sm:h-28 overflow-hidden print:hidden">
          <div className="pp-zebra-crosswalk absolute inset-0 opacity-90" />
          {/* Subtle asphalt wear overlay for realistic road texture */}
          <div
            className="absolute inset-0 opacity-35"
            style={{
              backgroundImage:
                "repeating-radial-gradient(circle at 20% 50%, rgba(12,16,23,0.7) 0px, transparent 3px), repeating-linear-gradient(90deg, rgba(12,16,23,0.28) 0px, transparent 6px)",
              backgroundSize: "18px 18px, 14px 100%",
            }}
          />
          {/* Bottom double yellow curb line */}
          <div className="absolute bottom-2 inset-x-0 space-y-1">
            <div className="h-[3px] w-full bg-yellow-400/85" />
            <div className="h-[3px] w-full bg-yellow-400/70" />
          </div>
        </div>
      </footer>

      <MagneticDock />
      <SafetyChatbot />
    </div>
  );
}
