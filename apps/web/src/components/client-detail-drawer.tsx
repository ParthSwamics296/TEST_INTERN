"use client";

import { useEffect, useState } from "react";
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
  AlertCircle,
  Briefcase,
  Building2,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  Download,
  Edit2,
  ExternalLink,
  FileText,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Star,
  Tag,
  Trash2,
  User,
  Users,
  X,
} from "lucide-react";
import ConfirmModal from "@/components/confirm-modal";

export type ClientDrawerData = {
  id: string;
  clientId: string;
  name: string;
  registeredDate: string | null;
  type: string;
  phone: string | null;
  email: string | null;
  gstNumber: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  status: string;
  notes: string | null;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  contacts?: Array<{
    id: string;
    contactId: string;
    role: string;
    isPrimary: boolean;
    contact: {
      id: string;
      name: string;
      phone: string | null;
      email: string | null;
      city?: string | null;
    };
  }>;
  projects?: Array<{
    id: string;
    projectId: string;
    name: string;
    status: string;
    category: string;
    saleValue: number;
    startDate: string | null;
    endDate: string | null;
    daysCount: string | null;
    location: string | null;
  }>;
  files?: Array<{
    id: string;
    category: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
    createdAt: string;
    uploadedBy?: {
      displayName: string | null;
      loginCode: string;
    } | null;
  }>;
  createdBy?: {
    displayName: string | null;
    loginCode: string;
  } | null;
};

type Props = {
  clientId: string | null;
  isOpen: boolean;
  onClose: () => void;
  onClientUpdated?: () => void;
  onOpenProject?: (projectId: string) => void;
};

