"use client";

import { useCallback, useEffect, useState, useMemo } from "react";
import Link from "next/link";
import AuthGate, { useAuth } from "../../auth-gate";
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
  Briefcase,
  Building2,
  Check,
  ChevronRight,
  Contact,
  Edit2,
  ExternalLink,
  Filter,
  Link as LinkIcon,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Tag,
  Target,
  Trash2,
  Unlink,
  User,
  UserCheck,
  Users,
  X,
} from "lucide-react";

type ContactItem = {
  id: string;
  name: string;
  phone: string | null;
  phoneNormalized: string | null;
  email: string | null;
  emailNormalized: string | null;
  city: string | null;
  state: string | null;
  address: string | null;
  createdAt: string;
  leads: Array<{
    id: string;
    leadId: string;
    role: string;
    isPrimary: boolean;
    lead: {
      id: string;
      name: string;
      status: string;
      city: string | null;
    };
  }>;
  clientContacts: Array<{
    id: string;
    clientId: string;
    role: string;
    isPrimary: boolean;
    client: {
      id: string;
      clientId: string;
      name: string;
      status: string;
      type: string;
    };
  }>;
  projectContacts: Array<{
    id: string;
    projectId: string;
    role: string;
    isPrimary: boolean;
    project: {
      id: string;
      projectId: string;
      name: string;
      status: string;
      category: string;
    };
  }>;
};

