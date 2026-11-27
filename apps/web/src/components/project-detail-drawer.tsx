"use client";

import { useEffect, useState, useRef } from "react";
import {
  apiRequest,
  buttonDanger,
  buttonGhost,
  buttonPrimary,
  buttonSecondary,
  displayDate,
  displayDateTime,
  formatFileSize,
  inputClass,
  labelClass,
  sortClientsHighestToLowest,
} from "@/lib/ui";
import {
  SearchableClientDropdown,
  SearchableClientItem,
} from "@/components/searchable-client-dropdown";
import {
  AlertCircle,
  Briefcase,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  Edit2,
  ExternalLink,
  FileText,
  History,
  Link as LinkIcon,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Upload,
  User,
  Users,
  X,
} from "lucide-react";
import ConfirmModal from "@/components/confirm-modal";

const DEFAULT_PROJECT_STATUS_OPTIONS = [
  { key: "Upcoming", label: "Upcoming", color: "bg-blue-50 text-blue-700 ring-blue-700/20" },
  { key: "Executing", label: "Executing", color: "bg-sky-50 text-sky-700 ring-sky-700/20" },
  { key: "Active", label: "Active", color: "bg-purple-50 text-purple-700 ring-purple-700/20" },
  { key: "Closed", label: "Closed", color: "bg-emerald-50 text-emerald-700 ring-emerald-700/20" },
  { key: "Aborted", label: "Aborted", color: "bg-rose-50 text-rose-700 ring-rose-700/20" },
];

export type ProjectDrawerData = {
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
    email: string | null;
    city: string | null;
    type: string;
  } | null;
  lead?: {
    id: string;
    name: string;
    phone: string | null;
    status: string;
    city: string | null;
  } | null;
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
  members?: Array<{
    id: string;
    employeeId: string;
    role: string;
    notes: string | null;
    employee: {
      id: string;
      employeeNumber: number;
      name: string;
      role: string | null;
      personalNumber: string | null;
      officialContact: string | null;
      status: string;
    };
  }>;
  files?: Array<{
    id: string;
    leadFileId: string | null;
    category: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
    createdAt: string;
    uploadedBy?: {
      displayName: string | null;
      loginCode: string;
    } | null;
    leadFile?: {
      id: string;
      originalName: string;
      leadId: string;
    } | null;
  }>;
  activities?: Array<{
    id: string;
    type: string;
    occurredAt: string;
    note: string | null;
    previousStatus: string | null;
    newStatus: string | null;
    createdBy?: {
      displayName: string | null;
      loginCode: string;
    } | null;
  }>;
  createdBy?: {
    displayName: string | null;
    loginCode: string;
  } | null;
  updatedBy?: {
    displayName: string | null;
    loginCode: string;
  } | null;
};

type Props = {
  projectId: string | null;
  isOpen: boolean;
  onClose: () => void;
  onProjectUpdated?: () => void;
  onOpenClient?: (clientId: string) => void;
  statusOptions?: Array<{ key: string; label: string; color?: string | null }>;
  categoryOptions?: Array<{ key: string; label: string }>;
  roleOptions?: Array<{ key: string; label: string }>;
};

