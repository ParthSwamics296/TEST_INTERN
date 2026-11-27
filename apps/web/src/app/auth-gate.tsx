"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Users,
  UserCog,
  ShieldCheck,
  ScrollText,
  Activity,
  LayoutDashboard,
  ChevronDown,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  LogOut,
  Lock,
  Eye,
  EyeOff,
  KeyRound,
  Contact,
  Target,
  Handshake,
  CalendarCheck,
  CalendarOff,
  Wallet,
  Coins,
  Radio,
  CheckSquare,
  Calendar,
  SlidersHorizontal,
  Briefcase,
  Building2,
  Receipt,
  CalendarClock,
  Landmark,
  TrendingUp,
  Smartphone,
  LayoutGrid,
} from "lucide-react";
import { apiRequest, inputClass, buttonPrimary, buttonSecondary } from "@/lib/ui";

// ────────────────────────── Types ──────────────────────────

export type AuthUser = {
  accountId: string;
  loginCode: string;
  displayName: string;
  employeeId: string | null;
  employeeCode: string | null;
  employeeName: string | null;
  employeeRole: string | null;
  isSystemAccount: boolean;
  mustChangePassword: boolean;
  roles: string[];
  permissions: string[];
};

export const APP_ONLY_PERMISSIONS = new Set([
  "apps.expenses.self",
  "expenses.self",
  "apps.accounts.self",
]);

export function hasWorkspaceAccess(user: AuthUser | null): boolean {
  if (!user) return false;
  if (user.loginCode === "RCX00000" || user.isSystemAccount) return true;
  if (!user.permissions || user.permissions.length === 0) return false;

  return user.permissions.some((perm) => !APP_ONLY_PERMISSIONS.has(perm));
}

export type AuthContextValue = {
  user: AuthUser | null;
  phase: "checking" | "login" | "change-password" | "authenticated" | "unavailable";
  canAccessWorkspace: boolean;
  hasPermission: (permission: string) => boolean;
  hasAnyPermission: (...permissions: string[]) => boolean;
  hasRole: (role: string) => boolean;
  logout: () => Promise<void>;
  openChangePassword: () => void;
};

export const AuthContext = createContext<AuthContextValue>({
  user: null,
  phase: "checking",
  canAccessWorkspace: false,
  hasPermission: () => false,
  hasAnyPermission: () => false,
  hasRole: () => false,
  logout: async () => { },
  openChangePassword: () => { },
});

export function useAuth() {
  return useContext(AuthContext);
}

type AuthResponse = {
  user: AuthUser;
  expiresAt?: string;
};

type AuthGateProps = {
  children: ReactNode;
};

// ────────────────────────── Auth helpers ──────────────────────────

const authButtonClass =
  "inline-flex w-full items-center justify-center rounded-xl bg-blue-700 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-800 focus:outline-none focus:ring-4 focus:ring-blue-200 disabled:cursor-not-allowed disabled:opacity-60";

const authInputClass =
  "w-full rounded-xl border border-gray-300 bg-white px-4 py-3 text-sm text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-blue-600 focus:ring-4 focus:ring-blue-100 disabled:opacity-60";

// ────────────────────────── Sub-components ──────────────────────────

function AuthCard({
  children,
  eyebrow,
  title,
  description,
}: {
  children: ReactNode;
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10 text-gray-900">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl bg-black border border-white/10 shadow-xl shadow-blue-950/40 p-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/app_icon.png" alt="RCX Logo" className="h-full w-full object-contain" />
          </div>
          <p className="mt-4 text-xs font-semibold uppercase tracking-[0.28em] text-blue-300">
            RCXOS
          </p>
        </div>

        <section className="rounded-3xl border border-white/10 bg-white p-6 shadow-2xl sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-700">
            {eyebrow}
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-gray-950">
            {title}
          </h1>
          <p className="mt-2 text-sm leading-6 text-gray-500">{description}</p>
          <div className="mt-7">{children}</div>
        </section>

        <p className="mt-6 text-center text-xs text-slate-400">
          RCXOS · Secure management workspace
        </p>
      </div>
    </main>
  );
}

function ErrorMessage({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-5 text-red-800"
    >
      {message}
    </div>
  );
}

// ────────────────────────── Navigation ──────────────────────────

type NavItem = {
  href: string;
  label: string;
  icon: ReactNode;
  matchPrefix?: string;
  comingSoon?: boolean;
};

type NavGroup = {
  id: string;
  label: string;
  items: NavItem[];
  collapsed?: boolean;
};

