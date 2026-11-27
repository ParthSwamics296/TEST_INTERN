"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import AuthGate, { useAuth } from "../../auth-gate";
import ConfirmModal from "@/components/confirm-modal";
import {
  apiRequest,
  buttonDanger,
  buttonGhost,
  buttonPrimary,
  buttonSecondary,
  inputClass,
  labelClass,
} from "@/lib/ui";
import {
  AlertTriangle,
  BadgeCheck,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit2,
  GitMerge,
  Grid,
  GripVertical,
  HeartPulse,
  Landmark,
  Layers,
  Lightbulb,
  ListFilter,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  Users,
  X,
  Zap,
  Receipt,
  CreditCard,
  MapPin,
} from "lucide-react";

type CustomOption = {
  id: string;
  category: string;
  key: string;
  label: string;
  color: string | null;
  managedType?: string | null;
  expenseType?: string | null;
  creditType?: string | null;
  sortOrder: number;
  isSystem: boolean;
  isActive: boolean;
  usageCount?: number;
  createdAt: string;
  updatedAt: string;
};

const CATEGORIES = [
  // ── CRM / LEADS ENUMS ──
  {
    id: "INSTALLATION_TYPE",
    title: "Installation Types",
    module: "CRM",
    description: "Rental vs Permanent installation methods for lighting projects.",
    icon: Zap,
    fieldTarget: "lead.installationType",
    recordLabel: "leads",
  },
  {
    id: "LIGHTING_FIXTURE_TYPE",
    title: "Lighting & Fixtures",
    module: "CRM",
    description: "Multi-select lighting hardware: Pixel, Gobo, Projector, Par Light, etc.",
    icon: Lightbulb,
    fieldTarget: "lead.lightingTypes",
    recordLabel: "leads",
  },
  {
    id: "LEAD_STATUS",
    title: "Lead Status Pipeline",
    module: "CRM",
    description: "Customer lifecycle & sales stages from New to Won/Lost.",
    icon: ListFilter,
    fieldTarget: "lead.status",
    recordLabel: "leads",
  },
  {
    id: "EVENT_TYPE",
    title: "Event Types",
    module: "CRM",
    description: "Wedding, Corporate, Exhibition, Concert, and other gathering formats.",
    icon: Sparkles,
    fieldTarget: "lead.eventType",
    recordLabel: "leads",
  },
  {
    id: "FOLLOW_UP_TYPE",
    title: "Follow-up Channels",
    module: "CRM",
    description: "Communication channels: Phone Call, WhatsApp, In-Person Meeting, etc.",
    icon: MessageSquare,
    fieldTarget: "followUp.type",
    recordLabel: "follow-ups",
  },
  {
    id: "BUDGETARY_PIXEL_PITCH",
    title: "Pixel Pitch Options",
    module: "CRM",
    description: "Grid spacing for LED matrix installations: 6.5 x 6 inches, 7 x 6 inches, etc.",
    icon: Grid,
    fieldTarget: "budgetary.pixelPitch",
    recordLabel: "budgetaries",
  },
  // ── HRM / EMPLOYEES ENUMS ──
  {
    id: "EMPLOYEE_STATUS",
    title: "Employment Status",
    module: "HRM",
    description: "Staff employment lifecycle: Working, Part Time, Not working, Blacklisted, Resigned, etc.",
    icon: Users,
    fieldTarget: "employee.status",
    recordLabel: "employees",
  },
  {
    id: "EMPLOYEE_JOB_TYPE",
    title: "Job Types",
    module: "HRM",
    description: "Staff hiring types: Permanent, Temporary, Contract, Daily Wages, Freelance.",
    icon: Briefcase,
    fieldTarget: "employee.jobType",
    recordLabel: "employees",
  },
  {
    id: "EMPLOYEE_ROLE",
    title: "Roles & Designations",
    module: "HRM",
    description: "Job titles & staff designations: Technician, Electrician, Driver, Manager, etc.",
    icon: BadgeCheck,
    fieldTarget: "employee.role",
    recordLabel: "employees",
  },
  {
    id: "EMPLOYEE_INSURANCE_STATUS",
    title: "Insurance Status",
    module: "HRM",
    description: "Medical & safety coverage statuses: Active, No Insurance, Inactive, Pending.",
    icon: ShieldCheck,
    fieldTarget: "employee.insuranceStatus",
    recordLabel: "employees",
  },
  {
    id: "EMPLOYEE_BLOOD_GROUP",
    title: "Blood Groups",
    module: "HRM",
    description: "Staff emergency medical blood types: A+, B+, AB+, O+, etc.",
    icon: HeartPulse,
    fieldTarget: "employee.bloodGroup",
    recordLabel: "employees",
  },
  // ── OPERATIONS / PROJECTS & CLIENTS ENUMS ──
  {
    id: "PROJECT_STATUS",
    title: "Project Status",
    module: "Operations",
    description: "Lifecycle stages: Upcoming, Executing, Active, Closed, Aborted.",
    icon: ListFilter,
    fieldTarget: "project.status",
    recordLabel: "projects",
  },
  {
    id: "PROJECT_CATEGORY",
    title: "Project Categories",
    module: "Operations",
    description: "Types of work: Wedding, Interior, Advertisement, Event Illumination, Diwali, Commercial.",
    icon: Sparkles,
    fieldTarget: "project.category",
    recordLabel: "projects",
  },
  {
    id: "CLIENT_TYPE",
    title: "Client Types",
    module: "Operations",
    description: "Account classifications: Individual, Commercial, Government, Hospitality, Agency, Corporate.",
    icon: Users,
    fieldTarget: "client.type",
    recordLabel: "clients",
  },
  {
    id: "CLIENT_STATUS",
    title: "Client Status",
    module: "Operations",
    description: "Account activity status: Active, Inactive, Blocked.",
    icon: BadgeCheck,
    fieldTarget: "client.status",
    recordLabel: "clients",
  },
  {
    id: "PROJECT_CREW_ROLE",
    title: "Project Crew Roles",
    module: "Operations",
    description: "On-site staffing roles: Project Lead, Electrician, Technician, Programmer, Helper, Operator.",
    icon: Briefcase,
    fieldTarget: "projectMember.role",
    recordLabel: "project members",
  },
  // ── FINANCE / EXPENSE & CREDIT ENUMS ──
  {
    id: "CREDIT_CATEGORY",
    title: "Credit Categories",
    module: "Finance",
    description: "Classification of incoming company account receipts: Project Payment, Loan Received, Fund Transfer, etc.",
    icon: Landmark,
    fieldTarget: "credit.categoryKey",
    recordLabel: "credits",
  },
  {
    id: "EXPENSE_CATEGORY",
    title: "Expense Categories",
    module: "Finance",
    description: "Classification of expenses: Fooding, Travelling, Lodging, Project Material, Wages, Salary, Fuel, etc.",
    icon: Receipt,
    fieldTarget: "expense.categoryKey",
    recordLabel: "expenses",
  },
  {
    id: "EXPENSE_PAYMENT_MODE",
    title: "Payment Modes",
    module: "Finance",
    description: "Financial channels: UPI, IMPS, NEFT, Cash, Credit Card, Debit Card, Cheque, Pay Later, Wallet.",
    icon: CreditCard,
    fieldTarget: "expense.paymentMode",
    recordLabel: "expenses",
  },
  {
    id: "EXPENSE_LOCATION",
    title: "Expense Locations",
    module: "Finance",
    description: "Operational hubs & sites: Gujarat, Delhi, Mumbai, Bihar, Chandigarh, Uttar Pradesh, etc.",
    icon: MapPin,
    fieldTarget: "expense.location",
    recordLabel: "expenses",
  },
];

