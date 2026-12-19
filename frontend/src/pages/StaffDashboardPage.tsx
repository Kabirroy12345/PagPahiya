import { useMemo, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, ArrowUpDown, ClipboardList, Construction, Shield } from "lucide-react";
import { api, ApiError } from "../api/client";
import { CaseClusterMap } from "../components/CaseMap";
import {
  AwaitingBadge,
  EscalationBadge,
  PriorityBadge,
  StatusBadge,
} from "../components/Badges";
import { EmptyState, ErrorState, LoadingState } from "../components/States";
import { CATEGORY_LABEL, getDueLabel } from "../lib/format";
import { getStaffToken } from "../lib/device";
import { LiquidGlassPanel } from "../components/ui/WatermelonControls";
import { AnimatedNumber, TextureCard } from "../components/ui/TextureCard";
import { LiquidMetalButton } from "../components/ui/LiquidMetal";
import { PageHeading, RoadworkConeSign } from "../components/ui/RoadSafetySymbols";
import { useToast } from "../components/ui/Toast";

export function StaffDashboardPage() {
  const token = getStaffToken();
  const [statusFilter, setStatusFilter] = useState("");
  const [bandFilter, setBandFilter] = useState("");
  const [sortBy, setSortBy] = useState<"priority" | "due">("priority");
  const [sortAsc, setSortAsc] = useState(false);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [rwTitle, setRwTitle] = useState("");
  const [rwLat, setRwLat] = useState("22.7196");
  const [rwLng, setRwLng] = useState("75.8577");
  const [rwStart, setRwStart] = useState(() => new Date().toISOString().slice(0, 16));
  const [rwEnd, setRwEnd] = useState(() => new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 16));
  const [rwDiversion, setRwDiversion] = useState("");

  const { data: me, isLoading: meLoading } = useQuery({
    queryKey: ["auth-me"],
    queryFn: api.getMe,
    enabled: Boolean(token),
    retry: false,
  });

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["staff-dashboard"],
    queryFn: api.getStaffDashboard,
    enabled: Boolean(me),
  });

  const { data: roadworks } = useQuery({
    queryKey: ["roadworks"],
    queryFn: () => api.getRoadworks(true),
    enabled: Boolean(me),
  });

  const createRwMutation = useMutation({
    mutationFn: () =>
      api.createRoadwork({
        title: rwTitle,
        description: rwTitle,
        lat: Number(rwLat),
        lng: Number(rwLng),
        start_date: new Date(rwStart).toISOString(),
        end_date: new Date(rwEnd).toISOString(),
        diversion_note: rwDiversion,
        agency_id: me?.agency_id || undefined,
      }),
    onSuccess: () => {
      setRwTitle("");
      setRwDiversion("");
      toast("Active roadwork published to Live Map & Ride Mode.", "success");
      queryClient.invalidateQueries({ queryKey: ["roadworks"] });
    },
    onError: (err) => {
      toast(err instanceof ApiError ? err.message : "Could not save roadwork.", "error");
    },
  });

  const deactivateRwMutation = useMutation({
    mutationFn: (id: string) => api.deactivateRoadwork(id),
    onSuccess: () => {
      toast("Roadwork ended and cleared from active alerts.", "info");
      queryClient.invalidateQueries({ queryKey: ["roadworks"] });
    },
    onError: (err) => {
      toast(err instanceof ApiError ? err.message : "Could not end roadwork.", "error");
    },
  });

  const filteredAndSorted = useMemo(() => {
    const list = (data?.cases || []).filter((c) => {
      if (statusFilter && c.status !== statusFilter) return false;
      if (bandFilter && c.priority_band !== bandFilter) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === "priority") {
        return sortAsc
          ? a.priority_score - b.priority_score
          : b.priority_score - a.priority_score;
      }
      const da = a.due_at ? new Date(a.due_at).getTime() : Number.MAX_SAFE_INTEGER;
      const db = b.due_at ? new Date(b.due_at).getTime() : Number.MAX_SAFE_INTEGER;
      return sortAsc ? da - db : db - da;
    });
  }, [data?.cases, statusFilter, bandFilter, sortBy, sortAsc]);

  if (!token) return <Navigate to="/staff/login" replace />;
  if (meLoading || isLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-8">
        <LoadingState message="Loading officer dashboard..." />
      </div>
    );
  }
  if (!me) return <Navigate to="/staff/login" replace />;
  if (isError || !data) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-8">
        <ErrorState
          message={error instanceof ApiError ? error.message : "Failed to load dashboard."}
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  const toggleSort = (col: "priority" | "due") => {
    if (sortBy === col) {
      setSortAsc((a) => !a);
    } else {
      setSortBy(col);
      setSortAsc(col === "due");
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <LiquidGlassPanel>
        <PageHeading
          eyebrow={me.role === "admin" ? "WARD OPERATIONS COMMAND" : "AGENCY DISPATCH CONSOLE"}
          title={me.role === "admin" ? "All Agencies Dashboard" : `${me.agency_name || "Agency"} Dashboard`}
          subtitle={`Signed in as ${me.name} (${me.role}) — manage assigned danger spots, SLA deadlines, and active roadworks.`}
          symbol={<RoadworkConeSign className="w-8 h-8" />}
          actions={
            <div className="flex flex-wrap gap-2.5">
              <Link
                to="/staff/committee"
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-[#07122b] text-sm font-semibold shadow-sm transition-colors"
              >
                <ClipboardList className="w-4 h-4 text-[#1D4ED8]" />
                <span>Committee Report</span>
              </Link>
              {me.role === "admin" && (
                <LiquidMetalButton to="/admin" variant="cobalt" size="md">
                  <Shield className="w-4 h-4" />
                  <span>Admin Console</span>
                </LiquidMetalButton>
              )}
            </div>
          }
        />
      </LiquidGlassPanel>

      {/* Summary KPI Bento */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <TextureCard accent="cobalt" innerClassName="p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Open</div>
          <div className="text-3xl font-extrabold text-[#1D4ED8] mt-1">
            <AnimatedNumber value={data.open_count} />
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Active assigned backlog</div>
        </TextureCard>

        <TextureCard accent="crimson" beam={data.overdue_count > 0} innerClassName="p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-red-700">Overdue</div>
          <div className="text-3xl font-extrabold text-[#B91C1C] mt-1">
            <AnimatedNumber value={data.overdue_count} />
          </div>
          <div className="text-[11px] text-red-700/80 mt-0.5">Past SLA deadline</div>
        </TextureCard>

        <TextureCard accent="amber" innerClassName="p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-800">
            Awaiting Confirmation
          </div>
          <div className="text-3xl font-extrabold text-amber-700 mt-1">
            <AnimatedNumber value={data.awaiting_confirmation_count} />
          </div>
          <div className="text-[11px] text-amber-800/80 mt-0.5">Pending citizen &amp; proof check</div>
        </TextureCard>

        <TextureCard accent="emerald" beam innerClassName="p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
            Verified Closed
          </div>
          <div className="text-3xl font-extrabold text-emerald-700 mt-1">
            <AnimatedNumber value={data.verified_closed_count} />
          </div>
          <div className="text-[11px] text-emerald-700/80 mt-0.5">Closed with Proof of Safety</div>
        </TextureCard>
      </div>

      {/* Live Cluster Map */}
      <TextureCard spotlight={false} innerClassName="p-2.5 bg-white">
        <CaseClusterMap cases={filteredAndSorted} heightClass="h-72" />
      </TextureCard>

      {/* Filters & Assigned Cases Table */}
      <TextureCard spotlight={false} innerClassName="p-0 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200/80 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[#07122b] uppercase tracking-wider">
              Assigned Cases ({filteredAndSorted.length})
            </h2>
            <p className="text-xs text-slate-500">Click Priority or Deadline to sort your work queue</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Filter status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 text-sm font-medium bg-white shadow-sm"
            >
              <option value="">All statuses</option>
              <option value="assigned">Assigned</option>
              <option value="in_progress">In Progress</option>
              <option value="reopened">Reopened</option>
              <option value="repair_submitted">Repair Submitted</option>
              <option value="repaired_still_risky">Repaired (Still Risky)</option>
              <option value="not_enough_data">Not Enough Data</option>
              <option value="verified_closed">Verified Closed</option>
            </select>
            <select
              aria-label="Filter priority"
              value={bandFilter}
              onChange={(e) => setBandFilter(e.target.value)}
              className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 text-sm font-medium bg-white shadow-sm"
            >
              <option value="">All priorities</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
        </div>

        {filteredAndSorted.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title="No cases match these filters"
              description="Adjust the status or priority filter to view other cases."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200/80 text-[11px] uppercase tracking-wider text-slate-500 bg-white">
                  <th className="py-3 px-5 font-semibold">Case</th>
                  <th className="py-3 px-4 font-semibold">Category</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold">
                    <button
                      type="button"
                      onClick={() => toggleSort("priority")}
                      className="inline-flex items-center gap-1 font-semibold uppercase tracking-wider text-[#07122b] hover:text-[#1D4ED8]"
                    >
                      <span>Priority</span>
                      <ArrowUpDown className="w-3.5 h-3.5" />
                    </button>
                  </th>
                  <th className="py-3 px-4 font-semibold">
                    <button
                      type="button"
                      onClick={() => toggleSort("due")}
                      className="inline-flex items-center gap-1 font-semibold uppercase tracking-wider text-[#07122b] hover:text-[#1D4ED8]"
                    >
                      <span>Deadline</span>
                      <ArrowUpDown className="w-3.5 h-3.5" />
                    </button>
                  </th>
                  <th className="py-3 px-5 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 bg-white/90">
                {filteredAndSorted.map((c) => {
                  const due = getDueLabel(c.due_at, c.status);
                  return (
                    <tr key={c.id} className="hover:bg-blue-50/40 transition-colors">
                      <td className="py-3.5 px-5">
                        <div className="font-mono text-xs font-bold text-[#07122b]">{c.public_id}</div>
                        <div className="text-xs font-medium text-slate-800 mt-0.5">{c.title}</div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {CATEGORY_LABEL[c.category] || c.category}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap gap-1.5">
                          <StatusBadge status={c.status} />
                          <EscalationBadge level={c.escalation_level} />
                          <AwaitingBadge awaiting={c.awaiting_confirmation} />
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <PriorityBadge band={c.priority_band} score={c.priority_score} />
                      </td>
                      <td
                        className={`py-3.5 px-4 text-xs whitespace-nowrap ${
                          due.overdue ? "text-[#B91C1C] font-bold" : "text-slate-600"
                        }`}
                      >
                        {due.text}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <Link
                          to={`/staff/cases/${c.public_id}`}
                          className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-[#1D4ED8] hover:bg-blue-50 hover:border-blue-300 transition-colors shadow-sm"
                        >
                          <span>Open</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </TextureCard>

      {/* Roadworks Watch */}
      <TextureCard accent="amber" spotlight={false} innerClassName="p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Construction className="w-5 h-5 text-amber-600" />
          <div>
            <h2 className="text-base font-extrabold text-[#07122b]">Roadworks Watch</h2>
            <p className="text-xs text-slate-500">
              Publish temporary roadworks &amp; diversions directly to the public Live Map and Rider Voice Alerts.
            </p>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            createRwMutation.mutate();
          }}
          className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm"
        >
          <input
            type="text"
            required
            placeholder="Roadwork title (e.g. Culvert repair)"
            value={rwTitle}
            onChange={(e) => setRwTitle(e.target.value)}
            className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white shadow-sm"
          />
          <input
            type="number"
            step="0.000001"
            value={rwLat}
            onChange={(e) => setRwLat(e.target.value)}
            placeholder="Latitude"
            className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white font-mono shadow-sm"
          />
          <input
            type="number"
            step="0.000001"
            value={rwLng}
            onChange={(e) => setRwLng(e.target.value)}
            placeholder="Longitude"
            className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white font-mono shadow-sm"
          />
          <input
            type="datetime-local"
            value={rwStart}
            onChange={(e) => setRwStart(e.target.value)}
            className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white shadow-sm"
          />
          <input
            type="datetime-local"
            value={rwEnd}
            onChange={(e) => setRwEnd(e.target.value)}
            className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white shadow-sm"
          />
          <input
            type="text"
            placeholder="Diversion note"
            value={rwDiversion}
            onChange={(e) => setRwDiversion(e.target.value)}
            className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white shadow-sm"
          />
          <div className="sm:col-span-3">
            <LiquidMetalButton
              type="submit"
              variant="cobalt"
              size="md"
              disabled={createRwMutation.isPending}
              className="w-full"
            >
              {createRwMutation.isPending ? "Publishing..." : "Publish Active Roadwork"}
            </LiquidMetalButton>
          </div>
        </form>

        {roadworks && roadworks.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-slate-200/70">
            {roadworks.map((rw) => (
              <div
                key={rw.id}
                className="p-3.5 rounded-xl border border-slate-200/90 bg-slate-50/90 flex items-center justify-between gap-3 text-xs"
              >
                <div>
                  <strong className="text-[#07122b]">{rw.title}</strong>{" "}
                  <span className="font-mono text-slate-500">
                    ({rw.lat.toFixed(4)}, {rw.lng.toFixed(4)})
                  </span>
                  {rw.diversion_note && (
                    <span className="text-slate-600 ml-2">— {rw.diversion_note}</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => deactivateRwMutation.mutate(rw.id)}
                  className="px-3 py-1.5 rounded-xl border border-red-200 bg-white hover:bg-red-50 font-bold text-[#B91C1C] transition-colors shrink-0"
                >
                  End
                </button>
              </div>
            ))}
          </div>
        )}
      </TextureCard>
    </div>
  );
}
