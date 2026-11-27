"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import AuthGate from "../../auth-gate";
import RecordDetailDrawer from "../../record-detail-drawer";
import {
  inputClass,
  buttonPrimary,
  buttonSecondary,
  buttonDanger,
  apiRequest,
  relativeTime,
  displayDateTime,
} from "@/lib/ui";
import {
  KeyRound,
  Copy,
  Check,
  Clock,
  RefreshCw,
  UserPlus,
  ShieldCheck,
  Eye,
  CheckSquare,
  Square,
  X,
  Download,
  UserCheck,
  UserX,
} from "lucide-react";

type Role = {
  id: string;
  name: string;
  description: string | null;
  permissions: string[];
  systemKey?: string | null;
  isProtected?: boolean;
  assignedAccountCount?: number;
  canEdit?: boolean;
  canDelete?: boolean;
};

type Employee = {
  id: string;
  employeeNumber: number;
  employeeCode: string;
  name: string;
  role: string | null;
  officialEmail: string | null;
};

type Account = {
  id: string;
  employeeId: string | null;
  loginCode: string;
  displayName: string | null;
  isActive: boolean;
  isLocked?: boolean;
  mustChangePassword: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  employee: {
    id: string;
    employeeNumber: number;
    name: string;
    role: string | null;
    officialEmail: string | null;
    deletedAt: string | null;
  } | null;
  employeeCode: string | null;
  roles: Role[];
};

type CreateResult = {
  account: Account;
  temporaryPassword: string;
  message: string;
};

type ApiError = Error & { status?: number };

function ErrorBanner({ message }: { message: string }) {
  if (!message) return null;

  return (
    <div
      role="alert"
      className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
    >
      {message}
    </div>
  );
}