export default function ClientDetailDrawer({
  clientId,
  isOpen,
  onClose,
  onClientUpdated,
  onOpenProject,
}: Props) {
  const [activeTab, setActiveTab] = useState<"overview" | "contacts" | "projects">("overview");
  const [client, setClient] = useState<ClientDrawerData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Quick edit status or type
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editCity, setEditCity] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editGst, setEditGst] = useState("");
  const [editType, setEditType] = useState("Individual");
  const [editStatus, setEditStatus] = useState("Active");
  const [saving, setSaving] = useState(false);

  // Add Contact modal & directory search
  const [showAddContact, setShowAddContact] = useState(false);
  const [contactMode, setContactMode] = useState<"directory" | "new">("directory");
  const [contactSearchQuery, setContactSearchQuery] = useState("");
  const [contactSearchResults, setContactSearchResults] = useState<
    Array<{ id: string; name: string; phone: string | null; email: string | null; city: string | null }>
  >([]);
  const [isSearchingContacts, setIsSearchingContacts] = useState(false);
  const [selectedDirectoryContact, setSelectedDirectoryContact] = useState<{
    id: string;
    name: string;
    phone: string | null;
    email: string | null;
    city: string | null;
  } | null>(null);
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactRole, setContactRole] = useState("Client Contact");
  const [contactIsPrimary, setContactIsPrimary] = useState(false);
  const [savingContact, setSavingContact] = useState(false);

  // Confirm delete contact
  const [contactToDelete, setContactToDelete] = useState<{ id: string; name: string } | null>(null);
  const [restoring, setRestoring] = useState(false);

  const handleRestoreClient = async () => {
    if (!clientId) return;
    if (!confirm("Are you sure you want to restore this client to active status?")) return;
    setRestoring(true);
    try {
      await apiRequest(`/clients/${clientId}/restore`, { method: "POST" });
      await fetchClientDetails(clientId);
      onClientUpdated?.();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to restore client");
    } finally {
      setRestoring(false);
    }
  };

  const fetchClientDetails = async (id: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<ClientDrawerData>(`/clients/${id}`);
      setClient(data);
      setEditName(data.name || "");
      setEditPhone(data.phone || "");
      setEditEmail(data.email || "");
      setEditCity(data.city || "");
      setEditAddress(data.address || "");
      setEditGst(data.gstNumber || "");
      setEditType(data.type || "Individual");
      setEditStatus(data.status || "Active");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load client details");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && clientId) {
      fetchClientDetails(clientId);
      setIsEditing(false);
      setActiveTab("overview");
    } else {
      setClient(null);
    }
  }, [isOpen, clientId]);

  const handleSaveOverview = async () => {
    if (!clientId) return;
    setSaving(true);
    try {
      await apiRequest(`/clients/${clientId}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: editName.trim(),
          phone: editPhone.trim() || null,
          email: editEmail.trim() || null,
          city: editCity.trim() || null,
          address: editAddress.trim() || null,
          gstNumber: editGst.trim() || null,
          type: editType,
          status: editStatus,
        }),
      });
      setIsEditing(false);
      await fetchClientDetails(clientId);
      onClientUpdated?.();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to update client");
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    if (!showAddContact || contactMode !== "directory") return;
    const timer = setTimeout(() => {
      setIsSearchingContacts(true);
      apiRequest<Array<{ id: string; name: string; phone: string | null; email: string | null; city: string | null }>>(
        `/crm/contacts/search?search=${encodeURIComponent(contactSearchQuery)}`
      )
        .then((res) => {
          setContactSearchResults(Array.isArray(res) ? res : []);
        })
        .catch(() => {
          setContactSearchResults([]);
        })
        .finally(() => {
          setIsSearchingContacts(false);
        });
    }, contactSearchQuery ? 250 : 0);
    return () => clearTimeout(timer);
  }, [showAddContact, contactMode, contactSearchQuery]);

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId) return;
    setSavingContact(true);
    try {
      if (contactMode === "directory") {
        if (!selectedDirectoryContact) {
          throw new Error("Please search and select an existing contact from the directory.");
        }
        await apiRequest(`/clients/${clientId}/contacts`, {
          method: "POST",
          body: JSON.stringify({
            contactId: selectedDirectoryContact.id,
            role: contactRole.trim() || "Client Contact",
            isPrimary: contactIsPrimary,
          }),
        });
      } else {
        if (!contactName.trim()) {
          throw new Error("Contact name is required.");
        }
        await apiRequest(`/clients/${clientId}/contacts`, {
          method: "POST",
          body: JSON.stringify({
            name: contactName.trim(),
            phone: contactPhone.trim() || null,
            email: contactEmail.trim() || null,
            role: contactRole.trim() || "Client Contact",
            isPrimary: contactIsPrimary,
          }),
        });
      }
      setShowAddContact(false);
      setSelectedDirectoryContact(null);
      setContactSearchQuery("");
      setContactName("");
      setContactPhone("");
      setContactEmail("");
      setContactRole("Client Contact");
      setContactIsPrimary(false);
      await fetchClientDetails(clientId);
      onClientUpdated?.();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to add contact");
    } finally {
      setSavingContact(false);
    }
  };

  const handleSetPrimaryContact = async (contactId: string, role: string) => {
    if (!clientId) return;
    try {
      await apiRequest(`/clients/${clientId}/contacts`, {
        method: "POST",
        body: JSON.stringify({
          contactId,
          role: role || "Client Contact",
          isPrimary: true,
        }),
      });
      await fetchClientDetails(clientId);
      onClientUpdated?.();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to set primary contact");
    }
  };

  const handleDeleteContact = async () => {
    if (!clientId || !contactToDelete) return;
    try {
      await apiRequest(`/clients/${clientId}/contacts/${contactToDelete.id}`, {
        method: "DELETE",
      });
      setContactToDelete(null);
      await fetchClientDetails(clientId);
      onClientUpdated?.();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to delete contact");
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/60 p-3 sm:p-6 backdrop-blur-xs flex items-center justify-center"
      role="dialog"
      aria-modal="true"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative my-auto flex max-h-[92vh] w-full max-w-5xl xl:max-w-6xl flex-col rounded-3xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold tracking-wider text-blue-600">
                  {client?.clientId || "Loading..."}
                </span>
                {client?.deletedAt ? (
                  <span className="inline-flex items-center rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 border border-rose-200">
                    Archived
                  </span>
                ) : (
                  client?.status && (
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        client.status.toLowerCase() === "active"
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-slate-100 text-slate-700 border border-slate-200"
                      }`}
                    >
                      {client.status}
                    </span>
                  )
                )}
                {client?.type && (
                  <span className="rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                    {client.type}
                  </span>
                )}
              </div>
              <h2 className="text-xl font-bold text-slate-900">
                {client?.name || "Client Details"}
              </h2>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {client?.deletedAt && (
              <button
                type="button"
                onClick={handleRestoreClient}
                disabled={restoring}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 shadow-xs transition disabled:opacity-50"
              >
                <RotateCcw size={13} className={restoring ? "animate-spin" : ""} />
                <span>{restoring ? "Restoring..." : "Restore Client"}</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-200 hover:text-slate-700 transition"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Tab navigation */}
        <div className="flex border-b border-slate-200 bg-white px-6">
          <button
            onClick={() => setActiveTab("overview")}
            className={`border-b-2 px-4 py-3 text-sm font-semibold transition ${
              activeTab === "overview"
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            Overview
          </button>
          <button
            onClick={() => setActiveTab("contacts")}
            className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition ${
              activeTab === "contacts"
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            Contacts
            <span className="rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
              {client?.contacts?.length || 0}
            </span>
          </button>
          <button
            onClick={() => setActiveTab("projects")}
            className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition ${
              activeTab === "projects"
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            Projects
            <span className="rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
              {client?.projects?.length || 0}
            </span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 bg-slate-50/40">
          {loading ? (
            <div className="flex h-64 flex-col items-center justify-center gap-3">
              <RefreshCw className="h-6 w-6 animate-spin text-blue-600" />
              <p className="text-sm text-slate-500">Loading client information...</p>
            </div>
          ) : error ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
              {error}
            </div>
          ) : !client ? null : (
            <>
              {/* ── OVERVIEW TAB ── */}
              {activeTab === "overview" && (
                <div className="space-y-6">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Client Profile & Particulars
                    </h3>
                    <button
                      onClick={() => setIsEditing(!isEditing)}
                      className={buttonGhost + " text-xs"}
                    >
                      {isEditing ? (
                        <>Cancel</>
                      ) : (
                        <>
                          <Edit2 className="mr-1.5 h-3.5 w-3.5" /> Edit Info
                        </>
                      )}
                    </button>
                  </div>

                  {isEditing ? (
                    <div className="space-y-4 rounded-2xl border border-blue-200 bg-white p-5 shadow-sm">
                      <div>
                        <label className={labelClass}>Client Name</label>
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className={inputClass}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className={labelClass}>Client Type</label>
                          <select
                            value={editType}
                            onChange={(e) => setEditType(e.target.value)}
                            className={inputClass}
                          >
                            <option value="Individual">Individual</option>
                            <option value="Commercial">Commercial</option>
                            <option value="Government">Government</option>
                            <option value="Hospitality">Hospitality</option>
                            <option value="Agency">Agency</option>
                            <option value="Corporate">Corporate</option>
                            <option value="Other">Other</option>
                          </select>
                        </div>
                        <div>
                          <label className={labelClass}>Status</label>
                          <select
                            value={editStatus}
                            onChange={(e) => setEditStatus(e.target.value)}
                            className={inputClass}
                          >
                            <option value="Active">Active</option>
                            <option value="Inactive">Inactive</option>
                            <option value="Blocked">Blocked</option>
                          </select>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className={labelClass}>Mobile Number</label>
                          <input
                            type="text"
                            value={editPhone}
                            onChange={(e) => setEditPhone(e.target.value)}
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className={labelClass}>Email Address</label>
                          <input
                            type="email"
                            value={editEmail}
                            onChange={(e) => setEditEmail(e.target.value)}
                            className={inputClass}
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className={labelClass}>City / Location</label>
                          <input
                            type="text"
                            value={editCity}
                            onChange={(e) => setEditCity(e.target.value)}
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className={labelClass}>GST Number</label>
                          <input
                            type="text"
                            value={editGst}
                            onChange={(e) => setEditGst(e.target.value)}
                            className={inputClass}
                          />
                        </div>
                      </div>
                      <div>
                        <label className={labelClass}>Full Address</label>
                        <textarea
                          rows={2}
                          value={editAddress}
                          onChange={(e) => setEditAddress(e.target.value)}
                          className={inputClass}
                        />
                      </div>
                      <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => setIsEditing(false)}
                          className={buttonGhost}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveOverview}
                          disabled={saving}
                          className={buttonPrimary}
                        >
                          {saving ? "Saving..." : "Save Changes"}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* Summary Metric Ribbon */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 shadow-2xs">
                          <div className="flex items-center justify-between">
                            <p className="text-xs font-semibold text-slate-500">Total Projects</p>
                            <Briefcase className="h-4 w-4 text-blue-500" />
                          </div>
                          <p className="mt-1 text-2xl font-black text-blue-600">
                            {client.projects?.length || 0}
                          </p>
                        </div>
                        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 shadow-2xs">
                          <div className="flex items-center justify-between">
                            <p className="text-xs font-semibold text-slate-500">Portfolio Value</p>
                            <span className="text-xs font-bold text-emerald-600">₹</span>
                          </div>
                          <p className="mt-1 text-xl sm:text-2xl font-black text-emerald-600 truncate">
                            ₹
                            {(client.projects || [])
                              .reduce((sum, p) => sum + Number(p.saleValue || 0), 0)
                              .toLocaleString("en-IN")}
                          </p>
                        </div>
                        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 shadow-2xs">
                          <div className="flex items-center justify-between">
                            <p className="text-xs font-semibold text-slate-500">Direct Contacts</p>
                            <Users className="h-4 w-4 text-purple-500" />
                          </div>
                          <p className="mt-1 text-2xl font-black text-slate-800">
                            {client.contacts?.length || 0}
                          </p>
                        </div>
                        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 shadow-2xs">
                          <div className="flex items-center justify-between">
                            <p className="text-xs font-semibold text-slate-500">Client Status</p>
                            <div
                              className={`h-2.5 w-2.5 rounded-full ${
                                client.status.toLowerCase() === "active" ? "bg-emerald-500" : "bg-amber-500"
                              }`}
                            />
                          </div>
                          <p className="mt-1 text-base sm:text-lg font-bold text-slate-900 truncate">
                            {client.status} · {client.type}
                          </p>
                        </div>
                      </div>

                      {/* Comprehensive Particulars Grid */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {/* Communication & Location Particulars */}
                        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs space-y-3.5 min-w-0">
                          <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                            <Phone size={14} className="text-blue-500" />
                            Communication & Location
                          </h4>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-400">Mobile Phone</p>
                              <div className="mt-0.5 font-medium text-slate-900 break-words font-mono">
                                {client.phone ? (
                                  <span className="flex flex-wrap items-center gap-2">
                                    <a href={`tel:${client.phone}`} className="text-blue-600 hover:underline">
                                      {client.phone}
                                    </a>
                                    <a
                                      href={`https://wa.me/${client.phone.replace(/[^0-9]/g, "")}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 hover:bg-emerald-100"
                                    >
                                      WhatsApp
                                    </a>
                                  </span>
                                ) : (
                                  <span className="text-slate-400">Not recorded</span>
                                )}
                              </div>
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-400">Email Address</p>
                              <p className="mt-0.5 font-medium text-slate-900 break-words">
                                {client.email ? (
                                  <a href={`mailto:${client.email}`} className="text-blue-600 hover:underline">
                                    {client.email}
                                  </a>
                                ) : (
                                  <span className="text-slate-400">Not recorded</span>
                                )}
                              </p>
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-400">City / District</p>
                              <p className="mt-0.5 font-medium text-slate-900 break-words">
                                {client.city || "—"}
                              </p>
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-400">State / Region</p>
                              <p className="mt-0.5 font-medium text-slate-900 break-words">
                                {client.state || "—"}
                              </p>
                            </div>
                            <div className="sm:col-span-2 min-w-0">
                              <p className="font-semibold text-slate-400">Full Premises Address</p>
                              <p className="mt-0.5 font-medium text-slate-800 break-words leading-relaxed">
                                {client.address || "—"}
                              </p>
                            </div>
                          </div>
                        </div>

                        {/* Account & Registration Particulars */}
                        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs space-y-3.5 min-w-0">
                          <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                            <Building2 size={14} className="text-indigo-500" />
                            Account & Registration
                          </h4>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-400">Client Code</p>
                              <p className="mt-0.5 font-mono font-bold text-blue-600 break-words">
                                {client.clientId}
                              </p>
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-400">Account Classification</p>
                              <p className="mt-0.5 font-medium text-slate-900 break-words">
                                {client.type}
                              </p>
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-400">Registered Date</p>
                              <p className="mt-0.5 font-medium text-slate-900 break-words">
                                {client.registeredDate ? displayDate(client.registeredDate) : "—"}
                              </p>
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-400">GST Identification</p>
                              <p className="mt-0.5 font-mono font-medium text-slate-900 break-words">
                                {client.gstNumber || "—"}
                              </p>
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-400">System Onboarded By</p>
                              <p className="mt-0.5 font-medium text-slate-900 break-words">
                                {client.createdBy?.displayName || client.createdBy?.loginCode || "System Administrator"}
                              </p>
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-400">Last Record Update</p>
                              <p className="mt-0.5 font-medium text-slate-500 break-words">
                                {client.updatedAt ? displayDateTime(client.updatedAt) : "—"}
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Primary Representative & Notes */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {/* Primary Contact Person */}
                        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs space-y-3 min-w-0">
                          <div className="flex items-center justify-between">
                            <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                              <User size={14} className="text-blue-500" />
                              Key Point of Contact
                            </h4>
                            <button
                              type="button"
                              onClick={() => setActiveTab("contacts")}
                              className="text-xs font-semibold text-blue-600 hover:underline"
                            >
                              View all ({client.contacts?.length || 0})
                            </button>
                          </div>
                          {client.contacts && client.contacts.length > 0 ? (
                            (() => {
                              const primary = client.contacts.find((c) => c.isPrimary) || client.contacts[0];
                              return (
                                <div className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3 min-w-0">
                                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-700 font-bold">
                                    {primary.contact.name.charAt(0).toUpperCase()}
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2">
                                      <span className="font-bold text-slate-900 truncate">
                                        {primary.contact.name}
                                      </span>
                                      {primary.isPrimary && (
                                        <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 shrink-0">
                                          Primary
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-xs text-slate-500 truncate">{primary.role}</p>
                                    <div className="mt-1 flex flex-wrap items-center gap-3 text-xs">
                                      {primary.contact.phone && (
                                        <a
                                          href={`tel:${primary.contact.phone}`}
                                          className="text-blue-600 hover:underline font-mono"
                                        >
                                          {primary.contact.phone}
                                        </a>
                                      )}
                                      {primary.contact.email && (
                                        <a
                                          href={`mailto:${primary.contact.email}`}
                                          className="text-blue-600 hover:underline truncate"
                                        >
                                          {primary.contact.email}
                                        </a>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              );
                            })()
                          ) : (
                            <p className="text-xs text-slate-400 py-3">No direct contacts recorded yet.</p>
                          )}
                        </div>

                        {/* Internal Notes / Relationship Context */}
                        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs space-y-3 min-w-0">
                          <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                            <FileText size={14} className="text-amber-500" />
                            Account Notes & Instructions
                          </h4>
                          {client.notes ? (
                            <div className="rounded-xl border border-amber-100 bg-amber-50/50 p-3 text-xs text-slate-700 whitespace-pre-wrap break-words leading-relaxed max-h-36 overflow-y-auto">
                              {client.notes}
                            </div>
                          ) : (
                            <p className="text-xs text-slate-400 py-3">
                              No special account instructions or operational notes recorded.
                            </p>
                          )}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* ── CONTACTS TAB ── */}
              {activeTab === "contacts" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Client-side Contacts
                    </h3>
                    <button
                      onClick={() => setShowAddContact(true)}
                      className={buttonPrimary + " text-xs"}
                    >
                      <Plus className="mr-1.5 h-3.5 w-3.5" /> Add Contact
                    </button>
                  </div>

                  {showAddContact && (
                    <form
                      onSubmit={handleAddContact}
                      className="space-y-4 rounded-2xl border border-blue-200 bg-white p-5 shadow-sm"
                    >
                      <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-blue-900">
                          Add Client Contact
                        </h4>
                        <div className="flex gap-1 rounded-lg bg-slate-100 p-0.5">
                          <button
                            type="button"
                            onClick={() => setContactMode("directory")}
                            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-all ${
                              contactMode === "directory"
                                ? "bg-white text-blue-700 shadow-xs"
                                : "text-slate-600 hover:text-slate-900"
                            }`}
                          >
                            <Search className="h-3.5 w-3.5" /> Search Existing Contact
                          </button>
                          <button
                            type="button"
                            onClick={() => setContactMode("new")}
                            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-all ${
                              contactMode === "new"
                                ? "bg-white text-blue-700 shadow-xs"
                                : "text-slate-600 hover:text-slate-900"
                            }`}
                          >
                            <Plus className="h-3.5 w-3.5" /> Add New Contact
                          </button>
                        </div>
                      </div>

                      {contactMode === "directory" ? (
                        <div className="space-y-3">
                          {selectedDirectoryContact ? (
                            <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 flex items-center justify-between">
                              <div className="flex items-center gap-3">
                                <div className="h-9 w-9 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
                                  {selectedDirectoryContact.name.slice(0, 2).toUpperCase()}
                                </div>
                                <div>
                                  <div className="flex items-center gap-2">
                                    <p className="text-xs font-bold text-blue-950">{selectedDirectoryContact.name}</p>
                                    <span className="rounded bg-blue-200 px-1.5 py-0.5 text-[10px] font-semibold text-blue-800">
                                      Selected
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-blue-700">
                                    {[selectedDirectoryContact.phone, selectedDirectoryContact.email, selectedDirectoryContact.city]
                                      .filter(Boolean)
                                      .join(" · ") || "No additional contact details"}
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => setSelectedDirectoryContact(null)}
                                className="rounded-lg border border-blue-300 bg-white px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50 transition"
                              >
                                Change
                              </button>
                            </div>
                          ) : (
                            <>
                              <div>
                                <label className={labelClass}>Search Contact Directory</label>
                                <div className="relative">
                                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                                  <input
                                    type="text"
                                    value={contactSearchQuery}
                                    onChange={(e) => setContactSearchQuery(e.target.value)}
                                    placeholder="Search by name, phone, or email..."
                                    className={inputClass + " pl-9 text-xs"}
                                    autoFocus
                                  />
                                </div>
                              </div>

                              <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100 bg-slate-50/50">
                                {isSearchingContacts ? (
                                  <p className="p-3 text-center text-xs text-slate-500">Searching contacts...</p>
                                ) : contactSearchResults.length > 0 ? (
                                  contactSearchResults.map((c) => (
                                    <div
                                      key={c.id}
                                      onClick={() => setSelectedDirectoryContact(c)}
                                      className="p-2.5 cursor-pointer flex items-center justify-between text-xs transition-colors hover:bg-blue-50/60"
                                    >
                                      <div>
                                        <p className="font-bold text-slate-900">{c.name}</p>
                                        <p className="text-[11px] text-slate-500">
                                          {[c.phone, c.email, c.city].filter(Boolean).join(" · ") || "No details"}
                                        </p>
                                      </div>
                                      <span className="text-[11px] font-semibold text-blue-600 hover:underline">
                                        Select →
                                      </span>
                                    </div>
                                  ))
                                ) : (
                                  <p className="p-3 text-center text-xs text-slate-500">
                                    {contactSearchQuery ? "No matching contacts found." : "No contacts in directory."}
                                  </p>
                                )}
                              </div>
                            </>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div>
                            <label className={labelClass}>Full Name *</label>
                            <input
                              type="text"
                              required
                              value={contactName}
                              onChange={(e) => setContactName(e.target.value)}
                              className={inputClass + " text-xs"}
                              placeholder="e.g. Ramesh Kumar"
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className={labelClass}>Phone</label>
                              <input
                                type="text"
                                value={contactPhone}
                                onChange={(e) => setContactPhone(e.target.value)}
                                placeholder="10-digit number"
                                className={inputClass + " text-xs"}
                              />
                            </div>
                            <div>
                              <label className={labelClass}>Email</label>
                              <input
                                type="email"
                                value={contactEmail}
                                onChange={(e) => setContactEmail(e.target.value)}
                                placeholder="name@example.com"
                                className={inputClass + " text-xs"}
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
                        <div>
                          <label className={labelClass}>Role / Designation</label>
                          <input
                            type="text"
                            value={contactRole}
                            onChange={(e) => setContactRole(e.target.value)}
                            className={inputClass + " text-xs"}
                            placeholder="Site Manager, Billing, etc."
                          />
                        </div>
                        <div className="flex items-end pb-2">
                          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={contactIsPrimary}
                              onChange={(e) => setContactIsPrimary(e.target.checked)}
                              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                            />
                            Primary Contact
                          </label>
                        </div>
                      </div>

                      <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => {
                            setShowAddContact(false);
                            setSelectedDirectoryContact(null);
                            setContactSearchQuery("");
                          }}
                          className={buttonGhost + " text-xs"}
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={savingContact || (contactMode === "directory" && !selectedDirectoryContact)}
                          className={buttonPrimary + " text-xs"}
                        >
                          {savingContact
                            ? "Saving..."
                            : contactMode === "directory"
                            ? "Add Existing Contact"
                            : "Create & Add Contact"}
                        </button>
                      </div>
                    </form>
                  )}

                  {client.contacts && client.contacts.length > 0 ? (
                    <div className="space-y-2">
                      {client.contacts.map((c) => {
                        const cleanPhone = c.contact.phone ? c.contact.phone.replace(/\D/g, "") : "";
                        const waDigits = cleanPhone ? (cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone) : "";
                        const waUrl = waDigits ? `https://wa.me/${waDigits}` : null;
                        return (
                          <div
                            key={c.id}
                            className={`flex items-center justify-between rounded-xl border p-3.5 shadow-sm transition-all ${
                              c.isPrimary
                                ? "border-blue-300 bg-blue-50/20 ring-1 ring-blue-100"
                                : "border-slate-200 bg-white"
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <div
                                className={`flex h-9 w-9 items-center justify-center rounded-lg font-bold text-sm ${
                                  c.isPrimary
                                    ? "bg-blue-600 text-white"
                                    : "bg-blue-50 text-blue-600"
                                }`}
                              >
                                {c.contact.name.charAt(0).toUpperCase()}
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-semibold text-slate-900 text-sm">
                                    {c.contact.name}
                                  </span>
                                  {c.isPrimary && (
                                    <span className="inline-flex items-center gap-1 rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-700">
                                      <Star className="h-2.5 w-2.5 fill-blue-700" /> Primary
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-3 text-xs text-slate-500 mt-1 flex-wrap">
                                  <span className="text-slate-600 font-medium">
                                    {c.role}
                                  </span>
                                  {c.contact.phone && (
                                    <span className="flex items-center gap-2">
                                      <a
                                        href={`tel:${c.contact.phone}`}
                                        className="flex items-center gap-1 text-blue-600 hover:underline"
                                      >
                                        <Phone className="h-3 w-3" /> {c.contact.phone}
                                      </a>
                                      {waUrl && (
                                        <a
                                          href={waUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 hover:bg-emerald-100 transition-colors"
                                        >
                                          WhatsApp
                                        </a>
                                      )}
                                    </span>
                                  )}
                                  {c.contact.email && (
                                    <a
                                      href={`mailto:${c.contact.email}`}
                                      className="flex items-center gap-1 text-blue-600 hover:underline"
                                    >
                                      <Mail className="h-3 w-3" /> {c.contact.email}
                                    </a>
                                  )}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1">
                              {!c.isPrimary && (
                                <button
                                  type="button"
                                  onClick={() => handleSetPrimaryContact(c.contactId, c.role)}
                                  title="Set as primary contact"
                                  className="rounded p-1.5 text-slate-400 hover:bg-blue-50 hover:text-blue-700 transition-colors"
                                >
                                  <Star className="h-4 w-4" />
                                </button>
                              )}
                              <button
                                onClick={() =>
                                  setContactToDelete({
                                    id: c.contactId,
                                    name: c.contact.name,
                                  })
                                }
                                className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition"
                                title="Remove contact"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 bg-white">
                      No contacts added yet. Add site managers, billing contacts, or coordinators.
                    </div>
                  )}
                </div>
              )}

              {/* ── PROJECTS TAB ── */}
              {activeTab === "projects" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Projects for {client.name}
                    </h3>
                  </div>

                  {client.projects && client.projects.length > 0 ? (
                    <div className="space-y-2">
                      {client.projects.map((p) => (
                        <div
                          key={p.id}
                          onClick={() => onOpenProject?.(p.id)}
                          className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-white p-4 transition hover:border-blue-400 hover:shadow-md"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-bold text-blue-600">
                                {p.projectId}
                              </span>
                              <span className="font-semibold text-slate-900">
                                {p.name}
                              </span>
                              <span className="rounded bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                                {p.category}
                              </span>
                            </div>
                            <div className="flex items-center gap-3 text-xs text-slate-500">
                              {p.startDate && (
                                <span className="flex items-center gap-1">
                                  <Calendar className="h-3 w-3" /> {displayDate(p.startDate)}
                                </span>
                              )}
                              {p.daysCount && <span>{p.daysCount} Days</span>}
                              {p.location && (
                                <span className="flex items-center gap-1">
                                  <MapPin className="h-3 w-3" /> {p.location}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="text-right">
                            <p className="font-bold text-slate-900">
                              ₹{Number(p.saleValue || 0).toLocaleString("en-IN")}
                            </p>
                            <span
                              className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                                p.status === "Closed"
                                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                  : p.status === "Aborted"
                                  ? "bg-rose-50 text-rose-700 border border-rose-200"
                                  : p.status === "Executing"
                                  ? "bg-sky-50 text-sky-700 border border-sky-200"
                                  : p.status === "Active"
                                  ? "bg-purple-50 text-purple-700 border border-purple-200"
                                  : "bg-blue-50 text-blue-700 border border-blue-200"
                              }`}
                            >
                              {p.status}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 bg-white">
                      No projects recorded for this client yet.
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Confirm Delete Contact Modal */}
        <ConfirmModal
          open={!!contactToDelete}
          title="Remove Contact"
          body={`Are you sure you want to unlink contact "${contactToDelete?.name}" from this client?`}
          confirmLabel="Remove"
          variant="danger"
          onConfirm={handleDeleteContact}
          onCancel={() => setContactToDelete(null)}
        />
      </div>
    </div>
  );
}