function NavLink({
  item,
  active,
  sidebarCollapsed,
}: {
  item: NavItem;
  active: boolean;
  sidebarCollapsed: boolean;
}) {
  if (item.comingSoon) {
    return (
      <span
        className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-500 cursor-not-allowed opacity-60"
        title={`${item.label} — Coming soon`}
      >
        <span className="flex h-5 w-5 shrink-0 items-center justify-center">{item.icon}</span>
        {!sidebarCollapsed && (
          <>
            <span className="truncate">{item.label}</span>
            <span className="ml-auto rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-400">
              Soon
            </span>
          </>
        )}
      </span>
    );
  }

  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      title={sidebarCollapsed ? item.label : undefined}
      className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${active
        ? "bg-blue-500/15 text-blue-300 ring-1 ring-inset ring-blue-400/20"
        : "text-slate-300 hover:bg-white/5 hover:text-white"
        }`}
    >
      <span className="flex h-5 w-5 shrink-0 items-center justify-center">{item.icon}</span>
      {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
    </Link>
  );
}

function NavSection({
  group,
  pathname,
  sidebarCollapsed,
  groupOpen,
  toggleGroup,
}: {
  group: NavGroup;
  pathname: string;
  sidebarCollapsed: boolean;
  groupOpen: boolean;
  toggleGroup: () => void;
}) {
  return (
    <div>
      {!sidebarCollapsed ? (
        <button
          type="button"
          onClick={toggleGroup}
          className="flex w-full items-center justify-between px-3 pb-2 pt-5 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500 hover:text-slate-400 transition"
        >
          <span>{group.label}</span>
          <ChevronDown
            size={12}
            className={`transition-transform ${groupOpen ? "" : "-rotate-90"}`}
          />
        </button>
      ) : (
        <div className="my-3 mx-3 border-t border-white/10" />
      )}

      {(sidebarCollapsed || groupOpen) && (
        <div className="space-y-0.5">
          {group.items.map((item) => {
            const matchPath = item.matchPrefix || item.href;
            const isActive =
              matchPath === "/"
                ? pathname === "/"
                : pathname === matchPath || pathname.startsWith(matchPath + "/");
            return (
              <NavLink
                key={item.href}
                item={item}
                active={isActive}
                sidebarCollapsed={sidebarCollapsed}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

// ────────────────────────── Breadcrumb mapper ──────────────────────────

function getBreadcrumb(pathname: string): { module: string; page: string } {
  if (pathname === "/") return { module: "Dashboard", page: "Overview" };
  if (pathname.startsWith("/hrm/employees") || pathname.startsWith("/employees")) return { module: "HRM", page: "Employees" };
  if (pathname.startsWith("/hrm/attendance")) return { module: "HRM", page: "Attendance" };
  if (pathname.startsWith("/hrm/leave")) return { module: "HRM", page: "Leave Management" };
  if (pathname.startsWith("/hrm/payroll")) return { module: "HRM", page: "Payroll" };
  if (pathname.startsWith("/hrm/wages")) return { module: "HRM", page: "Daily Wages" };
  if (pathname.startsWith("/crm/leads")) return { module: "CRM", page: "Leads" };
  if (pathname.startsWith("/crm/contacts")) return { module: "CRM", page: "Contacts" };
  if (pathname.startsWith("/crm/projects")) return { module: "Operations", page: "Projects" };
  if (pathname.startsWith("/crm/clients")) return { module: "Operations", page: "Clients" };
  if (pathname.startsWith("/crm/sources")) return { module: "CRM", page: "Sources & Campaigns" };
  if (pathname.startsWith("/crm/follow-ups")) return { module: "CRM", page: "Follow-ups" };
  if (pathname.startsWith("/crm/meetings")) return { module: "CRM", page: "Meetings" };
  if (pathname.startsWith("/admin/accounts") || pathname.startsWith("/accounts")) return { module: "Administration", page: "Accounts" };
  if (pathname.startsWith("/admin/roles") || pathname.startsWith("/roles")) return { module: "Administration", page: "Roles & Permissions" };
  if (pathname.startsWith("/crm/custom-fields")) return { module: "Administration", page: "Customizable Enums" };
  if (pathname.startsWith("/admin/audit") || pathname.startsWith("/audit")) return { module: "Administration", page: "Monitor" };
  if (pathname.startsWith("/finance/accounts")) return { module: "Finance", page: "Company Accounts" };
  if (pathname.startsWith("/finance/cash-flow")) return { module: "Finance", page: "Cash Flow" };
  if (pathname.startsWith("/finance/expenses")) return { module: "Finance", page: "Expense Register" };
  if (pathname.startsWith("/finance/periodic-bills")) return { module: "Finance", page: "Periodic Bills" };
  if (pathname.startsWith("/app/accounts")) return { module: "Apps", page: "Company Accounts" };
  if (pathname.startsWith("/app/expenses") || pathname.startsWith("/expense-app")) return { module: "Apps", page: "Expenses" };
  if (pathname.startsWith("/app")) return { module: "Apps", page: "RCX Apps" };
  return { module: "RCXOS", page: "Management" };
}

// ────────────────────────── Main AuthGate ──────────────────────────

// In-memory module cache across client-side page transitions
let isClientHydrated = false;
let cachedUser: AuthUser | null = null;
let cachedPhase:
  | "checking"
  | "login"
  | "change-password"
  | "authenticated"
  | "unavailable" = "checking";
let lastVerifiedAt = 0;
const SESSION_CACHE_TTL_MS = 30000; // 30 seconds quiet verification window

function getInitialAuthState(): {
  user: AuthUser | null;
  phase:
    | "checking"
    | "login"
    | "change-password"
    | "authenticated"
    | "unavailable";
} {
  // During client-side SPA navigations (after initial page hydration in this browser session),
  // return the cached auth state synchronously to eliminate tab-switching flashes completely.
  if (isClientHydrated) {
    if (
      cachedUser &&
      (cachedPhase === "authenticated" || cachedPhase === "change-password")
    ) {
      return { user: cachedUser, phase: cachedPhase };
    }
    if (cachedPhase === "login") {
      return { user: null, phase: "login" };
    }
  }

  // During SSR and the initial client hydration pass, ALWAYS return "checking"
  // so the initial client DOM matches the server-rendered HTML character-for-character.
  return { user: null, phase: "checking" };
}

export default function AuthGate({ children }: AuthGateProps) {
  const pathname = usePathname();
  const router = useRouter();

  const [initialState] = useState(getInitialAuthState);
  const [phase, setPhase] = useState<
    "checking" | "login" | "change-password" | "authenticated" | "unavailable"
  >(initialState.phase);

  const [user, setUser] = useState<AuthUser | null>(initialState.user);
  const [loginCode, setLoginCode] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Sidebar state
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    workspace: true,
    hrm: true,
    crm: true,
    operations: true,
    finance: true,
    admin: true,
  });

  // Load sidebar preference
  useEffect(() => {
    try {
      const stored = localStorage.getItem("rcxos-sidebar-collapsed");
      if (stored === "true") setSidebarCollapsed(true);
    } catch { /* ignore */ }
  }, []);

  function toggleSidebar() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try { localStorage.setItem("rcxos-sidebar-collapsed", String(next)); } catch { /* ignore */ }
      return next;
    });
  }

  function toggleGroup(groupId: string) {
    setOpenGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  }

  // Close mobile menu on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  // Auth handlers
  const acceptUser = useCallback((nextUser: AuthUser) => {
    cachedUser = nextUser;
    const nextPhase = nextUser.mustChangePassword ? "change-password" : "authenticated";
    cachedPhase = nextPhase;
    lastVerifiedAt = Date.now();
    try {
      const str = JSON.stringify(nextUser);
      sessionStorage.setItem("rcxos_auth_user", str);
      localStorage.setItem("rcxos_auth_user", str);
    } catch {
      // ignore
    }
    setUser(nextUser);
    setError("");
    setNotice("");
    setPhase(nextPhase);
  }, []);

  const checkSession = useCallback(async (force = false) => {
    const now = Date.now();
    if (!force && cachedUser && now - lastVerifiedAt < SESSION_CACHE_TTL_MS) {
      return;
    }
    setError("");
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      let result: { user: AuthUser };
      try {
        result = await apiRequest<{ user: AuthUser }>("/auth/me", {
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }
      acceptUser(result.user);
    } catch (err) {
      const apiError = err as Error & { status?: number; name?: string };
      if (
        apiError.status === 401 ||
        apiError.status === 403 ||
        apiError.name === "AbortError" ||
        apiError.message?.includes("timed out")
      ) {
        cachedUser = null;
        cachedPhase = "login";
        lastVerifiedAt = 0;
        try {
          sessionStorage.removeItem("rcxos_auth_user");
          localStorage.removeItem("rcxos_auth_user");
        } catch {
          // ignore
        }
        setUser(null);
        setPhase("login");
        return;
      }
      // If server is truly unavailable (500) and user tried to retry, keep on login unless critical
    }
  }, [acceptUser]);

  useEffect(() => {
    // If this is the initial hydration pass in this browser tab, restore auth state from storage
    if (!isClientHydrated) {
      isClientHydrated = true;
      if (!cachedUser) {
        try {
          const stored =
            sessionStorage.getItem("rcxos_auth_user") ||
            localStorage.getItem("rcxos_auth_user");
          if (stored) {
            const parsed = JSON.parse(stored) as AuthUser;
            if (parsed && parsed.accountId) {
              cachedUser = parsed;
              cachedPhase = parsed.mustChangePassword
                ? "change-password"
                : "authenticated";
            }
          }
        } catch {
          // ignore
        }
      }

      if (cachedUser) {
        setUser(cachedUser);
        setPhase(cachedPhase);
      }
    }

    // Clean up any stale service workers or caches if present
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      try {
        navigator.serviceWorker.getRegistrations().then((registrations) => {
          for (const reg of registrations) {
            void reg.unregister();
          }
        });
        if ("caches" in window) {
          caches.keys().then((keys) => {
            for (const key of keys) {
              void caches.delete(key);
            }
          });
        }
      } catch {
        // ignore
      }
    }

    void checkSession();
    const fallbackTimer = setTimeout(() => {
      setPhase((current) => (current === "checking" ? "login" : current));
    }, 11000);
    return () => clearTimeout(fallbackTimer);
  }, [checkSession]);

  async function submitLogin(event?: FormEvent<HTMLFormElement>) {
    if (event) event.preventDefault();
    if (busy) return;
    const codeInput = document.getElementById("rcxos-login-code") as HTMLInputElement;
    const passInput = document.getElementById("rcxos-login-password") as HTMLInputElement;
    const code =
      loginCode.trim().toUpperCase() ||
      codeInput?.value?.trim()?.toUpperCase() ||
      "";
    const pass = loginPassword || passInput?.value || "";

    if (!code || !pass) {
      setError("Please enter your login code and password.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await apiRequest<AuthResponse>("/auth/login", {
        method: "POST",
        body: JSON.stringify({
          loginCode: code,
          password: pass,
        }),
      });
      setLoginPassword("");
      setShowLoginPassword(false);
      acceptUser(result.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in.");
    } finally {
      setBusy(false);
    }
  }

  async function submitPasswordChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (newPassword.length < 12 || newPassword.length > 128) {
      setError("Your new password must contain 12–128 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("The new passwords do not match.");
      return;
    }
    if (newPassword === currentPassword) {
      setError("Choose a new password different from your current password.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await apiRequest<{ success: boolean }>("/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setShowCurrentPassword(false);
      setShowNewPassword(false);
      setShowConfirmPassword(false);
      const result = await apiRequest<{ user: AuthUser }>("/auth/me");
      acceptUser(result.user);
      setNotice("Your password has been changed successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not change your password.");
    } finally {
      setBusy(false);
    }
  }

  const openChangePassword = useCallback(() => {
    setError("");
    setNotice("");
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setShowCurrentPassword(false);
    setShowNewPassword(false);
    setShowConfirmPassword(false);
    setPhase("change-password");
  }, []);

  const logout = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest<{ success: boolean }>("/auth/logout", { method: "POST" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign out.");
    } finally {
      cachedUser = null;
      cachedPhase = "login";
      lastVerifiedAt = 0;
      try {
        sessionStorage.removeItem("rcxos_auth_user");
        localStorage.removeItem("rcxos_auth_user");
      } catch {
        // ignore
      }
      setUser(null);
      setLoginPassword("");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setShowLoginPassword(false);
      setShowCurrentPassword(false);
      setShowNewPassword(false);
      setShowConfirmPassword(false);
      setNotice("");
      setPhase("login");
      setBusy(false);
    }
  }, [busy]);

  const hasPermission = useCallback(
    (permission: string) => {
      if (!user) return false;
      if (user.loginCode === "RCX00000" || user.isSystemAccount) return true;
      return user.permissions?.includes(permission) ?? false;
    },
    [user]
  );

  const hasAnyPermission = useCallback(
    (...permissions: string[]) => {
      if (!user) return false;
      if (user.loginCode === "RCX00000" || user.isSystemAccount) return true;
      return permissions.some((p) => user.permissions?.includes(p));
    },
    [user]
  );

  const hasRole = useCallback(
    (role: string) => {
      if (!user) return false;
      if (user.loginCode === "RCX00000" || user.isSystemAccount) return true;
      return user.roles?.includes(role) ?? false;
    },
    [user]
  );

  const isAppModule = pathname.startsWith("/app") || pathname.startsWith("/expense-app");

  const canAccessWorkspace = useMemo(() => hasWorkspaceAccess(user), [user]);

  // Redirect users who only have app-related permissions away from workspace/dashboard routes
  useEffect(() => {
    if (phase === "authenticated" && user && !isAppModule && !canAccessWorkspace) {
      router.replace("/app");
    }
  }, [phase, user, isAppModule, canAccessWorkspace, router]);

  const authContextValue = useMemo(
    () => ({
      user,
      phase,
      canAccessWorkspace,
      hasPermission,
      hasAnyPermission,
      hasRole,
      logout,
      openChangePassword,
    }),
    [user, phase, canAccessWorkspace, hasPermission, hasAnyPermission, hasRole, logout, openChangePassword]
  );

  // ── Pre-auth screens ──

  if (phase === "checking") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4">
        <div className="text-center max-w-sm">
          <div className="mx-auto h-9 w-9 animate-spin rounded-full border-2 border-white/20 border-t-blue-400" />
          <p className="mt-4 text-sm font-medium text-slate-300">Verifying your session…</p>
          <button
            type="button"
            onClick={() => setPhase("login")}
            className="mt-6 inline-flex items-center justify-center rounded-xl border border-slate-700 bg-slate-800/80 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-700 hover:text-white transition"
          >
            Continue to Sign In
          </button>
        </div>
      </main>
    );
  }

  if (phase === "unavailable") {
    return (
      <AuthCard
        eyebrow="Connection problem"
        title="RCXOS is unavailable"
        description="We could not verify your session. Your data has not been loaded."
      >
        <div className="space-y-4">
          <ErrorMessage message={error} />
          <button type="button" className={authButtonClass} onClick={() => void checkSession()}>
            Retry connection
          </button>
        </div>
      </AuthCard>
    );
  }

  if (phase === "login") {
    return (
      <AuthCard
        eyebrow="Authentication"
        title="Sign in to RCXOS"
        description="Use the login code and password provided by your administrator."
      >
        <form
          id="rcxos-login-form"
          className="space-y-5"
          onSubmit={(e) => void submitLogin(e)}
        >
          <div
            id="login-native-error"
            className="hidden rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700"
          />
          <ErrorMessage message={error} />
          <label className="block space-y-2">
            <span className="text-sm font-medium text-gray-700">Login code</span>
            <input
              id="rcxos-login-code"
              name="loginCode"
              required
              autoFocus
              autoComplete="username"
              spellCheck="false"
              maxLength={10}
              value={loginCode}
              onChange={(e) => setLoginCode(e.target.value)}
              className={authInputClass}
              placeholder="e.g. RCX00001"
              disabled={busy}
            />
          </label>
          <label className="block space-y-2">
            <span className="text-sm font-medium text-gray-700">Password</span>
            <div className="relative">
              <input
                id="rcxos-login-password"
                name="password"
                required
                type={showLoginPassword ? "text" : "password"}
                autoComplete="current-password"
                minLength={1}
                maxLength={128}
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                className={`${authInputClass} pr-11`}
                disabled={busy}
              />
              <button
                type="button"
                tabIndex={-1}
                aria-label={showLoginPassword ? "Hide password" : "Show password"}
                title={showLoginPassword ? "Hide password" : "Show password"}
                onClick={() => setShowLoginPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-gray-400 hover:text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                {showLoginPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </label>
          <button
            id="rcxos-login-submit"
            type="submit"
            className={authButtonClass}
            disabled={busy}
          >
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </AuthCard>
    );
  }

  if (phase === "change-password") {
    const isVoluntary = Boolean(user && !user.mustChangePassword);
    return (
      <AuthCard
        eyebrow={isVoluntary ? "Account Security" : "Security requirement"}
        title="Change your password"
        description={
          isVoluntary
            ? "Choose a strong password with 12–128 characters to keep your account safe."
            : "Your administrator requires you to set a new password before continuing."
        }
      >
        <form className="space-y-5" onSubmit={(e) => void submitPasswordChange(e)}>
          <ErrorMessage message={error} />
          <label className="block space-y-2">
            <span className="text-sm font-medium text-gray-700">Current password</span>
            <div className="relative">
              <input
                required
                type={showCurrentPassword ? "text" : "password"}
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className={`${authInputClass} pr-11`}
                disabled={busy}
              />
              <button
                type="button"
                tabIndex={-1}
                aria-label={showCurrentPassword ? "Hide password" : "Show password"}
                title={showCurrentPassword ? "Hide password" : "Show password"}
                onClick={() => setShowCurrentPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-gray-400 hover:text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                {showCurrentPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </label>
          <label className="block space-y-2">
            <span className="text-sm font-medium text-gray-700">New password</span>
            <div className="relative">
              <input
                required
                type={showNewPassword ? "text" : "password"}
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className={`${authInputClass} pr-11`}
                disabled={busy}
              />
              <button
                type="button"
                tabIndex={-1}
                aria-label={showNewPassword ? "Hide password" : "Show password"}
                title={showNewPassword ? "Hide password" : "Show password"}
                onClick={() => setShowNewPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-gray-400 hover:text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <span className="text-xs text-gray-400">
              Use 12–128 characters. Avoid reusing another password.
            </span>
          </label>
          <label className="block space-y-2">
            <span className="text-sm font-medium text-gray-700">Confirm new password</span>
            <div className="relative">
              <input
                required
                type={showConfirmPassword ? "text" : "password"}
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className={`${authInputClass} pr-11`}
                disabled={busy}
              />
              <button
                type="button"
                tabIndex={-1}
                aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                title={showConfirmPassword ? "Hide password" : "Show password"}
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-gray-400 hover:text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </label>
          <div className="space-y-2 pt-1">
            <button type="submit" className={authButtonClass} disabled={busy}>
              {busy ? "Changing password…" : "Change password"}
            </button>
            {isVoluntary ? (
              <button
                type="button"
                onClick={() => {
                  setError("");
                  setCurrentPassword("");
                  setNewPassword("");
                  setConfirmPassword("");
                  setShowCurrentPassword(false);
                  setShowNewPassword(false);
                  setShowConfirmPassword(false);
                  setPhase("authenticated");
                }}
                disabled={busy}
                className="inline-flex w-full items-center justify-center rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 focus:outline-none"
              >
                Cancel
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void logout()}
                disabled={busy}
                className="inline-flex w-full items-center justify-center rounded-xl border border-transparent px-4 py-2 text-xs font-semibold text-gray-500 transition hover:text-gray-700 focus:outline-none"
              >
                Sign out instead
              </button>
            )}
          </div>
        </form>
      </AuthCard>
    );
  }

  // ── Authenticated shell ──


  const canReadEmployees = hasPermission("employee.read");
  const canReadSalary = hasPermission("salary.read");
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
  const canReadProjects = hasPermission("projects.read");
  const canCreateProjects = hasPermission("projects.create");
  const canReadClients = hasPermission("clients.read");
  const canCreateClients = hasPermission("clients.create");
  const canManageCustomOptions =
    hasPermission("custom_options.manage") ||
    hasPermission("custom_options.crm.manage") ||
    hasPermission("custom_options.hrm.manage") ||
    hasPermission("custom_options.operations.manage") ||
    hasPermission("custom_options.finance.manage") ||
    user?.loginCode === "RCX00000" ||
    Boolean(user?.isSystemAccount);

  const breadcrumb = getBreadcrumb(pathname);

  const navGroups: NavGroup[] = [
    {
      id: "workspace",
      label: "Workspace",
      items: [
        {
          href: "/",
          label: "Dashboard",
          icon: <LayoutDashboard size={16} />,
        },
        {
          href: "/app",
          label: "RCX Apps",
          icon: <LayoutGrid size={16} />,
          matchPrefix: "/app",
        },
      ],
    },
  ];

  if (canReadEmployees || canReadSalary) {
    navGroups.push({
      id: "hrm",
      label: "HRM",
      items: [
        ...(canReadEmployees
          ? [
              {
                href: "/hrm/employees",
                label: "Employees",
                icon: <Users size={16} />,
                matchPrefix: "/hrm/employees",
              },
            ]
          : []),
        {
          href: "/hrm/attendance",
          label: "Attendance",
          icon: <CalendarCheck size={16} />,
          comingSoon: true,
        },
        {
          href: "/hrm/leave",
          label: "Leave Management",
          icon: <CalendarOff size={16} />,
          comingSoon: true,
        },
        ...(canReadSalary || canReadEmployees
          ? [
              {
                href: "/hrm/payroll",
                label: "Payroll",
                icon: <Wallet size={16} />,
                matchPrefix: "/hrm/payroll",
              },
              {
                href: "/hrm/wages",
                label: "Daily Wages",
                icon: <Coins size={16} />,
                matchPrefix: "/hrm/wages",
              },
            ]
          : []),
      ],
    });
  }

  if (
    canAccessLeads ||
    canCreateLeads ||
    canManageSources ||
    canManageFollowUps ||
    canManageMeetings ||
    canReadClients ||
    canReadProjects
  ) {
    const crmItems: NavItem[] = [];
    if (canAccessLeads || canCreateLeads) {
      crmItems.push({
        href: "/crm/leads",
        label: "Leads",
        icon: <Target size={16} />,
        matchPrefix: "/crm/leads",
      });
    }
    if (canAccessLeads || canCreateLeads || canReadClients || canReadProjects) {
      crmItems.push({
        href: "/crm/contacts",
        label: "Contacts",
        icon: <Contact size={16} />,
        matchPrefix: "/crm/contacts",
      });
    }
    if (canManageSources || canReadLeads) {
      crmItems.push({
        href: "/crm/sources",
        label: "Sources & Campaigns",
        icon: <Radio size={16} />,
        matchPrefix: "/crm/sources",
      });
    }
    if (canManageFollowUps || canAccessLeads) {
      crmItems.push({
        href: "/crm/follow-ups",
        label: "Follow-ups",
        icon: <CheckSquare size={16} />,
        matchPrefix: "/crm/follow-ups",
      });
    }
    if (canManageMeetings || canAccessLeads) {
      crmItems.push({
        href: "/crm/meetings",
        label: "Meetings",
        icon: <Calendar size={16} />,
        matchPrefix: "/crm/meetings",
      });
    }
    if (crmItems.length > 0) {
      navGroups.push({
        id: "crm",
        label: "CRM",
        items: crmItems,
      });
    }
  }

  // Operations section (Projects & Clients) directly below CRM
  if (canReadProjects || canCreateProjects || canReadClients || canCreateClients) {
    const opsItems: NavItem[] = [];
    if (canReadProjects || canCreateProjects) {
      opsItems.push({
        href: "/crm/projects",
        label: "Projects",
        icon: <Briefcase size={16} />,
        matchPrefix: "/crm/projects",
      });
    }
    if (canReadClients || canCreateClients) {
      opsItems.push({
        href: "/crm/clients",
        label: "Clients",
        icon: <Building2 size={16} />,
        matchPrefix: "/crm/clients",
      });
    }
    if (opsItems.length > 0) {
      navGroups.push({
        id: "operations",
        label: "Operations",
        items: opsItems,
      });
    }
  }

  // Finance section (Company-wide Expense Register for RCXOS)
  const canAccessCompanyExpenses =
    hasPermission("expenses.read") ||
    hasPermission("expenses.review") ||
    hasPermission("expenses.approve") ||
    hasPermission("expenses.manage_funds") ||
    hasPermission("expenses.admin") ||
    user?.loginCode === "RCX00000";

  if (canAccessCompanyExpenses) {
    const financeItems: NavItem[] = [
      {
        href: "/finance/accounts",
        label: "Company Accounts",
        icon: <Landmark size={16} />,
        matchPrefix: "/finance/accounts",
      },
      {
        href: "/finance/expenses",
        label: "Expense Register",
        icon: <Receipt size={16} />,
        matchPrefix: "/finance/expenses",
      },
      {
        href: "/finance/periodic-bills",
        label: "Periodic Bills",
        icon: <CalendarClock size={16} />,
        matchPrefix: "/finance/periodic-bills",
      },
      {
        href: "/finance/cash-flow",
        label: "Cash Flow",
        icon: <TrendingUp size={16} />,
        matchPrefix: "/finance/cash-flow",
      },
    ];

    navGroups.push({
      id: "finance",
      label: "Finance",
      items: financeItems,
    });
  }

  // Administration group (conditional)
  if (canManageAccounts || canManageRoles || canReadAudit || canManageCustomOptions) {
    const adminItems: NavItem[] = [];
    if (canManageAccounts) {
      adminItems.push({
        href: "/admin/accounts",
        label: "Accounts",
        icon: <UserCog size={16} />,
        matchPrefix: "/admin/accounts",
      });
    }
    if (canManageRoles) {
      adminItems.push({
        href: "/admin/roles",
        label: "Roles & Permissions",
        icon: <ShieldCheck size={16} />,
        matchPrefix: "/admin/roles",
      });
    }
    if (canManageCustomOptions) {
      adminItems.push({
        href: "/crm/custom-fields",
        label: "Customizable Enums",
        icon: <SlidersHorizontal size={16} />,
        matchPrefix: "/crm/custom-fields",
      });
    }
    if (canReadAudit) {
      adminItems.push({
        href: "/admin/audit",
        label: "Monitor",
        icon: <Activity size={16} />,
        matchPrefix: "/admin/audit",
      });
    }
    navGroups.push({
      id: "admin",
      label: "Administration",
      items: adminItems,
    });
  }

  const sidebarWidth = sidebarCollapsed ? "lg:w-[68px]" : "lg:w-64";

  const sidebarContent = (
    <>
      {/* Logo */}
      <Link
        href="/"
        className="flex items-center gap-3 border-b border-white/10 px-5 py-5"
      >
        <span className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-black border border-white/10 shadow-lg shadow-blue-950/40 p-0.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/app_icon.png" alt="RCX Logo" className="h-full w-full object-contain" />
        </span>
        {!sidebarCollapsed && (
          <span className="min-w-0">
            <span className="block text-sm font-bold tracking-wide text-white">
              RCXOS
            </span>
            <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
              Management workspace
            </span>
          </span>
        )}
      </Link>

      {/* Nav */}
      <nav
        aria-label="Main navigation"
        className="flex-1 overflow-y-auto overflow-x-hidden p-3 space-y-0.5"
      >
        {navGroups.map((group) => (
          <NavSection
            key={group.id}
            group={group}
            pathname={pathname}
            sidebarCollapsed={sidebarCollapsed}
            groupOpen={openGroups[group.id] ?? true}
            toggleGroup={() => toggleGroup(group.id)}
          />
        ))}
      </nav>

      {/* Collapse toggle (desktop only) */}
      <div className="hidden border-t border-white/10 p-3 lg:block">
        <button
          type="button"
          onClick={toggleSidebar}
          className="flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-400 transition hover:bg-white/5 hover:text-white"
          title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {sidebarCollapsed ? (
            <PanelLeftOpen size={16} />
          ) : (
            <>
              <PanelLeftClose size={16} />
              <span>Collapse</span>
            </>
          )}
        </button>
      </div>

      {/* User card */}
      <div className={`border-t border-white/10 p-4 ${sidebarCollapsed ? "flex justify-center" : ""}`}>
        <div className={`flex items-center ${sidebarCollapsed ? "" : "gap-3"}`}>
          <div className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-xs font-bold text-white shadow-xs ring-1 ring-white/15">
            {user?.employeeId ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={`/api/employees/${user.employeeId}/files/current-photo`}
                alt={user.displayName || "Employee photo"}
                loading="lazy"
                className="absolute inset-0 h-full w-full object-cover z-10"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
              />
            ) : null}
            <span className="select-none text-xs font-bold text-white">
              {(user?.displayName || user?.loginCode || "U").slice(0, 2).toUpperCase()}
            </span>
          </div>
          {!sidebarCollapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-white">
                {user?.displayName ?? "Signed in"}
              </p>
              <p className="truncate text-xs text-slate-400">
                {user?.loginCode}
              </p>
            </div>
          )}
          {!sidebarCollapsed && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                title="Change password"
                aria-label="Change password"
                onClick={openChangePassword}
                disabled={busy}
                className="rounded-lg p-2 text-slate-400 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
              >
                <KeyRound size={14} />
              </button>
              <button
                type="button"
                title="Sign out"
                aria-label="Sign out"
                onClick={() => void logout()}
                disabled={busy}
                className="rounded-lg p-2 text-slate-400 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
              >
                <LogOut size={14} />
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );



  if (isAppModule) {
    return (
      <AuthContext.Provider value={authContextValue}>
        {children}
      </AuthContext.Provider>
    );
  }

  // If user lacks workspace access, strictly block dashboard/workspace and redirect to /app
  if (phase === "authenticated" && user && !canAccessWorkspace) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 text-white">
        <div className="text-center max-w-sm">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-blue-400 mb-3" />
          <p className="text-sm font-semibold text-slate-200">Redirecting to your applications…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <div className="min-h-screen bg-slate-50 text-slate-900 lg:flex">
        {/* Desktop sidebar */}
        <aside
          className={`hidden bg-slate-950 text-slate-200 lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:flex-col lg:border-r lg:border-slate-800 ${sidebarWidth} transition-all duration-200`}
        >
          {sidebarContent}
        </aside>

        {/* Mobile menu overlay */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <button
              type="button"
              aria-label="Close menu"
              className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="relative flex h-full w-72 max-w-[85vw] flex-col bg-slate-950 text-slate-200 shadow-2xl">
              {/* Close button */}
              <button
                type="button"
                className="absolute top-4 right-4 rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
              >
                <X size={18} />
              </button>
              {sidebarContent}
            </aside>
          </div>
        )}

        {/* Main content */}
        <div className={`min-w-0 flex-1 transition-all duration-200 ${sidebarCollapsed ? "lg:ml-[68px]" : "lg:ml-64"}`}>
          <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur">
            <div className="flex min-h-16 items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
              <div className="flex items-center gap-3">
                {/* Mobile hamburger */}
                <button
                  type="button"
                  className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
                  onClick={() => setMobileMenuOpen(true)}
                  aria-label="Open menu"
                >
                  <Menu size={18} />
                </button>

                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">
                    {breadcrumb.module}
                  </p>
                  <p className="mt-0.5 truncate text-sm font-semibold text-slate-800">
                    {breadcrumb.page}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                  <span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Connected
                </span>
              </div>
            </div>
          </header>

          {notice && (
            <div
              role="status"
              className="mx-auto mt-4 max-w-7xl px-4 text-sm text-emerald-700 sm:px-6 lg:px-8"
            >
              {notice}
            </div>
          )}

          {error && (
            <div className="mx-auto mt-4 max-w-7xl px-4 sm:px-6 lg:px-8">
              <ErrorMessage message={error} />
            </div>
          )}

          <main className="min-w-0 px-3 py-5 sm:px-5 lg:px-8 lg:py-7">
            <AuthContext.Provider value={authContextValue}>
              {children}
            </AuthContext.Provider>
          </main>
        </div>
      </div>
    </div>
  );
}
