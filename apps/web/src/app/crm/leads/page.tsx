"use client";

import { useCallback, useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import AuthGate, { useAuth } from "../../auth-gate";
import RecordDetailDrawer from "../../record-detail-drawer";
import ConfirmModal from "@/components/confirm-modal";
import BudgetaryBuilderModal from "@/components/budgetary-builder-modal";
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
  Archive,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Building,
  Calculator,
  Calendar,
  Check,
  CheckSquare,
  ChevronDown,
  Download,
  Eye,
  Filter,
  IndianRupee,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Target,
  Trash2,
  Upload,
  User,
  UserCheck,
  Users,
  X,
} from "lucide-react";

type Lead = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  city: string | null;
  state: string | null;
  address: string | null;
  eventType: string | null;
  eventDate: string | null;
  eventDurationDays: number | null;
  budgetMin: number | null;
  budgetMax: number | null;
  installationType: string | null;
  lightingTypes: string[];
  status: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  source: { id: string; name: string; code: string; type: string } | null;
  management: {
    id: string;
    assignedTo: { id: string; loginCode: string; displayName: string | null } | null;
  } | null;
  contacts: Array<{
    id: string;
    isPrimary: boolean;
    contact: { id: string; name: string; phone: string | null; email: string | null };
  }>;
  _count: {
    followUps: number;
    meetings: number;
    files: number;
  };
};

