"use client";

import { useCallback, useEffect, useState } from "react";
import AuthGate, { useAuth } from "../../auth-gate";
import RecordDetailDrawer from "../../record-detail-drawer";
import {
  apiRequest,
  buttonDanger,
  buttonGhost,
  buttonPrimary,
  buttonSecondary,
  displayDateTime,
  inputClass,
  labelClass,
} from "@/lib/ui";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Filter,
  History,
  Lock,
  Phone,
  RefreshCw,
  Search,
  SlidersHorizontal,
  User,
  X,
} from "lucide-react";

type FollowUp = {
  id: string;
  leadId: string;
  assignedToAccountId?: string | null;
  createdByAccountId?: string | null;
  dueAt: string | null;
  status: "PENDING" | "COMPLETED" | "CANCELLED";
  note: string | null;
  outcome: string | null;
  createdAt: string;
  completedAt: string | null;
  lead: {
    id: string;
    name: string;
    phone: string | null;
    email: string | null;
    city: string | null;
    status: string;
  };
  assignedTo: {
    id: string;
    displayName: string | null;
    loginCode: string;
  } | null;
  completedBy: {
    id: string;
    displayName: string | null;
    loginCode: string;
  } | null;
};

type FollowUpResponse = {
  items: FollowUp[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

type TeamAccount = {
  id: string;
  loginCode: string;
  displayName: string | null;
};

type FilterMode = "all" | "overdue" | "dueToday" | "upcoming" | "unassigned" | "completed" | "all_statuses";

function FollowUpsContent() {
  const { user } = useAuth();
  const isCrmManager = Boolean(
    user?.isSystemAccount ||
    user?.roles?.includes("admin") ||
    user?.loginCode === "RCX00000" ||
    user?.permissions?.includes("leads.manage") ||
    user?.permissions?.includes("leads.followups.manage") ||
    user?.permissions?.includes("leads.assign")
  );

  const [tasks, setTasks] = useState<FollowUp[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Assignees list
  const [accounts, setAccounts] = useState<TeamAccount[]>([]);

  // Filter mode & criteria (defaults to user assignee)
  const [mode, setMode] = useState<FilterMode>("all");
  const [assigneeFilter, setAssigneeFilter] = useState("my");

  const [statusFilter, setStatusFilter] = useState("");
  const [dueFrom, setDueFrom] = useState("");
  const [dueTo, setDueTo] = useState("");
  const [createdFrom, setCreatedFrom] = useState("");
  const [createdTo, setCreatedTo] = useState("");
  const [search, setSearch] = useState("");

  // Date filters drawer / toggle
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  // Sorting
  const [sortBy, setSortBy] = useState("dueAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  // Selected lead for drawer
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);

  // Reschedule Modal
  const [rescheduleTask, setRescheduleTask] = useState<FollowUp | null>(null);
  const [newDueDate, setNewDueDate] = useState("");
  const [reschedulingBusy, setReschedulingBusy] = useState(false);

  // Load team assignees on mount (only for managers who can filter across assignees)
  useEffect(() => {
    if (!isCrmManager) return;
    void apiRequest<any>("/crm/leads/assignees")
      .then((res) => {
        const list = Array.isArray(res) ? res : res.items || res.data || [];
        setAccounts(list);
      })
      .catch(() => {
        if (user?.permissions?.includes("account.manage") || user?.loginCode === "RCX00000" || user?.isSystemAccount) {
          void apiRequest<any>("/accounts?limit=100")
            .then((res) => {
              const list = Array.isArray(res) ? res : res.items || res.data || [];
              setAccounts(list);
            })
            .catch(() => { });
        }
      });
  }, [isCrmManager, user]);

  const fetchTasks = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
      params.append("tz", tz);

      if (mode === "all") params.append("status", "PENDING");
      else if (mode === "overdue") params.append("overdue", "true");
      else if (mode === "dueToday") params.append("dueToday", "true");
      else if (mode === "upcoming") params.append("upcoming", "true");
      else if (mode === "unassigned") {
        params.append("unassigned", "true");
        params.append("status", "PENDING");
      }
      else if (mode === "completed") params.append("status", "COMPLETED");

      if (assigneeFilter === "unassigned") {
        params.append("unassigned", "true");
      } else if (assigneeFilter === "my") {
        params.append("assignedToAccountId", user?.accountId || "my");
      } else if (assigneeFilter) {
        params.append("assignedToAccountId", assigneeFilter);
      }

      if (statusFilter) {
        params.append("status", statusFilter);
      }

      if (dueFrom) params.append("dueFrom", dueFrom);
      if (dueTo) params.append("dueTo", dueTo);
      if (createdFrom) params.append("createdFrom", createdFrom);
      if (createdTo) params.append("createdTo", createdTo);

      if (search.trim()) params.append("search", search.trim());
      params.append("sortBy", sortBy);
      params.append("sortOrder", sortOrder);
      params.append("page", page.toString());
      params.append("limit", pageSize.toString());

      const res = await apiRequest<FollowUpResponse>(`/crm/follow-ups?${params.toString()}`);
      setTasks(res.items || []);
      setTotal(res.total || 0);
      setTotalPages(res.totalPages || 1);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load follow-up tasks.");
    } finally {
      setLoading(false);
    }
  }, [
    mode,
    assigneeFilter,
    statusFilter,
    dueFrom,
    dueTo,
    createdFrom,
    createdTo,
    search,
    sortBy,
    sortOrder,
    page,
    pageSize,
  ]);

  useEffect(() => {
    void fetchTasks();
  }, [fetchTasks]);

  const handleSort = (field: string) => {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setSortOrder(field === "createdAt" || field === "recent" ? "desc" : "asc");
    }
    setPage(1);
  };

  const handleResetFilters = () => {
    setMode("all");
    setAssigneeFilter("my");
    setStatusFilter("");
    setDueFrom("");
    setDueTo("");
    setCreatedFrom("");
    setCreatedTo("");
    setSearch("");
    setSortBy("dueAt");
    setSortOrder("desc");
    setPage(1);
  };

  const activeFiltersCount = [
    mode !== "all",
    Boolean(assigneeFilter && assigneeFilter !== "my" && assigneeFilter !== user?.accountId),
    Boolean(statusFilter),
    Boolean(dueFrom || dueTo),
    Boolean(createdFrom || createdTo),
    Boolean(search.trim()),
  ].filter(Boolean).length;

  const handleComplete = async (task: FollowUp) => {
    const outcome = window.prompt("Enter task completion outcome or client notes:") ?? "";
    try {
      await apiRequest(`/crm/follow-ups/${task.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          status: "COMPLETED",
          outcome: outcome || undefined,
        }),
      });
      await fetchTasks();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to complete task.");
    }
  };

  const handleCancelTask = async (task: FollowUp) => {
    if (!window.confirm("Cancel this follow-up task?")) return;
    try {
      await apiRequest(`/crm/follow-ups/${task.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "CANCELLED" }),
      });
      await fetchTasks();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to cancel task.");
    }
  };

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleTask || !newDueDate) return;
    setReschedulingBusy(true);
    try {
      await apiRequest(`/crm/follow-ups/${rescheduleTask.id}`, {
        method: "PATCH",
        body: JSON.stringify({ dueAt: newDueDate }),
      });
      setRescheduleTask(null);
      await fetchTasks();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to reschedule task.");
    } finally {
      setReschedulingBusy(false);
    }
  };

  const renderSortIcon = (field: string) => {
    if (sortBy !== field) {
      return <ArrowUpDown size={13} className="text-slate-300 opacity-60 inline-block ml-1" />;
    }
    return sortOrder === "asc" ? (
      <ArrowUp size={13} className="text-blue-600 inline-block ml-1 font-bold" />
    ) : (
      <ArrowDown size={13} className="text-blue-600 inline-block ml-1 font-bold" />
    );
  };

  return (
    <div className="mx-auto w-full max-w-[1560px] px-3 py-6 sm:px-6 lg:px-8 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Follow-ups Workspace
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Track client call schedules, reminders, overdue tasks, and sales activity follow-ups.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void fetchTasks()}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
              title="Refresh"
            >
              <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
              Refresh
            </button>
          </div>
        </div>

        {/* Filter Quick Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
          {[
            { id: "all" as const, label: "All Active" },
            { id: "overdue" as const, label: "Overdue" },
            { id: "dueToday" as const, label: "Due Today" },
            { id: "upcoming" as const, label: "Upcoming" },
            { id: "unassigned" as const, label: "Unassigned" },
            { id: "completed" as const, label: "Completed History" },
            { id: "all_statuses" as const, label: "All Statuses" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setMode(tab.id);
                setPage(1);
              }}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                mode === tab.id
                  ? "bg-blue-600 text-white shadow-xs"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              {tab.label}
            </button>
          ))}
          <span className="ml-auto text-xs text-slate-400 font-medium">
            Total: {total} tasks
          </span>
        </div>

        {/* Primary Filter Toolbar */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          {/* Quick Assignee Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setAssigneeFilter("my");
                  setPage(1);
                }}
                className={`rounded-lg px-3 py-1 text-xs font-bold transition flex items-center gap-1.5 ${
                  assigneeFilter === "my" || (Boolean(user?.accountId) && assigneeFilter === user?.accountId)
                    ? "bg-white text-blue-700 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <User size={13} />
                My Follow-ups
              </button>
              {isCrmManager && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setAssigneeFilter("");
                      setPage(1);
                    }}
                    className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                      !assigneeFilter
                        ? "bg-white text-blue-700 shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    All Assignees
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAssigneeFilter("unassigned");
                      setPage(1);
                    }}
                    className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                      assigneeFilter === "unassigned"
                        ? "bg-white text-amber-700 shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Unassigned
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* Search */}
            <div className="relative">
              <Search
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                placeholder="Search notes, client name, phone…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className={`${inputClass} pl-9 py-2 text-xs`}
              />
            </div>

            {/* Assignee Filter Dropdown */}
            <div>
              <select
                disabled={!isCrmManager}
                value={
                  assigneeFilter === "my" || (Boolean(user?.accountId) && assigneeFilter === user?.accountId)
                    ? "my"
                    : assigneeFilter
                }
                onChange={(e) => {
                  setAssigneeFilter(e.target.value);
                  setPage(1);
                }}
                className={`${inputClass} py-2 text-xs font-medium w-full ${!isCrmManager ? "bg-slate-50 cursor-not-allowed opacity-90" : ""}`}
              >
                {isCrmManager && <option value="">👤 All Assignees</option>}
                <option value="my">
                  ⭐ Assigned to Me {user?.displayName ? `(${user.displayName})` : user?.loginCode ? `(${user.loginCode})` : ""}
                </option>
                {isCrmManager && (
                  <>
                    <option value="unassigned">⚠️ Unassigned Follow-ups</option>
                    {accounts
                      .filter((acc) => acc.id !== user?.accountId)
                      .map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.loginCode} · {acc.displayName || "User"}
                        </option>
                      ))}
                  </>
                )}
              </select>
            </div>

            {/* Status Filter */}
            <div>
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className={`${inputClass} py-2 text-xs font-medium w-full`}
              >
                <option value="">📊 Filter by Status (Any)</option>
                <option value="PENDING">Pending Tasks</option>
                <option value="COMPLETED">Completed Tasks</option>
                <option value="CANCELLED">Cancelled Tasks</option>
              </select>
            </div>

            {/* Sorting Dropdown */}
            <div>
              <select
                value={`${sortBy}:${sortOrder}`}
                onChange={(e) => {
                  const [f, o] = e.target.value.split(":");
                  setSortBy(f);
                  setSortOrder((o as "asc" | "desc") || "asc");
                  setPage(1);
                }}
                className={`${inputClass} py-2 text-xs font-medium w-full`}
              >
                <option value="dueAt:desc">📅 Due Date (Latest First)</option>
                <option value="dueAt:asc">📅 Due Date (Soonest First)</option>
                <option value="createdAt:desc">✨ Recently Created</option>
                <option value="assignee:asc">👤 Assignee (A to Z)</option>
                <option value="assignee:desc">👤 Assignee (Z to A)</option>
                <option value="leadName:asc">🏢 Lead Name (A to Z)</option>
                <option value="leadName:desc">🏢 Lead Name (Z to A)</option>
                <option value="status:asc">📊 Status (Pending First)</option>
                <option value="note:asc">📝 Task Note (A to Z)</option>
              </select>
            </div>
          </div>

          {/* Advanced Date Range Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition"
              >
                <SlidersHorizontal size={13} className="text-slate-500" />
                {showAdvancedFilters ? "Hide Date Filters" : "More Date Filters"}
                {(dueFrom || dueTo || createdFrom || createdTo) && (
                  <span className="h-1.5 w-1.5 rounded-full bg-blue-600" />
                )}
              </button>

              {activeFiltersCount > 0 && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1 text-xs text-rose-600 hover:text-rose-700 font-medium transition"
                >
                  <X size={13} />
                  Clear all filters ({activeFiltersCount})
                </button>
              )}
            </div>

            {/* Active Filters Badges */}
            <div className="flex flex-wrap items-center gap-2">
              {assigneeFilter && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200">
                  <User size={12} />
                  {assigneeFilter === "unassigned"
                    ? "Unassigned"
                    : accounts.find((a) => a.id === assigneeFilter)?.displayName ||
                      accounts.find((a) => a.id === assigneeFilter)?.loginCode ||
                      "Selected Assignee"}
                  <button
                    type="button"
                    onClick={() => {
                      setAssigneeFilter("");
                      setPage(1);
                    }}
                    className="hover:text-blue-900"
                  >
                    <X size={12} />
                  </button>
                </span>
              )}

              {statusFilter && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
                  Status: {statusFilter}
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter("");
                      setPage(1);
                    }}
                    className="hover:text-slate-900"
                  >
                    <X size={12} />
                  </button>
                </span>
              )}

              {(dueFrom || dueTo) && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200">
                  <Calendar size={12} />
                  Due: {dueFrom || "…"} to {dueTo || "…"}
                  <button
                    type="button"
                    onClick={() => {
                      setDueFrom("");
                      setDueTo("");
                      setPage(1);
                    }}
                    className="hover:text-amber-900"
                  >
                    <X size={12} />
                  </button>
                </span>
              )}

              {search && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
                  &quot;{search}&quot;
                  <button
                    type="button"
                    onClick={() => {
                      setSearch("");
                      setPage(1);
                    }}
                    className="hover:text-slate-900"
                  >
                    <X size={12} />
                  </button>
                </span>
              )}
            </div>
          </div>

          {/* Expanded Date Inputs */}
          {showAdvancedFilters && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-100 bg-slate-50/50 p-3 rounded-xl">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Due Date (From)
                </label>
                <input
                  type="date"
                  value={dueFrom}
                  onChange={(e) => {
                    setDueFrom(e.target.value);
                    setPage(1);
                  }}
                  className={`${inputClass} py-1.5 text-xs`}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Due Date (To)
                </label>
                <input
                  type="date"
                  value={dueTo}
                  onChange={(e) => {
                    setDueTo(e.target.value);
                    setPage(1);
                  }}
                  className={`${inputClass} py-1.5 text-xs`}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Created (From)
                </label>
                <input
                  type="date"
                  value={createdFrom}
                  onChange={(e) => {
                    setCreatedFrom(e.target.value);
                    setPage(1);
                  }}
                  className={`${inputClass} py-1.5 text-xs`}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Created (To)
                </label>
                <input
                  type="date"
                  value={createdTo}
                  onChange={(e) => {
                    setCreatedTo(e.target.value);
                    setPage(1);
                  }}
                  className={`${inputClass} py-1.5 text-xs`}
                />
              </div>
            </div>
          )}
        </div>

        {error && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Tasks List */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/75 text-xs font-bold uppercase tracking-wider text-slate-500 select-none">
                  <th
                    className="px-5 py-3.5 cursor-pointer hover:bg-slate-100 transition"
                    onClick={() => handleSort("note")}
                  >
                    <span className="inline-flex items-center">
                      Task Description {renderSortIcon("note")}
                    </span>
                  </th>
                  <th
                    className="px-5 py-3.5 cursor-pointer hover:bg-slate-100 transition"
                    onClick={() => handleSort("leadName")}
                  >
                    <span className="inline-flex items-center">
                      Related Lead {renderSortIcon("leadName")}
                    </span>
                  </th>
                  <th
                    className="px-5 py-3.5 cursor-pointer hover:bg-slate-100 transition"
                    onClick={() => handleSort("dueAt")}
                  >
                    <span className="inline-flex items-center">
                      Scheduled Due {renderSortIcon("dueAt")}
                    </span>
                  </th>
                  <th
                    className="px-5 py-3.5 cursor-pointer hover:bg-slate-100 transition"
                    onClick={() => handleSort("assignee")}
                  >
                    <span className="inline-flex items-center">
                      Assignee {renderSortIcon("assignee")}
                    </span>
                  </th>
                  <th
                    className="px-5 py-3.5 cursor-pointer hover:bg-slate-100 transition"
                    onClick={() => handleSort("status")}
                  >
                    <span className="inline-flex items-center">
                      Status {renderSortIcon("status")}
                    </span>
                  </th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && tasks.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-sm text-slate-500">
                      <RefreshCw size={20} className="animate-spin inline-block mr-2 text-blue-600" />
                      Loading follow-ups…
                    </td>
                  </tr>
                ) : tasks.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-sm text-slate-500">
                      No follow-up tasks match the selected filters.
                      {activeFiltersCount > 0 && (
                        <div className="mt-2">
                          <button
                            type="button"
                            onClick={handleResetFilters}
                            className="text-xs font-semibold text-blue-600 hover:text-blue-800"
                          >
                            Reset filters
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ) : (
                  tasks.map((task) => (
                    <tr key={task.id} className="hover:bg-slate-50/60 transition">
                      <td className="px-5 py-4">
                        <div className="font-semibold text-slate-900">{task.note || "Task"}</div>
                        {task.outcome && (
                          <div className="text-xs text-emerald-700 font-medium mt-1">
                            Outcome: {task.outcome}
                          </div>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        <button
                          type="button"
                          onClick={() => setSelectedLeadId(task.lead.id)}
                          className="font-medium text-blue-700 hover:text-blue-900 text-left inline-flex items-center gap-1 group"
                        >
                          {task.lead.name}
                          <ExternalLink size={12} className="opacity-0 group-hover:opacity-100 transition" />
                        </button>
                        <div className="text-xs text-slate-400 mt-0.5">
                          {task.lead.phone || task.lead.city || "—"}
                        </div>
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap text-xs text-slate-700 font-medium">
                        {displayDateTime(task.dueAt)}
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap text-xs">
                        {task.assignedTo ? (
                          <div className="flex items-center gap-1.5">
                            <span className="h-6 w-6 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-[10px]">
                              {(task.assignedTo.displayName || task.assignedTo.loginCode)
                                .slice(0, 2)
                                .toUpperCase()}
                            </span>
                            <div>
                              <div className="font-medium text-slate-800">
                                <span className="font-mono text-blue-600 font-semibold">{task.assignedTo.loginCode}</span> · {task.assignedTo.displayName || "User"}
                              </div>
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic">Unassigned</span>
                        )}
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-md px-2.5 py-1 text-xs font-semibold ${
                            task.status === "COMPLETED"
                              ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-700/10"
                              : task.status === "CANCELLED"
                              ? "bg-slate-100 text-slate-600"
                              : "bg-amber-50 text-amber-700 ring-1 ring-amber-700/10"
                          }`}
                        >
                          {task.status}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          {task.status === "PENDING" && (() => {
                            const isAssignee = (task.assignedTo?.id || task.assignedToAccountId) === user?.accountId;
                            const isCreator = task.createdByAccountId === user?.accountId;
                            const isUnassigned = !task.assignedTo && !task.assignedToAccountId;
                            const canComplete = isAssignee || isUnassigned || isCrmManager;
                            const canCancelOrReschedule = isAssignee || isCreator || isUnassigned || isCrmManager;

                            return (
                              <>
                                {canComplete ? (
                                  <button
                                    type="button"
                                    onClick={() => void handleComplete(task)}
                                    className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 transition"
                                  >
                                    Complete
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled
                                    title={`Assigned to ${task.assignedTo?.displayName || task.assignedTo?.loginCode || "another user"}. Only the assignee can complete this task.`}
                                    className="inline-flex items-center gap-1 rounded-lg bg-slate-100 border border-slate-200 px-2 py-1.5 text-xs font-medium text-slate-400 cursor-not-allowed"
                                  >
                                    <Lock size={12} />
                                    Complete
                                  </button>
                                )}

                                {canCancelOrReschedule && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRescheduleTask(task);
                                        setNewDueDate(task.dueAt ? task.dueAt.slice(0, 16) : "");
                                      }}
                                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
                                    >
                                      Reschedule
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleCancelTask(task)}
                                      className="rounded-lg p-1.5 text-slate-400 hover:text-rose-600 transition"
                                      title="Cancel Task"
                                    >
                                      <X size={15} />
                                    </button>
                                  </>
                                )}
                              </>
                            );
                          })()}
                          {task.status === "COMPLETED" && (
                            <span className="text-xs text-slate-400">
                              Done on {displayDateTime(task.completedAt)}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination & Records Per Page */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-slate-200 px-5 py-3.5 text-xs font-medium text-slate-500">
            <div className="flex flex-wrap items-center gap-3">
              <span>
                {total > 0
                  ? `Showing ${(page - 1) * pageSize + 1} to ${Math.min(page * pageSize, total)} of ${total} follow-ups`
                  : "No follow-ups found"}
              </span>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-400">Records per page:</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-700 outline-none focus:border-blue-600 cursor-pointer"
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span>Page {page} of {totalPages}</span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className={buttonSecondary + " text-xs py-1 px-2.5"}
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className={buttonSecondary + " text-xs py-1 px-2.5"}
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Reschedule Modal */}
        {rescheduleTask && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
            <div className="relative w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
              <h3 className="text-base font-bold text-slate-950">
                Reschedule Follow-up
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Set a new due date and time for task: &quot;{rescheduleTask.note}&quot;
              </p>

              <form onSubmit={handleRescheduleSubmit} className="mt-4 space-y-4">
                <div>
                  <label className={labelClass}>New Due Date & Time</label>
                  <input
                    required
                    type="datetime-local"
                    className={inputClass}
                    value={newDueDate}
                    onChange={(e) => setNewDueDate(e.target.value)}
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setRescheduleTask(null)}
                    className={buttonSecondary}
                    disabled={reschedulingBusy}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className={buttonPrimary}
                    disabled={reschedulingBusy}
                  >
                    {reschedulingBusy ? "Rescheduling…" : "Confirm Reschedule"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Lead Drawer Link */}
        {selectedLeadId && (
          <RecordDetailDrawer
            open={Boolean(selectedLeadId)}
            onClose={() => setSelectedLeadId(null)}
            title="Lead Details"
            recordType="Lead"
            recordId={selectedLeadId}
            fields={[]}
            onRecordUpdated={() => void fetchTasks()}
          />
        )}
      </div>
  );
}

export default function FollowUpsPage() {
  return (
    <AuthGate>
      <FollowUpsContent />
    </AuthGate>
  );
}
