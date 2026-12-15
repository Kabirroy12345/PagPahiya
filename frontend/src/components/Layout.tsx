import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { Menu, ShieldAlert, X } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/client";
import { getStaffToken, setStaffToken } from "../lib/device";

export function Layout({ children }: { children: React.ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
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

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `min-h-[44px] inline-flex items-center px-3 py-2 rounded text-sm font-medium transition-colors ${
      isActive
        ? "bg-[#0B2A5B] text-white"
        : "text-[#1E293B] hover:bg-slate-100"
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#1E293B]">
      <header className="bg-white border-b border-[#E2E8F0] sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link
            to="/"
            className="flex items-center gap-2.5 text-[#0B2A5B] font-bold text-lg tracking-tight min-h-[44px]"
          >
            <ShieldAlert className="w-6 h-6 text-[#1D4ED8]" aria-hidden="true" />
            <span>PagPahiya</span>
            <span className="hidden sm:inline-block text-xs font-medium text-[#64748B] border-l border-[#E2E8F0] pl-2.5">
              Rider &amp; Pedestrian Safety
            </span>
          </Link>

          <nav className="hidden lg:flex items-center gap-0.5" aria-label="Main navigation">
            <NavLink to="/" end className={navLinkClass}>
              Home
            </NavLink>
            <NavLink to="/report" className={navLinkClass}>
              Report
            </NavLink>
            <NavLink to="/map" className={navLinkClass}>
              Map
            </NavLink>
            <NavLink to="/ride" className={navLinkClass}>
              Ride
            </NavLink>
            <NavLink to="/schools" className={navLinkClass}>
              Schools
            </NavLink>
            <NavLink to="/walk" className={navLinkClass}>
              Walk
            </NavLink>
            <NavLink to="/scorecard" className={navLinkClass}>
              Scorecard
            </NavLink>
            <NavLink to="/track" className={navLinkClass}>
              Track
            </NavLink>
            <NavLink to="/about" className={navLinkClass}>
              About
            </NavLink>
            {me ? (
              <>
                <NavLink to="/staff" className={navLinkClass}>
                  Staff
                </NavLink>
                {me.role === "admin" && (
                  <NavLink to="/admin" className={navLinkClass}>
                    Admin
                  </NavLink>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="min-h-[44px] px-3 py-2 rounded text-sm font-medium text-[#64748B] hover:bg-slate-100"
                >
                  Sign out
                </button>
              </>
            ) : (
              <NavLink to="/staff/login" className={navLinkClass}>
                Staff
              </NavLink>
            )}
          </nav>

          <button
            type="button"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((o) => !o)}
            className="lg:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded border border-[#E2E8F0] bg-white text-[#1E293B]"
          >
            {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {menuOpen && (
          <nav
            className="lg:hidden border-t border-[#E2E8F0] bg-white px-4 py-3 flex flex-col gap-1"
            aria-label="Mobile navigation"
          >
            <NavLink to="/" end onClick={() => setMenuOpen(false)} className={navLinkClass}>
              Home
            </NavLink>
            <NavLink to="/report" onClick={() => setMenuOpen(false)} className={navLinkClass}>
              Report a Danger
            </NavLink>
            <NavLink to="/map" onClick={() => setMenuOpen(false)} className={navLinkClass}>
              Live Map
            </NavLink>
            <NavLink to="/ride" onClick={() => setMenuOpen(false)} className={navLinkClass}>
              Ride Mode
            </NavLink>
            <NavLink to="/schools" onClick={() => setMenuOpen(false)} className={navLinkClass}>
              School Zones
            </NavLink>
            <NavLink to="/walk" onClick={() => setMenuOpen(false)} className={navLinkClass}>
              Walk Check
            </NavLink>
            <NavLink to="/scorecard" onClick={() => setMenuOpen(false)} className={navLinkClass}>
              Scorecard
            </NavLink>
            <NavLink to="/track" onClick={() => setMenuOpen(false)} className={navLinkClass}>
              Track Code
            </NavLink>
            <NavLink to="/about" onClick={() => setMenuOpen(false)} className={navLinkClass}>
              About
            </NavLink>
            {me ? (
              <>
                <NavLink to="/staff" onClick={() => setMenuOpen(false)} className={navLinkClass}>
                  Staff Dashboard
                </NavLink>
                {me.role === "admin" && (
                  <NavLink to="/admin" onClick={() => setMenuOpen(false)} className={navLinkClass}>
                    Admin Console
                  </NavLink>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    handleLogout();
                  }}
                  className="min-h-[44px] text-left px-3 py-2 rounded text-sm font-medium text-[#64748B] hover:bg-slate-100"
                >
                  Sign out ({me.name})
                </button>
              </>
            ) : (
              <NavLink to="/staff/login" onClick={() => setMenuOpen(false)} className={navLinkClass}>
                Staff Login
              </NavLink>
            )}
          </nav>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="bg-white border-t border-[#E2E8F0] mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[#64748B]">
          <div>
            <span className="font-semibold text-[#0B2A5B]">PagPahiya</span> — Built by Safety-Wizards for Road Safety Innovation Challenge &amp; Hackathon 2027.
          </div>
          <div>
            Map data &copy; OpenStreetMap contributors. All times shown in IST.
          </div>
        </div>
      </footer>
    </div>
  );
}
