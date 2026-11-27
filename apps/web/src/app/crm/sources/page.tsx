"use client";

import { useCallback, useEffect, useState } from "react";
import AuthGate from "../../auth-gate";
import ConfirmModal from "@/components/confirm-modal";
import {
  apiRequest,
  buttonDanger,
  buttonGhost,
  buttonPrimary,
  buttonSecondary,
  displayDate,
  inputClass,
  labelClass,
} from "@/lib/ui";
import {
  Archive,
  Layers,
  Pencil,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from "lucide-react";

type LeadSource = {
  id: string;
  code: string;
  name: string;
  type: string;
  platform: string;
  externalId: string | null;
  description: string | null;
  status: "ACTIVE" | "PAUSED" | "ARCHIVED";
  startsAt: string | null;
  endsAt: string | null;
  createdAt: string;
  deletedAt?: string | null;
  leadsCount: number;
};

const SOURCE_TYPES = [
  "CAMPAIGN",
  "OUTREACH",
  "REFERRAL",
  "WEBSITE",
  "INBOUND",
  "WHATSAPP",
  "OTHER",
];

const PLATFORMS = [
  "META",
  "GOOGLE",
  "MANUAL",
  "WEBSITE",
  "PHONE",
  "WHATSAPP",
  "OTHER",
];

export default function SourcesPage() {
  const [sources, setSources] = useState<LeadSource[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [platformFilter, setPlatformFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [counts, setCounts] = useState({ total: 0, active: 0, paused: 0, archived: 0 });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [restoreBusyId, setRestoreBusyId] = useState<string | null>(null);

  // Modal: Create / Edit
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSource, setEditingSource] = useState<LeadSource | null>(null);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const [formData, setFormData] = useState({
    code: "",
    name: "",
    type: "CAMPAIGN",
    platform: "META",
    externalId: "",
    status: "ACTIVE" as "ACTIVE" | "PAUSED" | "ARCHIVED",
    startsAt: "",
    endsAt: "",
    description: "",
  });

  // Archive Confirm
  const [archiveModal, setArchiveModal] = useState<{ open: boolean; id: string; name: string }>({
    open: false,
    id: "",
    name: "",
  });
  const [archiveBusy, setArchiveBusy] = useState(false);

  const fetchSources = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.append("search", search.trim());
      if (typeFilter) params.append("type", typeFilter);
      if (platformFilter) params.append("platform", platformFilter);
      if (statusFilter === "ARCHIVED") {
        params.append("archivedOnly", "true");
      } else if (statusFilter) {
        params.append("status", statusFilter);
      }
      params.append("page", String(page));
      params.append("limit", String(pageSize));

      const res = await apiRequest<{
        items?: LeadSource[];
        data?: LeadSource[];
        total?: number;
        totalPages?: number;
        counts?: { total: number; active: number; paused: number; archived: number };
      }>(`/crm/sources?${params.toString()}`);
      setSources(res.items || res.data || []);
      setTotal(res.total || 0);
      setTotalPages(res.totalPages || 1);
      if (res.counts) setCounts(res.counts);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load lead sources.");
    } finally {
      setLoading(false);
    }
  }, [search, typeFilter, platformFilter, statusFilter, page, pageSize]);

  useEffect(() => {
    void fetchSources();
  }, [fetchSources]);

  const handleOpenCreate = () => {
    setEditingSource(null);
    setFormData({
      code: "",
      name: "",
      type: "CAMPAIGN",
      platform: "META",
      externalId: "",
      status: "ACTIVE",
      startsAt: "",
      endsAt: "",
      description: "",
    });
    setFormError("");
    setIsModalOpen(true);
  };

  const handleOpenEdit = (source: LeadSource) => {
    setEditingSource(source);
    setFormData({
      code: source.code,
      name: source.name,
      type: source.type,
      platform: source.platform,
      externalId: source.externalId || "",
      status: source.status,
      startsAt: source.startsAt ? source.startsAt.split("T")[0] : "",
      endsAt: source.endsAt ? source.endsAt.split("T")[0] : "",
      description: source.description || "",
    });
    setFormError("");
    setIsModalOpen(true);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormSubmitting(true);
    setFormError("");
    try {
      if (!editingSource) {
        await apiRequest("/crm/sources", {
          method: "POST",
          body: JSON.stringify({
            code: formData.code.trim().toLowerCase(),
            name: formData.name.trim(),
            type: formData.type,
            platform: formData.platform,
            externalId: formData.externalId.trim() || undefined,
            status: formData.status,
            startsAt: formData.startsAt || undefined,
            endsAt: formData.endsAt || undefined,
            description: formData.description.trim() || undefined,
          }),
        });
      } else {
        await apiRequest(`/crm/sources/${editingSource.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            name: formData.name.trim(),
            type: formData.type,
            platform: formData.platform,
            externalId: formData.externalId.trim() || null,
            status: formData.status,
            startsAt: formData.startsAt ? new Date(formData.startsAt).toISOString() : null,
            endsAt: formData.endsAt ? new Date(formData.endsAt).toISOString() : null,
            description: formData.description.trim() || null,
          }),
        });
      }

      setIsModalOpen(false);
      await fetchSources();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : "Failed to save lead source.");
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleArchiveConfirm = async () => {
    setArchiveBusy(true);
    try {
      await apiRequest(`/crm/sources/${archiveModal.id}`, { method: "DELETE" });
      setArchiveModal({ open: false, id: "", name: "" });
      await fetchSources();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to archive source.");
    } finally {
      setArchiveBusy(false);
    }
  };

  const handleRestoreSource = async (src: LeadSource) => {
    setRestoreBusyId(src.id);
    try {
      await apiRequest(`/crm/sources/${src.id}/restore`, { method: "POST" });
      await fetchSources();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to restore source.");
    } finally {
      setRestoreBusyId(null);
    }
  };

  return (
    <AuthGate>
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Lead Sources & Campaigns
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Track marketing campaigns, external ad platforms, referrals, and inbound lead channels.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void fetchSources()}
              className={buttonSecondary}
              title="Refresh"
            >
              <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            </button>
            <button
              type="button"
              onClick={handleOpenCreate}
              className={buttonPrimary}
            >
              <Plus size={16} />
              Add Source / Campaign
            </button>
          </div>
        </div>

        {/* Metric / Status Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
          <div
            onClick={() => setStatusFilter("")}
            className={`rounded-2xl border p-4 shadow-xs cursor-pointer transition ${
              statusFilter === "" ? "border-blue-600 bg-blue-50/40 ring-1 ring-blue-600/30" : "border-slate-200 bg-white hover:border-slate-300"
            }`}
          >
            <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Sources</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">{counts.total}</div>
          </div>
          <div
            onClick={() => setStatusFilter("ACTIVE")}
            className={`rounded-2xl border p-4 shadow-xs cursor-pointer transition ${
              statusFilter === "ACTIVE" ? "border-emerald-600 bg-emerald-50/40 ring-1 ring-emerald-600/30" : "border-slate-200 bg-white hover:border-slate-300"
            }`}
          >
            <div className="text-xs font-semibold text-emerald-600 uppercase tracking-wider">Active</div>
            <div className="text-2xl font-bold text-emerald-700 mt-1">{counts.active}</div>
          </div>
          <div
            onClick={() => setStatusFilter("PAUSED")}
            className={`rounded-2xl border p-4 shadow-xs cursor-pointer transition ${
              statusFilter === "PAUSED" ? "border-amber-600 bg-amber-50/40 ring-1 ring-amber-600/30" : "border-slate-200 bg-white hover:border-slate-300"
            }`}
          >
            <div className="text-xs font-semibold text-amber-600 uppercase tracking-wider">Paused</div>
            <div className="text-2xl font-bold text-amber-700 mt-1">{counts.paused}</div>
          </div>
          <div
            onClick={() => setStatusFilter("ARCHIVED")}
            className={`rounded-2xl border p-4 shadow-xs cursor-pointer transition ${
              statusFilter === "ARCHIVED" ? "border-rose-600 bg-rose-50/40 ring-1 ring-rose-600/30" : "border-slate-200 bg-white hover:border-slate-300"
            }`}
          >
            <div className="text-xs font-semibold text-rose-600 uppercase tracking-wider">Archived</div>
            <div className="text-2xl font-bold text-rose-700 mt-1">{counts.archived}</div>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="relative">
              <Search
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                placeholder="Search name or code…"
                className={`${inputClass} pl-10`}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              className={inputClass}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All Statuses ({counts.total || 0})</option>
              <option value="ACTIVE">Active ({counts.active || 0})</option>
              <option value="PAUSED">Paused ({counts.paused || 0})</option>
              <option value="ARCHIVED">📦 Archived Sources ({counts.archived || 0})</option>
            </select>

            <select
              className={inputClass}
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
            >
              <option value="">All Source Types</option>
              {SOURCE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>

            <select
              className={inputClass}
              value={platformFilter}
              onChange={(e) => setPlatformFilter(e.target.value)}
            >
              <option value="">All Platforms</option>
              {PLATFORMS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        </div>

        {error && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Sources Table */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/75 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3.5">Source & Code</th>
                  <th className="px-5 py-3.5">Type & Platform</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Campaign Window</th>
                  <th className="px-5 py-3.5">Total Leads</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && sources.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-sm text-slate-500">
                      <RefreshCw size={20} className="animate-spin inline-block mr-2 text-blue-600" />
                      Loading sources…
                    </td>
                  </tr>
                ) : sources.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-sm text-slate-500">
                      No lead sources found matching your filters.
                    </td>
                  </tr>
                ) : (
                  sources.map((src) => (
                    <tr key={src.id} className="hover:bg-slate-50/60 transition">
                      <td className="px-5 py-4">
                        <div className="font-semibold text-slate-900">{src.name}</div>
                        <div className="text-xs text-slate-400 mt-0.5 font-mono">
                          {src.code}
                          {src.externalId ? ` · Ext ID: ${src.externalId}` : ""}
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                          {src.type}
                        </span>
                        <span className="ml-2 text-xs text-slate-500">
                          via {src.platform}
                        </span>
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-md px-2.5 py-1 text-xs font-semibold ${
                            src.deletedAt || src.status === "ARCHIVED"
                              ? "bg-rose-50 text-rose-700 ring-1 ring-rose-700/10"
                              : src.status === "ACTIVE"
                              ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-700/10"
                              : src.status === "PAUSED"
                              ? "bg-amber-50 text-amber-700 ring-1 ring-amber-700/10"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {src.deletedAt || src.status === "ARCHIVED" ? "Archived" : src.status}
                        </span>
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap text-xs text-slate-600">
                        {src.startsAt || src.endsAt ? (
                          <>
                            {displayDate(src.startsAt)} → {displayDate(src.endsAt)}
                          </>
                        ) : (
                          <span className="text-slate-400">Continuous / Indefinite</span>
                        )}
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap text-xs font-semibold text-slate-800">
                        {src.leadsCount} leads
                      </td>

                      <td className="px-5 py-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          {src.deletedAt || src.status === "ARCHIVED" ? (
                            <button
                              type="button"
                              onClick={() => handleRestoreSource(src)}
                              disabled={restoreBusyId === src.id}
                              className="px-2.5 py-1 text-emerald-700 hover:text-emerald-900 hover:bg-emerald-50 rounded-xl transition inline-flex items-center gap-1.5 text-xs font-semibold border border-emerald-200"
                              title="Restore Source"
                            >
                              <RotateCcw size={14} className={restoreBusyId === src.id ? "animate-spin" : ""} />
                              <span>Restore</span>
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(src)}
                                className={buttonGhost}
                                title="Edit Source"
                              >
                                <Pencil size={15} />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setArchiveModal({
                                    open: true,
                                    id: src.id,
                                    name: src.name,
                                  })
                                }
                                className="p-2 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-xl transition"
                                title="Archive Source"
                              >
                                <Archive size={15} />
                              </button>
                            </>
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
                  ? `Showing ${(page - 1) * pageSize + 1} to ${Math.min(page * pageSize, total)} of ${total} sources`
                  : "No sources found"}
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

        {/* Create / Edit Modal */}
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
            <div className="relative w-full max-w-xl rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-950">
                    {editingSource ? "Edit Source / Campaign" : "Add Lead Source / Campaign"}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Define originating channel, platform, and tracking metadata.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 transition"
                >
                  <X size={18} />
                </button>
              </div>

              {formError && (
                <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  {formError}
                </div>
              )}

              <form onSubmit={handleFormSubmit} className="mt-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelClass}>Source Code / Slug *</label>
                    <input
                      required
                      type="text"
                      placeholder="e.g. meta_festive_2026"
                      className={inputClass}
                      value={formData.code}
                      onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                      disabled={Boolean(editingSource)}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Display Name *</label>
                    <input
                      required
                      type="text"
                      placeholder="e.g. Meta Festive Campaign"
                      className={inputClass}
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Source Type</label>
                    <select
                      className={inputClass}
                      value={formData.type}
                      onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                    >
                      {SOURCE_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className={labelClass}>Platform</label>
                    <select
                      className={inputClass}
                      value={formData.platform}
                      onChange={(e) => setFormData({ ...formData, platform: e.target.value })}
                    >
                      {PLATFORMS.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className={labelClass}>External Campaign / Ad ID</label>
                    <input
                      type="text"
                      placeholder="e.g. ad_238492019"
                      className={inputClass}
                      value={formData.externalId}
                      onChange={(e) => setFormData({ ...formData, externalId: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Status</label>
                    <select
                      className={inputClass}
                      value={formData.status}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          status: e.target.value as "ACTIVE" | "PAUSED" | "ARCHIVED",
                        })
                      }
                    >
                      <option value="ACTIVE">ACTIVE</option>
                      <option value="PAUSED">PAUSED</option>
                      <option value="ARCHIVED">ARCHIVED</option>
                    </select>
                  </div>

                  <div>
                    <label className={labelClass}>Start Date</label>
                    <input
                      type="date"
                      className={inputClass}
                      value={formData.startsAt}
                      onChange={(e) => setFormData({ ...formData, startsAt: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>End Date</label>
                    <input
                      type="date"
                      className={inputClass}
                      value={formData.endsAt}
                      onChange={(e) => setFormData({ ...formData, endsAt: e.target.value })}
                    />
                  </div>
                </div>

                <div>
                  <label className={labelClass}>Description / Notes</label>
                  <textarea
                    rows={2}
                    className={inputClass}
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  />
                </div>

                <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className={buttonSecondary}
                    disabled={formSubmitting}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className={buttonPrimary}
                    disabled={formSubmitting}
                  >
                    {formSubmitting
                      ? "Saving…"
                      : editingSource
                      ? "Save Changes"
                      : "Create Source"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Confirmation Modal */}
        <ConfirmModal
          open={archiveModal.open}
          title="Archive Lead Source"
          body={`Archive "${archiveModal.name}"? Historical lead attribution remains completely intact, but new leads won't reference archived sources.`}
          confirmLabel="Archive Source"
          variant="danger"
          busy={archiveBusy}
          onConfirm={() => void handleArchiveConfirm()}
          onCancel={() => setArchiveModal({ open: false, id: "", name: "" })}
        />
      </div>
    </AuthGate>
  );
}
