"use client";

import { useCallback, useEffect, useState, useMemo, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import AuthGate from "../../auth-gate";
import ClientDetailDrawer from "@/components/client-detail-drawer";
import ProjectDetailDrawer from "@/components/project-detail-drawer";
import ConfirmModal from "@/components/confirm-modal";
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
  Archive,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Briefcase,
  Building2,
  Calendar,
  Check,
  CheckSquare,
  ChevronDown,
  Download,
  Edit2,
  Eye,
  Filter,
  Kanban,
  List,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Trash2,
  User,
  UserCheck,
  Users,
  X,
} from "lucide-react";

type ClientItem = {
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
    isPrimary: boolean;
    contact: {
      id: string;
      name: string;
      phone: string | null;
      email: string | null;
    };
  }>;
  _count: {
    projects: number;
    contacts: number;
    files: number;
  };
};

type ClientResponse = {
  items: ClientItem[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  counts: {
    all: number;
    active: number;
    inactive: number;
    archived: number;
  };
};

function ClientsContent() {
  const searchParams = useSearchParams();
  const [viewMode, setViewMode] = useState<"table" | "cards">("table");
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [meta, setMeta] = useState({ page: 1, limit: 25, total: 0, totalPages: 1 });
  const [counts, setCounts] = useState({ all: 0, active: 0, inactive: 0, archived: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [cityFilter, setCityFilter] = useState("");
  const [registeredDateFrom, setRegisteredDateFrom] = useState("");
  const [registeredDateTo, setRegisteredDateTo] = useState("");
  const [sortBy, setSortBy] = useState("registeredDate");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  // Multi-select & Collective Actions
  const [selectedClientIds, setSelectedClientIds] = useState<string[]>([]);
  const [selectAllInFilter, setSelectAllInFilter] = useState(false);
  const [isBulkStatusModalOpen, setIsBulkStatusModalOpen] = useState(false);
  const [bulkStatusValue, setBulkStatusValue] = useState("Active");
  const [bulkStatusRemarks, setBulkStatusRemarks] = useState("");
  const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);
  const [bulkActionBusy, setBulkActionBusy] = useState(false);

  // Drawers / Central Modals
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [isProjectDrawerOpen, setIsProjectDrawerOpen] = useState(false);

  // Add / Edit Client Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<ClientItem | null>(null);
  const [formClientId, setFormClientId] = useState("");
  const [formName, setFormName] = useState("");
  const [formRegisteredDate, setFormRegisteredDate] = useState("");
  const [formType, setFormType] = useState("Individual");
  const [formPhone, setFormPhone] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formGst, setFormGst] = useState("");
  const [formAddress, setFormAddress] = useState("");
  const [formCity, setFormCity] = useState("");
  const [formState, setFormState] = useState("");
  const [formStatus, setFormStatus] = useState("Active");
  const [formNotes, setFormNotes] = useState("");
  const [contactRows, setContactRows] = useState<
    Array<{ contactId?: string; name: string; phone: string; email: string; role: string; isPrimary: boolean }>
  >([]);
  const [showDirectoryContactPicker, setShowDirectoryContactPicker] = useState(false);
  const [clientContactSearchQuery, setClientContactSearchQuery] = useState("");
  const [clientContactSearchResults, setClientContactSearchResults] = useState<
    Array<{ id: string; name: string; phone: string | null; email: string | null; city: string | null }>
  >([]);
  const [isSearchingClientContacts, setIsSearchingClientContacts] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Single delete
  const [clientToDelete, setClientToDelete] = useState<ClientItem | null>(null);

  // Customizable Enums
  const [typeOptions, setTypeOptions] = useState<Array<{ key: string; label: string }>>([
    { key: "Individual", label: "Individual" },
    { key: "Commercial", label: "Commercial" },
    { key: "Government", label: "Government" },
    { key: "Hospitality", label: "Hospitality" },
    { key: "Agency", label: "Agency" },
    { key: "Corporate", label: "Corporate" },
  ]);

  const [statusOptions, setStatusOptions] = useState<Array<{ key: string; label: string; color?: string | null }>>([
    { key: "Active", label: "Active", color: "bg-emerald-50 text-emerald-700" },
    { key: "Inactive", label: "Inactive", color: "bg-amber-50 text-amber-700" },
    { key: "Blocked", label: "Blocked", color: "bg-rose-50 text-rose-700" },
  ]);

  // Load custom enums
  const loadCustomOptions = useCallback(async () => {
    try {
      const [typeRes, statusRes] = await Promise.all([
        apiRequest<{ options: Array<{ key: string; label: string }> }>("/custom-fields/options?category=CLIENT_TYPE").catch(() => null),
        apiRequest<{ options: Array<{ key: string; label: string; color?: string | null }> }>("/custom-fields/options?category=CLIENT_STATUS").catch(() => null),
      ]);
      if (typeRes && typeRes.options && typeRes.options.length > 0) {
        setTypeOptions(typeRes.options);
      }
      if (statusRes && statusRes.options && statusRes.options.length > 0) {
        setStatusOptions(statusRes.options);
      }
    } catch {
      // Keep defaults
    }
  }, []);

  useEffect(() => {
    loadCustomOptions();
  }, [loadCustomOptions]);

  // Query API
  const loadClients = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const q = new URLSearchParams();
      q.set("page", String(meta.page));
      q.set("limit", String(meta.limit));
      if (search) q.set("search", search);
      if (statusFilter === "ARCHIVED") {
        q.set("archivedOnly", "true");
      } else if (statusFilter !== "ALL") {
        q.set("status", statusFilter);
      }
      if (typeFilter !== "ALL") q.set("type", typeFilter);
      if (cityFilter) q.set("city", cityFilter);
      if (registeredDateFrom) q.set("registeredDateFrom", registeredDateFrom);
      if (registeredDateTo) q.set("registeredDateTo", registeredDateTo);
      if (sortBy) q.set("sortBy", sortBy);
      if (sortOrder) q.set("sortOrder", sortOrder);

      const res = await apiRequest<ClientResponse>(`/clients?${q.toString()}`);
      setClients(res.items || []);
      setMeta(res.meta || { page: 1, limit: 25, total: 0, totalPages: 1 });
      setCounts(res.counts || { all: 0, active: 0, inactive: 0, archived: 0 });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load clients");
    } finally {
      setLoading(false);
    }
  }, [meta.page, meta.limit, search, statusFilter, typeFilter, cityFilter, registeredDateFrom, registeredDateTo, sortBy, sortOrder]);

  useEffect(() => {
    loadClients();
  }, [loadClients]);

  // Handle URL query params (search & openClient)
  useEffect(() => {
    const urlSearch = searchParams.get("search");
    if (urlSearch && urlSearch !== search) {
      setSearch(urlSearch);
    }
    const openId =
      searchParams.get("openClient") ||
      searchParams.get("clientId") ||
      searchParams.get("open") ||
      searchParams.get("id");
    if (openId) {
      setSelectedClientId(openId);
      setIsDrawerOpen(true);
    }
  }, [searchParams]);

  // Client directory contacts search effect
  useEffect(() => {
    if (!showDirectoryContactPicker) return;
    const timer = setTimeout(() => {
      setIsSearchingClientContacts(true);
      apiRequest<Array<{ id: string; name: string; phone: string | null; email: string | null; city: string | null }>>(
        `/crm/contacts/search?search=${encodeURIComponent(clientContactSearchQuery)}`
      )
        .then((res) => {
          setClientContactSearchResults(Array.isArray(res) ? res : []);
        })
        .catch(() => {
          setClientContactSearchResults([]);
        })
        .finally(() => {
          setIsSearchingClientContacts(false);
        });
    }, clientContactSearchQuery ? 250 : 0);
    return () => clearTimeout(timer);
  }, [showDirectoryContactPicker, clientContactSearchQuery]);

  // Selection calculations
  const isAllPageSelected =
    clients.length > 0 && clients.every((c) => selectedClientIds.includes(c.id));
  const isSomePageSelected =
    clients.some((c) => selectedClientIds.includes(c.id)) && !isAllPageSelected;
  const selectedCount = selectAllInFilter ? meta.total : selectedClientIds.length;

  const handleToggleSelectAllPage = () => {
    if (isAllPageSelected || selectAllInFilter) {
      setSelectedClientIds([]);
      setSelectAllInFilter(false);
    } else {
      const pageIds = clients.map((c) => c.id);
      setSelectedClientIds(Array.from(new Set([...selectedClientIds, ...pageIds])));
      setSelectAllInFilter(false);
    }
  };

  const handleSelectAllInFilter = () => {
    setSelectAllInFilter(true);
    setSelectedClientIds(clients.map((c) => c.id));
  };

  const handleToggleSelectClient = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setSelectAllInFilter(false);
    setSelectedClientIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleClearSelection = () => {
    setSelectedClientIds([]);
    setSelectAllInFilter(false);
  };

  // Header sort toggle
  const handleHeaderSort = (field: string) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortBy(field);
      setSortOrder("desc");
    }
    setMeta((m) => ({ ...m, page: 1 }));
  };

  // Collective Actions
  const handleBulkStatusSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedCount === 0) return;
    setBulkActionBusy(true);
    try {
      let idsToUpdate = selectedClientIds;
      if (selectAllInFilter) {
        const q = new URLSearchParams();
        q.set("page", "1");
        q.set("limit", "1000");
        if (search) q.set("search", search);
        if (statusFilter !== "ALL") q.set("status", statusFilter);
        if (typeFilter !== "ALL") q.set("type", typeFilter);
        if (cityFilter) q.set("city", cityFilter);
        if (registeredDateFrom) q.set("registeredDateFrom", registeredDateFrom);
        if (registeredDateTo) q.set("registeredDateTo", registeredDateTo);
        const allRes = await apiRequest<ClientResponse>(`/clients?${q.toString()}`);
        idsToUpdate = allRes.items.map((c) => c.id);
      }

      await Promise.all(
        idsToUpdate.map((id) =>
          apiRequest(`/clients/${id}`, {
            method: "PATCH",
            body: JSON.stringify({
              status: bulkStatusValue,
              ...(bulkStatusRemarks ? { notes: bulkStatusRemarks } : {}),
            }),
          })
        )
      );

      setIsBulkStatusModalOpen(false);
      setBulkStatusRemarks("");
      handleClearSelection();
      await loadClients();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to update clients");
    } finally {
      setBulkActionBusy(false);
    }
  };

  const handleBulkDeleteConfirm = async () => {
    if (selectedCount === 0) return;
    setBulkActionBusy(true);
    try {
      let idsToDelete = selectedClientIds;
      if (selectAllInFilter) {
        const q = new URLSearchParams();
        q.set("page", "1");
        q.set("limit", "1000");
        if (search) q.set("search", search);
        if (statusFilter !== "ALL") q.set("status", statusFilter);
        if (typeFilter !== "ALL") q.set("type", typeFilter);
        if (cityFilter) q.set("city", cityFilter);
        if (registeredDateFrom) q.set("registeredDateFrom", registeredDateFrom);
        if (registeredDateTo) q.set("registeredDateTo", registeredDateTo);
        const allRes = await apiRequest<ClientResponse>(`/clients?${q.toString()}`);
        idsToDelete = allRes.items.map((c) => c.id);
      }

      await Promise.all(
        idsToDelete.map((id) =>
          apiRequest(`/clients/${id}`, {
            method: "DELETE",
          })
        )
      );

      setIsBulkDeleteModalOpen(false);
      handleClearSelection();
      await loadClients();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to delete clients");
    } finally {
      setBulkActionBusy(false);
    }
  };

  const handleExportCSV = async () => {
    try {
      let exportItems: ClientItem[] = [];
      if (selectAllInFilter || (selectedClientIds.length === 0 && clients.length > 0)) {
        const q = new URLSearchParams();
        q.set("page", "1");
        q.set("limit", "1000");
        if (search) q.set("search", search);
        if (statusFilter === "ARCHIVED") {
          q.set("archivedOnly", "true");
        } else if (statusFilter !== "ALL") {
          q.set("status", statusFilter);
        }
        if (typeFilter !== "ALL") q.set("type", typeFilter);
        if (cityFilter) q.set("city", cityFilter);
        if (registeredDateFrom) q.set("registeredDateFrom", registeredDateFrom);
        if (registeredDateTo) q.set("registeredDateTo", registeredDateTo);
        const allRes = await apiRequest<ClientResponse>(`/clients?${q.toString()}`);
        exportItems = allRes.items;
      } else {
        exportItems = clients.filter((c) => selectedClientIds.includes(c.id));
      }

      if (exportItems.length === 0) {
        alert("No clients to export.");
        return;
      }

      const headers = [
        "SN",
        "Client ID",
        "Client Name",
        "Registered Date",
        "Type",
        "Mobile Number",
        "Email",
        "GST",
        "Address",
        "City",
        "State",
        "Status",
        "Projects Count",
      ];

      const csvRows = [headers.join(",")];
      exportItems.forEach((c, idx) => {
        const row = [
          idx + 1,
          `"${c.clientId || ""}"`,
          `"${(c.name || "").replace(/"/g, '""')}"`,
          `"${displayDate(c.registeredDate)}"`,
          `"${c.type || ""}"`,
          `"${c.phone || ""}"`,
          `"${c.email || ""}"`,
          `"${c.gstNumber || ""}"`,
          `"${(c.address || "").replace(/"/g, '""')}"`,
          `"${(c.city || "").replace(/"/g, '""')}"`,
          `"${(c.state || "").replace(/"/g, '""')}"`,
          `"${c.status || ""}"`,
          c._count?.projects || 0,
        ];
        csvRows.push(row.join(","));
      });

      const blob = new Blob([csvRows.join("\n")], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `clients_export_${new Date().toISOString().split("T")[0]}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      alert("Failed to export CSV: " + (err instanceof Error ? err.message : "Error"));
    }
  };

  // Add / Edit Modal Handlers
  const handleOpenAddModal = () => {
    setEditingClient(null);
    setFormClientId("");
    setFormName("");
    setFormRegisteredDate(new Date().toISOString().split("T")[0]);
    setFormType(typeOptions[0]?.key || "Individual");
    setFormPhone("");
    setFormEmail("");
    setFormGst("");
    setFormAddress("");
    setFormCity("");
    setFormState("");
    setFormStatus("Active");
    setFormNotes("");
    setShowDirectoryContactPicker(false);
    setClientContactSearchQuery("");
    setContactRows([{ name: "", phone: "", email: "", role: "Primary Contact", isPrimary: true }]);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (client: ClientItem, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setEditingClient(client);
    setFormClientId(client.clientId);
    setFormName(client.name);
    setFormRegisteredDate(client.registeredDate ? client.registeredDate.split("T")[0] : "");
    setFormType(client.type || "Individual");
    setFormPhone(client.phone || "");
    setFormEmail(client.email || "");
    setFormGst(client.gstNumber || "");
    setFormAddress(client.address || "");
    setFormCity(client.city || "");
    setFormState(client.state || "");
    setFormStatus(client.status || "Active");
    setFormNotes(client.notes || "");
    setContactRows([]);
    setShowDirectoryContactPicker(false);
    setClientContactSearchQuery("");
    setIsModalOpen(true);
  };

  const handleAddContactRow = () => {
    setContactRows((prev) => [
      ...prev,
      { name: "", phone: "", email: "", role: "Client Representative", isPrimary: prev.length === 0 },
    ]);
  };

  const handlePickDirectoryContact = (c: {
    id: string;
    name: string;
    phone: string | null;
    email: string | null;
  }) => {
    setContactRows((prev) => [
      ...prev,
      {
        contactId: c.id,
        name: c.name,
        phone: c.phone || "",
        email: c.email || "",
        role: "Client Representative",
        isPrimary: prev.length === 0,
      },
    ]);
    setShowDirectoryContactPicker(false);
    setClientContactSearchQuery("");
  };

  const handleRemoveContactRow = (index: number) => {
    setContactRows((prev) => prev.filter((_, i) => i !== index));
  };

  const handleContactRowChange = (index: number, field: string, value: string | boolean) => {
    setContactRows((prev) => {
      const next = [...prev];
      if (field === "isPrimary" && value === true) {
        next.forEach((r, i) => {
          r.isPrimary = i === index;
        });
      } else {
        (next[index] as any)[field] = value;
      }
      return next;
    });
  };

  const handleSaveClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      alert("Client name is required");
      return;
    }

    setSubmitting(true);
    try {
      const payload: any = {
        name: formName.trim(),
        type: formType,
        phone: formPhone.trim() || null,
        email: formEmail.trim() || null,
        gstNumber: formGst.trim() || null,
        address: formAddress.trim() || null,
        city: formCity.trim() || null,
        state: formState.trim() || null,
        status: formStatus,
        notes: formNotes.trim() || null,
        registeredDate: formRegisteredDate ? new Date(formRegisteredDate).toISOString() : null,
      };

      if (formClientId.trim()) {
        payload.clientId = formClientId.trim();
      }

      if (editingClient) {
        await apiRequest(`/clients/${editingClient.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        const validContacts = contactRows
          .filter((c) => c.contactId || c.name.trim())
          .map((c) => ({
            contactId: c.contactId || undefined,
            name: c.name.trim() || undefined,
            phone: c.phone.trim() || undefined,
            email: c.email.trim() || undefined,
            role: c.role.trim() || "Client Contact",
            isPrimary: c.isPrimary,
          }));

        if (validContacts.length > 0) {
          payload.contacts = validContacts;
        }

        await apiRequest("/clients", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }

      setIsModalOpen(false);
      await loadClients();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to save client");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteClient = async () => {
    if (!clientToDelete) return;
    try {
      await apiRequest(`/clients/${clientToDelete.id}`, {
        method: "DELETE",
      });
      setClientToDelete(null);
      await loadClients();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to delete client");
    }
  };

  const handleRestoreClient = async (id: string) => {
    if (!confirm("Are you sure you want to restore this client to active status?")) return;
    try {
      await apiRequest(`/clients/${id}/restore`, { method: "POST" });
      await loadClients();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to restore client");
    }
  };

  const handleBulkRestoreConfirm = async () => {
    if (!confirm(`Are you sure you want to restore ${selectedCount} selected client(s)?`)) return;
    setBulkActionBusy(true);
    try {
      let targetIds: string[] = [];
      if (selectAllInFilter) {
        const q = new URLSearchParams();
        q.set("page", "1");
        q.set("limit", "5000");
        if (search) q.set("search", search);
        if (statusFilter === "ARCHIVED") q.set("archivedOnly", "true");
        else if (statusFilter !== "ALL") q.set("status", statusFilter);
        const allRes = await apiRequest<ClientResponse>(`/clients?${q.toString()}`);
        targetIds = (allRes.items || []).map((c) => c.id);
      } else {
        targetIds = selectedClientIds;
      }
      await Promise.all(
        targetIds.map((id) =>
          apiRequest(`/clients/${id}/restore`, {
            method: "POST",
          }),
        ),
      );
      handleClearSelection();
      await loadClients();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to restore selected clients");
    } finally {
      setBulkActionBusy(false);
    }
  };

  const handleResetFilters = () => {
    setSearch("");
    setStatusFilter("ALL");
    setTypeFilter("ALL");
    setCityFilter("");
    setRegisteredDateFrom("");
    setRegisteredDateTo("");
    setSortBy("registeredDate");
    setSortOrder("desc");
    setMeta((m) => ({ ...m, page: 1 }));
  };

  // Active filters count
  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (search) count++;
    if (statusFilter !== "ALL") count++;
    if (typeFilter !== "ALL") count++;
    if (cityFilter) count++;
    if (registeredDateFrom || registeredDateTo) count++;
    if (!(sortBy === "registeredDate" && sortOrder === "desc")) count++;
    return count;
  }, [search, statusFilter, typeFilter, cityFilter, registeredDateFrom, registeredDateTo, sortBy, sortOrder]);

  return (
    <AuthGate>
      <div className="mx-auto w-full max-w-[1560px] px-3 py-6 sm:px-6 lg:px-8 space-y-6 pb-24 text-slate-800">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-md shadow-blue-500/20">
                <Building2 className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-2xl font-black tracking-tight text-slate-900">
                  Client Directory
                </h1>
                <p className="text-xs font-medium text-slate-500">
                  Manage accounts, contracts, contacts, and linked operations
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/crm/custom-fields"
              className="inline-flex h-10 items-center gap-2 px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 hover:border-slate-300 transition shrink-0"
            >
              <SlidersHorizontal className="h-4 w-4 text-slate-500" />
              <span>Custom Fields & Enums</span>
            </Link>

            <button
              onClick={() => void handleExportCSV()}
              className="inline-flex h-10 items-center gap-2 px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 hover:border-slate-300 transition shrink-0"
              title="Export all or selected clients to CSV"
            >
              <Download size={14} className="text-slate-500" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={() => void loadClients()}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-xs hover:bg-slate-50 hover:border-slate-300 transition shrink-0"
              title="Refresh client directory"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin text-blue-600" : ""}`} />
            </button>

            <button
              onClick={handleOpenAddModal}
              className="inline-flex h-10 items-center gap-2 px-4 rounded-xl bg-blue-600 text-xs font-semibold text-white shadow-sm hover:bg-blue-700 active:bg-blue-800 transition shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>Add New Client</span>
            </button>
          </div>
        </div>

        {/* Top Metric Cards */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <button
            type="button"
            onClick={() => {
              setStatusFilter("ALL");
              setMeta((m) => ({ ...m, page: 1 }));
            }}
            className={`rounded-2xl border p-4 text-left transition ${
              statusFilter === "ALL"
                ? "border-blue-500 bg-blue-50/50 ring-1 ring-blue-500 shadow-xs"
                : "border-slate-200 bg-white hover:border-slate-300 shadow-xs"
            }`}
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-500">Total Clients</p>
              <Users className="h-4 w-4 text-blue-500" />
            </div>
            <p className="mt-2 text-2xl font-black text-slate-900">{counts.all}</p>
          </button>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-500">Active Accounts</p>
              <div className="h-2.5 w-2.5 rounded-full bg-emerald-500 shadow-xs shadow-emerald-400" />
            </div>
            <p className="mt-2 text-2xl font-black text-emerald-600">{counts.active}</p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-500">Inactive / Paused</p>
              <div className="h-2.5 w-2.5 rounded-full bg-amber-500" />
            </div>
            <p className="mt-2 text-2xl font-black text-amber-600">{counts.inactive}</p>
          </div>

          <button
            type="button"
            onClick={() => {
              setStatusFilter((curr) => (curr === "ARCHIVED" ? "ALL" : "ARCHIVED"));
              setMeta((m) => ({ ...m, page: 1 }));
            }}
            className={`rounded-2xl border p-4 text-left transition ${
              statusFilter === "ARCHIVED"
                ? "border-amber-500 bg-amber-50/80 ring-2 ring-amber-500 shadow-xs"
                : "border-slate-200 bg-white hover:border-slate-300 shadow-xs"
            }`}
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-500">Archived</p>
              <Archive className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-2 text-2xl font-black text-amber-700">{counts.archived || 0}</p>
          </button>

          <div className="col-span-2 sm:col-span-1 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-500">Active Projects</p>
              <Briefcase className="h-4 w-4 text-indigo-500" />
            </div>
            <p className="mt-2 text-2xl font-black text-indigo-600">
              {clients.reduce((acc, c) => acc + (c._count?.projects || 0), 0)}
            </p>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="flex flex-1 flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[240px] max-w-md">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setMeta((m) => ({ ...m, page: 1 }));
                }}
                placeholder="Search by ID (CLI-20-1), Name, Mobile, City, Address..."
                className={inputClass + " pl-9 text-xs sm:text-sm"}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setMeta((m) => ({ ...m, page: 1 }));
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setMeta((m) => ({ ...m, page: 1 }));
              }}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-2xs hover:border-slate-400"
            >
              <option value="ALL">All Statuses</option>
              <option value="ARCHIVED">📦 Archived Clients ({counts.archived || 0})</option>
              {statusOptions.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>

            <select
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setMeta((m) => ({ ...m, page: 1 }));
              }}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-2xs hover:border-slate-400"
            >
              <option value="ALL">All Types</option>
              {typeOptions.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>

            <div className="relative">
              <MapPin className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={cityFilter}
                onChange={(e) => {
                  setCityFilter(e.target.value);
                  setMeta((m) => ({ ...m, page: 1 }));
                }}
                placeholder="Filter by city..."
                className={inputClass + " pl-8 text-xs max-w-[150px] py-1.5 shadow-2xs"}
              />
            </div>

            {/* Advanced Filters Button */}
            <button
              type="button"
              onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                showAdvancedFilters || registeredDateFrom || registeredDateTo || !(sortBy === "registeredDate" && sortOrder === "desc")
                  ? "border-blue-300 bg-blue-50 text-blue-700"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <SlidersHorizontal size={13} />
              <span>Filters</span>
              {activeFiltersCount > 0 && (
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-blue-600 text-[10px] font-bold text-white">
                  {activeFiltersCount}
                </span>
              )}
            </button>

            {/* Clear All Filters Button */}
            {activeFiltersCount > 0 && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-rose-600 transition"
                title="Clear all filters"
              >
                <X size={13} />
                Reset
              </button>
            )}
          </div>

          {/* Advanced Filters Panel */}
          {showAdvancedFilters && (
            <div className="mt-2 space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4 text-xs">
                {/* Registered Date From */}
                <div>
                  <label className={labelClass}>Registered Date From</label>
                  <input
                    type="date"
                    className={inputClass}
                    value={registeredDateFrom}
                    onChange={(e) => {
                      setRegisteredDateFrom(e.target.value);
                      setMeta((m) => ({ ...m, page: 1 }));
                    }}
                  />
                </div>

                {/* Registered Date To */}
                <div>
                  <label className={labelClass}>Registered Date To</label>
                  <input
                    type="date"
                    className={inputClass}
                    value={registeredDateTo}
                    onChange={(e) => {
                      setRegisteredDateTo(e.target.value);
                      setMeta((m) => ({ ...m, page: 1 }));
                    }}
                  />
                </div>

                {/* Sort By */}
                <div>
                  <label className={labelClass}>Sort Field</label>
                  <select
                    value={sortBy}
                    onChange={(e) => {
                      setSortBy(e.target.value);
                      setMeta((m) => ({ ...m, page: 1 }));
                    }}
                    className={inputClass}
                  >
                    <option value="registeredDate">Registered Date</option>
                    <option value="clientId">Client ID</option>
                    <option value="name">Client Name</option>
                    <option value="createdAt">Created At</option>
                  </select>
                </div>

                {/* Sort Order */}
                <div>
                  <label className={labelClass}>Sort Direction</label>
                  <select
                    value={sortOrder}
                    onChange={(e) => {
                      setSortOrder(e.target.value as any);
                      setMeta((m) => ({ ...m, page: 1 }));
                    }}
                    className={inputClass}
                  >
                    <option value="desc">Newest First (DESC)</option>
                    <option value="asc">Oldest First (ASC)</option>
                  </select>
                </div>
              </div>

              {/* Quick Date Presets Row */}
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200/60 text-xs">
                <span className="font-semibold text-slate-500 flex items-center gap-1">
                  <Calendar size={12} className="text-slate-400" /> Presets:
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const today = new Date().toISOString().split("T")[0];
                    setRegisteredDateFrom(today);
                    setRegisteredDateTo(today);
                    setMeta((m) => ({ ...m, page: 1 }));
                  }}
                  className="rounded-md bg-white border border-slate-200 px-2 py-0.5 hover:bg-slate-100 text-slate-700 font-medium"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const d = new Date();
                    d.setDate(d.getDate() - 7);
                    setRegisteredDateFrom(d.toISOString().split("T")[0]);
                    setRegisteredDateTo("");
                    setMeta((m) => ({ ...m, page: 1 }));
                  }}
                  className="rounded-md bg-white border border-slate-200 px-2 py-0.5 hover:bg-slate-100 text-slate-700 font-medium"
                >
                  Last 7 Days
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const d = new Date();
                    d.setDate(d.getDate() - 30);
                    setRegisteredDateFrom(d.toISOString().split("T")[0]);
                    setRegisteredDateTo("");
                    setMeta((m) => ({ ...m, page: 1 }));
                  }}
                  className="rounded-md bg-white border border-slate-200 px-2 py-0.5 hover:bg-slate-100 text-slate-700 font-medium"
                >
                  Last 30 Days
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const yearStart = `${new Date().getFullYear()}-01-01`;
                    setRegisteredDateFrom(yearStart);
                    setRegisteredDateTo("");
                    setMeta((m) => ({ ...m, page: 1 }));
                  }}
                  className="rounded-md bg-white border border-slate-200 px-2 py-0.5 hover:bg-slate-100 text-slate-700 font-medium"
                >
                  This Year
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRegisteredDateFrom("");
                    setRegisteredDateTo("");
                    setMeta((m) => ({ ...m, page: 1 }));
                  }}
                  className="rounded-md bg-white border border-slate-200 px-2 py-0.5 hover:bg-slate-100 text-slate-700 font-medium"
                >
                  All Time
                </button>
              </div>
            </div>
          )}

          {/* Active Filter Chips Ribbon */}
          {activeFiltersCount > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 text-xs">
              <span className="font-semibold text-slate-400">Active filters:</span>

              {search && (
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                  Search: "{search}"
                  <button type="button" onClick={() => setSearch("")}>
                    <X size={11} className="hover:text-rose-600" />
                  </button>
                </span>
              )}

              {statusFilter !== "ALL" && (
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                  Status: {statusFilter}
                  <button type="button" onClick={() => setStatusFilter("ALL")}>
                    <X size={11} className="hover:text-rose-600" />
                  </button>
                </span>
              )}

              {typeFilter !== "ALL" && (
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                  Type: {typeFilter}
                  <button type="button" onClick={() => setTypeFilter("ALL")}>
                    <X size={11} className="hover:text-rose-600" />
                  </button>
                </span>
              )}

              {cityFilter && (
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                  City: {cityFilter}
                  <button type="button" onClick={() => setCityFilter("")}>
                    <X size={11} className="hover:text-rose-600" />
                  </button>
                </span>
              )}

              {(registeredDateFrom || registeredDateTo) && (
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                  Reg: {registeredDateFrom || "start"} to {registeredDateTo || "end"}
                  <button
                    type="button"
                    onClick={() => {
                      setRegisteredDateFrom("");
                      setRegisteredDateTo("");
                    }}
                  >
                    <X size={11} className="hover:text-rose-600" />
                  </button>
                </span>
              )}

              {!(sortBy === "registeredDate" && sortOrder === "desc") && (
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 font-medium text-amber-800">
                  Sort: {sortBy} ({sortOrder})
                  <button
                    type="button"
                    onClick={() => {
                      setSortBy("registeredDate");
                      setSortOrder("desc");
                    }}
                  >
                    <X size={11} className="hover:text-rose-600" />
                  </button>
                </span>
              )}
            </div>
          )}
        </div>

        {/* Select All in Filter Banner */}
        {isAllPageSelected && meta.total > clients.length && (
          <div className="rounded-xl border border-blue-200 bg-blue-50/95 px-4 py-3 text-xs text-blue-900 flex flex-wrap items-center justify-between gap-2 shadow-2xs">
            <div className="flex items-center gap-2">
              <CheckSquare size={16} className="text-blue-600 shrink-0" />
              <span>
                {selectAllInFilter ? (
                  <>
                    All <strong>{meta.total}</strong> clients matching current filters are selected.
                  </>
                ) : (
                  <>
                    All <strong>{clients.length}</strong> clients on this page are selected.
                  </>
                )}
              </span>
            </div>
            <div>
              {selectAllInFilter ? (
                <button
                  type="button"
                  onClick={handleClearSelection}
                  className="font-bold underline text-blue-800 hover:text-blue-950"
                >
                  Clear selection
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSelectAllInFilter}
                  className="font-bold underline text-blue-800 hover:text-blue-950"
                >
                  Select all {meta.total} clients matching current filters
                </button>
              )}
            </div>
          </div>
        )}

        {/* Main View */}
        {loading ? (
          <div className="flex h-64 flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white">
            <RefreshCw className="h-7 w-7 animate-spin text-blue-600" />
            <p className="text-sm font-medium text-slate-500">Loading client directory...</p>
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-800">
            {error}
          </div>
        ) : clients.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 p-12 text-center bg-white">
            <Building2 className="mx-auto h-12 w-12 text-slate-400" />
            <h3 className="mt-3 text-base font-semibold text-slate-900">
              No clients found
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              {activeFiltersCount > 0
                ? "Try clearing your search query or filters."
                : "Add your first client to start managing projects and contacts."}
            </p>
            <button onClick={handleOpenAddModal} className={buttonPrimary + " mt-4 text-xs"}>
              <Plus className="mr-1.5 h-3.5 w-3.5" /> Add New Client
            </button>
          </div>
        ) : viewMode === "table" ? (
          /* Table View */
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] xl:min-w-full text-left text-sm border-collapse">
                <thead className="border-b border-slate-200 bg-slate-50/75 text-[11px] font-bold uppercase tracking-wider text-slate-500 select-none">
                  <tr>
                    <th className="w-10 px-3 py-3.5 text-center">
                      <input
                        type="checkbox"
                        aria-label="Select all on this page"
                        checked={isAllPageSelected || selectAllInFilter}
                        ref={(el) => {
                          if (el) el.indeterminate = isSomePageSelected && !selectAllInFilter;
                        }}
                        onChange={handleToggleSelectAllPage}
                        className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                      />
                    </th>
                    <th className="px-3 py-3.5 text-center w-10">SN</th>
                    <th
                      className="px-3 py-3.5 cursor-pointer hover:text-slate-900 transition"
                      onClick={() => handleHeaderSort("clientId")}
                    >
                      <div className="flex items-center gap-1">
                        <span>Client ID</span>
                        {sortBy === "clientId" && (sortOrder === "asc" ? <ArrowUp size={12} className="text-blue-600" /> : <ArrowDown size={12} className="text-blue-600" />)}
                      </div>
                    </th>
                    <th
                      className="px-3 py-3.5 cursor-pointer hover:text-slate-900 transition"
                      onClick={() => handleHeaderSort("name")}
                    >
                      <div className="flex items-center gap-1">
                        <span>Client Name</span>
                        {sortBy === "name" && (sortOrder === "asc" ? <ArrowUp size={12} className="text-blue-600" /> : <ArrowDown size={12} className="text-blue-600" />)}
                      </div>
                    </th>
                    <th
                      className="px-3 py-3.5 cursor-pointer hover:text-slate-900 transition"
                      onClick={() => handleHeaderSort("registeredDate")}
                    >
                      <div className="flex items-center gap-1">
                        <span>Registered Date</span>
                        {sortBy === "registeredDate" && (sortOrder === "asc" ? <ArrowUp size={12} className="text-blue-600" /> : <ArrowDown size={12} className="text-blue-600" />)}
                      </div>
                    </th>
                    <th className="px-3 py-3.5">Type</th>
                    <th className="px-3 py-3.5">Mobile Number</th>
                    <th className="px-3 py-3.5">Email</th>
                    <th className="px-3 py-3.5">GST</th>
                    <th className="px-3 py-3.5">Address</th>
                    <th className="px-3 py-3.5">Status</th>
                    <th className="px-3 py-3.5 text-center">Projects</th>
                    <th className="px-3 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {clients.map((c, idx) => {
                    const isSelected = selectedClientIds.includes(c.id) || selectAllInFilter;
                    return (
                      <tr
                        key={c.id}
                        onClick={() => {
                          setSelectedClientId(c.id);
                          setIsDrawerOpen(true);
                        }}
                        className={`cursor-pointer transition hover:bg-slate-50/80 ${
                          isSelected ? "bg-blue-50/70" : ""
                        }`}
                      >
                        <td
                          className="w-10 px-3 py-3 text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={(e) => handleToggleSelectClient(c.id, e as any)}
                            className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                          />
                        </td>
                        <td className="px-3 py-3 text-center font-mono text-xs text-slate-400">
                          {(meta.page - 1) * meta.limit + idx + 1}
                        </td>
                        <td className="px-3 py-3 font-mono text-xs font-bold text-blue-600 whitespace-nowrap">
                          {c.clientId}
                        </td>
                        <td className="px-3 py-3 font-semibold text-slate-900">
                          {c.name}
                        </td>
                        <td className="px-3 py-3 text-xs text-slate-600 whitespace-nowrap">
                          {displayDate(c.registeredDate)}
                        </td>
                        <td className="px-3 py-3 text-xs">
                          <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                            {c.type}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-xs text-slate-700 whitespace-nowrap font-mono">
                          {c.phone || "—"}
                        </td>
                        <td className="px-3 py-3 text-xs text-slate-500">
                          {c.email || "—"}
                        </td>
                        <td className="px-3 py-3 font-mono text-xs text-slate-500 whitespace-nowrap">
                          {c.gstNumber || "—"}
                        </td>
                        <td className="px-3 py-3 text-xs text-slate-600 max-w-[180px] truncate" title={c.address || c.city || ""}>
                          {c.address ? c.address : c.city ? c.city : "—"}
                        </td>
                        <td className="px-3 py-3 text-xs whitespace-nowrap">
                          {c.deletedAt ? (
                            <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold bg-rose-50 text-rose-700 ring-1 ring-rose-600/20">
                              <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                              Archived
                            </span>
                          ) : (
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                c.status === "Active"
                                  ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20"
                                  : c.status === "Blocked"
                                  ? "bg-rose-50 text-rose-700 ring-1 ring-rose-600/20"
                                  : "bg-amber-50 text-amber-700 ring-1 ring-amber-600/20"
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  c.status === "Active"
                                    ? "bg-emerald-500"
                                    : c.status === "Blocked"
                                    ? "bg-rose-500"
                                    : "bg-amber-500"
                                }`}
                              />
                              {c.status}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-center text-xs">
                          {c._count?.projects > 0 ? (
                            <span className="font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full text-[11px]">
                              {c._count.projects}
                            </span>
                          ) : (
                            <span className="text-slate-300">0</span>
                          )}
                        </td>
                        <td
                          className="px-3 py-3 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => {
                                setSelectedClientId(c.id);
                                setIsDrawerOpen(true);
                              }}
                              className={buttonGhost + " p-1 text-slate-500 hover:text-blue-600"}
                              title="View Client Details"
                            >
                              <Eye size={15} />
                            </button>
                            <button
                              onClick={(e) => handleOpenEditModal(c, e)}
                              className={buttonGhost + " p-1 text-slate-500 hover:text-amber-600"}
                              title="Edit Client"
                            >
                              <Pencil size={15} />
                            </button>
                            {c.deletedAt ? (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleRestoreClient(c.id);
                                }}
                                className={buttonGhost + " p-1 text-blue-600 hover:text-blue-800"}
                                title="Restore Client"
                              >
                                <RotateCcw size={15} />
                              </button>
                            ) : (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setClientToDelete(c);
                                }}
                                className={buttonGhost + " p-1 text-slate-500 hover:text-rose-600"}
                                title="Delete Client"
                              >
                                <Trash2 size={15} />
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
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-slate-200 bg-slate-50/60 px-5 py-3 text-xs text-slate-500">
              <div className="flex flex-wrap items-center gap-3">
                <span>
                  {meta.total > 0
                    ? `Showing ${(meta.page - 1) * meta.limit + 1}–${Math.min(meta.page * meta.limit, meta.total)} of ${meta.total} clients`
                    : "No clients found"}
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-400">Records per page:</span>
                  <select
                    value={meta.limit}
                    onChange={(e) =>
                      setMeta((m) => ({ ...m, limit: Number(e.target.value), page: 1 }))
                    }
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
                  disabled={meta.page <= 1}
                  onClick={() => setMeta((m) => ({ ...m, page: Math.max(1, m.page - 1) }))}
                  className={buttonSecondary + " text-xs py-1 px-2.5 disabled:opacity-40"}
                >
                  Previous
                </button>
                <span className="font-medium text-slate-700 px-2">
                  Page {meta.page} of {Math.max(meta.totalPages, 1)}
                </span>
                <button
                  type="button"
                  disabled={meta.page >= meta.totalPages}
                  onClick={() => setMeta((m) => ({ ...m, page: m.page + 1 }))}
                  className={buttonSecondary + " text-xs py-1 px-2.5 disabled:opacity-40"}
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {/* ── FLOATING COLLECTIVE ACTIONS TOOLBAR ── */}
        {selectedCount > 0 && (
          <div className="fixed bottom-6 left-1/2 z-40 -translate-x-1/2">
            <div className="flex items-center gap-3 rounded-2xl bg-slate-900 px-5 py-3 shadow-2xl ring-1 ring-slate-800 backdrop-blur-md">
              <div className="flex items-center gap-2 border-r border-slate-700 pr-3">
                <CheckSquare className="h-4 w-4 text-blue-400" />
                <span className="text-xs font-semibold text-slate-200">
                  {selectAllInFilter ? "All matching clients selected" : `${selectedCount} selected`}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {statusFilter === "ARCHIVED" ? (
                  <button
                    type="button"
                    onClick={() => void handleBulkRestoreConfirm()}
                    disabled={bulkActionBusy}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 transition shadow-xs disabled:opacity-50"
                    title="Restore selected clients to active"
                  >
                    <RotateCcw size={14} className={bulkActionBusy ? "animate-spin" : ""} />
                    <span>Restore Selected</span>
                  </button>
                ) : (
                  <>
                    {/* Action 1: Bulk Update Status */}
                    <button
                      type="button"
                      onClick={() => setIsBulkStatusModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 transition shadow-xs"
                      title="Update status for selected clients"
                    >
                      <RefreshCw size={14} />
                      <span>Update Status</span>
                    </button>

                    {/* Action 3: Delete Selected */}
                    <button
                      type="button"
                      onClick={() => setIsBulkDeleteModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600/90 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 transition shadow-xs"
                      title="Delete selected clients"
                    >
                      <Trash2 size={14} />
                      <span>Delete Selected</span>
                    </button>
                  </>
                )}

                {/* Action 2: Export CSV */}
                <button
                  type="button"
                  onClick={() => void handleExportCSV()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition shadow-2xs"
                  title="Export selected clients to CSV"
                >
                  <Download size={14} />
                  <span>Export CSV</span>
                </button>

                {/* Clear Selection */}
                <button
                  type="button"
                  onClick={handleClearSelection}
                  className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white px-2 py-1 transition ml-1"
                  title="Deselect all"
                >
                  <X size={14} />
                  <span>Clear</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── CLIENT DETAIL CENTRAL MODAL ── */}
        <ClientDetailDrawer
          clientId={selectedClientId}
          isOpen={isDrawerOpen}
          onClose={() => {
            setIsDrawerOpen(false);
            setSelectedClientId(null);
          }}
          onClientUpdated={loadClients}
          onOpenProject={(pId) => {
            setIsDrawerOpen(false);
            setSelectedProjectId(pId);
            setIsProjectDrawerOpen(true);
          }}
        />

        {/* ── PROJECT DETAIL CENTRAL MODAL ── */}
        <ProjectDetailDrawer
          projectId={selectedProjectId}
          isOpen={isProjectDrawerOpen}
          onClose={() => {
            setIsProjectDrawerOpen(false);
            setSelectedProjectId(null);
          }}
          onProjectUpdated={loadClients}
          onOpenClient={(cId) => {
            setIsProjectDrawerOpen(false);
            setSelectedClientId(cId);
            setIsDrawerOpen(true);
          }}
        />

        {/* ── ADD / EDIT CLIENT MODAL (Centered Dialog) ── */}
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
            <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-md">
                    <Building2 className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">
                      {editingClient ? "Edit Client" : "Add New Client"}
                    </h3>
                    <p className="text-xs text-slate-500">
                      Auto-sequences ID as CLI-YY-SN and stores client account details.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSaveClient} className="mt-5 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className={labelClass}>
                      Client ID <span className="text-xs text-slate-400">(Auto or Custom)</span>
                    </label>
                    <input
                      type="text"
                      value={formClientId}
                      onChange={(e) => setFormClientId(e.target.value)}
                      placeholder="e.g. CLI-20-1"
                      className={inputClass + " font-mono font-semibold text-blue-600"}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Client Name *</label>
                    <input
                      type="text"
                      required
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      placeholder="e.g. Sunny or Hotel Mid Town"
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className={labelClass}>Registered Date</label>
                    <input
                      type="date"
                      value={formRegisteredDate}
                      onChange={(e) => setFormRegisteredDate(e.target.value)}
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Client Type</label>
                    <select
                      value={formType}
                      onChange={(e) => setFormType(e.target.value)}
                      className={inputClass}
                    >
                      {typeOptions.map((t) => (
                        <option key={t.key} value={t.key}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className={labelClass}>Status</label>
                    <select
                      value={formStatus}
                      onChange={(e) => setFormStatus(e.target.value)}
                      className={inputClass}
                    >
                      {statusOptions.map((s) => (
                        <option key={s.key} value={s.key}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className={labelClass}>Mobile Number</label>
                    <input
                      type="tel"
                      value={formPhone}
                      onChange={(e) => setFormPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Email Address</label>
                    <input
                      type="email"
                      value={formEmail}
                      onChange={(e) => setFormEmail(e.target.value)}
                      placeholder="client@example.com"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>GST Number</label>
                    <input
                      type="text"
                      value={formGst}
                      onChange={(e) => setFormGst(e.target.value)}
                      placeholder="22AAAAA0000A1Z5"
                      className={inputClass + " uppercase"}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2">
                    <label className={labelClass}>Address</label>
                    <input
                      type="text"
                      value={formAddress}
                      onChange={(e) => setFormAddress(e.target.value)}
                      placeholder="Street, Landmark, Area"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>City / Location</label>
                    <input
                      type="text"
                      value={formCity}
                      onChange={(e) => setFormCity(e.target.value)}
                      placeholder="Chhapra, Patna..."
                      className={inputClass}
                    />
                  </div>
                </div>

                <div>
                  <label className={labelClass}>State</label>
                  <input
                    type="text"
                    value={formState}
                    onChange={(e) => setFormState(e.target.value)}
                    placeholder="Bihar, Uttar Pradesh..."
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Notes & Relationship History</label>
                  <textarea
                    rows={2}
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    placeholder="Key client preferences, special terms, background notes..."
                    className={inputClass}
                  />
                </div>

                {/* Inline Contacts for New Client */}
                {!editingClient && (
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
                      <div>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                          Initial Contacts (Client-Side)
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          Search and attach existing directory contacts or add new contacts.
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setShowDirectoryContactPicker((prev) => !prev);
                            setClientContactSearchQuery("");
                          }}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                            showDirectoryContactPicker
                              ? "bg-blue-600 text-white"
                              : "bg-blue-50 text-blue-700 hover:bg-blue-100"
                          }`}
                        >
                          <Search size={12} /> Search Existing
                        </button>
                        <button
                          type="button"
                          onClick={handleAddContactRow}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-200/80 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-300 transition"
                        >
                          <Plus size={12} /> Add New
                        </button>
                      </div>
                    </div>

                    {/* Directory Contact Search Dropdown / Box */}
                    {showDirectoryContactPicker && (
                      <div className="my-3 space-y-2 rounded-xl border border-blue-200 bg-white p-3 shadow-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-blue-900">Search Contact Directory</span>
                          <button
                            type="button"
                            onClick={() => setShowDirectoryContactPicker(false)}
                            className="text-xs text-slate-400 hover:text-slate-600"
                          >
                            Close
                          </button>
                        </div>
                        <div className="relative">
                          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                          <input
                            type="text"
                            value={clientContactSearchQuery}
                            onChange={(e) => setClientContactSearchQuery(e.target.value)}
                            placeholder="Type name, phone, or email to search..."
                            className={inputClass + " pl-8 py-1.5 text-xs"}
                            autoFocus
                          />
                        </div>
                        <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100 bg-slate-50/50">
                          {isSearchingClientContacts ? (
                            <p className="p-3 text-center text-xs text-slate-500">Searching contacts...</p>
                          ) : clientContactSearchResults.length > 0 ? (
                            clientContactSearchResults.map((c) => (
                              <div
                                key={c.id}
                                onClick={() => handlePickDirectoryContact(c)}
                                className="p-2 cursor-pointer flex items-center justify-between text-xs transition hover:bg-blue-50"
                              >
                                <div>
                                  <p className="font-semibold text-slate-900">{c.name}</p>
                                  <p className="text-[10px] text-slate-500">
                                    {[c.phone, c.email, c.city].filter(Boolean).join(" · ") || "No details"}
                                  </p>
                                </div>
                                <span className="text-[11px] font-semibold text-blue-600">Select →</span>
                              </div>
                            ))
                          ) : (
                            <p className="p-2.5 text-center text-xs text-slate-500">
                              {clientContactSearchQuery ? "No matching contacts." : "Type above to search directory."}
                            </p>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Contacts List */}
                    <div className="space-y-2 mt-2">
                      {contactRows.map((c, i) => (
                        <div
                          key={i}
                          className="flex flex-wrap sm:flex-nowrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-2.5 shadow-2xs"
                        >
                          {c.contactId ? (
                            <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                              <div className="h-7 w-7 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-[11px] shrink-0">
                                {c.name.slice(0, 2).toUpperCase()}
                              </div>
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-xs text-slate-900">{c.name}</span>
                                  <span className="rounded bg-blue-50 px-1.5 py-0.2 text-[10px] font-semibold text-blue-700">
                                    Directory
                                  </span>
                                </div>
                                <p className="text-[10px] text-slate-500">
                                  {[c.phone, c.email].filter(Boolean).join(" · ") || "No details"}
                                </p>
                              </div>
                            </div>
                          ) : (
                            <>
                              <input
                                type="text"
                                placeholder="Contact Name *"
                                value={c.name}
                                onChange={(e) => handleContactRowChange(i, "name", e.target.value)}
                                className={inputClass + " py-1 text-xs flex-1 min-w-[130px]"}
                              />
                              <input
                                type="tel"
                                placeholder="Phone"
                                value={c.phone}
                                onChange={(e) => handleContactRowChange(i, "phone", e.target.value)}
                                className={inputClass + " py-1 text-xs max-w-[130px]"}
                              />
                              <input
                                type="email"
                                placeholder="Email"
                                value={c.email}
                                onChange={(e) => handleContactRowChange(i, "email", e.target.value)}
                                className={inputClass + " py-1 text-xs max-w-[150px]"}
                              />
                            </>
                          )}

                          <input
                            type="text"
                            placeholder="Role / Title"
                            value={c.role}
                            onChange={(e) => handleContactRowChange(i, "role", e.target.value)}
                            className={inputClass + " py-1 text-xs max-w-[140px]"}
                          />
                          <label className="flex items-center gap-1 text-[11px] text-slate-600 cursor-pointer whitespace-nowrap">
                            <input
                              type="radio"
                              name="primaryContactRadio"
                              checked={c.isPrimary}
                              onChange={() => handleContactRowChange(i, "isPrimary", true)}
                            />
                            Primary
                          </label>
                          <button
                            type="button"
                            onClick={() => handleRemoveContactRow(i)}
                            className="text-slate-400 hover:text-rose-600 p-1"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-4 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className={buttonSecondary}
                  >
                    Cancel
                  </button>
                  <button type="submit" disabled={submitting} className={buttonPrimary}>
                    {submitting ? "Saving..." : editingClient ? "Update Client" : "Create Client"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ── MODAL: Collective Update Status ── */}
        {isBulkStatusModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
            <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <RefreshCw className="h-5 w-5 text-blue-600" />
                  <h3 className="font-bold text-slate-900">Update Status for {selectedCount} Clients</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsBulkStatusModalOpen(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleBulkStatusSubmit} className="mt-4 space-y-4">
                <div>
                  <label className={labelClass}>New Status *</label>
                  <select
                    value={bulkStatusValue}
                    onChange={(e) => setBulkStatusValue(e.target.value)}
                    className={inputClass}
                  >
                    {statusOptions.map((s) => (
                      <option key={s.key} value={s.key}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className={labelClass}>Remarks / Notes (Optional)</label>
                  <textarea
                    rows={2}
                    value={bulkStatusRemarks}
                    onChange={(e) => setBulkStatusRemarks(e.target.value)}
                    placeholder="Reason or activity note for bulk status change..."
                    className={inputClass}
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsBulkStatusModalOpen(false)}
                    className={buttonSecondary}
                  >
                    Cancel
                  </button>
                  <button type="submit" disabled={bulkActionBusy} className={buttonPrimary}>
                    {bulkActionBusy ? "Updating..." : `Apply to ${selectedCount} Clients`}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ── MODAL: Collective Delete Confirmation ── */}
        <ConfirmModal
          open={isBulkDeleteModalOpen}
          title="Delete Selected Clients"
          body={`Are you sure you want to delete ${selectedCount} selected client(s)? This will remove client profile records.`}
          confirmLabel="Delete All"
          variant="danger"
          busy={bulkActionBusy}
          onConfirm={handleBulkDeleteConfirm}
          onCancel={() => setIsBulkDeleteModalOpen(false)}
        />

        {/* ── MODAL: Single Client Delete Confirmation ── */}
        <ConfirmModal
          open={Boolean(clientToDelete)}
          title="Delete Client"
          body={`Are you sure you want to delete client "${clientToDelete?.name}" (${clientToDelete?.clientId})?`}
          confirmLabel="Delete"
          variant="danger"
          onConfirm={handleDeleteClient}
          onCancel={() => setClientToDelete(null)}
        />
      </div>
    </AuthGate>
  );
}

export default function ClientsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center bg-slate-50">
          <RefreshCw className="h-6 w-6 animate-spin text-blue-600" />
        </div>
      }
    >
      <ClientsContent />
    </Suspense>
  );
}