function CustomFieldsContent() {
  const { user, hasPermission } = useAuth();

  const isSuperAdmin = user?.loginCode === "RCX00000" || Boolean(user?.isSystemAccount);
  const hasGlobalManage = isSuperAdmin || hasPermission("custom_options.manage");

  const canManageCrm = hasGlobalManage || hasPermission("custom_options.crm.manage");
  const canManageHrm = hasGlobalManage || hasPermission("custom_options.hrm.manage");
  const canManageOps = hasGlobalManage || hasPermission("custom_options.operations.manage");
  const canManageFinance = hasGlobalManage || hasPermission("custom_options.finance.manage");

  const isCategoryAccessible = useCallback(
    (cat: (typeof CATEGORIES)[number]) => {
      if (hasGlobalManage) return true;
      if (cat.module === "CRM") return canManageCrm;
      if (cat.module === "HRM") return canManageHrm;
      if (cat.module === "Operations") return canManageOps;
      if (cat.module === "Finance") return canManageFinance;
      return false;
    },
    [hasGlobalManage, canManageCrm, canManageHrm, canManageOps, canManageFinance]
  );

  const accessibleCategories = useMemo(() => {
    return CATEGORIES.filter(isCategoryAccessible);
  }, [isCategoryAccessible]);

  const accessibleModules = useMemo(() => {
    return Array.from(
      new Set(
        accessibleCategories.map(
          (c) => c.module as "CRM" | "Operations" | "HRM" | "Finance"
        )
      )
    );
  }, [accessibleCategories]);

  const [activeCategory, setActiveCategory] = useState<string>("INSTALLATION_TYPE");
  const [selectedModule, setSelectedModule] = useState<
    "ALL" | "CRM" | "Operations" | "HRM" | "Finance"
  >("ALL");
  const [options, setOptions] = useState<CustomOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  // Reorder / Drag & Drop state
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [isReordering, setIsReordering] = useState(false);

  // Add / Edit Modal
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingOption, setEditingOption] = useState<CustomOption | null>(null);
  const [formLabel, setFormLabel] = useState("");
  const [formKey, setFormKey] = useState("");
  const [formColor, setFormColor] = useState("");
  const [formManagedType, setFormManagedType] = useState<string>("UNMANAGED");
  const [formExpenseType, setFormExpenseType] = useState<string>("Operational Costs");
  const [formCreditType, setFormCreditType] = useState<string>("Operating Revenue");
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  // Merge & Delete Modal
  const [mergeModalOpen, setMergeModalOpen] = useState(false);
  const [optionToDelete, setOptionToDelete] = useState<CustomOption | null>(null);
  const [targetMergeId, setTargetMergeId] = useState("");
  const [mergeSubmitting, setMergeSubmitting] = useState(false);
  const [mergeError, setMergeError] = useState("");
  const [successBanner, setSuccessBanner] = useState("");

  // Direct Delete Confirm Modal
  const [directDeleteOpen, setDirectDeleteOpen] = useState(false);

  // Ensure activeCategory is always one of the user's accessible categories
  useEffect(() => {
    if (accessibleCategories.length > 0) {
      if (!accessibleCategories.some((c) => c.id === activeCategory)) {
        setActiveCategory(accessibleCategories[0].id);
      }
    }
  }, [accessibleCategories, activeCategory]);

  // Adjust selectedModule if current filter is not accessible
  useEffect(() => {
    if (selectedModule !== "ALL" && !accessibleModules.includes(selectedModule as any)) {
      setSelectedModule("ALL");
    }
  }, [accessibleModules, selectedModule]);

  // Check URL query parameters on mount
  useEffect(() => {
    if (typeof window !== "undefined") {
      const searchParams = new URLSearchParams(window.location.search);
      const tabParam = searchParams.get("tab");
      const moduleParam = searchParams.get("module")?.toUpperCase();

      if (tabParam && accessibleCategories.some((c) => c.id === tabParam)) {
        setActiveCategory(tabParam);
        const cat = accessibleCategories.find((c) => c.id === tabParam);
        if (cat) {
          setSelectedModule(cat.module as any);
        }
      } else if (moduleParam && accessibleModules.includes(moduleParam as any)) {
        setSelectedModule(moduleParam as any);
        const firstInMod = accessibleCategories.find((c) => c.module === moduleParam);
        if (firstInMod) {
          setActiveCategory(firstInMod.id);
        }
      }
    }
  }, [accessibleCategories, accessibleModules]);

  const canManage = accessibleCategories.length > 0 && accessibleCategories.some((c) => c.id === activeCategory);

  // Fetch options for active category with real-time usage counts
  const fetchOptions = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest<CustomOption[]>(
        `/crm/custom-options?category=${activeCategory}&includeUsage=true`,
      );
      setOptions(data || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load custom options.");
    } finally {
      setLoading(false);
    }
  }, [activeCategory]);

  useEffect(() => {
    void fetchOptions();
  }, [fetchOptions]);

  // Reorder choices and persist to database
  const handleReorder = async (newOrderedList: CustomOption[]) => {
    const resequenced = newOrderedList.map((item, idx) => ({
      ...item,
      sortOrder: idx + 1,
    }));
    const previousOptions = [...options];
    setOptions(resequenced);
    setIsReordering(true);
    try {
      await apiRequest("/crm/custom-options/reorder", {
        method: "PATCH",
        body: JSON.stringify({
          category: activeCategory,
          orderedIds: resequenced.map((item) => item.id),
        }),
      });
    } catch (err: unknown) {
      setOptions(previousOptions);
      alert(err instanceof Error ? err.message : "Failed to save reordered choices.");
    } finally {
      setIsReordering(false);
    }
  };

  const handleMoveItem = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= options.length || fromIndex === toIndex) return;
    const updated = [...options];
    const [moved] = updated.splice(fromIndex, 1);
    updated.splice(toIndex, 0, moved);
    void handleReorder(updated);
  };

  const handleDragStart = (e: React.DragEvent<HTMLTableRowElement>, index: number) => {
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(index));
    setDraggedIndex(index);
  };

  const handleDragOver = (e: React.DragEvent<HTMLTableRowElement>, index: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverIndex !== index) {
      setDragOverIndex(index);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLTableRowElement>, dropIndex: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === dropIndex) {
      setDraggedIndex(null);
      setDragOverIndex(null);
      return;
    }
    const updated = [...options];
    const [moved] = updated.splice(draggedIndex, 1);
    updated.splice(dropIndex, 0, moved);
    setDraggedIndex(null);
    setDragOverIndex(null);
    void handleReorder(updated);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  // Open Create Modal
  const handleOpenCreate = () => {
    setEditingOption(null);
    setFormLabel("");
    setFormKey("");
    setFormColor("");
    setFormManagedType("UNMANAGED");
    setFormExpenseType("Operational Costs");
    setFormCreditType("Operating Revenue");
    setFormError("");
    setIsFormOpen(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (opt: CustomOption) => {
    setEditingOption(opt);
    setFormLabel(opt.label);
    setFormKey(opt.key);
    setFormColor(opt.color || "");
    setFormManagedType(
      opt.managedType || (["Rent", "Salary", "Wages"].includes(opt.key) ? "MANAGED" : "UNMANAGED")
    );
    setFormExpenseType(opt.expenseType || "Operational Costs");
    setFormCreditType(opt.creditType || "Operating Revenue");
    setFormError("");
    setIsFormOpen(true);
  };

  // Submit Add / Edit (sort order managed via hold-and-move)
  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formLabel.trim()) {
      setFormError("Label is required.");
      return;
    }

    setFormSubmitting(true);
    setFormError("");
    try {
      if (editingOption) {
        await apiRequest(`/crm/custom-options/${editingOption.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            label: formLabel.trim(),
            color: formColor.trim() || null,
            managedType: activeCategory === "EXPENSE_CATEGORY" ? formManagedType : undefined,
            expenseType: activeCategory === "EXPENSE_CATEGORY" ? formExpenseType : undefined,
            creditType: activeCategory === "CREDIT_CATEGORY" ? formCreditType : undefined,
          }),
        });
        setSuccessBanner(`Option "${formLabel.trim()}" successfully updated.`);
      } else {
        await apiRequest(`/crm/custom-options`, {
          method: "POST",
          body: JSON.stringify({
            category: activeCategory,
            label: formLabel.trim(),
            key: formKey.trim() || undefined,
            color: formColor.trim() || null,
            managedType: activeCategory === "EXPENSE_CATEGORY" ? formManagedType : undefined,
            expenseType: activeCategory === "EXPENSE_CATEGORY" ? formExpenseType : undefined,
            creditType: activeCategory === "CREDIT_CATEGORY" ? formCreditType : undefined,
          }),
        });
        setSuccessBanner(`New option "${formLabel.trim()}" added to ${activeCategory.replace(/_/g, " ")}.`);
      }

      setIsFormOpen(false);
      await fetchOptions();
      setTimeout(() => setSuccessBanner(""), 4000);
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : "Failed to save option.");
    } finally {
      setFormSubmitting(false);
    }
  };

  // Trigger Delete flow
  const handleDeleteClick = (opt: CustomOption) => {
    setOptionToDelete(opt);
    const usage = opt.usageCount ?? 0;

    if (usage > 0) {
      // Find candidate targets in the same category
      const otherOptions = options.filter((o) => o.id !== opt.id);
      setTargetMergeId(otherOptions[0]?.id || "");
      setMergeError("");
      setMergeModalOpen(true);
    } else {
      setDirectDeleteOpen(true);
    }
  };

  // Execute Direct Delete (0 usage)
  const handleDirectDeleteConfirm = async () => {
    if (!optionToDelete) return;
    try {
      await apiRequest(`/crm/custom-options/${optionToDelete.id}`, {
        method: "DELETE",
      });
      setSuccessBanner(`Option "${optionToDelete.label}" was deleted.`);
      setDirectDeleteOpen(false);
      setOptionToDelete(null);
      await fetchOptions();
      setTimeout(() => setSuccessBanner(""), 4000);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to delete option.");
    }
  };

  // Execute Merge & Delete (>0 usage)
  const handleMergeAndDeleteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!optionToDelete) return;
    if (!targetMergeId) {
      setMergeError(`Please select a target option to merge ${currentCategoryMeta?.recordLabel || "records"} into.`);
      return;
    }

    setMergeSubmitting(true);
    setMergeError("");
    try {
      const res = await apiRequest<{ success: boolean; mergedCount: number }>(
        `/crm/custom-options/${optionToDelete.id}?mergeIntoId=${targetMergeId}`,
        {
          method: "DELETE",
        },
      );

      const targetOpt = options.find((o) => o.id === targetMergeId);
      const mergeLabels = getRecordLabels(currentCategoryMeta?.recordLabel);
      setSuccessBanner(
        `Merged ${res.mergedCount} ${res.mergedCount === 1 ? mergeLabels.single.toLowerCase() : mergeLabels.plural} into "${targetOpt?.label || "target"}" and removed "${optionToDelete.label}".`,
      );

      setMergeModalOpen(false);
      setOptionToDelete(null);
      await fetchOptions();
      setTimeout(() => setSuccessBanner(""), 5000);
    } catch (err: unknown) {
      setMergeError(err instanceof Error ? err.message : "Failed to merge and delete option.");
    } finally {
      setMergeSubmitting(false);
    }
  };

  const currentCategoryMeta = CATEGORIES.find((c) => c.id === activeCategory);
  const currentRecordLabel = currentCategoryMeta?.recordLabel || "records";
  const { cap: recordLabelCap, single: recordLabelSingle } = getRecordLabels(currentRecordLabel);

  const visibleCategories = useMemo(() => {
    return accessibleCategories.filter(
      (c) => selectedModule === "ALL" || c.module === selectedModule,
    );
  }, [accessibleCategories, selectedModule]);

  const moduleFilterList = useMemo(() => {
    const list: Array<{ key: "ALL" | "CRM" | "Operations" | "HRM" | "Finance"; label: string }> = [];
    if (accessibleModules.length > 1) {
      list.push({ key: "ALL", label: `All Enums (${accessibleCategories.length})` });
    }
    for (const mod of ["CRM", "Operations", "HRM", "Finance"] as const) {
      if (accessibleModules.includes(mod)) {
        const count = accessibleCategories.filter((c) => c.module === mod).length;
        list.push({ key: mod, label: `${mod} (${count})` });
      }
    }
    return list;
  }, [accessibleModules, accessibleCategories]);

  const filteredOptions = options.filter(
    (o) =>
      o.label.toLowerCase().includes(search.toLowerCase()) ||
      o.key.toLowerCase().includes(search.toLowerCase()),
  );

  if (accessibleCategories.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 border border-amber-200 mb-4 shadow-sm">
          <AlertTriangle size={28} />
        </div>
        <h2 className="text-xl font-bold text-slate-900">Customizable Enums Access Restricted</h2>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          Your account does not have permission to customize dropdown choices or enums for any section.
          Contact your administrator to grant you access to specific sections (CRM, HRM, Operations, or Finance enums).
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        {/* Page Header / Top Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Custom Fields & Enum Customization
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Manage custom installation specifications, hardware fixtures, pipeline stages, and employee enums with safe data merging.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void fetchOptions()}
              className={buttonSecondary}
              title="Refresh"
            >
              <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
              Refresh
            </button>
            {canManage && (
              <button
                type="button"
                onClick={handleOpenCreate}
                className={buttonPrimary}
              >
                <Plus size={16} />
                Add Choice
              </button>
            )}
          </div>
        </div>

        {/* Success Alert Banner */}
        {successBanner && (
          <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 animate-in fade-in">
            <div className="flex items-center gap-2">
              <CheckCircle2 size={16} className="text-emerald-600" />
              <span>{successBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setSuccessBanner("")}
              className="text-emerald-600 hover:text-emerald-800"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* Module Filter Pills */}
        {moduleFilterList.length > 1 && (
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 pb-3">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider mr-1">
              Module:
            </span>
            {moduleFilterList.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setSelectedModule(item.key as any);
                  const filtered = accessibleCategories.filter((c) => item.key === "ALL" || c.module === item.key);
                  if (!filtered.some((c) => c.id === activeCategory) && filtered.length > 0) {
                    setActiveCategory(filtered[0].id);
                  }
                }}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition shadow-2xs ${selectedModule === item.key
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}

        {/* Category Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
          {visibleCategories.map((cat) => {
            const Icon = cat.icon;
            const active = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setActiveCategory(cat.id);
                  setSearch("");
                }}
                className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold transition shadow-xs ${active
                  ? "bg-blue-600 text-white shadow-blue-500/20"
                  : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-slate-900"
                  }`}
              >
                <Icon size={14} className={active ? "text-white" : "text-blue-600"} />
                <span>{cat.title}</span>
                {selectedModule === "ALL" && (
                  <span
                    className={`rounded px-1.5 py-0.2 text-[10px] font-semibold ${active ? "bg-blue-700 text-white" : "bg-slate-100 text-slate-500"
                      }`}
                  >
                    {cat.module}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Category Description Banner */}
        {currentCategoryMeta && (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-900 text-sm">
                  {currentCategoryMeta.title}
                </span>
                <span className="rounded-md bg-white border border-slate-200 px-2 py-0.5 font-mono text-[11px] text-slate-500">
                  {currentCategoryMeta.fieldTarget}
                </span>
                <span className="rounded-md bg-blue-50 border border-blue-200 px-2 py-0.5 font-semibold text-[11px] text-blue-700">
                  {currentCategoryMeta.module}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {currentCategoryMeta.description}
              </p>
              {canManage && (
                <p className="text-[11px] text-slate-400 mt-1 flex items-center gap-1">
                  <GripVertical size={13} className="text-slate-400 shrink-0" />
                  <span>Hold and move any item to rearrange choice order in dropdowns.</span>
                </p>
              )}
            </div>

            <div className="relative min-w-[220px]">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search choices…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className={`${inputClass} pl-8 py-1.5 text-xs bg-white`}
              />
            </div>
          </div>
        )}

        {/* Options List / Table */}
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs">
          {loading ? (
            <div className="p-12 text-center text-sm text-slate-500">
              <RefreshCw size={20} className="animate-spin inline-block mr-2 text-blue-600" />
              Loading choices and computing usage across active {currentRecordLabel}…
            </div>
          ) : error ? (
            <div className="p-8 text-center text-sm text-red-600 bg-red-50">
              {error}
            </div>
          ) : filteredOptions.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">
              No choices found for this category.
              {canManage && (
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={handleOpenCreate}
                    className={buttonPrimary}
                  >
                    <Plus size={14} />
                    Add First Choice
                  </button>
                </div>
              )}
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/75 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3.5 w-28">
                    <div className="flex items-center gap-1.5">
                      <span>Order</span>
                      {isReordering && (
                        <span title="Saving order…">
                          <RefreshCw size={11} className="animate-spin text-blue-600" />
                        </span>
                      )}
                    </div>
                  </th>
                  <th className="px-5 py-3.5">Option Label & Preview</th>
                  <th className="px-5 py-3.5">Internal Key</th>
                  {activeCategory === "EXPENSE_CATEGORY" && (
                    <>
                      <th className="px-5 py-3.5">Category Type</th>
                      <th className="px-5 py-3.5">Expense Nature</th>
                    </>
                  )}
                  {activeCategory === "CREDIT_CATEGORY" && (
                    <th className="px-5 py-3.5">Credit Inflow Type</th>
                  )}
                  <th className="px-5 py-3.5">{recordLabelCap} Assigned</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOptions.map((opt, idx) => {
                  const usage = opt.usageCount ?? 0;
                  const isDraggingThis = draggedIndex === idx;
                  const isDropTarget = dragOverIndex === idx && draggedIndex !== idx;
                  const isSearchActive = Boolean(search.trim());
                  const canDrag = canManage && !isSearchActive && !isReordering;

                  return (
                    <tr
                      key={opt.id}
                      draggable={canDrag}
                      onDragStart={(e) => canDrag && handleDragStart(e, idx)}
                      onDragOver={(e) => canDrag && handleDragOver(e, idx)}
                      onDrop={(e) => canDrag && handleDrop(e, idx)}
                      onDragEnd={handleDragEnd}
                      className={`group transition-all ${
                        isDraggingThis
                          ? "opacity-30 bg-blue-50/80 border-2 border-dashed border-blue-400"
                          : isDropTarget
                            ? "border-t-2 border-t-blue-600 bg-blue-50/40"
                            : "hover:bg-slate-50/60"
                      }`}
                    >
                      <td className="px-4 py-3 text-xs font-mono text-slate-500">
                        <div className="flex items-center gap-1.5">
                          {canManage ? (
                            isSearchActive ? (
                              <span
                                className="text-slate-300 p-1 cursor-not-allowed"
                                title="Clear search filter to drag and reorder"
                              >
                                <GripVertical size={15} />
                              </span>
                            ) : (
                              <div
                                className="p-1 rounded text-slate-400 group-hover:text-slate-700 hover:bg-slate-200/70 cursor-grab active:cursor-grabbing transition"
                                title="Hold & drag to reorder"
                              >
                                <GripVertical size={15} />
                              </div>
                            )
                          ) : null}

                          <span className="font-semibold text-slate-700 min-w-[20px] text-center">
                            {idx + 1}
                          </span>

                          {canManage && !isSearchActive && (
                            <div className="flex flex-col -space-y-0.5 opacity-40 group-hover:opacity-100 transition">
                              <button
                                type="button"
                                disabled={idx === 0 || isReordering}
                                onClick={() => handleMoveItem(idx, idx - 1)}
                                className="p-0.5 text-slate-400 hover:text-blue-600 disabled:opacity-20 disabled:hover:text-slate-400 transition"
                                title="Move up"
                              >
                                <ChevronUp size={11} />
                              </button>
                              <button
                                type="button"
                                disabled={idx === options.length - 1 || isReordering}
                                onClick={() => handleMoveItem(idx, idx + 1)}
                                className="p-0.5 text-slate-400 hover:text-blue-600 disabled:opacity-20 disabled:hover:text-slate-400 transition"
                                title="Move down"
                              >
                                <ChevronDown size={11} />
                              </button>
                            </div>
                          )}
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2.5">
                          <span className="font-semibold text-slate-900">
                            {opt.label}
                          </span>
                          {opt.color ? (
                            <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${opt.color}`}>
                              Preview Badge
                            </span>
                          ) : (
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                              Default Style
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <span className="font-mono text-xs text-slate-500 bg-slate-50 px-2 py-0.5 rounded border border-slate-200">
                          {opt.key}
                        </span>
                      </td>

                      {activeCategory === "EXPENSE_CATEGORY" && (
                        <>
                          <td className="px-5 py-4">
                            <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
                              opt.expenseType === "Operational Costs"
                                ? "bg-blue-50 text-blue-700 ring-blue-700/20"
                                : opt.expenseType === "Project & Operational"
                                ? "bg-cyan-50 text-cyan-700 ring-cyan-700/20"
                                : opt.expenseType === "Project Costs"
                                ? "bg-indigo-50 text-indigo-700 ring-indigo-700/20"
                                : opt.expenseType === "Finance"
                                ? "bg-purple-50 text-purple-700 ring-purple-700/20"
                                : opt.expenseType === "Debt"
                                ? "bg-rose-50 text-rose-700 ring-rose-700/20"
                                : opt.expenseType === "Assets"
                                ? "bg-emerald-50 text-emerald-700 ring-emerald-700/20"
                                : opt.expenseType === "Tax"
                                ? "bg-amber-50 text-amber-700 ring-amber-700/20"
                                : "bg-slate-100 text-slate-700 ring-slate-600/10"
                            }`}>
                              {opt.expenseType || "Operational Costs"}
                            </span>
                          </td>
                          <td className="px-5 py-4">
                            {(opt.managedType === "MANAGED" || ["Rent", "Salary", "Wages"].includes(opt.key)) ? (
                              <span className="inline-flex items-center gap-1.5 rounded-full bg-purple-50 px-2.5 py-1 text-xs font-bold text-purple-700 border border-purple-200">
                                Managed Expense
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 border border-slate-200">
                                Un-managed Expense
                              </span>
                            )}
                          </td>
                        </>
                      )}

                      {activeCategory === "CREDIT_CATEGORY" && (
                        <td className="px-5 py-4">
                          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
                            opt.creditType === "Operating Revenue"
                              ? "bg-emerald-50 text-emerald-700 ring-emerald-700/20"
                              : opt.creditType === "Financing & Debt"
                              ? "bg-amber-50 text-amber-700 ring-amber-700/20"
                              : opt.creditType === "Internal & Liquidity"
                              ? "bg-purple-50 text-purple-700 ring-purple-700/20"
                              : "bg-teal-50 text-teal-700 ring-teal-700/20"
                          }`}>
                            {opt.creditType || "Operating Revenue"}
                          </span>
                        </td>
                      )}

                      <td className="px-5 py-4">
                        {usage > 0 ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700 border border-blue-200">
                            <Tag size={12} />
                            {usage} {usage === 1 ? recordLabelSingle : currentRecordLabel}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400 italic">
                            0 {currentRecordLabel} (Safe to delete)
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${opt.isActive
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-500"
                            }`}
                        >
                          {opt.isActive ? "Active" : "Disabled"}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-right">
                        {canManage ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(opt)}
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition"
                              title="Edit Label / Color"
                            >
                              <Edit2 size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteClick(opt)}
                              className={`rounded-lg border p-1.5 transition ${usage > 0
                                ? "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100"
                                : "border-slate-200 text-rose-600 hover:bg-rose-50"
                                }`}
                              title={
                                usage > 0
                                  ? `Merge ${usage} ${currentRecordLabel} & delete option`
                                  : "Delete option"
                              }
                            >
                              {usage > 0 ? <GitMerge size={13} /> : <Trash2 size={13} />}
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">View Only</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* ══════════════════════════════════════════════════════════════════════════
            MODAL 1: ADD / EDIT CHOICE
        ══════════════════════════════════════════════════════════════════════════ */}
        {isFormOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
            <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-base font-bold text-slate-900">
                  {editingOption ? `Edit Choice: ${editingOption.label}` : `Add New ${activeCategory.replace(/_/g, " ")} Choice`}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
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
                  <label className={labelClass}>Display Label *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Architectural Facade, Senior Technician…"
                    value={formLabel}
                    onChange={(e) => setFormLabel(e.target.value)}
                    className={inputClass}
                  />
                </div>

                {activeCategory === "EXPENSE_CATEGORY" && (
                  <>
                    <div>
                      <label className={labelClass}>Expense Category Group / Type</label>
                      <select
                        value={formExpenseType}
                        onChange={(e) => setFormExpenseType(e.target.value)}
                        className={inputClass}
                      >
                        <option value="Project Costs">Project Costs (Direct Project Materials / COGS)</option>
                        <option value="Project & Operational">Project & Operational (Field, Travel, Food, Fuel, Wages)</option>
                        <option value="Operational Costs">Operational Costs (Salary, Rent, Utilities, Office)</option>
                        <option value="Finance">Finance (Internal Transfers, Cash Conversion, Credit Card Bills)</option>
                        <option value="Debt">Debt (Loan Repayments & Interest Payments)</option>
                        <option value="Assets">Assets (Capital Equipment, Assets & Tooling)</option>
                        <option value="Tax">Tax (GST, Income Tax & Statutory)</option>
                        <option value="Other">Other (CSR, Customer Refunds, Personal, Grocery)</option>
                      </select>
                      <p className="text-[11px] text-slate-400 mt-1">
                        Determines whether this category is considered in monthly Operational Burn or tracked in Treasury & Capital.
                      </p>
                    </div>

                    <div>
                      <label className={labelClass}>Expense Nature (HRM / Managed)</label>
                      <select
                        value={formManagedType}
                        onChange={(e) => setFormManagedType(e.target.value)}
                        className={inputClass}
                      >
                        <option value="UNMANAGED">Un-managed Expense (Default: direct expense, what spent is what used)</option>
                        <option value="MANAGED">Managed Expense (Salary, Wages, Rent: managed through HRM / Finance)</option>
                      </select>
                    </div>
                  </>
                )}

                {activeCategory === "CREDIT_CATEGORY" && (
                  <div>
                    <label className={labelClass}>Credit Inflow Group / Type *</label>
                    <select
                      value={formCreditType}
                      onChange={(e) => setFormCreditType(e.target.value)}
                      className={inputClass}
                    >
                      <option value="Operating Revenue">Operating Revenue (Project Payment, Client Milestones)</option>
                      <option value="Financing & Debt">Financing & Debt (Temporary Loan Received, Bank Loan)</option>
                      <option value="Internal & Liquidity">Internal & Liquidity (Fund Transfer In, Cash Conversion)</option>
                      <option value="Other Inflows">Other Inflows (Refund Received, Fund Received, Other Income)</option>
                    </select>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Determines cash flow classification for company income run rate and balance-sheet liquidity.
                    </p>
                  </div>
                )}

                {!editingOption && (
                  <div>
                    <label className={labelClass}>Internal Key (Optional)</label>
                    <input
                      type="text"
                      placeholder="e.g. SENIOR_TECHNICIAN (auto-generated if blank)"
                      value={formKey}
                      onChange={(e) => setFormKey(e.target.value)}
                      className={inputClass}
                    />
                    <p className="text-[11px] text-slate-400 mt-1">
                      Stored in the database record. Leave empty to generate from label.
                    </p>
                  </div>
                )}

                <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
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
                    {formSubmitting ? "Saving…" : editingOption ? "Update Choice" : "Add Choice"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════════════
            MODAL 2: MERGE RECORDS & DELETE OPTION (Required when usage > 0)
        ══════════════════════════════════════════════════════════════════════════ */}
        {mergeModalOpen && optionToDelete && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
            <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
              <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
                  <GitMerge size={20} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Merge {recordLabelCap} & Remove Option
                  </h3>
                  <p className="text-xs text-slate-500">
                    Data integrity enforcement: prevent orphaned {currentRecordLabel}
                  </p>
                </div>
              </div>

              {mergeError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                  {mergeError}
                </div>
              )}

              <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-2 text-xs text-amber-900">
                <div className="flex items-center gap-2 font-bold text-amber-800">
                  <AlertTriangle size={15} />
                  <span>
                    Option in active use by {optionToDelete.usageCount}{" "}
                    {optionToDelete.usageCount === 1 ? recordLabelSingle : currentRecordLabel}
                  </span>
                </div>
                <p>
                  You are attempting to delete <strong>&quot;{optionToDelete.label}&quot;</strong>. Because active {currentRecordLabel} depend on this choice, you must choose another option in this category to merge all affected {currentRecordLabel} into before it can be removed.
                </p>
              </div>

              <form onSubmit={handleMergeAndDeleteSubmit} className="space-y-4">
                <div>
                  <label className={labelClass}>
                    Select Target Option to Merge {recordLabelCap} Into *
                  </label>
                  <select
                    required
                    value={targetMergeId}
                    onChange={(e) => setTargetMergeId(e.target.value)}
                    className={inputClass}
                  >
                    <option value="">— Select replacement choice —</option>
                    {options
                      .filter((o) => o.id !== optionToDelete.id)
                      .map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.label} ({o.key})
                        </option>
                      ))}
                  </select>
                  <p className="text-[11px] text-slate-500 mt-1">
                    All {optionToDelete.usageCount} {currentRecordLabel} currently assigned to &quot;{optionToDelete.label}&quot; will be updated to the chosen option immediately.
                  </p>
                </div>

                <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setMergeModalOpen(false);
                      setOptionToDelete(null);
                    }}
                    className={buttonSecondary}
                    disabled={mergeSubmitting}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className={buttonDanger}
                    disabled={mergeSubmitting || !targetMergeId}
                  >
                    {mergeSubmitting ? "Merging & Deleting…" : `Merge & Delete "${optionToDelete.label}"`}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Direct Delete Confirm Modal (Usage = 0) */}
        <ConfirmModal
          open={directDeleteOpen}
          title="Delete Custom Choice"
          body={`Are you sure you want to delete "${optionToDelete?.label}"? There are no ${currentRecordLabel} currently using this choice.`}
          confirmLabel="Delete Choice"
          variant="danger"
          onCancel={() => {
            setDirectDeleteOpen(false);
            setOptionToDelete(null);
          }}
          onConfirm={() => void handleDirectDeleteConfirm()}
        />
      </div>
  );
}

function getRecordLabels(recordLabel = "records") {
  const map: Record<string, { single: string; plural: string; cap: string }> = {
    leads: { single: "Lead", plural: "leads", cap: "Leads" },
    "follow-ups": { single: "Follow-up", plural: "follow-ups", cap: "Follow-ups" },
    budgetaries: { single: "Budgetary", plural: "budgetaries", cap: "Budgetaries" },
    employees: { single: "Employee", plural: "employees", cap: "Employees" },
    projects: { single: "Project", plural: "projects", cap: "Projects" },
    clients: { single: "Client", plural: "clients", cap: "Clients" },
    "project members": { single: "Project Member", plural: "project members", cap: "Project Members" },
    expenses: { single: "Expense", plural: "expenses", cap: "Expenses" },
    credits: { single: "Credit", plural: "credits", cap: "Credits" },
  };
  return (
    map[recordLabel] || {
      single: "Record",
      plural: recordLabel,
      cap: recordLabel.charAt(0).toUpperCase() + recordLabel.slice(1),
    }
  );
}

export default function CustomFieldsPage() {
  return (
    <AuthGate>
      <CustomFieldsContent />
    </AuthGate>
  );
}
