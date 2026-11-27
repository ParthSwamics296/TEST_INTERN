"use client";

import { Component, useCallback, useEffect, useState, type ErrorInfo, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AuthGate, { useAuth } from "./auth-gate";
import { apiRequest, relativeTime, displayDateTime } from "@/lib/ui";
import {
  Users,
  UserCheck,
  ShieldCheck,
  ScrollText,
  Activity,
  ArrowRight,
  RefreshCw,
  ChevronRight,
  Shield,
  CalendarCheck,
  CalendarOff,
  Wallet,
  AlertCircle,
  Target,
  Radio,
  CheckSquare,
  Calendar,
  CheckCircle2,
  Clock,
  Briefcase,
  Phone,
  User,
} from "lucide-react";

type CrmStats = {
  totalLeads: number;
  activeSources: number;
  overdueFollowUps: number;
  dueTodayFollowUps: number;
  scheduledMeetings: number;
};

type QuickFollowUp = {
  id: string;
  task?: string;
  note?: string;
  dueAt?: string | null;
  status?: string;
  lead?: {
    id: string;
    clientName?: string;
    name?: string;
    primaryPhone?: string;
    phone?: string;
  } | null;
  assignee?: {
    displayName?: string;
    loginCode: string;
  } | null;
  assignedTo?: {
    displayName?: string;
    loginCode: string;
  } | null;
};

type QuickMeeting = {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  location?: string | null;
  meetingUrl?: string | null;
  status?: string;
  lead?: {
    id: string;
    name?: string;
    phone?: string | null;
  } | null;
  organizer?: {
    displayName?: string | null;
    loginCode: string;
  } | null;
};

class ErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; error: Error | null }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Dashboard render error caught by boundary:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto max-w-2xl rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-slate-800 shadow-sm my-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600 mb-3">
            <AlertCircle size={24} />
          </div>
          <h3 className="text-base font-bold text-red-900">Dashboard Render Error</h3>
          <p className="mt-2 text-xs text-red-700 bg-white/80 p-3 rounded-lg border border-red-200 font-mono text-left break-words">
            {this.state.error?.message || "Unknown error occurred while rendering the dashboard."}
          </p>
          <div className="mt-4 flex justify-center gap-3">
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, error: null })}
              className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white shadow transition hover:bg-red-700"
            >
              Retry Dashboard
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

type EmployeeStats = {
  total: number;
  working: number;
  notice: number;
  probation: number;
  terminated: number;
  suspended: number;
};

type AccountStats = {
  total: number;
  active: number;
  inactive: number;
  mustChangePassword: number;
};

type RoleStats = {
  total: number;
  system: number;
  custom: number;
};

type AuditActor = {
  loginCode: string;
  displayName: string | null;
} | null;

type AuditLogItem = {
  id: string;
  actorAccountId: string | null;
  actor: AuditActor;
  action: string;
  targetType: string | null;
  targetId: string | null;
  outcome: string;
  summary: string;
  createdAt: string;
};

type AuditStats = {
  total: number;
  recentLogs: AuditLogItem[];
};

type MetricCard = {
  id: string;
  title: string;
  value: ReactNode;
  subtitle: ReactNode;
  linkText: string;
  href: string;
  icon: ReactNode;
  colorClass: {
    bg: string;
    text: string;
    hoverBg: string;
    link: string;
  };
  visible: boolean;
};

