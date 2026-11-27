"use client";

import { useCallback, useEffect, useState, useMemo, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import AuthGate from "../../auth-gate";
import ProjectDetailDrawer from "@/components/project-detail-drawer";
import ClientDetailDrawer from "@/components/client-detail-drawer";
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
  sortClientsHighestToLowest,
} from "@/lib/ui";
import { SearchableClientDropdown } from "@/components/searchable-client-dropdown";
import { SearchableEmployeeDropdown } from "@/components/searchable-employee-dropdown";
import {
  AlertCircle,
  Archive,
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
  IndianRupee,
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

type ProjectItem = {
  id: string;
  projectId: string;
  name: string;
  clientId: string | null;
  leadId: string | null;
  category: string;
  startDate: string | null;
  endDate: string | null;
  daysCount: string | null;
  location: string | null;
  status: string;
  saleValue: number;
  description: string | null;
  notes: string | null;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  client?: {
    id: string;
    clientId: string;
    name: string;
    phone: string | null;
    city: string | null;
  } | null;
  _count: {
    contacts: number;
    members: number;
    files: number;
  };
};

type ProjectResponse = {
  items: ProjectItem[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  counts: {
    all: number;
    upcoming: number;
    executing: number;
    active: number;
    closed: number;
    aborted: number;
    inProgress?: number;
    completed?: number;
    archived: number;
    totalSaleValue: number;
  };
};

type ClientDropdownItem = {
  id: string;
  clientId: string;
  name: string;
  phone: string | null;
  city: string | null;
};

type EmployeeOption = {
  id: string;
  name: string;
  role: string | null;
  employeeNumber?: number;
  employeeCode?: string;
  phone?: string | null;
  status?: string;
};

// Helper to extract YR and SN from project ID (e.g. PRJ-20-1 -> YR: "20", SN: "1")
function parseProjectIdParts(idStr: string): { yr: string; sn: string } {
  const match = idStr.match(/^PRJ-(\d+)-(\d+)/i);
  if (match) {
    return { yr: match[1], sn: match[2] };
  }
  return { yr: "—", sn: "—" };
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

const SALE_VALUE_PRESETS = [
  { label: "All Values", min: "", max: "" },
  { label: "Under ₹25K", min: "", max: "25000" },
  { label: "₹25K - ₹1L", min: "25000", max: "100000" },
  { label: "₹1L - ₹3L", min: "100000", max: "300000" },
  { label: "₹3L - ₹5L", min: "300000", max: "500000" },
  { label: "₹5L+", min: "500000", max: "" },
];

function renderProjectStatusBadge(
  status: string,
  options: Array<{ key: string; label: string; color?: string | null }>,
) {
  const match = options.find((s) => s.key.toLowerCase() === (status || "").toLowerCase());
  const color =
    match?.color ||
    (status === "Closed"
      ? "bg-emerald-50 text-emerald-700 ring-emerald-700/20"
      : status === "Aborted"
      ? "bg-rose-50 text-rose-700 ring-rose-700/20"
      : status === "Executing"
      ? "bg-sky-50 text-sky-700 ring-sky-700/20"
      : status === "Active"
      ? "bg-purple-50 text-purple-700 ring-purple-700/20"
      : "bg-blue-50 text-blue-700 ring-blue-700/20");
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${color}`}
    >
      {match?.label || status}
    </span>
  );
}

function ProjectsContent() {
  const searchParams = useSearchParams();
  const [viewMode, setViewMode] = useState<"table" | "kanban">("table");
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [meta, setMeta] = useState({ page: 1, limit: 25, total: 0, totalPages: 1 });
  const [counts, setCounts] = useState({
    all: 0,
    upcoming: 0,
    executing: 0,
    active: 0,
    closed: 0,
    aborted: 0,
    archived: 0,
    totalSaleValue: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & Sorting state
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [clientFilter, setClientFilter] = useState("ALL");
  const [locationFilter, setLocationFilter] = useState("");
  const [startDateFrom, setStartDateFrom] = useState("");
  const [startDateTo, setStartDateTo] = useState("");
  const [priceMin, setPriceMin] = useState("");
  const [priceMax, setPriceMax] = useState("");
  const [sortBy, setSortBy] = useState<string>("createdAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  // Multi-selection & Collective Actions state
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);
  const [selectAllInFilter, setSelectAllInFilter] = useState(false);
  const [isBulkStatusModalOpen, setIsBulkStatusModalOpen] = useState(false);
  const [bulkStatusValue, setBulkStatusValue] = useState("Upcoming");
  const [bulkStatusRemarks, setBulkStatusRemarks] = useState("");
  const [isBulkAssignModalOpen, setIsBulkAssignModalOpen] = useState(false);
  const [bulkAssignEmployeeId, setBulkAssignEmployeeId] = useState("");
  const [bulkAssignRole, setBulkAssignRole] = useState("Project Lead");
  const [bulkAssignNote, setBulkAssignNote] = useState("");
  const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);
  const [bulkActionBusy, setBulkActionBusy] = useState(false);

  // Drawers
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [isProjectDrawerOpen, setIsProjectDrawerOpen] = useState(false);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [isClientDrawerOpen, setIsClientDrawerOpen] = useState(false);

  // Single Delete
  const [projectToDelete, setProjectToDelete] = useState<ProjectItem | null>(null);

  // Modals: Create Project
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [formProjectId, setFormProjectId] = useState("");
  const [formName, setFormName] = useState("");
  const [formCategory, setFormCategory] = useState("Wedding");
  const [formStartDate, setFormStartDate] = useState("");
  const [formEndDate, setFormEndDate] = useState("");
  const [formDaysCount, setFormDaysCount] = useState("1");
  const [formLocation, setFormLocation] = useState("");
  const [formStatus, setFormStatus] = useState("Upcoming");
  const [formSaleValue, setFormSaleValue] = useState<number | "">("");
  const [formDescription, setFormDescription] = useState("");
  const [formNotes, setFormNotes] = useState("");

  // Client Selection / Creation toggle
  const [selectedClientIdForForm, setSelectedClientIdForForm] = useState("");
  const [isCreatingNewClientInline, setIsCreatingNewClientInline] = useState(false);
  const [newClientName, setNewClientName] = useState("");
  const [newClientPhone, setNewClientPhone] = useState("");
  const [newClientCity, setNewClientCity] = useState("");
  const [newClientType, setNewClientType] = useState("Individual");

  // Inline contacts and crew members
  const [contactRows, setContactRows] = useState<
    Array<{
      contactId?: string;
      name: string;
      phone: string;
      email: string;
      role: string;
      isPrimary: boolean;
    }>
  >([]);
  const [showAddProjectContactForm, setShowAddProjectContactForm] = useState(false);
  const [projectContactMode, setProjectContactMode] = useState<"directory" | "new">("directory");
  const [projectContactSearchQuery, setProjectContactSearchQuery] = useState("");
  const [projectContactSearchResults, setProjectContactSearchResults] = useState<
    Array<{ id: string; name: string; phone: string | null; email: string | null; city: string | null }>
  >([]);
  const [isSearchingProjectContacts, setIsSearchingProjectContacts] = useState(false);
  const [selectedDirectoryContactForProject, setSelectedDirectoryContactForProject] = useState<{
    id: string;
    name: string;
    phone: string | null;
    email: string | null;
    city: string | null;
  } | null>(null);
  const [inlineContactName, setInlineContactName] = useState("");
  const [inlineContactPhone, setInlineContactPhone] = useState("");
  const [inlineContactEmail, setInlineContactEmail] = useState("");
  const [inlineContactRole, setInlineContactRole] = useState("Site Contact");
  const [inlineContactIsPrimary, setInlineContactIsPrimary] = useState(false);
  const [memberRows, setMemberRows] = useState<Array<{ employeeId: string; role: string; notes: string }>>([]);
  const [submitting, setSubmitting] = useState(false);

  // Options & Dropdowns
  const [clientsDropdown, setClientsDropdown] = useState<ClientDropdownItem[]>([]);
  const [employeesDropdown, setEmployeesDropdown] = useState<EmployeeOption[]>([]);
  const [statusOptions, setStatusOptions] = useState<Array<{ key: string; label: string; color?: string | null }>>([
    { key: "Upcoming", label: "Upcoming", color: "bg-blue-50 text-blue-700 ring-blue-700/20" },
    { key: "Executing", label: "Executing", color: "bg-sky-50 text-sky-700 ring-sky-700/20" },
    { key: "Active", label: "Active", color: "bg-purple-50 text-purple-700 ring-purple-700/20" },
    { key: "Closed", label: "Closed", color: "bg-emerald-50 text-emerald-700 ring-emerald-700/20" },
    { key: "Aborted", label: "Aborted", color: "bg-rose-50 text-rose-700 ring-rose-700/20" },
  ]);
  const [categoryOptions, setCategoryOptions] = useState<Array<{ key: string; label: string }>>([
    { key: "Wedding", label: "Wedding" },
    { key: "Interior", label: "Interior" },
    { key: "Advertisement", label: "Advertisement" },
    { key: "Event Illumination", label: "Event Illumination" },
    { key: "Diwali", label: "Diwali" },
    { key: "Commercial", label: "Commercial" },
  ]);
  const [crewRoleOptions, setCrewRoleOptions] = useState<Array<{ key: string; label: string }>>([
    { key: "Project Lead", label: "Project Lead" },
    { key: "Electrician", label: "Electrician" },
    { key: "Technician", label: "Technician" },
    { key: "Programmer", label: "Programmer" },
    { key: "Helper", label: "Helper" },
    { key: "Operator", label: "Operator" },
  ]);
  const [clientTypeOptions, setClientTypeOptions] = useState<Array<{ key: string; label: string }>>([
    { key: "Individual", label: "Individual" },
    { key: "Commercial", label: "Commercial" },
    { key: "Government", label: "Government" },
    { key: "Hospitality", label: "Hospitality" },
    { key: "Agency", label: "Agency" },
    { key: "Corporate", label: "Corporate" },
    { key: "Other", label: "Other" },
  ]);

  const loadDropdowns = async () => {
    try {
      const [cls, emps, statRes, catRes, roleRes, typeRes] = await Promise.all([
        apiRequest<ClientDropdownItem[]>("/clients/autocomplete").catch(() => []),
        apiRequest<any>("/employees/autocomplete").catch(async () => {
          return apiRequest<any>("/employees?limit=250");
        }),
        apiRequest<Array<{ key: string; label: string; color?: string | null }>>(
          "/crm/custom-options?category=PROJECT_STATUS",
        ).catch(() => []),
        apiRequest<Array<{ key: string; label: string }>>("/crm/custom-options?category=PROJECT_CATEGORY").catch(() => []),
        apiRequest<Array<{ key: string; label: string }>>("/crm/custom-options?category=PROJECT_CREW_ROLE").catch(() => []),
        apiRequest<Array<{ key: string; label: string }>>("/crm/custom-options?category=CLIENT_TYPE").catch(() => []),
      ]);
      setClientsDropdown(sortClientsHighestToLowest(cls || []));
      const empList = Array.isArray(emps) ? emps : emps?.data || emps?.items || [];
      setEmployeesDropdown(empList);
      if (statRes && statRes.length > 0) setStatusOptions(statRes);
      if (catRes && catRes.length > 0) setCategoryOptions(catRes);
      if (roleRes && roleRes.length > 0) setCrewRoleOptions(roleRes);
      if (typeRes && typeRes.length > 0) setClientTypeOptions(typeRes);
    } catch (err) {
      console.error("Failed to load options", err);
    }
  };

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set("page", String(meta.page));
      params.set("limit", String(meta.limit));
      if (search.trim()) params.set("search", search.trim());
      if (statusFilter === "ARCHIVED") {
        params.set("archivedOnly", "true");
      } else if (statusFilter !== "ALL") {
        params.set("status", statusFilter);
      }
      if (categoryFilter !== "ALL") params.set("category", categoryFilter);
      if (clientFilter !== "ALL") params.set("clientId", clientFilter);
      if (locationFilter.trim()) params.set("location", locationFilter.trim());
      if (startDateFrom.trim()) params.set("startDateFrom", startDateFrom.trim());
      if (startDateTo.trim()) params.set("startDateTo", startDateTo.trim());
      if (priceMin.trim()) params.set("minSaleValue", priceMin.trim());
      if (priceMax.trim()) params.set("maxSaleValue", priceMax.trim());
      params.set("sortBy", sortBy);
      params.set("sortOrder", sortOrder);

      const res = await apiRequest<ProjectResponse>(`/projects?${params.toString()}`);
      setProjects(res.items || []);
      setMeta(res.meta || { page: 1, limit: 25, total: 0, totalPages: 1 });
      setCounts(
        res.counts || {
          all: 0,
          upcoming: 0,
          executing: 0,
          active: 0,
          closed: 0,
          aborted: 0,
          archived: 0,
          totalSaleValue: 0,
        },
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load projects");
    } finally {
      setLoading(false);
    }
  }, [
    meta.page,
    meta.limit,
    search,
    statusFilter,
    categoryFilter,
    clientFilter,
    locationFilter,
    startDateFrom,
    startDateTo,
    priceMin,
    priceMax,
    sortBy,
    sortOrder,
  ]);

  useEffect(() => {
    loadDropdowns();
  }, []);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  // Handle URL query params (search & openProject)
  useEffect(() => {
    const urlSearch = searchParams.get("search");
    if (urlSearch && urlSearch !== search) {
      setSearch(urlSearch);
    }
    const openId =
      searchParams.get("openProject") ||
      searchParams.get("projectId") ||
      searchParams.get("open") ||
      searchParams.get("id");
    if (openId) {
      setSelectedProjectId(openId);
      setIsProjectDrawerOpen(true);
    }
  }, [searchParams]);

  // Project contact directory search effect
  useEffect(() => {
    if (!showAddProjectContactForm || projectContactMode !== "directory") return;
    const timer = setTimeout(() => {
      setIsSearchingProjectContacts(true);
      apiRequest<Array<{ id: string; name: string; phone: string | null; email: string | null; city: string | null }>>(
        `/crm/contacts/search?search=${encodeURIComponent(projectContactSearchQuery)}`
      )
        .then((res) => {
          setProjectContactSearchResults(Array.isArray(res) ? res : []);
        })
        .catch(() => {
          setProjectContactSearchResults([]);
        })
        .finally(() => {
          setIsSearchingProjectContacts(false);
        });
    }, projectContactSearchQuery ? 250 : 0);
    return () => clearTimeout(timer);
  }, [showAddProjectContactForm, projectContactMode, projectContactSearchQuery]);

  const handleAttachContactToProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (projectContactMode === "directory") {
      if (!selectedDirectoryContactForProject) {
        alert("Please search and select an existing contact from the directory.");
        return;
      }
      setContactRows((prev) => [
        ...prev,
        {
          contactId: selectedDirectoryContactForProject.id,
          name: selectedDirectoryContactForProject.name,
          phone: selectedDirectoryContactForProject.phone || "",
          email: selectedDirectoryContactForProject.email || "",
          role: inlineContactRole.trim() || "Site Contact",
          isPrimary: prev.length === 0 ? true : inlineContactIsPrimary,
        },
      ]);
    } else {
      if (!inlineContactName.trim()) {
        alert("Contact name is required.");
        return;
      }
      setContactRows((prev) => [
        ...prev,
        {
          name: inlineContactName.trim(),
          phone: inlineContactPhone.trim(),
          email: inlineContactEmail.trim(),
          role: inlineContactRole.trim() || "Site Contact",
          isPrimary: prev.length === 0 ? true : inlineContactIsPrimary,
        },
      ]);
    }
    // Reset inline form
    setSelectedDirectoryContactForProject(null);
    setProjectContactSearchQuery("");
    setInlineContactName("");
    setInlineContactPhone("");
    setInlineContactEmail("");
    setInlineContactRole("Site Contact");
    setInlineContactIsPrimary(false);
    setShowAddProjectContactForm(false);
  };

  // ── Multi-select handlers ──
  const selectedCount = selectAllInFilter ? meta.total : selectedProjectIds.length;
  const isAllPageSelected =
    projects.length > 0 && projects.every((p) => selectedProjectIds.includes(p.id));
  const isSomePageSelected =
    projects.some((p) => selectedProjectIds.includes(p.id)) && !isAllPageSelected;

  const handleToggleSelectAllPage = () => {
    if (isAllPageSelected || selectAllInFilter) {
      setSelectedProjectIds([]);
      setSelectAllInFilter(false);
    } else {
      const pageIds = projects.map((p) => p.id);
      setSelectedProjectIds(Array.from(new Set([...selectedProjectIds, ...pageIds])));
    }
  };

  const handleToggleSelectProject = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setSelectAllInFilter(false);
    setSelectedProjectIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSelectAllInFilter = () => {
    setSelectAllInFilter(true);
  };

  const handleClearSelection = () => {
    setSelectedProjectIds([]);
    setSelectAllInFilter(false);
  };

  // Helper to resolve all target project IDs for collective actions
  const getAllTargetProjectIds = async (): Promise<string[]> => {
    if (!selectAllInFilter) {
      return selectedProjectIds;
    }
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (statusFilter === "ARCHIVED") {
        params.set("archivedOnly", "true");
      } else if (statusFilter !== "ALL") {
        params.set("status", statusFilter);
      }
      if (categoryFilter !== "ALL") params.set("category", categoryFilter);
      if (clientFilter !== "ALL") params.set("clientId", clientFilter);
      if (locationFilter.trim()) params.set("location", locationFilter.trim());
      if (startDateFrom.trim()) params.set("startDateFrom", startDateFrom.trim());
      if (startDateTo.trim()) params.set("startDateTo", startDateTo.trim());
      if (priceMin.trim()) params.set("minSaleValue", priceMin.trim());
      if (priceMax.trim()) params.set("maxSaleValue", priceMax.trim());
      params.set("limit", "5000");
      params.set("page", "1");
      const res = await apiRequest<ProjectResponse>(`/projects?${params.toString()}`);
      return (res.items || []).map((p) => p.id);
    } catch {
      return selectedProjectIds;
    }
  };

  // ── Collective Action 1: Bulk Status Update ──
  const handleBulkStatusSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBulkActionBusy(true);
    try {
      const targetIds = await getAllTargetProjectIds();
      await Promise.all(
        targetIds.map((id) =>
          apiRequest(`/projects/${id}`, {
            method: "PATCH",
            body: JSON.stringify({
              status: bulkStatusValue,
              notes: bulkStatusRemarks.trim() || undefined,
            }),
          }),
        ),
      );
      setIsBulkStatusModalOpen(false);
      setBulkStatusRemarks("");
      handleClearSelection();
      await loadProjects();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to update selected projects");
    } finally {
      setBulkActionBusy(false);
    }
  };

  // ── Collective Action 2: Bulk Assign Crew/Member ──
  const handleBulkAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkAssignEmployeeId) return;
    setBulkActionBusy(true);
    try {
      const targetIds = await getAllTargetProjectIds();
      await Promise.all(
        targetIds.map((id) =>
          apiRequest(`/projects/${id}/members`, {
            method: "POST",
            body: JSON.stringify({
              employeeId: bulkAssignEmployeeId,
              role: bulkAssignRole,
              notes: bulkAssignNote.trim() || undefined,
            }),
          }).catch(() => null),
        ),
      );
      setIsBulkAssignModalOpen(false);
      setBulkAssignEmployeeId("");
      setBulkAssignNote("");
      handleClearSelection();
      await loadProjects();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to assign crew member");
    } finally {
      setBulkActionBusy(false);
    }
  };

  // ── Collective Action 3: Bulk Delete ──
  const handleBulkDeleteConfirm = async () => {
    setBulkActionBusy(true);
    try {
      const targetIds = await getAllTargetProjectIds();
      await Promise.all(
        targetIds.map((id) =>
          apiRequest(`/projects/${id}`, {
            method: "DELETE",
          }),
        ),
      );
      setIsBulkDeleteModalOpen(false);
      handleClearSelection();
      await loadProjects();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to delete selected projects");
    } finally {
      setBulkActionBusy(false);
    }
  };

  // ── Collective Action 4: Export CSV ──
  const handleExportCSV = async () => {
    let targetProjects: ProjectItem[] = [];
    if (selectAllInFilter) {
      try {
        const params = new URLSearchParams();
        if (search.trim()) params.set("search", search.trim());
        if (statusFilter === "ARCHIVED") {
          params.set("archivedOnly", "true");
        } else if (statusFilter !== "ALL") {
          params.set("status", statusFilter);
        }
        if (categoryFilter !== "ALL") params.set("category", categoryFilter);
        if (clientFilter !== "ALL") params.set("clientId", clientFilter);
        if (locationFilter.trim()) params.set("location", locationFilter.trim());
        if (startDateFrom.trim()) params.set("startDateFrom", startDateFrom.trim());
        if (startDateTo.trim()) params.set("startDateTo", startDateTo.trim());
        if (priceMin.trim()) params.set("minSaleValue", priceMin.trim());
        if (priceMax.trim()) params.set("maxSaleValue", priceMax.trim());
        params.set("limit", "5000");
        params.set("page", "1");
        const res = await apiRequest<ProjectResponse>(`/projects?${params.toString()}`);
        targetProjects = res.items || [];
      } catch {
        targetProjects = projects.filter((p) => selectedProjectIds.includes(p.id));
      }
    } else {
      targetProjects = projects.filter((p) => selectedProjectIds.includes(p.id));
    }

    if (targetProjects.length === 0) return;

    const headers = [
      "Project ID",
      "Project Name",
      "Client ID",
      "Client Name",
      "Category",
      "Status",
      "Project Sale Value",
      "Start Date",
      "End Date",
      "Days",
      "Location",
      "Team Size",
      "Created At",
    ];

    const escapeCSV = (val: unknown) => {
      if (val === null || val === undefined) return '""';
      const s = String(val).replace(/"/g, '""');
      return `"${s}"`;
    };

    const rows = targetProjects.map((p) => [
      escapeCSV(p.projectId),
      escapeCSV(p.name),
      escapeCSV(p.client?.clientId || ""),
      escapeCSV(p.client?.name || ""),
      escapeCSV(p.category),
      escapeCSV(p.status),
      escapeCSV(p.saleValue || 0),
      escapeCSV(p.startDate ? displayDate(p.startDate) : ""),
      escapeCSV(p.endDate ? displayDate(p.endDate) : ""),
      escapeCSV(p.daysCount || "1"),
      escapeCSV(p.location || ""),
      escapeCSV(p._count?.members || 0),
      escapeCSV(displayDateTime(p.createdAt)),
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `rcx_projects_export_${new Date().toISOString().slice(0, 10)}.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Active filters calculation
  const activeFiltersCount = [
    Boolean(search.trim()),
    statusFilter !== "ALL",
    categoryFilter !== "ALL",
    clientFilter !== "ALL",
    Boolean(locationFilter.trim()),
    Boolean(startDateFrom.trim() || startDateTo.trim()),
    Boolean(priceMin.trim() || priceMax.trim()),
    !(sortBy === "createdAt" && sortOrder === "desc"),
  ].filter(Boolean).length;

  const handleResetFilters = () => {
    setSearch("");
    setStatusFilter("ALL");
    setCategoryFilter("ALL");
    setClientFilter("ALL");
    setLocationFilter("");
    setStartDateFrom("");
    setStartDateTo("");
    setPriceMin("");
    setPriceMax("");
    setSortBy("createdAt");
    setSortOrder("desc");
    setMeta((m) => ({ ...m, page: 1 }));
  };

  const handleOpenCreateModal = async () => {
    setFormName("");
    setFormCategory(categoryOptions[0]?.key || "Wedding");
    setFormStartDate(new Date().toISOString().slice(0, 10));
    setFormEndDate("");
    setFormDaysCount("1");
    setFormLocation("");
    setFormStatus(statusOptions[0]?.key || "Upcoming");
    setFormSaleValue("");
    setFormDescription("");
    setFormNotes("");
    setSelectedClientIdForForm("");
    setIsCreatingNewClientInline(false);
    setNewClientName("");
    setNewClientPhone("");
    setNewClientCity("");
    setNewClientType("Individual");
    setContactRows([]);
    setShowAddProjectContactForm(false);
    setSelectedDirectoryContactForProject(null);
    setProjectContactSearchQuery("");
    setMemberRows([]);

    try {
      const res = await apiRequest<{ nextId: string }>("/projects/next-id");
      setFormProjectId(res.nextId || "");
    } catch {
      setFormProjectId("");
    }

    setIsCreateModalOpen(true);
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;
    setSubmitting(true);
    try {
      const payload: any = {
        projectId: formProjectId.trim() || undefined,
        name: formName.trim(),
        category: formCategory,
        startDate: formStartDate || undefined,
        endDate: formEndDate || undefined,
        daysCount: formDaysCount.trim() || undefined,
        location: formLocation.trim() || undefined,
        status: formStatus,
        saleValue: typeof formSaleValue === "number" ? formSaleValue : 0,
        description: formDescription.trim() || undefined,
        notes: formNotes.trim() || undefined,
      };

      if (isCreatingNewClientInline && newClientName.trim()) {
        payload.newClientName = newClientName.trim();
        payload.newClientPhone = newClientPhone.trim() || undefined;
        payload.newClientCity = newClientCity.trim() || undefined;
        payload.newClientType = newClientType;
      } else if (selectedClientIdForForm) {
        payload.clientId = selectedClientIdForForm;
      }

      if (contactRows.length > 0) {
        payload.contacts = contactRows
          .filter((cr) => cr.contactId || cr.name.trim())
          .map((cr) => ({
            contactId: cr.contactId || undefined,
            name: cr.name.trim() || undefined,
            phone: cr.phone.trim() || undefined,
            email: cr.email.trim() || undefined,
            role: cr.role || "Site Contact",
            isPrimary: cr.isPrimary,
          }));
      }

      if (memberRows.length > 0) {
        payload.members = memberRows
          .filter((mr) => mr.employeeId)
          .map((mr) => ({
            employeeId: mr.employeeId,
            role: mr.role,
            notes: mr.notes.trim() || undefined,
          }));
      }

      await apiRequest("/projects", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      setIsCreateModalOpen(false);
      loadProjects();
      loadDropdowns();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to create project");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteProject = async () => {
    if (!projectToDelete) return;
    try {
      await apiRequest(`/projects/${projectToDelete.id}`, {
        method: "DELETE",
      });
      setProjectToDelete(null);
      loadProjects();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to delete project");
    }
  };

  const handleRestoreProject = async (id: string) => {
    if (!confirm("Are you sure you want to restore this project to active pipeline?")) return;
    try {
      await apiRequest(`/projects/${id}/restore`, { method: "POST" });
      await loadProjects();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to restore project");
    }
  };

  const handleBulkRestoreConfirm = async () => {
    if (!confirm(`Are you sure you want to restore ${selectedCount} selected project(s)?`)) return;
    setBulkActionBusy(true);
    try {
      const targetIds = await getAllTargetProjectIds();
      await Promise.all(
        targetIds.map((id) =>
          apiRequest(`/projects/${id}/restore`, {
            method: "POST",
          }),
        ),
      );
      handleClearSelection();
      await loadProjects();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to restore selected projects");
    } finally {
      setBulkActionBusy(false);
    }
  };

  // Group projects for Kanban view
  const kanbanColumns = useMemo(() => {
    const cols: Record<string, ProjectItem[]> = {};
    for (const opt of statusOptions) {
      cols[opt.key] = [];
    }
    for (const p of projects) {
      if (cols[p.status]) {
        cols[p.status].push(p);
      } else {
        if (!cols["Other"]) cols["Other"] = [];
        cols["Other"].push(p);
      }
    }
    return cols;
  }, [projects, statusOptions]);

  return (
    <AuthGate>
      <div className="mx-auto w-full max-w-[1560px] px-3 py-6 sm:px-6 lg:px-8 space-y-6">
        {/* Header - Matching Leads Workspace */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Project Operations
              </h1>
              <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
                {counts.all.toLocaleString()} {counts.all === 1 ? "Project" : "Projects"}
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              Track and execute illumination, wedding, interior, and commercial lighting installations.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/crm/custom-fields"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 hover:text-slate-900"
              title="Manage Status, Categories, and Roles"
            >
              <SlidersHorizontal size={15} className="text-blue-600" />
              <span>Enums & Fields</span>
            </Link>

            <button
              onClick={() => void loadProjects()}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 shadow-xs transition hover:bg-slate-50"
              title="Refresh list"
            >
              <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            </button>

            {/* List / Kanban Switcher */}
            <div className="flex h-10 rounded-xl border border-slate-300 bg-white p-1 shadow-xs items-center">
              <button
                onClick={() => setViewMode("table")}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  viewMode === "table"
                    ? "bg-blue-600 text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
                title="Table List View"
              >
                <List className="h-4 w-4" />
              </button>
              <button
                onClick={() => setViewMode("kanban")}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  viewMode === "kanban"
                    ? "bg-blue-600 text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
                title="Pipeline Kanban View"
              >
                <Kanban className="h-4 w-4" />
              </button>
            </div>

            <button
              onClick={handleOpenCreateModal}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-800"
            >
              <Plus size={16} /> New Project
            </button>
          </div>
        </div>

        {/* Metric KPI Cards */}
        <div className="grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-3 lg:grid-cols-7">
          <button
            type="button"
            onClick={() => {
              setStatusFilter("ALL");
              setMeta((m) => ({ ...m, page: 1 }));
            }}
            className={`rounded-2xl border p-3.5 sm:p-4 text-left transition min-w-0 ${
              statusFilter === "ALL"
                ? "border-blue-500 bg-blue-50/50 ring-1 ring-blue-500 shadow-xs"
                : "border-slate-200 bg-white hover:border-slate-300 shadow-xs"
            }`}
          >
            <div className="flex items-center justify-between">
              <p className="text-[11px] sm:text-xs font-medium text-slate-500 truncate">Total Active</p>
              <Briefcase className="h-4 w-4 text-slate-400 shrink-0" />
            </div>
            <p className="mt-2 text-xl sm:text-2xl font-black text-slate-900 truncate">{counts.all}</p>
          </button>

          <button
            type="button"
            onClick={() => {
              setStatusFilter("Upcoming");
              setMeta((m) => ({ ...m, page: 1 }));
            }}
            className={`rounded-2xl border p-3.5 sm:p-4 text-left transition min-w-0 ${
              statusFilter === "Upcoming"
                ? "border-blue-500 bg-blue-50/50 ring-1 ring-blue-500 shadow-xs"
                : "border-slate-200 bg-white hover:border-slate-300 shadow-xs"
            }`}
          >
            <div className="flex items-center justify-between">
              <p className="text-[11px] sm:text-xs font-medium text-slate-500 truncate">Upcoming</p>
              <div className="h-2 w-2 rounded-full bg-blue-500 shrink-0" />
            </div>
            <p className="mt-2 text-xl sm:text-2xl font-black text-blue-600 truncate">{counts.upcoming}</p>
          </button>

          <button
            type="button"
            onClick={() => {
              setStatusFilter("Executing");
              setMeta((m) => ({ ...m, page: 1 }));
            }}
            className={`rounded-2xl border p-3.5 sm:p-4 text-left transition min-w-0 ${
              statusFilter === "Executing"
                ? "border-sky-500 bg-sky-50/50 ring-1 ring-sky-500 shadow-xs"
                : "border-slate-200 bg-white hover:border-slate-300 shadow-xs"
            }`}
          >
            <div className="flex items-center justify-between">
              <p className="text-[11px] sm:text-xs font-medium text-slate-500 truncate">Executing</p>
              <div className="h-2 w-2 rounded-full bg-sky-500 shrink-0" />
            </div>
            <p className="mt-2 text-xl sm:text-2xl font-black text-sky-600 truncate">{counts.executing || 0}</p>
          </button>

          <button
            type="button"
            onClick={() => {
              setStatusFilter("Active");
              setMeta((m) => ({ ...m, page: 1 }));
            }}
            className={`rounded-2xl border p-3.5 sm:p-4 text-left transition min-w-0 ${
              statusFilter === "Active"
                ? "border-purple-500 bg-purple-50/50 ring-1 ring-purple-500 shadow-xs"
                : "border-slate-200 bg-white hover:border-slate-300 shadow-xs"
            }`}
          >
            <div className="flex items-center justify-between">
              <p className="text-[11px] sm:text-xs font-medium text-slate-500 truncate">Active</p>
              <div className="h-2 w-2 rounded-full bg-purple-500 shrink-0" />
            </div>
            <p className="mt-2 text-xl sm:text-2xl font-black text-purple-600 truncate">{counts.active || 0}</p>
          </button>

          <button
            type="button"
            onClick={() => {
              setStatusFilter("Closed");
              setMeta((m) => ({ ...m, page: 1 }));
            }}
            className={`rounded-2xl border p-3.5 sm:p-4 text-left transition min-w-0 ${
              statusFilter === "Closed"
                ? "border-emerald-500 bg-emerald-50/50 ring-1 ring-emerald-500 shadow-xs"
                : "border-slate-200 bg-white hover:border-slate-300 shadow-xs"
            }`}
          >
            <div className="flex items-center justify-between">
              <p className="text-[11px] sm:text-xs font-medium text-slate-500 truncate">Closed</p>
              <div className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
            </div>
            <p className="mt-2 text-xl sm:text-2xl font-black text-emerald-600 truncate">
              {counts.closed || 0}
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setStatusFilter((curr) => (curr === "ARCHIVED" ? "ALL" : "ARCHIVED"));
              setMeta((m) => ({ ...m, page: 1 }));
            }}
            className={`rounded-2xl border p-3.5 sm:p-4 text-left transition min-w-0 ${
              statusFilter === "ARCHIVED"
                ? "border-amber-500 bg-amber-50/80 ring-2 ring-amber-500 shadow-xs"
                : "border-slate-200 bg-white hover:border-slate-300 shadow-xs"
            }`}
          >
            <div className="flex items-center justify-between">
              <p className="text-[11px] sm:text-xs font-medium text-slate-500 truncate">Archived</p>
              <Archive className="h-4 w-4 text-amber-600 shrink-0" />
            </div>
            <p className="mt-2 text-xl sm:text-2xl font-black text-amber-700 truncate">{counts.archived || 0}</p>
          </button>

          <div className="col-span-2 sm:col-span-1 rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 shadow-xs min-w-0">
            <div className="flex items-center justify-between">
              <p className="text-[11px] sm:text-xs font-medium text-slate-500 truncate">Pipeline Sale Value</p>
              <IndianRupee className="h-4 w-4 text-emerald-500 shrink-0" />
            </div>
            <p className="mt-2 text-base sm:text-2xl font-black text-slate-900 truncate" title={`₹${Number(counts.totalSaleValue || 0).toLocaleString("en-IN")}`}>
              ₹{Number(counts.totalSaleValue || 0).toLocaleString("en-IN", {
                maximumFractionDigits: 0,
              })}
            </p>
          </div>
        </div>

        {/* Filter & Sort Bar - Exact Leads Module Pattern */}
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
                placeholder="Search ID (PRJ-20-1), Name, Client, Location…"
                className={`${inputClass} pl-10 pr-8`}
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setMeta((m) => ({ ...m, page: 1 }));
                }}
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

            {/* Status */}
            <select
              className={inputClass}
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setMeta((m) => ({ ...m, page: 1 }));
              }}
            >
              <option value="ALL">All Statuses</option>
              <option value="ARCHIVED">📦 Archived Projects ({counts.archived || 0})</option>
              {statusOptions.map((st) => (
                <option key={st.key} value={st.key}>
                  {st.label}
                </option>
              ))}
            </select>

            {/* Category */}
            <select
              className={inputClass}
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setMeta((m) => ({ ...m, page: 1 }));
              }}
            >
              <option value="ALL">All Categories</option>
              {categoryOptions.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>

            {/* Client Filter */}
            <select
              className={inputClass}
              value={clientFilter}
              onChange={(e) => {
                setClientFilter(e.target.value);
                setMeta((m) => ({ ...m, page: 1 }));
              }}
            >
              <option value="ALL">All Clients</option>
              {clientsDropdown.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.clientId} {c.name}
                </option>
              ))}
            </select>

            {/* Sort Selector */}
            <div className="relative">
              <select
                className={`${inputClass} font-medium text-slate-800 bg-slate-50/60`}
                value={`${sortBy}:${sortOrder}`}
                onChange={(e) => {
                  const [field, order] = e.target.value.split(":");
                  setSortBy(field);
                  setSortOrder((order as "asc" | "desc") || "desc");
                  setMeta((m) => ({ ...m, page: 1 }));
                }}
                title="Sort Order"
              >
                <option value="createdAt:desc">✨ Newest Added</option>
                <option value="createdAt:asc">🕒 Oldest First</option>
                <option value="startDate:asc">📅 Event Date (Soonest)</option>
                <option value="startDate:desc">📅 Event Date (Furthest)</option>
                <option value="saleValue:desc">💰 Value: High to Low</option>
                <option value="saleValue:asc">💰 Value: Low to High</option>
                <option value="name:asc">🔤 Project Name (A → Z)</option>
              </select>
            </div>
          </div>

          {/* Quick Presets & Filter Toggle Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs">
            {/* Quick Price/Sale Value Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-slate-500 mr-1 flex items-center gap-1">
                <IndianRupee size={12} className="text-slate-400" /> Value:
              </span>
              {SALE_VALUE_PRESETS.map((p) => {
                const isActive = priceMin === p.min && priceMax === p.max;
                return (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setPriceMin(p.min);
                      setPriceMax(p.max);
                      setMeta((m) => ({ ...m, page: 1 }));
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

          {/* Advanced Filters Expandable Section */}
          {showAdvancedFilters && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/75 p-4 space-y-4 animate-in fade-in slide-in-from-top-2 duration-200">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* Min / Max Price */}
                <div>
                  <label className={labelClass}>Min Sale Value (₹)</label>
                  <input
                    type="number"
                    placeholder="e.g. 20000"
                    className={inputClass}
                    value={priceMin}
                    onChange={(e) => {
                      setPriceMin(e.target.value);
                      setMeta((m) => ({ ...m, page: 1 }));
                    }}
                  />
                </div>
                <div>
                  <label className={labelClass}>Max Sale Value (₹)</label>
                  <input
                    type="number"
                    placeholder="e.g. 500000"
                    className={inputClass}
                    value={priceMax}
                    onChange={(e) => {
                      setPriceMax(e.target.value);
                      setMeta((m) => ({ ...m, page: 1 }));
                    }}
                  />
                </div>

                {/* Date Range */}
                <div>
                  <label className={labelClass}>Start Date From</label>
                  <input
                    type="date"
                    className={inputClass}
                    value={startDateFrom}
                    onChange={(e) => {
                      setStartDateFrom(e.target.value);
                      setMeta((m) => ({ ...m, page: 1 }));
                    }}
                  />
                </div>
                <div>
                  <label className={labelClass}>Start Date To</label>
                  <input
                    type="date"
                    className={inputClass}
                    value={startDateTo}
                    onChange={(e) => {
                      setStartDateTo(e.target.value);
                      setMeta((m) => ({ ...m, page: 1 }));
                    }}
                  />
                </div>
              </div>

              {/* Location Input & Quick Date Presets Row */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/60 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-500">Location:</span>
                  <input
                    type="text"
                    value={locationFilter}
                    onChange={(e) => {
                      setLocationFilter(e.target.value);
                      setMeta((m) => ({ ...m, page: 1 }));
                    }}
                    placeholder="Filter by city/state..."
                    className={inputClass + " py-1 text-xs max-w-[200px]"}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-slate-500 flex items-center gap-1">
                    <Calendar size={12} className="text-slate-400" /> Date Presets:
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const today = new Date().toISOString().split("T")[0];
                      setStartDateFrom(today);
                      setStartDateTo(today);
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
                      setStartDateFrom(d.toISOString().split("T")[0]);
                      setStartDateTo("");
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
                      setStartDateFrom(d.toISOString().split("T")[0]);
                      setStartDateTo("");
                      setMeta((m) => ({ ...m, page: 1 }));
                    }}
                    className="rounded-md bg-white border border-slate-200 px-2 py-0.5 hover:bg-slate-100 text-slate-700 font-medium"
                  >
                    Last 30 Days
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStartDateFrom("2026-10-01");
                      setStartDateTo("2026-10-31");
                      setMeta((m) => ({ ...m, page: 1 }));
                    }}
                    className="rounded-md bg-white border border-slate-200 px-2 py-0.5 hover:bg-slate-100 text-slate-700 font-medium"
                  >
                    October 2026
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStartDateFrom("");
                      setStartDateTo("");
                      setMeta((m) => ({ ...m, page: 1 }));
                    }}
                    className="rounded-md bg-white border border-slate-200 px-2 py-0.5 hover:bg-slate-100 text-slate-500"
                  >
                    Clear Date
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-slate-700 font-semibold">
                    <input
                      type="checkbox"
                      checked={statusFilter === "ARCHIVED"}
                      onChange={(e) => {
                        setStatusFilter(e.target.checked ? "ARCHIVED" : "ALL");
                        setMeta((m) => ({ ...m, page: 1 }));
                      }}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>View Archived Projects Only ({counts.archived || 0})</span>
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* Active Filter Chips Ribbon */}
          {activeFiltersCount > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs text-slate-600">
              <span className="font-semibold text-slate-400">Active:</span>

              {statusFilter !== "ALL" && (
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                  Status: {statusFilter}
                  <button type="button" onClick={() => setStatusFilter("ALL")}>
                    <X size={11} className="hover:text-rose-600" />
                  </button>
                </span>
              )}

              {categoryFilter !== "ALL" && (
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                  Category: {categoryFilter}
                  <button type="button" onClick={() => setCategoryFilter("ALL")}>
                    <X size={11} className="hover:text-rose-600" />
                  </button>
                </span>
              )}

              {clientFilter !== "ALL" && (
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                  Client: {clientsDropdown.find((c) => c.id === clientFilter)?.name || "Selected Client"}
                  <button type="button" onClick={() => setClientFilter("ALL")}>
                    <X size={11} className="hover:text-rose-600" />
                  </button>
                </span>
              )}

              {locationFilter && (
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                  City: {locationFilter}
                  <button type="button" onClick={() => setLocationFilter("")}>
                    <X size={11} className="hover:text-rose-600" />
                  </button>
                </span>
              )}

              {(priceMin || priceMax) && (
                <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 font-medium text-blue-700">
                  Value: {priceMin ? `₹${Number(priceMin).toLocaleString("en-IN")}` : "0"} –{" "}
                  {priceMax ? `₹${Number(priceMax).toLocaleString("en-IN")}` : "∞"}
                  <button
                    type="button"
                    onClick={() => {
                      setPriceMin("");
                      setPriceMax("");
                    }}
                  >
                    <X size={11} className="hover:text-rose-600" />
                  </button>
                </span>
              )}

              {(startDateFrom || startDateTo) && (
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                  Date: {startDateFrom || "start"} to {startDateTo || "end"}
                  <button
                    type="button"
                    onClick={() => {
                      setStartDateFrom("");
                      setStartDateTo("");
                    }}
                  >
                    <X size={11} className="hover:text-rose-600" />
                  </button>
                </span>
              )}
            </div>
          )}
        </div>

        {/* Select All in Filter Banner (Leads Pattern) */}
        {isAllPageSelected && meta.total > projects.length && (
          <div className="rounded-xl border border-blue-200 bg-blue-50/95 px-4 py-3 text-xs text-blue-900 flex flex-wrap items-center justify-between gap-2 shadow-2xs">
            <div className="flex items-center gap-2">
              <CheckSquare size={16} className="text-blue-600 shrink-0" />
              <span>
                {selectAllInFilter ? (
                  <>
                    All <strong>{meta.total}</strong> projects matching current filters are selected.
                  </>
                ) : (
                  <>
                    All <strong>{projects.length}</strong> projects on this page are selected.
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
                  Select all {meta.total} projects matching current filters
                </button>
              )}
            </div>
          </div>
        )}

        {/* Main Content Area */}
        {loading ? (
          <div className="flex h-64 flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white shadow-xs">
            <RefreshCw className="h-7 w-7 animate-spin text-blue-600" />
            <p className="text-sm font-medium text-slate-500">Loading project pipeline...</p>
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-800">
            {error}
          </div>
        ) : projects.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 p-12 text-center bg-white shadow-xs">
            <Briefcase className="mx-auto h-12 w-12 text-slate-400" />
            <h3 className="mt-3 text-base font-semibold text-slate-900">
              No projects found
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              {activeFiltersCount > 0
                ? "Try clearing your search query or filters."
                : "Create your first project or convert an existing lead."}
            </p>
            <button onClick={handleOpenCreateModal} className={buttonPrimary + " mt-4 text-xs"}>
              <Plus className="mr-1.5 h-3.5 w-3.5" /> New Project
            </button>
          </div>
        ) : viewMode === "table" ? (
          /* EXACT SPREADSHEET TABLE */
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse min-w-[850px] xl:min-w-full">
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
                    <th className="px-3 py-3.5">Project ID</th>
                    <th className="px-3 py-3.5">Project Name</th>
                    <th className="px-3 py-3.5">Client</th>
                    <th className="px-3 py-3.5">Category</th>
                    <th className="px-3 py-3.5">Date</th>
                    <th className="px-3 py-3.5 text-center">Days</th>
                    <th className="px-3 py-3.5">Location</th>
                    <th className="px-3 py-3.5">Status</th>
                    <th className="px-3 py-3.5 text-right">Project Sale Value</th>
                    <th className="px-3 py-3.5 text-center">Team Size</th>
                    <th className="px-3 py-3.5">Updated At</th>
                    <th className="px-3 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {projects.map((p, idx) => {
                    const isSelected = selectedProjectIds.includes(p.id) || selectAllInFilter;
                    return (
                      <tr
                        key={p.id}
                        onClick={() => {
                          setSelectedProjectId(p.id);
                          setIsProjectDrawerOpen(true);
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
                            onChange={(e) => handleToggleSelectProject(p.id, e as any)}
                            className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                          />
                        </td>
                        <td className="px-3 py-3 text-center font-mono text-xs text-slate-400">
                          {(meta.page - 1) * meta.limit + idx + 1}
                        </td>

                        <td className="px-3 py-3 font-mono text-xs font-bold text-blue-600 whitespace-nowrap">
                          {p.projectId}
                        </td>

                        <td className="px-3 py-3 font-semibold text-slate-900">
                          {p.name}
                        </td>

                        <td className="px-3 py-3 text-xs whitespace-nowrap">
                          {p.client ? (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedClientId(p.client!.id);
                                setIsClientDrawerOpen(true);
                              }}
                              className="font-medium text-blue-600 hover:underline"
                            >
                              {p.client.clientId} {p.client.name}
                            </button>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>

                        <td className="px-3 py-3 text-xs text-slate-700">
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                            {p.category}
                          </span>
                        </td>

                        <td className="px-3 py-3 text-xs text-slate-600 whitespace-nowrap">
                          {p.startDate ? displayDate(p.startDate) : "—"}
                        </td>

                        <td className="px-3 py-3 text-center text-xs font-medium text-slate-700 whitespace-nowrap">
                          {p.daysCount || "1"}
                        </td>

                        <td className="px-3 py-3 text-xs text-slate-600 whitespace-nowrap">
                          {p.location || "—"}
                        </td>

                        <td className="px-3 py-3 whitespace-nowrap">
                          {p.deletedAt ? (
                            <span className="inline-flex items-center rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 border border-rose-200">
                              Archived
                            </span>
                          ) : (
                            renderProjectStatusBadge(p.status, statusOptions)
                          )}
                        </td>

                        <td className="px-3 py-3 text-right font-mono text-xs font-bold text-slate-900 whitespace-nowrap">
                          {Number(p.saleValue || 0).toLocaleString("en-IN", {
                            minimumFractionDigits: 2,
                          })}
                        </td>

                        <td className="px-3 py-3 text-center text-xs font-semibold text-slate-700">
                          {p._count?.members || 0}
                        </td>

                        <td className="px-3 py-3 text-xs text-slate-400 whitespace-nowrap">
                          {displayDate(p.updatedAt)}
                        </td>

                        <td className="px-3 py-3 text-right whitespace-nowrap">
                          <div
                            className="flex items-center justify-end gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              onClick={() => {
                                setSelectedProjectId(p.id);
                                setIsProjectDrawerOpen(true);
                              }}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
                              title="View Project"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            {p.deletedAt ? (
                              <button
                                onClick={() => void handleRestoreProject(p.id)}
                                className="rounded-lg p-1.5 text-blue-600 hover:bg-blue-50 transition"
                                title="Restore Project"
                              >
                                <RotateCcw className="h-4 w-4" />
                              </button>
                            ) : (
                              <button
                                onClick={() => setProjectToDelete(p)}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition"
                                title="Delete Project"
                              >
                                <Trash2 className="h-4 w-4" />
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
                    ? `Showing ${(meta.page - 1) * meta.limit + 1}–${Math.min(meta.page * meta.limit, meta.total)} of ${meta.total} projects`
                    : "No projects found"}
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
        ) : (
          /* Kanban Board View - 100% Light Mode */
          <div className="flex gap-4 overflow-x-auto pb-4">
            {statusOptions.map((column) => {
              const columnProjects = kanbanColumns[column.key] || [];
              return (
                <div
                  key={column.key}
                  className="flex w-80 shrink-0 flex-col rounded-2xl border border-slate-200 bg-slate-100/60 p-3 shadow-2xs"
                >
                  <div className="flex items-center justify-between pb-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-800">
                        {column.label}
                      </span>
                      <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                        {columnProjects.length}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col gap-2.5 overflow-y-auto max-h-[650px]">
                    {columnProjects.map((p) => (
                      <div
                        key={p.id}
                        onClick={() => {
                          setSelectedProjectId(p.id);
                          setIsProjectDrawerOpen(true);
                        }}
                        className="cursor-pointer rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs transition hover:border-blue-400 hover:shadow-md"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[11px] font-bold text-blue-600">
                              {p.projectId}
                            </span>
                            {p.deletedAt && (
                              <span className="rounded bg-rose-50 border border-rose-200 px-1.5 py-0.2 text-[9px] font-bold text-rose-700">
                                Archived
                              </span>
                            )}
                          </div>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                            {p.category}
                          </span>
                        </div>

                        <h4 className="mt-1.5 font-bold text-slate-900 line-clamp-1">
                          {p.name}
                        </h4>

                        {p.client && (
                          <p className="mt-1 text-xs text-slate-500 line-clamp-1">
                            Client: {p.client.name}
                          </p>
                        )}

                        <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2 text-xs">
                          <span className="font-bold text-slate-900">
                            ₹{Number(p.saleValue || 0).toLocaleString("en-IN")}
                          </span>
                          <div className="flex items-center gap-2 text-[11px] text-slate-400">
                            <span>{p.daysCount || "1"}d</span>
                            <span>·</span>
                            <span>{p._count?.members || 0} crew</span>
                          </div>
                        </div>
                      </div>
                    ))}
                    {columnProjects.length === 0 && (
                      <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-400 bg-white/50">
                        No projects
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ── PROJECT DETAIL MODAL ── */}
        <ProjectDetailDrawer
          projectId={selectedProjectId}
          isOpen={isProjectDrawerOpen}
          onClose={() => {
            setIsProjectDrawerOpen(false);
            setSelectedProjectId(null);
          }}
          onProjectUpdated={loadProjects}
          onOpenClient={(cId) => {
            setIsProjectDrawerOpen(false);
            setSelectedClientId(cId);
            setIsClientDrawerOpen(true);
          }}
          statusOptions={statusOptions}
          categoryOptions={categoryOptions}
          roleOptions={crewRoleOptions}
        />

        {/* ── CLIENT DETAIL MODAL ── */}
        <ClientDetailDrawer
          clientId={selectedClientId}
          isOpen={isClientDrawerOpen}
          onClose={() => {
            setIsClientDrawerOpen(false);
            setSelectedClientId(null);
          }}
          onClientUpdated={loadProjects}
          onOpenProject={(pId) => {
            setIsClientDrawerOpen(false);
            setSelectedProjectId(pId);
            setIsProjectDrawerOpen(true);
          }}
        />

        {/* ── CREATE PROJECT MODAL (Centered Dialog) ── */}
        {isCreateModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
            <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-md">
                    <Briefcase className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">
                      Create New Project
                    </h3>
                    <p className="text-xs text-slate-500">
                      Auto-sequences ID as PRJ-YY-SN and attaches client records.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setIsCreateModalOpen(false)}
                  className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleCreateProject} className="mt-5 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className={labelClass}>
                      Project ID <span className="text-xs text-slate-400">(Auto or Override)</span>
                    </label>
                    <input
                      type="text"
                      value={formProjectId}
                      onChange={(e) => setFormProjectId(e.target.value)}
                      placeholder="e.g. PRJ-26-1"
                      className={inputClass + " font-mono font-semibold text-blue-600"}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Project Name *</label>
                    <input
                      type="text"
                      required
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      placeholder="e.g. Sunny Wedding or Hotel Mid Town"
                      className={inputClass}
                    />
                  </div>
                </div>

                {/* Client Selector OR Inline New Client */}
                <div className="rounded-2xl border border-blue-100 bg-blue-50/40 p-4">
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-blue-900">
                      Client Account
                    </label>
                    <button
                      type="button"
                      onClick={() => setIsCreatingNewClientInline(!isCreatingNewClientInline)}
                      className="text-xs font-semibold text-blue-600 hover:underline"
                    >
                      {isCreatingNewClientInline
                        ? "← Select Existing Client"
                        : "+ Create New Client"}
                    </button>
                  </div>

                  {isCreatingNewClientInline ? (
                    <div className="space-y-3 pt-1">
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className={labelClass}>New Client Name *</label>
                          <input
                            type="text"
                            required
                            value={newClientName}
                            onChange={(e) => setNewClientName(e.target.value)}
                            placeholder="e.g. Hotel Mid Town"
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className={labelClass}>Client Type</label>
                          <select
                            value={newClientType}
                            onChange={(e) => setNewClientType(e.target.value)}
                            className={inputClass}
                          >
                            {clientTypeOptions.map((opt) => (
                              <option key={opt.key} value={opt.key}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className={labelClass}>Client Mobile</label>
                          <input
                            type="text"
                            value={newClientPhone}
                            onChange={(e) => setNewClientPhone(e.target.value)}
                            placeholder="+91..."
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className={labelClass}>City / Location</label>
                          <input
                            type="text"
                            value={newClientCity}
                            onChange={(e) => setNewClientCity(e.target.value)}
                            placeholder="Chhapra"
                            className={inputClass}
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <SearchableClientDropdown
                        clients={clientsDropdown}
                        value={selectedClientIdForForm}
                        onChange={(id) => setSelectedClientIdForForm(id)}
                        placeholder="-- Choose Existing Client --"
                        allowClear={true}
                        clearLabel="-- No Client Selected --"
                      />
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className={labelClass}>Category</label>
                    <select
                      value={formCategory}
                      onChange={(e) => setFormCategory(e.target.value)}
                      className={inputClass}
                    >
                      {categoryOptions.map((opt) => (
                        <option key={opt.key} value={opt.key}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className={labelClass}>Duration / Days</label>
                    <input
                      type="text"
                      value={formDaysCount}
                      onChange={(e) => setFormDaysCount(e.target.value)}
                      placeholder="2, 3, Permanent"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Status</label>
                    <select
                      value={formStatus}
                      onChange={(e) => setFormStatus(e.target.value)}
                      className={inputClass}
                    >
                      {statusOptions.map((opt) => (
                        <option key={opt.key} value={opt.key}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className={labelClass}>Start Date</label>
                    <input
                      type="date"
                      value={formStartDate}
                      onChange={(e) => setFormStartDate(e.target.value)}
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>End Date</label>
                    <input
                      type="date"
                      value={formEndDate}
                      onChange={(e) => setFormEndDate(e.target.value)}
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Location</label>
                    <input
                      type="text"
                      value={formLocation}
                      onChange={(e) => setFormLocation(e.target.value)}
                      placeholder="e.g. Chhapra"
                      className={inputClass}
                    />
                  </div>
                </div>

                <div>
                  <label className={labelClass}>Project Sale Value (₹)</label>
                  <input
                    type="number"
                    step="any"
                    value={formSaleValue}
                    onChange={(e) =>
                      setFormSaleValue(e.target.value === "" ? "" : parseFloat(e.target.value))
                    }
                    placeholder="e.g. 10000"
                    className={inputClass + " font-bold text-slate-900"}
                  />
                </div>

                <div>
                  <label className={labelClass}>Description / Scope</label>
                  <textarea
                    rows={2}
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                    placeholder="Stage setup, facade lighting, pixel matrix count..."
                    className={inputClass}
                  />
                </div>

                {/* Inline Project Contacts */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                        Project Contacts (Optional)
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Attach existing directory contacts or add new on-site contacts.
                      </p>
                    </div>
                    {!showAddProjectContactForm && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowAddProjectContactForm(true);
                          setProjectContactMode("directory");
                          setSelectedDirectoryContactForProject(null);
                          setProjectContactSearchQuery("");
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-100 transition"
                      >
                        <Plus size={12} /> Add Contact
                      </button>
                    )}
                  </div>

                  {/* Attached Contacts List */}
                  {contactRows.length > 0 && (
                    <div className="mt-3 space-y-2">
                      {contactRows.map((c, i) => (
                        <div
                          key={i}
                          className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-2.5 text-xs shadow-2xs"
                        >
                          <div className="flex items-center gap-2.5">
                            <div className="h-7 w-7 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-[11px] shrink-0">
                              {c.name.slice(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-slate-900">{c.name}</span>
                                {c.isPrimary && (
                                  <span className="rounded bg-amber-100 px-1.5 py-0.2 text-[10px] font-semibold text-amber-800">
                                    Primary
                                  </span>
                                )}
                                {c.contactId && (
                                  <span className="rounded bg-slate-100 px-1.5 py-0.2 text-[10px] font-medium text-slate-600">
                                    Directory
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500">
                                {[c.phone, c.email].filter(Boolean).join(" · ") || "No phone/email"} · Role: {c.role}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setContactRows((prev) => prev.filter((_, idx) => idx !== i))}
                            className="p-1 text-slate-400 hover:text-rose-600 transition"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Add Contact Sub-Form */}
                  {showAddProjectContactForm && (
                    <div className="mt-3 space-y-3 rounded-xl border border-blue-200 bg-white p-3.5 shadow-sm">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                        <span className="text-xs font-bold text-slate-800">Add Contact to Project</span>
                        <div className="flex gap-1 rounded-lg bg-slate-100 p-0.5">
                          <button
                            type="button"
                            onClick={() => setProjectContactMode("directory")}
                            className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-all ${
                              projectContactMode === "directory"
                                ? "bg-white text-blue-700 shadow-xs"
                                : "text-slate-600 hover:text-slate-900"
                            }`}
                          >
                            <Search size={11} /> Search Existing
                          </button>
                          <button
                            type="button"
                            onClick={() => setProjectContactMode("new")}
                            className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-all ${
                              projectContactMode === "new"
                                ? "bg-white text-blue-700 shadow-xs"
                                : "text-slate-600 hover:text-slate-900"
                            }`}
                          >
                            <Plus size={11} /> Add New
                          </button>
                        </div>
                      </div>

                      {projectContactMode === "directory" ? (
                        <div className="space-y-2">
                          {selectedDirectoryContactForProject ? (
                            <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-2.5 flex items-center justify-between text-xs">
                              <div>
                                <p className="font-bold text-blue-950">{selectedDirectoryContactForProject.name}</p>
                                <p className="text-[11px] text-blue-700">
                                  {[selectedDirectoryContactForProject.phone, selectedDirectoryContactForProject.email, selectedDirectoryContactForProject.city]
                                    .filter(Boolean)
                                    .join(" · ") || "No additional info"}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => setSelectedDirectoryContactForProject(null)}
                                className="text-xs font-semibold text-blue-700 underline hover:text-blue-900"
                              >
                                Change
                              </button>
                            </div>
                          ) : (
                            <>
                              <div className="relative">
                                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                                <input
                                  type="text"
                                  value={projectContactSearchQuery}
                                  onChange={(e) => setProjectContactSearchQuery(e.target.value)}
                                  placeholder="Search contact by name, phone, or email..."
                                  className={inputClass + " pl-8 py-1.5 text-xs"}
                                  autoFocus
                                />
                              </div>

                              <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100 bg-slate-50/50">
                                {isSearchingProjectContacts ? (
                                  <p className="p-3 text-center text-xs text-slate-500">Searching...</p>
                                ) : projectContactSearchResults.length > 0 ? (
                                  projectContactSearchResults.map((c) => (
                                    <div
                                      key={c.id}
                                      onClick={() => setSelectedDirectoryContactForProject(c)}
                                      className="p-2 cursor-pointer flex items-center justify-between text-xs transition hover:bg-blue-50"
                                    >
                                      <div>
                                        <p className="font-semibold text-slate-900">{c.name}</p>
                                        <p className="text-[10px] text-slate-500">
                                          {[c.phone, c.email].filter(Boolean).join(" · ") || "No details"}
                                        </p>
                                      </div>
                                      <span className="text-[11px] font-semibold text-blue-600">Select →</span>
                                    </div>
                                  ))
                                ) : (
                                  <p className="p-2.5 text-center text-xs text-slate-500">
                                    {projectContactSearchQuery ? "No matching contacts." : "Type to search contacts."}
                                  </p>
                                )}
                              </div>
                            </>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <input
                            type="text"
                            placeholder="Full Name *"
                            value={inlineContactName}
                            onChange={(e) => setInlineContactName(e.target.value)}
                            className={inputClass + " py-1.5 text-xs"}
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="tel"
                              placeholder="Phone"
                              value={inlineContactPhone}
                              onChange={(e) => setInlineContactPhone(e.target.value)}
                              className={inputClass + " py-1.5 text-xs"}
                            />
                            <input
                              type="email"
                              placeholder="Email"
                              value={inlineContactEmail}
                              onChange={(e) => setInlineContactEmail(e.target.value)}
                              className={inputClass + " py-1.5 text-xs"}
                            />
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-2">
                        <input
                          type="text"
                          placeholder="Role on Site (e.g. Site Manager)"
                          value={inlineContactRole}
                          onChange={(e) => setInlineContactRole(e.target.value)}
                          className={inputClass + " py-1.5 text-xs"}
                        />
                        <label className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={inlineContactIsPrimary}
                            onChange={(e) => setInlineContactIsPrimary(e.target.checked)}
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          />
                          Mark as Primary
                        </label>
                      </div>

                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setShowAddProjectContactForm(false);
                            setSelectedDirectoryContactForProject(null);
                          }}
                          className={buttonGhost + " py-1 text-xs"}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleAttachContactToProject}
                          disabled={projectContactMode === "directory" && !selectedDirectoryContactForProject}
                          className={buttonPrimary + " py-1 text-xs"}
                        >
                          Attach Contact
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Inline Crew assignment */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      Crew & Staff Assignment (Optional)
                    </h4>
                    <button
                      type="button"
                      onClick={() =>
                        setMemberRows((rows) => [
                          ...rows,
                          {
                            employeeId: employeesDropdown[0]?.id || "",
                            role: "Technician",
                            notes: "",
                          },
                        ])
                      }
                      className={buttonGhost + " text-xs"}
                    >
                      <Plus className="mr-1 h-3 w-3" /> Add Crew Member
                    </button>
                  </div>

                  {memberRows.map((mr, idx) => (
                    <div key={idx} className="mt-3 grid grid-cols-3 gap-2">
                      <select
                        value={mr.employeeId}
                        onChange={(e) => {
                          const val = e.target.value;
                          const found = employeesDropdown.find((em) => em.id === val);
                          setMemberRows((rows) =>
                            rows.map((r, i) => (i === idx ? { 
                              ...r, 
                              employeeId: val,
                              role: found?.role && crewRoleOptions.some(cr => cr.key === found.role) ? found.role : r.role
                            } : r)),
                          );
                        }}
                        className={inputClass + " text-xs"}
                      >
                        <option value="">-- Choose Employee --</option>
                        {employeesDropdown.map((emp) => (
                          <option key={emp.id} value={emp.id}>
                            {emp.name} {emp.employeeCode ? `(${emp.employeeCode})` : emp.employeeNumber ? `(#${emp.employeeNumber})` : ""} {emp.role ? `· ${emp.role}` : ""}
                          </option>
                        ))}
                      </select>

                      <select
                        value={mr.role}
                        onChange={(e) => {
                          const val = e.target.value;
                          setMemberRows((rows) =>
                            rows.map((r, i) => (i === idx ? { ...r, role: val } : r)),
                          );
                        }}
                        className={inputClass + " text-xs"}
                      >
                        {crewRoleOptions.map((opt) => (
                          <option key={opt.key} value={opt.key}>
                            {opt.label}
                          </option>
                        ))}
                      </select>

                      <div className="flex items-center justify-between gap-1">
                        <input
                          type="text"
                          value={mr.notes}
                          onChange={(e) => {
                            const val = e.target.value;
                            setMemberRows((rows) =>
                              rows.map((r, i) => (i === idx ? { ...r, notes: val } : r)),
                            );
                          }}
                          placeholder="Task / notes"
                          className={inputClass + " text-xs"}
                        />
                        <button
                          type="button"
                          onClick={() => setMemberRows((rows) => rows.filter((_, i) => i !== idx))}
                          className="text-rose-500 hover:text-rose-700 p-1"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
                  <button
                    type="button"
                    onClick={() => setIsCreateModalOpen(false)}
                    className={buttonGhost}
                  >
                    Cancel
                  </button>
                  <button type="submit" disabled={submitting} className={buttonPrimary}>
                    {submitting ? "Creating Project..." : "Create Project"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Confirm Delete Single Project Modal */}
        <ConfirmModal
          open={!!projectToDelete}
          title="Delete Project"
          body={`Are you sure you want to delete project "${projectToDelete?.name}" (${projectToDelete?.projectId})? This will archive the project.`}
          confirmLabel="Delete"
          variant="danger"
          onConfirm={handleDeleteProject}
          onCancel={() => setProjectToDelete(null)}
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
                  {selectAllInFilter ? "All matching projects selected" : `${selectedCount} selected`}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {statusFilter === "ARCHIVED" ? (
                  <button
                    type="button"
                    onClick={() => void handleBulkRestoreConfirm()}
                    disabled={bulkActionBusy}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 transition shadow-xs disabled:opacity-50"
                    title="Restore selected projects to active pipeline"
                  >
                    <RotateCcw size={14} className={bulkActionBusy ? "animate-spin" : ""} />
                    <span>Restore Selected</span>
                  </button>
                ) : (
                  <>
                    {/* Action 1: Assign Crew/Lead at once */}
                    <button
                      type="button"
                      onClick={() => setIsBulkAssignModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-violet-700 transition shadow-xs"
                      title="Assign team or crew member to selected projects"
                    >
                      <UserCheck size={14} />
                      <span>Assign Crew</span>
                    </button>

                    {/* Action 2: Update Status at once */}
                    <button
                      type="button"
                      onClick={() => setIsBulkStatusModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 transition shadow-xs"
                      title="Update status for all selected projects"
                    >
                      <RefreshCw size={14} />
                      <span>Update Status</span>
                    </button>

                    {/* Action 4: Delete at once */}
                    <button
                      type="button"
                      onClick={() => setIsBulkDeleteModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600/90 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 transition shadow-xs"
                      title="Delete selected projects"
                    >
                      <Trash2 size={14} />
                      <span>Delete Selected</span>
                    </button>
                  </>
                )}

                {/* Action 3: Export CSV */}
                <button
                  type="button"
                  onClick={() => void handleExportCSV()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition shadow-2xs"
                  title="Export selected projects to CSV file"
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

        {/* ── MODAL: Collective Update Status ── */}
        {isBulkStatusModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
            <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <RefreshCw className="h-5 w-5 text-blue-600" />
                  <h3 className="font-bold text-slate-900">Update Status for {selectedCount} Projects</h3>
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
                  <label className={labelClass}>Status Note / Remarks (Optional)</label>
                  <textarea
                    rows={2}
                    value={bulkStatusRemarks}
                    onChange={(e) => setBulkStatusRemarks(e.target.value)}
                    placeholder="Reason or activity note for bulk update..."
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
                    {bulkActionBusy ? "Updating..." : `Apply to ${selectedCount} Projects`}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ── MODAL: Collective Assign Crew ── */}
        {isBulkAssignModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
            <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <UserCheck className="h-5 w-5 text-violet-600" />
                  <h3 className="font-bold text-slate-900">Assign Crew to {selectedCount} Projects</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsBulkAssignModalOpen(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleBulkAssignSubmit} className="mt-4 space-y-4">
                <div>
                  <label className={labelClass}>Select Employee *</label>
                  <SearchableEmployeeDropdown
                    employees={employeesDropdown}
                    value={bulkAssignEmployeeId}
                    onChange={(id, emp) => {
                      setBulkAssignEmployeeId(id);
                      if (
                        emp?.role &&
                        crewRoleOptions.some(
                          (r) => r.key.toLowerCase() === emp.role?.toLowerCase()
                        )
                      ) {
                        const matched = crewRoleOptions.find(
                          (r) => r.key.toLowerCase() === emp.role?.toLowerCase()
                        );
                        if (matched) setBulkAssignRole(matched.key);
                      }
                    }}
                    required={true}
                    placeholder="-- Choose Employee --"
                  />
                </div>

                <div>
                  <label className={labelClass}>Role in Project</label>
                  <select
                    value={bulkAssignRole}
                    onChange={(e) => setBulkAssignRole(e.target.value)}
                    className={inputClass}
                  >
                    {crewRoleOptions.map((r) => (
                      <option key={r.key} value={r.key}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className={labelClass}>Assignment Note (Optional)</label>
                  <input
                    type="text"
                    value={bulkAssignNote}
                    onChange={(e) => setBulkAssignNote(e.target.value)}
                    placeholder="Specific task or instruction..."
                    className={inputClass}
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsBulkAssignModalOpen(false)}
                    className={buttonSecondary}
                  >
                    Cancel
                  </button>
                  <button type="submit" disabled={bulkActionBusy || !bulkAssignEmployeeId} className={buttonPrimary}>
                    {bulkActionBusy ? "Assigning..." : `Assign to ${selectedCount} Projects`}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ── MODAL: Collective Delete Confirm ── */}
        <ConfirmModal
          open={isBulkDeleteModalOpen}
          title="Delete Selected Projects"
          body={`Are you sure you want to delete ${selectedCount} selected project(s)? This will archive them from active pipelines.`}
          confirmLabel="Delete All"
          variant="danger"
          busy={bulkActionBusy}
          onConfirm={handleBulkDeleteConfirm}
          onCancel={() => setIsBulkDeleteModalOpen(false)}
        />
      </div>
    </AuthGate>
  );
}

export default function ProjectsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center bg-slate-50">
          <RefreshCw className="h-6 w-6 animate-spin text-blue-600" />
        </div>
      }
    >
      <ProjectsContent />
    </Suspense>
  );
}