export default function ProjectDetailDrawer({
  projectId,
  isOpen,
  onClose,
  onProjectUpdated,
  onOpenClient,
  statusOptions = [],
  categoryOptions = [],
  roleOptions = [],
}: Props) {
  const [activeTab, setActiveTab] = useState<"overview" | "contacts" | "team" | "files" | "history">("overview");
  const [project, setProject] = useState<ProjectDrawerData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Quick edit mode
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editClientId, setEditClientId] = useState("");
  const [availableClients, setAvailableClients] = useState<SearchableClientItem[]>([]);
  const [editStatus, setEditStatus] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [editSaleValue, setEditSaleValue] = useState<number>(0);
  const [editStartDate, setEditStartDate] = useState("");
  const [editEndDate, setEditEndDate] = useState("");
  const [editDaysCount, setEditDaysCount] = useState("");
  const [editLocation, setEditLocation] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [savingOverview, setSavingOverview] = useState(false);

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
  const [contactRole, setContactRole] = useState("Site Contact");
  const [contactIsPrimary, setContactIsPrimary] = useState(false);
  const [savingContact, setSavingContact] = useState(false);

  // Add Member / Crew modal
  const [showAddMember, setShowAddMember] = useState(false);
  const [availableEmployees, setAvailableEmployees] = useState<
    Array<{
      id: string;
      name: string;
      role: string | null;
      employeeNumber?: number;
      employeeCode?: string;
      status?: string;
      phone?: string | null;
    }>
  >([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState("");
  const [employeeSearchQuery, setEmployeeSearchQuery] = useState("");
  const [isEmployeeDropdownOpen, setIsEmployeeDropdownOpen] = useState(false);
  const employeeDropdownRef = useRef<HTMLDivElement | null>(null);
  const [memberRole, setMemberRole] = useState("Technician");
  const [memberNotes, setMemberNotes] = useState("");
  const [savingMember, setSavingMember] = useState(false);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        employeeDropdownRef.current &&
        !employeeDropdownRef.current.contains(event.target as Node)
      ) {
        setIsEmployeeDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Upload file
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadCategory, setUploadCategory] = useState("General");
  const [uploadingFile, setUploadingFile] = useState(false);

  // Delete file dual prompt modal (Zero duplication delete logic)
  const [fileToDelete, setFileToDelete] = useState<NonNullable<ProjectDrawerData["files"]>[number] | null>(null);
  const [deletingFile, setDeletingFile] = useState(false);
  const [restoring, setRestoring] = useState(false);

  const handleRestoreProject = async () => {
    if (!projectId) return;
    if (!confirm("Are you sure you want to restore this project to active pipeline?")) return;
    setRestoring(true);
    try {
      await apiRequest(`/projects/${projectId}/restore`, { method: "POST" });
      await fetchProjectDetails(projectId);
      onProjectUpdated?.();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to restore project");
    } finally {
      setRestoring(false);
    }
  };

  // Fetch project details
  const fetchProjectDetails = async (id: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<ProjectDrawerData>(`/projects/${id}`);
      setProject(data);
      setEditName(data.name || "");
      setEditClientId(data.clientId || (data.client?.id ?? ""));
      setEditStatus(data.status || "Upcoming");
      setEditCategory(data.category || "Wedding");
      setEditSaleValue(data.saleValue || 0);
      setEditStartDate(data.startDate ? data.startDate.slice(0, 10) : "");
      setEditEndDate(data.endDate ? data.endDate.slice(0, 10) : "");
      setEditDaysCount(data.daysCount || "");
      setEditLocation(data.location || "");
      setEditDescription(data.description || "");
      setEditNotes(data.notes || "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load project details");
    } finally {
      setLoading(false);
    }
  };

  // Fetch employees for crew assignment
  const fetchEmployees = async () => {
    try {
      const res = await apiRequest<any>("/employees/autocomplete").catch(async () => {
        return apiRequest<any>("/employees?limit=250");
      });
      const list = Array.isArray(res) ? res : res?.data || res?.items || [];
      setAvailableEmployees(list);
    } catch (err) {
      console.error("Failed to load employees for assignment", err);
    }
  };

  // Fetch clients for dropdown
  const fetchClients = async () => {
    try {
      const res = await apiRequest<any>("/clients/autocomplete");
      const list = Array.isArray(res) ? res : res?.data || res?.items || [];
      setAvailableClients(sortClientsHighestToLowest(list));
    } catch (err) {
      console.error("Failed to load clients for drawer", err);
    }
  };

  useEffect(() => {
    if (isOpen && projectId) {
      fetchProjectDetails(projectId);
      fetchEmployees();
      fetchClients();
      setIsEditing(false);
      setActiveTab("overview");
    } else {
      setProject(null);
    }
  }, [isOpen, projectId]);

  const handleSaveOverview = async () => {
    if (!projectId) return;
    setSavingOverview(true);
    try {
      await apiRequest(`/projects/${projectId}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: editName.trim(),
          clientId: editClientId ? editClientId : null,
          status: editStatus,
          category: editCategory,
          saleValue: Number(editSaleValue) || 0,
          startDate: editStartDate || null,
          endDate: editEndDate || null,
          daysCount: editDaysCount.trim() || null,
          location: editLocation.trim() || null,
          description: editDescription.trim() || null,
          notes: editNotes.trim() || null,
        }),
      });
      setIsEditing(false);
      await fetchProjectDetails(projectId);
      onProjectUpdated?.();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to update project");
    } finally {
      setSavingOverview(false);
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
    if (!projectId) return;
    setSavingContact(true);
    try {
      if (contactMode === "directory") {
        if (!selectedDirectoryContact) {
          throw new Error("Please search and select an existing contact from the directory.");
        }
        await apiRequest(`/projects/${projectId}/contacts`, {
          method: "POST",
          body: JSON.stringify({
            contactId: selectedDirectoryContact.id,
            role: contactRole.trim() || "Site Contact",
            isPrimary: contactIsPrimary,
          }),
        });
      } else {
        if (!contactName.trim()) {
          throw new Error("Contact name is required.");
        }
        await apiRequest(`/projects/${projectId}/contacts`, {
          method: "POST",
          body: JSON.stringify({
            name: contactName.trim(),
            phone: contactPhone.trim() || null,
            email: contactEmail.trim() || null,
            role: contactRole.trim() || "Site Contact",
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
      setContactRole("Site Contact");
      setContactIsPrimary(false);
      await fetchProjectDetails(projectId);
      onProjectUpdated?.();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to add contact");
    } finally {
      setSavingContact(false);
    }
  };

  const handleSetPrimaryContact = async (contactId: string, role: string) => {
    if (!projectId) return;
    try {
      await apiRequest(`/projects/${projectId}/contacts`, {
        method: "POST",
        body: JSON.stringify({
          contactId,
          role: role || "Site Contact",
          isPrimary: true,
        }),
      });
      await fetchProjectDetails(projectId);
      onProjectUpdated?.();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to set primary contact");
    }
  };

  const handleDeleteContact = async (contactId: string, name?: string) => {
    if (!projectId) return;
    if (!window.confirm(`Are you sure you want to remove ${name ? `"${name}"` : "this contact"} from this project?`)) {
      return;
    }
    try {
      await apiRequest(`/projects/${projectId}/contacts/${contactId}`, {
        method: "DELETE",
      });
      await fetchProjectDetails(projectId);
      onProjectUpdated?.();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to unlink contact");
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId || !selectedEmployeeId) {
      alert("Please select an employee to assign.");
      return;
    }
    setSavingMember(true);
    try {
      await apiRequest(`/projects/${projectId}/members`, {
        method: "POST",
        body: JSON.stringify({
          employeeId: selectedEmployeeId,
          role: memberRole,
          notes: memberNotes.trim() || null,
        }),
      });
      setShowAddMember(false);
      setSelectedEmployeeId("");
      setEmployeeSearchQuery("");
      setIsEmployeeDropdownOpen(false);
      setMemberRole("Technician");
      setMemberNotes("");
      await fetchProjectDetails(projectId);
      onProjectUpdated?.();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to assign member");
    } finally {
      setSavingMember(false);
    }
  };

  const handleRemoveMember = async (employeeId: string) => {
    if (!projectId) return;
    try {
      await apiRequest(`/projects/${projectId}/members/${employeeId}`, {
        method: "DELETE",
      });
      await fetchProjectDetails(projectId);
      onProjectUpdated?.();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to remove member");
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !projectId) return;
    setUploadingFile(true);
    const formData = new FormData();
    formData.append("file", file);
    formData.append("category", uploadCategory);

    try {
      const response = await fetch(`/api/projects/${projectId}/files`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token") || ""}`,
        },
        body: formData,
      });
      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson.message || "Failed to upload file");
      }
      if (fileInputRef.current) fileInputRef.current.value = "";
      await fetchProjectDetails(projectId);
      onProjectUpdated?.();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to upload file");
    } finally {
      setUploadingFile(false);
    }
  };

  const handleDeleteFile = async (removeFromLead: boolean) => {
    if (!projectId || !fileToDelete) return;
    setDeletingFile(true);
    try {
      await apiRequest(
        `/projects/${projectId}/files/${fileToDelete.id}?removeFromLead=${removeFromLead}`,
        {
          method: "DELETE",
        },
      );
      setFileToDelete(null);
      await fetchProjectDetails(projectId);
      onProjectUpdated?.();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to remove file");
    } finally {
      setDeletingFile(false);
    }
  };

  const filteredAvailableEmployees = availableEmployees.filter((emp) => {
    if (!employeeSearchQuery.trim()) return true;
    const q = employeeSearchQuery.toLowerCase().trim();
    const nameMatch = (emp.name || "").toLowerCase().includes(q);
    const roleMatch = emp.role ? emp.role.toLowerCase().includes(q) : false;
    const numMatch = emp.employeeNumber
      ? String(emp.employeeNumber).includes(q)
      : false;
    const codeMatch = emp.employeeCode
      ? emp.employeeCode.toLowerCase().includes(q)
      : false;
    return nameMatch || roleMatch || numMatch || codeMatch;
  });

  const selectedEmployee = availableEmployees.find(
    (e) => e.id === selectedEmployeeId
  );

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
      <div className="relative my-auto flex max-h-[92vh] w-full max-w-5xl flex-col rounded-3xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
              <Briefcase className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold tracking-wider text-blue-600">
                  {project?.projectId || "Loading..."}
                </span>
                {project?.deletedAt ? (
                  <span className="inline-flex items-center rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 border border-rose-200">
                    Archived
                  </span>
                ) : (
                  project?.status && (
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        project.status === "Closed"
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : project.status === "Aborted"
                          ? "bg-rose-50 text-rose-700 border border-rose-200"
                          : project.status === "Executing"
                          ? "bg-sky-50 text-sky-700 border border-sky-200"
                          : project.status === "Active"
                          ? "bg-purple-50 text-purple-700 border border-purple-200"
                          : "bg-blue-50 text-blue-700 border border-blue-200"
                      }`}
                    >
                      {project.status}
                    </span>
                  )
                )}
                {project?.category && (
                  <span className="rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                    {project.category}
                  </span>
                )}
              </div>
              <h2 className="text-xl font-bold text-slate-900">
                {project?.name || "Project Details"}
              </h2>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {project?.deletedAt && (
              <button
                type="button"
                onClick={handleRestoreProject}
                disabled={restoring}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 shadow-xs transition disabled:opacity-50"
              >
                <RotateCcw size={13} className={restoring ? "animate-spin" : ""} />
                <span>{restoring ? "Restoring..." : "Restore Project"}</span>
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

        {/* Tab Navigation */}
        <div className="flex overflow-x-auto border-b border-slate-200 bg-white px-6">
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
            <span className="rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-600">
              {project?.contacts?.length || 0}
            </span>
          </button>
          <button
            onClick={() => setActiveTab("team")}
            className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition ${
              activeTab === "team"
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            Crew & Team
            <span className="rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-600">
              {project?.members?.length || 0}
            </span>
          </button>
          <button
            onClick={() => setActiveTab("files")}
            className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition ${
              activeTab === "files"
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            Files & Documents
            <span className="rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-600">
              {project?.files?.length || 0}
            </span>
          </button>
          <button
            onClick={() => setActiveTab("history")}
            className={`border-b-2 px-4 py-3 text-sm font-semibold transition ${
              activeTab === "history"
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            History & Logs
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 bg-slate-50/40">
          {loading ? (
            <div className="flex h-64 flex-col items-center justify-center gap-3">
              <RefreshCw className="h-6 w-6 animate-spin text-blue-600" />
              <p className="text-sm font-medium text-slate-500">Loading project details...</p>
            </div>
          ) : error ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
              {error}
            </div>
          ) : !project ? null : (
            <>
              {/* ── OVERVIEW TAB ── */}
              {activeTab === "overview" && (
                <div className="space-y-6">
                  {/* Top Highlight Cards */}
                  <div className="grid grid-cols-3 gap-3">
                    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Project Sale Value
                      </p>
                      <p className="mt-1 text-2xl font-black text-slate-900">
                        ₹{Number(project.saleValue || 0).toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                        })}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Duration / Days
                      </p>
                      <p className="mt-1 text-2xl font-bold text-blue-600">
                        {project.daysCount ? `${project.daysCount} Days` : "—"}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Team Size
                      </p>
                      <p className="mt-1 text-2xl font-bold text-indigo-600">
                        {project.members?.length || 0} Crew
                      </p>
                    </div>
                  </div>

                  {/* Client Banner */}
                  <div className="flex items-center justify-between rounded-2xl border border-blue-200 bg-blue-50/60 p-4 shadow-xs">
                    <div className="flex items-center gap-3">
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
                        <Building2 className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-blue-700">
                          Client Account
                        </p>
                        <h4 className="text-base font-bold text-slate-900">
                          {project.client ? (
                            <>
                              {project.client.name}{" "}
                              <span className="font-mono text-xs font-semibold text-slate-500">
                                ({project.client.clientId})
                              </span>
                            </>
                          ) : (
                            <span className="text-slate-400 italic">No Client Linked</span>
                          )}
                        </h4>
                        {project.client?.city && (
                          <p className="text-xs text-slate-600 font-medium">{project.client.city}</p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIsEditing(true)}
                        className={buttonSecondary + " text-xs"}
                      >
                        <Edit2 className="mr-1 h-3.5 w-3.5" />
                        {project.client ? "Change Client" : "Link Client"}
                      </button>
                      {project.client && (
                        <button
                          type="button"
                          onClick={() => onOpenClient?.(project.client!.id)}
                          className={buttonSecondary + " text-xs"}
                        >
                          View Client <ExternalLink className="ml-1 h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Edit vs View details */}
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                      Project Particulars
                    </h3>
                    <button
                      onClick={() => setIsEditing(!isEditing)}
                      className={buttonGhost + " text-xs"}
                    >
                      {isEditing ? "Cancel" : <><Edit2 className="mr-1.5 h-3.5 w-3.5" /> Edit Details</>}
                    </button>
                  </div>

                  {isEditing ? (
                    <div className="space-y-4 rounded-2xl border border-blue-200 bg-white p-5 shadow-xs">
                      <div>
                        <label className={labelClass}>Project Name *</label>
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className={inputClass}
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className={labelClass}>Client Account</label>
                          {editClientId && (
                            <button
                              type="button"
                              onClick={() => setEditClientId("")}
                              className="text-xs font-semibold text-rose-600 hover:text-rose-800 hover:underline"
                            >
                              Unlink Client
                            </button>
                          )}
                        </div>
                        <SearchableClientDropdown
                          clients={availableClients}
                          value={editClientId}
                          onChange={(id) => setEditClientId(id)}
                          placeholder="-- Search or Choose Client --"
                          allowClear={true}
                          clearLabel="-- No Client Linked (Unlink) --"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className={labelClass}>Category</label>
                          <input
                            type="text"
                            value={editCategory}
                            onChange={(e) => setEditCategory(e.target.value)}
                            className={inputClass}
                            placeholder="Wedding, Interior, etc."
                          />
                        </div>
                        <div>
                          <label className={labelClass}>Status</label>
                          <select
                            value={editStatus}
                            onChange={(e) => setEditStatus(e.target.value)}
                            className={inputClass}
                          >
                            {(statusOptions && statusOptions.length > 0 ? statusOptions : DEFAULT_PROJECT_STATUS_OPTIONS).map((opt) => (
                              <option key={opt.key} value={opt.key}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className={labelClass}>Project Sale Value (₹)</label>
                          <input
                            type="number"
                            step="any"
                            value={editSaleValue}
                            onChange={(e) => setEditSaleValue(parseFloat(e.target.value) || 0)}
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className={labelClass}>Duration / Days</label>
                          <input
                            type="text"
                            value={editDaysCount}
                            onChange={(e) => setEditDaysCount(e.target.value)}
                            className={inputClass}
                            placeholder="e.g. 2, 3, Permanent"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className={labelClass}>Start Date</label>
                          <input
                            type="date"
                            value={editStartDate}
                            onChange={(e) => setEditStartDate(e.target.value)}
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className={labelClass}>End Date</label>
                          <input
                            type="date"
                            value={editEndDate}
                            onChange={(e) => setEditEndDate(e.target.value)}
                            className={inputClass}
                          />
                        </div>
                      </div>

                      <div>
                        <label className={labelClass}>Location</label>
                        <input
                          type="text"
                          value={editLocation}
                          onChange={(e) => setEditLocation(e.target.value)}
                          className={inputClass}
                          placeholder="e.g. Chhapra, Patna"
                        />
                      </div>

                      <div>
                        <label className={labelClass}>Description / Scope</label>
                        <textarea
                          rows={2}
                          value={editDescription}
                          onChange={(e) => setEditDescription(e.target.value)}
                          className={inputClass}
                        />
                      </div>

                      <div>
                        <label className={labelClass}>Internal Notes</label>
                        <textarea
                          rows={2}
                          value={editNotes}
                          onChange={(e) => setEditNotes(e.target.value)}
                          className={inputClass}
                        />
                      </div>

                      <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => {
                            setIsEditing(false);
                            if (project) {
                              setEditClientId(project.clientId || (project.client?.id ?? ""));
                              setEditName(project.name || "");
                              setEditStatus(project.status || "Upcoming");
                              setEditCategory(project.category || "Wedding");
                              setEditSaleValue(project.saleValue || 0);
                              setEditStartDate(project.startDate ? project.startDate.slice(0, 10) : "");
                              setEditEndDate(project.endDate ? project.endDate.slice(0, 10) : "");
                              setEditDaysCount(project.daysCount || "");
                              setEditLocation(project.location || "");
                              setEditDescription(project.description || "");
                              setEditNotes(project.notes || "");
                            }
                          }}
                          className={buttonGhost}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveOverview}
                          disabled={savingOverview}
                          className={buttonPrimary}
                        >
                          {savingOverview ? "Saving..." : "Save Changes"}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs min-w-0">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Project ID</p>
                          <p className="mt-1 font-mono text-sm font-bold text-blue-700 break-words">{project.projectId}</p>
                        </div>
                        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs min-w-0">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Category</p>
                          <p className="mt-1 text-sm font-semibold text-slate-900 break-words">{project.category || "General"}</p>
                        </div>
                        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs min-w-0">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Execution Date</p>
                          <p className="mt-1 text-sm font-semibold text-slate-900 break-words">
                            {project.startDate ? displayDate(project.startDate) : "—"}
                            {project.endDate && ` to ${displayDate(project.endDate)}`}
                          </p>
                        </div>
                        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs min-w-0">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Location / City</p>
                          <p className="mt-1 text-sm font-semibold text-slate-900 break-words">{project.location || "—"}</p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs min-w-0">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Client Account</p>
                          {project.client ? (
                            <div className="mt-1">
                              <p className="text-sm font-bold text-slate-900 break-words">{project.client.name}</p>
                              <p className="text-xs text-slate-500 font-mono mt-0.5">{project.client.clientId} · {project.client.type}</p>
                              {project.client.phone && (
                                <p className="text-xs text-blue-600 mt-1 font-medium">{project.client.phone}</p>
                              )}
                            </div>
                          ) : (
                            <p className="mt-1 text-sm text-slate-400 italic">No client linked</p>
                          )}
                        </div>

                        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs min-w-0">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Primary Site Contact</p>
                          {(() => {
                            const c = project.contacts?.find((x) => x.isPrimary) || project.contacts?.[0];
                            return c ? (
                              <div className="mt-1">
                                <p className="text-sm font-bold text-slate-900 break-words">{c.contact.name}</p>
                                <p className="text-xs text-slate-500 mt-0.5">{c.role || "Site Contact"} {c.isPrimary && "· Primary"}</p>
                                {c.contact.phone && (
                                  <p className="text-xs text-blue-600 mt-1 font-medium">{c.contact.phone}</p>
                                )}
                              </div>
                            ) : (
                              <p className="mt-1 text-sm text-slate-400 italic">No contacts added</p>
                            );
                          })()}
                        </div>

                        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs min-w-0">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Crew / Lead Supervisor</p>
                          {(() => {
                            const m = project.members?.find((x) => x.role.toLowerCase().includes("lead") || x.role.toLowerCase().includes("manager")) || project.members?.[0];
                            return m ? (
                              <div className="mt-1">
                                <p className="text-sm font-bold text-slate-900 break-words">{m.employee.name}</p>
                                <p className="text-xs text-indigo-600 font-medium mt-0.5">
                                  {m.role} · {(m.employee as any).employeeCode || `RCX${String(m.employee.employeeNumber).padStart(5, "0")}`}
                                </p>
                                <p className="text-xs text-slate-400 mt-1">{project.members?.length || 0} crew assigned</p>
                              </div>
                            ) : (
                              <p className="mt-1 text-sm text-slate-400 italic">No team assigned</p>
                            );
                          })()}
                        </div>
                      </div>

                      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Originating CRM Pipeline</p>
                            <p className="mt-1 text-sm font-semibold text-slate-900">
                              {project.lead ? (
                                <span className="text-blue-600 font-semibold">{project.lead.name} {project.lead.phone ? `(${project.lead.phone})` : ""}</span>
                              ) : (
                                <span className="text-slate-400">Direct Entry Project</span>
                              )}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Duration & Timeline</p>
                            <p className="mt-1 text-sm font-semibold text-slate-900">
                              {project.daysCount ? `${project.daysCount} Days` : "1 Day"}
                              {project.startDate && ` (Starts ${displayDate(project.startDate)})`}
                            </p>
                          </div>
                        </div>

                        {project.description && (
                          <div className="border-t border-slate-100 pt-3">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Description & Scope</p>
                            <p className="mt-1 text-sm text-slate-800 break-words leading-relaxed whitespace-pre-wrap">{project.description}</p>
                          </div>
                        )}

                        {project.notes && (
                          <div className="border-t border-slate-100 pt-3">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Internal Operational Notes</p>
                            <p className="mt-1 text-sm text-slate-700 break-words leading-relaxed whitespace-pre-wrap">{project.notes}</p>
                          </div>
                        )}

                        <div className="border-t border-slate-100 pt-3 text-xs text-slate-400 flex flex-wrap justify-between gap-2">
                          <span>Created: {displayDateTime(project.createdAt)}</span>
                          <span>Last Updated: {displayDateTime(project.updatedAt)}</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ── CONTACTS TAB ── */}
              {activeTab === "contacts" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                        Client-side Project Contacts
                      </h3>
                      <p className="text-xs text-slate-500">
                        Key site managers, coordinators, and client representatives.
                      </p>
                    </div>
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
                          Add Project Contact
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
                              placeholder="e.g. Anand Sharma"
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
                          <label className={labelClass}>Role on Site</label>
                          <input
                            type="text"
                            value={contactRole}
                            onChange={(e) => setContactRole(e.target.value)}
                            className={inputClass + " text-xs"}
                            placeholder="Site Manager, Coordinator"
                          />
                        </div>
                        <div className="flex items-end pb-2">
                          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={contactIsPrimary}
                              onChange={(e) => setContactIsPrimary(e.target.checked)}
                              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                            />
                            Primary Site Contact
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

                  {project.contacts && project.contacts.length > 0 ? (
                    <div className="space-y-2">
                      {project.contacts.map((c) => {
                        const cleanPhone = c.contact.phone ? c.contact.phone.replace(/\D/g, "") : "";
                        const waDigits = cleanPhone ? (cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone) : "";
                        const waUrl = waDigits ? `https://wa.me/${waDigits}` : null;
                        return (
                          <div
                            key={c.id}
                            className={`flex items-center justify-between rounded-xl border p-3.5 shadow-xs transition-all ${
                              c.isPrimary
                                ? "border-blue-300 bg-blue-50/20 ring-1 ring-blue-100"
                                : "border-slate-200 bg-white"
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <div
                                className={`flex h-10 w-10 items-center justify-center rounded-xl font-bold text-sm ${
                                  c.isPrimary
                                    ? "bg-blue-600 text-white"
                                    : "bg-blue-50 text-blue-600"
                                }`}
                              >
                                {c.contact.name.charAt(0).toUpperCase()}
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-bold text-slate-900 text-sm">
                                    {c.contact.name}
                                  </span>
                                  {c.isPrimary && (
                                    <span className="inline-flex items-center gap-1 rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-700">
                                      <Star className="h-2.5 w-2.5 fill-blue-700" /> Primary
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-3 text-xs text-slate-500 mt-1 flex-wrap">
                                  <span className="font-medium text-slate-700">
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
                                type="button"
                                onClick={() => handleDeleteContact(c.contactId, c.contact.name)}
                                className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors"
                                title="Remove contact from project"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 bg-white">
                      No client-side contacts assigned to this project yet.
                    </div>
                  )}
                </div>
              )}

              {/* ── CREW & TEAM TAB ── */}
              {activeTab === "team" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                        Crew & Staff Assigned
                      </h3>
                      <p className="text-xs text-slate-500">
                        RCX technicians, electricians, programmers, and project leads.
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        setShowAddMember(true);
                        setSelectedEmployeeId("");
                        setEmployeeSearchQuery("");
                        setIsEmployeeDropdownOpen(false);
                        fetchEmployees();
                      }}
                      className={buttonPrimary + " text-xs"}
                    >
                      <Plus className="mr-1.5 h-3.5 w-3.5" /> Assign Crew Member
                    </button>
                  </div>

                  {showAddMember && (
                    <form
                      onSubmit={handleAddMember}
                      className="space-y-3.5 rounded-2xl border border-blue-200 bg-white p-4 shadow-sm"
                    >
                      <div className="flex items-center justify-between border-b border-blue-50 pb-2">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-blue-900">
                          Assign Staff to Project
                        </h4>
                        <span className="text-[11px] text-slate-500">
                          {availableEmployees.length} staff available
                        </span>
                      </div>

                      {/* Searchable Employee Picker */}
                      {selectedEmployee ? (
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className={labelClass}>Selected Employee *</label>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedEmployeeId("");
                                setEmployeeSearchQuery("");
                                setIsEmployeeDropdownOpen(true);
                              }}
                              className="text-xs font-semibold text-blue-600 hover:text-blue-800 hover:underline"
                            >
                              Change Employee
                            </button>
                          </div>
                          <div className="flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50/70 p-3 shadow-2xs">
                            <div className="flex items-center gap-3">
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 font-bold text-white text-xs shadow-xs">
                                {selectedEmployee.name.slice(0, 2).toUpperCase()}
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-bold text-slate-900">
                                    {selectedEmployee.name}
                                  </span>
                                  {selectedEmployee.employeeCode && (
                                    <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-mono font-semibold text-slate-600 border border-slate-200">
                                      {selectedEmployee.employeeCode}
                                    </span>
                                  )}
                                  {selectedEmployee.status && (
                                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 border border-emerald-100">
                                      {selectedEmployee.status}
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-slate-600 mt-0.5">
                                  <span className="font-medium text-slate-700">
                                    {selectedEmployee.role || "No role specified"}
                                  </span>
                                  {selectedEmployee.phone ? ` · ${selectedEmployee.phone}` : ""}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedEmployeeId("");
                                setEmployeeSearchQuery("");
                                setIsEmployeeDropdownOpen(true);
                              }}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition"
                            >
                              Change
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="relative" ref={employeeDropdownRef}>
                          <label className={labelClass}>Select Employee *</label>
                          <div className="relative">
                            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400 pointer-events-none" />
                            <input
                              type="text"
                              value={employeeSearchQuery}
                              onFocus={() => setIsEmployeeDropdownOpen(true)}
                              onChange={(e) => {
                                setEmployeeSearchQuery(e.target.value);
                                setIsEmployeeDropdownOpen(true);
                              }}
                              placeholder="Search employee by name, role, or ID (e.g. RCX00012)..."
                              className={inputClass + " pl-9 pr-8 text-xs"}
                            />
                            {employeeSearchQuery ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setEmployeeSearchQuery("");
                                  setIsEmployeeDropdownOpen(true);
                                }}
                                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            ) : (
                              <ChevronDown
                                className="absolute right-2.5 top-2.5 h-4 w-4 text-slate-400 cursor-pointer"
                                onClick={() => setIsEmployeeDropdownOpen((prev) => !prev)}
                              />
                            )}
                          </div>

                          {/* Filterable dropdown menu */}
                          {isEmployeeDropdownOpen && (
                            <div className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
                              {filteredAvailableEmployees.length === 0 ? (
                                <div className="p-4 text-center text-xs text-slate-500">
                                  {availableEmployees.length === 0 ? (
                                    <div className="flex flex-col items-center gap-1">
                                      <span>No employees loaded.</span>
                                      <button
                                        type="button"
                                        onClick={fetchEmployees}
                                        className="text-blue-600 underline hover:text-blue-800"
                                      >
                                        Click to reload
                                      </button>
                                    </div>
                                  ) : (
                                    <span>No employees found matching "{employeeSearchQuery}"</span>
                                  )}
                                </div>
                              ) : (
                                <div className="divide-y divide-slate-100">
                                  {filteredAvailableEmployees.map((emp) => (
                                    <div
                                      key={emp.id}
                                      onClick={() => {
                                        setSelectedEmployeeId(emp.id);
                                        setIsEmployeeDropdownOpen(false);
                                        setEmployeeSearchQuery("");
                                        if (
                                          emp.role &&
                                          roleOptions.some(
                                            (ro) => ro.key.toLowerCase() === emp.role?.toLowerCase()
                                          )
                                        ) {
                                          const matched = roleOptions.find(
                                            (ro) => ro.key.toLowerCase() === emp.role?.toLowerCase()
                                          );
                                          if (matched) setMemberRole(matched.key);
                                        }
                                      }}
                                      className="flex items-center justify-between p-2.5 hover:bg-blue-50/80 transition cursor-pointer text-xs"
                                    >
                                      <div className="flex items-center gap-2.5">
                                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-50 font-bold text-indigo-700 text-[11px]">
                                          {emp.name.slice(0, 2).toUpperCase()}
                                        </div>
                                        <div>
                                          <div className="flex items-center gap-1.5">
                                            <span className="font-bold text-slate-900">{emp.name}</span>
                                            {emp.employeeCode && (
                                              <span className="rounded bg-slate-100 px-1.5 py-0.2 text-[10px] font-mono text-slate-600 font-medium">
                                                {emp.employeeCode}
                                              </span>
                                            )}
                                          </div>
                                          <p className="text-[11px] text-slate-500">
                                            {emp.role || "No role"}
                                            {emp.phone ? ` · ${emp.phone}` : ""}
                                          </p>
                                        </div>
                                      </div>
                                      <span className="rounded-md bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-600 hover:bg-blue-100">
                                        Select →
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className={labelClass}>Project Role</label>
                          <select
                            value={memberRole}
                            onChange={(e) => setMemberRole(e.target.value)}
                            className={inputClass}
                          >
                            {roleOptions.map((opt) => (
                              <option key={opt.key} value={opt.key}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className={labelClass}>Notes / Tasks</label>
                          <input
                            type="text"
                            value={memberNotes}
                            onChange={(e) => setMemberNotes(e.target.value)}
                            className={inputClass}
                            placeholder="e.g. Lead stage illumination"
                          />
                        </div>
                      </div>
                      <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => {
                            setShowAddMember(false);
                            setSelectedEmployeeId("");
                            setEmployeeSearchQuery("");
                            setIsEmployeeDropdownOpen(false);
                          }}
                          className={buttonGhost}
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={savingMember || !selectedEmployeeId}
                          className={buttonPrimary}
                        >
                          {savingMember ? "Saving..." : "Assign Staff"}
                        </button>
                      </div>
                    </form>
                  )}

                  {project.members && project.members.length > 0 ? (
                    <div className="grid grid-cols-2 gap-3">
                      {project.members.map((m) => (
                        <div
                          key={m.id}
                          className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs"
                        >
                          <div className="flex items-center gap-3">
                            <div className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-indigo-50 font-bold text-indigo-700 ring-1 ring-slate-200/60">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={`/api/employees/${m.employee.id}/files/current-photo`}
                                alt=""
                                loading="lazy"
                                className="absolute inset-0 h-full w-full object-cover z-10"
                                onError={(e) => {
                                  e.currentTarget.style.display = "none";
                                }}
                              />
                              <span>{m.employee.name.slice(0, 2).toUpperCase()}</span>
                            </div>
                            <div>
                              <p className="font-bold text-slate-900">
                                {m.employee.name}
                              </p>
                              <div className="flex items-center gap-2 text-xs">
                                <span className="rounded bg-indigo-50 border border-indigo-100 px-1.5 py-0.5 font-medium text-indigo-700">
                                  {m.role}
                                </span>
                                {m.employee.personalNumber && (
                                  <span className="text-slate-500 font-medium">
                                    {m.employee.personalNumber}
                                  </span>
                                )}
                              </div>
                              {m.notes && (
                                <p className="mt-1 text-xs text-slate-500 italic">
                                  "{m.notes}"
                                </p>
                              )}
                            </div>
                          </div>
                          <button
                            onClick={() => handleRemoveMember(m.employeeId)}
                            className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            title="Remove member"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 bg-white">
                      No crew or staff members assigned yet.
                    </div>
                  )}
                </div>
              )}

              {/* ── FILES TAB (ZERO DUPLICATION) ── */}
              {activeTab === "files" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                        Project Files & Documents
                      </h3>
                      <p className="text-xs text-slate-500">
                        Zero-duplication storage. Files converted from leads share identical physical storage.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={uploadCategory}
                        onChange={(e) => setUploadCategory(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
                      >
                        <option value="General">General</option>
                        <option value="Contract">Contract</option>
                        <option value="Quotation">Quotation / Proposal</option>
                        <option value="Site Photo">Site Photo</option>
                        <option value="Technical Spec">Technical Spec</option>
                      </select>
                      <button
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploadingFile}
                        className={buttonPrimary + " text-xs"}
                      >
                        <Upload className="mr-1.5 h-3.5 w-3.5" />
                        {uploadingFile ? "Uploading..." : "Upload File"}
                      </button>
                      <input
                        type="file"
                        ref={fileInputRef}
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                    </div>
                  </div>

                  {project.files && project.files.length > 0 ? (
                    <div className="space-y-2">
                      {project.files.map((file) => (
                        <div
                          key={file.id}
                          className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs transition hover:border-slate-300"
                        >
                          <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                              <FileText className="h-5 w-5" />
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-900">
                                  {file.originalName}
                                </span>
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                                  {file.category}
                                </span>
                                {file.leadFileId && (
                                  <span className="flex items-center gap-1 rounded bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 border border-amber-200">
                                    <LinkIcon className="h-2.5 w-2.5" />
                                    Linked from Lead
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-3 text-xs text-slate-400 mt-0.5">
                                <span>{formatFileSize(file.sizeBytes)}</span>
                                <span>·</span>
                                <span>{displayDateTime(file.createdAt)}</span>
                                {file.uploadedBy && (
                                  <>
                                    <span>·</span>
                                    <span>by {file.uploadedBy.displayName || file.uploadedBy.loginCode}</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <a
                              href={`/api/projects/${project.id}/files/${file.id}/download`}
                              download
                              className={buttonSecondary + " text-xs py-1.5 px-2.5"}
                            >
                              <Download className="mr-1 h-3.5 w-3.5" /> Download
                            </a>
                            <button
                              onClick={() => setFileToDelete(file)}
                              className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              title="Delete file"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 bg-white">
                      No files uploaded or linked to this project yet.
                    </div>
                  )}
                </div>
              )}

              {/* ── HISTORY / LOGS TAB ── */}
              {activeTab === "history" && (
                <div className="space-y-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Activity Timeline
                  </h3>

                  {project.activities && project.activities.length > 0 ? (
                    <div className="relative border-l-2 border-slate-200 pl-4 space-y-4">
                      {project.activities.map((act) => (
                        <div key={act.id} className="relative">
                          <div className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-blue-600" />
                          <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-xs">
                            <div className="flex items-center justify-between font-semibold text-slate-900">
                              <span>{act.type.replace(/_/g, " ")}</span>
                              <span className="text-slate-400 font-normal">
                                {displayDateTime(act.occurredAt)}
                              </span>
                            </div>
                            {act.note && (
                              <p className="mt-1 text-slate-600">
                                {act.note}
                              </p>
                            )}
                            {act.createdBy && (
                              <p className="mt-1 text-[11px] text-slate-400">
                                by {act.createdBy.displayName || act.createdBy.loginCode}
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 bg-white">
                      No activity records logged yet.
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* ── SMART FILE REMOVAL MODAL (ZERO-DUPLICATION DELETION PROMPT) ── */}
        {fileToDelete && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
            <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
              <div className="flex items-center gap-3 text-rose-600">
                <AlertCircle className="h-6 w-6" />
                <h3 className="text-lg font-bold text-slate-900">
                  Remove File
                </h3>
              </div>

              <p className="mt-3 text-sm text-slate-700">
                Are you sure you want to remove{" "}
                <span className="font-semibold text-slate-900">
                  "{fileToDelete.originalName}"
                </span>
                ?
              </p>

              {fileToDelete.leadFileId ? (
                <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                  <p className="font-bold">⚠️ Originating Lead File Detected</p>
                  <p className="mt-1 leading-relaxed">
                    This file was linked from the originating Lead. Do you want to remove it only from this Project, or also remove it from the Lead?
                  </p>
                </div>
              ) : (
                <p className="mt-2 text-xs text-slate-500">
                  This action will soft-delete the file from this project.
                </p>
              )}

              <div className="mt-6 flex flex-col gap-2">
                {fileToDelete.leadFileId ? (
                  <>
                    <button
                      type="button"
                      disabled={deletingFile}
                      onClick={() => handleDeleteFile(false)}
                      className={buttonSecondary + " justify-center font-semibold"}
                    >
                      Remove from Project Only (Keep in Lead)
                    </button>
                    <button
                      type="button"
                      disabled={deletingFile}
                      onClick={() => handleDeleteFile(true)}
                      className={buttonDanger + " justify-center font-semibold"}
                    >
                      Remove from Both Project & Lead
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={deletingFile}
                    onClick={() => handleDeleteFile(false)}
                    className={buttonDanger + " justify-center font-semibold"}
                  >
                    {deletingFile ? "Deleting..." : "Confirm Delete"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setFileToDelete(null)}
                  className={buttonGhost + " justify-center mt-1"}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
