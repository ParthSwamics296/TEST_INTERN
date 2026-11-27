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
  displayDate,
  displayDateTime,
  inputClass,
  labelClass,
} from "@/lib/ui";
import {
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Lock,
  MapPin,
  RefreshCw,
  Search,
  User,
  Users,
  Video,
  X,
} from "lucide-react";

type Meeting = {
  id: string;
  leadId: string;
  organizerAccountId?: string | null;
  createdByAccountId?: string | null;
  title: string;
  description: string | null;
  startsAt: string;
  endsAt: string;
  location: string | null;
  meetingUrl: string | null;
  status: "SCHEDULED" | "COMPLETED" | "CANCELLED";
  lead: {
    id: string;
    name: string;
    phone: string | null;
    email: string | null;
    city: string | null;
    status: string;
  };
  organizer: {
    id: string;
    displayName: string | null;
    loginCode: string;
  } | null;
  attendees: Array<{
    id: string;
    accountId: string;
    invitationStatus: "INVITED" | "ACCEPTED" | "DECLINED" | "TENTATIVE";
    account: {
      id: string;
      displayName: string | null;
      loginCode: string;
    };
  }>;
};

type MeetingResponse = {
  items: Meeting[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

function MeetingsContent() {
  const { user } = useAuth();
  const isCrmManager = Boolean(
    user?.isSystemAccount ||
    user?.roles?.includes("admin") ||
    user?.loginCode === "RCX00000" ||
    user?.permissions?.includes("leads.manage") ||
    user?.permissions?.includes("leads.meetings.manage") ||
    user?.permissions?.includes("leads.assign")
  );

  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Default to user's meetings (organizer or attendee)
  const [scope, setScope] = useState<"my" | "all">("my");
  const [statusFilter, setStatusFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("startsAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  // Selected lead for drawer
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);

  // Reschedule Modal
  const [rescheduleMeeting, setRescheduleMeeting] = useState<Meeting | null>(null);
  const [newStartsAt, setNewStartsAt] = useState("");
  const [newEndsAt, setNewEndsAt] = useState("");
  const [reschedulingBusy, setReschedulingBusy] = useState(false);

  const fetchMeetings = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (scope === "my") {
        params.append("participantAccountId", user?.accountId || "my");
      }
      if (statusFilter) params.append("status", statusFilter);
      if (fromDate) params.append("from", fromDate);
      if (search.trim()) params.append("search", search.trim());
      params.append("sortBy", sortBy);
      params.append("sortOrder", sortOrder);
      params.append("page", page.toString());
      params.append("limit", pageSize.toString());

      const res = await apiRequest<MeetingResponse>(`/crm/meetings?${params.toString()}`);
      setMeetings(res.items || []);
      setTotal(res.total || 0);
      setTotalPages(res.totalPages || 1);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load meetings.");
    } finally {
      setLoading(false);
    }
  }, [scope, user?.accountId, statusFilter, fromDate, search, sortBy, sortOrder, page, pageSize]);

  useEffect(() => {
    void fetchMeetings();
  }, [fetchMeetings]);

  const handleStatusChange = async (meetingId: string, status: "COMPLETED" | "CANCELLED") => {
    if (status === "CANCELLED" && !window.confirm("Cancel this meeting?")) return;
    try {
      await apiRequest(`/crm/meetings/${meetingId}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await fetchMeetings();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to update meeting status.");
    }
  };

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleMeeting || !newStartsAt || !newEndsAt) return;
    setReschedulingBusy(true);
    try {
      await apiRequest(`/crm/meetings/${rescheduleMeeting.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          startsAt: new Date(newStartsAt).toISOString(),
          endsAt: new Date(newEndsAt).toISOString(),
        }),
      });
      setRescheduleMeeting(null);
      await fetchMeetings();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to reschedule meeting.");
    } finally {
      setReschedulingBusy(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1560px] px-3 py-6 sm:px-6 lg:px-8 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Meetings Workspace
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Track client meetings, site visits, and consultations. Schedule new meetings directly inside the Lead workspace.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void fetchMeetings()}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
              title="Refresh"
            >
              <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
              Refresh
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
          {/* Quick Scope Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setScope("my");
                  setPage(1);
                }}
                className={`rounded-lg px-3 py-1 text-xs font-bold transition flex items-center gap-1.5 ${
                  scope === "my"
                    ? "bg-white text-blue-700 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <User size={13} />
                My Meetings
              </button>
              {isCrmManager && (
                <button
                  type="button"
                  onClick={() => {
                    setScope("all");
                    setPage(1);
                  }}
                  className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                    scope === "all"
                      ? "bg-white text-blue-700 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  All Meetings
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative">
              <Search
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                placeholder="Search title, lead, location…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className={`${inputClass} pl-9`}
              />
            </div>

            <select
              className={inputClass}
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Statuses</option>
              <option value="SCHEDULED">Scheduled</option>
              <option value="COMPLETED">Completed</option>
              <option value="CANCELLED">Cancelled</option>
            </select>

            <input
              type="date"
              className={inputClass}
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(1);
              }}
              title="Starts From"
            />

            <select
              value={`${sortBy}:${sortOrder}`}
              onChange={(e) => {
                const [f, o] = e.target.value.split(":");
                setSortBy(f);
                setSortOrder((o as "asc" | "desc") || "asc");
                setPage(1);
              }}
              className={`${inputClass} font-medium`}
            >
              <option value="startsAt:asc">📅 Meeting Time (Soonest First)</option>
              <option value="startsAt:desc">📅 Meeting Time (Latest First)</option>
              <option value="createdAt:desc">✨ Recently Created</option>
              <option value="title:asc">🔤 Meeting Title (A → Z)</option>
              <option value="status:asc">📊 Status (Scheduled First)</option>
            </select>
          </div>

          <div className="flex items-center justify-between pt-2 mt-2 border-t border-slate-100 text-xs text-slate-500">
            <span>Showing {meetings.length} of {total} meetings</span>
            {(search || statusFilter || fromDate || !(sortBy === "startsAt" && sortOrder === "asc")) && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setStatusFilter("");
                  setFromDate("");
                  setSortBy("startsAt");
                  setSortOrder("asc");
                  setPage(1);
                }}
                className="text-blue-600 hover:underline"
              >
                Reset filters
              </button>
            )}
          </div>
        </div>


        {error && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Meetings Grid / Cards */}
        {loading && meetings.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
            <RefreshCw size={20} className="animate-spin inline-block mr-2 text-blue-600" />
            Loading meetings…
          </div>
        ) : meetings.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 p-12 text-center text-sm text-slate-500">
            No meetings found for the selected filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {meetings.map((m) => (
              <div
                key={m.id}
                className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-6 shadow-xs hover:shadow-md transition"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={`inline-flex items-center rounded-md px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider ${
                        m.status === "COMPLETED"
                          ? "bg-emerald-50 text-emerald-700"
                          : m.status === "CANCELLED"
                          ? "bg-slate-100 text-slate-600"
                          : "bg-blue-50 text-blue-700"
                      }`}
                    >
                      {m.status}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedLeadId(m.lead.id)}
                      className="text-xs font-semibold text-blue-700 hover:text-blue-900 inline-flex items-center gap-1 group"
                    >
                      {m.lead.name}
                      <ExternalLink size={12} className="opacity-0 group-hover:opacity-100 transition" />
                    </button>
                  </div>

                  <h3 className="text-base font-bold text-slate-900 leading-snug">{m.title}</h3>

                  <div className="space-y-1.5 text-xs text-slate-600">
                    <div className="flex items-center gap-2">
                      <Clock size={14} className="text-slate-400" />
                      <span>{displayDateTime(m.startsAt)}</span>
                    </div>
                    {m.location && (
                      <div className="flex items-center gap-2">
                        <MapPin size={14} className="text-slate-400" />
                        <span>{m.location}</span>
                      </div>
                    )}
                    {m.meetingUrl && (
                      <div className="flex items-center gap-2 text-blue-700">
                        <Video size={14} />
                        <a
                          href={m.meetingUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="hover:underline truncate max-w-[200px]"
                        >
                          {m.meetingUrl}
                        </a>
                      </div>
                    )}
                  </div>

                  {m.description && (
                    <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                      {m.description}
                    </p>
                  )}
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 space-y-3">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                        Invited Attendees ({m.attendees.length})
                      </span>
                      {m.organizer && (
                        <span className="text-[10px] text-slate-500">
                          Host: <strong className="font-semibold text-slate-700">{m.organizer.loginCode} · {m.organizer.displayName || "User"}</strong>
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {m.attendees.map((att) => (
                        <span
                          key={att.id}
                          className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50/70 px-2.5 py-0.5 text-[11px] font-medium text-slate-700"
                        >
                          <User size={10} className="text-blue-600" />
                          <span className="font-mono text-blue-600 font-semibold">{att.account.loginCode}</span> · {att.account.displayName || "User"}
                          <span
                            className={`text-[9px] font-bold uppercase ${
                              att.invitationStatus === "ACCEPTED"
                                ? "text-emerald-700"
                                : att.invitationStatus === "DECLINED"
                                ? "text-rose-600"
                                : "text-amber-600"
                            }`}
                          >
                            · {att.invitationStatus}
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>

                  {m.status === "SCHEDULED" && (() => {
                    const isOrganizer = (m.organizer?.id || m.organizerAccountId) === user?.accountId;
                    const isAttendee = m.attendees.some((a) => a.accountId === user?.accountId);
                    const isCreator = m.createdByAccountId === user?.accountId;
                    const canComplete = isOrganizer || isAttendee || isCrmManager;
                    const canCancelOrReschedule = isOrganizer || isCreator || isCrmManager;

                    return (
                      <div className="flex items-center justify-end gap-2 pt-1">
                        {canCancelOrReschedule && (
                          <button
                            type="button"
                            onClick={() => {
                              setRescheduleMeeting(m);
                              setNewStartsAt(m.startsAt ? m.startsAt.slice(0, 16) : "");
                              setNewEndsAt(m.endsAt ? m.endsAt.slice(0, 16) : "");
                            }}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
                          >
                            Reschedule
                          </button>
                        )}

                        {canCancelOrReschedule && (
                          <button
                            type="button"
                            onClick={() => void handleStatusChange(m.id, "CANCELLED")}
                            className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100 transition"
                          >
                            Cancel
                          </button>
                        )}

                        {canComplete ? (
                          <button
                            type="button"
                            onClick={() => void handleStatusChange(m.id, "COMPLETED")}
                            className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-bold text-white hover:bg-emerald-700 transition"
                          >
                            Complete
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled
                            title="Only the meeting host or attendees can complete this meeting."
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-400 cursor-not-allowed"
                          >
                            <Lock size={11} />
                            Complete
                          </button>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Pagination & Records Per Page */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-xs font-medium text-slate-500 shadow-2xs">
          <div className="flex flex-wrap items-center gap-3">
            <span>
              {total > 0
                ? `Showing ${(page - 1) * pageSize + 1} to ${Math.min(page * pageSize, total)} of ${total} meetings`
                : "No meetings found"}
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
                <option value={15}>15</option>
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

        {/* Reschedule Meeting Modal */}
        {rescheduleMeeting && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
            <form
              onSubmit={handleRescheduleSubmit}
              className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-100 text-blue-700">
                    <Calendar size={16} />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Reschedule Meeting</h3>
                    <p className="text-xs text-slate-500 truncate max-w-[260px]">{rescheduleMeeting.title}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setRescheduleMeeting(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    New Start Time *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={newStartsAt}
                    onChange={(e) => setNewStartsAt(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    New End Time *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={newEndsAt}
                    onChange={(e) => setNewEndsAt(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setRescheduleMeeting(null)}
                  className={buttonSecondary}
                  disabled={reschedulingBusy}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={reschedulingBusy}
                  className={buttonPrimary}
                >
                  {reschedulingBusy ? "Rescheduling…" : "Save New Time"}
                </button>
              </div>
            </form>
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
            onRecordUpdated={() => void fetchMeetings()}
          />
        )}
      </div>
  );
}

export default function MeetingsPage() {
  return (
    <AuthGate>
      <MeetingsContent />
    </AuthGate>
  );
}
