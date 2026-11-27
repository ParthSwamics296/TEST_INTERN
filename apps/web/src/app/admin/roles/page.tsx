"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import AuthGate from "../../auth-gate";
import RecordDetailDrawer from "../../record-detail-drawer";
import {
  inputClass,
  buttonPrimary,
  buttonSecondary,
  buttonDanger,
  apiRequest,
} from "@/lib/ui";
import {
  ShieldCheck,
  Search,
  CheckSquare,
  Square,
  Lock,
  Plus,
  RefreshCw,
  Edit3,
  Trash2,
  X,
  Download,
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

type Permission = {
  id: string;
  key: string;
  description: string | null;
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

function RoleManagement() {
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [protectionFilter, setProtectionFilter] = useState<"ALL" | "CUSTOM" | "PROTECTED">("ALL");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [detailRole, setDetailRole] = useState<Role | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newPermissions, setNewPermissions] = useState<string[]>([]);

  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [editingName, setEditingName] = useState("");
  const [editingDescription, setEditingDescription] = useState("");
  const [editingPermissions, setEditingPermissions] = useState<string[]>([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [roleData, permissionData] = await Promise.all([
        apiRequest<Role[]>("/accounts/roles"),
        apiRequest<Permission[]>("/accounts/permissions"),
      ]);

      setRoles(roleData);
      setPermissions(permissionData);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load role data.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const permissionGroups = useMemo(() => {
    const groups = new Map<string, Permission[]>();

    // De-duplicate if both apps.expenses.self and expenses.self exist in DB
    const hasAppsSelf = permissions.some((p) => p.key === "apps.expenses.self");
    const activePerms = permissions.filter(
      (p) => !(p.key === "expenses.self" && hasAppsSelf),
    );

    for (const permission of activePerms) {
      let groupName = "Other";

      if (
        permission.key === "apps.expenses.self" ||
        permission.key === "expenses.self" ||
        permission.key.startsWith("apps.expenses")
      ) {
        groupName = "Apps";
      } else if (permission.key.startsWith("expenses.")) {
        groupName = "Finance: Expense Register";
      } else {
        const prefix = permission.key.split(".")[0] ?? "other";
        groupName =
          prefix === "employee"
            ? "Employee management"
            : prefix === "account"
              ? "Account management"
              : prefix === "role"
                ? "Role management"
                : prefix === "auth"
                  ? "Authentication and sessions"
                  : prefix === "audit"
                    ? "Audit"
                    : prefix === "leads"
                      ? "Leads & CRM"
                      : prefix === "projects"
                        ? "Operations: Projects"
                        : prefix === "clients"
                          ? "Operations: Clients"
                          : prefix === "custom_options"
                            ? "Custom Enums"
                            : prefix.charAt(0).toUpperCase() + prefix.slice(1);
      }

      const existing = groups.get(groupName) ?? [];
      existing.push(permission);
      groups.set(groupName, existing);
    }

    return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [permissions]);

  const filteredRoles = roles.filter((role) => {
    if (protectionFilter === "CUSTOM" && (role.isProtected || role.systemKey)) return false;
    if (protectionFilter === "PROTECTED" && !role.isProtected && !role.systemKey) return false;

    const query = search.trim().toLowerCase();
    if (!query) return true;

    return [role.name, role.description, ...role.permissions]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(query));
  });

  const paginatedRoles = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredRoles.slice(start, start + pageSize);
  }, [filteredRoles, page, pageSize]);

  function togglePermission(
    key: string,
    selected: string[],
    setSelected: (value: string[]) => void,
  ) {
    setSelected(
      selected.includes(key)
        ? selected.filter((item) => item !== key)
        : [...selected, key],
    );
  }

  function toggleGroupPermissions(
    keys: string[],
    selected: string[],
    setSelected: (value: string[]) => void,
  ) {
    const allSelected = keys.every((k) => selected.includes(k));
    if (allSelected) {
      setSelected(selected.filter((item) => !keys.includes(item)));
    } else {
      const merged = Array.from(new Set([...selected, ...keys]));
      setSelected(merged);
    }
  }

  function resetCreateForm() {
    setNewName("");
    setNewDescription("");
    setNewPermissions([]);
    setShowCreate(false);
  }

  async function createRole(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const name = newName.trim();

    if (name.length < 2) {
      setError("Role name must contain at least two characters.");
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");

    try {
      const created = await apiRequest<Role>("/accounts/roles", {
        method: "POST",
        body: JSON.stringify({
          name,
          description: newDescription.trim() || null,
          permissionKeys: newPermissions,
        }),
      });

      resetCreateForm();
      setNotice(`Role "${created.name}" created successfully.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create role.");
    } finally {
      setBusy(false);
    }
  }

  function beginEdit(role: Role) {
    if (role.systemKey || role.canEdit === false) return;
    setEditingRole(role);
    setEditingName(role.name);
    setEditingDescription(role.description ?? "");
    setEditingPermissions([...role.permissions]);
    setShowCreate(false);
    setError("");
    setNotice("");
  }

  function cancelEdit() {
    setEditingRole(null);
    setEditingName("");
    setEditingDescription("");
    setEditingPermissions([]);
  }

  async function saveRole(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingRole || busy) return;

    const name = editingName.trim();

    if (name.length < 2) {
      setError("Role name must contain at least two characters.");
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");

    try {
      const original = editingRole;
      const metadataChanged =
        name !== original.name ||
        (editingDescription.trim() || "") !== (original.description ?? "");

      const permissionsChanged =
        editingPermissions.length !== original.permissions.length ||
        !editingPermissions.every((key) => original.permissions.includes(key));

      if (metadataChanged) {
        await apiRequest<Role>(`/accounts/roles/${original.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            name,
            description: editingDescription.trim() || null,
          }),
        });
      }

      if (permissionsChanged) {
        await apiRequest<{ success: boolean }>(
          `/accounts/roles/${original.id}/permissions`,
          {
            method: "PATCH",
            body: JSON.stringify({
              permissionKeys: editingPermissions,
            }),
          },
        );
      }

      cancelEdit();
      setNotice(`Role "${name}" saved successfully.`);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save role changes.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function deleteRole(role: Role) {
    if (role.systemKey || role.canDelete !== true || busy) return;
    if (!window.confirm(`Delete role "${role.name}"? This cannot be undone.`)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await apiRequest<void>(`/accounts/roles/${role.id}`, { method: "DELETE" });
      setDetailRole(null);
      setNotice(`Role "${role.name}" deleted.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete role.");
    } finally {
      setBusy(false);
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
              Roles &amp; permissions
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-gray-500">
              Define access levels and choose which operations each role can
              perform. Permissions are enforced by the API.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={buttonSecondary}
              onClick={() => void loadData()}
              disabled={loading || busy}
            >
              Refresh
            </button>
            <button
              type="button"
              className={buttonPrimary}
              onClick={() => {
                setShowCreate((value) => !value);
                cancelEdit();
                setError("");
                setNotice("");
              }}
              disabled={busy}
            >
              {showCreate ? "Cancel" : "Create role"}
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

        {/* Create Role Modal */}
        {showCreate && (
          <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-xs">
            <div className="my-6 w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white p-6 sm:p-8 shadow-2xl space-y-6">
              <div className="flex items-center justify-between border-b border-gray-100 pb-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-950">Create new role</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Choose a clear role name and grant only the permissions it needs.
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

              <form className="space-y-5" onSubmit={createRole}>
                <div className="grid gap-4 md:grid-cols-2">
                  <label className="block space-y-2">
                    <span className="text-sm font-semibold text-slate-700">Role name *</span>
                    <input
                      className={inputClass}
                      value={newName}
                      onChange={(event) => setNewName(event.target.value)}
                      maxLength={80}
                      minLength={2}
                      required
                      placeholder="e.g. HR Executive"
                      disabled={busy}
                    />
                  </label>

                  <label className="block space-y-2">
                    <span className="text-sm font-semibold text-slate-700">
                      Description <span className="text-gray-400 font-normal">(optional)</span>
                    </span>
                    <input
                      className={inputClass}
                      value={newDescription}
                      onChange={(event) => setNewDescription(event.target.value)}
                      maxLength={255}
                      placeholder="What this role is allowed to do"
                      disabled={busy}
                    />
                  </label>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-slate-800 mb-2">Configure Permissions</h3>
                  <PermissionSelector
                    groups={permissionGroups}
                    selected={newPermissions}
                    onToggle={(key) =>
                      togglePermission(key, newPermissions, setNewPermissions)
                    }
                    onToggleGroup={(keys) =>
                      toggleGroupPermissions(keys, newPermissions, setNewPermissions)
                    }
                    disabled={busy}
                  />
                </div>

                <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                  <button
                    type="button"
                    className={buttonSecondary}
                    onClick={resetCreateForm}
                    disabled={busy}
                  >
                    Cancel
                  </button>
                  <button type="submit" className={buttonPrimary} disabled={busy}>
                    {busy ? "Creating…" : "Create role"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Edit Role Modal */}
        {editingRole && (
          <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-xs">
            <div className="my-6 w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white p-6 sm:p-8 shadow-2xl space-y-6">
              <div className="flex items-center justify-between border-b border-gray-100 pb-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-950">
                    Edit role: {editingRole.name}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Changes to permissions affect every account assigned to this role.
                  </p>
                </div>
                <button
                  type="button"
                  className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 transition"
                  onClick={cancelEdit}
                  disabled={busy}
                >
                  <X size={18} />
                </button>
              </div>

              <form className="space-y-5" onSubmit={saveRole}>
                <div className="grid gap-4 md:grid-cols-2">
                  <label className="block space-y-2">
                    <span className="text-sm font-semibold text-slate-700">Role name *</span>
                    <input
                      className={inputClass}
                      value={editingName}
                      onChange={(event) => setEditingName(event.target.value)}
                      maxLength={80}
                      minLength={2}
                      required
                      disabled={busy}
                    />
                  </label>

                  <label className="block space-y-2">
                    <span className="text-sm font-semibold text-slate-700">Description</span>
                    <input
                      className={inputClass}
                      value={editingDescription}
                      onChange={(event) =>
                        setEditingDescription(event.target.value)
                      }
                      maxLength={255}
                      disabled={busy}
                    />
                  </label>
                </div>

                {editingRole.name === "Administrator" && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                    This role is assigned to the system administrator. The API
                    protects essential administration permissions. Review
                    permission changes carefully.
                  </div>
                )}

                <div>
                  <h3 className="text-sm font-semibold text-slate-800 mb-2">Configure Permissions</h3>
                  <PermissionSelector
                    groups={permissionGroups}
                    selected={editingPermissions}
                    onToggle={(key) =>
                      togglePermission(
                        key,
                        editingPermissions,
                        setEditingPermissions,
                      )
                    }
                    onToggleGroup={(keys) =>
                      toggleGroupPermissions(
                        keys,
                        editingPermissions,
                        setEditingPermissions,
                      )
                    }
                    disabled={busy}
                  />
                </div>

                <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                  <button
                    type="button"
                    className={buttonSecondary}
                    onClick={cancelEdit}
                    disabled={busy}
                  >
                    Cancel
                  </button>
                  <button type="submit" className={buttonPrimary} disabled={busy}>
                    {busy ? "Saving…" : "Save changes"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-gray-200 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-semibold text-slate-900">Configured roles</h2>
              <p className="mt-1 text-xs text-gray-500">
                {filteredRoles.length} of {roles.length} roles
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                className={`${inputClass} sm:w-64`}
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Search roles or permissions…"
                aria-label="Search roles"
              />

              <select
                className={`${inputClass} sm:w-44`}
                value={protectionFilter}
                onChange={(e) => {
                  setProtectionFilter(e.target.value as "ALL" | "CUSTOM" | "PROTECTED");
                  setPage(1);
                }}
                aria-label="Filter by role type"
              >
                <option value="ALL">All role types</option>
                <option value="CUSTOM">Editable roles</option>
                <option value="PROTECTED">Protected system</option>
              </select>

              {(search || protectionFilter !== "ALL") && (
                <button
                  type="button"
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                  onClick={() => {
                    setSearch("");
                    setProtectionFilter("ALL");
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
              Loading roles…
            </div>
          ) : filteredRoles.length === 0 ? (
            <div className="p-10 text-center text-sm text-gray-500">
              No roles match your search.
            </div>
          ) : (
            <>
              <div className="divide-y divide-gray-100">
              {paginatedRoles.map((role) => (
                <article
                  key={role.id}
                  className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:justify-between sm:p-5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold">
                        <button
                          type="button"
                          className="text-left font-semibold hover:text-blue-700"
                          onClick={() => setDetailRole(role)}
                        >
                          {role.name}
                        </button>
                      </h3>
                      {role.isProtected || role.systemKey ? (
                        <span className="rounded-full bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800">
                          Protected · {role.systemKey === "SYSTEM_ADMIN" ? "RCX00000 only" : role.systemKey === "DEFAULT" ? "No permissions fallback" : "System role"}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-sm text-gray-500">
                      {role.description || "No description"}
                    </p>
                    <p className="mt-2 text-xs font-medium text-gray-500">
                      {role.permissions.length} permissions
                    </p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {role.permissions.map((key) => (
                        <span
                          key={key}
                          className="rounded-lg bg-slate-100 px-2 py-1 font-mono text-xs text-slate-700"
                        >
                          {key}
                        </span>
                      ))}
                      {role.permissions.length === 0 && (
                        <span className="text-xs text-gray-400">
                          No permissions assigned
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                    <span className="text-xs text-gray-500">{role.assignedAccountCount ?? 0} assigned account(s)</span>
                    <button type="button" className={buttonSecondary} onClick={() => setDetailRole(role)}>
                      View details
                    </button>
                    <button type="button" className={buttonSecondary} onClick={() => beginEdit(role)} disabled={busy || role.canEdit === false || Boolean(role.systemKey)}>
                      Edit role
                    </button>
                    {role.canDelete === true && !role.systemKey ? <button type="button" className="inline-flex items-center justify-center rounded-xl border border-red-200 bg-white px-4 py-2.5 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50" onClick={() => void deleteRole(role)} disabled={busy}>Delete</button> : null}
                  </div>
                </article>
              ))}
            </div>

            {/* Pagination & Records Per Page */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-gray-100 bg-slate-50/60 px-5 py-3 text-xs text-slate-500">
              <div className="flex flex-wrap items-center gap-3">
                <span>
                  {filteredRoles.length > 0
                    ? `Showing ${(page - 1) * pageSize + 1}–${Math.min(
                        page * pageSize,
                        filteredRoles.length,
                      )} of ${filteredRoles.length} roles`
                    : "No roles found"}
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
                  Page {page} of {Math.max(Math.ceil(filteredRoles.length / pageSize), 1)}
                </span>
                <button
                  type="button"
                  disabled={page >= Math.ceil(filteredRoles.length / pageSize)}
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
          open={detailRole !== null}
          onClose={() => setDetailRole(null)}
          title={detailRole?.name ?? "Role"}
          subtitle={detailRole?.description ?? "Role details"}
          recordType="Role"
          recordId={detailRole?.id ?? ""}
          fields={detailRole ? [
            { label: "Role name", value: detailRole.name },
            { label: "Description", value: detailRole.description || "—" },
            { label: "Protection", value: detailRole.systemKey ? `Protected (${detailRole.systemKey})` : "Editable role" },
            { label: "Assigned accounts", value: detailRole.assignedAccountCount ?? 0 },
            { label: "Can edit", value: detailRole.canEdit === false ? "No" : "Yes" },
            { label: "Can delete", value: detailRole.canDelete ? "Yes" : "No — protected or assigned" },
            { label: "Permission count", value: detailRole.permissions.length },
            { label: "Permissions", value: detailRole.permissions.length ? <div className="flex flex-wrap gap-1.5">{detailRole.permissions.map((key) => <span key={key} className="rounded-md bg-slate-100 px-2 py-1 font-mono text-xs">{key}</span>)}</div> : "No permissions assigned" },
            { label: "Role ID", value: <span className="font-mono text-xs">{detailRole.id}</span> },
          ] : []}
          actions={detailRole ? <>
            <button type="button" className={buttonSecondary} disabled={busy || detailRole.canEdit === false || Boolean(detailRole.systemKey)} onClick={() => { beginEdit(detailRole); setDetailRole(null); }}>Edit role</button>
            {detailRole.canDelete === true && !detailRole.systemKey ? <button type="button" className="inline-flex items-center justify-center rounded-xl border border-red-200 bg-white px-4 py-2.5 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50" disabled={busy} onClick={() => void deleteRole(detailRole)}>Delete role</button> : null}
          </> : null}
        />

        <p className="text-xs leading-5 text-gray-500">
          Role changes are saved to the database. The API remains responsible
          for enforcing permissions on protected operations. The bootstrap
          account RCX00000 remains protected by backend rules.
        </p>
      </div>
    </main>
  );
}

function PermissionSelector({
  groups,
  selected,
  onToggle,
  onToggleGroup,
  disabled,
}: {
  groups: [string, Permission[]][];
  selected: string[];
  onToggle: (key: string) => void;
  onToggleGroup?: (keys: string[]) => void;
  disabled: boolean;
}) {
  const [filter, setFilter] = useState("");

  const filteredGroups = useMemo(() => {
    const query = filter.trim().toLowerCase();
    if (!query) return groups;
    return groups
      .map(([groupName, permissions]) => {
        const matching = permissions.filter(
          (p) =>
            p.key.toLowerCase().includes(query) ||
            p.description?.toLowerCase().includes(query),
        );
        return [groupName, matching] as [string, Permission[]];
      })
      .filter(([, permissions]) => permissions.length > 0);
  }, [groups, filter]);

  return (
    <fieldset className="space-y-4" disabled={disabled}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <legend className="text-sm font-semibold text-slate-900">
          Permissions ({selected.length} selected)
        </legend>
        <div className="relative w-full sm:w-64">
          <input
            type="text"
            placeholder="Search permissions…"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
          />
          <Search
            size={13}
            className="pointer-events-none absolute left-2.5 top-2.5 text-slate-400"
          />
        </div>
      </div>

      {filteredGroups.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
          {filter
            ? `No permissions match "${filter}".`
            : "No permissions are available in the catalogue."}
        </p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {filteredGroups.map(([groupName, groupPermissions]) => {
            const allInGroupSelected =
              groupPermissions.length > 0 &&
              groupPermissions.every((p) => selected.includes(p.key));

            return (
              <section
                key={groupName}
                className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm"
              >
                <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <h3 className="text-sm font-semibold text-slate-900">
                    {groupName}
                  </h3>
                  {onToggleGroup && groupPermissions.length > 0 && (
                    <button
                      type="button"
                      className="text-xs font-semibold text-blue-700 hover:text-blue-900 hover:underline"
                      onClick={() =>
                        onToggleGroup(groupPermissions.map((p) => p.key))
                      }
                    >
                      {allInGroupSelected
                        ? "Deselect group"
                        : "Select all in group"}
                    </button>
                  )}
                </div>

                <div className="space-y-3">
                  {groupPermissions.map((permission) => (
                    <label
                      key={permission.key}
                      className="flex cursor-pointer items-start gap-3 rounded-xl p-1.5 transition hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        className="mt-1 accent-blue-700"
                        checked={selected.includes(permission.key)}
                        onChange={() => onToggle(permission.key)}
                      />
                      <span className="min-w-0">
                        <span className="block break-all font-mono text-xs font-semibold text-slate-900">
                          {permission.key}
                        </span>
                        <span className="mt-0.5 block text-xs text-slate-500">
                          {permission.description || "No description provided"}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </fieldset>
  );
}

export default function RolesPage() {
  return (
    <AuthGate>
      <RoleManagement />
    </AuthGate>
  );
}
