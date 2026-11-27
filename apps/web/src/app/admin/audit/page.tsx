"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Database,
  Filter,
  KeyRound,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import AuthGate from "../../auth-gate";
import RecordDetailDrawer from "../../record-detail-drawer";

type AuditActor = {
  loginCode: string;
  displayName: string | null;
} | null;

type AuditLog = {
  id: string;
  actorAccountId: string | null;
  actor: AuditActor;
  action: string;
  targetType: string | null;
  targetId: string | null;
  outcome: "SUCCESS" | "FAILURE" | string;
  summary: string;
  metadata: unknown;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
};

type AuditResponse = {
  items: AuditLog[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
};

type MonitorStats = {
  total: number;
  successCount: number;
  failureCount: number;
  logins: {
    success: number;
    failed: number;
    total: number;
  };
  dataMutations: number;
  ai: {
    totalScans: number;
    success: number;
    rejected: number;
    failedAttempts: number;
    breakdown: {
      highDemand503: number;
      quota429: number;
      timeout: number;
      other: number;
    };
  };
};

type ApiError = Error & { status?: number };

const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 disabled:opacity-60";
const labelClass =
  "mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500";
const buttonClass =
  "inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer";

async function apiRequest<T>(path: string): Promise<T> {
  let response: Response;

  try {
    response = await fetch(`/api${path}`, {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
  } catch {
    throw new Error(
      "Could not connect to RCXOS. Check that the API is running.",
    );
  }

  if (!response.ok) {
    const result = await response.json().catch(() => null);
    const message = Array.isArray(result?.message)
      ? result.message.join(", ")
      : result?.message;
    const error = new Error(
      message || `Request failed (${response.status})`,
    ) as ApiError;
    error.status = response.status;
    throw error;
  }

  return response.json() as Promise<T>;
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "medium",
  }).format(date);
}

function outcomeClass(outcome: string) {
  if (outcome === "SUCCESS") {
    return "border-emerald-200 bg-emerald-50 text-emerald-700 font-semibold";
  }
  if (outcome === "FAILURE") {
    return "border-rose-200 bg-rose-50 text-rose-700 font-semibold";
  }
  return "border-slate-200 bg-slate-50 text-slate-600";
}

function formatAction(action: string) {
  return action
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function actionBadgeClass(action: string) {
  const upper = action.toUpperCase();
  if (upper.startsWith("GEMINI_")) {
    if (upper.includes("SUCCEED")) {
      return "bg-cyan-50 text-cyan-800 border-cyan-200";
    }
    if (upper.includes("REJECT")) {
      return "bg-rose-50 text-rose-800 border-rose-200";
    }
    return "bg-amber-50 text-amber-800 border-amber-200";
  }
  if (
    upper.includes("LOGIN") ||
    upper.includes("AUTH") ||
    upper.includes("PASSWORD") ||
    upper.includes("SECURITY")
  ) {
    if (upper.includes("FAIL") || upper.includes("LOCK") || upper.includes("BLOCK")) {
      return "bg-rose-50 text-rose-800 border-rose-200";
    }
    return "bg-purple-50 text-purple-700 border-purple-200";
  }
  if (upper.includes("CREATE") || upper.includes("ADDED") || upper.includes("APPROV")) {
    return "bg-emerald-50 text-emerald-700 border-emerald-200";
  }
  if (
    upper.includes("UPDATE") ||
    upper.includes("EDIT") ||
    upper.includes("ASSIGN") ||
    upper.includes("CHANGE") ||
    upper.includes("RESUBMIT")
  ) {
    return "bg-blue-50 text-blue-700 border-blue-200";
  }
  if (
    upper.includes("DELETE") ||
    upper.includes("ARCHIVE") ||
    upper.includes("VOID") ||
    upper.includes("REJECT")
  ) {
    return "bg-rose-50 text-rose-700 border-rose-200";
  }
  return "bg-slate-100 text-slate-700 border-slate-200";
}

function SystemMonitorManagement() {
  const [data, setData] = useState<AuditResponse | null>(null);
  const [stats, setStats] = useState<MonitorStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<AuditLog | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [importantOnly, setImportantOnly] = useState(true);
  const [action, setAction] = useState("");
  const [outcome, setOutcome] = useState("");
  const [targetType, setTargetType] = useState("");
  const [targetId, setTargetId] = useState("");
  const [actorAccountId, setActorAccountId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [appliedFilters, setAppliedFilters] = useState({
    importantOnly: true,
    action: "",
    outcome: "",
    targetType: "",
    targetId: "",
    actorAccountId: "",
    from: "",
    to: "",
  });

  const query = useMemo(() => {
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(pageSize),
    });
    if (appliedFilters.importantOnly) {
      params.set("importantOnly", "true");
    } else {
      params.set("importantOnly", "false");
    }
    if (appliedFilters.action.trim())
      params.set("action", appliedFilters.action.trim());
    if (appliedFilters.outcome) params.set("outcome", appliedFilters.outcome);
    if (appliedFilters.targetType.trim())
      params.set("targetType", appliedFilters.targetType.trim());
    if (appliedFilters.targetId.trim())
      params.set("targetId", appliedFilters.targetId.trim());
    if (appliedFilters.actorAccountId.trim())
      params.set("actorAccountId", appliedFilters.actorAccountId.trim());
    if (appliedFilters.from)
      params.set(
        "from",
        new Date(`${appliedFilters.from}T00:00:00`).toISOString(),
      );
    if (appliedFilters.to)
      params.set(
        "to",
        new Date(`${appliedFilters.to}T23:59:59.999`).toISOString(),
      );
    return params.toString();
  }, [page, pageSize, appliedFilters]);

  const load = useCallback(
    async (quiet = false) => {
      if (quiet) setRefreshing(true);
      else setLoading(true);
      setError("");

      try {
        const statsParams = new URLSearchParams();
        if (appliedFilters.from) {
          statsParams.set(
            "from",
            new Date(`${appliedFilters.from}T00:00:00`).toISOString(),
          );
        }
        if (appliedFilters.to) {
          statsParams.set(
            "to",
            new Date(`${appliedFilters.to}T23:59:59.999`).toISOString(),
          );
        }

        const [result, statsResult] = await Promise.all([
          apiRequest<AuditResponse>(`/audit?${query}`),
          apiRequest<MonitorStats>(`/audit/stats?${statsParams.toString()}`).catch(() => null),
        ]);

        setData(result);
        if (statsResult) setStats(statsResult);
      } catch (err) {
        const apiError = err as ApiError;
        if (apiError.status === 401) {
          setError(
            "Your session has expired. Sign in again to view system monitor.",
          );
        } else if (apiError.status === 403) {
          setError(
            "You do not have permission to view system monitor. Ask an administrator to grant audit.read.",
          );
        } else {
          setError(
            err instanceof Error ? err.message : "Could not load monitor logs.",
          );
        }
        setData(null);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [query, appliedFilters.from, appliedFilters.to],
  );

  useEffect(() => {
    void load();
  }, [load]);

  function applyFilters(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (
      actorAccountId.trim() &&
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        actorAccountId.trim(),
      )
    ) {
      setError(
        "Actor Account ID must be a valid UUID. Leave it empty to include all actors.",
      );
      return;
    }

    if (from && to && from > to) {
      setError("From date must be before or equal to To date.");
      return;
    }

    setError("");
    setPage(1);
    setAppliedFilters({
      importantOnly,
      action,
      outcome,
      targetType,
      targetId,
      actorAccountId: actorAccountId.trim(),
      from,
      to,
    });
  }

  function clearFilters() {
    setImportantOnly(true);
    setAction("");
    setOutcome("");
    setTargetType("");
    setTargetId("");
    setActorAccountId("");
    setFrom("");
    setTo("");
    setAppliedFilters({
      importantOnly: true,
      action: "",
      outcome: "",
      targetType: "",
      targetId: "",
      actorAccountId: "",
      from: "",
      to: "",
    });
    setError("");
    setPage(1);
  }

  function applyQuickFilter(preset: string) {
    setError("");
    setPage(1);
    const today = new Date().toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    const last7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    if (preset === "important") {
      setImportantOnly(true);
      setAction("");
      setOutcome("");
      setTargetType("");
      setAppliedFilters((prev) => ({
        ...prev,
        importantOnly: true,
        action: "",
        outcome: "",
        targetType: "",
      }));
    } else if (preset === "ai") {
      setImportantOnly(false);
      setAction("GEMINI_");
      setOutcome("");
      setTargetType("");
      setAppliedFilters((prev) => ({
        ...prev,
        importantOnly: false,
        action: "GEMINI_",
        outcome: "",
        targetType: "",
      }));
    } else if (preset === "auth") {
      setImportantOnly(false);
      setAction("LOGIN_");
      setOutcome("");
      setTargetType("");
      setAppliedFilters((prev) => ({
        ...prev,
        importantOnly: false,
        action: "LOGIN_",
        outcome: "",
        targetType: "",
      }));
    } else if (preset === "mutations") {
      setImportantOnly(true);
      setAction("");
      setOutcome("");
      setTargetType("");
      setAppliedFilters((prev) => ({
        ...prev,
        importantOnly: true,
        action: "",
        outcome: "",
        targetType: "",
      }));
    } else if (preset === "failures") {
      setOutcome("FAILURE");
      setAppliedFilters((prev) => ({ ...prev, outcome: "FAILURE" }));
    } else if (preset === "24h") {
      setFrom(yesterday);
      setTo(today);
      setAppliedFilters((prev) => ({ ...prev, from: yesterday, to: today }));
    } else if (preset === "7d") {
      setFrom(last7d);
      setTo(today);
      setAppliedFilters((prev) => ({ ...prev, from: last7d, to: today }));
    } else if (preset === "all") {
      clearFilters();
      setImportantOnly(false);
      setAppliedFilters((prev) => ({ ...prev, importantOnly: false }));
    }
  }

  const [copiedId, setCopiedId] = useState<string | null>(null);

  async function copyTargetId(id: string) {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore
    }
  }

  const pagination = data?.pagination;
  const hasFilters =
    !appliedFilters.importantOnly ||
    Boolean(appliedFilters.action) ||
    Boolean(appliedFilters.outcome) ||
    Boolean(appliedFilters.targetType) ||
    Boolean(appliedFilters.targetId) ||
    Boolean(appliedFilters.actorAccountId) ||
    Boolean(appliedFilters.from) ||
    Boolean(appliedFilters.to);

  return (
    <main className="min-h-[calc(100vh-64px)] bg-slate-50 px-4 py-6 text-slate-900 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1500px] space-y-6">
        {/* Header Section */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2">
              <span className="flex h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-blue-700">
                Live System Health &amp; Audit
              </p>
            </div>
            <h1 className="mt-1.5 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950 flex items-center gap-2.5">
              <Activity className="h-7 w-7 text-blue-600" />
              <span>Monitor</span>
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-600">
              Live observability: Authentication security, AI receipt engine performance, and state mutations.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className={buttonClass}
              onClick={() => void load(true)}
              disabled={loading || refreshing}
            >
              <RefreshCw
                size={14}
                className={`mr-2 text-slate-500 ${refreshing ? "animate-spin text-blue-600" : ""}`}
              />
              {refreshing ? "Refreshing…" : "Refresh"}
            </button>
          </div>
        </div>

        {/* Global Error Banner */}
        {error && (
          <div
            role="alert"
            className="rounded-2xl border border-red-200 bg-red-50 p-4 text-xs sm:text-sm text-red-800 flex items-start gap-3"
          >
            <AlertTriangle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">System Monitor could not be loaded</p>
              <p className="mt-0.5">{error}</p>
              <button
                type="button"
                className="mt-2.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 font-semibold text-xs hover:bg-red-100 transition cursor-pointer"
                onClick={() => void load()}
              >
                Try again
              </button>
            </div>
          </div>
        )}

        {/* ── TOP MONITOR DASHBOARD ── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {/* Card 1: System Activity & Health */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs hover:shadow-xs transition">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                System Activity
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                <Database size={16} />
              </div>
            </div>
            <div className="mt-2">
              <span className="text-2xl font-black text-slate-900 tracking-tight">
                {stats ? stats.total.toLocaleString() : data?.pagination.total.toLocaleString() || "—"}
              </span>
              <span className="ml-2 text-xs text-slate-400 font-medium">events</span>
            </div>
            <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-2.5 text-xs">
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                <CheckCircle2 size={12} />
                {stats ? stats.successCount.toLocaleString() : "—"} ok
              </span>
              <span className="inline-flex items-center gap-1 font-semibold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200">
                <XCircle size={12} />
                {stats ? stats.failureCount.toLocaleString() : "—"} failed
              </span>
            </div>
          </div>

          {/* Card 2: Auth & Logins */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs hover:shadow-xs transition">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Authentication
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-purple-50 text-purple-600">
                <KeyRound size={16} />
              </div>
            </div>
            <div className="mt-2">
              <span className="text-2xl font-black text-slate-900 tracking-tight">
                {stats ? stats.logins.total.toLocaleString() : "—"}
              </span>
              <span className="ml-2 text-xs text-slate-400 font-medium">logins</span>
            </div>
            <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-2.5 text-xs">
              <span className="inline-flex items-center gap-1 font-semibold text-purple-700 bg-purple-50 px-2 py-0.5 rounded-md border border-purple-200">
                <ShieldCheck size={12} />
                {stats ? stats.logins.success.toLocaleString() : "—"} passed
              </span>
              {stats && stats.logins.failed > 0 ? (
                <span className="inline-flex items-center gap-1 font-semibold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200 animate-pulse">
                  <ShieldAlert size={12} />
                  {stats.logins.failed} rejected
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-medium text-slate-500 bg-slate-50 px-2 py-0.5 rounded-md border border-slate-200">
                  0 issues
                </span>
              )}
            </div>
          </div>

          {/* Card 3: AI / Gemini Receipt Scanner Health */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs hover:shadow-xs transition">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Gemini AI Scanner
                </span>
                <span className="flex h-1.5 w-1.5 rounded-full bg-cyan-500" />
              </div>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-50 text-cyan-600">
                <Cpu size={16} />
              </div>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-black text-slate-900 tracking-tight">
                {stats ? stats.ai.totalScans.toLocaleString() : "—"}
              </span>
              <span className="text-xs text-slate-400 font-medium">receipt scans</span>
              {stats && stats.ai.totalScans > 0 && (
                <span className="ml-auto text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  {Math.round((stats.ai.success / Math.max(1, stats.ai.totalScans)) * 100)}% ok
                </span>
              )}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5 text-[11px]">
              <span className="inline-flex items-center gap-0.5 font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                ✓ {stats ? stats.ai.success : 0} ok
              </span>
              {stats && stats.ai.breakdown.highDemand503 > 0 && (
                <span className="inline-flex items-center gap-0.5 font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200" title="503 High Demand spikes handled by candidate fallback">
                  ⚡ {stats.ai.breakdown.highDemand503} 503s
                </span>
              )}
              {stats && stats.ai.breakdown.timeout > 0 && (
                <span className="inline-flex items-center gap-0.5 font-semibold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200" title="Timeouts">
                  ⏳ {stats.ai.breakdown.timeout} timeouts
                </span>
              )}
              {stats && stats.ai.rejected > 0 && (
                <span className="inline-flex items-center gap-0.5 font-semibold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200" title="All candidates exhausted">
                  ✕ {stats.ai.rejected} rejected
                </span>
              )}
              {(!stats || (stats.ai.breakdown.highDemand503 === 0 && stats.ai.breakdown.timeout === 0 && stats.ai.rejected === 0)) && (
                <span className="text-slate-400 text-[10px]">No recent failures</span>
              )}
            </div>
          </div>

          {/* Card 4: State Mutations & Edits */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs hover:shadow-xs transition">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Data State Changes
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <Sparkles size={16} />
              </div>
            </div>
            <div className="mt-2">
              <span className="text-2xl font-black text-slate-900 tracking-tight">
                {stats ? stats.dataMutations.toLocaleString() : "—"}
              </span>
              <span className="ml-2 text-xs text-slate-400 font-medium">mutations</span>
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs text-slate-500">
              <span>Creates, edits, approvals &amp; deletes</span>
              <span className="text-emerald-600 font-bold">State tracked</span>
            </div>
          </div>
        </div>

        {/* ── FILTER & QUICK PRESETS BAR ── */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-950 flex items-center gap-1.5">
                <Filter size={15} className="text-blue-600" />
                <span>Filter &amp; Query Activity</span>
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Unnecessary list/read queries are omitted. Filter by action, model, status, or date range.
              </p>
            </div>
            {hasFilters && (
              <button
                type="button"
                className="text-xs font-bold text-blue-700 hover:text-blue-900 cursor-pointer"
                onClick={clearFilters}
              >
                Clear all filters
              </button>
            )}
          </div>

          {/* Quick Filter Pills */}
          <div className="flex flex-wrap items-center gap-2 border-y border-slate-100 py-3">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
              Views:
            </span>
            <button
              type="button"
              className={`rounded-full px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                appliedFilters.importantOnly &&
                !appliedFilters.action &&
                !appliedFilters.outcome &&
                !appliedFilters.targetType &&
                !appliedFilters.from
                  ? "bg-blue-600 text-white shadow-xs"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
              onClick={() => applyQuickFilter("important")}
            >
              ⭐ Core Audit Trail
            </button>
            <button
              type="button"
              className={`rounded-full border px-3 py-1 text-xs font-semibold transition cursor-pointer flex items-center gap-1 ${
                appliedFilters.action === "GEMINI_"
                  ? "border-cyan-500 bg-cyan-600 text-white shadow-xs"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
              onClick={() => applyQuickFilter("ai")}
            >
              <Bot size={13} />
              Gemini AI Monitor
            </button>
            <button
              type="button"
              className={`rounded-full border px-3 py-1 text-xs font-semibold transition cursor-pointer flex items-center gap-1 ${
                appliedFilters.action === "LOGIN_"
                  ? "border-purple-500 bg-purple-600 text-white shadow-xs"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
              onClick={() => applyQuickFilter("auth")}
            >
              <KeyRound size={13} />
              Logins &amp; Security
            </button>
            <button
              type="button"
              className={`rounded-full border px-3 py-1 text-xs font-semibold transition cursor-pointer flex items-center gap-1 ${
                appliedFilters.outcome === "FAILURE"
                  ? "border-rose-400 bg-rose-600 text-white shadow-xs"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
              onClick={() => applyQuickFilter("failures")}
            >
              <AlertTriangle size={13} />
              Errors &amp; Failures
            </button>
            <button
              type="button"
              className={`rounded-full border px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                appliedFilters.from && !appliedFilters.action && !appliedFilters.outcome
                  ? "border-blue-500 bg-blue-50 text-blue-700 font-bold"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
              onClick={() => applyQuickFilter("24h")}
            >
              Last 24 Hours
            </button>
            <button
              type="button"
              className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 cursor-pointer"
              onClick={() => applyQuickFilter("7d")}
            >
              Last 7 Days
            </button>
          </div>

          <form
            onSubmit={applyFilters}
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
          >
            <label>
              <span className={labelClass}>Action</span>
              <input
                className={inputClass}
                value={action}
                onChange={(e) => setAction(e.target.value)}
                maxLength={100}
                placeholder="e.g. GEMINI_SCAN, LOGIN_SUCCEEDED..."
              />
            </label>
            <label>
              <span className={labelClass}>Outcome</span>
              <select
                className={inputClass}
                value={outcome}
                onChange={(e) => setOutcome(e.target.value)}
              >
                <option value="">All outcomes</option>
                <option value="SUCCESS">Success</option>
                <option value="FAILURE">Failure</option>
              </select>
            </label>
            <label>
              <span className={labelClass}>Target type</span>
              <input
                className={inputClass}
                value={targetType}
                onChange={(e) => setTargetType(e.target.value)}
                maxLength={80}
                placeholder="e.g. AI_SERVICE, Expense, Employee..."
              />
            </label>
            <label>
              <span className={labelClass}>Target ID</span>
              <input
                className={inputClass}
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
                maxLength={255}
                placeholder="Record or resource identifier"
              />
            </label>
            <label className="sm:col-span-2">
              <span className={labelClass}>Actor account ID</span>
              <input
                className={inputClass}
                value={actorAccountId}
                onChange={(e) => setActorAccountId(e.target.value)}
                maxLength={36}
                placeholder="Optional UUID; leave empty for all actors"
              />
            </label>
            <label>
              <span className={labelClass}>From date</span>
              <input
                className={inputClass}
                type="date"
                value={from}
                max={to || undefined}
                onChange={(e) => setFrom(e.target.value)}
              />
            </label>
            <label>
              <span className={labelClass}>To date</span>
              <input
                className={inputClass}
                type="date"
                value={to}
                min={from || undefined}
                onChange={(e) => setTo(e.target.value)}
              />
            </label>
            <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2 lg:col-span-4 pt-1">
              <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={importantOnly}
                  onChange={(e) => setImportantOnly(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                />
                <span>Omit trivial file listing events</span>
              </label>

              <button
                type="submit"
                className="inline-flex items-center justify-center rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-blue-700 transition cursor-pointer"
              >
                Apply Filters
              </button>
            </div>
          </form>
        </section>

        {/* ── ACTIVITY & AUDIT LOGS TABLE ── */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5 sm:px-5">
            <div>
              <h2 className="text-sm font-bold text-slate-950 flex items-center gap-1.5">
                <Activity size={15} className="text-slate-500" />
                <span>Recorded Activity Log</span>
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {pagination
                  ? `${pagination.total.toLocaleString()} matching event${pagination.total === 1 ? "" : "s"} found`
                  : "Most recent events first"}
              </p>
            </div>
            {pagination && (
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                Page {pagination.page} of {Math.max(1, pagination.totalPages)}
              </span>
            )}
          </div>

          {loading ? (
            <div className="space-y-3 p-5" aria-live="polite">
              <div className="h-5 w-48 animate-pulse rounded bg-slate-100" />
              <div className="h-10 animate-pulse rounded bg-slate-100" />
              <div className="h-10 animate-pulse rounded bg-slate-100" />
              <div className="h-10 animate-pulse rounded bg-slate-100" />
              <p className="text-xs text-slate-500">Loading monitor records…</p>
            </div>
          ) : data && data.items.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <div
                className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-xl text-slate-400"
                aria-hidden="true"
              >
                <Search size={22} />
              </div>
              <h3 className="mt-4 text-sm font-bold text-slate-900">
                No activity records found
              </h3>
              <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-slate-500">
                {hasFilters
                  ? "No events matched the selected filters. Try clearing or expanding your search."
                  : "No events recorded in this database yet."}
              </p>
            </div>
          ) : (
            data && (
              <>
                <div className="w-full overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="bg-slate-50/80 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500 font-bold">
                      <tr>
                        <th className="px-3.5 py-2.5 w-32">Time</th>
                        <th className="px-3.5 py-2.5 w-36">Actor</th>
                        <th className="px-3.5 py-2.5 w-40">Action</th>
                        <th className="px-3.5 py-2.5 w-24">Outcome</th>
                        <th className="px-3.5 py-2.5 w-36">Target</th>
                        <th className="px-3.5 py-2.5">Summary</th>
                        <th className="px-3.5 py-2.5 text-right w-20">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.items.map((item) => (
                        <tr
                          key={item.id}
                          className="align-top transition hover:bg-slate-50/80 cursor-pointer"
                          onClick={() => setSelected(item)}
                        >
                          <td className="whitespace-nowrap px-3.5 py-3 text-[11px] text-slate-500">
                            {formatDate(item.createdAt)}
                          </td>
                          <td className="px-3.5 py-3">
                            <p className="font-bold text-slate-800 line-clamp-1">
                              {item.actor?.displayName ||
                                item.actor?.loginCode ||
                                "System"}
                            </p>
                            {item.actor?.loginCode && (
                              <p className="mt-0.5 text-[10px] text-slate-400 font-mono">
                                {item.actor.loginCode}
                              </p>
                            )}
                          </td>
                          <td className="px-3.5 py-3">
                            <span
                              className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-bold ${actionBadgeClass(
                                item.action,
                              )}`}
                            >
                              {item.action.startsWith("GEMINI_") ? (
                                <span className="flex items-center gap-1">
                                  <Bot size={11} />
                                  {formatAction(item.action)}
                                </span>
                              ) : (
                                formatAction(item.action)
                              )}
                            </span>
                          </td>
                          <td className="px-3.5 py-3">
                            <span
                              className={`inline-block rounded-md border px-2 py-0.5 text-[10px] uppercase font-bold tracking-wider ${outcomeClass(
                                item.outcome,
                              )}`}
                            >
                              {item.outcome}
                            </span>
                          </td>
                          <td className="px-3.5 py-3">
                            {item.targetType ? (
                              <div className="space-y-0.5">
                                <span className="font-semibold text-slate-700">
                                  {item.targetType}
                                </span>
                                {item.targetId && (
                                  <div className="flex items-center gap-1 text-[10px] text-slate-400 font-mono">
                                    <span className="truncate max-w-[100px]">
                                      {item.targetId}
                                    </span>
                                    <button
                                      type="button"
                                      className="p-0.5 hover:text-slate-600"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        void copyTargetId(item.targetId || "");
                                      }}
                                      title="Copy ID"
                                    >
                                      {copiedId === item.targetId ? (
                                        <Check size={11} className="text-emerald-600" />
                                      ) : (
                                        <Copy size={11} />
                                      )}
                                    </button>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="px-3.5 py-3 text-slate-700">
                            <p className="line-clamp-2 leading-relaxed font-medium">
                              {item.summary}
                            </p>
                          </td>
                          <td className="px-3.5 py-3 text-right">
                            <button
                              type="button"
                              className="font-bold text-blue-600 hover:text-blue-800 transition cursor-pointer text-xs"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelected(item);
                              }}
                            >
                              Inspect
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Controls */}
                <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5 text-xs text-slate-500">
                  <div className="flex flex-wrap items-center gap-3">
                    <span>
                      {pagination && pagination.total > 0
                        ? `Showing ${(pagination.page - 1) * pagination.pageSize + 1}–${Math.min(pagination.page * pagination.pageSize, pagination.total)} of ${pagination.total} records`
                        : "No results"}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-slate-400">Page size:</span>
                      <select
                        value={pageSize}
                        onChange={(e) => {
                          setPageSize(Number(e.target.value));
                          setPage(1);
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-2 py-0.5 text-xs font-semibold text-slate-700 outline-none focus:border-blue-600 cursor-pointer"
                      >
                        <option value={10}>10</option>
                        <option value={25}>25</option>
                        <option value={50}>50</option>
                        <option value={100}>100</option>
                      </select>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                      disabled={!pagination || pagination.page <= 1 || loading}
                      onClick={() => setPage((value) => Math.max(1, value - 1))}
                    >
                      Previous
                    </button>
                    <span className="font-semibold text-slate-700 px-2">
                      Page {pagination ? pagination.page : 1} of {Math.max(1, pagination?.totalPages || 1)}
                    </span>
                    <button
                      type="button"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                      disabled={
                        !pagination ||
                        pagination.page >= pagination.totalPages ||
                        loading
                      }
                      onClick={() => setPage((value) => value + 1)}
                    >
                      Next
                    </button>
                  </div>
                </div>
              </>
            )
          )}
        </section>
      </div>

      <RecordDetailDrawer
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={selected?.action ? formatAction(selected.action) : "Monitor Event"}
        subtitle={
          selected
            ? `${selected.outcome} · ${formatDate(selected.createdAt)}`
            : undefined
        }
        recordType="AuditLog"
        recordId={selected?.id ?? ""}
        employeeId={undefined}
        auditTargetType={selected?.targetType}
        auditTargetId={selected?.targetId}
        fields={
          selected
            ? [
                {
                  label: "Action",
                  value: (
                    <code className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-800">
                      {selected.action}
                    </code>
                  ),
                },
                {
                  label: "Outcome",
                  value: (
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${outcomeClass(
                        selected.outcome,
                      )}`}
                    >
                      {selected.outcome}
                    </span>
                  ),
                },
                { label: "Recorded At", value: formatDate(selected.createdAt) },
                {
                  label: "Actor",
                  value: selected.actor?.displayName
                    ? `${selected.actor.displayName} (${selected.actor.loginCode})`
                    : selected.actor?.loginCode || "System / unknown",
                },
                {
                  label: "Actor Account ID",
                  value: selected.actorAccountId ? (
                    <code className="text-xs">{selected.actorAccountId}</code>
                  ) : (
                    "—"
                  ),
                },
                {
                  label: "Target",
                  value:
                    [selected.targetType, selected.targetId]
                      .filter(Boolean)
                      .join(" · ") || "—",
                },
                { label: "Summary", value: selected.summary },
                { label: "IP Address", value: selected.ipAddress || "—" },
                { label: "User Agent", value: selected.userAgent || "—" },
                {
                  label: "Metadata & Diagnostics",
                  value:
                    selected.metadata != null ? (
                      <pre className="max-h-64 overflow-auto rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-700 font-mono">
                        {JSON.stringify(selected.metadata, null, 2)}
                      </pre>
                    ) : (
                      "No metadata"
                    ),
                },
                {
                  label: "Event ID",
                  value: <code className="text-xs">{selected.id}</code>,
                },
              ]
            : []
        }
      />
    </main>
  );
}

export default function SystemMonitorPage() {
  return (
    <AuthGate>
      <SystemMonitorManagement />
    </AuthGate>
  );
}