type LeadListResponse = {
  items: Lead[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

const LEAD_STATUSES = [
  { value: "NEW", label: "New Lead" },
  { value: "CONTACTED", label: "Contacted" },
  { value: "QUALIFIED", label: "Qualified" },
  { value: "NOT_QUALIFIED", label: "Not Qualified" },
  { value: "SITE_VISIT", label: "Site Visit" },
  { value: "QUOTATION_SENT", label: "Proposal / Quote Sent" },
  { value: "NEGOTIATION", label: "In Negotiation" },
  { value: "WON", label: "Won" },
  { value: "LOST", label: "Lost" },
  { value: "ON_HOLD", label: "On Hold" },
  { value: "ARCHIVED", label: "📦 Archived Leads" },
];

function formatLeadStatus(status: string | null | undefined): string {
  if (!status) return "New Lead";
  const found = LEAD_STATUSES.find((s) => s.value === status);
  if (found) return found.label;
  return status.replace(/_/g, " ");
}

const BUDGET_PRESETS = [
  { label: "All Budgets", min: "", max: "" },
  { label: "Under ₹1L", min: "", max: "100000" },
  { label: "₹1L - ₹3L", min: "100000", max: "300000" },
  { label: "₹3L - ₹5L", min: "300000", max: "500000" },
  { label: "₹5L - ₹10L", min: "500000", max: "1000000" },
  { label: "₹10L+", min: "1000000", max: "" },
];

const POPULAR_EVENT_TYPES = [
  "Wedding",
  "Corporate Event",
  "Exhibition",
  "Birthday Party",
  "Concert",
  "Private Gathering",
];

function statusColor(status: string) {
  switch (status) {
    case "NEW":
      return "bg-blue-50 text-blue-700 ring-blue-700/10";
    case "WON":
      return "bg-emerald-50 text-emerald-700 ring-emerald-700/10";
    case "LOST":
      return "bg-rose-50 text-rose-700 ring-rose-700/10";
    case "NOT_QUALIFIED":
      return "bg-slate-100 text-slate-700 ring-slate-600/10";
    case "QUALIFIED":
    case "QUOTATION_SENT":
      return "bg-purple-50 text-purple-700 ring-purple-700/10";
    case "SITE_VISIT":
    case "NEGOTIATION":
      return "bg-amber-50 text-amber-700 ring-amber-700/10";
    default:
      return "bg-slate-50 text-slate-700 ring-slate-700/10";
  }
}

function formatCurrencyINR(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return "—";
  const num = Number(amount);
  if (Number.isNaN(num)) return "—";
  if (num >= 10000000) {
    return `₹${(num / 10000000).toFixed(num % 10000000 === 0 ? 0 : 2)} Cr`;
  }
  if (num >= 100000) {
    return `₹${(num / 100000).toFixed(num % 100000 === 0 ? 0 : 1)}L`;
  }
  if (num >= 1000) {
    return `₹${(num / 1000).toFixed(num % 1000 === 0 ? 0 : 0)}K`;
  }
  return `₹${num.toLocaleString("en-IN")}`;
}

function formatBudgetRange(min: number | null | undefined, max: number | null | undefined): string {
  if (min && max) {
    if (min === max) return formatCurrencyINR(min);
    return `${formatCurrencyINR(min)} – ${formatCurrencyINR(max)}`;
  }
  if (min) return `From ${formatCurrencyINR(min)}`;
  if (max) return `Up to ${formatCurrencyINR(max)}`;
  return "—";
}

function LeadsContent() {
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const isCrmManager = Boolean(
    user?.isSystemAccount ||
    user?.roles?.includes("admin") ||
    user?.loginCode === "RCX00000" ||
    user?.permissions?.includes("leads.manage") ||
    user?.permissions?.includes("leads.assign")
  );
  const canClaim = isCrmManager || Boolean(user?.permissions?.includes("leads.claim"));

  const [leads, setLeads] = useState<Lead[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Filters & Sorting state — Default to newest leads on top (recent)
  const [sortBy, setSortBy] = useState<string>("createdAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [stateFilter, setStateFilter] = useState("");
  const [eventTypeFilter, setEventTypeFilter] = useState("");
  const [installationTypeFilter, setInstallationTypeFilter] = useState("");
  const [assigneeFilter, setAssigneeFilter] = useState("");
  const [budgetMin, setBudgetMin] = useState("");
  const [budgetMax, setBudgetMax] = useState("");
  const [createdFrom, setCreatedFrom] = useState("");
  const [createdTo, setCreatedTo] = useState("");
  const [eventDateFrom, setEventDateFrom] = useState("");
  const [eventDateTo, setEventDateTo] = useState("");
  const [hasFollowUp, setHasFollowUp] = useState<string>("");
  const [hasMeeting, setHasMeeting] = useState<string>("");
  const [includeArchived, setIncludeArchived] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  // UI state
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  // Aux data
  const [sources, setSources] = useState<Array<{ id: string; name: string; code: string }>>([]);
  const [accounts, setAccounts] = useState<Array<{ id: string; displayName: string | null; loginCode: string }>>([]);
  const [installationOptions, setInstallationOptions] = useState<
    Array<{ id: string; key: string; label: string; color?: string | null }>
  >([
    { id: "rental", key: "RENTAL", label: "Rental", color: "#3b82f6" },
    { id: "permanent", key: "PERMANENT", label: "Permanent", color: "#10b981" },
  ]);
  const [lightingOptions, setLightingOptions] = useState<
    Array<{ id: string; key: string; label: string; color?: string | null }>
  >([
    { id: "pixel", key: "PIXEL", label: "Pixel" },
    { id: "gobo", key: "GOBO", label: "Gobo" },
    { id: "projector", key: "PROJECTOR", label: "Projector" },
    { id: "par_light", key: "PAR_LIGHT", label: "Par Light" },
    { id: "rope_light", key: "ROPE_LIGHT", label: "Rope Light" },
  ]);

  // Drawer
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [drawerTab, setDrawerTab] = useState<
    "data" | "files" | "activities" | "followups" | "meetings" | "contacts" | "management" | "submission" | "audit"
  >("data");

  // Modal: Create / Edit Lead
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<Lead | null>(null);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const [formData, setFormData] = useState({
    name: "",
    phone: "",
    email: "",
    city: "",
    state: "",
    address: "",
    sourceId: "",
    status: "NEW",
    eventType: "",
    eventDate: "",
    budgetMin: "",
    budgetMax: "",
    installationType: "",
    lightingTypes: [] as string[],
    buildingSize: "",
    buildingLocation: "",
    area: "",
    areaUnit: "sq ft",
    summaryNote: "",
    assignedToAccountId: "",
  });

  const [showLeadContactSearch, setShowLeadContactSearch] = useState(false);
  const [leadContactSearchQuery, setLeadContactSearchQuery] = useState("");
  const [leadContactSearchResults, setLeadContactSearchResults] = useState<
    Array<{ id: string; name: string; phone: string | null; email: string | null; city: string | null }>
  >([]);
  const [isSearchingLeadContacts, setIsSearchingLeadContacts] = useState(false);

  // Confirm Modal (Archive / Restore)
  const [confirmModal, setConfirmModal] = useState<{
    open: boolean;
    leadId: string;
    leadName: string;
    action: "archive" | "restore";
  }>({
    open: false,
    leadId: "",
    leadName: "",
    action: "archive",
  });
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [budgetaryLead, setBudgetaryLead] = useState<any>(null);

  // ── BULK / COLLECTIVE ACTIONS STATE ──
  const [selectedLeadIds, setSelectedLeadIds] = useState<string[]>([]);
  const [selectAllInFilter, setSelectAllInFilter] = useState(false);

  const [bulkAssignModalOpen, setBulkAssignModalOpen] = useState(false);
  const [bulkAssigneeId, setBulkAssigneeId] = useState("");
  const [bulkAssignNote, setBulkAssignNote] = useState("");

  const [bulkStatusModalOpen, setBulkStatusModalOpen] = useState(false);
  const [bulkStatus, setBulkStatus] = useState("CONTACT_PENDING");
  const [bulkStatusRemarks, setBulkStatusRemarks] = useState("");

  const [bulkArchiveModalOpen, setBulkArchiveModalOpen] = useState(false);
  const [bulkRestoreModalOpen, setBulkRestoreModalOpen] = useState(false);

  const [bulkProgress, setBulkProgress] = useState<{
    busy: boolean;
    actionTitle: string;
    completed: number;
    total: number;
  } | null>(null);

  // Load leads with all query params
  const fetchLeads = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.append("search", search.trim());
      if (statusFilter === "ARCHIVED") {
        params.append("archivedOnly", "true");
      } else {
        if (statusFilter) params.append("status", statusFilter);
        if (includeArchived) params.append("includeDeleted", "true");
      }
      if (sourceFilter) params.append("sourceId", sourceFilter);
      if (cityFilter.trim()) params.append("city", cityFilter.trim());
      if (stateFilter.trim()) params.append("state", stateFilter.trim());
      if (eventTypeFilter.trim()) params.append("eventType", eventTypeFilter.trim());
      if (installationTypeFilter.trim()) params.append("installationType", installationTypeFilter.trim());

      if (assigneeFilter === "unassigned") params.append("unassigned", "true");
      else if (assigneeFilter === "my") params.append("assignedToAccountId", user?.accountId || "my");
      else if (assigneeFilter) params.append("assignedToAccountId", assigneeFilter);

      if (budgetMin.trim()) params.append("budgetMin", budgetMin.trim());
      if (budgetMax.trim()) params.append("budgetMax", budgetMax.trim());

      if (createdFrom.trim()) params.append("createdFrom", createdFrom.trim());
      if (createdTo.trim()) params.append("createdTo", createdTo.trim());

      if (eventDateFrom.trim()) params.append("eventDateFrom", eventDateFrom.trim());
      if (eventDateTo.trim()) params.append("eventDateTo", eventDateTo.trim());

      if (hasFollowUp === "yes") params.append("hasFollowUp", "true");
      else if (hasFollowUp === "no") params.append("hasFollowUp", "false");

      if (hasMeeting === "yes") params.append("hasMeeting", "true");
      else if (hasMeeting === "no") params.append("hasMeeting", "false");

      params.append("sortBy", sortBy);
      params.append("sortOrder", sortOrder);
      params.append("page", page.toString());
      params.append("limit", pageSize.toString());

      const res = await apiRequest<LeadListResponse>(`/crm/leads?${params.toString()}`);
      setLeads(res.items || []);
      setTotal(res.total || 0);
      setTotalPages(res.totalPages || 1);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load leads");
    } finally {
      setLoading(false);
    }
  }, [
    search,
    statusFilter,
    sourceFilter,
    cityFilter,
    stateFilter,
    eventTypeFilter,
    installationTypeFilter,
    assigneeFilter,
    budgetMin,
    budgetMax,
    createdFrom,
    createdTo,
    eventDateFrom,
    eventDateTo,
    hasFollowUp,
    hasMeeting,
    includeArchived,
    sortBy,
    sortOrder,
    page,
    pageSize,
  ]);

  useEffect(() => {
    void fetchLeads();
  }, [fetchLeads]);

  // Handle URL query params (search & openLead)
  useEffect(() => {
    const urlSearch = searchParams.get("search");
    if (urlSearch && urlSearch !== search) {
      setSearch(urlSearch);
    }
    const openId =
      searchParams.get("openLead") ||
      searchParams.get("leadId") ||
      searchParams.get("open") ||
      searchParams.get("id");
    if (openId) {
      setSelectedLeadId(openId);
    }
  }, [searchParams]);

  useEffect(() => {
    if (!showLeadContactSearch) return;
    const timer = setTimeout(() => {
      setIsSearchingLeadContacts(true);
      apiRequest<Array<{ id: string; name: string; phone: string | null; email: string | null; city: string | null }>>(
        `/crm/contacts/search?search=${encodeURIComponent(leadContactSearchQuery)}`
      )
        .then((res) => {
          setLeadContactSearchResults(Array.isArray(res) ? res : []);
        })
        .catch(() => {
          setLeadContactSearchResults([]);
        })
        .finally(() => {
          setIsSearchingLeadContacts(false);
        });
    }, leadContactSearchQuery ? 250 : 0);
    return () => clearTimeout(timer);
  }, [showLeadContactSearch, leadContactSearchQuery]);

  const handleSelectContactForLead = (c: {
    id: string;
    name: string;
    phone: string | null;
    email: string | null;
    city: string | null;
  }) => {
    setFormData((prev) => ({
      ...prev,
      name: c.name,
      phone: c.phone || prev.phone,
      email: c.email || prev.email,
      city: c.city || prev.city,
    }));
    setShowLeadContactSearch(false);
    setLeadContactSearchQuery("");
  };

  // Load sources, accounts, and dynamic custom field options
  useEffect(() => {
    void apiRequest<{ items?: Array<{ id: string; name: string; code: string }>; data?: Array<{ id: string; name: string; code: string }> }>("/crm/sources?limit=100")
      .then((res) => setSources(res.items || res.data || []))
      .catch(() => {});

    void apiRequest<any>("/crm/leads/assignees")
      .then((res) => {
        const list = Array.isArray(res) ? res : res.items || res.data || [];
        setAccounts(list);
      })
      .catch(() => {});

    // Load dynamic custom options for Installation Types and Lighting Fixtures
    void apiRequest<Array<{ id: string; key: string; label: string; color?: string | null }>>(
      "/crm/custom-options?category=INSTALLATION_TYPE",
    )
      .then((items) => {
        if (Array.isArray(items) && items.length > 0) {
          setInstallationOptions(items);
        }
      })
      .catch(() => {});

    void apiRequest<Array<{ id: string; key: string; label: string; color?: string | null }>>(
      "/crm/custom-options?category=LIGHTING_FIXTURE_TYPE",
    )
      .then((items) => {
        if (Array.isArray(items) && items.length > 0) {
          setLightingOptions(items);
        }
      })
      .catch(() => {});
  }, []);



  // Quick sort change handler
  const handleSortSelection = (value: string) => {
    const [field, order] = value.split(":");
    setSortBy(field);
    setSortOrder((order as "asc" | "desc") || "desc");
    setPage(1);
  };

  // Header column toggle sort handler
  const handleHeaderSort = (field: string) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortBy(field);
      // Sensible initial direction
      setSortOrder(field === "createdAt" || field === "budget" || field === "budgetMax" || field === "updatedAt" ? "desc" : "asc");
    }
    setPage(1);
  };

  // Reset all filters to default
  const handleResetFilters = () => {
    setSearch("");
    setStatusFilter("");
    setSourceFilter("");
    setCityFilter("");
    setStateFilter("");
    setEventTypeFilter("");
    setInstallationTypeFilter("");
    setAssigneeFilter("");
    setBudgetMin("");
    setBudgetMax("");
    setCreatedFrom("");
    setCreatedTo("");
    setEventDateFrom("");
    setEventDateTo("");
    setHasFollowUp("");
    setHasMeeting("");
    setIncludeArchived(false);
    setSortBy("createdAt");
    setSortOrder("desc");
    setPage(1);
  };

  // Count active non-default filters
  const activeFiltersCount = [
    Boolean(search.trim()),
    Boolean(statusFilter),
    Boolean(sourceFilter),
    Boolean(cityFilter.trim()),
    Boolean(stateFilter.trim()),
    Boolean(eventTypeFilter.trim()),
    Boolean(installationTypeFilter.trim()),
    Boolean(assigneeFilter),
    Boolean(budgetMin.trim() || budgetMax.trim()),
    Boolean(createdFrom.trim() || createdTo.trim()),
    Boolean(eventDateFrom.trim() || eventDateTo.trim()),
    Boolean(hasFollowUp),
    Boolean(hasMeeting),
    includeArchived,
    !(sortBy === "createdAt" && sortOrder === "desc"),
  ].filter(Boolean).length;

  const handleOpenCreate = () => {
    setEditingLead(null);
    setFormData({
      name: "",
      phone: "",
      email: "",
      city: "",
      state: "",
      address: "",
      sourceId: "",
      status: "NEW",
      eventType: "",
      eventDate: "",
      budgetMin: "",
      budgetMax: "",
      installationType: "",
      lightingTypes: [],
      buildingSize: "",
      buildingLocation: "",
      area: "",
      areaUnit: "sq ft",
      summaryNote: "",
      assignedToAccountId: "",
    });
    setFormError("");
    setIsFormOpen(true);
  };

  const handleOpenEdit = (lead: Lead) => {
    setEditingLead(lead);
    setFormData({
      name: lead.name,
      phone: lead.phone || "",
      email: lead.email || "",
      city: lead.city || "",
      state: lead.state || "",
      address: lead.address || "",
      sourceId: lead.source?.id || "",
      status: lead.status,
      eventType: lead.eventType || "",
      eventDate: lead.eventDate ? lead.eventDate.split("T")[0] : "",
      budgetMin: lead.budgetMin !== null ? String(lead.budgetMin) : "",
      budgetMax: lead.budgetMax !== null ? String(lead.budgetMax) : "",
      installationType: lead.installationType || "",
      lightingTypes: Array.isArray(lead.lightingTypes) ? lead.lightingTypes : [],
      buildingSize: "",
      buildingLocation: "",
      area: "",
      areaUnit: "sq ft",
      summaryNote: "",
      assignedToAccountId: lead.management?.assignedTo?.id || "",
    });
    setFormError("");
    setIsFormOpen(true);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormSubmitting(true);
    setFormError("");
    try {
      const payload: Record<string, unknown> = {
        name: formData.name.trim(),
        phone: formData.phone.trim() || null,
        email: formData.email.trim() || null,
        city: formData.city.trim() || null,
        state: formData.state.trim() || null,
        address: formData.address.trim() || null,
        sourceId: formData.sourceId || null,
        status: formData.status,
        eventType: formData.eventType.trim() || null,
        eventDate: formData.eventDate || null,
        budgetMin: formData.budgetMin ? Number(formData.budgetMin) : null,
        budgetMax: formData.budgetMax ? Number(formData.budgetMax) : null,
        installationType: formData.installationType.trim() || null,
        lightingTypes: formData.lightingTypes,
        buildingSize: formData.buildingSize.trim() || null,
        buildingLocation: formData.buildingLocation.trim() || null,
        area: formData.area ? Number(formData.area) : null,
        areaUnit: formData.areaUnit || null,
        summaryNote: formData.summaryNote.trim() || null,
      };

      if (!editingLead) {
        payload.assignedToAccountId = formData.assignedToAccountId || undefined;
        await apiRequest("/crm/leads", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      } else {
        // Pure lead info editing: status and assignment are actions, exclude them here
        delete payload.status;
        delete payload.assignedToAccountId;
        await apiRequest(`/crm/leads/${editingLead.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      }

      setIsFormOpen(false);
      await fetchLeads();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : "Failed to save lead");
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleConfirmAction = async () => {
    setConfirmBusy(true);
    try {
      if (confirmModal.action === "archive") {
        await apiRequest(`/crm/leads/${confirmModal.leadId}`, { method: "DELETE" });
      } else {
        await apiRequest(`/crm/leads/${confirmModal.leadId}/restore`, { method: "POST" });
      }
      setConfirmModal({ open: false, leadId: "", leadName: "", action: "archive" });
      await fetchLeads();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Action failed");
    } finally {
      setConfirmBusy(false);
    }
  };

  // ── BULK / COLLECTIVE ACTIONS LOGIC ──
  const selectedCount = selectAllInFilter ? total : selectedLeadIds.length;
  const isAllPageSelected =
    leads.length > 0 && leads.every((l) => selectedLeadIds.includes(l.id));
  const isSomePageSelected =
    leads.some((l) => selectedLeadIds.includes(l.id)) && !isAllPageSelected;

  const handleToggleSelectAllPage = () => {
    if (isAllPageSelected || selectAllInFilter) {
      setSelectedLeadIds([]);
      setSelectAllInFilter(false);
    } else {
      const pageIds = leads.map((l) => l.id);
      setSelectedLeadIds(Array.from(new Set([...selectedLeadIds, ...pageIds])));
    }
  };

  const handleToggleSelectLead = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setSelectAllInFilter(false);
    setSelectedLeadIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectAllInFilter = () => {
    setSelectAllInFilter(true);
  };

  const handleClearSelection = () => {
    setSelectedLeadIds([]);
    setSelectAllInFilter(false);
  };

  // Resolve target lead IDs (either selected on page or all matching current query)
  const getAllTargetLeadIds = async (): Promise<string[]> => {
    if (!selectAllInFilter) {
      return selectedLeadIds;
    }
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.append("search", search.trim());
      if (statusFilter) params.append("status", statusFilter);
      if (sourceFilter) params.append("sourceId", sourceFilter);
      if (cityFilter.trim()) params.append("city", cityFilter.trim());
      if (stateFilter.trim()) params.append("state", stateFilter.trim());
      if (eventTypeFilter.trim()) params.append("eventType", eventTypeFilter.trim());
      if (installationTypeFilter.trim()) params.append("installationType", installationTypeFilter.trim());
      if (budgetMin.trim()) params.append("budgetMin", budgetMin.trim());
      if (budgetMax.trim()) params.append("budgetMax", budgetMax.trim());
      if (createdFrom.trim()) params.append("createdFrom", createdFrom.trim());
      if (createdTo.trim()) params.append("createdTo", createdTo.trim());
      if (eventDateFrom.trim()) params.append("eventDateFrom", eventDateFrom.trim());
      if (eventDateTo.trim()) params.append("eventDateTo", eventDateTo.trim());
      if (hasFollowUp === "yes") params.append("hasFollowUp", "true");
      else if (hasFollowUp === "no") params.append("hasFollowUp", "false");
      if (hasMeeting === "yes") params.append("hasMeeting", "true");
      else if (hasMeeting === "no") params.append("hasMeeting", "false");
      if (includeArchived) params.append("includeDeleted", "true");
      if (assigneeFilter === "unassigned") params.append("unassigned", "true");
      else if (assigneeFilter) params.append("assignedToAccountId", assigneeFilter);

      params.append("limit", "5000");
      params.append("page", "1");
      const res = await apiRequest<LeadListResponse>(`/crm/leads?${params.toString()}`);
      return (res.items || []).map((l) => l.id);
    } catch {
      return selectedLeadIds;
    }
  };

  // Chunked batch execution engine with real-time progress
  const executeBulkAction = async (
    actionTitle: string,
    worker: (leadId: string) => Promise<unknown>
  ) => {
    const targetIds = await getAllTargetLeadIds();
    if (targetIds.length === 0) return;

    setBulkProgress({
      busy: true,
      actionTitle,
      completed: 0,
      total: targetIds.length,
    });

    const chunkSize = 10;
    let completed = 0;

    for (let i = 0; i < targetIds.length; i += chunkSize) {
      const chunk = targetIds.slice(i, i + chunkSize);
      await Promise.all(
        chunk.map(async (id) => {
          try {
            await worker(id);
          } catch (err) {
            console.error(`Failed bulk worker for lead ${id}:`, err);
          }
        })
      );
      completed += chunk.length;
      setBulkProgress({
        busy: true,
        actionTitle,
        completed: Math.min(completed, targetIds.length),
        total: targetIds.length,
      });
    }

    setBulkProgress(null);
    handleClearSelection();
    await fetchLeads();
  };

  // Collective Action 1: Assign
  const handleBulkAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBulkAssignModalOpen(false);
    const targetId = bulkAssigneeId || null;
    const note = bulkAssignNote.trim() || null;
    const assignedName =
      accounts.find((a) => a.id === targetId)?.displayName ||
      accounts.find((a) => a.id === targetId)?.loginCode ||
      "Unassigned";

    await executeBulkAction(`Assigning leads to ${assignedName}`, async (leadId) => {
      await apiRequest(`/crm/leads/${leadId}/management`, {
        method: "PATCH",
        body: JSON.stringify({
          assignedToAccountId: targetId,
          managementNote: note,
        }),
      });
    });
    setBulkAssigneeId("");
    setBulkAssignNote("");
  };

  // Collective Action 2: Update Status
  const handleBulkStatusSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBulkStatusModalOpen(false);
    const newStatus = bulkStatus;
    const remarks = bulkStatusRemarks.trim();

    await executeBulkAction(
      `Updating status to ${formatLeadStatus(newStatus)}`,
      async (leadId) => {
        await apiRequest(`/crm/leads/${leadId}`, {
          method: "PATCH",
          body: JSON.stringify({ status: newStatus }),
        });
        if (remarks) {
          await apiRequest(`/crm/leads/${leadId}/activities/notes`, {
            method: "POST",
            body: JSON.stringify({
              type: "STATUS_CHANGED",
              note: `Bulk update: ${remarks}`,
            }),
          });
        }
      }
    );
    setBulkStatusRemarks("");
  };

  // Collective Action 3: Archive
  const handleBulkArchiveConfirm = async () => {
    setBulkArchiveModalOpen(false);
    await executeBulkAction("Archiving selected leads", async (leadId) => {
      await apiRequest(`/crm/leads/${leadId}`, { method: "DELETE" });
    });
  };

  // Collective Action 4: Restore
  const handleBulkRestoreConfirm = async () => {
    setBulkRestoreModalOpen(false);
    await executeBulkAction("Restoring selected leads", async (leadId) => {
      await apiRequest(`/crm/leads/${leadId}/restore`, { method: "POST" });
    });
  };

  // Collective Action 5: Export CSV
  const handleExportCSV = async () => {
    let targetLeads: Lead[] = [];
    if (selectAllInFilter) {
      try {
        const params = new URLSearchParams();
        if (search.trim()) params.append("search", search.trim());
        if (statusFilter === "ARCHIVED") {
          params.append("archivedOnly", "true");
        } else {
          if (statusFilter) params.append("status", statusFilter);
          if (includeArchived) params.append("includeDeleted", "true");
        }
        if (sourceFilter) params.append("sourceId", sourceFilter);
        if (cityFilter.trim()) params.append("city", cityFilter.trim());
        if (stateFilter.trim()) params.append("state", stateFilter.trim());
        if (eventTypeFilter.trim()) params.append("eventType", eventTypeFilter.trim());
        if (budgetMin.trim()) params.append("budgetMin", budgetMin.trim());
        if (budgetMax.trim()) params.append("budgetMax", budgetMax.trim());
        if (createdFrom.trim()) params.append("createdFrom", createdFrom.trim());
        if (createdTo.trim()) params.append("createdTo", createdTo.trim());
        if (assigneeFilter === "unassigned") params.append("unassigned", "true");
        else if (assigneeFilter) params.append("assignedToAccountId", assigneeFilter);

        params.append("limit", "5000");
        params.append("page", "1");
        const res = await apiRequest<LeadListResponse>(`/crm/leads?${params.toString()}`);
        targetLeads = res.items || [];
      } catch {
        targetLeads = leads.filter((l) => selectedLeadIds.includes(l.id));
      }
    } else {
      targetLeads = leads.filter((l) => selectedLeadIds.includes(l.id));
    }

    if (targetLeads.length === 0) return;

    const headers = [
      "Lead Name",
      "Phone",
      "Email",
      "Status",
      "City",
      "State",
      "Event Type",
      "Event Date",
      "Budget Min",
      "Budget Max",
      "Assignee",
      "Created Date",
    ];

    const escapeCSV = (val: unknown) => {
      if (val === null || val === undefined) return '""';
      const s = String(val).replace(/"/g, '""');
      return `"${s}"`;
    };

    const rows = targetLeads.map((l) => [
      escapeCSV(l.name),
      escapeCSV(l.phone || ""),
      escapeCSV(l.email || ""),
      escapeCSV(l.status),
      escapeCSV(l.city || ""),
      escapeCSV(l.state || ""),
      escapeCSV(l.eventType || ""),
      escapeCSV(l.eventDate ? displayDate(l.eventDate) : ""),
      escapeCSV(l.budgetMin || ""),
      escapeCSV(l.budgetMax || ""),
      escapeCSV(
        l.management?.assignedTo?.displayName ||
          l.management?.assignedTo?.loginCode ||
          "Unassigned"
      ),
      escapeCSV(displayDateTime(l.createdAt)),
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `rcx_leads_export_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleClaimLead = async (leadId: string) => {
    if (!user?.accountId) return;
    try {
      await apiRequest(`/crm/leads/${leadId}/management`, {
        method: "PATCH",
        body: JSON.stringify({
          assignedToAccountId: user.accountId,
        }),
      });
      await fetchLeads();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to claim lead.");
    }
  };

  const selectedLead = leads.find((l) => l.id === selectedLeadId);

  return (
    <div className="mx-auto w-full max-w-[1560px] px-3 py-6 sm:px-6 lg:px-8 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Leads Workspace
              </h1>
              <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
                {total.toLocaleString()} {total === 1 ? "Lead" : "Leads"}
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              Inquiries, customer pipelines, event bookings, budgets, and sales assignments.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <Link
              href="/crm/custom-fields"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 hover:text-slate-900"
              title="Manage Custom Field Enums and Merge Options"
            >
              <SlidersHorizontal size={15} className="text-blue-600" />
              <span>Custom Fields & Enums</span>
            </Link>
            <button
              type="button"
              onClick={() => void fetchLeads()}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 shadow-xs transition hover:bg-slate-50"
              title="Refresh"
            >
              <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            </button>
            <button
              type="button"
              onClick={handleOpenCreate}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-800"
            >
              <Plus size={16} />
              Create Lead
            </button>
          </div>
        </div>

        {/* Filter & Sort Bar */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
          {/* Main Controls Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            {/* Search */}
            <div className="relative lg:col-span-2">
              <Search
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                placeholder="Search name, phone, email, notes…"
                className={`${inputClass} pl-10 pr-8`}
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setPage(1);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {/* Status */}
            <select
              className={inputClass}
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Statuses</option>
              {LEAD_STATUSES.map((st) => (
                <option key={st.value} value={st.value}>
                  {st.label}
                </option>
              ))}
            </select>

            {/* Source */}
            <select
              className={inputClass}
              value={sourceFilter}
              onChange={(e) => {
                setSourceFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Sources</option>
              <option value="none">Direct / No Source</option>
              {sources.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.code})
                </option>
              ))}
            </select>


            {/* Assignee */}
            <select
              className={inputClass}
              value={assigneeFilter}
              onChange={(e) => {
                setAssigneeFilter(e.target.value);
                setPage(1);
              }}
            >
              {isCrmManager ? (
                <>
                  <option value="">All Assignments</option>
                  <option value="my">⭐ Assigned to Me</option>
                  <option value="unassigned">⚠️ Unassigned (Pool)</option>
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.loginCode} · {acc.displayName || "User"}
                    </option>
                  ))}
                </>
              ) : (
                <>
                  <option value="">All My & Unassigned Leads</option>
                  <option value="my">⭐ Assigned to Me</option>
                  <option value="unassigned">⚠️ Unassigned (Pool)</option>
                </>
              )}
            </select>

            {/* Sort Selector */}
            <div className="relative">
              <select
                className={`${inputClass} font-medium text-slate-800 bg-slate-50/60`}
                value={`${sortBy}:${sortOrder}`}
                onChange={(e) => handleSortSelection(e.target.value)}
                title="Sort Order"
              >
                <option value="createdAt:desc">✨ Newest Leads (Recent)</option>
                <option value="createdAt:asc">🕒 Oldest Leads First</option>
                <option value="updatedAt:desc">🔄 Recently Updated</option>
                <option value="budget:desc">💰 Budget: High to Low</option>
                <option value="budgetMin:asc">💰 Budget: Low to High</option>
                <option value="eventDate:asc">📅 Event Date (Soonest)</option>
                <option value="eventDate:desc">📅 Event Date (Furthest)</option>
                <option value="name:asc">🔤 Client Name (A → Z)</option>
                <option value="name:desc">🔤 Client Name (Z → A)</option>
                <option value="city:asc">🏙️ City (A → Z)</option>
                <option value="status:asc">📊 Status (A → Z)</option>
              </select>
            </div>
          </div>

          {/* Quick Budget Presets & Filter Toggle Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs">
            {/* Quick Budget Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-slate-500 mr-1 flex items-center gap-1">
                <IndianRupee size={12} className="text-slate-400" /> Budget:
              </span>
              {BUDGET_PRESETS.map((p) => {
                const isActive = budgetMin === p.min && budgetMax === p.max;
                return (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setBudgetMin(p.min);
                      setBudgetMax(p.max);
                      setPage(1);
                    }}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                      isActive
                        ? "bg-blue-600 text-white shadow-xs"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            {/* Toggle Advanced Filters Button & Counter */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 font-medium transition ${
                  showAdvancedFilters || activeFiltersCount > 0
                    ? "bg-blue-50 text-blue-700 ring-1 ring-blue-700/20"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <SlidersHorizontal size={13} />
                <span>Filters & Options</span>
                {activeFiltersCount > 0 && (
                  <span className="ml-1 rounded-full bg-blue-600 text-white px-1.5 py-0.2 text-[10px] font-bold">
                    {activeFiltersCount}
                  </span>
                )}
                <ChevronDown
                  size={13}
                  className={`transition-transform duration-200 ${
                    showAdvancedFilters ? "rotate-180" : ""
                  }`}
                />
              </button>

              {activeFiltersCount > 0 && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="text-slate-500 hover:text-rose-600 transition underline underline-offset-2"
                >
                  Reset all
                </button>
              )}
            </div>
          </div>

          {/* Advanced Filters Expandable Drawer/Section */}
          {showAdvancedFilters && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/75 p-4 space-y-4 animate-in fade-in slide-in-from-top-2 duration-200">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* Custom Budget Inputs */}
                <div>
                  <label className={labelClass}>Min Budget (₹)</label>
                  <input
                    type="number"
                    placeholder="e.g. 50000"
                    className={inputClass}
                    value={budgetMin}
                    onChange={(e) => {
                      setBudgetMin(e.target.value);
                      setPage(1);
                    }}
                  />
                </div>

                <div>
                  <label className={labelClass}>Max Budget (₹)</label>
                  <input
                    type="number"
                    placeholder="e.g. 500000"
                    className={inputClass}
                    value={budgetMax}
                    onChange={(e) => {
                      setBudgetMax(e.target.value);
                      setPage(1);
                    }}
                  />
                </div>

                {/* Location Filters */}
                <div>
                  <label className={labelClass}>City</label>
                  <input
                    type="text"
                    placeholder="Filter by city…"
                    className={inputClass}
                    value={cityFilter}
                    onChange={(e) => {
                      setCityFilter(e.target.value);
                      setPage(1);
                    }}
                  />
                </div>

                <div>
                  <label className={labelClass}>State / Region</label>
                  <input
                    type="text"
                    placeholder="Filter by state…"
                    className={inputClass}
                    value={stateFilter}
                    onChange={(e) => {
                      setStateFilter(e.target.value);
                      setPage(1);
                    }}
                  />
                </div>

                {/* Date Created Filter (Recent) */}
                <div>
                  <label className={labelClass}>Created From (Recent)</label>
                  <input
                    type="date"
                    className={inputClass}
                    value={createdFrom}
                    onChange={(e) => {
                      setCreatedFrom(e.target.value);
                      setPage(1);
                    }}
                  />
                </div>

                <div>
                  <label className={labelClass}>Created To</label>
                  <input
                    type="date"
                    className={inputClass}
                    value={createdTo}
                    onChange={(e) => {
                      setCreatedTo(e.target.value);
                      setPage(1);
                    }}
                  />
                </div>

                {/* Event Date Filter */}
                <div>
                  <label className={labelClass}>Event Date From</label>
                  <input
                    type="date"
                    className={inputClass}
                    value={eventDateFrom}
                    onChange={(e) => {
                      setEventDateFrom(e.target.value);
                      setPage(1);
                    }}
                  />
                </div>

                <div>
                  <label className={labelClass}>Event Date To</label>
                  <input
                    type="date"
                    className={inputClass}
                    value={eventDateTo}
                    onChange={(e) => {
                      setEventDateTo(e.target.value);
                      setPage(1);
                    }}
                  />
                </div>

                {/* Event Type */}
                <div>
                  <label className={labelClass}>Event Type</label>
                  <input
                    type="text"
                    placeholder="e.g. Wedding, Corporate"
                    className={inputClass}
                    value={eventTypeFilter}
                    onChange={(e) => {
                      setEventTypeFilter(e.target.value);
                      setPage(1);
                    }}
                  />
                  <div className="mt-1 flex flex-wrap gap-1">
                    {POPULAR_EVENT_TYPES.slice(0, 3).map((et) => (
                      <button
                        key={et}
                        type="button"
                        onClick={() => {
                          setEventTypeFilter(et);
                          setPage(1);
                        }}
                        className="text-[10px] text-slate-500 hover:text-blue-600 bg-white rounded px-1.5 py-0.5 border border-slate-200"
                      >
                        +{et}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Installation Type Filter */}
                <div>
                  <label className={labelClass}>Installation Type</label>
                  <select
                    className={inputClass}
                    value={installationTypeFilter}
                    onChange={(e) => {
                      setInstallationTypeFilter(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="">All Installation Types</option>
                    {installationOptions.map((opt) => (
                      <option key={opt.id} value={opt.label}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Pending Follow-ups */}
                <div>
                  <label className={labelClass}>Pending Follow-ups</label>
                  <select
                    className={inputClass}
                    value={hasFollowUp}
                    onChange={(e) => {
                      setHasFollowUp(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="">All Follow-up States</option>
                    <option value="yes">Has Pending Follow-ups</option>
                    <option value="no">No Pending Follow-ups</option>
                  </select>
                </div>

                {/* Scheduled Meetings */}
                <div>
                  <label className={labelClass}>Meetings</label>
                  <select
                    className={inputClass}
                    value={hasMeeting}
                    onChange={(e) => {
                      setHasMeeting(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="">All Meeting States</option>
                    <option value="yes">Has Scheduled Meetings</option>
                    <option value="no">No Scheduled Meetings</option>
                  </select>
                </div>

                {/* Archived Checkbox */}
                <div className="flex items-center pt-6">
                  <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={includeArchived}
                      onChange={(e) => {
                        setIncludeArchived(e.target.checked);
                        setPage(1);
                      }}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>Include archived leads</span>
                  </label>
                </div>
              </div>

              {/* Quick Date Presets Row */}
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/60 text-xs">
                <span className="font-semibold text-slate-500 flex items-center gap-1">
                  <Calendar size={12} className="text-slate-400" /> Recent Presets:
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const today = new Date().toISOString().split("T")[0];
                    setCreatedFrom(today);
                    setCreatedTo(today);
                    setPage(1);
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
                    setCreatedFrom(d.toISOString().split("T")[0]);
                    setCreatedTo("");
                    setPage(1);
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
                    setCreatedFrom(d.toISOString().split("T")[0]);
                    setCreatedTo("");
                    setPage(1);
                  }}
                  className="rounded-md bg-white border border-slate-200 px-2 py-0.5 hover:bg-slate-100 text-slate-700 font-medium"
                >
                  Last 30 Days
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCreatedFrom("2026-10-01");
                    setCreatedTo("2026-10-31");
                    setPage(1);
                  }}
                  className="rounded-md bg-white border border-slate-200 px-2 py-0.5 hover:bg-slate-100 text-slate-700 font-medium"
                >
                  October 2026
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCreatedFrom("2026-01-01");
                    setCreatedTo("2026-12-31");
                    setPage(1);
                  }}
                  className="rounded-md bg-white border border-slate-200 px-2 py-0.5 hover:bg-slate-100 text-slate-700 font-medium"
                >
                  Year 2026
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCreatedFrom("");
                    setCreatedTo("");
                    setPage(1);
                  }}
                  className="rounded-md bg-white border border-slate-200 px-2 py-0.5 hover:bg-slate-100 text-slate-500"
                >
                  Clear Date
                </button>
              </div>
            </div>
          )}

          {/* Active Filter Chips Ribbon */}
          {activeFiltersCount > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs text-slate-600">
              <span className="font-semibold text-slate-400">Active:</span>

              {/* Status */}
              {statusFilter && (
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                  Status: {formatLeadStatus(statusFilter)}
                  <button type="button" onClick={() => setStatusFilter("")}>
                    <X size={11} className="hover:text-rose-600" />
                  </button>
                </span>
              )}

              {/* Source */}
              {sourceFilter && (
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                  Source:{" "}
                  {sourceFilter === "none"
                    ? "Direct / No Source"
                    : sources.find((s) => s.id === sourceFilter)?.name || "Selected Source"}
                  <button type="button" onClick={() => setSourceFilter("")}>
                    <X size={11} className="hover:text-rose-600" />
                  </button>
                </span>
              )}


              {/* Budget */}
              {(budgetMin || budgetMax) && (
                <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 font-medium text-blue-700">
                  Budget: {budgetMin ? `₹${Number(budgetMin).toLocaleString("en-IN")}` : "0"} –{" "}
                  {budgetMax ? `₹${Number(budgetMax).toLocaleString("en-IN")}` : "∞"}
                  <button
                    type="button"
                    onClick={() => {
                      setBudgetMin("");
                      setBudgetMax("");
                    }}
                  >
                    <X size={11} className="hover:text-rose-600" />
                  </button>
                </span>
              )}

              {/* City */}
              {cityFilter && (
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                  City: {cityFilter}
                  <button type="button" onClick={() => setCityFilter("")}>
                    <X size={11} className="hover:text-rose-600" />
                  </button>
                </span>
              )}

              {/* State */}
              {stateFilter && (
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                  State: {stateFilter}
                  <button type="button" onClick={() => setStateFilter("")}>
                    <X size={11} className="hover:text-rose-600" />
                  </button>
                </span>
              )}

              {/* Event Type */}
              {eventTypeFilter && (
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                  Event: {eventTypeFilter}
                  <button type="button" onClick={() => setEventTypeFilter("")}>
                    <X size={11} className="hover:text-rose-600" />
                  </button>
                </span>
              )}

              {/* Assignee */}
              {assigneeFilter && (
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                  Assignee:{" "}
                  {assigneeFilter === "unassigned"
                    ? "Unassigned"
                    : accounts.find((a) => a.id === assigneeFilter)?.displayName || "Selected"}
                  <button type="button" onClick={() => setAssigneeFilter("")}>
                    <X size={11} className="hover:text-rose-600" />
                  </button>
                </span>
              )}

              {/* Created Date */}
              {(createdFrom || createdTo) && (
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                  Created: {createdFrom || "start"} to {createdTo || "now"}
                  <button
                    type="button"
                    onClick={() => {
                      setCreatedFrom("");
                      setCreatedTo("");
                    }}
                  >
                    <X size={11} className="hover:text-rose-600" />
                  </button>
                </span>
              )}

              {/* Sort Pill */}
              {!(sortBy === "createdAt" && sortOrder === "desc") && (
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 font-medium text-amber-800">
                  Sort: {sortBy} ({sortOrder})
                  <button
                    type="button"
                    onClick={() => {
                      setSortBy("createdAt");
                      setSortOrder("desc");
                    }}
                  >
                    <X size={11} className="hover:text-rose-600" />
                  </button>
                </span>
              )}

              {includeArchived && (
                <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 font-medium text-rose-700">
                  Include Archived
                  <button type="button" onClick={() => setIncludeArchived(false)}>
                    <X size={11} className="hover:text-rose-600" />
                  </button>
                </span>
              )}
            </div>
          )}
        </div>

        {error && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Select All in Filter Banner */}
        {isAllPageSelected && total > leads.length && (
          <div className="rounded-xl border border-blue-200 bg-blue-50/95 px-4 py-3 text-xs text-blue-900 flex flex-wrap items-center justify-between gap-2 shadow-2xs">
            <div className="flex items-center gap-2">
              <CheckSquare size={16} className="text-blue-600 shrink-0" />
              <span>
                {selectAllInFilter ? (
                  <>
                    All <strong>{total}</strong> leads matching current filters are selected.
                  </>
                ) : (
                  <>
                    All <strong>{leads.length}</strong> leads on this page are selected.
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
                  Select all {total} leads matching current filters
                </button>
              )}
            </div>
          </div>
        )}

        {/* Leads Table */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm min-w-[850px] xl:min-w-full">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/75 text-xs font-bold uppercase tracking-wider text-slate-500 select-none">
                  {/* Bulk Select Checkbox Column */}
                  <th className="w-9 px-2.5 py-3 text-center">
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

                  {/* Lead Details Column */}
                  <th
                    className="px-3 py-3 cursor-pointer hover:text-slate-900 transition"
                    onClick={() => handleHeaderSort("name")}
                  >
                    <div className="flex items-center gap-1.5">
                      <span>Lead Details</span>
                      {sortBy === "name" ? (
                        sortOrder === "asc" ? <ArrowUp size={13} className="text-blue-600" /> : <ArrowDown size={13} className="text-blue-600" />
                      ) : (
                        <ArrowUpDown size={12} className="opacity-40" />
                      )}
                    </div>
                  </th>

                  {/* Status Column */}
                  <th
                    className="px-3 py-3 cursor-pointer hover:text-slate-900 transition"
                    onClick={() => handleHeaderSort("status")}
                  >
                    <div className="flex items-center gap-1.5">
                      <span>Status</span>
                      {sortBy === "status" ? (
                        sortOrder === "asc" ? <ArrowUp size={13} className="text-blue-600" /> : <ArrowDown size={13} className="text-blue-600" />
                      ) : (
                        <ArrowUpDown size={12} className="opacity-40" />
                      )}
                    </div>
                  </th>

                  {/* Budget Column */}
                  <th
                    className="px-3 py-3 cursor-pointer hover:text-slate-900 transition"
                    onClick={() => handleHeaderSort("budget")}
                  >
                    <div className="flex items-center gap-1.5">
                      <span>Budget</span>
                      {sortBy === "budget" || sortBy === "budgetMax" || sortBy === "budgetMin" ? (
                        sortOrder === "asc" ? <ArrowUp size={13} className="text-blue-600" /> : <ArrowDown size={13} className="text-blue-600" />
                      ) : (
                        <ArrowUpDown size={12} className="opacity-40" />
                      )}
                    </div>
                  </th>

                  {/* Source & City Column */}
                  <th
                    className="px-3 py-3 cursor-pointer hover:text-slate-900 transition"
                    onClick={() => handleHeaderSort("city")}
                  >
                    <div className="flex items-center gap-1.5">
                      <span>Source & City</span>
                      {sortBy === "city" ? (
                        sortOrder === "asc" ? <ArrowUp size={13} className="text-blue-600" /> : <ArrowDown size={13} className="text-blue-600" />
                      ) : (
                        <ArrowUpDown size={12} className="opacity-40" />
                      )}
                    </div>
                  </th>

                  {/* Event Info Column */}
                  <th
                    className="px-3 py-3 cursor-pointer hover:text-slate-900 transition"
                    onClick={() => handleHeaderSort("eventDate")}
                  >
                    <div className="flex items-center gap-1.5">
                      <span>Event Info</span>
                      {sortBy === "eventDate" ? (
                        sortOrder === "asc" ? <ArrowUp size={13} className="text-blue-600" /> : <ArrowDown size={13} className="text-blue-600" />
                      ) : (
                        <ArrowUpDown size={12} className="opacity-40" />
                      )}
                    </div>
                  </th>

                  {/* Assignee Column */}
                  <th className="px-3 py-3">Assignee</th>

                  {/* Added / Recent Column */}
                  <th
                    className="px-3 py-3 cursor-pointer hover:text-slate-900 transition"
                    onClick={() => handleHeaderSort("createdAt")}
                  >
                    <div className="flex items-center gap-1.5">
                      <span>Added Date</span>
                      {sortBy === "createdAt" ? (
                        sortOrder === "asc" ? <ArrowUp size={13} className="text-blue-600" /> : <ArrowDown size={13} className="text-blue-600" />
                      ) : (
                        <ArrowUpDown size={12} className="opacity-40" />
                      )}
                    </div>
                  </th>

                  {/* Actions */}
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && leads.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-6 py-12 text-center text-sm text-slate-500">
                      <RefreshCw size={20} className="animate-spin inline-block mr-2 text-blue-600" />
                      Loading leads…
                    </td>
                  </tr>
                ) : leads.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-6 py-12 text-center text-sm text-slate-500">
                      No leads match the selected criteria. Try adjusting your filters.
                    </td>
                  </tr>
                ) : (
                  leads.map((lead) => {
                    const isSelected = selectedLeadIds.includes(lead.id) || selectAllInFilter;
                    return (
                    <tr
                      key={lead.id}
                      className={`hover:bg-slate-50/70 transition group cursor-pointer ${
                        isSelected ? "bg-blue-50/40" : ""
                      }`}
                      onClick={() => setSelectedLeadId(lead.id)}
                    >
                      {/* Checkbox */}
                      <td
                        className="w-9 px-2.5 py-3 text-center"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          aria-label={`Select ${lead.name}`}
                          checked={isSelected}
                          onChange={(e) => handleToggleSelectLead(lead.id, e as any)}
                          className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                      </td>

                      {/* Lead Details */}
                      <td className="px-3 py-3">
                        <div className="font-semibold text-slate-900 group-hover:text-blue-700 transition line-clamp-1">
                          {lead.name}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2.5 text-xs text-slate-500">
                          {lead.phone && (
                            <span className="flex items-center gap-1 font-mono text-[11px]">
                              <Phone size={11} /> {lead.phone}
                            </span>
                          )}
                          {lead.email && (
                            <span className="flex items-center gap-1 text-[11px] truncate max-w-[130px]">
                              <Mail size={11} /> {lead.email}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Status */}
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${statusColor(
                            lead.status,
                          )}`}
                        >
                          {formatLeadStatus(lead.status)}
                        </span>
                      </td>

                      {/* Budget */}
                      <td className="px-3 py-3 whitespace-nowrap">
                        <div className="font-medium text-slate-900 text-xs">
                          {formatBudgetRange(lead.budgetMin, lead.budgetMax)}
                        </div>
                        {(lead.budgetMin || lead.budgetMax) && (
                          <div className="text-[10px] text-slate-400">
                            Est. Budget
                          </div>
                        )}
                      </td>

                      {/* Source & City */}
                      <td className="px-3 py-3">
                        <div className="text-xs font-medium text-slate-800 line-clamp-1">
                          {lead.source?.name || "Direct"}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1">
                          {lead.city ? (
                            <span className="truncate max-w-[110px]">
                              {lead.city}{lead.state ? `, ${lead.state}` : ""}
                            </span>
                          ) : (
                            "—"
                          )}
                        </div>
                      </td>

                      {/* Event Info & Project Specs */}
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-medium text-slate-800 line-clamp-1">
                            {lead.eventType || "—"}
                          </span>
                          {lead.installationType && (
                            <span className="inline-flex items-center rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 ring-1 ring-inset ring-blue-700/10">
                              {lead.installationType}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {displayDate(lead.eventDate)}
                        </div>
                        {Array.isArray(lead.lightingTypes) && lead.lightingTypes.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {lead.lightingTypes.map((t) => (
                              <span
                                key={t}
                                className="inline-flex items-center rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-medium text-slate-600"
                              >
                                {t}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>

                      {/* Assignee */}
                      <td className="px-3 py-3 whitespace-nowrap">
                        {lead.management?.assignedTo ? (
                          <div className="flex items-center gap-1 text-xs text-slate-800 font-medium">
                            <User size={12} className="text-blue-600" />
                            <span className="truncate max-w-[140px]" title={`${lead.management.assignedTo.loginCode} · ${lead.management.assignedTo.displayName || "User"}`}>
                              <span className="font-mono text-blue-600 font-semibold">{lead.management.assignedTo.loginCode}</span> · {lead.management.assignedTo.displayName || "User"}
                            </span>
                          </div>
                        ) : canClaim ? (
                          <button
                            type="button"
                            onClick={async (e) => {
                              e.stopPropagation();
                              await handleClaimLead(lead.id);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100 transition shadow-2xs"
                            title="Claim this unassigned lead to yourself"
                          >
                            <UserCheck size={12} className="text-amber-600" />
                            Claim to Me
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400 italic">Unassigned</span>
                        )}
                      </td>

                      {/* Added Date / Recent */}
                      <td className="px-3 py-3 whitespace-nowrap">
                        <div className="text-xs text-slate-700 font-medium">
                          {displayDate(lead.createdAt)}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {lead._count.followUps > 0 ? (
                            <span className="text-amber-600">📋 {lead._count.followUps} pending</span>
                          ) : lead._count.meetings > 0 ? (
                            <span className="text-purple-600">📅 {lead._count.meetings} meeting</span>
                          ) : (
                            "No tasks"
                          )}
                        </div>
                      </td>

                      {/* Actions */}
                      <td
                        className="px-3 py-3 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setDrawerTab("data");
                              setSelectedLeadId(lead.id);
                            }}
                            className={buttonGhost}
                            title="View & Manage Lead"
                          >
                            <Eye size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDrawerTab("files");
                              setSelectedLeadId(lead.id);
                            }}
                            className={buttonGhost}
                            title={`Files & Quotations (${lead._count.files})`}
                          >
                            <Upload size={14} className={lead._count.files > 0 ? "text-blue-600" : ""} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setBudgetaryLead(lead)}
                            className={buttonGhost}
                            title="Build Budgetary Quotation"
                          >
                            <Calculator size={15} className="text-amber-600 hover:text-amber-700" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(lead)}
                            className={buttonGhost}
                            title="Edit Lead Information"
                          >
                            <Pencil size={15} />
                          </button>
                          {lead.deletedAt ? (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmModal({
                                  open: true,
                                  leadId: lead.id,
                                  leadName: lead.name,
                                  action: "restore",
                                bag: undefined,
                                } as any)
                              }
                              className="p-2 text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 rounded-xl transition"
                              title="Restore Lead"
                            >
                              <RotateCcw size={15} />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmModal({
                                  open: true,
                                  leadId: lead.id,
                                  leadName: lead.name,
                                  action: "archive",
                                } as any)
                              }
                              className="p-2 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-xl transition"
                              title="Archive Lead"
                            >
                              <Archive size={15} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
              </tbody>
            </table>
          </div>

          {/* Pagination & Records Per Page */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-slate-200 px-5 py-3.5 text-xs font-medium text-slate-500">
            <div className="flex flex-wrap items-center gap-3">
              <span>
                {total > 0
                  ? `Showing ${(page - 1) * pageSize + 1} to ${Math.min(page * pageSize, total)} of ${total} leads`
                  : "No leads found"}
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
        </div>

        {/* Lead Drawer */}
        {Boolean(selectedLeadId) && (
          <RecordDetailDrawer
            open={Boolean(selectedLeadId)}
            onClose={() => setSelectedLeadId(null)}
            title={selectedLead?.name || "Lead Details"}
            subtitle={selectedLead?.source?.name ? `Source: ${selectedLead.source.name}` : undefined}
            recordType="Lead"
            recordId={selectedLeadId!}
            initialTab={drawerTab}
            fields={
              selectedLead
                ? [
                    { label: "Lead Name", value: selectedLead.name },
                    { label: "Status", value: formatLeadStatus(selectedLead.status) },
                    { label: "Budget", value: formatBudgetRange(selectedLead.budgetMin, selectedLead.budgetMax) },
                    { label: "Phone", value: selectedLead.phone },
                    { label: "Email", value: selectedLead.email },
                    { label: "City / State", value: `${selectedLead.city || "—"}, ${selectedLead.state || "—"}` },
                    { label: "Address", value: selectedLead.address },
                    { label: "Event Type", value: selectedLead.eventType },
                    { label: "Event Date", value: displayDate(selectedLead.eventDate) },
                    {
                      label: "Assignee",
                      value:
                        selectedLead.management?.assignedTo?.displayName ||
                        selectedLead.management?.assignedTo?.loginCode ||
                        "Unassigned",
                    },
                    { label: "Created At (Added)", value: displayDateTime(selectedLead.createdAt) },
                    { label: "Last Updated", value: displayDateTime(selectedLead.updatedAt) },
                  ]
                : []
            }
            onRecordUpdated={() => void fetchLeads()}
          />
        )}

        {/* Budgetary Builder Modal */}
        <BudgetaryBuilderModal
          open={Boolean(budgetaryLead)}
          lead={budgetaryLead}
          onClose={() => setBudgetaryLead(null)}
          onSuccess={() => {
            const leadToOpen = budgetaryLead;
            setBudgetaryLead(null);
            if (leadToOpen) {
              setSelectedLeadId(leadToOpen.id);
              setDrawerTab("files");
            }
            void fetchLeads();
          }}
        />

        {/* Create / Edit Modal */}
        {isFormOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
            <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-950">
                    {editingLead ? "Edit Lead Information" : "Create New CRM Lead"}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {editingLead
                      ? "Update client contact details, event specifications, building info, budget, and notes."
                      : "Enter business inquiry details, budgets, and event requirements."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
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
                {!editingLead && (
                  <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs text-blue-900 font-medium">
                        <Users className="h-3.5 w-3.5 text-blue-600" />
                        <span>Search existing directory contact or enter new below:</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setShowLeadContactSearch((prev) => !prev);
                          setLeadContactSearchQuery("");
                        }}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                          showLeadContactSearch
                            ? "bg-blue-600 text-white"
                            : "bg-blue-100 text-blue-800 hover:bg-blue-200"
                        }`}
                      >
                        <Search className="h-3 w-3" />
                        {showLeadContactSearch ? "Close Search" : "Search Existing Contact"}
                      </button>
                    </div>

                    {showLeadContactSearch && (
                      <div className="mt-2.5 space-y-2 rounded-lg border border-blue-200 bg-white p-2.5 shadow-2xs">
                        <div className="relative">
                          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-gray-400" />
                          <input
                            type="text"
                            value={leadContactSearchQuery}
                            onChange={(e) => setLeadContactSearchQuery(e.target.value)}
                            placeholder="Type name, phone, or email to search..."
                            className={inputClass + " pl-8 py-1.5 text-xs"}
                            autoFocus
                          />
                        </div>
                        <div className="max-h-36 overflow-y-auto rounded-lg border border-gray-100 divide-y divide-gray-100 bg-gray-50/50">
                          {isSearchingLeadContacts ? (
                            <p className="p-2 text-center text-xs text-gray-500">Searching directory...</p>
                          ) : leadContactSearchResults.length > 0 ? (
                            leadContactSearchResults.map((c) => (
                              <div
                                key={c.id}
                                onClick={() => handleSelectContactForLead(c)}
                                className="p-2 cursor-pointer flex items-center justify-between text-xs hover:bg-blue-50 transition"
                              >
                                <div>
                                  <p className="font-semibold text-gray-900">{c.name}</p>
                                  <p className="text-[10px] text-gray-500">
                                    {[c.phone, c.email, c.city].filter(Boolean).join(" · ") || "No details"}
                                  </p>
                                </div>
                                <span className="text-[11px] font-semibold text-blue-600">Autofill →</span>
                              </div>
                            ))
                          ) : (
                            <p className="p-2 text-center text-xs text-gray-500">
                              {leadContactSearchQuery ? "No matching contacts." : "Type above to search contacts."}
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelClass}>Lead / Client Name *</label>
                    <input
                      required
                      type="text"
                      className={inputClass}
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Source / Campaign</label>
                    <select
                      className={inputClass}
                      value={formData.sourceId}
                      onChange={(e) => setFormData({ ...formData, sourceId: e.target.value })}
                    >
                      <option value="">— Direct / None —</option>
                      {sources.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.code})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className={labelClass}>Phone</label>
                    <input
                      type="tel"
                      className={inputClass}
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Email</label>
                    <input
                      type="email"
                      className={inputClass}
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>City</label>
                    <input
                      type="text"
                      className={inputClass}
                      value={formData.city}
                      onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>State</label>
                    <input
                      type="text"
                      className={inputClass}
                      value={formData.state}
                      onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                    />
                  </div>

                  {!editingLead && (
                    <div>
                      <label className={labelClass}>Sales Status</label>
                      <select
                        className={inputClass}
                        value={formData.status}
                        onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                      >
                        {LEAD_STATUSES.map((st) => (
                          <option key={st.value} value={st.value}>
                            {st.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {!editingLead && (
                    <div>
                      <label className={labelClass}>Initial Assignee</label>
                      <select
                        className={inputClass}
                        value={formData.assignedToAccountId}
                        onChange={(e) =>
                          setFormData({ ...formData, assignedToAccountId: e.target.value })
                        }
                      >
                        <option value="">— Unassigned (Default) —</option>
                        {accounts.map((acc) => (
                          <option key={acc.id} value={acc.id}>
                            {acc.loginCode} · {acc.displayName || "User"}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label className={labelClass}>Event Type</label>
                    <input
                      type="text"
                      placeholder="e.g. Wedding, Concert, Corporate"
                      className={inputClass}
                      value={formData.eventType}
                      onChange={(e) => setFormData({ ...formData, eventType: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Event Date</label>
                    <input
                      type="date"
                      className={inputClass}
                      value={formData.eventDate}
                      onChange={(e) => setFormData({ ...formData, eventDate: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Budget Min (₹)</label>
                    <input
                      type="number"
                      className={inputClass}
                      value={formData.budgetMin}
                      onChange={(e) => setFormData({ ...formData, budgetMin: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Budget Max (₹)</label>
                    <input
                      type="number"
                      className={inputClass}
                      value={formData.budgetMax}
                      onChange={(e) => setFormData({ ...formData, budgetMax: e.target.value })}
                    />
                  </div>
                </div>

                {/* Project Specifications: Installation Type & Lighting Fixtures */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <Building size={14} className="text-blue-600" />
                      Project Specifications
                    </span>
                    <Link
                      href="/crm/custom-fields"
                      target="_blank"
                      className="text-[11px] text-blue-600 hover:text-blue-800 font-medium normal-case flex items-center gap-1"
                    >
                      <SlidersHorizontal size={11} />
                      Customize options & enums
                    </Link>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Installation Type Dropdown */}
                    <div>
                      <label className={labelClass}>Installation Type</label>
                      <select
                        className={inputClass}
                        value={formData.installationType}
                        onChange={(e) =>
                          setFormData({ ...formData, installationType: e.target.value })
                        }
                      >
                        <option value="">— Select Installation Type —</option>
                        {installationOptions.map((opt) => (
                          <option key={opt.id} value={opt.label}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <p className="mt-1 text-[11px] text-slate-500">
                        Choose between Rental, Permanent, or custom setup.
                      </p>
                    </div>

                    {/* Lighting & Fixture Types Checkboxes */}
                    <div>
                      <label className={labelClass}>Lighting & Fixtures (Multi-select)</label>
                      <div className="mt-1 grid grid-cols-2 gap-2 max-h-36 overflow-y-auto p-2.5 bg-white rounded-lg border border-slate-200">
                        {lightingOptions.map((opt) => {
                          const checked = formData.lightingTypes.includes(opt.label);
                          return (
                            <label
                              key={opt.id}
                              className="flex items-center gap-2 text-xs text-slate-700 hover:text-slate-900 cursor-pointer select-none"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setFormData({
                                      ...formData,
                                      lightingTypes: [...formData.lightingTypes, opt.label],
                                    });
                                  } else {
                                    setFormData({
                                      ...formData,
                                      lightingTypes: formData.lightingTypes.filter(
                                        (t) => t !== opt.label,
                                      ),
                                    });
                                  }
                                }}
                                className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                              />
                              <span className="truncate">{opt.label}</span>
                            </label>
                          );
                        })}
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500">
                        Select applicable fixtures (Pixel, Gobo, etc.).
                      </p>
                    </div>
                  </div>
                </div>

                <div>
                  <label className={labelClass}>Address Details</label>
                  <input
                    type="text"
                    className={inputClass}
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  />
                </div>

                <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsFormOpen(false)}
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
                    {formSubmitting ? "Saving…" : editingLead ? "Save Changes" : "Create Lead"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Confirmation Modal (Single) */}
        <ConfirmModal
          open={confirmModal.open}
          title={confirmModal.action === "archive" ? "Archive Lead" : "Restore Lead"}
          body={
            confirmModal.action === "archive"
              ? `Are you sure you want to archive "${confirmModal.leadName}"? It will be hidden from active lists, while all history and files remain preserved.`
              : `Restore "${confirmModal.leadName}" back to active leads?`
          }
          confirmLabel={confirmModal.action === "archive" ? "Archive Lead" : "Restore"}
          variant={confirmModal.action === "archive" ? "danger" : "primary"}
          busy={confirmBusy}
          onConfirm={() => void handleConfirmAction()}
          onCancel={() => setConfirmModal({ ...confirmModal, open: false })}
        />

        {/* ── FLOATING COLLECTIVE ACTIONS TOOLBAR ── */}
        {selectedCount > 0 && (
          <div className="fixed bottom-6 inset-x-0 z-40 flex justify-center px-4 animate-in slide-in-from-bottom-5 duration-200 pointer-events-none">
            <div className="pointer-events-auto flex flex-wrap items-center gap-3 rounded-2xl border border-slate-700 bg-slate-900/95 px-5 py-3 text-white shadow-2xl backdrop-blur-md">
              <div className="flex items-center gap-2.5 pr-3 border-r border-slate-700">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-500 text-[11px] font-bold text-white shadow-2xs">
                  {selectedCount}
                </span>
                <span className="text-xs font-semibold text-slate-200">
                  {selectAllInFilter ? "All matching leads selected" : `${selectedCount} selected`}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Collective Action 1: Assign at once */}
                {isCrmManager && (
                  <button
                    type="button"
                    onClick={() => {
                      setBulkAssigneeId("");
                      setBulkAssignNote("");
                      setBulkAssignModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-violet-700 transition shadow-xs"
                    title="Assign selected leads to someone at once"
                  >
                    <UserCheck size={14} />
                    <span>Assign at once</span>
                  </button>
                )}

                {/* Collective Action 2: Update Status at once */}
                <button
                  type="button"
                  onClick={() => {
                    setBulkStatus("CONTACT_PENDING");
                    setBulkStatusRemarks("");
                    setBulkStatusModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 transition shadow-xs"
                  title="Update status for all selected leads"
                >
                  <RefreshCw size={14} />
                  <span>Update Status</span>
                </button>

                {/* Collective Action 3: Archive at once */}
                <button
                  type="button"
                  onClick={() => setBulkArchiveModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600/90 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 transition shadow-xs"
                  title="Archive selected leads"
                >
                  <Trash2 size={14} />
                  <span>Archive at once</span>
                </button>

                {/* Collective Action 4: Restore at once (if viewing archived) */}
                {includeArchived && (
                  <button
                    type="button"
                    onClick={() => setBulkRestoreModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 transition shadow-xs"
                    title="Restore selected archived leads"
                  >
                    <RotateCcw size={14} />
                    <span>Restore at once</span>
                  </button>
                )}

                {/* Collective Action 5: Export CSV */}
                <button
                  type="button"
                  onClick={() => void handleExportCSV()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition shadow-2xs"
                  title="Export selected leads to CSV file"
                >
                  <Download size={14} />
                  <span>Export CSV</span>
                </button>

                {/* Deselect All */}
                <button
                  type="button"
                  onClick={handleClearSelection}
                  className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white px-2 py-1 transition ml-1"
                  title="Deselect all leads"
                >
                  <X size={14} />
                  <span>Clear</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── BULK MODAL 1: ASSIGN TO SOMEONE AT ONCE ── */}
        {bulkAssignModalOpen && (
          <div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
            <form
              onSubmit={handleBulkAssignSubmit}
              className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-100 text-violet-800">
                    <UserCheck size={18} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Assign {selectedCount} Leads
                    </h3>
                    <p className="text-xs text-slate-500">
                      Reassign selected leads to a sales team member
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setBulkAssignModalOpen(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X size={18} />
                </button>
              </div>

              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-600 block mb-1">
                  Assign To Team Member
                </label>
                <select
                  className={inputClass}
                  value={bulkAssigneeId}
                  onChange={(e) => setBulkAssigneeId(e.target.value)}
                >
                  <option value="">— Unassigned (Clear assignment) —</option>
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.loginCode} · {acc.displayName || "User"}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-600 block mb-1">
                  Optional Assignment Note / Instructions
                </label>
                <textarea
                  rows={3}
                  className={inputClass}
                  placeholder="e.g. Bulk re-allocation for Q4 sales campaign…"
                  value={bulkAssignNote}
                  onChange={(e) => setBulkAssignNote(e.target.value)}
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setBulkAssignModalOpen(false)}
                  className={buttonSecondary}
                >
                  Cancel
                </button>
                <button type="submit" className={buttonPrimary}>
                  Confirm Assignment
                </button>
              </div>
            </form>
          </div>
        )}

        {/* ── BULK MODAL 2: UPDATE STATUS AT ONCE ── */}
        {bulkStatusModalOpen && (
          <div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
            <form
              onSubmit={handleBulkStatusSubmit}
              className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
                    <RefreshCw size={18} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Update Status for {selectedCount} Leads
                    </h3>
                    <p className="text-xs text-slate-500">
                      Change the sales stage for all selected leads
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setBulkStatusModalOpen(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X size={18} />
                </button>
              </div>

              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-600 block mb-1">
                  New Status *
                </label>
                <select
                  className={inputClass}
                  value={bulkStatus}
                  onChange={(e) => setBulkStatus(e.target.value)}
                  required
                >
                  {LEAD_STATUSES.map((st) => (
                    <option key={st.value} value={st.value}>
                      {st.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-600 block mb-1">
                  Remarks / Activity Note (Optional)
                </label>
                <textarea
                  rows={3}
                  className={inputClass}
                  placeholder="e.g. Bulk status update following marketing campaign…"
                  value={bulkStatusRemarks}
                  onChange={(e) => setBulkStatusRemarks(e.target.value)}
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setBulkStatusModalOpen(false)}
                  className={buttonSecondary}
                >
                  Cancel
                </button>
                <button type="submit" className={buttonPrimary}>
                  Confirm Status Update
                </button>
              </div>
            </form>
          </div>
        )}

        {/* ── BULK MODAL 3: ARCHIVE AT ONCE ── */}
        <ConfirmModal
          open={bulkArchiveModalOpen}
          title={`Archive ${selectedCount} Leads`}
          body={`Are you sure you want to archive ${selectedCount} selected leads? They will be hidden from the active view, but all history, notes, and files remain safely preserved.`}
          confirmLabel={`Archive ${selectedCount} Leads`}
          variant="danger"
          busy={false}
          onConfirm={() => void handleBulkArchiveConfirm()}
          onCancel={() => setBulkArchiveModalOpen(false)}
        />

        {/* ── BULK MODAL 4: RESTORE AT ONCE ── */}
        <ConfirmModal
          open={bulkRestoreModalOpen}
          title={`Restore ${selectedCount} Leads`}
          body={`Restore ${selectedCount} selected archived leads back to active status?`}
          confirmLabel={`Restore ${selectedCount} Leads`}
          variant="primary"
          busy={false}
          onConfirm={() => void handleBulkRestoreConfirm()}
          onCancel={() => setBulkRestoreModalOpen(false)}
        />

        {/* ── BULK PROGRESS MODAL ── */}
        {bulkProgress && (
          <div className="fixed inset-0 z-70 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
            <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
                <RefreshCw size={24} className="animate-spin" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">{bulkProgress.actionTitle}</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Processing {bulkProgress.completed} of {bulkProgress.total} leads…
                </p>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                <div
                  className="bg-blue-600 h-2.5 rounded-full transition-all duration-200"
                  style={{
                    width: `${Math.round(
                      (bulkProgress.completed / Math.max(1, bulkProgress.total)) * 100
                    )}%`,
                  }}
                />
              </div>
              <p className="text-[11px] text-slate-400">
                Please wait while collective action completes
              </p>
            </div>
          </div>
        )}
      </div>
  );
}

export default function LeadsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center bg-slate-50">
          <RefreshCw className="h-6 w-6 animate-spin text-blue-600" />
        </div>
      }
    >
      <AuthGate>
        <LeadsContent />
      </AuthGate>
    </Suspense>
  );
}
