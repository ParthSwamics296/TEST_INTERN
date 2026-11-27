"use client";

import Link from "next/link";
import AuthGate, { useAuth } from "../auth-gate";
import {
  Receipt,
  Landmark,
  CalendarCheck,
  Package,
  ClipboardCheck,
  ArrowRight,
  LogOut,
  Shield,
  Smartphone,
  LayoutDashboard,
} from "lucide-react";

function AppLauncherHub() {
  const { user, logout, hasPermission, canAccessWorkspace } = useAuth();

  const isSuperAdmin = user?.loginCode === "RCX00000" || user?.isSystemAccount;

  const allApps = [
    {
      id: "company-accounts",
      title: "Company Accounts",
      description:
        "Track company bank inflows & outflows, log incoming customer credits, record direct debits, and check live current balance.",
      href: "/app/accounts",
      icon: <Landmark className="h-5 w-5 text-indigo-600" />,
      iconBg: "bg-indigo-50 border-indigo-100",
      active: true,
      badge: "Active",
      badgeColor: "bg-indigo-50 text-indigo-700 border-indigo-200",
      permissions: [
        "apps.accounts.self",
        "company_accounts.read",
        "company_accounts.create",
        "company_accounts.manage",
        "expenses.manage_funds",
        "expenses.admin",
      ],
    },
    {
      id: "expense-entry",
      title: "Expenses",
      description:
        "Record on-site expenses, attach bill receipts, monitor approval statuses, and track allocated company funds & balances.",
      href: "/app/expenses",
      icon: <Receipt className="h-5 w-5 text-blue-600" />,
      iconBg: "bg-blue-50 border-blue-100",
      active: true,
      badge: "Active",
      badgeColor: "bg-emerald-50 text-emerald-700 border-emerald-200",
      permissions: [
        "apps.expenses.self",
        "expenses.self",
        "expenses.submit",
        "expenses.read",
        "expenses.review",
        "expenses.approve",
        "expenses.manage_funds",
        "expenses.admin",
      ],
    },
    // {
    //   id: "site-attendance",
    //   title: "Site Attendance",
    //   description:
    //     "Geofenced daily shift check-ins, worker muster logging, and automated attendance verification for project sites.",
    //   href: "#",
    //   icon: <CalendarCheck className="h-6 w-6 text-amber-600" />,
    //   iconBg: "bg-amber-50 border-amber-100",
    //   active: false,
    //   badge: "Coming Soon",
    //   badgeColor: "bg-slate-100 text-slate-600 border-slate-200",
    //   permissions: ["attendance.mark", "attendance.read"],
    // },
    // {
    //   id: "material-requisition",
    //   title: "Material Requisition",
    //   description:
    //     "Request construction materials, safety equipment, and consumables mapped directly to active client projects.",
    //   href: "#",
    //   icon: <Package className="h-6 w-6 text-teal-600" />,
    //   iconBg: "bg-teal-50 border-teal-100",
    //   active: false,
    //   badge: "Coming Soon",
    //   badgeColor: "bg-slate-100 text-slate-600 border-slate-200",
    //   permissions: ["materials.request", "projects.read"],
    // },
    // {
    //   id: "field-inspection",
    //   title: "Field Inspection",
    //   description:
    //     "Complete QA/QC inspection punch lists, site audit checklists, and photo verification reports from your phone.",
    //   href: "#",
    //   icon: <ClipboardCheck className="h-6 w-6 text-indigo-600" />,
    //   iconBg: "bg-indigo-50 border-indigo-100",
    //   active: false,
    //   badge: "Coming Soon",
    //   badgeColor: "bg-slate-100 text-slate-600 border-slate-200",
    //   permissions: ["inspections.perform", "projects.read"],
    // },
  ];

  // Only show applications the user has permission to access
  const visibleApps = allApps.filter((app) => {
    if (isSuperAdmin) return true;
    if (!app.permissions || app.permissions.length === 0) return false;
    return app.permissions.some((perm) => hasPermission(perm));
  });

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      {/* Top App Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-black border border-slate-200/50 shadow-md shadow-blue-500/10 p-0.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/app_icon.png" alt="RCX Logo" className="h-full w-full object-contain" />
            </span>
            <div>
              <h1 className="text-base font-bold tracking-tight text-slate-900">
                RCX Apps
              </h1>
              <p className="text-xs text-slate-500">
                Unified Field & Staff Applications
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">

            <div className="relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-xs font-bold text-white shadow-xs ring-1 ring-slate-200/60">
              {user?.employeeId ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`/api/employees/${user.employeeId}/files/current-photo`}
                  alt=""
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
            <div className="hidden text-right sm:block">
              <p className="text-xs font-semibold text-slate-800">
                {user?.displayName || "Signed In"}
              </p>
              <p className="text-[11px] text-slate-400">
                {user?.loginCode || ""}
              </p>
            </div>

            <button
              type="button"
              onClick={() => void logout()}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
              title="Sign Out"
            >
              <LogOut size={14} className="text-slate-500" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-5 sm:px-6 sm:py-6">
        {/* Welcome Banner */}
        <div className="mb-4 rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-2xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="flex h-2 w-2 rounded-full bg-emerald-500" />
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Secure Field Session
                </span>
              </div>
              <h2 className="mt-1 text-lg sm:text-xl font-bold tracking-tight text-slate-900">
                Welcome, {user?.displayName || "Staff Member"}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Select an operational application below to submit field logs, track expenses, or review records.
              </p>
            </div>
          </div>
        </div>

        {/* Dedicated Open Workspace Banner (hidden if user only has app-related permissions) */}
        {canAccessWorkspace && (
          <div className="mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-blue-200/80 bg-gradient-to-r from-blue-50/70 via-indigo-50/30 to-white p-3.5 sm:p-4 shadow-2xs">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white shadow-xs">
                <LayoutDashboard size={16} />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                  RCX Management Workspace
                </h3>
                <p className="text-[11px] text-slate-500">
                  Switch to Management Dashboard
                </p>
              </div>
            </div>
            <Link
              href="/"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-slate-800 hover:shadow transition shrink-0"
            >
              <LayoutDashboard size={14} className="text-slate-300" />
              <span>Open Workspace</span>
              <ArrowRight size={13} className="text-slate-400" />
            </Link>
          </div>
        )}

        {/* Section Heading */}
        <div className="mb-3.5 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Available Applications
          </h3>
          <span className="text-[11px] text-slate-400 font-medium">
            {visibleApps.length} {visibleApps.length === 1 ? "module" : "modules"} available
          </span>
        </div>

        {/* Apps Grid or Empty State */}
        {visibleApps.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 mb-3">
              <Shield size={22} />
            </div>
            <h4 className="text-sm font-bold text-slate-800">No applications assigned</h4>
            <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
              Your account does not currently have permissions to access any apps. Contact your system administrator to assign permissions to your role.
            </p>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visibleApps.map((app) => (
              <div
                key={app.id}
                className={`group flex flex-col justify-between rounded-xl border p-3.5 sm:p-4 shadow-2xs transition ${
                  app.active
                    ? "border-slate-200 bg-white hover:border-blue-300 hover:shadow-xs"
                    : "border-slate-200/70 bg-slate-50/70 opacity-80"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${app.iconBg} shadow-2xs`}
                      >
                        {app.icon}
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-sm font-bold text-slate-900 truncate">
                          {app.title}
                        </h4>
                        <span
                          className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold ${app.badgeColor}`}
                        >
                          {app.badge}
                        </span>
                      </div>
                    </div>
                  </div>

                  <p className="mt-2.5 text-[11px] leading-relaxed text-slate-500 line-clamp-2">
                    {app.description}
                  </p>
                </div>

                <div className="mt-3.5 pt-2.5 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-[10px] font-medium text-slate-400">
                    Field Module
                  </span>
                  {app.active ? (
                    <Link
                      href={app.href}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white shadow-2xs hover:bg-blue-700 transition"
                    >
                      <span>Open</span>
                      <ArrowRight size={13} />
                    </Link>
                  ) : (
                    <button
                      disabled
                      type="button"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-400 cursor-not-allowed"
                    >
                      <span>Soon</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Info card for PWA / install tip */}
        <div className="mt-8 rounded-2xl border border-blue-100 bg-blue-50/50 p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
              <Smartphone size={18} />
            </div>
            <div>
              <h4 className="text-xs font-bold text-blue-900 uppercase tracking-wider">
                Install as Mobile App
              </h4>
              <p className="mt-1 text-xs text-blue-700/90 leading-relaxed">
                You can install this page directly onto your phone’s home screen using your browser’s “Add to Home Screen” menu for fast 1-tap access on site.
              </p>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="mt-auto border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-400">
        <p>RCXOS Unified Field Apps • Secure Corporate Workspace</p>
      </footer>
    </div>
  );
}

export default function AppPage() {
  return (
    <AuthGate>
      <AppLauncherHub />
    </AuthGate>
  );
}
