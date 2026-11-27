"use client";

import Link from "next/link";
import AuthGate from "../../auth-gate";
import ConfirmModal from "@/components/confirm-modal";
import {
  inputClass,
  labelClass,
  buttonPrimary,
  buttonSecondary,
  buttonDanger,
  buttonGhost,
  statusBadgeClass,
  displayDate,
  formatFileSize,
  apiRequest,
  uploadRequest,
} from "@/lib/ui";
import {
  UserPlus,
  RefreshCw,
  Search,
  RotateCcw,
  Eye,
  Edit3,
  Archive,
  Download,
  AlertCircle,
  CheckCircle2,
  FileText,
  User,
  Phone,
  Mail,
  Calendar,
  CreditCard,
  Building,
  Sparkles,
  SlidersHorizontal,
  X,
  History,
  ChevronDown,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Filter,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";

const buttonClass = buttonSecondary;
const request = apiRequest;

type Employee = {
  id: string;
  employeeNumber: number;
  employeeCode: string;
  name: string;
  role: string | null;
  personalNumber: string | null;
  personalEmail: string | null;
  officialEmail: string | null;
  officialContact: string | null;
  emergencyContact: string | null;
  jobType: string | null;
  status: string;
  insuranceStatus: string | null;
  employeeRating: number | null;
  bloodGroup: string | null;
  joiningDate: string | null;
  currentAddress: string | null;
  permanentAddress: string | null;
  accountNumber: string | null;
  ifscCode: string | null;
  aadhaarNumber: string | null;
  dateOfBirth: string | null;
  idExpiryDate: string | null;
  leavingDate: string | null;
  deletedAt: string | null;
};

type EmployeePage = {
  data: Employee[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

type EmployeeFile = {
  id: string;
  employeeId: string;
  category: "PHOTO" | "ID_CARD" | "DOCUMENT";
  isCurrent: boolean;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
};

type EmployeeForm = {
  name: string;
  role: string;
  personalNumber: string;
  personalEmail: string;
  officialEmail: string;
  officialContact: string;
  emergencyContact: string;
  jobType: string;
  status: string;
  insuranceStatus: string;
  employeeRating: string;
  bloodGroup: string;
  joiningDate: string;
  currentAddress: string;
  permanentAddress: string;
  accountNumber: string;
  ifscCode: string;
  aadhaarNumber: string;
  dateOfBirth: string;
  idExpiryDate: string;
  leavingDate: string;
};

const emptyForm: EmployeeForm = {
  name: "",
  role: "",
  personalNumber: "",
  personalEmail: "",
  officialEmail: "",
  officialContact: "",
  emergencyContact: "",
  jobType: "",
  status: "Working",
  insuranceStatus: "No Insurance",
  employeeRating: "",
  bloodGroup: "",
  joiningDate: "",
  currentAddress: "",
  permanentAddress: "",
  accountNumber: "",
  ifscCode: "",
  aadhaarNumber: "",
  dateOfBirth: "",
  idExpiryDate: "",
  leavingDate: "",
};

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-gray-700">{label}</span>
      {children}
    </label>
  );
}

type EmployeeProfileTab = "overview" | "documents" | "archived" | "audit";

type EmployeeAuditItem = {
  id: string;
  actorAccountId: string | null;
  actor: { loginCode: string; displayName: string | null } | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  outcome: string;
  summary: string;
  metadata: unknown;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
};

function EmployeeRegister() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [pagination, setPagination] = useState<EmployeePage["pagination"]>({
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 0,
  });

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [jobType, setJobType] = useState("");
  const [role, setRole] = useState("");
  const [insuranceStatus, setInsuranceStatus] = useState("");
  const [bloodGroup, setBloodGroup] = useState("");
  const [hasPhoto, setHasPhoto] = useState("");
  const [joiningDateFrom, setJoiningDateFrom] = useState("");
  const [joiningDateTo, setJoiningDateTo] = useState("");
  const [sortBy, setSortBy] = useState("employeeNumber");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [page, setPage] = useState(1);
  const [showDeleted, setShowDeleted] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [details, setDetails] = useState<Employee | null>(null);
  const [form, setForm] = useState<EmployeeForm>(emptyForm);
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<string[]>([]);

  const [employeeFiles, setEmployeeFiles] = useState<EmployeeFile[]>([]);
  const [filesLoading, setFilesLoading] = useState(false);
  const [fileBusy, setFileBusy] = useState(false);
  const [fileError, setFileError] = useState("");
  const [fileMessage, setFileMessage] = useState("");
  const [photoVersion, setPhotoVersion] = useState(0);
  const [generatingIdCard, setGeneratingIdCard] = useState(false);
  const [idCardMessage, setIdCardMessage] = useState<string | null>(null);
  const [previewFile, setPreviewFile] = useState<{
    name: string;
    url: string;
    previewUrl?: string;
    downloadUrl?: string;
    mimeType: string;
    sizeBytes?: number;
  } | null>(null);

  const [profileTab, setProfileTab] = useState<EmployeeProfileTab>("overview");

  const [archivedFiles, setArchivedFiles] = useState<EmployeeFile[]>([]);

  const currentIdCard = employeeFiles.find(
    (f) => f.category === "ID_CARD" && f.isCurrent,
  );
  const outdatedIdCard = !currentIdCard
    ? [...employeeFiles, ...archivedFiles].find((f) => f.category === "ID_CARD")
    : null;

  const [archivedFilesLoading, setArchivedFilesLoading] = useState(false);
  const [employeeAudit, setEmployeeAudit] = useState<EmployeeAuditItem[]>([]);
  const [employeeAuditLoading, setEmployeeAuditLoading] = useState(false);
  const [employeeAuditError, setEmployeeAuditError] = useState("");
  const [canReadAudit, setCanReadAudit] = useState(false);
  const [canArchiveEmployee, setCanArchiveEmployee] = useState(false);
  const [canRestoreEmployee, setCanRestoreEmployee] = useState(false);
  const [formSection, setFormSection] = useState<"general" | "contact" | "identity" | "bank">("general");

  const [confirmModal, setConfirmModal] = useState<{
    open: boolean;
    title: string;
    body: React.ReactNode;
    confirmLabel?: string;
    variant?: "danger" | "primary";
    action: () => Promise<void>;
  }>({
    open: false,
    title: "",
    body: null,
    action: async () => {},
  });
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Dynamic customizable enums from custom options service
  const [statusOptions, setStatusOptions] = useState<Array<{ id: string; key: string; label: string; color?: string | null }>>([
    { id: "1", key: "Working", label: "Working" },
    { id: "2", key: "Part Time", label: "Part Time" },
    { id: "3", key: "Not working", label: "Not working" },
    { id: "4", key: "Blacklisted", label: "Blacklisted" },
    { id: "5", key: "Resigned", label: "Resigned" },
    { id: "6", key: "Terminated", label: "Terminated" },
  ]);

  const [jobTypeOptions, setJobTypeOptions] = useState<Array<{ id: string; key: string; label: string; color?: string | null }>>([
    { id: "1", key: "Permanent", label: "Permanent" },
    { id: "2", key: "Temporary", label: "Temporary" },
    { id: "3", key: "Contract", label: "Contract" },
    { id: "4", key: "Daily Wages", label: "Daily Wages" },
    { id: "5", key: "Freelance", label: "Freelance" },
  ]);

  const [roleOptions, setRoleOptions] = useState<Array<{ id: string; key: string; label: string; color?: string | null }>>([
    { id: "1", key: "Technician", label: "Technician" },
    { id: "2", key: "Electrician", label: "Electrician" },
    { id: "3", key: "Driver", label: "Driver" },
    { id: "4", key: "Manager", label: "Manager" },
    { id: "5", key: "Supervisor", label: "Supervisor" },
    { id: "6", key: "Sales Executive", label: "Sales Executive" },
    { id: "7", key: "Helper", label: "Helper" },
    { id: "8", key: "Accountant", label: "Accountant" },
  ]);

  const [insuranceOptions, setInsuranceOptions] = useState<Array<{ id: string; key: string; label: string; color?: string | null }>>([
    { id: "1", key: "Active", label: "Active" },
    { id: "2", key: "No Insurance", label: "No Insurance" },
    { id: "3", key: "Inactive", label: "Inactive" },
    { id: "4", key: "Pending", label: "Pending" },
  ]);

  const [bloodGroupOptions, setBloodGroupOptions] = useState<Array<{ id: string; key: string; label: string; color?: string | null }>>([
    { id: "1", key: "A+", label: "A+" },
    { id: "2", key: "A-", label: "A-" },
    { id: "3", key: "B+", label: "B+" },
    { id: "4", key: "B-", label: "B-" },
    { id: "5", key: "AB+", label: "AB+" },
    { id: "6", key: "AB-", label: "AB-" },
    { id: "7", key: "O+", label: "O+" },
    { id: "8", key: "O-", label: "O-" },
  ]);

  useEffect(() => {
    apiRequest<Array<{ id: string; key: string; label: string; color?: string | null }>>("/crm/custom-options?category=EMPLOYEE_STATUS")
      .then((items) => {
        if (Array.isArray(items) && items.length > 0) setStatusOptions(items);
      })
      .catch(() => {});

    apiRequest<Array<{ id: string; key: string; label: string; color?: string | null }>>("/crm/custom-options?category=EMPLOYEE_JOB_TYPE")
      .then((items) => {
        if (Array.isArray(items) && items.length > 0) setJobTypeOptions(items);
      })
      .catch(() => {});

    apiRequest<Array<{ id: string; key: string; label: string; color?: string | null }>>("/crm/custom-options?category=EMPLOYEE_ROLE")
      .then((items) => {
        if (Array.isArray(items) && items.length > 0) setRoleOptions(items);
      })
      .catch(() => {});

    apiRequest<Array<{ id: string; key: string; label: string; color?: string | null }>>("/crm/custom-options?category=EMPLOYEE_INSURANCE_STATUS")
      .then((items) => {
        if (Array.isArray(items) && items.length > 0) setInsuranceOptions(items);
      })
      .catch(() => {});

    apiRequest<Array<{ id: string; key: string; label: string; color?: string | null }>>("/crm/custom-options?category=EMPLOYEE_BLOOD_GROUP")
      .then((items) => {
        if (Array.isArray(items) && items.length > 0) setBloodGroupOptions(items);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!details || profileTab !== "audit") return;
    let cancelled = false;
    setEmployeeAuditLoading(true);
    setEmployeeAuditError("");

    request<{ items: EmployeeAuditItem[] }>(
      `/audit?targetType=Employee&targetId=${details.id}&page=1&pageSize=50`,
    )
      .then((res) => {
        if (!cancelled) {
          // Only show actual modifications (data changes, file operations, status changes)
          const filtered = (res.items ?? []).filter((item) => {
            const act = (item.action || "").toUpperCase();
            return (
              !act.endsWith("_LISTED") &&
              !act.endsWith("_READ") &&
              !act.endsWith("_VIEWED") &&
              !act.endsWith("_DOWNLOADED") &&
              !act.endsWith("_ACCESSED") &&
              !act.includes("EXPORT") &&
              !act.includes("SEARCH")
            );
          });
          setEmployeeAudit(filtered);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setEmployeeAuditError(
            err instanceof Error ? err.message : "Could not load activity history",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setEmployeeAuditLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [details, profileTab]);

  useEffect(() => {
    let cancelled = false;

    request<{ user: { permissions: string[] } }>("/auth/me")
      .then((result) => {
        if (!cancelled) {
          setCanReadAudit(result.user.permissions.includes("audit.read"));
          setCanArchiveEmployee(result.user.permissions.includes("employee.archive"));
          setCanRestoreEmployee(result.user.permissions.includes("employee.restore"));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCanReadAudit(false);
          setCanArchiveEmployee(false);
          setCanRestoreEmployee(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const activeFiltersCount = [
    Boolean(search),
    Boolean(status),
    Boolean(role),
    Boolean(jobType),
    Boolean(insuranceStatus),
    Boolean(bloodGroup),
    Boolean(hasPhoto),
    Boolean(joiningDateFrom || joiningDateTo),
    Boolean(showDeleted),
  ].filter(Boolean).length;

  const handleResetFilters = () => {
    setSearchInput("");
    setSearch("");
    setStatus("");
    setRole("");
    setJobType("");
    setInsuranceStatus("");
    setBloodGroup("");
    setHasPhoto("");
    setJoiningDateFrom("");
    setJoiningDateTo("");
    setShowDeleted(false);
    setSortBy("employeeNumber");
    setSortOrder("asc");
    setPage(1);
  };

  const handleSortSelection = (val: string) => {
    const [field, order] = val.split(":");
    if (field && (order === "asc" || order === "desc")) {
      setSortBy(field);
      setSortOrder(order);
      setPage(1);
    }
  };

  const handleToggleColumnSort = (field: string) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortBy(field);
      setSortOrder("asc");
    }
    setPage(1);
  };

  const loadEmployees = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(pagination.limit),
        sortBy,
        sortOrder,
      });

      if (search) params.set("search", search);
      if (status) params.set("status", status);
      if (jobType) params.set("jobType", jobType);
      if (role) params.set("role", role);
      if (insuranceStatus) params.set("insuranceStatus", insuranceStatus);
      if (bloodGroup) params.set("bloodGroup", bloodGroup);
      if (hasPhoto) params.set("hasPhoto", hasPhoto);
      if (joiningDateFrom) params.set("joiningDateFrom", joiningDateFrom);
      if (joiningDateTo) params.set("joiningDateTo", joiningDateTo);

      const endpoint = showDeleted
        ? `/employees/deleted?${params}`
        : `/employees?${params}`;

      const result = await request<EmployeePage>(endpoint);
      setEmployees(result.data);
      setPagination(result.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load employees");
    } finally {
      setLoading(false);
    }
  }, [
    page,
    pagination.limit,
    search,
    status,
    jobType,
    role,
    insuranceStatus,
    bloodGroup,
    hasPhoto,
    joiningDateFrom,
    joiningDateTo,
    sortBy,
    sortOrder,
    showDeleted,
  ]);

  useEffect(() => {
    void loadEmployees();
  }, [loadEmployees]);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setError("");
    setFormOpen(true);
  }

  async function openEdit(employee: Employee) {
    try {
      const full = await request<Employee>(`/employees/${employee.id}`);
      setEditing(full);

      setForm({
        name: full.name ?? "",
        role: full.role ?? "",
        personalNumber: full.personalNumber ?? "",
        personalEmail: full.personalEmail ?? "",
        officialEmail: full.officialEmail ?? "",
        officialContact: full.officialContact ?? "",
        emergencyContact: full.emergencyContact ?? "",
        jobType: full.jobType ?? "",
        status: full.status ?? "Working",
        insuranceStatus: full.insuranceStatus ?? "No Insurance",
        employeeRating:
          full.employeeRating == null ? "" : String(full.employeeRating),
        bloodGroup: full.bloodGroup ?? "",
        joiningDate: full.joiningDate?.slice(0, 10) ?? "",
        currentAddress: full.currentAddress ?? "",
        permanentAddress: full.permanentAddress ?? "",
        accountNumber: full.accountNumber ?? "",
        ifscCode: full.ifscCode ?? "",
        aadhaarNumber: full.aadhaarNumber ?? "",
        dateOfBirth: full.dateOfBirth?.slice(0, 10) ?? "",
        idExpiryDate: full.idExpiryDate?.slice(0, 10) ?? "",
        leavingDate: full.leavingDate?.slice(0, 10) ?? "",
      });

      setError("");
      setFormOpen(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load employee");
    }
  }

  async function openDetails(employee: Employee) {
    setFileError("");
    setFileMessage("");
    setIdCardMessage(null);
    setEmployeeFiles([]);
    setArchivedFiles([]);
    setEmployeeAudit([]);
    setEmployeeAuditError("");
    setProfileTab("overview");
    setFilesLoading(true);
    setArchivedFilesLoading(false);

    try {
      const full = await request<Employee>(`/employees/${employee.id}`);
      setDetails(full);

      try {
        const files = await request<EmployeeFile[]>(
          `/employees/${employee.id}/files`,
        );
        setEmployeeFiles(files);
      } catch (err) {
        setFileError(
          err instanceof Error ? err.message : "Could not load active files",
        );
      }

      if (!showDeleted) {
        setArchivedFilesLoading(true);

        try {
          const files = await request<EmployeeFile[]>(
            `/employees/${employee.id}/files/archived`,
          );
          setArchivedFiles(files);
        } catch (err) {
          setFileError(
            err instanceof Error
              ? err.message
              : "Could not load archived files",
          );
        } finally {
          setArchivedFilesLoading(false);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load details");
    } finally {
      setFilesLoading(false);
    }
  }

  async function uploadEmployeePhoto(file: File) {
    if (!details) return;

    setFileBusy(true);
    setFileError("");
    setFileMessage("");

    try {
      const body = new FormData();
      body.append("file", file);

      await uploadRequest(`/employees/${details.id}/files/photo`, body);

      const files = await request<EmployeeFile[]>(
        `/employees/${details.id}/files`,
      );

      setEmployeeFiles(files);
      setPhotoVersion((version) => version + 1);
      setFileMessage("Photo uploaded successfully.");
      if (!showDeleted) {
        try {
          const archived = await request<EmployeeFile[]>(
            `/employees/${details.id}/files/archived`,
          );
          setArchivedFiles(archived);
        } catch {}
      }
    } catch (err) {
      setFileError(err instanceof Error ? err.message : "Photo upload failed");
    } finally {
      setFileBusy(false);
    }
  }

  async function generateEmployeeIdCard() {
    if (!details || generatingIdCard) return;
    setGeneratingIdCard(true);
    setIdCardMessage(null);
    setFileError("");
    setFileMessage("");

    try {
      await request<EmployeeFile>(
        `/employees/${details.id}/files/generate-id-card`,
        { method: "POST" },
      );

      const files = await request<EmployeeFile[]>(
        `/employees/${details.id}/files`,
      );
      setEmployeeFiles(files);

      if (!showDeleted) {
        try {
          const archived = await request<EmployeeFile[]>(
            `/employees/${details.id}/files/archived`,
          );
          setArchivedFiles(archived);
        } catch {}
      }

      setIdCardMessage("Official ID Card generated successfully!");
      setFileMessage("Official ID Card generated successfully!");
    } catch (err) {
      setFileError(
        err instanceof Error ? err.message : "Failed to generate ID card",
      );
    } finally {
      setGeneratingIdCard(false);
    }
  }

  async function uploadEmployeeDocuments(files: File[]) {
    if (!details || files.length === 0 || fileBusy) return;

    setFileBusy(true);
    setFileError("");
    setFileMessage("");

    try {
      const body = new FormData();

      for (const file of files) {
        body.append("files", file);
      }

      await uploadRequest(`/employees/${details.id}/files/documents`, body);

      const updatedFiles = await request<EmployeeFile[]>(
        `/employees/${details.id}/files`,
      );

      setEmployeeFiles(updatedFiles);
      setFileMessage(
        `${files.length} document${files.length === 1 ? "" : "s"} uploaded successfully.`,
      );
    } catch (err) {
      setFileError(
        err instanceof Error ? err.message : "Document upload failed",
      );
    } finally {
      setFileBusy(false);
    }
  }

  async function archiveEmployeeFile(file: EmployeeFile) {
    if (!details || fileBusy) return;

    if (file.category === "PHOTO" && file.isCurrent) {
      setFileError("The current profile photo cannot be archived.");
      return;
    }

    setConfirmModal({
      open: true,
      title: "Archive document",
      body: (
        <span>
          Are you sure you want to archive <strong>{file.originalName}</strong>?
          It will disappear from the active file list, but its history and stored file will be preserved.
        </span>
      ),
      confirmLabel: "Archive document",
      variant: "danger",
      action: async () => {
        setFileBusy(true);
        setFileError("");
        setFileMessage("");

        try {
          await request<{ id: string; archived: boolean }>(
            `/employees/${details.id}/files/${file.id}`,
            { method: "DELETE" },
          );

          const updatedFiles = await request<EmployeeFile[]>(
            `/employees/${details.id}/files`,
          );
          const updatedArchivedFiles = await request<EmployeeFile[]>(
            `/employees/${details.id}/files/archived`,
          );

          setEmployeeFiles(updatedFiles);
          setArchivedFiles(updatedArchivedFiles);
          setFileMessage(`"${file.originalName}" was archived.`);
        } catch (err) {
          setFileError(
            err instanceof Error ? err.message : "Could not archive the file",
          );
        } finally {
          setFileBusy(false);
        }
      },
    });
  }

  async function saveEmployee(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");

    const payload = {
      name: form.name.trim(),
      role: form.role.trim() || null,
      personalNumber: form.personalNumber.trim() || null,
      personalEmail: form.personalEmail.trim() || null,
      officialEmail: form.officialEmail.trim() || null,
      officialContact: form.officialContact.trim() || null,
      emergencyContact: form.emergencyContact.trim() || null,
      jobType: form.jobType || null,
      status: form.status,
      insuranceStatus: form.insuranceStatus || null,
      employeeRating:
        form.employeeRating === "" ? null : Number(form.employeeRating),
      bloodGroup: form.bloodGroup || null,
      joiningDate: form.joiningDate || null,
      currentAddress: form.currentAddress.trim() || null,
      permanentAddress: form.permanentAddress.trim() || null,
      accountNumber: form.accountNumber.trim() || null,
      ifscCode: form.ifscCode.trim().toUpperCase() || null,
      aadhaarNumber: form.aadhaarNumber.trim() || null,
      dateOfBirth: form.dateOfBirth || null,
      idExpiryDate: form.idExpiryDate || null,
      leavingDate: form.leavingDate || null,
    };

    try {
      if (editing) {
        await request(`/employees/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await request("/employees", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }

      setFormOpen(false);
      await loadEmployees();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save employee");
    } finally {
      setSaving(false);
    }
  }

  function deleteEmployee(employee: Employee) {
    setConfirmModal({
      open: true,
      title: "Archive employee",
      body: (
        <span>
          Are you sure you want to move <strong>{employee.name}</strong> (
          {employee.employeeCode}) to deleted employees? You can restore them anytime.
        </span>
      ),
      confirmLabel: "Archive employee",
      variant: "danger",
      action: async () => {
        try {
          await request(`/employees/${employee.id}`, { method: "DELETE" });
          setDetails(null);
          await loadEmployees();
        } catch (err) {
          setError(
            err instanceof Error ? err.message : "Could not delete employee",
          );
        }
      },
    });
  }

  async function restoreEmployee(employee: Employee) {
    try {
      await request(`/employees/${employee.id}/restore`, { method: "POST" });
      setDetails(null);
      await loadEmployees();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not restore employee",
      );
    }
  }

  function applySearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  }

  function changeStatus(value: string) {
    setPage(1);
    setStatus(value);
  }

  function changeJobType(value: string) {
    setPage(1);
    setJobType(value);
  }

  const handleToggleSelectEmployee = (id: string) => {
    setSelectedEmployeeIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const handleToggleSelectAllEmployees = () => {
    if (selectedEmployeeIds.length === employees.length) {
      setSelectedEmployeeIds([]);
    } else {
      setSelectedEmployeeIds(employees.map((e) => e.id));
    }
  };

  const handleBulkArchive = () => {
    if (selectedEmployeeIds.length === 0) return;
    setConfirmModal({
      open: true,
      title: "Archive selected employees",
      body: (
        <span>
          Are you sure you want to move <strong>{selectedEmployeeIds.length}</strong> selected employee(s) to deleted employees? You can restore them anytime.
        </span>
      ),
      confirmLabel: `Archive ${selectedEmployeeIds.length} employees`,
      variant: "danger",
      action: async () => {
        try {
          for (const id of selectedEmployeeIds) {
            await request(`/employees/${id}`, { method: "DELETE" });
          }
          setSelectedEmployeeIds([]);
          await loadEmployees();
        } catch (err) {
          setError(err instanceof Error ? err.message : "Could not archive employees");
        }
      },
    });
  };

  const handleBulkRestore = async () => {
    if (selectedEmployeeIds.length === 0) return;
    if (!window.confirm(`Restore ${selectedEmployeeIds.length} selected employee(s)?`)) return;
    try {
      for (const id of selectedEmployeeIds) {
        await request(`/employees/${id}/restore`, { method: "POST" });
      }
      setSelectedEmployeeIds([]);
      await loadEmployees();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not restore employees");
    }
  };

  const handleExportEmployeesCsv = () => {
    const targetEmployees = employees.filter((e) => selectedEmployeeIds.includes(e.id));
    const headers = ["Employee Code", "Name", "Role", "Personal Phone", "Official Contact", "Personal Email", "Official Email", "Job Type", "Status", "Joined Date"];
    const rows = targetEmployees.map((e) => [
      `"${e.employeeCode}"`,
      `"${e.name}"`,
      `"${e.role || ""}"`,
      `"${e.personalNumber || ""}"`,
      `"${e.officialContact || ""}"`,
      `"${e.personalEmail || ""}"`,
      `"${e.officialEmail || ""}"`,
      `"${e.jobType || ""}"`,
      `"${e.status}"`,
      `"${e.joiningDate || ""}"`,
    ]);
    const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `employees_export_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto w-full max-w-[1560px] space-y-6 px-3 py-6 sm:px-6 lg:px-8">
        {/* Page Toolbar */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-950">
              Employee Register
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Directory of all active and archived team members
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void loadEmployees()}
              className={buttonSecondary}
              disabled={loading}
            >
              <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
              Refresh
            </button>
            <Link
              href="/crm/custom-fields?tab=EMPLOYEE_STATUS&module=HRM"
              className={buttonSecondary}
              title="Configure employee enums, job types, and roles"
            >
              <SlidersHorizontal size={15} />
              Custom Enums
            </Link>
            <button
              type="button"
              onClick={openCreate}
              className={buttonPrimary}
            >
              <UserPlus size={15} />
              Add employee
            </button>
          </div>
        </div>

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Matching records
            </p>
            <p className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 truncate">
              {pagination.total}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Current page
            </p>
            <p className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 truncate">
              {pagination.total === 0 ? 0 : pagination.page}
              <span className="text-base sm:text-lg font-normal text-slate-400">
                {" "}
                / {pagination.totalPages}
              </span>
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Page size
            </p>
            <select
              aria-label="Page size"
              className={`${inputClass} mt-2`}
              value={pagination.limit}
              onChange={(event) => {
                setPage(1);
                setPagination((current) => ({
                  ...current,
                  limit: Number(event.target.value),
                }));
              }}
            >
              {[10, 25, 50, 100].map((size) => (
                <option key={size} value={size}>
                  {size} per page
                </option>
              ))}
            </select>
          </div>
        </section>

        {/* Filter & Sort Bar (Matching Leads Management Module Pattern) */}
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
                placeholder="Search name, ID (RCX175), role, contact, email…"
                className={`${inputClass} pl-10 pr-8`}
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    setSearch(searchInput.trim());
                    setPage(1);
                  }
                }}
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput("");
                    setSearch("");
                    setPage(1);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label="Clear search"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {/* Status */}
            <div>
              <select
                className={inputClass}
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Statuses</option>
                {statusOptions.map((opt) => (
                  <option key={opt.id} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Role / Designation */}
            <div>
              <select
                className={inputClass}
                value={role}
                onChange={(e) => {
                  setRole(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Roles</option>
                {roleOptions.map((opt) => (
                  <option key={opt.id} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Job Type */}
            <div>
              <select
                className={inputClass}
                value={jobType}
                onChange={(e) => {
                  setJobType(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Job Types</option>
                {jobTypeOptions.map((opt) => (
                  <option key={opt.id} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Sort Selector Dropdown */}
            <div className="relative">
              <select
                className={`${inputClass} font-medium text-slate-800 bg-slate-50/70`}
                value={`${sortBy}:${sortOrder}`}
                onChange={(e) => handleSortSelection(e.target.value)}
                title="Sort Order"
              >
                <option value="employeeNumber:desc">🔢 Newest ID First (175 → 1)</option>
                <option value="employeeNumber:asc">🔢 Lowest ID First (1 → 175)</option>
                <option value="name:asc">🔤 Employee Name (A → Z)</option>
                <option value="name:desc">🔤 Employee Name (Z → A)</option>
                <option value="joiningDate:desc">📅 Joining Date (Recent first)</option>
                <option value="joiningDate:asc">📅 Joining Date (Oldest first)</option>
                <option value="createdAt:desc">✨ Recently Added First</option>
                <option value="createdAt:asc">🕒 Earliest Added First</option>
                <option value="role:asc">👔 Designation (A → Z)</option>
                <option value="status:asc">📊 Status (A → Z)</option>
              </select>
            </div>
          </div>

          {/* Quick Status Pills & Filter Toggle Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs">
            {/* Quick Status Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-slate-500 mr-1 flex items-center gap-1">
                <Filter size={12} className="text-slate-400" /> Status:
              </span>
              {[
                { label: "All", value: "" },
                { label: "Working", value: "Working" },
                { label: "Part Time", value: "Part Time" },
                { label: "Not working", value: "Not working" },
                { label: "Resigned", value: "Resigned" },
                { label: "Terminated", value: "Terminated" },
              ].map((p) => {
                const isActive = status === p.value;
                return (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setStatus(p.value);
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
                {/* Insurance Status */}
                <div>
                  <label className={labelClass}>Insurance Status</label>
                  <select
                    className={inputClass}
                    value={insuranceStatus}
                    onChange={(e) => {
                      setInsuranceStatus(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="">All Insurance Statuses</option>
                    {insuranceOptions.map((opt) => (
                      <option key={opt.id} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Blood Group */}
                <div>
                  <label className={labelClass}>Blood Group</label>
                  <select
                    className={inputClass}
                    value={bloodGroup}
                    onChange={(e) => {
                      setBloodGroup(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="">All Blood Groups</option>
                    {bloodGroupOptions.map((opt) => (
                      <option key={opt.id} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Has Profile Photo */}
                <div>
                  <label className={labelClass}>Profile Photo</label>
                  <select
                    className={inputClass}
                    value={hasPhoto}
                    onChange={(e) => {
                      setHasPhoto(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="">All Team Members</option>
                    <option value="true">📸 Has Profile Photo</option>
                    <option value="false">Missing Photo (Initials)</option>
                  </select>
                </div>

                {/* Joining Date Range */}
                <div>
                  <label className={labelClass}>Joined Date Range</label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="date"
                      className={inputClass}
                      value={joiningDateFrom}
                      onChange={(e) => {
                        setJoiningDateFrom(e.target.value);
                        setPage(1);
                      }}
                      title="Joined From"
                    />
                    <input
                      type="date"
                      className={inputClass}
                      value={joiningDateTo}
                      onChange={(e) => {
                        setJoiningDateTo(e.target.value);
                        setPage(1);
                      }}
                      title="Joined To"
                    />
                  </div>
                </div>
              </div>

              {/* Advanced Footer Row with Quick Date Presets & Checkboxes */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200/80 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-500 flex items-center gap-1">
                    <Calendar size={12} className="text-slate-400" /> Joining Presets:
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const year = new Date().getFullYear();
                      setJoiningDateFrom(`${year}-01-01`);
                      setJoiningDateTo(`${year}-12-31`);
                      setPage(1);
                    }}
                    className="rounded-md bg-white border border-slate-200 px-2 py-0.5 hover:bg-slate-100 text-slate-700 font-medium"
                  >
                    This Year ({new Date().getFullYear()})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const lastYear = new Date().getFullYear() - 1;
                      setJoiningDateFrom(`${lastYear}-01-01`);
                      setJoiningDateTo(`${lastYear}-12-31`);
                      setPage(1);
                    }}
                    className="rounded-md bg-white border border-slate-200 px-2 py-0.5 hover:bg-slate-100 text-slate-700 font-medium"
                  >
                    Last Year ({new Date().getFullYear() - 1})
                  </button>
                  {(joiningDateFrom || joiningDateTo) && (
                    <button
                      type="button"
                      onClick={() => {
                        setJoiningDateFrom("");
                        setJoiningDateTo("");
                        setPage(1);
                      }}
                      className="text-rose-600 hover:underline font-medium"
                    >
                      Clear Dates
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-4">
                  <label className="flex items-center gap-2 cursor-pointer select-none text-slate-700 font-medium">
                    <input
                      type="checkbox"
                      checked={showDeleted}
                      onChange={(e) => {
                        setShowDeleted(e.target.checked);
                        setPage(1);
                      }}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>Show deleted / archived employees</span>
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* Active Filter Tags */}
          {activeFiltersCount > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 text-xs">
              <span className="font-semibold text-slate-400 mr-1 flex items-center gap-1">
                Active filters:
              </span>

              {search && (
                <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 font-medium text-blue-700">
                  Search: &ldquo;{search}&rdquo;
                  <button
                    type="button"
                    onClick={() => {
                      setSearch("");
                      setSearchInput("");
                      setPage(1);
                    }}
                    aria-label="Remove search filter"
                  >
                    <X size={11} className="hover:text-rose-600" />
                  </button>
                </span>
              )}

              {status && (
                <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 font-medium text-blue-700">
                  Status: {status}
                  <button
                    type="button"
                    onClick={() => {
                      setStatus("");
                      setPage(1);
                    }}
                    aria-label="Remove status filter"
                  >
                    <X size={11} className="hover:text-rose-600" />
                  </button>
                </span>
              )}

              {role && (
                <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 font-medium text-blue-700">
                  Role: {role}
                  <button
                    type="button"
                    onClick={() => {
                      setRole("");
                      setPage(1);
                    }}
                    aria-label="Remove role filter"
                  >
                    <X size={11} className="hover:text-rose-600" />
                  </button>
                </span>
              )}

              {jobType && (
                <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 font-medium text-blue-700">
                  Job Type: {jobType}
                  <button
                    type="button"
                    onClick={() => {
                      setJobType("");
                      setPage(1);
                    }}
                    aria-label="Remove job type filter"
                  >
                    <X size={11} className="hover:text-rose-600" />
                  </button>
                </span>
              )}

              {insuranceStatus && (
                <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 font-medium text-blue-700">
                  Insurance: {insuranceStatus}
                  <button
                    type="button"
                    onClick={() => {
                      setInsuranceStatus("");
                      setPage(1);
                    }}
                    aria-label="Remove insurance filter"
                  >
                    <X size={11} className="hover:text-rose-600" />
                  </button>
                </span>
              )}

              {bloodGroup && (
                <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 font-medium text-blue-700">
                  Blood: {bloodGroup}
                  <button
                    type="button"
                    onClick={() => {
                      setBloodGroup("");
                      setPage(1);
                    }}
                    aria-label="Remove blood group filter"
                  >
                    <X size={11} className="hover:text-rose-600" />
                  </button>
                </span>
              )}

              {hasPhoto && (
                <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 font-medium text-blue-700">
                  Photo: {hasPhoto === "true" ? "Has Photo" : "Missing Photo"}
                  <button
                    type="button"
                    onClick={() => {
                      setHasPhoto("");
                      setPage(1);
                    }}
                    aria-label="Remove photo filter"
                  >
                    <X size={11} className="hover:text-rose-600" />
                  </button>
                </span>
              )}

              {(joiningDateFrom || joiningDateTo) && (
                <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 font-medium text-blue-700">
                  Joined: {joiningDateFrom || "Start"} → {joiningDateTo || "Now"}
                  <button
                    type="button"
                    onClick={() => {
                      setJoiningDateFrom("");
                      setJoiningDateTo("");
                      setPage(1);
                    }}
                    aria-label="Remove date range filter"
                  >
                    <X size={11} className="hover:text-rose-600" />
                  </button>
                </span>
              )}

              {showDeleted && (
                <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 font-medium text-rose-700">
                  Archived / Deleted Records
                  <button
                    type="button"
                    onClick={() => {
                      setShowDeleted(false);
                      setPage(1);
                    }}
                    aria-label="Hide deleted records"
                  >
                    <X size={11} className="hover:text-rose-600" />
                  </button>
                </span>
              )}
            </div>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            <span>{error}</span>
            <button onClick={() => setError("")} aria-label="Dismiss error">
              <X size={16} />
            </button>
          </div>
        )}

        {/* Collective Actions Floating Bar */}
        {selectedEmployeeIds.length > 0 && (
          <div className="fixed bottom-6 left-1/2 z-40 -translate-x-1/2 flex max-w-[95vw] overflow-x-auto items-center gap-2 sm:gap-3 rounded-2xl border border-slate-700/80 bg-slate-900/95 px-3.5 py-2.5 sm:px-5 sm:py-3 text-white shadow-2xl backdrop-blur-md">
            <span className="shrink-0 text-xs font-bold bg-blue-600 px-2.5 py-1 rounded-full text-white">
              {selectedEmployeeIds.length} selected
            </span>
            <div className="h-4 w-px bg-slate-700" />
            {showDeleted ? (
              canRestoreEmployee && (
                <>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold hover:text-emerald-400 transition"
                    onClick={() => void handleBulkRestore()}
                  >
                    <RotateCcw size={14} className="text-emerald-400" />
                    Restore
                  </button>
                  <div className="h-4 w-px bg-slate-700" />
                </>
              )
            ) : (
              canArchiveEmployee && (
                <>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold hover:text-rose-400 transition"
                    onClick={handleBulkArchive}
                  >
                    <Archive size={14} className="text-rose-400" />
                    Archive
                  </button>
                  <div className="h-4 w-px bg-slate-700" />
                </>
              )
            )}
            <button
              type="button"
              className="inline-flex items-center gap-1.5 text-xs font-semibold hover:text-blue-300 transition"
              onClick={handleExportEmployeesCsv}
            >
              <Download size={14} />
              Export CSV
            </button>
            <div className="h-4 w-px bg-slate-700" />
            <button
              type="button"
              className="text-xs text-slate-400 hover:text-white transition"
              onClick={() => setSelectedEmployeeIds([])}
            >
              <X size={14} />
            </button>
          </div>
        )}

        <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4">
            <h2 className="font-semibold text-slate-900">
              {showDeleted ? "Deleted employees" : "All employees"}
            </h2>
            <span className="text-xs font-medium text-slate-500">
              {pagination.total} record{pagination.total === 1 ? "" : "s"}
            </span>
          </div>

          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[920px] lg:min-w-0 lg:w-full border-collapse text-left text-sm">
              <thead className="bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500 select-none border-b border-slate-100">
                <tr>
                  <th className="w-10 px-3 py-3 text-center">
                    <input
                      type="checkbox"
                      aria-label="Select all employees"
                      checked={
                        employees.length > 0 &&
                        selectedEmployeeIds.length === employees.length
                      }
                      onChange={handleToggleSelectAllEmployees}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                  </th>
                  <th
                    className="px-3.5 py-3 cursor-pointer select-none hover:text-slate-900 transition"
                    onClick={() => handleToggleColumnSort("employeeNumber")}
                    title="Sort by Employee ID"
                  >
                    <div className="inline-flex items-center gap-1">
                      <span>Employee ID</span>
                      {sortBy === "employeeNumber" ? (
                        sortOrder === "asc" ? <ArrowUp size={13} className="text-blue-600" /> : <ArrowDown size={13} className="text-blue-600" />
                      ) : (
                        <ArrowUpDown size={12} className="text-slate-300" />
                      )}
                    </div>
                  </th>
                  <th
                    className="px-3.5 py-3 cursor-pointer select-none hover:text-slate-900 transition"
                    onClick={() => handleToggleColumnSort("name")}
                    title="Sort by Name"
                  >
                    <div className="inline-flex items-center gap-1">
                      <span>Name</span>
                      {sortBy === "name" ? (
                        sortOrder === "asc" ? <ArrowUp size={13} className="text-blue-600" /> : <ArrowDown size={13} className="text-blue-600" />
                      ) : (
                        <ArrowUpDown size={12} className="text-slate-300" />
                      )}
                    </div>
                  </th>
                  <th
                    className="px-3.5 py-3 cursor-pointer select-none hover:text-slate-900 transition"
                    onClick={() => handleToggleColumnSort("role")}
                    title="Sort by Role"
                  >
                    <div className="inline-flex items-center gap-1">
                      <span>Role</span>
                      {sortBy === "role" ? (
                        sortOrder === "asc" ? <ArrowUp size={13} className="text-blue-600" /> : <ArrowDown size={13} className="text-blue-600" />
                      ) : (
                        <ArrowUpDown size={12} className="text-slate-300" />
                      )}
                    </div>
                  </th>
                  <th className="px-3.5 py-3">Contact</th>
                  <th
                    className="px-3.5 py-3 cursor-pointer select-none hover:text-slate-900 transition"
                    onClick={() => handleToggleColumnSort("jobType")}
                    title="Sort by Job Type"
                  >
                    <div className="inline-flex items-center gap-1">
                      <span>Job type</span>
                      {sortBy === "jobType" ? (
                        sortOrder === "asc" ? <ArrowUp size={13} className="text-blue-600" /> : <ArrowDown size={13} className="text-blue-600" />
                      ) : (
                        <ArrowUpDown size={12} className="text-slate-300" />
                      )}
                    </div>
                  </th>
                  <th
                    className="px-3.5 py-3 cursor-pointer select-none hover:text-slate-900 transition"
                    onClick={() => handleToggleColumnSort("status")}
                    title="Sort by Status"
                  >
                    <div className="inline-flex items-center gap-1">
                      <span>Status</span>
                      {sortBy === "status" ? (
                        sortOrder === "asc" ? <ArrowUp size={13} className="text-blue-600" /> : <ArrowDown size={13} className="text-blue-600" />
                      ) : (
                        <ArrowUpDown size={12} className="text-slate-300" />
                      )}
                    </div>
                  </th>
                  <th
                    className="px-3.5 py-3 cursor-pointer select-none hover:text-slate-900 transition"
                    onClick={() => handleToggleColumnSort("joiningDate")}
                    title="Sort by Joining Date"
                  >
                    <div className="inline-flex items-center gap-1">
                      <span>Joined</span>
                      {sortBy === "joiningDate" ? (
                        sortOrder === "asc" ? <ArrowUp size={13} className="text-blue-600" /> : <ArrowDown size={13} className="text-blue-600" />
                      ) : (
                        <ArrowUpDown size={12} className="text-slate-300" />
                      )}
                    </div>
                  </th>
                  <th className="px-3.5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i} className="animate-pulse">
                      <td className="w-10 px-3 py-3.5 text-center">
                        <div className="h-4 w-4 mx-auto rounded bg-slate-200" />
                      </td>
                      <td className="px-3.5 py-3.5">
                        <div className="h-4 w-16 rounded bg-slate-200" />
                      </td>
                      <td className="px-3.5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="h-8 w-8 rounded-full bg-slate-200 shrink-0" />
                          <div className="space-y-1">
                            <div className="h-3.5 w-24 rounded bg-slate-200" />
                            <div className="h-3 w-32 rounded bg-slate-100" />
                          </div>
                        </div>
                      </td>
                      <td className="px-3.5 py-3.5">
                        <div className="h-4 w-20 rounded bg-slate-200" />
                      </td>
                      <td className="px-3.5 py-3.5">
                        <div className="h-4 w-24 rounded bg-slate-200" />
                      </td>
                      <td className="px-3.5 py-3.5">
                        <div className="h-4 w-16 rounded bg-slate-200" />
                      </td>
                      <td className="px-3.5 py-3.5">
                        <div className="h-5 w-16 rounded-full bg-slate-200" />
                      </td>
                      <td className="px-3.5 py-3.5">
                        <div className="h-4 w-16 rounded bg-slate-200" />
                      </td>
                      <td className="px-3.5 py-3.5 text-right">
                        <div className="ml-auto h-4 w-20 rounded bg-slate-200" />
                      </td>
                    </tr>
                  ))
                ) : employees.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-5 py-16 text-center">
                      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                        <User size={24} />
                      </div>
                      <p className="mt-3 font-semibold text-slate-900">
                        No employees found
                      </p>
                      <p className="mt-1 text-sm text-slate-500">
                        Add an employee or change your filters.
                      </p>
                    </td>
                  </tr>
                ) : (
                  employees.map((employee) => {
                    const isSelected = selectedEmployeeIds.includes(employee.id);

                    return (
                      <tr
                        key={employee.id}
                        className={`transition-colors hover:bg-slate-50/80 cursor-pointer ${
                          isSelected ? "bg-blue-50/40" : ""
                        }`}
                        onClick={() => void openDetails(employee)}
                      >
                        <td
                          className="w-10 px-3 py-3.5 text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            aria-label={`Select ${employee.name}`}
                            checked={isSelected}
                            onChange={() => handleToggleSelectEmployee(employee.id)}
                            className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                          />
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3.5 font-mono text-xs font-semibold text-blue-700">
                          {employee.employeeCode}
                        </td>
                        <td className="px-3.5 py-3.5">
                          <div className="flex items-center gap-2.5">
                            <div className="relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-xs font-bold text-white shadow-xs ring-1 ring-slate-200/50">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={`/api/employees/${employee.id}/files/current-photo`}
                                alt=""
                                loading="lazy"
                                className="absolute inset-0 h-full w-full object-cover z-10"
                                onError={(e) => {
                                  e.currentTarget.style.display = "none";
                                }}
                              />
                              <span className="select-none text-xs font-bold text-white">
                                {employee.name
                                  .split(" ")
                                  .map((n) => n[0])
                                  .slice(0, 2)
                                  .join("")
                                  .toUpperCase()}
                              </span>
                            </div>
                            <div className="min-w-0">
                              <span className="font-semibold text-slate-900 line-clamp-1">
                                {employee.name}
                              </span>
                              {employee.personalEmail && (
                                <div className="truncate text-xs text-slate-400 max-w-[170px]">
                                  {employee.personalEmail}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-3.5 py-3.5 text-xs text-slate-700">
                          {employee.role || "—"}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3.5 font-mono text-xs text-slate-600">
                          {employee.personalNumber ||
                            employee.officialContact ||
                            "—"}
                        </td>
                        <td className="px-3.5 py-3.5 text-xs text-slate-700">
                          {employee.jobType || "—"}
                        </td>
                        <td className="px-3.5 py-3.5 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${statusBadgeClass(
                              employee.status,
                            )}`}
                          >
                            <span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-current" />
                            {employee.status}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3.5 text-xs text-slate-500">
                          {displayDate(employee.joiningDate)}
                        </td>
                        <td
                          className="whitespace-nowrap px-3.5 py-3.5 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {showDeleted ? (
                            canRestoreEmployee ? (
                              <button
                                type="button"
                                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50 transition"
                                onClick={() => void restoreEmployee(employee)}
                              >
                                <RotateCcw size={13} />
                                Restore
                              </button>
                            ) : null
                          ) : (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
                                onClick={() => void openDetails(employee)}
                              >
                                <Eye size={12} />
                                View
                              </button>
                              <button
                                type="button"
                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50 transition"
                                onClick={() => void openEdit(employee)}
                              >
                                <Edit3 size={12} />
                                Edit
                              </button>
                              {canArchiveEmployee ? (
                                <button
                                  type="button"
                                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 transition"
                                  onClick={() => void deleteEmployee(employee)}
                                >
                                  <Archive size={12} />
                                  Archive
                                </button>
                              ) : null}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-slate-200/80 bg-slate-50/60 px-5 py-3 text-xs text-slate-500">
            <div className="flex flex-wrap items-center gap-3">
              <span>
                {pagination.total === 0
                  ? "No records found"
                  : `Showing ${(page - 1) * pagination.limit + 1}–${Math.min(
                      page * pagination.limit,
                      pagination.total,
                    )} of ${pagination.total} employees`}
              </span>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-400">Records per page:</span>
                <select
                  value={pagination.limit}
                  onChange={(event) => {
                    setPage(1);
                    setPagination((current) => ({
                      ...current,
                      limit: Number(event.target.value),
                    }));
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
                className={buttonSecondary + " py-1 px-2.5 disabled:opacity-40"}
                disabled={page <= 1 || loading}
                onClick={() => setPage((current) => current - 1)}
              >
                Previous
              </button>
              <span className="font-medium text-slate-700 px-2">
                Page {pagination.total === 0 ? 0 : page} of {Math.max(pagination.totalPages, 1)}
              </span>
              <button
                className={buttonSecondary + " py-1 px-2.5 disabled:opacity-40"}
                disabled={
                  loading ||
                  pagination.totalPages === 0 ||
                  page >= pagination.totalPages
                }
                onClick={() => setPage((current) => current + 1)}
              >
                Next
              </button>
            </div>
          </div>
        </section>
      </div>
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-gray-950/40 p-4 sm:items-center">
          <form
            onSubmit={saveEmployee}
            className="my-6 w-full max-w-3xl rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
              <div>
                <h2 className="text-lg font-semibold">
                  {editing ? "Edit employee" : "Add employee"}
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                  Employee ID is generated automatically.
                </p>
              </div>
              <button
                type="button"
                className="rounded-lg px-3 py-2 text-gray-500 hover:bg-gray-100"
                onClick={() => setFormOpen(false)}
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">
              <Field label="Full name *">
                <input
                  required
                  maxLength={150}
                  className={inputClass}
                  value={form.name}
                  onChange={(event) =>
                    setForm({ ...form, name: event.target.value })
                  }
                />
              </Field>

              <Field label="Role / designation">
                <input
                  list="employee-role-options"
                  maxLength={100}
                  placeholder="Select or enter role"
                  className={inputClass}
                  value={form.role}
                  onChange={(event) =>
                    setForm({ ...form, role: event.target.value })
                  }
                />
                <datalist id="employee-role-options">
                  {roleOptions.map((opt) => (
                    <option key={opt.id} value={opt.label} />
                  ))}
                </datalist>
              </Field>

              <Field label="Personal phone">
                <input
                  type="tel"
                  maxLength={30}
                  className={inputClass}
                  value={form.personalNumber}
                  onChange={(event) =>
                    setForm({ ...form, personalNumber: event.target.value })
                  }
                />
              </Field>

              <Field label="Official contact">
                <input
                  type="tel"
                  maxLength={30}
                  className={inputClass}
                  value={form.officialContact}
                  onChange={(event) =>
                    setForm({ ...form, officialContact: event.target.value })
                  }
                />
              </Field>

              <Field label="Personal email">
                <input
                  type="email"
                  maxLength={254}
                  className={inputClass}
                  value={form.personalEmail}
                  onChange={(event) =>
                    setForm({ ...form, personalEmail: event.target.value })
                  }
                />
              </Field>

              <Field label="Official email">
                <input
                  type="email"
                  maxLength={254}
                  className={inputClass}
                  value={form.officialEmail}
                  onChange={(event) =>
                    setForm({ ...form, officialEmail: event.target.value })
                  }
                />
              </Field>

              <Field label="Emergency contact">
                <input
                  type="tel"
                  maxLength={30}
                  className={inputClass}
                  value={form.emergencyContact}
                  onChange={(event) =>
                    setForm({ ...form, emergencyContact: event.target.value })
                  }
                />
              </Field>

              <Field label="Job type">
                <select
                  className={inputClass}
                  value={form.jobType}
                  onChange={(event) =>
                    setForm({ ...form, jobType: event.target.value })
                  }
                >
                  <option value="">Not specified</option>
                  {jobTypeOptions.map((opt) => (
                    <option key={opt.id} value={opt.key}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Status">
                <select
                  className={inputClass}
                  value={form.status}
                  onChange={(event) =>
                    setForm({ ...form, status: event.target.value })
                  }
                >
                  {statusOptions.map((opt) => (
                    <option key={opt.id} value={opt.key}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Insurance status">
                <select
                  className={inputClass}
                  value={form.insuranceStatus}
                  onChange={(event) =>
                    setForm({ ...form, insuranceStatus: event.target.value })
                  }
                >
                  <option value="">Not specified</option>
                  {insuranceOptions.map((opt) => (
                    <option key={opt.id} value={opt.key}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Employee rating">
                <select
                  className={inputClass}
                  value={form.employeeRating}
                  onChange={(event) =>
                    setForm({ ...form, employeeRating: event.target.value })
                  }
                >
                  <option value="">Not rated</option>
                  {[0, 1, 2, 3, 4, 5].map((value) => (
                    <option key={value} value={value}>
                      {value} / 5
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Blood group">
                <select
                  className={inputClass}
                  value={form.bloodGroup}
                  onChange={(event) =>
                    setForm({ ...form, bloodGroup: event.target.value })
                  }
                >
                  <option value="">Not specified</option>
                  {bloodGroupOptions.map((opt) => (
                    <option key={opt.id} value={opt.key}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Joining date">
                <input
                  type="date"
                  className={inputClass}
                  value={form.joiningDate}
                  onChange={(event) =>
                    setForm({ ...form, joiningDate: event.target.value })
                  }
                />
              </Field>

              <Field label="Date of birth">
                <input
                  type="date"
                  className={inputClass}
                  value={form.dateOfBirth}
                  onChange={(event) =>
                    setForm({ ...form, dateOfBirth: event.target.value })
                  }
                />
              </Field>

              <Field label="ID expiry date">
                <input
                  type="date"
                  className={inputClass}
                  value={form.idExpiryDate}
                  onChange={(event) =>
                    setForm({ ...form, idExpiryDate: event.target.value })
                  }
                />
              </Field>

              <Field label="Leaving date">
                <input
                  type="date"
                  className={inputClass}
                  value={form.leavingDate}
                  onChange={(event) =>
                    setForm({ ...form, leavingDate: event.target.value })
                  }
                />
              </Field>

              <Field label="Current address">
                <textarea
                  rows={3}
                  maxLength={1000}
                  className={inputClass}
                  value={form.currentAddress}
                  onChange={(event) =>
                    setForm({ ...form, currentAddress: event.target.value })
                  }
                />
              </Field>

              <Field label="Permanent address">
                <textarea
                  rows={3}
                  maxLength={1000}
                  className={inputClass}
                  value={form.permanentAddress}
                  onChange={(event) =>
                    setForm({ ...form, permanentAddress: event.target.value })
                  }
                />
              </Field>

              <Field label="Bank account number">
                <input
                  maxLength={34}
                  autoComplete="off"
                  className={inputClass}
                  value={form.accountNumber}
                  onChange={(event) =>
                    setForm({ ...form, accountNumber: event.target.value })
                  }
                />
              </Field>

              <Field label="IFSC code">
                <input
                  maxLength={11}
                  autoComplete="off"
                  className={inputClass}
                  value={form.ifscCode}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      ifscCode: event.target.value.toUpperCase(),
                    })
                  }
                />
              </Field>

              <Field label="Aadhaar number">
                <input
                  inputMode="numeric"
                  maxLength={12}
                  autoComplete="off"
                  className={inputClass}
                  value={form.aadhaarNumber}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      aadhaarNumber: event.target.value
                        .replace(/\D/g, "")
                        .slice(0, 12),
                    })
                  }
                />
              </Field>
            </div>

            <div className="flex flex-wrap justify-end gap-2 border-t border-gray-200 px-5 py-4">
              <button
                type="button"
                className={`${buttonClass} border border-gray-300 hover:bg-gray-50`}
                onClick={() => setFormOpen(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className={buttonPrimary}
              >
                {saving
                  ? "Saving…"
                  : editing
                    ? "Save changes"
                    : "Create employee"}
              </button>
            </div>
          </form>
        </div>
      )}
      {details && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-gray-950/60 p-2 backdrop-blur-sm sm:p-5"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDetails(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="employee-profile-title"
            className="mx-auto my-2 flex min-h-[calc(100dvh-1rem)] w-full max-w-[1560px] flex-col overflow-hidden rounded-2xl border border-gray-200 bg-gray-50 shadow-2xl sm:my-0 sm:min-h-[calc(100dvh-2.5rem)]"
          >
            {/* Profile header */}
            <header className="border-b border-gray-200 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-5 sm:px-8">
                <div className="flex min-w-0 items-center gap-4">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-gray-200 bg-gray-100">
                    <img
                      key={`${details.id}-${photoVersion}`}
                      src={`/api/employees/${details.id}/files/current-photo?v=${photoVersion}`}
                      alt=""
                      className="h-full w-full object-cover"
                      onError={(event) => {
                        event.currentTarget.style.display = "none";
                      }}
                    />
                    <span className="absolute -z-10 text-xl font-semibold text-gray-400">
                      {details.name.slice(0, 1).toUpperCase()}
                    </span>
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wider text-blue-700">
                        {details.employeeCode}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusBadgeClass(
                          details.status,
                        )}`}
                      >
                        {details.status}
                      </span>
                    </div>

                    <h2
                      id="employee-profile-title"
                      className="mt-1 truncate text-xl font-semibold tracking-tight text-gray-950 sm:text-2xl"
                    >
                      {details.name}
                    </h2>
                    <p className="mt-1 text-sm text-gray-500">
                      {details.role || "No designation specified"}
                      {details.jobType ? ` · ${details.jobType}` : ""}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {!showDeleted && (
                    <button
                      type="button"
                      className={`${buttonClass} border border-gray-300 bg-white hover:bg-gray-50`}
                      onClick={() => {
                        setDetails(null);
                        void openEdit(details);
                      }}
                    >
                      Edit profile
                    </button>
                  )}

                  <button
                    type="button"
                    aria-label="Close employee profile"
                    className="rounded-lg border border-gray-200 bg-white p-2.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900"
                    onClick={() => setDetails(null)}
                  >
                    ✕
                  </button>
                </div>
              </div>

              {/* Profile navigation */}
              <nav
                aria-label="Employee profile sections"
                className="flex gap-1 overflow-x-auto px-5 sm:px-8"
              >
                {(
                  [
                    ["overview", "Overview"],
                    ["documents", "Employee documents"],
                    ["archived", "Archived files"],
                    ["audit", "Activity"],
                  ] as const
                )
                  .filter(([tab]) => !showDeleted || tab === "overview" || tab === "audit")
                  .map(([tab, label]) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setProfileTab(tab)}
                      className={`shrink-0 border-b-2 px-4 py-3 text-sm font-medium transition ${
                        profileTab === tab
                          ? "border-blue-600 text-blue-700 font-semibold"
                          : "border-transparent text-gray-500 hover:text-gray-900"
                      }`}
                    >
                      {label}
                      {tab === "documents" && (
                        <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                          {employeeFiles.length}
                        </span>
                      )}
                      {tab === "archived" && (
                        <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                          {archivedFiles.length}
                        </span>
                      )}
                      {tab === "audit" && employeeAudit.length > 0 && (
                        <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                          {employeeAudit.length}
                        </span>
                      )}
                    </button>
                  ))}
              </nav>
            </header>

            {/* Profile content */}
            <div className="flex-1 p-4 sm:p-6">
              {(fileError || fileMessage) && (
                <div
                  role={fileError ? "alert" : "status"}
                  className={`mb-5 flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
                    fileError
                      ? "border-red-200 bg-red-50 text-red-800"
                      : "border-emerald-200 bg-emerald-50 text-emerald-800"
                  }`}
                >
                  <span>{fileError || fileMessage}</span>
                  <button
                    type="button"
                    className="shrink-0 font-medium"
                    onClick={() => {
                      setFileError("");
                      setFileMessage("");
                    }}
                  >
                    ✕
                  </button>
                </div>
              )}

              {profileTab === "overview" && (
                <div className="space-y-4">
                  {/* Action buttons row like lead records */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {/* Action 1: Generate / Regenerate ID Card */}
                    <button
                      type="button"
                      disabled={generatingIdCard || showDeleted}
                      onClick={() => void generateEmployeeIdCard()}
                      className={`flex flex-col items-start justify-between rounded-xl border p-2.5 text-left transition shadow-2xs group min-w-0 ${
                        currentIdCard
                          ? "border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100/70"
                          : outdatedIdCard
                            ? "border-amber-200 bg-amber-50/70 hover:bg-amber-100/70"
                            : "border-blue-200 bg-blue-50/70 hover:bg-blue-100/70"
                      }`}
                    >
                      <div
                        className={`flex h-7 w-7 items-center justify-center rounded-lg text-white shadow-2xs mb-1.5 group-hover:scale-105 transition-transform ${
                          currentIdCard
                            ? "bg-emerald-600"
                            : outdatedIdCard
                              ? "bg-amber-600"
                              : "bg-blue-600"
                        }`}
                      >
                        <CreditCard size={14} />
                      </div>
                      <div className="min-w-0 w-full">
                        <p className="text-xs font-bold text-gray-900 truncate">
                          {generatingIdCard
                            ? "Generating…"
                            : currentIdCard
                              ? "Regenerate ID"
                              : outdatedIdCard
                                ? "Update ID Card"
                                : "Generate ID Card"}
                        </p>
                        <p className="text-[10px] text-gray-600 leading-tight mt-0.5 truncate">
                          {currentIdCard
                            ? "✓ Active · Click to refresh"
                            : outdatedIdCard
                              ? "⚠ Outdated · Regenerate"
                              : "Official company credential"}
                        </p>
                      </div>
                    </button>

                    {/* Action 2: Download ID Card */}
                    {currentIdCard ? (
                      <a
                        href={`/api/employees/${details.id}/files/${currentIdCard.id}`}
                        download={currentIdCard.originalName}
                        className="flex flex-col items-start justify-between rounded-xl border border-blue-200 bg-blue-50/70 p-2.5 text-left hover:bg-blue-100/70 transition shadow-2xs group min-w-0"
                      >
                        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-600 text-white shadow-2xs mb-1.5 group-hover:scale-105 transition-transform">
                          <Download size={14} />
                        </div>
                        <div className="min-w-0 w-full">
                          <p className="text-xs font-bold text-blue-950 truncate">
                            Download ID Card
                          </p>
                          <p className="text-[10px] text-blue-700/80 leading-tight mt-0.5 truncate">
                            Printable CR80 PDF
                          </p>
                        </div>
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void generateEmployeeIdCard()}
                        disabled={generatingIdCard || showDeleted}
                        className="flex flex-col items-start justify-between rounded-xl border border-gray-200 bg-gray-50/70 p-2.5 text-left hover:bg-gray-100/70 transition shadow-2xs group min-w-0 opacity-75"
                      >
                        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gray-400 text-white shadow-2xs mb-1.5">
                          <Download size={14} />
                        </div>
                        <div className="min-w-0 w-full">
                          <p className="text-xs font-bold text-gray-600 truncate">
                            Download ID Card
                          </p>
                          <p className="text-[10px] text-gray-500 leading-tight mt-0.5 truncate">
                            Generate to download
                          </p>
                        </div>
                      </button>
                    )}

                    {/* Action 3: Edit Employee Info */}
                    {!showDeleted && (
                      <button
                        type="button"
                        onClick={() => {
                          setDetails(null);
                          void openEdit(details);
                        }}
                        className="flex flex-col items-start justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-left hover:bg-slate-100/70 transition shadow-2xs group min-w-0"
                      >
                        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-700 text-white shadow-2xs mb-1.5 group-hover:scale-105 transition-transform">
                          <Edit3 size={14} />
                        </div>
                        <div className="min-w-0 w-full">
                          <p className="text-xs font-bold text-slate-900 truncate">
                            Edit Employee
                          </p>
                          <p className="text-[10px] text-slate-600 leading-tight mt-0.5 truncate">
                            Update profile data
                          </p>
                        </div>
                      </button>
                    )}

                    {/* Action 4: View Documents */}
                    <button
                      type="button"
                      onClick={() => setProfileTab("documents")}
                      className="flex flex-col items-start justify-between rounded-xl border border-violet-200 bg-violet-50/70 p-2.5 text-left hover:bg-violet-100/70 transition shadow-2xs group min-w-0"
                    >
                      <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-600 text-white shadow-2xs mb-1.5 group-hover:scale-105 transition-transform">
                        <FileText size={14} />
                      </div>
                      <div className="min-w-0 w-full">
                        <p className="text-xs font-bold text-violet-950 truncate">
                          Employee Documents
                        </p>
                        <p className="text-[10px] text-violet-700/80 leading-tight mt-0.5 truncate">
                          {employeeFiles.length} files attached
                        </p>
                      </div>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1.8fr)_minmax(280px,1fr)]">
                    {/* Employee information */}
                  <div className="space-y-4">
                    <section className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-5 shadow-2xs">
                      <div className="mb-3">
                        <h3 className="font-semibold text-gray-950">
                          Personal information
                        </h3>
                        <p className="mt-0.5 text-xs text-gray-500">
                          Contact details and personal records
                        </p>
                      </div>

                      <dl className="grid grid-cols-1 gap-x-4 gap-y-3.5 sm:grid-cols-2">
                        {[
                          ["Personal phone", details.personalNumber],
                          ["Personal email", details.personalEmail],
                          ["Official contact", details.officialContact],
                          ["Official email", details.officialEmail],
                          ["Emergency contact", details.emergencyContact],
                          ["Date of birth", displayDate(details.dateOfBirth)],
                          ["Blood group", details.bloodGroup],
                        ].map(([label, value]) => (
                          <div key={label} className="min-w-0">
                            <dt className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                              {label}
                            </dt>
                            <dd className="mt-1 break-words min-w-0 text-sm font-medium text-gray-800">
                              {value || "—"}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </section>

                    <section className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-5 shadow-2xs">
                      <div className="mb-3">
                        <h3 className="font-semibold text-gray-950">
                          Employment details
                        </h3>
                        <p className="mt-0.5 text-xs text-gray-500">
                          Role, tenure, and employment status
                        </p>
                      </div>

                      <dl className="grid grid-cols-1 gap-x-4 gap-y-3.5 sm:grid-cols-2">
                        {[
                          ["Designation", details.role],
                          ["Job type", details.jobType],
                          ["Status", details.status],
                          ["Joining date", displayDate(details.joiningDate)],
                          ["Leaving date", displayDate(details.leavingDate)],
                          [
                            "Employee rating",
                            details.employeeRating == null
                              ? null
                              : `${details.employeeRating}/5`,
                          ],
                          ["Insurance", details.insuranceStatus],
                        ].map(([label, value]) => (
                          <div key={label} className="min-w-0">
                            <dt className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                              {label}
                            </dt>
                            <dd className="mt-1 break-words min-w-0 text-sm font-medium text-gray-800">
                              {value || "—"}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </section>

                    <section className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-5 shadow-2xs">
                      <div className="mb-3">
                        <h3 className="font-semibold text-gray-950">Addresses</h3>
                        <p className="mt-0.5 text-xs text-gray-500">
                          Residential and permanent address records
                        </p>
                      </div>
                      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        {[
                          ["Current address", details.currentAddress],
                          ["Permanent address", details.permanentAddress],
                        ].map(([label, value]) => (
                          <div key={label} className="min-w-0">
                            <dt className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                              {label}
                            </dt>
                            <dd className="mt-1 whitespace-pre-wrap break-words min-w-0 text-sm leading-5 text-gray-800">
                              {value || "—"}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </section>

                    <section className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-5 shadow-2xs">
                      <div className="mb-3">
                        <h3 className="font-semibold text-gray-950">
                          Other records
                        </h3>
                        <p className="mt-0.5 text-xs text-gray-500">
                          Identification and banking records
                        </p>
                      </div>
                      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        {[
                          ["ID expiry date", displayDate(details.idExpiryDate)],
                          ["Bank account number", details.accountNumber],
                          ["IFSC code", details.ifscCode],
                          ["Aadhaar number", details.aadhaarNumber],
                        ].map(([label, value]) => (
                          <div key={label} className="min-w-0">
                            <dt className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                              {label}
                            </dt>
                            <dd className="mt-1 break-words min-w-0 text-sm font-medium text-gray-800">
                              {value || "—"}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </section>
                  </div>

                  {/* Profile photo */}
                  <aside className="space-y-4">
                    <section className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-5 shadow-2xs">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <h3 className="font-semibold text-gray-950">
                            Profile photo
                          </h3>
                          <p className="mt-0.5 text-xs text-gray-500">
                            Current employee photo
                          </p>
                        </div>
                        {!showDeleted && (
                          <label
                            className={`${buttonClass} cursor-pointer border border-gray-300 bg-white hover:bg-gray-50 py-1.5 px-3 text-xs`}
                          >
                            Replace
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              className="sr-only"
                              disabled={fileBusy}
                              onChange={(event) => {
                                const file = event.currentTarget.files?.[0];
                                event.currentTarget.value = "";
                                if (file) void uploadEmployeePhoto(file);
                              }}
                            />
                          </label>
                        )}
                      </div>

                      <img
                        key={`${details.id}-${photoVersion}-large`}
                        src={`/api/employees/${details.id}/files/current-photo?v=${photoVersion}`}
                        alt={`${details.name}'s current photo`}
                        className="mt-3 aspect-[4/3] w-full rounded-xl border border-gray-100 bg-gray-50 object-contain"
                        onError={(event) => {
                          event.currentTarget.style.visibility = "hidden";
                        }}
                      />
                      <div className="mt-3 flex items-center justify-between text-xs text-gray-500">
                        <span>JPG, PNG or WebP · Max 5 MB</span>
                        <a
                          href={`/api/employees/${details.id}/files/current-photo?v=${photoVersion}`}
                          download={`${details.name.replace(/\s+/g, "_")}_photo`}
                          className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:text-blue-800"
                        >
                          <Download size={12} />
                          Download photo
                        </a>
                      </div>
                    </section>

                    {/* Official ID Card section */}
                    <section className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-5 shadow-2xs">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <h3 className="font-semibold text-gray-950">
                            Official ID Card
                          </h3>
                          <p className="mt-0.5 text-xs text-gray-500">
                            Company identity credential
                          </p>
                        </div>
                        {currentIdCard ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 border border-emerald-200">
                            <CheckCircle2 size={11} /> Valid
                          </span>
                        ) : outdatedIdCard ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 border border-amber-200">
                            <AlertCircle size={11} /> Outdated
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600">
                            Not generated
                          </span>
                        )}
                      </div>

                      <div className="mt-3.5 rounded-xl border border-gray-100 bg-slate-50 p-3.5">
                        <div className="flex items-start gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-700 shadow-2xs">
                            <CreditCard size={18} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-gray-900 truncate">
                              {currentIdCard
                                ? currentIdCard.originalName
                                : outdatedIdCard
                                  ? "Card Outdated (Data Modified)"
                                  : "Standard CR80 Printable ID"}
                            </p>
                            <p className="mt-0.5 text-[11px] text-gray-500">
                              {currentIdCard
                                ? `Generated ${new Date(currentIdCard.createdAt).toLocaleDateString("en-IN")}`
                                : outdatedIdCard
                                  ? "Employee details changed. Regenerate to update card."
                                  : "Includes employee photo, details & company seal."}
                            </p>
                          </div>
                        </div>

                        {idCardMessage && (
                          <p className="mt-2 text-xs font-medium text-emerald-600">
                            {idCardMessage}
                          </p>
                        )}

                        <div className="mt-3.5 flex flex-wrap gap-2">
                          {!showDeleted && (
                            <button
                              type="button"
                              disabled={generatingIdCard}
                              onClick={() => void generateEmployeeIdCard()}
                              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700 transition disabled:opacity-50 cursor-pointer"
                            >
                              <CreditCard size={13} />
                              {generatingIdCard
                                ? "Generating…"
                                : currentIdCard
                                  ? "Regenerate Card"
                                  : outdatedIdCard
                                    ? "Regenerate Card"
                                    : "Generate ID Card"}
                            </button>
                          )}

                          {currentIdCard && (
                            <a
                              href={`/api/employees/${details.id}/files/${currentIdCard.id}`}
                              download={currentIdCard.originalName}
                              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-gray-300 bg-white px-3.5 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 transition shadow-2xs"
                            >
                              <Download size={13} />
                              Download PDF
                            </a>
                          )}
                        </div>
                      </div>
                    </section>
                  </aside>
                </div>
              </div>
            )}

              {profileTab === "documents" && (
                <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 p-5 sm:p-6">
                    <div>
                      <h3 className="text-lg font-semibold text-gray-950">
                        Employee documents
                      </h3>
                      <p className="mt-1 text-sm text-gray-500">
                        Active photos and documents for this employee
                      </p>
                    </div>

                    {!showDeleted && (
                      <label
                        className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {fileBusy ? "Uploading…" : "+ Upload files"}
                        <input
                          type="file"
                          multiple
                          accept="application/pdf,image/jpeg,image/png"
                          className="sr-only"
                          disabled={fileBusy}
                          onChange={(event) => {
                            const files = Array.from(
                              event.currentTarget.files ?? [],
                            );
                            event.currentTarget.value = "";
                            if (files.length)
                              void uploadEmployeeDocuments(files);
                          }}
                        />
                      </label>
                    )}
                  </div>

                  <div className="p-4 sm:p-6">
                    <p className="mb-4 text-xs text-gray-500">
                      PDF, JPG or PNG · Up to 15 MB per file · Maximum 10 files
                      per upload
                    </p>

                    {filesLoading ? (
                      <p className="py-12 text-center text-sm text-gray-500">
                        Loading documents…
                      </p>
                    ) : employeeFiles.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-gray-300 px-5 py-14 text-center">
                        <div className="text-3xl text-gray-300">▱</div>
                        <p className="mt-3 font-medium text-gray-800">
                          No active files
                        </p>
                        <p className="mt-1 text-sm text-gray-500">
                          Upload a document to get started.
                        </p>
                      </div>
                    ) : (
                      <ul className="divide-y divide-gray-100">
                        {[...employeeFiles]
                          .sort((a, b) => {
                            const getRank = (f: EmployeeFile) => {
                              if (f.category === "PHOTO" && f.isCurrent) return 1;
                              if (f.category === "ID_CARD" && f.isCurrent) return 2;
                              if (f.category === "PHOTO") return 3;
                              if (f.category === "ID_CARD") return 4;
                              return 5;
                            };
                            const diff = getRank(a) - getRank(b);
                            if (diff !== 0) return diff;
                            return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
                          })
                          .map((file) => (
                          <li
                            key={file.id}
                            className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center"
                          >
                            <div className="flex min-w-0 items-start gap-3">
                              <div
                                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${
                                  file.category === "ID_CARD"
                                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                    : "bg-blue-50 text-blue-700"
                                }`}
                              >
                                {file.category === "ID_CARD"
                                  ? "ID"
                                  : file.category === "PHOTO"
                                    ? "IMG"
                                    : file.mimeType === "application/pdf"
                                      ? "PDF"
                                      : "DOC"}
                              </div>
                              <div className="min-w-0">
                                <p className="break-all text-sm font-medium text-gray-900">
                                  {file.originalName}
                                </p>
                                <p className="mt-1 text-xs text-gray-500">
                                  {formatFileSize(file.sizeBytes)} ·{" "}
                                  {new Date(file.createdAt).toLocaleString(
                                    "en-IN",
                                  )}
                                </p>
                                {file.category === "PHOTO" && (
                                  <span className="mt-2 inline-flex rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 border border-blue-200">
                                    {file.isCurrent
                                      ? "⭐ Current photo"
                                      : "Previous photo"}
                                  </span>
                                )}
                                {file.category === "ID_CARD" && (
                                  <span
                                    className={`mt-2 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold border ${
                                      file.isCurrent
                                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                        : "bg-amber-50 text-amber-700 border-amber-200"
                                    }`}
                                  >
                                    {file.isCurrent ? "🪪 Current ID Card" : "Previous ID Card"}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-3 pl-14 sm:pl-0">
                              {(file.category === "PHOTO" || file.mimeType.startsWith("image/") || file.mimeType === "application/pdf" || /\.(jpe?g|png|webp|gif|svg|pdf)$/i.test(file.originalName)) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const fileUrl = `/api/employees/${details.id}/files/${file.id}`;
                                    setPreviewFile({
                                      name: file.originalName,
                                      url: fileUrl,
                                      previewUrl: `${fileUrl}?inline=true`,
                                      downloadUrl: fileUrl,
                                      mimeType: file.category === "PHOTO" ? "image/jpeg" : file.category === "ID_CARD" ? "application/pdf" : file.mimeType,
                                      sizeBytes: file.sizeBytes,
                                    });
                                  }}
                                  className="text-sm font-semibold text-blue-600 hover:text-blue-800"
                                >
                                  Preview
                                </button>
                              )}
                              {file.category === "PHOTO" ? (
                                <>
                                  <a
                                    href={`/api/employees/${details.id}/files/${file.id}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-sm font-medium text-slate-700 hover:underline"
                                  >
                                    Open
                                  </a>
                                  <a
                                    href={`/api/employees/${details.id}/files/${file.id}`}
                                    download={file.originalName}
                                    className="text-sm font-medium text-blue-600 hover:underline"
                                  >
                                    Download
                                  </a>
                                </>
                              ) : (
                                <a
                                  href={`/api/employees/${details.id}/files/${file.id}`}
                                  className="text-sm font-medium text-slate-700 hover:underline"
                                >
                                  Download
                                </a>
                              )}

                              {!showDeleted &&
                                !(
                                  file.category === "PHOTO" && file.isCurrent
                                ) && (
                                  <button
                                    type="button"
                                    disabled={fileBusy}
                                    onClick={() =>
                                      void archiveEmployeeFile(file)
                                    }
                                    className="text-sm font-medium text-red-600 hover:text-red-700 disabled:opacity-50"
                                  >
                                    Archive
                                  </button>
                                )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </section>
              )}

              {profileTab === "archived" && !showDeleted && (
                <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
                  <div className="border-b border-gray-200 p-5 sm:p-6">
                    <h3 className="text-lg font-semibold text-gray-950">
                      Archived files
                    </h3>
                    <p className="mt-1 text-sm text-gray-500">
                      Archived items are hidden from the active folder but
                      remain stored.
                    </p>
                  </div>

                  <div className="p-4 sm:p-6">
                    {archivedFilesLoading ? (
                      <p className="py-12 text-center text-sm text-gray-500">
                        Loading archived files…
                      </p>
                    ) : archivedFiles.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-gray-300 px-5 py-14 text-center">
                        <div className="text-3xl text-gray-300">▱</div>
                        <p className="mt-3 font-medium text-gray-800">
                          No archived files
                        </p>
                        <p className="mt-1 text-sm text-gray-500">
                          Files you archive will appear here.
                        </p>
                      </div>
                    ) : (
                      <ul className="divide-y divide-gray-100">
                        {archivedFiles.map((file) => (
                          <li
                            key={file.id}
                            className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center"
                          >
                            <div className="flex min-w-0 items-start gap-3">
                              <div
                                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${
                                  file.category === "ID_CARD"
                                    ? "bg-amber-50 text-amber-700 border border-amber-200"
                                    : "bg-gray-100 text-gray-600"
                                }`}
                              >
                                {file.category === "ID_CARD"
                                  ? "ID"
                                  : file.mimeType === "application/pdf"
                                    ? "PDF"
                                    : "FILE"}
                              </div>
                              <div className="min-w-0">
                                <p className="break-all text-sm font-medium text-gray-900">
                                  {file.originalName}
                                </p>
                                <p className="mt-1 text-xs text-gray-500">
                                  {file.category === "PHOTO"
                                    ? "Photo"
                                    : file.category === "ID_CARD"
                                      ? "ID Card"
                                      : "Document"}{" "}
                                  · {formatFileSize(file.sizeBytes)} ·{" "}
                                  {new Date(file.createdAt).toLocaleString(
                                    "en-IN",
                                  )}
                                </p>
                                {file.category === "ID_CARD" && (
                                  <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 border border-amber-200">
                                    🪪 Voided/Archived ID Card
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-3 pl-14 sm:pl-0">
                              {(file.mimeType.startsWith("image/") || file.mimeType === "application/pdf" || /\.(jpe?g|png|webp|gif|svg|pdf)$/i.test(file.originalName)) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const fileUrl = `/api/employees/${details.id}/files/archived/${file.id}`;
                                    setPreviewFile({
                                      name: file.originalName,
                                      url: fileUrl,
                                      previewUrl: `${fileUrl}?inline=true`,
                                      downloadUrl: fileUrl,
                                      mimeType: file.mimeType,
                                      sizeBytes: file.sizeBytes,
                                    });
                                  }}
                                  className="text-sm font-semibold text-blue-600 hover:text-blue-800"
                                >
                                  Preview
                                </button>
                              )}
                              <a
                                href={`/api/employees/${details.id}/files/archived/${file.id}`}
                                className="text-sm font-medium text-slate-700 hover:underline"
                              >
                                Download
                              </a>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </section>
              )}

              {profileTab === "audit" && (
                <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xs">
                  <div className="border-b border-gray-200 p-4 sm:p-5">
                    <h3 className="text-base font-semibold text-gray-950">
                      Activity
                    </h3>
                    <p className="mt-0.5 text-xs text-gray-500">
                      Timeline of data modifications, updates, and file changes recorded for this employee.
                    </p>
                  </div>

                  <div className="p-4 sm:p-6">
                    {employeeAuditLoading ? (
                      <p className="py-12 text-center text-sm text-gray-500">
                        Loading activity history…
                      </p>
                    ) : employeeAuditError ? (
                      <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                        {employeeAuditError}
                      </p>
                    ) : employeeAudit.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-gray-300 px-5 py-14 text-center">
                        <div className="text-3xl text-gray-300">≡</div>
                        <p className="mt-3 font-medium text-gray-800">
                          No activity entries found
                        </p>
                        <p className="mt-1 text-sm text-gray-500">
                          Data modifications and file changes will appear here.
                        </p>
                      </div>
                    ) : (
                      <ol className="space-y-3">
                        {employeeAudit.map((item) => (
                          <li
                            key={item.id}
                            className="rounded-xl border border-gray-200 bg-white p-4"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-sm font-semibold text-gray-900">
                                {item.action}
                              </span>
                              <span
                                className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                                  item.outcome === "SUCCESS"
                                    ? "bg-emerald-50 text-emerald-700"
                                    : item.outcome === "FAILURE"
                                      ? "bg-red-50 text-red-700"
                                      : "bg-gray-100 text-gray-600"
                                }`}
                              >
                                {item.outcome}
                              </span>
                            </div>
                            <p className="mt-2 text-sm text-gray-700">
                              {item.summary}
                            </p>
                            <p className="mt-2 text-xs text-gray-500">
                              {new Date(item.createdAt).toLocaleString("en-IN", {
                                dateStyle: "medium",
                                timeStyle: "short",
                              })}{" "}
                              · {item.actor?.displayName || item.actor?.loginCode || "System"}
                            </p>
                            {item.metadata !== null &&
                            item.metadata !== undefined ? (
                              <details className="mt-3">
                                <summary className="cursor-pointer text-xs font-semibold text-gray-600 hover:text-gray-900">
                                  Metadata
                                </summary>
                                <pre className="mt-2 overflow-x-auto rounded-lg bg-gray-50 p-3 text-xs text-gray-700">
                                  {JSON.stringify(item.metadata, null, 2)}
                                </pre>
                              </details>
                            ) : null}
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                </section>
              )}
            </div>

            {/* Footer actions */}
            <footer className="flex flex-wrap items-center justify-end gap-3 border-t border-gray-200 bg-white px-5 py-4 sm:px-8">
              <div className="flex flex-wrap justify-end gap-2">
                {showDeleted ? (
                  canRestoreEmployee ? (
                    <button
                      type="button"
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                      onClick={() => void restoreEmployee(details)}
                    >
                      Restore employee
                    </button>
                  ) : null
                ) : (
                  <>
                    <button
                      type="button"
                      className={`${buttonClass} border border-gray-300 bg-white hover:bg-gray-50`}
                      onClick={() => {
                        setDetails(null);
                        void openEdit(details);
                      }}
                    >
                      Edit employee
                    </button>
                    {canArchiveEmployee ? (
                      <button
                        type="button"
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
                        onClick={() => void deleteEmployee(details)}
                      >
                        Archive employee
                      </button>
                    ) : null}
                  </>
                )}
              </div>
            </footer>
          </section>
        </div>
      )}

      {/* In-app confirmation dialog */}
      <ConfirmModal
        open={confirmModal.open}
        title={confirmModal.title}
        body={confirmModal.body}
        confirmLabel={confirmModal.confirmLabel}
        variant={confirmModal.variant}
        busy={confirmBusy}
        onCancel={() => setConfirmModal((prev) => ({ ...prev, open: false }))}
        onConfirm={async () => {
          setConfirmBusy(true);
          try {
            await confirmModal.action();
            setConfirmModal((prev) => ({ ...prev, open: false }));
          } finally {
            setConfirmBusy(false);
          }
        }}
      />

      {/* File Preview Modal (Exact Leads Module Pattern) */}
      {previewFile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-slate-50/80">
              <div className="flex items-center gap-2.5 min-w-0 pr-4">
                <FileText size={18} className="text-blue-600 shrink-0" />
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-bold text-slate-900">
                    {previewFile.name}
                  </h3>
                  {previewFile.sizeBytes && (
                    <p className="text-xs text-slate-400">
                      {formatFileSize(previewFile.sizeBytes)} · {previewFile.mimeType}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewFile.downloadUrl || previewFile.url}
                  download={previewFile.name}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition"
                >
                  <Download size={14} /> Download
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewFile(null)}
                  className="rounded-xl p-2 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700 transition"
                  aria-label="Close preview"
                >
                  <X size={18} />
                </button>
              </div>
            </div>
            <div className="flex min-h-[400px] flex-1 items-center justify-center overflow-auto bg-slate-900/5 p-4">
              {previewFile.mimeType.startsWith("image/") || /\.(jpe?g|png|webp|gif|svg)$/i.test(previewFile.name) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewFile.previewUrl || previewFile.url}
                  alt={previewFile.name}
                  className="max-h-[75vh] max-w-full rounded-xl object-contain shadow-md"
                />
              ) : previewFile.mimeType === "application/pdf" || /\.pdf$/i.test(previewFile.name) ? (
                <iframe
                  src={previewFile.previewUrl || `${previewFile.url}?inline=true`}
                  title={previewFile.name}
                  className="h-[75vh] w-full rounded-xl border border-slate-200 bg-white"
                />
              ) : (
                <div className="text-center p-8">
                  <FileText size={48} className="mx-auto text-slate-400 mb-3" />
                  <p className="text-sm font-semibold text-slate-700">Preview not supported for this file format</p>
                  <p className="text-xs text-slate-500 mt-1">Please download the file to view it locally.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

export default function EmployeesPage() {
  return (
    <AuthGate>
      <EmployeeRegister />
    </AuthGate>
  );
}