function AccountManagement() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");
  const [roleFilter, setRoleFilter] = useState<string>("ALL");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [detailAccount, setDetailAccount] = useState<Account | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [employeeId, setEmployeeId] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);

  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [temporaryLoginCode, setTemporaryLoginCode] = useState("");
  const [tempTimer, setTempTimer] = useState<number | null>(null);
  const [copiedCredentials, setCopiedCredentials] = useState(false);

  useEffect(() => {
    if (!temporaryPassword) {
      setTempTimer(null);
      return;
    }
    setTempTimer(60);
    const interval = setInterval(() => {
      setTempTimer((prev) => {
        if (prev === null || prev <= 1) {
          clearInterval(interval);
          setTemporaryPassword("");
          setTemporaryLoginCode("");
          return null;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [temporaryPassword]);

  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [editingRoleIds, setEditingRoleIds] = useState<string[]>([]);
  const [selectedAccountIds, setSelectedAccountIds] = useState<string[]>([]);

  const handleToggleSelectAccount = (id: string) => {
    setSelectedAccountIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const handleToggleSelectAllAccounts = () => {
    if (selectedAccountIds.length === filteredAccounts.length) {
      setSelectedAccountIds([]);
    } else {
      setSelectedAccountIds(filteredAccounts.map((a) => a.id));
    }
  };

  const handleBulkActivate = async () => {
    const targetAccounts = accounts.filter(
      (a) => selectedAccountIds.includes(a.id) && !a.isActive && a.loginCode !== "RCX00000"
    );
    if (targetAccounts.length === 0) {
      alert("None of the selected accounts are currently inactive.");
      return;
    }
    if (!window.confirm(`Reactivate ${targetAccounts.length} selected account(s)?`)) return;
    setBusy(true);
    try {
      for (const acc of targetAccounts) {
        await apiRequest(`/accounts/${acc.id}/reactivate`, { method: "PATCH" });
      }
      setNotice(`${targetAccounts.length} account(s) reactivated successfully.`);
      setSelectedAccountIds([]);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to activate accounts.");
    } finally {
      setBusy(false);
    }
  };

  const handleBulkDeactivate = async () => {
    const targetAccounts = accounts.filter(
      (a) => selectedAccountIds.includes(a.id) && a.isActive && a.loginCode !== "RCX00000"
    );
    if (targetAccounts.length === 0) {
      alert("None of the selected accounts can be deactivated.");
      return;
    }
    if (!window.confirm(`Deactivate ${targetAccounts.length} selected account(s)? Their sessions will be revoked.`)) return;
    setBusy(true);
    try {
      for (const acc of targetAccounts) {
        await apiRequest(`/accounts/${acc.id}/deactivate`, { method: "PATCH" });
      }
      setNotice(`${targetAccounts.length} account(s) deactivated.`);
      setSelectedAccountIds([]);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to deactivate accounts.");
    } finally {
      setBusy(false);
    }
  };

  const handleExportAccountsCsv = () => {
    const targetAccounts = accounts.filter((a) => selectedAccountIds.includes(a.id));
    const headers = ["Login Code", "Display Name", "Employee Name", "Employee Code", "Official Email", "Roles", "Status", "Last Login"];
    const rows = targetAccounts.map((a) => [
      `"${a.loginCode}"`,
      `"${a.displayName || ""}"`,
      `"${a.employee?.name || ""}"`,
      `"${a.employeeCode || ""}"`,
      `"${a.employee?.officialEmail || ""}"`,
      `"${a.roles.map((r) => r.name).join(", ")}"`,
      `"${a.isActive ? "Active" : "Inactive"}"`,
      `"${a.lastLoginAt ? new Date(a.lastLoginAt).toLocaleString() : ""}"`,
    ]);
    const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `accounts_export_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [accountData, roleData, employeeData] = await Promise.all([
        apiRequest<Account[]>("/accounts"),
        apiRequest<Role[]>("/accounts/roles"),
        apiRequest<Employee[]>("/accounts/eligible-employees"),
      ]);

      setAccounts(accountData);
      setRoles(roleData);
      setEmployees(employeeData);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load account data.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const assignableRoles = roles.filter((role) => !role.systemKey);

  const filteredAccounts = accounts.filter((account) => {
    if (statusFilter === "ACTIVE" && !account.isActive) return false;
    if (statusFilter === "INACTIVE" && account.isActive) return false;
    if (roleFilter !== "ALL" && !account.roles.some((role) => role.id === roleFilter)) return false;

    const query = search.trim().toLowerCase();

    if (!query) return true;

    return [
      account.loginCode,
      account.displayName,
      account.employee?.name,
      account.employeeCode,
      ...(account.roles ?? []).map((role) => role.name),
    ]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(query));
  });

  const paginatedAccounts = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredAccounts.slice(start, start + pageSize);
  }, [filteredAccounts, page, pageSize]);

  function resetCreateForm() {
    setEmployeeId("");
    setDisplayName("");
    setSelectedRoles([]);
    setShowCreate(false);
  }

  function toggleRole(roleId: string) {
    setSelectedRoles((current) =>
      current.includes(roleId)
        ? current.filter((id) => id !== roleId)
        : [...current, roleId],
    );
  }

  async function createAccount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!employeeId) {
      setError("Select an employee.");
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");
    setTemporaryPassword("");

    try {
      const result = await apiRequest<CreateResult>("/accounts", {
        method: "POST",
        body: JSON.stringify({
          employeeId,
          displayName: displayName.trim(),
          roleIds: selectedRoles,
        }),
      });

      setTemporaryPassword(result.temporaryPassword);
      setTemporaryLoginCode(result.account.loginCode);
      setNotice(result.message);
      resetCreateForm();
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not create the account.",
      );
    } finally {
      setBusy(false);
    }
  }

  function beginRoleEdit(account: Account) {
    setEditingAccount(account);
    setEditingRoleIds(account.roles.filter((assigned) => !roles.find((role) => role.id === assigned.id)?.systemKey).map((role) => role.id));
    setError("");
    setNotice("");
  }

  async function saveRoles() {
    if (!editingAccount) {
      setError("Select an account to edit.");
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");

    try {
      await apiRequest<Account>(`/accounts/${editingAccount.id}/roles`, {
        method: "PATCH",
        body: JSON.stringify({ roleIds: editingRoleIds }),
      });

      setEditingAccount(null);
      setNotice(`Roles updated for ${editingAccount.loginCode}.`);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not update account roles.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function deactivateAccount(account: Account) {
    if (
      !window.confirm(
        `Deactivate ${account.loginCode}${account.displayName ? ` (${account.displayName})` : ""}?\n\nTheir active sessions will be revoked.`,
      )
    ) {
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");

    try {
      await apiRequest<{ success: boolean }>(
        `/accounts/${account.id}/deactivate`,
        { method: "PATCH" },
      );

      setNotice(`Account ${account.loginCode} deactivated.`);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not deactivate account.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function reactivateAccount(account: Account) {
    if (
      !window.confirm(
        `Reactivate ${account.loginCode}${account.displayName ? ` (${account.displayName})` : ""}?`,
      )
    ) {
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");

    try {
      const result = await apiRequest<{ success: boolean; message: string }>(
        `/accounts/${account.id}/reactivate`,
        { method: "PATCH" },
      );

      setNotice(result.message);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not reactivate account.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword(account: Account) {
    if (
      !window.confirm(
        `Generate a new temporary password for ${account.displayName || account.loginCode}? Any existing active sessions will be revoked.`
      )
    ) {
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");

    try {
      const response = await apiRequest<{
        temporaryPassword?: string;
        loginCode?: string;
        message?: string;
      }>(`/accounts/${account.id}/reset-password`, {
        method: "POST",
      });

      if (response.temporaryPassword) {
        setTemporaryPassword(response.temporaryPassword);
        setTemporaryLoginCode(response.loginCode || account.loginCode);
        setNotice(`Temporary password generated for ${account.loginCode}. Share it securely.`);
      }
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not reset password.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleUnlockAccount(account: Account) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");

    try {
      const response = await apiRequest<{ success: boolean; message: string }>(
        `/accounts/${account.id}/unlock`,
        { method: "POST" },
      );
      setNotice(response.message || `Account "${account.loginCode}" unlocked successfully.`);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not unlock account.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function copyTemporaryPassword() {
    try {
      await navigator.clipboard.writeText(
        `Login code: ${temporaryLoginCode}\nTemporary password: ${temporaryPassword}`,
      );
      setCopiedCredentials(true);
      setTimeout(() => setCopiedCredentials(false), 2500);
      setNotice(
        "Login details copied. Store them securely and share privately.",
      );
    } catch {
      setError("Clipboard access failed. Copy the credentials manually.");
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6 text-gray-900 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-700">
              RCXOS / Administration
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight">
              Account management
            </h1>
            <p className="mt-2 text-sm text-gray-500">
              Manage login accounts, role assignments, and access status.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={buttonSecondary}
              onClick={() => void loadData()}
              disabled={loading || busy}
            >
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
              Refresh
            </button>
            <button
              type="button"
              className={buttonPrimary}
              onClick={() => {
                setShowCreate((value) => !value);
                setError("");
              }}
              disabled={busy}
            >
              <UserPlus size={14} />
              {showCreate ? "Cancel" : "Create account"}
            </button>
          </div>
        </div>

        <ErrorBanner message={error} />

        {notice && (
          <div
            role="status"
            className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          >
            {notice}
          </div>
        )}

        {/* Temporary Credentials Modal */}
        {temporaryPassword && (
          <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-xs animate-in fade-in duration-150">
            <div className="w-full max-w-lg rounded-3xl border border-amber-300 bg-amber-50/95 p-6 shadow-2xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200/60 pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-200 text-amber-900 shadow-xs">
                    <KeyRound size={17} />
                  </span>
                  <h2 className="font-bold text-amber-950 text-base">
                    Save temporary login credentials
                  </h2>
                </div>
                {tempTimer !== null && (
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                    <Clock size={13} />
                    <span>Auto-closing in {tempTimer}s</span>
                    <button
                      type="button"
                      className="ml-1 underline hover:text-amber-950"
                      onClick={() => setTempTimer(null)}
                    >
                      Keep
                    </button>
                  </div>
                )}
              </div>
              <p className="text-xs text-amber-900 leading-relaxed">
                This password is shown only once in this dialog. Share it privately with the employee. They will be prompted to change it upon first signing in.
              </p>

              <div className="grid gap-3 sm:grid-cols-2 pt-1">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">Login code</p>
                  <p className="mt-1 select-all break-all rounded-xl border border-amber-200 bg-white p-3 font-mono text-sm font-semibold text-slate-800 shadow-2xs">
                    {temporaryLoginCode}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                    Temporary password
                  </p>
                  <p className="mt-1 select-all break-all rounded-xl border border-amber-200 bg-white p-3 font-mono text-sm font-semibold text-slate-800 shadow-2xs">
                    {temporaryPassword}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-amber-200/60">
                <button
                  type="button"
                  className={buttonPrimary}
                  onClick={() => void copyTemporaryPassword()}
                >
                  {copiedCredentials ? <Check size={14} /> : <Copy size={14} />}
                  {copiedCredentials ? "Copied to clipboard!" : "Copy credentials"}
                </button>
                <button
                  type="button"
                  className={buttonSecondary}
                  onClick={() => {
                    setTemporaryPassword("");
                    setTemporaryLoginCode("");
                  }}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Create Employee Account Modal */}
        {showCreate && (
          <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-xs animate-in fade-in duration-150">
            <div className="my-6 w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white p-6 sm:p-8 shadow-2xl space-y-6">
              <div className="flex items-center justify-between border-b border-gray-100 pb-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-950">Create employee account</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Only eligible employees are shown. A unique login code and temporary password will be generated automatically.
                  </p>
                </div>
                <button
                  type="button"
                  className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 transition"
                  onClick={resetCreateForm}
                  disabled={busy}
                >
                  <X size={18} />
                </button>
              </div>

              <form
                className="space-y-5"
                onSubmit={(event) => void createAccount(event)}
              >
                <div className="grid gap-4 md:grid-cols-2">
                  <label className="block space-y-2">
                    <span className="text-sm font-semibold text-slate-700">Employee *</span>
                    <select
                      className={inputClass}
                      value={employeeId}
                      onChange={(event) => setEmployeeId(event.target.value)}
                      required
                    >
                      <option value="">Select an employee</option>
                      {employees.map((employee) => (
                        <option key={employee.id} value={employee.id}>
                          {employee.employeeCode} — {employee.name}
                          {employee.role ? ` (${employee.role})` : ""}
                        </option>
                      ))}
                    </select>
                    {employees.length === 0 && (
                      <span className="text-xs text-amber-600">
                        No eligible employees without accounts are currently available.
                      </span>
                    )}
                  </label>

                  <label className="block space-y-2">
                    <span className="text-sm font-semibold text-slate-700">
                      Display name{" "}
                      <span className="text-xs font-normal text-slate-400">(optional)</span>
                    </span>
                    <input
                      className={inputClass}
                      value={displayName}
                      onChange={(event) => setDisplayName(event.target.value)}
                      maxLength={150}
                      placeholder="Defaults to employee name"
                    />
                  </label>
                </div>

                <fieldset className="space-y-3">
                  <div className="flex items-center justify-between">
                    <legend className="text-sm font-semibold text-slate-900">Assign roles</legend>
                    {assignableRoles.length > 0 && (
                      <div className="flex items-center gap-2 text-xs">
                        <button
                          type="button"
                          className="font-medium text-blue-700 hover:underline"
                          onClick={() => setSelectedRoles(assignableRoles.map((r) => r.id))}
                        >
                          Select all
                        </button>
                        <span className="text-slate-300">·</span>
                        <button
                          type="button"
                          className="font-medium text-slate-500 hover:text-slate-700"
                          onClick={() => setSelectedRoles([])}
                        >
                          Clear all
                        </button>
                      </div>
                    )}
                  </div>
                  {assignableRoles.length === 0 ? (
                    <p className="text-sm text-gray-500">No assignable roles are available. If you continue without selecting a role, the account will receive the protected Default — No Permissions role.</p>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 max-h-60 overflow-y-auto p-1">
                      {assignableRoles.map((role) => (
                        <label
                          key={role.id}
                          className="flex cursor-pointer items-start gap-3 rounded-xl border border-gray-200 p-3 hover:bg-slate-50 transition"
                        >
                          <input
                            type="checkbox"
                            className="mt-1 accent-blue-700"
                            checked={selectedRoles.includes(role.id)}
                            onChange={() => toggleRole(role.id)}
                          />
                          <span className="min-w-0">
                            <span className="block text-sm font-medium text-slate-900">
                              {role.name}
                            </span>
                            <span className="mt-1 block text-xs text-gray-500 line-clamp-2">
                              {role.description || "No description"}
                            </span>
                            <span className="mt-1.5 block text-[11px] font-medium text-slate-400">
                              {role.permissions.length} permissions
                            </span>
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </fieldset>

                <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                  <button
                    type="button"
                    className={buttonSecondary}
                    onClick={resetCreateForm}
                    disabled={busy}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className={buttonPrimary}
                    disabled={busy || employees.length === 0}
                  >
                    {busy ? "Creating…" : "Create account"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Edit Account Roles Modal */}
        {editingAccount && (
          <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-xs animate-in fade-in duration-150">
            <div className="my-6 w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white p-6 sm:p-8 shadow-2xl space-y-6">
              <div className="flex items-center justify-between border-b border-gray-100 pb-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-950">
                    Edit roles: {editingAccount.loginCode}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Select roles for {editingAccount.displayName || editingAccount.employee?.name || "this account"}.
                  </p>
                </div>
                <button
                  type="button"
                  className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 transition"
                  onClick={() => setEditingAccount(null)}
                  disabled={busy}
                >
                  <X size={18} />
                </button>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900">Available Roles</span>
                {assignableRoles.length > 0 && (
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      className="font-semibold text-blue-700 hover:underline"
                      onClick={() => setEditingRoleIds(assignableRoles.map((r) => r.id))}
                    >
                      Select all
                    </button>
                    <span className="text-slate-300">·</span>
                    <button
                      type="button"
                      className="font-semibold text-slate-500 hover:text-slate-700"
                      onClick={() => setEditingRoleIds([])}
                    >
                      Clear all
                    </button>
                  </div>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 max-h-72 overflow-y-auto p-1">
                {assignableRoles.map((role) => (
                  <label
                    key={role.id}
                    className="flex cursor-pointer items-start gap-3 rounded-xl border border-gray-200 p-3 hover:bg-slate-50 transition"
                  >
                    <input
                      type="checkbox"
                      className="mt-1 accent-blue-700"
                      checked={editingRoleIds.includes(role.id)}
                      onChange={() =>
                        setEditingRoleIds((current) =>
                          current.includes(role.id)
                            ? current.filter((id) => id !== role.id)
                            : [...current, role.id],
                        )
                      }
                    />
                    <span>
                      <span className="block text-sm font-medium text-slate-900">
                        {role.name}
                      </span>
                      <span className="mt-1 text-xs text-gray-500 line-clamp-2">
                        {role.description || "No description"}
                      </span>
                    </span>
                  </label>
                ))}
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  className={buttonSecondary}
                  onClick={() => setEditingAccount(null)}
                  disabled={busy}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className={buttonPrimary}
                  onClick={() => void saveRoles()}
                  disabled={busy}
                >
                  {busy ? "Saving…" : "Save roles"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Collective Actions Floating Bar */}
        {selectedAccountIds.length > 0 && (
          <div className="fixed bottom-6 left-1/2 z-40 -translate-x-1/2 flex items-center gap-3 rounded-2xl border border-slate-700/80 bg-slate-900/95 px-5 py-3 text-white shadow-2xl backdrop-blur-md">
            <span className="text-xs font-bold bg-blue-600 px-2.5 py-1 rounded-full text-white">
              {selectedAccountIds.length} selected
            </span>
            <div className="h-4 w-px bg-slate-700" />
            <button
              type="button"
              className="inline-flex items-center gap-1.5 text-xs font-semibold hover:text-emerald-400 transition"
              onClick={() => void handleBulkActivate()}
              disabled={busy}
            >
              <UserCheck size={14} className="text-emerald-400" />
              Activate
            </button>
            <div className="h-4 w-px bg-slate-700" />
            <button
              type="button"
              className="inline-flex items-center gap-1.5 text-xs font-semibold hover:text-amber-400 transition"
              onClick={() => void handleBulkDeactivate()}
              disabled={busy}
            >
              <UserX size={14} className="text-amber-400" />
              Deactivate
            </button>
            <div className="h-4 w-px bg-slate-700" />
            <button
              type="button"
              className="inline-flex items-center gap-1.5 text-xs font-semibold hover:text-blue-300 transition"
              onClick={handleExportAccountsCsv}
            >
              <Download size={14} />
              Export CSV
            </button>
            <div className="h-4 w-px bg-slate-700" />
            <button
              type="button"
              className="text-xs text-slate-400 hover:text-white transition"
              onClick={() => setSelectedAccountIds([])}
            >
              <X size={14} />
            </button>
          </div>
        )}

        <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-gray-200 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-semibold text-slate-900">Accounts</h2>
              <p className="mt-1 text-xs text-gray-500">
                {filteredAccounts.length} of {accounts.length} accounts
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                className={`${inputClass} sm:w-60`}
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Search login, employee, role…"
                aria-label="Search accounts"
              />

              <select
                className={`${inputClass} sm:w-36`}
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as "ALL" | "ACTIVE" | "INACTIVE");
                  setPage(1);
                }}
                aria-label="Filter by status"
              >
                <option value="ALL">All statuses</option>
                <option value="ACTIVE">Active only</option>
                <option value="INACTIVE">Inactive only</option>
              </select>

              <select
                className={`${inputClass} sm:w-44`}
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by role"
              >
                <option value="ALL">All roles</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </select>

              {(search || statusFilter !== "ALL" || roleFilter !== "ALL") && (
                <button
                  type="button"
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                  onClick={() => {
                    setSearch("");
                    setStatusFilter("ALL");
                    setRoleFilter("ALL");
                    setPage(1);
                  }}
                >
                  Clear filters
                </button>
              )}
            </div>
          </div>

          {loading ? (
            <div className="p-10 text-center text-sm text-gray-500">
              Loading accounts...
            </div>
          ) : filteredAccounts.length === 0 ? (
            <div className="p-10 text-center text-sm text-gray-500">
              No accounts match your search.
            </div>
          ) : (
            <>
              <div className="w-full overflow-x-auto">
              <table className="w-full min-w-[850px] lg:min-w-0 lg:w-full text-left text-sm">
                <thead className="bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500 border-b border-gray-100 select-none">
                  <tr>
                    <th className="w-10 px-3 py-3 text-center">
                      <input
                        type="checkbox"
                        aria-label="Select all accounts"
                        checked={
                          filteredAccounts.length > 0 &&
                          selectedAccountIds.length === filteredAccounts.length
                        }
                        onChange={handleToggleSelectAllAccounts}
                        className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                      />
                    </th>
                    <th className="px-3.5 py-3 font-semibold">Account</th>
                    <th className="px-3.5 py-3 font-semibold">Employee</th>
                    <th className="px-3.5 py-3 font-semibold">Roles</th>
                    <th className="px-3.5 py-3 font-semibold">Status</th>
                    <th className="px-3.5 py-3 font-semibold">Last login</th>
                    <th className="px-3.5 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {paginatedAccounts.map((account) => {
                    const isSystemAdmin = account.loginCode === "RCX00000";
                    const isSelected = selectedAccountIds.includes(account.id);

                    return (
                      <tr
                        key={account.id}
                        className={`align-top hover:bg-slate-50/80 transition ${
                          isSelected ? "bg-blue-50/40" : ""
                        }`}
                      >
                        <td
                          className="w-10 px-3 py-3.5 text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            aria-label={`Select ${account.loginCode}`}
                            checked={isSelected}
                            onChange={() => handleToggleSelectAccount(account.id)}
                            className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                          />
                        </td>
                        <td className="px-3.5 py-3.5">
                          <button
                            type="button"
                            className="font-mono font-semibold text-blue-700 hover:underline"
                            onClick={() => setDetailAccount(account)}
                          >
                            {account.loginCode}
                          </button>
                          <p className="mt-0.5 text-xs text-gray-500 line-clamp-1">
                            {account.displayName || "—"}
                          </p>
                          {account.mustChangePassword && (
                            <span className="mt-1.5 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                              Password change required
                            </span>
                          )}
                        </td>
                        <td className="px-3.5 py-3.5">
                          <div className="flex items-center gap-2.5">
                            <div className="relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-xs font-bold text-white shadow-xs ring-1 ring-slate-200/60">
                              {account.employeeId ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={`/api/employees/${account.employeeId}/files/current-photo`}
                                  alt=""
                                  loading="lazy"
                                  className="absolute inset-0 h-full w-full object-cover z-10"
                                  onError={(e) => {
                                    e.currentTarget.style.display = "none";
                                  }}
                                />
                              ) : null}
                              <span className="select-none text-[11px] font-bold text-white">
                                {(account.employee?.name || account.displayName || account.loginCode).slice(0, 2).toUpperCase()}
                              </span>
                            </div>
                            <div className="min-w-0">
                              <button
                                type="button"
                                className="text-left font-medium text-slate-900 hover:text-blue-700 line-clamp-1"
                                onClick={() => setDetailAccount(account)}
                              >
                                {account.employee?.name || "System account"}
                              </button>
                              {account.employeeCode && (
                                <p className="mt-0.5 font-mono text-xs text-gray-500">
                                  {account.employeeCode}
                                </p>
                              )}
                              {account.employee?.officialEmail && (
                                <p className="mt-0.5 text-xs text-gray-400 truncate max-w-[180px]">
                                  {account.employee.officialEmail}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-3.5 py-3.5">
                          <div className="flex flex-wrap gap-1">
                            {account.roles.map((role) => (
                              <span
                                key={role.id}
                                className="rounded-full bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-800"
                              >
                                {role.name}
                              </span>
                            ))}
                            {account.roles.length === 0 && (
                              <span className="text-xs text-gray-400">No roles</span>
                            )}
                          </div>
                        </td>
                        <td className="px-3.5 py-3.5 whitespace-nowrap">
                          {account.isLocked ? (
                            <span className="inline-flex rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-800">
                              Locked
                            </span>
                          ) : (
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                account.isActive
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-gray-100 text-gray-600"
                              }`}
                            >
                              {account.isActive ? "Active" : "Inactive"}
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3.5 text-xs text-slate-500">
                          <span title={displayDateTime(account.lastLoginAt)}>
                            {relativeTime(account.lastLoginAt)}
                          </span>
                        </td>
                        <td className="px-3.5 py-3.5 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            {account.isLocked && (
                              <button
                                type="button"
                                className="rounded-lg px-2.5 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 transition disabled:opacity-40"
                                disabled={busy}
                                onClick={() => void handleUnlockAccount(account)}
                                title="Unlock locked account"
                              >
                                Unlock
                              </button>
                            )}
                            <button
                              type="button"
                              className="rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
                              onClick={() => setDetailAccount(account)}
                            >
                              View
                            </button>
                            <button
                              type="button"
                              className="rounded-lg px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50 transition disabled:opacity-40"
                              disabled={
                                busy || isSystemAdmin || !account.isActive
                              }
                              onClick={() => beginRoleEdit(account)}
                            >
                              Roles
                            </button>
                            <button
                              type="button"
                              className="rounded-lg px-2.5 py-1 text-xs font-semibold text-amber-700 hover:bg-amber-50 transition disabled:opacity-40"
                              disabled={
                                busy || isSystemAdmin || !account.isActive
                              }
                              onClick={() => void resetPassword(account)}
                              title="Reset Password"
                            >
                              Reset
                            </button>
                            {account.isActive ? (
                              <button
                                type="button"
                                className="rounded-lg px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 transition disabled:opacity-40"
                                disabled={busy || isSystemAdmin}
                                onClick={() => void deactivateAccount(account)}
                              >
                                Deactivate
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="rounded-lg px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 transition disabled:opacity-40"
                                disabled={busy || isSystemAdmin}
                                onClick={() => void reactivateAccount(account)}
                              >
                                Reactivate
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination & Records Per Page */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-gray-100 bg-slate-50/60 px-5 py-3 text-xs text-slate-500">
              <div className="flex flex-wrap items-center gap-3">
                <span>
                  {filteredAccounts.length > 0
                    ? `Showing ${(page - 1) * pageSize + 1}–${Math.min(
                        page * pageSize,
                        filteredAccounts.length,
                      )} of ${filteredAccounts.length} accounts`
                    : "No accounts found"}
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
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                    <option value={1000}>All</option>
                  </select>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  Previous
                </button>
                <span className="font-medium text-slate-700 px-2">
                  Page {page} of {Math.max(Math.ceil(filteredAccounts.length / pageSize), 1)}
                </span>
                <button
                  type="button"
                  disabled={page >= Math.ceil(filteredAccounts.length / pageSize)}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
        </section>

        <RecordDetailDrawer
          open={detailAccount !== null}
          onClose={() => setDetailAccount(null)}
          title={detailAccount?.loginCode ?? "Account"}
          subtitle={detailAccount?.displayName ?? detailAccount?.employee?.name ?? "Account details"}
          recordType="UserAccount"
          recordId={detailAccount?.id ?? ""}
          employeeId={detailAccount?.employeeId}
          fields={detailAccount ? [
            { label: "Login code", value: <span className="font-mono">{detailAccount.loginCode}</span> },
            { label: "Display name", value: detailAccount.displayName || "—" },
            { label: "Status", value: detailAccount.isLocked ? <span className="font-semibold text-rose-700">Locked (Exceeded failed login attempts)</span> : detailAccount.isActive ? "Active" : "Inactive" },
            { label: "Employee", value: detailAccount.employee?.name || "Standalone system account" },
            { label: "Employee code", value: detailAccount.employeeCode || "—" },
            { label: "Employee role", value: detailAccount.employee?.role || "—" },
            { label: "Official email", value: detailAccount.employee?.officialEmail || "—" },
            { label: "Assigned roles", value: detailAccount.roles.map((role) => role.name).join(", ") || "Default — No Permissions" },
            { label: "Password change required", value: detailAccount.mustChangePassword ? "Yes" : "No" },
            { label: "Created", value: displayDateTime(detailAccount.createdAt) },
            { label: "Last login", value: displayDateTime(detailAccount.lastLoginAt) },
            { label: "Account ID", value: <span className="font-mono text-xs">{detailAccount.id}</span> },
          ] : []}
          actions={detailAccount ? <>
            {detailAccount.isLocked && (
              <button
                type="button"
                className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 transition"
                disabled={busy}
                onClick={() => {
                  const acc = detailAccount;
                  setDetailAccount(null);
                  void handleUnlockAccount(acc);
                }}
              >
                Unlock Account
              </button>
            )}
            <button type="button" className={buttonSecondary} disabled={busy || detailAccount.loginCode === "RCX00000" || !detailAccount.isActive} onClick={() => { beginRoleEdit(detailAccount); setDetailAccount(null); }}>Edit roles</button>
            {detailAccount.isActive ? <button type="button" className={buttonSecondary} disabled={busy || detailAccount.loginCode === "RCX00000"} onClick={() => { setDetailAccount(null); void deactivateAccount(detailAccount); }}>Deactivate</button> : <button type="button" className={buttonSecondary} disabled={busy || detailAccount.loginCode === "RCX00000"} onClick={() => { setDetailAccount(null); void reactivateAccount(detailAccount); }}>Reactivate</button>}
          </> : null}
        />

        <p className="text-xs leading-5 text-gray-500">
          Account permissions are enforced by the API. This page does not create
          or edit roles; role administration will be a separate step.
        </p>
      </div>
    </main>
  );
}

export default function AccountsPage() {
  return (
    <AuthGate>
      <AccountManagement />
    </AuthGate>
  );
}