function formatActionName(action: string) {
  return action
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

function ActionBadge({ action, outcome }: { action: string; outcome: string }) {
  const isFailure = outcome === "FAILURE";
  if (isFailure) {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">
        <AlertCircle size={11} />
        {formatActionName(action)}
      </span>
    );
  }

  if (action.includes("CREATE")) {
    return (
      <span className="inline-flex items-center rounded-md bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-700">
        {formatActionName(action)}
      </span>
    );
  }
  if (action.includes("UPDATE") || action.includes("CHANGE")) {
    return (
      <span className="inline-flex items-center rounded-md bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
        {formatActionName(action)}
      </span>
    );
  }
  if (action.includes("DELETE") || action.includes("ARCHIVE") || action.includes("DEACTIVATE")) {
    return (
      <span className="inline-flex items-center rounded-md bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-700">
        {formatActionName(action)}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
      {formatActionName(action)}
    </span>
  );
}

function DashboardOverview() {
  const { user, hasPermission, hasAnyPermission, canAccessWorkspace } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (user && !canAccessWorkspace) {
      router.replace("/app");
    }
  }, [user, canAccessWorkspace, router]);

  const [loading, setLoading] = useState(true);
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);

  const [empStats, setEmpStats] = useState<EmployeeStats | null>(null);
  const [accStats, setAccStats] = useState<AccountStats | null>(null);
  const [roleStats, setRoleStats] = useState<RoleStats | null>(null);
  const [auditStats, setAuditStats] = useState<AuditStats | null>(null);
  const [crmStats, setCrmStats] = useState<CrmStats | null>(null);
  const [todayFollowUps, setTodayFollowUps] = useState<QuickFollowUp[]>([]);
  const [todayMeetings, setTodayMeetings] = useState<QuickMeeting[]>([]);

  // If user lacks workspace access, strictly don't load or render dashboard content
  if (user && !canAccessWorkspace) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-slate-200 border-t-blue-600 mb-3" />
        <p className="text-sm font-semibold text-slate-700">Redirecting to your applications…</p>
      </div>
    );
  }

  // Permissions checks
  const canReadEmployees = hasPermission("employee.read");
  const canReadLeads = hasPermission("leads.read");
  const canReadOwnLeads = hasPermission("leads.read.own");
  const canAccessLeads = canReadLeads || canReadOwnLeads;
  const canCreateLeads = hasPermission("leads.create");
  const canManageSources = hasPermission("leads.sources.manage");
  const canManageFollowUps =
    hasPermission("leads.followups.manage") || hasPermission("leads.followups.own");
  const canManageMeetings =
    hasPermission("leads.meetings.manage") || hasPermission("leads.meetings.own");
  const canManageAccounts = hasPermission("account.manage");
  const canManageRoles = hasPermission("role.manage");
  const canReadAudit = hasPermission("audit.read");

  const hasCrmAccess =
    canAccessLeads ||
    canCreateLeads ||
    canManageSources ||
    canManageFollowUps ||
    canManageMeetings;

  const loadData = useCallback(async () => {
    setLoading(true);

    const promises: Promise<unknown>[] = [];

    // 1. Employee statistics (only if user has employee.read)
    if (canReadEmployees) {
      promises.push(
        apiRequest<{
          data: Array<{ status: string }>;
          pagination?: { total: number };
        }>("/employees?limit=250")
          .then((empRes) => {
            const list = empRes.data || [];
            const total = empRes.pagination?.total ?? list.length;
            setEmpStats({
              total,
              working: list.filter((e) => (e.status || "").toLowerCase() === "working").length,
              notice: list.filter(
                (e) =>
                  (e.status || "").toLowerCase() === "notice" ||
                  (e.status || "").toLowerCase() === "part time"
              ).length,
              probation: list.filter((e) => (e.status || "").toLowerCase() === "probation").length,
              terminated: list.filter((e) => (e.status || "").toLowerCase() === "not working").length,
              suspended: list.filter((e) => (e.status || "").toLowerCase() === "blacklisted").length,
            });
          })
          .catch(() => setEmpStats(null))
      );
    } else {
      setEmpStats(null);
    }

    // 2. Account statistics (only if user has account.manage)
    if (canManageAccounts) {
      promises.push(
        apiRequest<Array<{ isActive: boolean; mustChangePassword: boolean }>>("/accounts")
          .then((accounts) => {
            const total = accounts.length;
            const active = accounts.filter((a) => a.isActive).length;
            const inactive = accounts.filter((a) => !a.isActive).length;
            const mustChangePassword = accounts.filter((a) => a.mustChangePassword).length;
            setAccStats({ total, active, inactive, mustChangePassword });
          })
          .catch(() => setAccStats(null))
      );
    } else {
      setAccStats(null);
    }

    // 3. Roles statistics (only if user has role.manage)
    if (canManageRoles) {
      promises.push(
        apiRequest<Array<{ systemKey?: string | null }>>("/accounts/roles")
          .then((roles) => {
            const total = roles.length;
            const system = roles.filter((r) => Boolean(r.systemKey)).length;
            const custom = total - system;
            setRoleStats({ total, system, custom });
          })
          .catch(() => setRoleStats(null))
      );
    } else {
      setRoleStats(null);
    }

    // 4. Audit statistics (only if user has audit.read)
    if (canReadAudit) {
      promises.push(
        apiRequest<{
          items: AuditLogItem[];
          pagination?: { total: number };
        }>("/audit?page=1&pageSize=5&importantOnly=true")
          .then((audit) => {
            setAuditStats({
              total: audit.pagination?.total ?? (audit.items?.length || 0),
              recentLogs: audit.items || [],
            });
          })
          .catch(() => setAuditStats(null))
      );
    } else {
      setAuditStats(null);
    }

    // 5. CRM statistics (if user has any CRM permissions)
    if (hasCrmAccess) {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";

      const crmSubRequests: Promise<void>[] = [];
      let totalLeads = 0;
      let activeSources = 0;
      let overdueFollowUps = 0;
      let dueTodayFollowUps = 0;
      let scheduledMeetings = 0;

      if (canAccessLeads || canCreateLeads) {
        crmSubRequests.push(
          apiRequest<{ total: number }>("/crm/leads?limit=1")
            .then((res) => {
              totalLeads = res.total || 0;
            })
            .catch(() => { })
        );
      }

      if (canManageSources || canReadLeads) {
        crmSubRequests.push(
          apiRequest<{ data: Array<{ status: string }> }>("/crm/sources?limit=100")
            .then((res) => {
              activeSources = (res.data || []).filter((s) => s.status === "ACTIVE").length;
            })
            .catch(() => { })
        );
      }

      if (canManageFollowUps || canAccessLeads) {
        crmSubRequests.push(
          apiRequest<{ total: number }>(`/crm/follow-ups?overdue=true&limit=1&tz=${encodeURIComponent(tz)}`)
            .then((res) => {
              overdueFollowUps = res.total || 0;
            })
            .catch(() => { })
        );
        crmSubRequests.push(
          apiRequest<{ items: QuickFollowUp[]; total: number }>(
            `/crm/follow-ups?dueToday=true&limit=5&sortBy=dueAt&sortOrder=asc&tz=${encodeURIComponent(tz)}`
          )
            .then((res) => {
              dueTodayFollowUps = res.total || 0;
              setTodayFollowUps(res.items || []);
            })
            .catch(() => { })
        );
      }

      if (canManageMeetings || canAccessLeads) {
        crmSubRequests.push(
          apiRequest<{ total: number }>("/crm/meetings?status=SCHEDULED&limit=1")
            .then((res) => {
              scheduledMeetings = res.total || 0;
            })
            .catch(() => { })
        );

        const startOfToday = new Date();
        startOfToday.setHours(0, 0, 0, 0);
        const endOfToday = new Date();
        endOfToday.setHours(23, 59, 59, 999);

        crmSubRequests.push(
          apiRequest<{ items: QuickMeeting[]; total: number }>(
            `/crm/meetings?from=${encodeURIComponent(startOfToday.toISOString())}&to=${encodeURIComponent(endOfToday.toISOString())}&sortBy=startsAt&sortOrder=asc&limit=5`
          )
            .then((res) => {
              setTodayMeetings(res.items || []);
            })
            .catch(() => setTodayMeetings([]))
        );
      }

      promises.push(
        Promise.all(crmSubRequests).then(() => {
          setCrmStats({
            totalLeads,
            activeSources,
            overdueFollowUps,
            dueTodayFollowUps,
            scheduledMeetings,
          });
        })
      );
    } else {
      setCrmStats(null);
      setTodayFollowUps([]);
      setTodayMeetings([]);
    }

    try {
      await Promise.all(promises);
    } finally {
      setLoading(false);
      setLastRefreshed(new Date());
    }
  }, [
    canReadEmployees,
    canManageAccounts,
    canManageRoles,
    canReadAudit,
    hasCrmAccess,
    canReadLeads,
    canAccessLeads,
    canCreateLeads,
    canManageSources,
    canManageFollowUps,
    canManageMeetings,
  ]);

  useEffect(() => {
    if (!canAccessWorkspace) return;
    void loadData();
  }, [canAccessWorkspace, loadData]);

  const handleQuickCompleteFollowUp = async (taskId: string) => {
    const outcome = window.prompt("Enter task completion outcome or client notes:") ?? "";
    try {
      await apiRequest(`/crm/follow-ups/${taskId}`, {
        method: "PATCH",
        body: JSON.stringify({
          status: "COMPLETED",
          outcome: outcome || undefined,
        }),
      });
      await loadData();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to complete follow-up task.");
    }
  };

  const handleQuickCompleteMeeting = async (meetingId: string) => {
    if (!window.confirm("Mark this meeting as completed?")) return;
    try {
      await apiRequest(`/crm/meetings/${meetingId}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "COMPLETED" }),
      });
      await loadData();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to complete meeting.");
    }
  };

  // Construct dynamic KPI stat cards based on user permissions
  const metricCards: MetricCard[] = [
    // 1. Total Employees
    {
      id: "employees",
      title: "Total Employees",
      value: loading && !empStats ? (
        <span className="inline-block h-8 w-16 animate-pulse rounded bg-slate-200" />
      ) : empStats ? (
        empStats.total
      ) : (
        "—"
      ),
      subtitle: empStats ? (
        <span className="text-slate-500">
          <span className="font-semibold text-emerald-600">{empStats.working} active</span> ·{" "}
          {empStats.notice} part time / notice
        </span>
      ) : (
        <span className="text-slate-400">Workforce directory</span>
      ),
      linkText: "View employee register",
      href: "/hrm/employees",
      icon: <Users size={20} />,
      colorClass: {
        bg: "bg-blue-50",
        text: "text-blue-700",
        hoverBg: "group-hover:bg-blue-600 group-hover:text-white",
        link: "text-blue-700 hover:text-blue-900",
      },
      visible: canReadEmployees,
    },
    // 2. CRM - Total Leads
    {
      id: "crm_leads",
      title: "Total Leads",
      value: loading && !crmStats ? (
        <span className="inline-block h-8 w-16 animate-pulse rounded bg-slate-200" />
      ) : crmStats ? (
        crmStats.totalLeads
      ) : (
        "—"
      ),
      subtitle: crmStats ? (
        <span className="text-slate-500">
          <span className="font-semibold text-emerald-600">Active inquiries</span> in pipeline
        </span>
      ) : (
        <span className="text-slate-400">Sales pipeline</span>
      ),
      linkText: "View leads workspace",
      href: "/crm/leads",
      icon: <Target size={20} />,
      colorClass: {
        bg: "bg-emerald-50",
        text: "text-emerald-700",
        hoverBg: "group-hover:bg-emerald-600 group-hover:text-white",
        link: "text-emerald-700 hover:text-emerald-900",
      },
      visible: canAccessLeads || canCreateLeads,
    },
    // 3. CRM - Follow-ups Due
    {
      id: "crm_followups",
      title: "Follow-ups Due",
      value: loading && !crmStats ? (
        <span className="inline-block h-8 w-16 animate-pulse rounded bg-slate-200" />
      ) : crmStats ? (
        crmStats.dueTodayFollowUps + crmStats.overdueFollowUps
      ) : (
        "—"
      ),
      subtitle: crmStats ? (
        <span className="text-slate-500">
          <span className="font-semibold text-blue-600">{crmStats.dueTodayFollowUps} due today</span>
          {crmStats.overdueFollowUps > 0 && (
            <>
              {" "}
              ·{" "}
              <span className="font-semibold text-rose-600">
                {crmStats.overdueFollowUps} overdue
              </span>
            </>
          )}
        </span>
      ) : (
        <span className="text-slate-400">Client reminders</span>
      ),
      linkText: "Open follow-ups workspace",
      href: "/crm/follow-ups",
      icon: <CheckSquare size={20} />,
      colorClass: {
        bg: "bg-amber-50",
        text: "text-amber-700",
        hoverBg: "group-hover:bg-amber-600 group-hover:text-white",
        link: "text-amber-700 hover:text-amber-900",
      },
      visible: canManageFollowUps || canAccessLeads,
    },
    // 4. CRM - Scheduled Meetings
    {
      id: "crm_meetings",
      title: "Scheduled Meetings",
      value: loading && !crmStats ? (
        <span className="inline-block h-8 w-16 animate-pulse rounded bg-slate-200" />
      ) : crmStats ? (
        crmStats.scheduledMeetings
      ) : (
        "—"
      ),
      subtitle: crmStats ? (
        <span className="text-slate-500">
          <span className="font-semibold text-purple-600">{crmStats.scheduledMeetings} active</span> client
          sessions
        </span>
      ) : (
        <span className="text-slate-400">Consultation calendar</span>
      ),
      linkText: "View meetings calendar",
      href: "/crm/meetings",
      icon: <Calendar size={20} />,
      colorClass: {
        bg: "bg-purple-50",
        text: "text-purple-700",
        hoverBg: "group-hover:bg-purple-600 group-hover:text-white",
        link: "text-purple-700 hover:text-purple-900",
      },
      visible: canManageMeetings || canAccessLeads,
    },
    // 5. CRM - Sources & Campaigns
    {
      id: "crm_sources",
      title: "Active Campaigns",
      value: loading && !crmStats ? (
        <span className="inline-block h-8 w-16 animate-pulse rounded bg-slate-200" />
      ) : crmStats ? (
        crmStats.activeSources
      ) : (
        "—"
      ),
      subtitle: crmStats ? (
        <span className="text-slate-500">
          <span className="font-semibold text-blue-600">{crmStats.activeSources}</span> lead channels
        </span>
      ) : (
        <span className="text-slate-400">Meta & Google ads</span>
      ),
      linkText: "Manage campaigns",
      href: "/crm/sources",
      icon: <Radio size={20} />,
      colorClass: {
        bg: "bg-cyan-50",
        text: "text-cyan-700",
        hoverBg: "group-hover:bg-cyan-600 group-hover:text-white",
        link: "text-cyan-700 hover:text-cyan-900",
      },
      visible: canManageSources,
    },
    // 6. Admin - User Accounts
    {
      id: "admin_accounts",
      title: "User Accounts",
      value: loading && !accStats ? (
        <span className="inline-block h-8 w-16 animate-pulse rounded bg-slate-200" />
      ) : accStats ? (
        accStats.total
      ) : (
        "—"
      ),
      subtitle: accStats ? (
        <span className="text-slate-500">
          <span className="font-semibold text-indigo-600">{accStats.active} enabled</span> ·{" "}
          {accStats.inactive} disabled
        </span>
      ) : (
        <span className="text-slate-400">Account security status</span>
      ),
      linkText: "Manage credentials",
      href: "/admin/accounts",
      icon: <UserCheck size={20} />,
      colorClass: {
        bg: "bg-indigo-50",
        text: "text-indigo-700",
        hoverBg: "group-hover:bg-indigo-600 group-hover:text-white",
        link: "text-indigo-700 hover:text-indigo-900",
      },
      visible: canManageAccounts,
    },
    // 7. Admin - Configured Roles
    {
      id: "admin_roles",
      title: "Configured Roles",
      value: loading && !roleStats ? (
        <span className="inline-block h-8 w-16 animate-pulse rounded bg-slate-200" />
      ) : roleStats ? (
        roleStats.total
      ) : (
        "—"
      ),
      subtitle: roleStats ? (
        <span className="text-slate-500">
          <span className="font-semibold text-emerald-700">{roleStats.system} system</span> ·{" "}
          {roleStats.custom} custom
        </span>
      ) : (
        <span className="text-slate-400">RBAC permissions</span>
      ),
      linkText: "Review permissions",
      href: "/admin/roles",
      icon: <ShieldCheck size={20} />,
      colorClass: {
        bg: "bg-emerald-50",
        text: "text-emerald-700",
        hoverBg: "group-hover:bg-emerald-600 group-hover:text-white",
        link: "text-emerald-700 hover:text-emerald-900",
      },
      visible: canManageRoles,
    },
    // 8. Admin - Audit Events
    {
      id: "admin_audit",
      title: "Audit Events",
      value: loading && !auditStats ? (
        <span className="inline-block h-8 w-16 animate-pulse rounded bg-slate-200" />
      ) : auditStats ? (
        auditStats.total
      ) : (
        "—"
      ),
      subtitle: (
        <span className="text-slate-500">
          {auditStats ? "Security events logged" : "Tamper-evident logs"}
        </span>
      ),
      linkText: "Inspect audit trail",
      href: "/admin/audit",
      icon: <ScrollText size={20} />,
      colorClass: {
        bg: "bg-amber-50",
        text: "text-amber-700",
        hoverBg: "group-hover:bg-amber-600 group-hover:text-white",
        link: "text-amber-800 hover:text-amber-950",
      },
      visible: canReadAudit,
    },
  ];

  const visibleCards = metricCards.filter((card) => card.visible);

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      {/* ── Welcome Header ── */}
      <div className="relative overflow-hidden rounded-3xl border border-slate-800/80 bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 p-6 text-white shadow-xl sm:p-8">
        <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-4 max-w-2xl">
            <div className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 text-lg font-bold text-white shadow-md ring-2 ring-white/10">
              {user?.employeeId ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`/api/employees/${user.employeeId}/files/current-photo`}
                  alt=""
                  className="absolute inset-0 h-full w-full object-cover z-10"
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                  }}
                />
              ) : null}
              <span className="select-none text-base font-bold text-white">
                {(user?.displayName || user?.loginCode || "U").slice(0, 2).toUpperCase()}
              </span>
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-full border border-slate-700 bg-slate-800/80 px-2.5 py-0.5 text-xs font-mono font-medium text-slate-300">
                  {user?.employeeCode || user?.loginCode}
                </span>
              </div>

              <h1 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Welcome, {user?.displayName || user?.employeeName || "Team Member"}
              </h1>
              <p className="mt-1 text-sm font-semibold text-blue-300">
                {user?.employeeRole || (user?.isSystemAccount ? "System Administrator" : "Team Member")}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-white/20 disabled:opacity-50"
            >
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
              <span>Refresh Stats</span>
            </button>
          </div>
        </div>

        {lastRefreshed && (
          <div className="mt-6 border-t border-white/10 pt-4 text-xs text-slate-400">
            Last synced: {displayDateTime(lastRefreshed.toISOString())}
          </div>
        )}
      </div>

      {/* ── Key Metric Stat Cards (Role & Permission Filtered) ── */}
      {visibleCards.length > 0 && (
        <section aria-label="Key Performance Indicators">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500">
              Operational Metrics Overview
            </h2>
            <span className="text-xs text-slate-400">
              Showing {visibleCards.length} {visibleCards.length === 1 ? "metric" : "metrics"} based on role
            </span>
          </div>

          <div
            className={`grid grid-cols-1 gap-4 sm:grid-cols-2 ${visibleCards.length >= 4
                ? "lg:grid-cols-4"
                : visibleCards.length === 3
                  ? "lg:grid-cols-3"
                  : visibleCards.length === 2
                    ? "lg:grid-cols-2"
                    : "lg:grid-cols-1"
              }`}
          >
            {visibleCards.map((card) => (
              <div
                key={card.id}
                className="group relative flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-sm transition duration-150 hover:-translate-y-0.5 hover:shadow-md min-w-0"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-slate-500 truncate">
                      {card.title}
                    </span>
                    <span
                      className={`flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl ${card.colorClass.bg} ${card.colorClass.text} transition ${card.colorClass.hoverBg}`}
                    >
                      {card.icon}
                    </span>
                  </div>
                  <div className="mt-3">
                    <p className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 truncate">
                      {card.value}
                    </p>
                    <div className="mt-1 text-xs truncate">{card.subtitle}</div>
                  </div>
                </div>
                <div className="mt-5 border-t border-slate-100 pt-3">
                  <Link
                    href={card.href}
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold ${card.colorClass.link} transition`}
                  >
                    <span>{card.linkText}</span>
                    <ArrowRight size={13} className="transition group-hover:translate-x-0.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ── Main Dashboard Content Split ── */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left Column: Authorized Modules Directory (7 cols) */}
        <div className="space-y-6 lg:col-span-7">
          {/* Module 1: CRM (Shown if user has any CRM permissions) */}
          {hasCrmAccess && (
            <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
              <div className="border-b border-slate-100 bg-slate-50/75 px-6 py-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white">
                      <Target size={16} />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        CRM — Customer Relationship
                      </h3>
                      <p className="text-xs text-slate-500">
                        Sales pipeline, campaigns, follow-ups, meetings
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                    Active Module
                  </span>
                </div>
              </div>

              <div className="divide-y divide-slate-100 p-2">
                {(canAccessLeads || canCreateLeads) && (
                  <Link
                    href="/crm/leads"
                    className="flex items-center justify-between rounded-xl p-4 transition hover:bg-slate-50"
                  >
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 rounded-lg bg-emerald-50 p-2 text-emerald-700">
                        <Target size={18} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-semibold text-slate-900">Leads Management</h4>
                          {crmStats && (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                              {crmStats.totalLeads} total
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Inquiries, pipeline stages, multi-contacts, quotations, files, and audit logs.
                        </p>
                      </div>
                    </div>
                    <ChevronRight size={18} className="text-slate-400 shrink-0 ml-2" />
                  </Link>
                )}

                {(canManageFollowUps || canAccessLeads) && (
                  <Link
                    href="/crm/follow-ups"
                    className="flex items-center justify-between rounded-xl p-4 transition hover:bg-slate-50"
                  >
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 rounded-lg bg-amber-50 p-2 text-amber-700">
                        <CheckSquare size={18} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-semibold text-slate-900">
                            Follow-ups Workspace
                          </h4>
                          {crmStats && crmStats.overdueFollowUps > 0 && (
                            <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800">
                              {crmStats.overdueFollowUps} overdue
                            </span>
                          )}
                          {crmStats && crmStats.dueTodayFollowUps > 0 && (
                            <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800">
                              {crmStats.dueTodayFollowUps} due today
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Overdue reminders, due today, scheduled calls, and task completion.
                        </p>
                      </div>
                    </div>
                    <ChevronRight size={18} className="text-slate-400 shrink-0 ml-2" />
                  </Link>
                )}

                {(canManageMeetings || canAccessLeads) && (
                  <Link
                    href="/crm/meetings"
                    className="flex items-center justify-between rounded-xl p-4 transition hover:bg-slate-50"
                  >
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 rounded-lg bg-purple-50 p-2 text-purple-700">
                        <Calendar size={18} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-semibold text-slate-900">
                            Meetings Calendar
                          </h4>
                          {crmStats && (
                            <span className="rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-bold text-purple-800">
                              {crmStats.scheduledMeetings} scheduled
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Client consultation sessions, multi-attendee team calendar, and venue meets.
                        </p>
                      </div>
                    </div>
                    <ChevronRight size={18} className="text-slate-400 shrink-0 ml-2" />
                  </Link>
                )}

                {(canManageSources || canReadLeads) && (
                  <Link
                    href="/crm/sources"
                    className="flex items-center justify-between rounded-xl p-4 transition hover:bg-slate-50"
                  >
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 rounded-lg bg-blue-50 p-2 text-blue-700">
                        <Radio size={18} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-semibold text-slate-900">
                            Sources & Campaigns
                          </h4>
                          {crmStats && (
                            <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800">
                              {crmStats.activeSources} active
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Meta ads, Google, website referrals, and platform campaign attribution.
                        </p>
                      </div>
                    </div>
                    <ChevronRight size={18} className="text-slate-400 shrink-0 ml-2" />
                  </Link>
                )}
              </div>
            </div>
          )}

          {/* Module 2: HRM (Only shown if user has employee.read) */}
          {canReadEmployees && (
            <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
              <div className="border-b border-slate-100 bg-slate-50/75 px-6 py-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
                      <Users size={16} />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">HRM — Human Resources</h3>
                      <p className="text-xs text-slate-500">
                        Staff management, records, and lifecycle
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                    Active Module
                  </span>
                </div>
              </div>

              <div className="divide-y divide-slate-100 p-2">
                <Link
                  href="/hrm/employees"
                  className="flex items-center justify-between rounded-xl p-4 transition hover:bg-slate-50"
                >
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 rounded-lg bg-blue-50 p-2 text-blue-700">
                      <Users size={18} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-semibold text-slate-900">Employee Register</h4>
                        {empStats && (
                          <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800">
                            {empStats.total} staff
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        View all employees, add staff profiles, upload identification files, and track
                        employment history.
                      </p>
                    </div>
                  </div>
                  <ChevronRight size={18} className="text-slate-400 shrink-0 ml-2" />
                </Link>

                <div className="flex items-center justify-between rounded-xl p-4 opacity-75">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 rounded-lg bg-slate-100 p-2 text-slate-500">
                      <CalendarCheck size={18} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-medium text-slate-700">Attendance & Shifts</h4>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                          Upcoming
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-400">
                        Clock-in tracking, overtime calculation, shift scheduling.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-xl p-4 opacity-75">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 rounded-lg bg-slate-100 p-2 text-slate-500">
                      <CalendarOff size={18} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-medium text-slate-700">Leave Management</h4>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                          Upcoming
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-400">
                        Paid leave requests, holiday balances, approval workflows.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-xl p-4 opacity-75">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 rounded-lg bg-slate-100 p-2 text-slate-500">
                      <Wallet size={18} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-medium text-slate-700">Payroll Engine</h4>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                          Upcoming
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-400">
                        Salary computation, tax deductions, payslip generation.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Module 3: Administration (Only shown if user has admin permissions) */}
          {(canManageAccounts || canManageRoles || canReadAudit) && (
            <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
              <div className="border-b border-slate-100 bg-slate-50/75 px-6 py-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
                      <Shield size={16} />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Administration & Security
                      </h3>
                      <p className="text-xs text-slate-500">
                        Access control, role assignments, audit logs
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                    Protected
                  </span>
                </div>
              </div>

              <div className="divide-y divide-slate-100 p-2">
                {canManageAccounts && (
                  <Link
                    href="/admin/accounts"
                    className="flex items-center justify-between rounded-xl p-4 transition hover:bg-slate-50"
                  >
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 rounded-lg bg-indigo-50 p-2 text-indigo-700">
                        <UserCheck size={18} />
                      </div>
                      <div>
                        <h4 className="text-sm font-semibold text-slate-900">Account Management</h4>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Provision credentials, generate secure temporary passwords, assign roles.
                        </p>
                      </div>
                    </div>
                    <ChevronRight size={18} className="text-slate-400 shrink-0 ml-2" />
                  </Link>
                )}

                {canManageRoles && (
                  <Link
                    href="/admin/roles"
                    className="flex items-center justify-between rounded-xl p-4 transition hover:bg-slate-50"
                  >
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 rounded-lg bg-emerald-50 p-2 text-emerald-700">
                        <ShieldCheck size={18} />
                      </div>
                      <div>
                        <h4 className="text-sm font-semibold text-slate-900">
                          Roles & Permissions
                        </h4>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Granular role-based access control (RBAC), permission matrices, system policies.
                        </p>
                      </div>
                    </div>
                    <ChevronRight size={18} className="text-slate-400 shrink-0 ml-2" />
                  </Link>
                )}

                {canReadAudit && (
                  <Link
                    href="/admin/audit"
                    className="flex items-center justify-between rounded-xl p-4 transition hover:bg-slate-50"
                  >
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 rounded-lg bg-blue-50 p-2 text-blue-700">
                        <Activity size={18} />
                      </div>
                      <div>
                        <h4 className="text-sm font-semibold text-slate-900">System Monitor</h4>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Live observability: Sign-ins, security, Gemini AI scans, and state mutations.
                        </p>
                      </div>
                    </div>
                    <ChevronRight size={18} className="text-slate-400 shrink-0 ml-2" />
                  </Link>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Feeds & Action Widgets (5 cols) */}
        <div className="space-y-6 lg:col-span-5">
          {/* CRM Actionable Widget: Today's Scheduled Meetings */}
          {(canManageMeetings || canAccessLeads) && (
            <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/75 px-5 py-4">
                <div className="flex items-center gap-2">
                  <Calendar size={16} className="text-purple-600" />
                  <h3 className="text-sm font-bold text-slate-900">Today&apos;s Meetings</h3>
                </div>
                <Link
                  href="/crm/meetings"
                  className="text-xs font-semibold text-purple-700 hover:text-purple-900 transition"
                >
                  View calendar →
                </Link>
              </div>

              <div className="p-4">
                {loading && todayMeetings.length === 0 ? (
                  <div className="space-y-3">
                    {[1, 2].map((n) => (
                      <div key={n} className="h-16 animate-pulse rounded-xl bg-slate-100" />
                    ))}
                  </div>
                ) : todayMeetings.length > 0 ? (
                  <div className="space-y-3">
                    {todayMeetings.map((meeting) => {
                      const timeFormatted =
                        meeting.startsAt && !Number.isNaN(new Date(meeting.startsAt).getTime())
                          ? new Date(meeting.startsAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                          : "Scheduled";
                      const organizerName =
                        meeting.organizer?.displayName ||
                        meeting.organizer?.loginCode ||
                        "Organizer";
                      const clientName = meeting.lead?.name || "Client";
                      const clientPhone = meeting.lead?.phone;

                      return (
                        <div
                          key={meeting.id}
                          className="rounded-xl border border-slate-100 bg-slate-50/50 p-3.5 text-xs transition hover:bg-slate-50"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-semibold text-slate-900 line-clamp-1">{meeting.title}</p>
                            <span className="shrink-0 rounded bg-purple-100 px-2 py-0.5 text-[10px] font-bold text-purple-800">
                              {timeFormatted}
                            </span>
                          </div>
                          {meeting.lead && (
                            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                              <span className="flex items-center gap-1 font-medium text-slate-800">
                                <User size={11} className="text-slate-400" />
                                {clientName}
                              </span>
                              {clientPhone && (
                                <span className="flex items-center gap-1 text-slate-500 font-mono">
                                  <Phone size={11} className="text-slate-400" />
                                  {clientPhone}
                                </span>
                              )}
                            </div>
                          )}
                          {meeting.location && (
                            <div className="mt-1 text-[11px] text-slate-500 truncate">
                              📍 {meeting.location}
                            </div>
                          )}
                          <div className="mt-2.5 flex items-center justify-between border-t border-slate-200/60 pt-2 text-[11px]">
                            <span className="text-slate-400">
                              Host: {organizerName}
                            </span>
                            <div className="flex items-center gap-2.5">
                              <button
                                type="button"
                                onClick={() => void handleQuickCompleteMeeting(meeting.id)}
                                className="font-semibold text-emerald-700 hover:text-emerald-900 transition"
                                title="Mark meeting as completed"
                              >
                                ✓ Complete
                              </button>
                              <Link
                                href="/crm/meetings"
                                className="font-medium text-purple-700 hover:text-purple-900"
                              >
                                Open meeting →
                              </Link>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="py-6 text-center text-slate-400">
                    <CalendarCheck size={24} className="mx-auto text-purple-400 mb-2" />
                    <p className="text-xs font-medium text-slate-700">No meetings scheduled for today</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">Your schedule is free today.</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* CRM Actionable Widget: Today's Due Follow-ups */}
          {(canManageFollowUps || canAccessLeads) && (
            <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/75 px-5 py-4">
                <div className="flex items-center gap-2">
                  <CheckSquare size={16} className="text-amber-600" />
                  <h3 className="text-sm font-bold text-slate-900">Today&apos;s Follow-ups</h3>
                </div>
                <Link
                  href="/crm/follow-ups"
                  className="text-xs font-semibold text-blue-700 hover:text-blue-900 transition"
                >
                  View workspace →
                </Link>
              </div>

              <div className="p-4">
                {loading && todayFollowUps.length === 0 ? (
                  <div className="space-y-3">
                    {[1, 2].map((n) => (
                      <div key={n} className="h-16 animate-pulse rounded-xl bg-slate-100" />
                    ))}
                  </div>
                ) : todayFollowUps.length > 0 ? (
                  <div className="space-y-3">
                    {todayFollowUps.map((task) => {
                      const taskTitle = task.note || task.task || "Scheduled follow-up";
                      const clientName = task.lead?.name || task.lead?.clientName || "Client";
                      const clientPhone = task.lead?.phone || task.lead?.primaryPhone;
                      const timeFormatted =
                        task.dueAt && !Number.isNaN(new Date(task.dueAt).getTime())
                          ? new Date(task.dueAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                          : "Scheduled";
                      const assigneeName =
                        task.assignedTo?.displayName ||
                        task.assignedTo?.loginCode ||
                        task.assignee?.displayName ||
                        task.assignee?.loginCode ||
                        "Unassigned";

                      return (
                        <div
                          key={task.id}
                          className="rounded-xl border border-slate-100 bg-slate-50/50 p-3.5 text-xs transition hover:bg-slate-50"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-semibold text-slate-900 line-clamp-1">{taskTitle}</p>
                            <span className="shrink-0 rounded bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800">
                              {timeFormatted}
                            </span>
                          </div>
                          {task.lead && (
                            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                              <span className="flex items-center gap-1 font-medium text-slate-800">
                                <User size={11} className="text-slate-400" />
                                {clientName}
                              </span>
                              {clientPhone && (
                                <span className="flex items-center gap-1 text-slate-500 font-mono">
                                  <Phone size={11} className="text-slate-400" />
                                  {clientPhone}
                                </span>
                              )}
                            </div>
                          )}
                          <div className="mt-2.5 flex items-center justify-between border-t border-slate-200/60 pt-2 text-[11px]">
                            <span className="text-slate-400">
                              Assignee: {assigneeName}
                            </span>
                            <div className="flex items-center gap-2.5">
                              <button
                                type="button"
                                onClick={() => void handleQuickCompleteFollowUp(task.id)}
                                className="font-semibold text-emerald-700 hover:text-emerald-900 transition"
                                title="Complete follow-up task"
                              >
                                ✓ Complete
                              </button>
                              <Link
                                href="/crm/follow-ups"
                                className="font-medium text-blue-700 hover:text-blue-900"
                              >
                                Open task →
                              </Link>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="py-6 text-center text-slate-400">
                    <CheckCircle2 size={24} className="mx-auto text-emerald-500 mb-2" />
                    <p className="text-xs font-medium text-slate-700">No pending follow-ups due today</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">All scheduled tasks are up to date.</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Audit Logs Widget (Only shown if user has audit.read) */}
          {canReadAudit && (
            <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/75 px-5 py-4">
                <div className="flex items-center gap-2">
                  <Activity size={16} className="text-blue-600" />
                  <h3 className="text-sm font-bold text-slate-900">System Monitor &amp; Activity</h3>
                </div>
                <Link
                  href="/admin/audit"
                  className="text-xs font-semibold text-blue-700 hover:text-blue-900 transition"
                >
                  Open Monitor →
                </Link>
              </div>

              <div className="p-4">
                {loading && !auditStats ? (
                  <div className="space-y-3">
                    {[1, 2, 3].map((n) => (
                      <div key={n} className="h-16 animate-pulse rounded-xl bg-slate-100" />
                    ))}
                  </div>
                ) : auditStats && auditStats.recentLogs.length > 0 ? (
                  <div className="space-y-3">
                    {auditStats.recentLogs.map((log) => (
                      <div
                        key={log.id}
                        className="rounded-xl border border-slate-100 bg-slate-50/50 p-3 text-xs transition hover:bg-slate-50"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <ActionBadge action={log.action} outcome={log.outcome} />
                          <span className="text-[11px] text-slate-400 shrink-0">
                            {relativeTime(log.createdAt)}
                          </span>
                        </div>
                        <p className="mt-2 font-medium text-slate-800 line-clamp-2">{log.summary}</p>
                        <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                          <span>
                            By:{" "}
                            <span className="font-semibold text-slate-700">
                              {log.actor?.displayName || log.actor?.loginCode || "System"}
                            </span>
                          </span>
                          {log.targetType && (
                            <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                              {log.targetType}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-8 text-center text-slate-400">
                    <ScrollText size={28} className="mx-auto text-slate-300 mb-2" />
                    <p className="text-xs">No recent audit activity to display.</p>
                  </div>
                )}
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <AuthGate>
      <ErrorBoundary>
        <DashboardOverview />
      </ErrorBoundary>
    </AuthGate>
  );
}
