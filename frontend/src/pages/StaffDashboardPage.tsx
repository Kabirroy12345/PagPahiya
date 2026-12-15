import { useMemo, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpDown } from "lucide-react";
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

export function StaffDashboardPage() {
  const token = getStaffToken();
  const [statusFilter, setStatusFilter] = useState("");
  const [bandFilter, setBandFilter] = useState("");
  const [sortBy, setSortBy] = useState<"priority" | "due">("priority");
  const [sortAsc, setSortAsc] = useState(false);
  const queryClient = useQueryClient();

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
      queryClient.invalidateQueries({ queryKey: ["roadworks"] });
    },
  });

  const deactivateRwMutation = useMutation({
    mutationFn: (id: string) => api.deactivateRoadwork(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["roadworks"] }),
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0B2A5B]">
            {me.role === "admin" ? "All Agencies Dashboard" : `${me.agency_name || "Agency"} Dashboard`}
          </h1>
          <p className="text-sm text-[#64748B]">Signed in as {me.name} ({me.role})</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/staff/committee"
            className="min-h-[44px] inline-flex items-center px-4 py-2 rounded border border-[#E2E8F0] bg-white text-[#0B2A5B] text-sm font-semibold"
          >
            Monthly Committee Report
          </Link>
          {me.role === "admin" && (
            <Link
              to="/admin"
              className="min-h-[44px] inline-flex items-center px-4 py-2 rounded bg-[#0B2A5B] text-white text-sm font-semibold"
            >
              Open Admin Console
            </Link>
          )}
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded p-4">
          <div className="text-xs font-medium text-[#64748B]">Open</div>
          <div className="text-2xl font-bold text-[#1D4ED8] mt-1">{data.open_count}</div>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded p-4">
          <div className="text-xs font-medium text-[#64748B]">Overdue</div>
          <div className="text-2xl font-bold text-[#B91C1C] mt-1">{data.overdue_count}</div>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded p-4">
          <div className="text-xs font-medium text-[#64748B]">Awaiting Confirmation</div>
          <div className="text-2xl font-bold text-amber-700 mt-1">{data.awaiting_confirmation_count}</div>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded p-4">
          <div className="text-xs font-medium text-[#64748B]">Verified Closed</div>
          <div className="text-2xl font-bold text-emerald-700 mt-1">{data.verified_closed_count}</div>
        </div>
      </div>

      <CaseClusterMap cases={filteredAndSorted} heightClass="h-72" />

      {/* Filters & Table */}
      <div className="bg-white border border-[#E2E8F0] rounded p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-base font-bold text-[#0B2A5B]">Assigned Cases</h2>
          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Filter status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-h-[44px] px-3 rounded border border-[#E2E8F0] text-sm bg-white"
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
              className="min-h-[44px] px-3 rounded border border-[#E2E8F0] text-sm bg-white"
            >
              <option value="">All priorities</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
        </div>

        {filteredAndSorted.length === 0 ? (
          <EmptyState
            title="No cases match these filters"
            description="Adjust the status or priority filter to view other cases."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-xs text-[#64748B]">
                  <th className="py-2.5 pr-3 font-semibold">Case</th>
                  <th className="py-2.5 pr-3 font-semibold">Category</th>
                  <th className="py-2.5 pr-3 font-semibold">Status</th>
                  <th className="py-2.5 pr-3 font-semibold">
                    <button
                      type="button"
                      onClick={() => toggleSort("priority")}
                      className="inline-flex items-center gap-1 font-semibold text-[#0B2A5B]"
                    >
                      <span>Priority</span>
                      <ArrowUpDown className="w-3.5 h-3.5" />
                    </button>
                  </th>
                  <th className="py-2.5 pr-3 font-semibold">
                    <button
                      type="button"
                      onClick={() => toggleSort("due")}
                      className="inline-flex items-center gap-1 font-semibold text-[#0B2A5B]"
                    >
                      <span>Deadline</span>
                      <ArrowUpDown className="w-3.5 h-3.5" />
                    </button>
                  </th>
                  <th className="py-2.5 font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filteredAndSorted.map((c) => {
                  const due = getDueLabel(c.due_at, c.status);
                  return (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="py-3 pr-3">
                        <div className="font-semibold text-[#0B2A5B]">{c.public_id}</div>
                        <div className="text-xs text-[#1E293B]">{c.title}</div>
                      </td>
                      <td className="py-3 pr-3 text-xs text-[#64748B]">
                        {CATEGORY_LABEL[c.category] || c.category}
                      </td>
                      <td className="py-3 pr-3">
                        <div className="flex flex-wrap gap-1">
                          <StatusBadge status={c.status} />
                          <EscalationBadge level={c.escalation_level} />
                          <AwaitingBadge awaiting={c.awaiting_confirmation} />
                        </div>
                      </td>
                      <td className="py-3 pr-3">
                        <PriorityBadge band={c.priority_band} score={c.priority_score} />
                      </td>
                      <td className={`py-3 pr-3 text-xs ${due.overdue ? "text-[#B91C1C] font-semibold" : "text-[#64748B]"}`}>
                        {due.text}
                      </td>
                      <td className="py-3">
                        <Link
                          to={`/staff/cases/${c.public_id}`}
                          className="min-h-[36px] inline-flex items-center px-3 py-1.5 rounded border border-[#E2E8F0] text-xs font-semibold text-[#1D4ED8] hover:bg-blue-50"
                        >
                          Open
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Roadworks Watch */}
      <section className="bg-white border border-[#E2E8F0] rounded p-5 space-y-4">
        <h2 className="text-base font-bold text-[#0B2A5B]">Roadworks Watch</h2>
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
            className="min-h-[44px] px-3 rounded border border-[#E2E8F0]"
          />
          <input
            type="number"
            step="0.000001"
            value={rwLat}
            onChange={(e) => setRwLat(e.target.value)}
            placeholder="Latitude"
            className="min-h-[44px] px-3 rounded border border-[#E2E8F0]"
          />
          <input
            type="number"
            step="0.000001"
            value={rwLng}
            onChange={(e) => setRwLng(e.target.value)}
            placeholder="Longitude"
            className="min-h-[44px] px-3 rounded border border-[#E2E8F0]"
          />
          <input
            type="datetime-local"
            value={rwStart}
            onChange={(e) => setRwStart(e.target.value)}
            className="min-h-[44px] px-3 rounded border border-[#E2E8F0]"
          />
          <input
            type="datetime-local"
            value={rwEnd}
            onChange={(e) => setRwEnd(e.target.value)}
            className="min-h-[44px] px-3 rounded border border-[#E2E8F0]"
          />
          <input
            type="text"
            placeholder="Diversion note"
            value={rwDiversion}
            onChange={(e) => setRwDiversion(e.target.value)}
            className="min-h-[44px] px-3 rounded border border-[#E2E8F0]"
          />
          <button
            type="submit"
            disabled={createRwMutation.isPending}
            className="min-h-[44px] px-4 py-2 rounded bg-[#1D4ED8] text-white font-semibold sm:col-span-3"
          >
            {createRwMutation.isPending ? "Saving..." : "Add Active Roadwork"}
          </button>
        </form>

        {roadworks && roadworks.length > 0 && (
          <div className="space-y-2">
            {roadworks.map((rw) => (
              <div key={rw.id} className="p-3 rounded border border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between gap-2 text-xs">
                <div>
                  <strong className="text-[#0B2A5B]">{rw.title}</strong> ({rw.lat.toFixed(4)}, {rw.lng.toFixed(4)})
                  {rw.diversion_note && <span className="text-[#64748B] ml-2">— {rw.diversion_note}</span>}
                </div>
                <button
                  type="button"
                  onClick={() => deactivateRwMutation.mutate(rw.id)}
                  className="px-3 py-1.5 rounded border border-[#E2E8F0] bg-white font-medium text-[#B91C1C]"
                >
                  End
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