type ContactsResponse = {
  items: ContactItem[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  counts: {
    all: number;
    leads: number;
    projects: number;
    clients: number;
    unlinked: number;
  };
};

function ContactsContent() {
  const { user, hasPermission } = useAuth();
  const isSuperAdmin = user?.loginCode === "RCX00000" || Boolean(user?.isSystemAccount);

  const canManage =
    isSuperAdmin ||
    hasPermission("leads.contacts.manage") ||
    hasPermission("leads.create") ||
    hasPermission("leads.update") ||
    hasPermission("projects.update") ||
    hasPermission("clients.update");

  const [contacts, setContacts] = useState<ContactItem[]>([]);
  const [counts, setCounts] = useState({
    all: 0,
    leads: 0,
    projects: 0,
    clients: 0,
    unlinked: 0,
  });
  const [meta, setMeta] = useState({ page: 1, limit: 25, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState<"ALL" | "LEADS" | "PROJECTS" | "CLIENTS" | "UNLINKED">("ALL");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  // Add / Edit Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<ContactItem | null>(null);
  const [formName, setFormName] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formCity, setFormCity] = useState("");
  const [formState, setFormState] = useState("");
  const [formAddress, setFormAddress] = useState("");
  const [formSaving, setFormSaving] = useState(false);
  const [formError, setFormError] = useState("");

  // Link to Entity Modal
  const [linkModalContact, setLinkModalContact] = useState<ContactItem | null>(null);
  const [linkEntityType, setLinkEntityType] = useState<"LEAD" | "PROJECT" | "CLIENT">("LEAD");
  const [linkEntitySearch, setLinkEntitySearch] = useState("");
  const [candidateEntities, setCandidateEntities] = useState<Array<{ id: string; title: string; subtitle: string }>>([]);
  const [selectedEntityId, setSelectedEntityId] = useState("");
  const [linkRole, setLinkRole] = useState("");
  const [linkIsPrimary, setLinkIsPrimary] = useState(false);
  const [linkSubmitting, setLinkSubmitting] = useState(false);
  const [linkError, setLinkError] = useState("");

  // Delete Modal
  const [contactToDelete, setContactToDelete] = useState<ContactItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Notification Banner
  const [banner, setBanner] = useState("");

  const fetchContacts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (filterType !== "ALL") params.set("filter", filterType);
      params.set("page", String(page));
      params.set("limit", String(pageSize));

      const res = await apiRequest<ContactsResponse>(`/crm/contacts?${params.toString()}`);
      setContacts(res.items || []);
      setCounts(res.counts || { all: 0, leads: 0, projects: 0, clients: 0, unlinked: 0 });
      setMeta(res.meta || { page: 1, limit: pageSize, total: 0, totalPages: 1 });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load contacts");
    } finally {
      setLoading(false);
    }
  }, [search, filterType, page, pageSize]);

  useEffect(() => {
    void fetchContacts();
  }, [fetchContacts]);

  // Open Add modal
  const handleOpenAdd = () => {
    setEditingContact(null);
    setFormName("");
    setFormPhone("");
    setFormEmail("");
    setFormCity("");
    setFormState("");
    setFormAddress("");
    setFormError("");
    setIsModalOpen(true);
  };

  // Open Edit modal
  const handleOpenEdit = (contact: ContactItem) => {
    setEditingContact(contact);
    setFormName(contact.name);
    setFormPhone(contact.phone || "");
    setFormEmail(contact.email || "");
    setFormCity(contact.city || "");
    setFormState(contact.state || "");
    setFormAddress(contact.address || "");
    setFormError("");
    setIsModalOpen(true);
  };

  // Submit Add/Edit
  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      setFormError("Full Name is required.");
      return;
    }

    setFormSaving(true);
    setFormError("");
    try {
      if (editingContact) {
        await apiRequest(`/crm/contacts/${editingContact.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            name: formName.trim(),
            phone: formPhone.trim() || null,
            email: formEmail.trim() || null,
            city: formCity.trim() || null,
            state: formState.trim() || null,
            address: formAddress.trim() || null,
          }),
        });
        setBanner(`Contact "${formName.trim()}" updated.`);
      } else {
        await apiRequest(`/crm/contacts`, {
          method: "POST",
          body: JSON.stringify({
            name: formName.trim(),
            phone: formPhone.trim() || null,
            email: formEmail.trim() || null,
            city: formCity.trim() || null,
            state: formState.trim() || null,
            address: formAddress.trim() || null,
          }),
        });
        setBanner(`New contact "${formName.trim()}" created.`);
      }

      setIsModalOpen(false);
      await fetchContacts();
      setTimeout(() => setBanner(""), 4000);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save contact.");
    } finally {
      setFormSaving(false);
    }
  };

  // Confirm delete contact
  const handleConfirmDelete = async () => {
    if (!contactToDelete) return;
    setDeleting(true);
    try {
      await apiRequest(`/crm/contacts/${contactToDelete.id}`, {
        method: "DELETE",
      });
      setBanner(`Contact "${contactToDelete.name}" removed from directory.`);
      setContactToDelete(null);
      await fetchContacts();
      setTimeout(() => setBanner(""), 4000);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to delete contact.");
    } finally {
      setDeleting(false);
    }
  };

  // Entity link candidates search
  useEffect(() => {
    if (!linkModalContact) return;
    let active = true;

    async function loadCandidates() {
      try {
        if (linkEntityType === "LEAD") {
          const res = await apiRequest<{ items: Array<{ id: string; name: string; city: string | null; status: string }> }>(
            `/crm/leads?limit=30${linkEntitySearch ? `&search=${encodeURIComponent(linkEntitySearch)}` : ""}`
          );
          if (active) {
            setCandidateEntities(
              (res.items || []).map((l) => ({
                id: l.id,
                title: l.name,
                subtitle: `Lead · ${l.status}${l.city ? ` · ${l.city}` : ""}`,
              }))
            );
          }
        } else if (linkEntityType === "PROJECT") {
          const res = await apiRequest<{ items: Array<{ id: string; projectId: string; name: string; status: string }> }>(
            `/projects?limit=30${linkEntitySearch ? `&search=${encodeURIComponent(linkEntitySearch)}` : ""}`
          );
          if (active) {
            setCandidateEntities(
              (res.items || []).map((p) => ({
                id: p.id,
                title: `${p.name} (${p.projectId})`,
                subtitle: `Project · ${p.status}`,
              }))
            );
          }
        } else if (linkEntityType === "CLIENT") {
          const res = await apiRequest<{ items: Array<{ id: string; clientId: string; name: string; type: string }> }>(
            `/clients?limit=30${linkEntitySearch ? `&search=${encodeURIComponent(linkEntitySearch)}` : ""}`
          );
          if (active) {
            setCandidateEntities(
              (res.items || []).map((c) => ({
                id: c.id,
                title: `${c.name} (${c.clientId})`,
                subtitle: `Client · ${c.type}`,
              }))
            );
          }
        }
      } catch {
        if (active) setCandidateEntities([]);
      }
    }

    const timer = setTimeout(() => {
      void loadCandidates();
    }, 200);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [linkModalContact, linkEntityType, linkEntitySearch]);

  const handleOpenLinkModal = (contact: ContactItem) => {
    setLinkModalContact(contact);
    setLinkEntityType("LEAD");
    setLinkEntitySearch("");
    setSelectedEntityId("");
    setLinkRole("PRIMARY");
    setLinkIsPrimary(false);
    setLinkError("");
  };

  const handleLinkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkModalContact || !selectedEntityId) {
      setLinkError("Please select a target entity.");
      return;
    }

    setLinkSubmitting(true);
    setLinkError("");
    try {
      await apiRequest(`/crm/contacts/${linkModalContact.id}/link`, {
        method: "POST",
        body: JSON.stringify({
          entityType: linkEntityType,
          entityId: selectedEntityId,
          role: linkRole.trim() || undefined,
          isPrimary: linkIsPrimary,
        }),
      });

      setBanner(`Linked ${linkModalContact.name} to ${linkEntityType.toLowerCase()}.`);
      setLinkModalContact(null);
      await fetchContacts();
      setTimeout(() => setBanner(""), 4000);
    } catch (err) {
      setLinkError(err instanceof Error ? err.message : "Failed to link contact.");
    } finally {
      setLinkSubmitting(false);
    }
  };

  const handleUnlink = async (contactId: string, entityType: "LEAD" | "PROJECT" | "CLIENT", entityId: string, name: string) => {
    if (!confirm(`Are you sure you want to unlink ${name} from this ${entityType.toLowerCase()}?`)) return;
    try {
      await apiRequest(`/crm/contacts/${contactId}/unlink`, {
        method: "POST",
        body: JSON.stringify({
          entityType,
          entityId,
        }),
      });
      setBanner(`Unlinked contact from ${entityType.toLowerCase()}.`);
      await fetchContacts();
      setTimeout(() => setBanner(""), 4000);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to unlink contact.");
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-md shadow-blue-500/20">
              <Contact size={22} />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Contacts Directory
              </h1>
              <p className="text-xs text-slate-500">
                Unified relationship & address book across Leads, Clients, and Projects.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchContacts()}
            className={buttonSecondary}
            title="Refresh list"
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            <span>Refresh</span>
          </button>
          {canManage && (
            <button
              type="button"
              onClick={handleOpenAdd}
              className={buttonPrimary}
            >
              <Plus size={16} />
              <span>Add Contact</span>
            </button>
          )}
        </div>
      </div>

      {/* Banner */}
      {banner && (
        <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 animate-in fade-in">
          <div className="flex items-center gap-2">
            <Check size={16} className="text-emerald-600" />
            <span>{banner}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner("")}
            className="text-emerald-600 hover:text-emerald-800"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <button
          type="button"
          onClick={() => {
            setFilterType("ALL");
            setPage(1);
          }}
          className={`rounded-2xl border p-4 text-left transition shadow-2xs ${
            filterType === "ALL"
              ? "border-blue-500 bg-blue-50/50 ring-2 ring-blue-500/20"
              : "border-slate-200 bg-white hover:bg-slate-50/70"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">All Contacts</span>
            <Users size={16} className="text-blue-600" />
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">{counts.all}</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setFilterType("LEADS");
            setPage(1);
          }}
          className={`rounded-2xl border p-4 text-left transition shadow-2xs ${
            filterType === "LEADS"
              ? "border-blue-500 bg-blue-50/50 ring-2 ring-blue-500/20"
              : "border-slate-200 bg-white hover:bg-slate-50/70"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">In Leads</span>
            <Target size={16} className="text-blue-600" />
          </div>
          <p className="mt-2 text-2xl font-black text-blue-700">{counts.leads}</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setFilterType("PROJECTS");
            setPage(1);
          }}
          className={`rounded-2xl border p-4 text-left transition shadow-2xs ${
            filterType === "PROJECTS"
              ? "border-purple-500 bg-purple-50/50 ring-2 ring-purple-500/20"
              : "border-slate-200 bg-white hover:bg-slate-50/70"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">In Projects</span>
            <Briefcase size={16} className="text-purple-600" />
          </div>
          <p className="mt-2 text-2xl font-black text-purple-700">{counts.projects}</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setFilterType("CLIENTS");
            setPage(1);
          }}
          className={`rounded-2xl border p-4 text-left transition shadow-2xs ${
            filterType === "CLIENTS"
              ? "border-emerald-500 bg-emerald-50/50 ring-2 ring-emerald-500/20"
              : "border-slate-200 bg-white hover:bg-slate-50/70"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">In Clients</span>
            <Building2 size={16} className="text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-black text-emerald-700">{counts.clients}</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setFilterType("UNLINKED");
            setPage(1);
          }}
          className={`rounded-2xl border p-4 text-left transition shadow-2xs ${
            filterType === "UNLINKED"
              ? "border-slate-500 bg-slate-100 ring-2 ring-slate-400/20"
              : "border-slate-200 bg-white hover:bg-slate-50/70"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Unlinked</span>
            <Contact size={16} className="text-slate-400" />
          </div>
          <p className="mt-2 text-2xl font-black text-slate-700">{counts.unlinked}</p>
        </button>
      </div>

      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xs">
        <div className="relative flex-1 min-w-[240px]">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search by name, phone number, email, or city…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className={`${inputClass} pl-9 py-2 text-xs bg-slate-50/60 focus:bg-white`}
          />
          {search && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setPage(1);
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400 mr-1">
            Filter:
          </span>
          {(
            [
              { key: "ALL", label: "All" },
              { key: "LEADS", label: "Leads" },
              { key: "PROJECTS", label: "Projects" },
              { key: "CLIENTS", label: "Clients" },
              { key: "UNLINKED", label: "Unlinked" },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setFilterType(t.key);
                setPage(1);
              }}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition shadow-2xs ${
                filterType === t.key
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Table */}
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs">
        {loading ? (
          <div className="p-12 text-center text-sm text-slate-500">
            <RefreshCw size={20} className="animate-spin inline-block mr-2 text-blue-600" />
            Loading contacts and associations…
          </div>
        ) : error ? (
          <div className="p-8 text-center text-sm text-red-600 bg-red-50">{error}</div>
        ) : contacts.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500 space-y-3">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <Contact size={24} />
            </div>
            <p className="font-semibold text-slate-800">No contacts found</p>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              {search
                ? "Try searching for a different name, phone, or email address."
                : "Add your first contact person to organize relationships across leads, projects, and clients."}
            </p>
            {canManage && (
              <button
                type="button"
                onClick={handleOpenAdd}
                className={buttonPrimary + " mx-auto text-xs"}
              >
                <Plus size={14} /> Add First Contact
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/75 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3.5">Contact Person</th>
                  <th className="px-5 py-3.5">Communication</th>
                  <th className="px-5 py-3.5">Location</th>
                  <th className="px-5 py-3.5">Linked Records (Lead / Project / Client)</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {contacts.map((c) => {
                  const initials = c.name
                    .split(" ")
                    .map((n) => n[0])
                    .filter(Boolean)
                    .slice(0, 2)
                    .join("")
                    .toUpperCase() || "C";

                  const phoneDigits = (c.phone || "").replace(/\D/g, "");

                  return (
                    <tr key={c.id} className="hover:bg-slate-50/70 transition">
                      {/* Name & Initials */}
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-100 font-bold text-xs text-blue-700">
                            {initials}
                          </div>
                          <div>
                            <span className="font-bold text-slate-900 block">{c.name}</span>
                            <span className="text-[11px] text-slate-400">
                              Added {displayDate(c.createdAt)}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Communication Phone / WhatsApp / Email */}
                      <td className="px-5 py-4">
                        <div className="space-y-1">
                          {c.phone ? (
                            <div className="flex items-center gap-2">
                              <a
                                href={`tel:${c.phone}`}
                                className="font-mono text-xs font-semibold text-slate-800 hover:text-blue-600 flex items-center gap-1"
                              >
                                <Phone size={11} className="text-slate-400" />
                                {c.phone}
                              </a>
                              <a
                                href={`https://wa.me/${phoneDigits.length === 10 ? `91${phoneDigits}` : phoneDigits}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 hover:bg-emerald-100 border border-emerald-200"
                                title="Open WhatsApp Chat"
                              >
                                <MessageCircle size={10} />
                                <span>WA</span>
                              </a>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400 italic">No phone</span>
                          )}

                          {c.email ? (
                            <a
                              href={`mailto:${c.email}`}
                              className="text-xs text-blue-600 hover:underline flex items-center gap-1 truncate max-w-[220px]"
                            >
                              <Mail size={11} className="text-slate-400 shrink-0" />
                              <span className="truncate">{c.email}</span>
                            </a>
                          ) : null}
                        </div>
                      </td>

                      {/* Location */}
                      <td className="px-5 py-4">
                        <div className="text-xs text-slate-600">
                          {c.city || c.state ? (
                            <span className="flex items-center gap-1 font-medium">
                              <MapPin size={12} className="text-slate-400 shrink-0" />
                              {[c.city, c.state].filter(Boolean).join(", ")}
                            </span>
                          ) : (
                            <span className="text-slate-400 italic">—</span>
                          )}
                        </div>
                      </td>

                      {/* Linked Entities */}
                      <td className="px-5 py-4">
                        <div className="flex flex-wrap items-center gap-1.5 max-w-md">
                          {c.leads.map((l) => (
                            <div
                              key={l.id}
                              className="inline-flex items-center gap-1 rounded-lg bg-blue-50 border border-blue-200 px-2 py-1 text-[11px] font-semibold text-blue-800"
                            >
                              <Target size={11} className="text-blue-600" />
                              <Link
                                href={`/crm/leads?openLead=${encodeURIComponent(l.leadId)}&search=${encodeURIComponent(l.lead.name)}`}
                                className="hover:underline truncate max-w-[140px]"
                                title={`Lead: ${l.lead.name} (${l.role})`}
                              >
                                {l.lead.name}
                              </Link>
                              <span className="text-[10px] text-blue-600/70 font-medium">
                                ({l.role})
                              </span>
                              {canManage && (
                                <button
                                  type="button"
                                  onClick={() => handleUnlink(c.id, "LEAD", l.leadId, c.name)}
                                  className="text-blue-400 hover:text-rose-600 ml-0.5"
                                  title="Unlink from this lead"
                                >
                                  <X size={10} />
                                </button>
                              )}
                            </div>
                          ))}

                          {c.projectContacts.map((p) => (
                            <div
                              key={p.id}
                              className="inline-flex items-center gap-1 rounded-lg bg-purple-50 border border-purple-200 px-2 py-1 text-[11px] font-semibold text-purple-800"
                            >
                              <Briefcase size={11} className="text-purple-600" />
                              <Link
                                href={`/crm/projects?openProject=${encodeURIComponent(p.projectId)}&search=${encodeURIComponent(p.project.name)}`}
                                className="hover:underline truncate max-w-[140px]"
                                title={`Project: ${p.project.name} (${p.role})`}
                              >
                                {p.project.name}
                              </Link>
                              <span className="text-[10px] text-purple-600/70 font-medium">
                                ({p.role})
                              </span>
                              {canManage && (
                                <button
                                  type="button"
                                  onClick={() => handleUnlink(c.id, "PROJECT", p.projectId, c.name)}
                                  className="text-purple-400 hover:text-rose-600 ml-0.5"
                                  title="Unlink from this project"
                                >
                                  <X size={10} />
                                </button>
                              )}
                            </div>
                          ))}

                          {c.clientContacts.map((cl) => (
                            <div
                              key={cl.id}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 px-2 py-1 text-[11px] font-semibold text-emerald-800"
                            >
                              <Building2 size={11} className="text-emerald-600" />
                              <Link
                                href={`/crm/clients?openClient=${encodeURIComponent(cl.clientId)}&search=${encodeURIComponent(cl.client.name)}`}
                                className="hover:underline truncate max-w-[140px]"
                                title={`Client: ${cl.client.name} (${cl.role})`}
                              >
                                {cl.client.name}
                              </Link>
                              <span className="text-[10px] text-emerald-600/70 font-medium">
                                ({cl.role})
                              </span>
                              {canManage && (
                                <button
                                  type="button"
                                  onClick={() => handleUnlink(c.id, "CLIENT", cl.clientId, c.name)}
                                  className="text-emerald-400 hover:text-rose-600 ml-0.5"
                                  title="Unlink from this client"
                                >
                                  <X size={10} />
                                </button>
                              )}
                            </div>
                          ))}

                          {c.leads.length === 0 &&
                            c.projectContacts.length === 0 &&
                            c.clientContacts.length === 0 && (
                              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                                Unlinked Directory Contact
                              </span>
                            )}
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="px-5 py-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {canManage && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleOpenLinkModal(c)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition shadow-2xs"
                                title="Link contact to Lead, Project, or Client"
                              >
                                <LinkIcon size={12} className="text-blue-600" />
                                <span>Link</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleOpenEdit(c)}
                                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition"
                                title="Edit contact info"
                              >
                                <Edit2 size={13} />
                              </button>

                              <button
                                type="button"
                                onClick={() => setContactToDelete(c)}
                                className="rounded-lg border border-slate-200 p-1.5 text-rose-600 hover:bg-rose-50 transition"
                                title="Delete contact"
                              >
                                <Trash2 size={13} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination & Records Per Page */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-slate-200 bg-slate-50/60 px-5 py-3 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-3">
            <span>
              {meta.total > 0
                ? `Showing ${(meta.page - 1) * meta.limit + 1}–${Math.min(meta.page * meta.limit, meta.total)} of ${meta.total} contacts`
                : "No contacts found"}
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
              Page {meta.page} of {meta.totalPages}
            </span>
            <button
              type="button"
              disabled={page >= meta.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════════════════
          MODAL 1: ADD / EDIT CONTACT
      ══════════════════════════════════════════════════════════════════════════ */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4 animate-in fade-in">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
                  <User size={18} />
                </div>
                <h3 className="text-base font-bold text-slate-900">
                  {editingContact ? `Edit Contact: ${editingContact.name}` : "Add New Contact"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            {formError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                {formError}
              </div>
            )}

            <form onSubmit={handleFormSubmit} className="space-y-4">
              <div>
                <label className={labelClass}>Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Anand Sharma, Priya Patel"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>Phone Number</label>
                  <input
                    type="text"
                    placeholder="e.g. +91 98765 43210"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Email Address</label>
                  <input
                    type="email"
                    placeholder="e.g. contact@example.com"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>City / District</label>
                  <input
                    type="text"
                    placeholder="e.g. Ahmedabad, Mumbai"
                    value={formCity}
                    onChange={(e) => setFormCity(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>State / Region</label>
                  <input
                    type="text"
                    placeholder="e.g. Gujarat, Maharashtra"
                    value={formState}
                    onChange={(e) => setFormState(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className={labelClass}>Street Address / Premises (Optional)</label>
                <textarea
                  rows={2}
                  placeholder="e.g. Office 402, Trade Square, SG Highway"
                  value={formAddress}
                  onChange={(e) => setFormAddress(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className={buttonSecondary}
                  disabled={formSaving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={buttonPrimary}
                  disabled={formSaving}
                >
                  {formSaving ? "Saving…" : editingContact ? "Update Contact" : "Create Contact"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════════
          MODAL 2: LINK CONTACT TO ENTITY (LEAD / PROJECT / CLIENT)
      ══════════════════════════════════════════════════════════════════════════ */}
      {linkModalContact && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4 animate-in fade-in">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
                  <LinkIcon size={18} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Link Contact: {linkModalContact.name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Connect this contact to an active Lead, Project, or Client
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLinkModalContact(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            {linkError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                {linkError}
              </div>
            )}

            <form onSubmit={handleLinkSubmit} className="space-y-4">
              {/* Entity Type Picker */}
              <div>
                <label className={labelClass}>Link Target Section *</label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setLinkEntityType("LEAD");
                      setSelectedEntityId("");
                      setLinkRole("PRIMARY");
                    }}
                    className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition border ${
                      linkEntityType === "LEAD"
                        ? "border-blue-600 bg-blue-50 text-blue-700"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <Target size={14} />
                    <span>Lead</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLinkEntityType("PROJECT");
                      setSelectedEntityId("");
                      setLinkRole("Site Contact");
                    }}
                    className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition border ${
                      linkEntityType === "PROJECT"
                        ? "border-purple-600 bg-purple-50 text-purple-700"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <Briefcase size={14} />
                    <span>Project</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLinkEntityType("CLIENT");
                      setSelectedEntityId("");
                      setLinkRole("Client Contact");
                    }}
                    className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition border ${
                      linkEntityType === "CLIENT"
                        ? "border-emerald-600 bg-emerald-50 text-emerald-700"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <Building2 size={14} />
                    <span>Client</span>
                  </button>
                </div>
              </div>

              {/* Target Entity Search & Select */}
              <div>
                <label className={labelClass}>
                  Search & Select {linkEntityType === "LEAD" ? "Lead" : linkEntityType === "PROJECT" ? "Project" : "Client"} *
                </label>
                <div className="relative mb-2">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder={`Search ${linkEntityType.toLowerCase()}s by title / code…`}
                    value={linkEntitySearch}
                    onChange={(e) => setLinkEntitySearch(e.target.value)}
                    className={`${inputClass} pl-8 py-1.5 text-xs bg-slate-50`}
                  />
                </div>
                <div className="max-h-40 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100 bg-white">
                  {candidateEntities.length === 0 ? (
                    <p className="p-3 text-xs text-slate-400 text-center">
                      No matching {linkEntityType.toLowerCase()}s found.
                    </p>
                  ) : (
                    candidateEntities.map((ent) => (
                      <button
                        key={ent.id}
                        type="button"
                        onClick={() => setSelectedEntityId(ent.id)}
                        className={`w-full flex items-center justify-between p-2.5 text-left text-xs transition ${
                          selectedEntityId === ent.id
                            ? "bg-blue-50 font-bold text-blue-900"
                            : "hover:bg-slate-50 text-slate-700"
                        }`}
                      >
                        <div>
                          <p className="font-semibold">{ent.title}</p>
                          <p className="text-[11px] text-slate-400">{ent.subtitle}</p>
                        </div>
                        {selectedEntityId === ent.id && (
                          <Check size={14} className="text-blue-600 shrink-0" />
                        )}
                      </button>
                    ))
                  )}
                </div>
              </div>

              {/* Role & Primary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div>
                  <label className={labelClass}>Role / Relationship</label>
                  {linkEntityType === "LEAD" ? (
                    <select
                      value={linkRole}
                      onChange={(e) => setLinkRole(e.target.value)}
                      className={inputClass}
                    >
                      <option value="PRIMARY">Primary Contact</option>
                      <option value="CLIENT">Client</option>
                      <option value="BUILDING_OWNER">Building / Site Owner</option>
                      <option value="EVENT_PLANNER">Event Planner</option>
                      <option value="CONTRACTOR">Contractor / Agency</option>
                      <option value="OTHER">Other Representative</option>
                    </select>
                  ) : (
                    <input
                      type="text"
                      placeholder="e.g. Site In-Charge, Billing Lead"
                      value={linkRole}
                      onChange={(e) => setLinkRole(e.target.value)}
                      className={inputClass}
                    />
                  )}
                </div>

                <div className="flex items-center gap-2 sm:pt-6">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={linkIsPrimary}
                      onChange={(e) => setLinkIsPrimary(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 h-4 w-4 cursor-pointer"
                    />
                    <span>Set as Primary Contact</span>
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setLinkModalContact(null)}
                  className={buttonSecondary}
                  disabled={linkSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={buttonPrimary}
                  disabled={linkSubmitting || !selectedEntityId}
                >
                  {linkSubmitting ? "Linking…" : "Confirm Link"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Delete Modal */}
      <ConfirmModal
        open={Boolean(contactToDelete)}
        title="Delete Contact"
        body={`Are you sure you want to remove "${contactToDelete?.name}" from your contacts directory? All current associations to leads, projects, and clients will be archived.`}
        confirmLabel="Delete Contact"
        variant="danger"
        onCancel={() => setContactToDelete(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}

export default function ContactsPage() {
  return (
    <AuthGate>
      <ContactsContent />
    </AuthGate>
  );
}
