"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/app/auth-gate";
import {
  apiRequest,
  buttonPrimary,
  buttonSecondary,
  displayDate,
  inputClass,
  labelClass,
} from "@/lib/ui";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeft,
  Building,
  Calendar,
  CalendarClock,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Coins,
  CreditCard,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  History as HistoryIcon,
  Layers,
  LogOut,
  MapPin,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  User,
  Wallet,
  X,
  ZoomIn,
} from "lucide-react";
import {
  SearchablePeriodicBillDropdown,
  type SearchablePeriodicBillItem,
} from "@/components/searchable-periodic-bill-dropdown";

type ExpenseItem = {
  id: string;
  code: string | null;
  date: string;
  particular: string;
  amount: number;
  transactionCharge?: number;
  categoryKey: string;
  paymentMode: string;
  location: string | null;
  status: "SUBMITTED" | "MARKED" | "RESUBMITTED" | "APPROVED" | "REJECTED";
  markingReason: string | null;
  markedAt?: string | null;
  markedBy?: { id: string; displayName: string; loginCode: string } | null;
  approvedAt?: string | null;
  approvedBy?: { id: string; displayName: string; loginCode: string } | null;
  invoicePhotoKey: string | null;
  productPhotoKey?: string | null;
  paymentReceiptKey?: string | null;
  remarks: string | null;
  latePenalty: number;
  paidByCompany?: boolean;
  paidByEmployeeId?: string | null;
  recipientEmployeeId?: string | null;
  recipientName?: string | null;
  periodicBillId?: string | null;
  periodicBill?: {
    id: string;
    billNumber: number;
    name: string;
    categoryKey: string;
    vendorPayee?: string | null;
  } | null;
  paidByEmployee?: {
    id: string;
    name: string;
    employeeNumber?: number;
    employeeCode?: string;
  } | null;
  recipientEmployee?: {
    id: string;
    name: string;
    employeeNumber?: number;
    employeeCode?: string;
  } | null;
  project?: {
    id: string;
    projectId: string;
    name: string;
  } | null;
  createdBy?: { id: string; displayName: string; loginCode: string } | null;
  createdFrom?: string;
  createdAt?: string;
  logs?: Array<{
    id: string;
    action: string;
    reason: string | null;
    actorName: string;
    createdAt: string;
  }>;
};

type FundInflow = {
  id: string;
  code?: string | null;
  date: string;
  amount: number;
  paidByCompany: boolean;
  particular: string;
  categoryKey: string;
  paidByEmployee?: { name: string } | null;
  rawExpense?: ExpenseItem;
};

type BalanceInfo = {
  fundBalance: number;
  fundReceived: number;
  fundSpent: number;
  penalty: number;
  penaltyPaid: number;
  penaltyDue: number;
  openingBalance: number;
  employeeName: string;
  employeeCode: string;
  email: string | null;
};

type CustomOption = {
  id: string;
  key: string;
  label: string;
};

type ProjectItem = {
  id: string;
  projectId: string;
  name: string;
  status?: string;
  location?: string | null;
};

const DEFAULT_LOCATIONS = [
  "Andaman and Nicobar Islands",
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chandigarh",
  "Chhattisgarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jammu and Kashmir",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Ladakh",
  "Lakshadweep",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Puducherry",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
];

function isEligibleExpenseProject(status?: string | null): boolean {
  if (!status) return true;
  const s = status.trim().toLowerCase();

  // Exclude closed, aborted, cancelled, or completed projects
  if (
    s === "closed" ||
    s === "aborted" ||
    s === "abort" ||
    s === "cancelled" ||
    s === "canceled" ||
    s === "cancel" ||
    s === "completed" ||
    s === "complete" ||
    s === "dropped" ||
    s === "rejected" ||
    s === "inactive"
  ) {
    return false;
  }

  // Allow upcoming, executing, execution, in progress, active, ongoing
  const allowed = ["upcoming", "executing", "execution", "in progress", "active", "ongoing"];
  return allowed.some((kw) => s.includes(kw));
}

function formatCurrency(val: number | null | undefined): string {
  const num = Number(val || 0);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(num);
}

type SearchableOption = {
  id: string;
  label: string;
  subtext?: string;
  badge?: string;
  employeeId?: string;
};

function isCompanyRecipient(name?: string | null): boolean {
  if (!name) return false;
  const n = name.trim().toLowerCase();
  return n.includes("rcx00000") || n.includes("rcx light");
}

function SearchablePicker({
  label,
  required,
  value,
  onSelect,
  options,
  placeholder,
  searchPlaceholder,
  itemTypeLabel,
  icon: Icon,
  helpText,
  disabled,
  allowCustom = true,
  hasError = false,
}: {
  label: string;
  required?: boolean;
  value: string;
  onSelect: (item: { label: string; employeeId?: string; id?: string }) => void;
  options: SearchableOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  itemTypeLabel: string;
  icon?: React.ComponentType<{ size?: number; className?: string }>;
  helpText?: string;
  disabled?: boolean;
  allowCustom?: boolean;
  hasError?: boolean;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [isAddingNew, setIsAddingNew] = useState(false);
  const [customInput, setCustomInput] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  // Keep native validity synchronized so validation bubble shows on the field without getting stuck
  useEffect(() => {
    if (inputRef.current) {
      if (required && !value) {
        const msg =
          itemTypeLabel.toLowerCase() === "location"
            ? "Please select an expense location."
            : itemTypeLabel.toLowerCase() === "recipient" || itemTypeLabel.toLowerCase() === "payee" || itemTypeLabel.toLowerCase() === "employee"
              ? "Please select a payee / recipient."
              : `Please select a ${itemTypeLabel.toLowerCase()}.`;
        inputRef.current.setCustomValidity(msg);
      } else {
        inputRef.current.setCustomValidity("");
      }
    }
  }, [value, required, itemTypeLabel]);

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.subtext && opt.subtext.toLowerCase().includes(q)) ||
        (opt.badge && opt.badge.toLowerCase().includes(q))
    );
  }, [options, query]);

  const hasExactMatch = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return options.some((opt) => opt.label.trim().toLowerCase() === q);
  }, [options, query]);

  const handleChoose = (opt: SearchableOption) => {
    onSelect({ label: opt.label, employeeId: opt.employeeId, id: opt.id });
    setIsOpen(false);
    setQuery("");
  };

  const handleAddNew = (valToAdd: string) => {
    if (!allowCustom) return;
    const clean = valToAdd.trim();
    if (!clean) return;
    onSelect({ label: clean, id: clean });
    setIsOpen(false);
    setQuery("");
    setIsAddingNew(false);
    setCustomInput("");
  };

  return (
    <div className="relative">
      <label className={labelClass}>
        {label} {required && <span className="text-rose-600 font-bold">*</span>}
      </label>

      {/* Trigger Button: Touch-friendly mobile & desktop selector */}
      <div className="relative">
        {/* Native HTML5 validation input positioned right over the trigger button so browser popup anchors directly below the field */}
        <input
          ref={inputRef}
          type="text"
          required={required}
          value={value || ""}
          onChange={() => {}}
          onInvalid={(e) => {
            if (!value) {
              const msg =
                itemTypeLabel.toLowerCase() === "location"
                  ? "Please select an expense location."
                  : itemTypeLabel.toLowerCase() === "recipient" || itemTypeLabel.toLowerCase() === "payee" || itemTypeLabel.toLowerCase() === "employee"
                    ? "Please select a payee / recipient."
                    : `Please select a ${itemTypeLabel.toLowerCase()}.`;
              e.currentTarget.setCustomValidity(msg);
            }
          }}
          className="absolute inset-0 w-full h-full opacity-0 pointer-events-none z-0"
        />

        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            setIsOpen(true);
            setQuery("");
            setIsAddingNew(false);
          }}
          className={`relative z-10 w-full min-h-[44px] flex items-center justify-between rounded-xl border bg-white px-3 py-2.5 text-sm text-left shadow-2xs transition outline-none cursor-pointer ${
            disabled
              ? "opacity-60 bg-slate-50 cursor-not-allowed border-slate-200"
              : hasError
                ? "border-rose-400 ring-2 ring-rose-100 hover:border-rose-500"
                : "hover:border-blue-500 focus:border-blue-600 border-slate-300"
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {Icon && <Icon size={15} className="text-slate-400 shrink-0" />}
            {value ? (
              <span className="font-semibold text-slate-900 truncate">{value}</span>
            ) : (
              <span className="text-slate-400 text-sm truncate">{placeholder || `Select ${itemTypeLabel}...`}</span>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0 ml-2">
            {value && !required && (
              <span
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect({ label: "", id: "" });
                }}
                className="p-1 text-slate-300 hover:text-slate-600 hover:bg-slate-100 rounded-md transition"
                title="Clear"
              >
                <X size={13} />
              </span>
            )}
            <ChevronDown size={15} className="text-slate-400" />
          </div>
        </button>
      </div>

      {helpText && <p className="mt-1 text-[11px] text-slate-400">{helpText}</p>}

      {/* Searchable Picker Modal / Mobile Sheet */}
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsOpen(false);
          }}
        >
          <div
            className="w-full sm:max-w-md h-[80vh] sm:h-[580px] max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-slate-200 bg-white shadow-2xl animate-in slide-in-from-bottom-4 sm:zoom-in-95 duration-200 overflow-hidden"
          >
            {/* Header */}
            <div className="shrink-0 flex items-center justify-between border-b border-slate-100 px-4 py-3 sm:px-5">
              <div className="flex items-center gap-2">
                {Icon && <Icon size={16} className="text-blue-600" />}
                <h3 className="font-bold text-slate-900 text-sm">Select {itemTypeLabel}</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-full transition"
              >
                <X size={16} />
              </button>
            </div>

            {/* Search Box */}
            <div className="shrink-0 p-3 sm:p-4 border-b border-slate-100 bg-slate-50/50">
              <div className="relative">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  autoFocus
                  placeholder={searchPlaceholder || `Search ${itemTypeLabel.toLowerCase()}...`}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-8 py-2 text-xs sm:text-sm text-slate-900 outline-none focus:border-blue-600 shadow-2xs"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            </div>

            {/* Quick Add Custom Button if user typed something not matched and allowCustom is true */}
            {allowCustom && query.trim() && !hasExactMatch && (
              <div className="shrink-0 p-2.5 sm:px-4 bg-blue-50/70 border-b border-blue-100">
                <button
                  type="button"
                  onClick={() => handleAddNew(query)}
                  className="w-full flex items-center justify-between p-2.5 rounded-xl bg-blue-600 text-white hover:bg-blue-700 transition shadow-xs text-xs font-bold"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <Plus size={15} className="shrink-0" />
                    <span>Use &ldquo;{query.trim()}&rdquo;</span>
                  </span>
                  <span className="rounded bg-blue-500 px-2 py-0.5 text-[10px] shrink-0 font-semibold">
                    + Add New
                  </span>
                </button>
              </div>
            )}

            {/* Custom Input Form if user toggles custom and allowCustom is true */}
            {allowCustom && isAddingNew && (
              <div className="shrink-0 p-3 sm:p-4 border-b border-slate-200 bg-amber-50/60 space-y-2">
                <label className="text-[11px] font-bold text-amber-900 block">
                  Enter new {itemTypeLabel.toLowerCase()} name:
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    autoFocus
                    placeholder={`Type new ${itemTypeLabel.toLowerCase()}...`}
                    value={customInput}
                    onChange={(e) => setCustomInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddNew(customInput);
                      }
                    }}
                    className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-blue-600"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddNew(customInput)}
                    disabled={!customInput.trim()}
                    className="rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50 transition"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddingNew(false);
                      setCustomInput("");
                    }}
                    className="rounded-xl border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-600 hover:bg-slate-100"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {/* Options List */}
            <div className="flex-1 min-h-0 overflow-y-auto p-2 sm:p-3 divide-y divide-slate-50 space-y-1">
              {filteredOptions.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  <p>No matching {itemTypeLabel.toLowerCase()} found.</p>
                  {allowCustom && query.trim() && (
                    <button
                      type="button"
                      onClick={() => handleAddNew(query)}
                      className="mt-2 text-xs font-bold text-blue-600 hover:underline inline-flex items-center gap-1"
                    >
                      <Plus size={13} /> Use &ldquo;{query.trim()}&rdquo; as new {itemTypeLabel.toLowerCase()}
                    </button>
                  )}
                </div>
              ) : (
                filteredOptions.map((opt) => {
                  const isSelected =
                    value.trim().toLowerCase() === opt.label.trim().toLowerCase() ||
                    (opt.id === "RCX00000" && isCompanyRecipient(value));
                  return (
                    <button
                      key={opt.id || opt.label}
                      type="button"
                      onClick={() => handleChoose(opt)}
                      className={`w-full min-h-[44px] flex items-center justify-between rounded-xl px-3 py-2.5 text-left transition ${isSelected ? "bg-blue-50/80 text-blue-900 font-bold" : "hover:bg-slate-50 text-slate-800"
                        }`}
                    >
                      <div className="min-w-0 pr-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs sm:text-sm font-semibold truncate">{opt.label}</span>
                          {opt.badge && (
                            <span className={`text-[10px] px-1.5 py-0.2 rounded font-medium ${opt.badge === "Previous Payee"
                              ? "bg-purple-100 text-purple-700"
                              : opt.badge === "Expense Location"
                                ? "bg-emerald-100 text-emerald-700"
                                : opt.badge === "Project Site"
                                  ? "bg-indigo-100 text-indigo-700"
                                  : opt.badge === "Company"
                                    ? "bg-blue-100 text-blue-700 font-bold"
                                    : "bg-slate-100 text-slate-600"
                              }`}>
                              {opt.badge}
                            </span>
                          )}
                        </div>
                        {opt.subtext && (
                          <p className="text-[11px] text-slate-400 mt-0.5 truncate">{opt.subtext}</p>
                        )}
                      </div>
                      {isSelected && <Check size={16} className="text-blue-600 shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="p-3 border-t border-slate-100 bg-slate-50/80 flex items-center justify-between">
              {allowCustom && !isAddingNew ? (
                <button
                  type="button"
                  onClick={() => {
                    setIsAddingNew(true);
                    setCustomInput(query);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-800 transition"
                >
                  <Plus size={14} />
                  <span>+ Type new custom {itemTypeLabel.toLowerCase()}</span>
                </button>
              ) : (
                <div />
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="text-xs text-slate-500 hover:text-slate-800 font-medium"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ExpenseAppView() {
  const { user, hasPermission } = useAuth();
  const isSuperAdmin = user?.loginCode === "RCX00000" || Boolean(user?.isSystemAccount);
  const canAccessApp =
    isSuperAdmin ||
    hasPermission("apps.expenses.self") ||
    hasPermission("expenses.self") ||
    hasPermission("expenses.submit") ||
    hasPermission("expenses.read") ||
    hasPermission("expenses.admin");

  const [activeTab, setActiveTab] = useState<"RECENT" | "HISTORY" | "APPROVAL" | "FUNDS" | "BALANCE">("RECENT");
  const [approvalSubTab, setApprovalSubTab] = useState<"NOT_APPROVED" | "PENDING">("NOT_APPROVED");
  const [historyPage, setHistoryPage] = useState(1);
  const [historyPageSize, setHistoryPageSize] = useState(15);

  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [funds, setFunds] = useState<FundInflow[]>([]);
  const [balance, setBalance] = useState<BalanceInfo | null>(null);
  const [allBalances, setAllBalances] = useState<
    Array<{
      employee: { id: string; name: string; employeeCode: string; email: string | null };
      fundBalance: number;
      fundReceived: number;
      fundSpent: number;
      penalty: number;
      penaltyPaid?: number;
      penaltyDue?: number;
      openingBalance: number;
    }>
  >([]);
  const [companyBalance, setCompanyBalance] = useState<{
    employeeCode: string;
    name: string;
    fundSpent: number;
    fundReceived: number;
    fundBalance: number;
  } | null>(null);
  const [selectedBalanceTarget, setSelectedBalanceTarget] = useState<string>("DEFAULT");
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  // Detailed Record View Modal
  const [selectedRecord, setSelectedRecord] = useState<ExpenseItem | null>(null);
  const [zoomedImage, setZoomedImage] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteConfirmItem, setDeleteConfirmItem] = useState<ExpenseItem | null>(null);

  // Create / Edit Modal State
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [modalError, setModalError] = useState("");
  const [formParticular, setFormParticular] = useState("");
  const [formAmount, setFormAmount] = useState("");
  const [formTransactionCharge, setFormTransactionCharge] = useState("");
  const [formCategory, setFormCategory] = useState("Fooding");
  const [formProject, setFormProject] = useState("");
  const [formPaymentMode, setFormPaymentMode] = useState("UPI");
  const [formLocation, setFormLocation] = useState("");
  const [customLocationMode, setCustomLocationMode] = useState(false);
  const [formRecipientEmployeeId, setFormRecipientEmployeeId] = useState("");
  const [formRecipientName, setFormRecipientName] = useState("");
  const [formPeriodicBillId, setFormPeriodicBillId] = useState("");
  const [employeeSearchQuery, setEmployeeSearchQuery] = useState("");
  const [isEmployeeDropdownOpen, setIsEmployeeDropdownOpen] = useState(false);
  const [formRemarks, setFormRemarks] = useState("");
  const [formDate, setFormDate] = useState(new Date().toISOString().slice(0, 10));
  const [formFiles, setFormFiles] = useState<File[]>([]);
  const [filePreviews, setFilePreviews] = useState<string[]>([]);
  const [existingPhotos, setExistingPhotos] = useState<string[]>([]);
  const [isAiScanning, setIsAiScanning] = useState(false);
  const [aiScanStatus, setAiScanStatus] = useState<string | null>(null);
  const [searchRecent, setSearchRecent] = useState("");
  const [searchHistory, setSearchHistory] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Edit / Resubmit Modal
  const [editingItem, setEditingItem] = useState<ExpenseItem | null>(null);

  // Options
  const [categories, setCategories] = useState<CustomOption[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [paymentModes, setPaymentModes] = useState<CustomOption[]>([]);
  const [locations, setLocations] = useState<CustomOption[]>([]);
  const [periodicBillsList, setPeriodicBillsList] = useState<SearchablePeriodicBillItem[]>([]);
  const [employeesList, setEmployeesList] = useState<
    Array<{
      id: string;
      employeeNumber: number;
      employeeCode: string;
      name: string;
      role: string | null;
      status: string;
    }>
  >([]);

  // Load dropdown options
  useEffect(() => {
    if (!canAccessApp) return;
    async function loadOptions() {
      try {
        const [cats, modes, projs, emps, locs, pBills] = await Promise.all([
          apiRequest<CustomOption[]>("/crm/custom-options?category=EXPENSE_CATEGORY").catch(() => []),
          apiRequest<CustomOption[]>("/crm/custom-options?category=EXPENSE_PAYMENT_MODE").catch(() => []),
          apiRequest<{ items: ProjectItem[] }>("/projects?limit=300").catch(() => ({ items: [] })),
          apiRequest<
            Array<{
              id: string;
              employeeNumber: number;
              employeeCode: string;
              name: string;
              role: string | null;
              status: string;
            }>
          >("/expenses/recipients-directory").catch(() => []),
          apiRequest<CustomOption[]>("/crm/custom-options?category=EXPENSE_LOCATION").catch(() => []),
          apiRequest<SearchablePeriodicBillItem[]>("/periodic-bills/lookup").catch(() => []),
        ]);
        setCategories(cats || []);
        setPaymentModes(modes || []);
        setProjects(projs?.items || []);
        setEmployeesList(emps || []);
        setLocations(locs || []);
        setPeriodicBillsList(pBills || []);
      } catch (err) {
        console.error("Failed loading options", err);
      }
    }
    void loadOptions();
  }, [canAccessApp]);

  // Only show upcoming, executing, active projects in dropdown (do not show closed or aborted projects)
  const eligibleProjects = useMemo(() => {
    return projects.filter((p) => {
      // If editing an item currently linked to this project, retain it
      if (editingItem && (formProject === p.id || editingItem.project?.id === p.id)) {
        return true;
      }
      return isEligibleExpenseProject(p.status);
    });
  }, [projects, editingItem, formProject]);

  // User's previous payee values for the selected category
  const categoryPreviousPayees = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const exp of expenses) {
      if (exp.categoryKey === formCategory) {
        const name = (exp.recipientName || exp.recipientEmployee?.name || "").trim();
        if (name && !seen.has(name.toLowerCase())) {
          seen.add(name.toLowerCase());
          list.push(name);
        }
      }
    }
    return list.sort((a, b) => a.localeCompare(b));
  }, [expenses, formCategory]);

  const availablePaidToOptions = useMemo(() => {
    const list: SearchableOption[] = [];

    const isEmployeeOnly = formCategory === "Fund Transfer" || formCategory === "Salary";
    const isWages = formCategory === "Wages";

    // Count name occurrences to disambiguate same-named employees
    const nameCounts = new Map<string, number>();
    for (const emp of employeesList) {
      const k = emp.name.trim().toLowerCase();
      nameCounts.set(k, (nameCounts.get(k) || 0) + 1);
    }

    // 1. FUND TRANSFER & SALARY: Only show company employees (NO custom addition)
    if (isEmployeeOnly) {
      const seenIds = new Set<string>();

      // Allow transferring funds back to company for Fund Transfer
      if (formCategory === "Fund Transfer") {
        list.push({
          id: "RCX00000",
          label: "RCX LIGHT PVT. LTD. (RCX00000)",
          subtext: "RCX00000 · Company Account · Head Office",
          badge: "Company",
          employeeId: undefined,
        });
      }

      for (const emp of employeesList) {
        if (!seenIds.has(emp.id)) {
          seenIds.add(emp.id);
          const hasDuplicateName = (nameCounts.get(emp.name.trim().toLowerCase()) || 0) > 1;
          list.push({
            id: emp.id,
            label: hasDuplicateName ? `${emp.name} (${emp.employeeCode})` : emp.name,
            subtext: `${emp.employeeCode} · ${emp.role || "Staff"}${emp.status ? ` · ${emp.status}` : ""}`,
            badge: emp.status || "Employee",
            employeeId: emp.id,
          });
        }
      }
      return list;
    }

    // 2. WAGES: Show old receivers under Wages, company employees, and allow custom addition
    if (isWages) {
      const seen = new Set<string>();
      // Old receivers under Wages
      for (const name of categoryPreviousPayees) {
        if (!seen.has(name.toLowerCase())) {
          seen.add(name.toLowerCase());
          const emp = employeesList.find((e) => e.name.toLowerCase() === name.toLowerCase());
          list.push({
            id: `prev-${name}`,
            label: name,
            subtext: emp ? `${emp.employeeCode} · ${emp.role || "Staff"}` : "Previous Wages receiver",
            badge: emp ? "Employee" : "Previous Payee",
            employeeId: emp?.id,
          });
        }
      }

      // Employees
      const seenIds = new Set<string>();
      for (const emp of employeesList) {
        if (!seenIds.has(emp.id)) {
          seenIds.add(emp.id);
          const hasDuplicateName = (nameCounts.get(emp.name.trim().toLowerCase()) || 0) > 1;
          list.push({
            id: emp.id,
            label: hasDuplicateName ? `${emp.name} (${emp.employeeCode})` : emp.name,
            subtext: `${emp.employeeCode} · ${emp.role || "Staff"}${emp.status ? ` · ${emp.status}` : ""}`,
            badge: emp.status || "Employee",
            employeeId: emp.id,
          });
        }
      }
      return list;
    }

    // 3. ALL OTHER CATEGORIES (Fooding, Fuel, Hotel, Travel, Material, etc.):
    // Show ONLY previous paid to by that user under this same category using all previous records!
    // (Strictly NO company employees in dropdown)
    const seen = new Set<string>();
    for (const name of categoryPreviousPayees) {
      if (!seen.has(name.toLowerCase())) {
        seen.add(name.toLowerCase());
        const emp = employeesList.find((e) => e.name.toLowerCase() === name.toLowerCase());
        list.push({
          id: `prev-${name}`,
          label: name,
          subtext: `Previous ${formCategory} payee`,
          badge: "Previous Payee",
          employeeId: emp?.id,
        });
      }
    }

    return list;
  }, [formCategory, categoryPreviousPayees, employeesList]);

  // Combined locations strictly referenced from Expense Locations customized enum
  const availableLocationOptions = useMemo(() => {
    const list: SearchableOption[] = [];
    const seen = new Set<string>();

    // 1. Locations from EXPENSE_LOCATION customized enum
    for (const opt of locations) {
      const val = opt.label?.trim() || opt.key?.trim();
      if (val && !seen.has(val.toLowerCase())) {
        seen.add(val.toLowerCase());
        list.push({
          id: opt.id || val,
          label: val,
          badge: "Expense Location",
        });
      }
    }

    // 2. Project location if project is selected
    if (formProject) {
      const p = projects.find((pr) => pr.id === formProject);
      if (p?.location?.trim() && !seen.has(p.location.trim().toLowerCase())) {
        seen.add(p.location.trim().toLowerCase());
        list.push({
          id: `proj-${p.id}`,
          label: p.location.trim(),
          badge: "Project Site",
        });
      }
    }

    // 3. Current location if already set on expense and not in enum
    if (formLocation?.trim() && !seen.has(formLocation.trim().toLowerCase())) {
      seen.add(formLocation.trim().toLowerCase());
      list.push({
        id: `curr-${formLocation.trim()}`,
        label: formLocation.trim(),
        badge: "Current",
      });
    }

    // 4. Fallback defaults if enum has not been customized yet
    if (list.length === 0) {
      for (const def of DEFAULT_LOCATIONS) {
        if (!seen.has(def.toLowerCase())) {
          seen.add(def.toLowerCase());
          list.push({
            id: def,
            label: def,
          });
        }
      }
    }

    return list;
  }, [locations, formProject, projects, formLocation]);

  const availableLocations = useMemo(() => {
    return availableLocationOptions.map((opt) => opt.label);
  }, [availableLocationOptions]);

  const categoryOptions = useMemo<SearchableOption[]>(() => {
    return categories.map((c) => ({
      id: c.id,
      label: c.label,
    }));
  }, [categories]);

  const paymentModeOptions = useMemo<SearchableOption[]>(() => {
    return paymentModes.map((m) => ({
      id: m.id,
      label: m.label,
    }));
  }, [paymentModes]);

  const projectOptions = useMemo<SearchableOption[]>(() => {
    const list: SearchableOption[] = [
      {
        id: "",
        label: "No Project (General Company/Site Expense)",
        subtext: "General expense not tied to a specific project",
      },
    ];
    for (const p of eligibleProjects) {
      list.push({
        id: p.id,
        label: `${p.projectId} - ${p.name}`,
        subtext: p.status ? `Status: ${p.status}` : undefined,
        badge: p.status || undefined,
      });
    }
    return list;
  }, [eligibleProjects]);

  const selectedProjectLabel = useMemo(() => {
    if (!formProject) return "";
    const p = projects.find((item) => item.id === formProject);
    return p ? `${p.projectId} - ${p.name}` : "";
  }, [formProject, projects]);

  const filteredEmployees = useMemo(() => {
    const q = (formCategory === "Salary" || formCategory === "Wages" ? formRecipientName : employeeSearchQuery).trim().toLowerCase();
    if (!q) return employeesList;
    return employeesList.filter((emp) =>
      emp.name.toLowerCase().includes(q) ||
      emp.employeeCode.toLowerCase().includes(q) ||
      (emp.role && emp.role.toLowerCase().includes(q))
    );
  }, [employeesList, formCategory, formRecipientName, employeeSearchQuery]);

  // Fetch data
  const loadData = useCallback(async () => {
    if (!canAccessApp) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const [expRes, balRes] = await Promise.all([
        apiRequest<{ items: ExpenseItem[] }>("/expenses?onlyMine=true&limit=1000"),
        apiRequest<{
          company?: {
            employeeCode: string;
            name: string;
            fundSpent: number;
            fundReceived: number;
            fundBalance: number;
          };
          employees: Array<{
            employee: { id: string; name: string; employeeCode: string; email: string | null };
            fundBalance: number;
            fundReceived: number;
            fundSpent: number;
            penalty: number;
            penaltyPaid?: number;
            penaltyDue?: number;
            openingBalance: number;
          }>;
        }>("/expenses/balances?onlyMine=true"),
      ]);

      // Filter only personal expenses paid by this employee/account (exclude company fund transfers to employees unless direct expense)
      const isSystemAdmin = user?.loginCode === "RCX00000" || !user?.employeeId;
      const myExpenses = expRes.items.filter((e) => {
        const isFundInflow = e.categoryKey === "Fund Transfer" || e.categoryKey === "Fund Received";
        if (isFundInflow && e.paidByCompany) return false;
        if (user?.employeeId) {
          return e.paidByEmployee?.id === user.employeeId || e.paidByEmployeeId === user.employeeId;
        }
        if (isSystemAdmin) {
          return e.paidByCompany === true || e.paidByEmployee?.employeeCode === "RCX00000";
        }
        return false;
      });
      setExpenses(myExpenses);

      // Filter funds received (where category is Fund Transfer or Inflow for this employee/account)
      const inflows: FundInflow[] = expRes.items
        .filter((e) => {
          const isFundInflow = e.categoryKey === "Fund Transfer" || e.categoryKey === "Fund Received";
          if (!isFundInflow) return false;
          if (user?.employeeId) {
            return e.recipientEmployee?.id === user.employeeId || e.recipientEmployeeId === user.employeeId;
          }
          if (isSystemAdmin) {
            return Boolean(
              (e.recipientName && (e.recipientName.includes("RCX Light") || e.recipientName.includes("RCX00000"))) ||
              (!e.paidByCompany && !e.recipientEmployeeId)
            );
          }
          return false;
        })
        .map((e) => ({
          id: e.id,
          code: e.code,
          date: e.date,
          amount: e.amount,
          paidByCompany: true,
          particular: e.particular,
          categoryKey: e.categoryKey,
          rawExpense: e,
        }));
      setFunds(inflows);

      // Find current employee balance
      const empList = balRes.employees || [];
      setAllBalances(empList);
      if (balRes.company) {
        setCompanyBalance(balRes.company);
      }

      if (user?.employeeId) {
        const myBal = empList.find((b) => b.employee.id === user.employeeId);
        if (myBal) {
          setBalance({
            fundBalance: myBal.fundBalance,
            fundReceived: myBal.fundReceived,
            fundSpent: myBal.fundSpent,
            penalty: myBal.penalty,
            penaltyPaid: myBal.penaltyPaid || 0,
            penaltyDue: myBal.penaltyDue ?? Math.max(0, myBal.penalty - (myBal.penaltyPaid || 0)),
            openingBalance: myBal.openingBalance,
            employeeName: myBal.employee.name,
            employeeCode: myBal.employee.employeeCode,
            email: myBal.employee.email,
          });
        } else {
          setBalance({
            fundBalance: 0,
            fundReceived: 0,
            fundSpent: 0,
            penalty: 0,
            penaltyPaid: 0,
            penaltyDue: 0,
            openingBalance: 0,
            employeeName: user.displayName || "Employee",
            employeeCode: user.loginCode,
            email: null,
          });
        }
      } else if (balRes.company) {
        setBalance({
          fundBalance: balRes.company.fundBalance,
          fundReceived: balRes.company.fundReceived,
          fundSpent: balRes.company.fundSpent,
          penalty: 0,
          penaltyPaid: 0,
          penaltyDue: 0,
          openingBalance: 0,
          employeeName: balRes.company.name || "RCX Light Private Limited",
          employeeCode: balRes.company.employeeCode || "RCX00000",
          email: null,
        });
      }

    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load expenses.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Filter for last 48 hours
  const isWithin48h = (e: ExpenseItem) => {
    const time = new Date(e.createdAt || e.date).getTime();
    return Date.now() - time <= 48 * 60 * 60 * 1000;
  };

  const recentExpenses = useMemo(() => {
    return expenses.filter((e) => {
      if (!isWithin48h(e)) return false;
      if (!searchRecent.trim()) return true;
      const q = searchRecent.toLowerCase().trim();
      return (
        e.particular.toLowerCase().includes(q) ||
        e.categoryKey.toLowerCase().includes(q) ||
        e.paymentMode.toLowerCase().includes(q) ||
        String(e.amount).includes(q)
      );
    });
  }, [expenses, searchRecent]);

  const historyExpenses = useMemo(() => {
    return expenses.filter((e) => {
      if (!searchHistory.trim()) return true;
      const q = searchHistory.toLowerCase().trim();
      return (
        e.particular.toLowerCase().includes(q) ||
        e.categoryKey.toLowerCase().includes(q) ||
        e.paymentMode.toLowerCase().includes(q) ||
        String(e.amount).includes(q) ||
        (e.project?.name && e.project.name.toLowerCase().includes(q))
      );
    });
  }, [expenses, searchHistory]);

  const paginatedHistoryExpenses = useMemo(() => {
    const start = (historyPage - 1) * historyPageSize;
    return historyExpenses.slice(start, start + historyPageSize);
  }, [historyExpenses, historyPage, historyPageSize]);

  // Ensure receipt images are optimized for OCR without losing fine print (2K max dimension, high quality)
  async function compressImageForOcr(file: File | Blob, originalName = "receipt.jpg"): Promise<File> {
    const fileName = file instanceof File && file.name ? file.name : originalName;
    const fileType = file.type || "image/jpeg";

    // If not a standard web image or already under 1MB, keep original untouched
    if (!fileType.startsWith("image/") || fileType === "image/heic" || file.size < 1024 * 1024) {
      if (file instanceof File) return file;
      return new File([file], fileName, { type: fileType });
    }

    return new Promise((resolve) => {
      let finished = false;
      const finish = (result: File) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        resolve(result);
      };
      const timer = setTimeout(() => {
        finish(file instanceof File ? file : new File([file], fileName, { type: fileType })); // Fail-safe: don't hang if image takes >3s
      }, 3000);

      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        try {
          const maxDim = 2048; // 2K resolution — preserves even tiny 6pt font & 12-digit UTR numbers
          let { width, height } = img;
          if (width <= maxDim && height <= maxDim) {
            return finish(file instanceof File ? file : new File([file], fileName, { type: fileType })); // Already within ideal resolution
          }
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (!ctx) return finish(file instanceof File ? file : new File([file], fileName, { type: fileType }));
          ctx.drawImage(img, 0, 0, width, height);
          canvas.toBlob(
            (blob) => {
              if (!blob) return finish(file instanceof File ? file : new File([file], fileName, { type: fileType }));
              finish(new File([blob], fileName.replace(/\.[^.]+$/, ".jpg"), { type: "image/jpeg" }));
            },
            "image/jpeg",
            0.90 // High quality preserving sharp character edges
          );
        } catch {
          finish(file instanceof File ? file : new File([file], fileName, { type: fileType }));
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        finish(file instanceof File ? file : new File([file], fileName, { type: fileType }));
      };
      img.src = url;
    });
  }

  // Smart payee auto-fitting (e.g. "Airtel Postpaid" -> "Airtel", "Indian Oil Corp" -> "Indian Oil")
  function matchPayeeOption(rawPayee: string, options: SearchableOption[]): SearchableOption | null {
    if (!rawPayee || !rawPayee.trim()) return null;
    const raw = rawPayee.trim();
    const lower = raw.toLowerCase();

    // 1. Exact match
    const exact = options.find((o) => o.label.toLowerCase() === lower);
    if (exact) return exact;

    // 2. Strip business & invoice noise words
    const stripped = lower
      .replace(/\b(ltd|limited|pvt|private|corp|corporation|enterprises|enterprise|store|shop|bunk|pump|postpaid|prepaid|bill|recharge|payment|services|service)\b/gi, "")
      .trim();

    // 3. Substring match against existing ERP options
    const sub = options.find((o) => {
      const oLower = o.label.toLowerCase();
      if (oLower.length < 3) return false;
      return lower.includes(oLower) || (stripped.length >= 3 && oLower.includes(stripped));
    });
    if (sub) return sub;

    return null;
  }

  // Smart location auto-fitting (e.g. "Patna, Bihar" -> "Bihar")
  function matchLocationOption(rawLocation: string, options: SearchableOption[]): SearchableOption | null {
    if (!rawLocation || !rawLocation.trim()) return null;
    const lower = rawLocation.trim().toLowerCase();
    const exact = options.find((o) => o.label.toLowerCase() === lower);
    if (exact) return exact;
    const sub = options.find((o) => {
      const oLower = o.label.toLowerCase();
      if (oLower.length < 3) return false;
      return lower.includes(oLower) || oLower.includes(lower);
    });
    return sub || null;
  }

  // AI receipt scanner (Accepts 1 or multiple files in a SINGLE request)
  const scanReceiptFiles = async (
    rawFiles: File[] = [],
    targetExistingPhotos?: string[],
    extraContext?: Record<string, any>
  ) => {
    const photosToScan = targetExistingPhotos || existingPhotos;
    const hasFiles = rawFiles && rawFiles.length > 0;
    const hasExisting = photosToScan && photosToScan.length > 0;
    if (!hasFiles && !hasExisting) return;

    setIsAiScanning(true);
    setAiScanStatus("Reading receipt & fetching details...");
    try {
      const formData = new FormData();
      if (hasFiles) {
        // Compress all images in parallel
        const compressedFiles = await Promise.all(
          rawFiles.slice(0, 3).map((f) => compressImageForOcr(f))
        );
        for (const file of compressedFiles) {
          formData.append("files", file);
        }
        // If replacing existing staged heavy files with compressed versions, pass them for server cleanup
        if (hasExisting && targetExistingPhotos && targetExistingPhotos.length > 0) {
          formData.append("replaceOldFilenames", JSON.stringify(targetExistingPhotos));
        }
      } else if (hasExisting) {
        formData.append("filenames", JSON.stringify(photosToScan));
      }

      // Pass existing form values and any shared payment text to merge non-destructively
      formData.append(
        "existingData",
        JSON.stringify({
          amount: formAmount ? Number(formAmount) : null,
          date: formDate || null,
          particular: formParticular || null,
          recipientName: formRecipientName || null,
          paymentMode: formPaymentMode || null,
          categoryKey: formCategory || null,
          location: formLocation || null,
          ...(extraContext || {}),
        })
      );

      const res = await fetch("/api/expenses/scan-receipt", {
        method: "POST",
        body: formData,
        credentials: "include",
        signal: AbortSignal.timeout(30000), // 30s client timeout (allows full backend fallback pipeline to complete)
      });

      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.files) && json.files.length > 0) {
          const newKeys = json.files.map((f: any) => f.filename).filter(Boolean);
          if (newKeys.length > 0) {
            setExistingPhotos((prev) => Array.from(new Set([...prev, ...newKeys])));
            setFormFiles([]);
            setFilePreviews([]);
          }
        } else if (photosToScan && photosToScan.length > 0) {
          setExistingPhotos(photosToScan);
        }

        if (json.data) {
          const d = json.data;
          let filledCount = 0;

          // 1. Amount: Fill or update with valid number
          if (d.amount !== null && d.amount !== undefined && !isNaN(Number(d.amount))) {
            setFormAmount(String(d.amount));
            filledCount++;
          }

          // 2. Date: Fill if present
          if (d.date) {
            setFormDate(d.date);
            filledCount++;
          }

          // 3. Particular: Keep existing if already detailed, or update
          if (d.particular && d.particular.trim()) {
            if (!formParticular || formParticular.trim() === "" || d.particular.length > 5) {
              setFormParticular(d.particular);
              filledCount++;
            }
          }

          // 4. Category
          if (d.categoryKey) {
            const matchCat = categories.find(
              (c) =>
                c.label.toLowerCase() === d.categoryKey?.toLowerCase() ||
                c.key.toLowerCase() === d.categoryKey?.toLowerCase()
            );
            if (matchCat) {
              setFormCategory(matchCat.label || matchCat.key);
              filledCount++;
            }
          }

          // 5. Smart Payee Auto-Fitting (e.g. "Airtel Postpaid" -> "Airtel")
          if (d.recipientName && d.recipientName.trim()) {
            const matchedPayee = matchPayeeOption(d.recipientName, availablePaidToOptions);
            if (matchedPayee) {
              setFormRecipientName(matchedPayee.label);
              if (matchedPayee.employeeId) {
                setFormRecipientEmployeeId(matchedPayee.employeeId);
              }
            } else {
              setFormRecipientName(d.recipientName.trim());
            }
            filledCount++;
          }

          // 6. Smart Location Auto-Fitting (e.g. "Patna, Bihar" -> "Bihar")
          if (d.location && d.location.trim()) {
            const matchedLoc = matchLocationOption(d.location, availableLocationOptions);
            if (matchedLoc) {
              setFormLocation(matchedLoc.label);
              filledCount++;
            }
          }

          // 7. Payment Mode
          if (d.paymentMode) {
            const match = paymentModes.find(
              (m) =>
                m.label.toLowerCase() === d.paymentMode?.toLowerCase() ||
                m.key.toLowerCase() === d.paymentMode?.toLowerCase()
            );
            if (match) {
              setFormPaymentMode(match.label || match.key);
              filledCount++;
            }
          }

          // 8. Reference Code (attach strictly clean reference/UTR number to remarks)
          if (d.referenceCode && d.referenceCode.trim()) {
            const cleanRef = d.referenceCode.trim();
            // Clean out prefix noise words if present
            const cleanNum = cleanRef.replace(/^(Ref|UTR|UPI\s*(?:Ref|Txn|ID)?:?)\s*/i, "").trim();
            const refStr = cleanNum ? `UTR: ${cleanNum}` : cleanRef;
            setFormRemarks((prev) => {
              if (!prev || prev.trim() === "") return refStr;
              if (prev.includes(cleanNum)) return prev;
              return `${prev} · ${refStr}`;
            });
          }

          if (filledCount > 0) {
            setAiScanStatus("Auto-filled from upload! Please verify details.");
          } else {
            setAiScanStatus("File uploaded. Please fill in details.");
          }
        } else {
          const fallbackMsg = "Receipt attached. Please verify or fill in remaining details.";
          if (json.error) {
            console.warn("[Auto-Fill Scan Error]", json.error);
            if (/429|quota|rate limit|RESOURCE_EXHAUSTED/i.test(json.error)) {
              setAiScanStatus("AI rate limit reached. Please verify details manually.");
            } else if (/503|500|UNAVAILABLE|busy/i.test(json.error)) {
              setAiScanStatus("AI service temporarily busy. Please verify details manually.");
            } else if (/timed out/i.test(json.error)) {
              setAiScanStatus("AI scan timed out. Please verify details manually.");
            } else {
              setAiScanStatus(fallbackMsg);
            }
          } else {
            setAiScanStatus(fallbackMsg);
          }
        }
      } else {
        const errorText = await res.text().catch(() => "");
        console.warn("[Auto-Fill Request Error]", res.status, errorText);
        setAiScanStatus("Receipt attached. Please verify or fill in remaining details.");
      }
    } catch (err: any) {
      console.warn("[Auto-Fill Exception]", err);
      if (err?.name === "TimeoutError" || err?.name === "AbortError") {
        setAiScanStatus("AI scan timed out. Please verify details manually.");
      } else {
        setAiScanStatus("Receipt attached. Please verify or fill in remaining details.");
      }
    } finally {
      setIsAiScanning(false);
    }
  };

  // Handle Photo & Document selection (multiple)
  const handleFilesChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawSelected = Array.from(e.target.files || []);
    e.target.value = "";
    setAiScanStatus(null);
    if (rawSelected.length === 0) return;

    // Validate 15MB maximum file size limit
    const MAX_FILE_SIZE = 15 * 1024 * 1024; // 15 MB
    const oversized = rawSelected.find((f) => f.size > MAX_FILE_SIZE);
    if (oversized) {
      alert(`File "${oversized.name}" exceeds the 15 MB limit. Please select a smaller photo or invoice.`);
      return;
    }

    // Compress heavy mobile photos (> 1MB, > 2048px) to 2K at 90% quality; keep small files (< 1MB) & PDFs untouched
    const selected = await Promise.all(rawSelected.map((f) => compressImageForOcr(f)));
    setFormFiles((prev) => [...prev, ...selected]);
    const newPreviews = selected.map((f) => URL.createObjectURL(f));
    setFilePreviews((prev) => [...prev, ...newPreviews]);
  };

  // Dedicated button action to fetch data using uploaded photos and documents
  const handleFetchDataFromUploads = async () => {
    if (formFiles.length > 0) {
      const filesToScan = formFiles.filter(
        (f) =>
          f.type.startsWith("image/") ||
          f.type === "application/pdf" ||
          /\.(jpe?g|png|webp|heic|bmp|gif|pdf)$/i.test(f.name)
      );
      void scanReceiptFiles(filesToScan);
      return;
    }

    // If only existing photos are present (e.g. from share target), compress heavy ones before scanning
    if (existingPhotos.length > 0) {
      try {
        setAiScanStatus("Optimizing receipt & reading details with AI...");
        const first = existingPhotos[0];
        const res = await fetch(`/api/expenses/receipt-file/${encodeURIComponent(first)}`);
        if (res.ok) {
          const blob = await res.blob();
          if (blob.size > 1024 * 1024) {
            const compressed = await compressImageForOcr(blob, first);
            void scanReceiptFiles([compressed], existingPhotos);
            return;
          }
        }
      } catch {
        // ignore
      }
      void scanReceiptFiles([], existingPhotos);
    }
  };

  const removeNewFile = (index: number) => {
    setFormFiles((prev) => prev.filter((_, i) => i !== index));
    setFilePreviews((prev) => prev.filter((_, i) => i !== index));
  };

  const removeExistingPhoto = (key: string) => {
    setExistingPhotos((prev) => prev.filter((k) => k !== key));
  };

  // Upload helper
  const uploadAllSelectedFiles = async (): Promise<string[]> => {
    const uploadedKeys: string[] = [];
    for (const rawFile of formFiles) {
      // Ensure heavy images are compressed before upload while small files & PDFs stay original
      const file = await compressImageForOcr(rawFile);
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/expenses/upload-receipt", {
        method: "POST",
        body: formData,
      });
      if (res.ok) {
        const json = await res.json();
        if (json.filename) uploadedKeys.push(json.filename);
      }
    }
    return uploadedKeys;
  };

  // Create Expense Submit
  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formParticular.trim() || !formAmount || Number(formAmount) <= 0) {
      alert("Please enter a valid particular and amount.");
      return;
    }

    if (!formDate.trim()) {
      setModalError("Date is required.");
      return;
    }

    if (!formPaymentMode.trim()) {
      setModalError("Payment mode is required.");
      return;
    }

    if (!formProject && !formLocation.trim()) {
      setModalError("Location is required when project is not specified.");
      return;
    }

    if (formCategory === "Fund Transfer") {
      const isCompany = isCompanyRecipient(formRecipientName);
      if (!formRecipientEmployeeId && !isCompany) {
        setModalError("Please select an employee recipient or RCX00000 RCX LIGHT PRIVATE LIMITED from the list for Fund Transfer.");
        return;
      }
    } else if (formCategory === "Salary") {
      if (!formRecipientEmployeeId) {
        setModalError("Please select an employee recipient from the list for Salary.");
        return;
      }
    } else {
      if (!formRecipientName.trim()) {
        setModalError("Paid To / Vendor is required.");
        return;
      }
    }

    setSubmitting(true);
    setModalError("");
    try {
      const newlyUploaded = await uploadAllSelectedFiles();
      const allPhotoKeys = [...existingPhotos, ...newlyUploaded].join(",");

      await apiRequest("/expenses", {
        method: "POST",
        body: JSON.stringify({
          date: formDate,
          particular: formParticular.trim(),
          amount: Number(formAmount),
          transactionCharge: formTransactionCharge ? Number(formTransactionCharge) : undefined,
          categoryKey: formCategory,
          projectId: formProject || undefined,
          paymentMode: formPaymentMode,
          location: formLocation.trim() || undefined,
          recipientEmployeeId: formRecipientEmployeeId || undefined,
          recipientName: formRecipientName.trim() || undefined,
          periodicBillId: formPeriodicBillId || undefined,
          remarks: formRemarks.trim() || undefined,
          invoicePhotoKey: allPhotoKeys || undefined,
          paidByCompany: user?.loginCode === "RCX00000" || !user?.employeeId ? true : false,
          createdFrom: "PWA",
        }),
      });

      setNotice("Expense submitted successfully!");
      setCreateModalOpen(false);
      resetForm();
      await loadData();
      setTimeout(() => setNotice(""), 3500);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Failed to submit expense.");
    } finally {
      setSubmitting(false);
    }
  };

  // Edit / Resubmit Submit
  const handleResubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;

    if (!formDate.trim()) {
      setModalError("Date is required.");
      return;
    }

    if (!formPaymentMode.trim()) {
      setModalError("Payment mode is required.");
      return;
    }

    if (!formProject && !formLocation.trim()) {
      setModalError("Location is required when project is not specified.");
      return;
    }

    if (formCategory === "Fund Transfer") {
      const isCompany = isCompanyRecipient(formRecipientName);
      if (!formRecipientEmployeeId && !isCompany) {
        setModalError("Please select an employee recipient or RCX00000 RCX LIGHT PRIVATE LIMITED from the list for Fund Transfer.");
        return;
      }
    } else if (formCategory === "Salary") {
      if (!formRecipientEmployeeId) {
        setModalError("Please select an employee recipient from the list for Salary.");
        return;
      }
    } else {
      if (!formRecipientName.trim()) {
        setModalError("Paid To / Vendor is required.");
        return;
      }
    }

    setSubmitting(true);
    setModalError("");
    try {
      const newlyUploaded = await uploadAllSelectedFiles();
      const allPhotoKeys = [...existingPhotos, ...newlyUploaded].join(",");

      await apiRequest(`/expenses/${editingItem.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          date: formDate,
          particular: formParticular.trim(),
          amount: Number(formAmount),
          transactionCharge: formTransactionCharge ? Number(formTransactionCharge) : 0,
          categoryKey: formCategory,
          projectId: formProject || null,
          paymentMode: formPaymentMode,
          location: formLocation.trim() || null,
          recipientEmployeeId: formRecipientEmployeeId || null,
          recipientName: formRecipientName.trim() || null,
          periodicBillId: formPeriodicBillId || null,
          remarks: formRemarks.trim() || null,
          invoicePhotoKey: allPhotoKeys || null,
        }),
      });

      setNotice("Expense updated successfully!");
      setEditingItem(null);
      resetForm();
      await loadData();
      setTimeout(() => setNotice(""), 3500);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Failed to update expense.");
    } finally {
      setSubmitting(false);
    }
  };

  const openEditModal = (item: ExpenseItem) => {
    setModalError("");
    setAiScanStatus(null);
    setIsAiScanning(false);
    setEditingItem(item);
    setFormParticular(item.particular);
    setFormAmount(String(item.amount));
    setFormTransactionCharge(item.transactionCharge ? String(item.transactionCharge) : "");
    setFormCategory(item.categoryKey);
    setFormProject(item.project?.id || "");
    setFormPaymentMode(item.paymentMode || "UPI");
    setFormLocation(item.location || "");
    setCustomLocationMode(false);
    setFormRecipientEmployeeId(item.recipientEmployeeId || "");
    setFormRecipientName(item.recipientEmployee?.name || item.recipientName || "");
    setFormPeriodicBillId(item.periodicBillId || item.periodicBill?.id || "");
    setEmployeeSearchQuery(item.recipientEmployee?.name || item.recipientName || "");
    setIsEmployeeDropdownOpen(false);
    setFormRemarks(item.remarks || "");
    setFormDate(item.date.slice(0, 10));
    if (item.invoicePhotoKey) {
      const keys = item.invoicePhotoKey.split(",").map((s) => s.trim()).filter(Boolean);
      setExistingPhotos(keys);
    } else {
      setExistingPhotos([]);
    }
    setFormFiles([]);
    setFilePreviews([]);
  };

  const resetForm = () => {
    setModalError("");
    setAiScanStatus(null);
    setIsAiScanning(false);
    setFormParticular("");
    setFormAmount("");
    setFormTransactionCharge("");
    setFormCategory("Fooding");
    setFormProject("");
    setFormPaymentMode("UPI");
    setFormLocation("");
    setCustomLocationMode(false);
    setFormRecipientEmployeeId("");
    setFormRecipientName("");
    setFormPeriodicBillId("");
    setEmployeeSearchQuery("");
    setIsEmployeeDropdownOpen(false);
    setFormRemarks("");
    setFormDate(new Date().toISOString().slice(0, 10));
    setFormFiles([]);
    setFilePreviews([]);
    setExistingPhotos([]);
  };

  // Handle incoming shared receipt from Web Share Target API (e.g. PhonePe / Google Pay / Paytm / Banking apps)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const search = window.location.search;
    if (!search) return;

    const params = new URLSearchParams(search);
    const sharedReceipt = params.get("sharedReceipt");
    const sharedText = params.get("share_text");
    const fromShare = params.get("from_share") === "true";

    if (fromShare || sharedReceipt || sharedText) {
      // Clean query params from URL without refreshing so back/refresh doesn't re-trigger
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete("from_share");
      cleanUrl.searchParams.delete("sharedReceipt");
      cleanUrl.searchParams.delete("share_text");
      window.history.replaceState({}, "", cleanUrl.toString());

      // Open the create modal with pre-cleared form
      resetForm();
      setCreateModalOpen(true);

      // Extract strictly relevant UTR number and Amount from shared payment app text (if provided)
      if (sharedText) {
        const cleanText = sharedText.trim();
        // Check for 12-digit UTR in shared text
        const utrMatch = cleanText.match(/\b\d{12}\b/);
        if (utrMatch) {
          setFormRemarks(`UTR: ${utrMatch[0]}`);
        }
        // Check for amount in shared text (e.g. Rs 500 or ₹500.00)
        const amtMatch = cleanText.match(/(?:Rs\.?|₹|INR)\s*([\d,]+(?:\.\d{1,2})?)/i);
        if (amtMatch) {
          const parsedAmt = amtMatch[1].replace(/,/g, "");
          if (Number(parsedAmt) > 0) {
            setFormAmount(parsedAmt);
          }
        }
        // Check for payee in shared text (e.g. "Paid ₹500 to Ramesh Kumar on..." or "Payment of ₹120 to Chai Point was successful")
        const payeeMatch = cleanText.match(
          /(?:Paid|Payment of)\s*(?:Rs\.?|₹|INR)?\s*[\d,.]*\s*to\s+([A-Za-z0-9\s&.'-]+?)(?:\s+(?:on|using|via|was|successful|at|with)\b|[,\.\n]|$)/i
        );
        if (payeeMatch && payeeMatch[1]) {
          const candidate = payeeMatch[1].trim();
          if (candidate.length >= 2 && candidate.length <= 40) {
            setFormRecipientName(candidate);
          }
        }
        setFormPaymentMode("UPI");
      }

      if (sharedReceipt) {
        const filenames = sharedReceipt.split(",").map((s) => s.trim()).filter(Boolean);
        if (filenames.length > 0) {
          setExistingPhotos(filenames);
          setAiScanStatus("Optimizing receipt & reading details with AI...");

          // If heavy mobile photo (> 1MB / > 2048px), compress via browser canvas to 2K lightweight JPEG before sending to Gemini
          (async () => {
            try {
              const firstFile = filenames[0];
              const res = await fetch(`/api/expenses/receipt-file/${encodeURIComponent(firstFile)}`);
              if (res.ok) {
                const blob = await res.blob();
                if (blob.size > 1024 * 1024) {
                  const compressed = await compressImageForOcr(blob, firstFile);
                  void scanReceiptFiles([compressed], filenames, sharedText ? { sharedText } : undefined);
                  return;
                }
              }
            } catch (err) {
              console.warn("[Share Target] Pre-OCR compression fetch failed, falling back to server file scan:", err);
            }
            void scanReceiptFiles([], filenames, sharedText ? { sharedText } : undefined);
          })();
        }
      } else if (sharedText) {
        setAiScanStatus("Payment details loaded. Please verify and submit.");
      }
    }
  }, []);

  const handleDeleteExpense = async (id: string) => {
    setDeletingId(id);
    setError("");
    try {
      await apiRequest(`/expenses/${id}`, {
        method: "DELETE",
      });
      setNotice("Expense record deleted successfully.");
      setDeleteConfirmItem(null);
      if (selectedRecord?.id === id) {
        setSelectedRecord(null);
      }
      await loadData();
      setTimeout(() => setNotice(""), 3500);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to delete expense record.",
      );
    } finally {
      setDeletingId(null);
    }
  };

  // Filtered lists for Approval tab
  const notApprovedList = expenses.filter((e) => e.status === "MARKED");
  const pendingList = expenses.filter((e) => e.status === "SUBMITTED" || e.status === "RESUBMITTED");

  if (user && !canAccessApp) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center bg-slate-50 p-6 text-center shadow-xl border-x border-slate-200">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 mb-4 shadow-sm">
          <AlertTriangle size={32} />
        </div>
        <h2 className="text-lg font-bold text-slate-900 mb-1.5">Access Denied</h2>
        <p className="text-xs text-slate-600 leading-relaxed mb-6">
          Your account does not have permission to access the Expense Entry app. Please contact your system administrator to assign you the required role or permission.
        </p>
        <Link
          href="/app"
          className="inline-flex items-center justify-center rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-slate-800 transition"
        >
          Return to RCX Apps
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col bg-slate-50 text-slate-900 shadow-xl border-x border-slate-200">
      {/* Top Mobile Bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-md">
        <div className="flex items-center gap-2.5">
          <Link
            href="/app"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition"
            title="Back to Apps"
          >
            <ArrowLeft size={16} />
          </Link>
          <div>
            <h1 className="text-base font-bold text-slate-900 tracking-tight flex items-center gap-1.5">
              Expense Entry
            </h1>
            <p className="text-[11px] text-slate-500 font-medium">
              {user?.displayName || "Field Staff"}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          title="Refresh"
        >
          <RefreshCw size={18} className={loading ? "animate-spin" : ""} />
        </button>
      </header>

      {/* Notice Banner */}
      {
        notice && (
          <div className="m-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-800 flex items-center gap-2 animate-in fade-in">
            <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
            {notice}
          </div>
        )
      }
      {
        error && (
          <div className="m-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800 flex items-center gap-2 animate-in fade-in">
            <AlertTriangle size={16} className="text-rose-600 shrink-0" />
            {error}
          </div>
        )
      }

      {/* Main Tab Content */}
      <main className="flex-1 overflow-y-auto pb-24">
        {/* TAB 1: RECENT EXPENSES */}
        {activeTab === "RECENT" && (
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
                  Recent Expenses
                </span>
                <span className="text-[10px] text-blue-600 font-semibold">
                  Last 48 Hours · Editable by you
                </span>
              </div>
              <span className="text-xs text-slate-400 font-medium">
                {recentExpenses.length} found
              </span>
            </div>

            {/* Search Input for Recent */}
            <div className="relative">
              <Search className="absolute left-3 top-2.5 text-slate-400" size={16} />
              <input
                type="text"
                placeholder="Search recent 48h expenses..."
                value={searchRecent}
                onChange={(e) => setSearchRecent(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-8 text-xs placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-500 shadow-2xs"
              />
              {searchRecent && (
                <button
                  type="button"
                  onClick={() => setSearchRecent("")}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {loading ? (
              <div className="py-12 text-center text-xs text-slate-400">Loading expenses...</div>
            ) : recentExpenses.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center bg-white space-y-2">
                <Receipt className="mx-auto h-8 w-8 text-slate-300" />
                <p className="text-sm font-semibold text-slate-700">No expenses in the last 48 hours</p>
                <p className="text-xs text-slate-400">
                  {searchRecent ? "No matches for your search." : "Tap the (+) button below to log a new expense."}
                </p>
              </div>
            ) : (
              recentExpenses.map((e) => (
                <div
                  key={e.id}
                  onClick={() => setSelectedRecord(e)}
                  className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs space-y-2 transition hover:border-blue-400 hover:shadow-md cursor-pointer active:scale-[0.99] group"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900 group-hover:text-blue-600 transition">
                          {e.particular}
                        </span>
                        {e.status === "APPROVED" && (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                            Approved
                          </span>
                        )}
                        {e.status === "MARKED" && (
                          <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800">
                            Marked Wrong
                          </span>
                        )}
                        {(e.status === "SUBMITTED" || e.status === "RESUBMITTED") && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                            Pending
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-500 block">
                        {displayDate(e.date)} · {e.categoryKey} · {e.paymentMode}
                      </span>
                    </div>

                    <div className="text-right">
                      <span className="text-base font-extrabold text-slate-900">
                        {formatCurrency(e.amount)}
                      </span>
                    </div>
                  </div>

                  {e.project && (
                    <div className="rounded-lg bg-blue-50/70 px-2.5 py-1 text-[11px] font-medium text-blue-800 flex items-center justify-between">
                      <span className="truncate">{e.project.name}</span>
                    </div>
                  )}

                  {e.status === "MARKED" && (
                    <div className="rounded-lg bg-rose-50 p-2 text-xs text-rose-700 border border-rose-200 flex items-start gap-1.5">
                      <AlertTriangle size={14} className="shrink-0 text-rose-600 mt-0.5" />
                      <div>
                        <span className="font-bold">Manager Note:</span> {e.markingReason}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-[11px]">
                    <span className="text-slate-400">
                      Logged {e.createdAt ? displayDate(e.createdAt) : displayDate(e.date)}
                    </span>
                    <div className="flex items-center gap-2">
                      {e.status !== "APPROVED" && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(ev) => {
                              ev.stopPropagation();
                              openEditModal(e);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 font-bold text-blue-700 hover:bg-blue-100 transition"
                          >
                            <Edit3 size={12} />
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === e.id}
                            onClick={(ev) => {
                              ev.stopPropagation();
                              setDeleteConfirmItem(e);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2 py-1 font-bold text-rose-700 hover:bg-rose-100 transition disabled:opacity-50 cursor-pointer"
                            title="Delete Expense"
                          >
                            <Trash2 size={12} />
                            {deletingId === e.id ? "..." : "Delete"}
                          </button>
                        </div>
                      )}
                      <span className="text-blue-600 font-semibold flex items-center gap-0.5">
                        Details <ChevronRight size={13} />
                      </span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 2: HISTORY */}
        {activeTab === "HISTORY" && (
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
                  Complete History
                </span>
                <span className="text-[10px] text-slate-400 font-medium">
                  Past Records · View Only
                </span>
              </div>
              <span className="text-xs text-slate-400 font-medium">{historyExpenses.length} records</span>
            </div>

            {/* Search Input for History */}
            <div className="relative">
              <Search className="absolute left-3 top-2.5 text-slate-400" size={16} />
              <input
                type="text"
                placeholder="Search all historical expenses..."
                value={searchHistory}
                onChange={(e) => {
                  setSearchHistory(e.target.value);
                  setHistoryPage(1);
                }}
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-8 text-xs placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-500 shadow-2xs"
              />
              {searchHistory && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchHistory("");
                    setHistoryPage(1);
                  }}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {paginatedHistoryExpenses.map((e) => (
              <div
                key={e.id}
                onClick={() => setSelectedRecord(e)}
                className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs space-y-2 transition hover:border-blue-400 hover:shadow-md cursor-pointer active:scale-[0.99] group"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500">{displayDate(e.date)}</span>
                  <span className="text-sm font-extrabold text-slate-900">
                    {formatCurrency(e.amount)}
                  </span>
                </div>
                <div className="text-sm font-bold text-slate-900 group-hover:text-blue-600 transition">
                  {e.particular}
                </div>
                <div className="flex items-center justify-between text-xs text-slate-500 pt-1 border-t border-slate-100">
                  <span>{e.categoryKey} · {e.paymentMode}</span>
                  <div className="flex items-center gap-1.5 font-semibold">
                    {e.status === "APPROVED" && (
                      <span className="text-emerald-700">Approved</span>
                    )}
                    {e.status === "MARKED" && (
                      <span className="text-rose-700">Marked Wrong</span>
                    )}
                    {(e.status === "SUBMITTED" || e.status === "RESUBMITTED") && (
                      <span className="text-amber-700">Pending</span>
                    )}
                    <ChevronRight size={14} className="text-slate-400 group-hover:text-blue-600 transition" />
                  </div>
                </div>
              </div>
            ))}

            {/* Pagination & Records Per Page */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-3 text-xs text-slate-500">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {historyExpenses.length > 0
                    ? `Showing ${(historyPage - 1) * historyPageSize + 1}–${Math.min(
                      historyPage * historyPageSize,
                      historyExpenses.length,
                    )} of ${historyExpenses.length}`
                    : "No records found"}
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-400">Per page:</span>
                  <select
                    value={historyPageSize}
                    onChange={(e) => {
                      setHistoryPageSize(Number(e.target.value));
                      setHistoryPage(1);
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
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  disabled={historyPage <= 1}
                  onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  Previous
                </button>
                <span className="font-medium text-slate-700 px-2">
                  Page {historyPage} of {Math.max(Math.ceil(historyExpenses.length / historyPageSize), 1)}
                </span>
                <button
                  type="button"
                  disabled={historyPage >= Math.ceil(historyExpenses.length / historyPageSize)}
                  onClick={() => setHistoryPage((p) => p + 1)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: APPROVAL QUEUE (Matching Screenshot 3) */}
        {activeTab === "APPROVAL" && (
          <div className="p-4 space-y-4">
            {/* Sub-tabs header */}
            <div className="grid grid-cols-2 gap-2 border-b border-slate-200 pb-3">
              <button
                type="button"
                onClick={() => setApprovalSubTab("NOT_APPROVED")}
                className={`rounded-xl py-2 text-xs font-bold transition flex items-center justify-center gap-1.5 ${approvalSubTab === "NOT_APPROVED"
                  ? "bg-rose-600 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
              >
                <AlertTriangle size={14} />
                Not Approved ({notApprovedList.length})
              </button>
              <button
                type="button"
                onClick={() => setApprovalSubTab("PENDING")}
                className={`rounded-xl py-2 text-xs font-bold transition flex items-center justify-center gap-1.5 ${approvalSubTab === "PENDING"
                  ? "bg-amber-600 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
              >
                <Clock size={14} />
                Pending ({pendingList.length})
              </button>
            </div>

            {/* Not Approved / Flagged Items */}
            {approvalSubTab === "NOT_APPROVED" && (
              <div className="space-y-3">
                {notApprovedList.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center bg-white space-y-1">
                    <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500" />
                    <p className="text-sm font-bold text-slate-800">All clear!</p>
                    <p className="text-xs text-slate-400">None of your expenses are currently marked wrong.</p>
                  </div>
                ) : (
                  notApprovedList.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => setSelectedRecord(item)}
                      className="rounded-2xl border-2 border-rose-200 bg-rose-50/40 p-4 space-y-3 shadow-2xs transition hover:border-rose-400 hover:shadow-md cursor-pointer group"
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <span className="text-sm font-bold text-slate-900 group-hover:text-rose-600 transition block">
                            {item.particular}
                          </span>
                          <span className="text-xs text-slate-500">
                            {displayDate(item.date)} · {item.categoryKey}
                          </span>
                        </div>
                        <span className="text-base font-black text-rose-700">
                          {formatCurrency(item.amount)}
                        </span>
                      </div>

                      <div className="rounded-xl border border-rose-300 bg-white p-3 text-xs space-y-1">
                        <span className="font-bold text-rose-800 block uppercase tracking-wider text-[10px]">
                          Reason for rejection / marking:
                        </span>
                        <p className="text-rose-900 font-medium">&ldquo;{item.markingReason}&rdquo;</p>
                      </div>

                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditModal(item);
                          }}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white hover:bg-black transition shadow-xs"
                        >
                          <Edit3 size={14} />
                          Edit & Re-Submit
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteConfirmItem(item);
                          }}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50 transition shadow-2xs"
                          title="Delete marked wrong record"
                        >
                          <Trash2 size={14} />
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedRecord(item);
                          }}
                          className="rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
                        >
                          Details
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Pending Approval Items */}
            {approvalSubTab === "PENDING" && (
              <div className="space-y-3">
                {pendingList.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center bg-white">
                    <p className="text-xs text-slate-400">No pending expenses under review.</p>
                  </div>
                ) : (
                  pendingList.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => setSelectedRecord(item)}
                      className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-2 shadow-2xs transition hover:border-blue-400 hover:shadow-md cursor-pointer group"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-slate-900 group-hover:text-blue-600 transition">
                          {item.particular}
                        </span>
                        <span className="font-bold text-slate-900">{formatCurrency(item.amount)}</span>
                      </div>
                      <div className="flex items-center justify-between text-xs text-slate-500 pt-1 border-t border-slate-100">
                        <span>{displayDate(item.date)} · {item.categoryKey}</span>
                        <span className="flex items-center gap-1 text-amber-600 font-semibold">
                          <Clock size={12} /> Awaiting Review
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: FUNDS RECEIVED (Matching Screenshot 4) */}
        {activeTab === "FUNDS" && (
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                My Funds Received
              </span>
              <span className="text-xs text-slate-400 font-medium">{funds.length} transfers</span>
            </div>

            {funds.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center bg-white">
                <Coins className="mx-auto h-8 w-8 text-slate-300 mb-2" />
                <p className="text-xs text-slate-400">No fund transfers recorded for your account.</p>
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs divide-y divide-slate-100">
                <div className="grid grid-cols-3 bg-slate-50 px-4 py-2.5 text-[11px] font-bold uppercase text-slate-500 tracking-wider">
                  <span>Date</span>
                  <span className="text-right">Amount</span>
                  <span className="text-right">Particular</span>
                </div>
                {funds.map((f) => (
                  <div
                    key={f.id}
                    onClick={() => f.rawExpense && setSelectedRecord(f.rawExpense)}
                    className="grid grid-cols-3 items-center px-4 py-3 text-xs transition hover:bg-blue-50/50 cursor-pointer group"
                  >
                    <span className="font-medium text-slate-800 truncate">{displayDate(f.date)}</span>
                    <span className="text-right font-extrabold text-emerald-600 truncate text-xs sm:text-sm">
                      {formatCurrency(f.amount)}
                    </span>
                    <span className="text-right text-slate-600 truncate flex items-center justify-end gap-1">
                      <span>{f.particular || "RCX Fund"}</span>
                      <ChevronRight size={12} className="text-slate-400 group-hover:text-blue-600" />
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}


        {/* TAB 5: BALANCE DASHBOARD (Matching Screenshot 5) */}
        {activeTab === "BALANCE" && (
          <div className="p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Imprest Balance Status
              </span>
            </div>

            {balance ? (
              <div className="rounded-3xl border border-slate-200 bg-white p-4 sm:p-6 shadow-xs space-y-5">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Fund Balance
                  </span>
                  <p
                    className={`mt-1 text-2xl sm:text-3xl font-black truncate ${balance.fundBalance < 0 ? "text-rose-600" : "text-emerald-600"
                      }`}
                  >
                    {formatCurrency(balance.fundBalance)}
                  </p>
                  <span className="text-xs text-slate-500 block mt-0.5">
                    {balance.fundBalance < 0
                      ? "Company owes you reimbursement"
                      : "Company funds currently in hand"}
                  </span>
                </div>

                <div className="space-y-3 border-t border-slate-100 pt-4 text-sm">
                  <div>
                    <span className="text-xs text-slate-400 block font-medium">Employee</span>
                    <p className="font-bold text-slate-900">
                      {balance.employeeName}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="min-w-0">
                      <span className="text-xs text-slate-400 block font-medium">Fund Received</span>
                      <p className="font-bold text-emerald-600 text-sm sm:text-base truncate">
                        {formatCurrency(balance.fundReceived)}
                      </p>
                    </div>

                    <div className="min-w-0">
                      <span className="text-xs text-slate-400 block font-medium">Fund Spent</span>
                      <p className="font-bold text-slate-900 text-sm sm:text-base truncate">
                        {formatCurrency(balance.fundSpent)}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100">
                    <div className="min-w-0">
                      <span className="text-[11px] text-slate-400 block font-medium truncate">Penalty Incurred</span>
                      <p className="font-bold text-rose-600 text-xs sm:text-sm truncate">
                        {formatCurrency(balance.penalty)}
                      </p>
                    </div>

                    <div className="min-w-0">
                      <span className="text-[11px] text-slate-400 block font-medium truncate">Penalty Paid</span>
                      <p className="font-bold text-emerald-600 text-xs sm:text-sm truncate">
                        {formatCurrency(balance.penaltyPaid || 0)}
                      </p>
                    </div>

                    <div className="min-w-0">
                      <span className="text-[11px] text-slate-400 block font-medium truncate">Penalty Due</span>
                      <p className="font-bold text-rose-700 text-xs sm:text-sm truncate">
                        {formatCurrency(balance.penaltyDue ?? Math.max(0, balance.penalty - (balance.penaltyPaid || 0)))}
                      </p>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100">
                    <span className="text-xs text-slate-400 block font-medium">Opening Balance</span>
                    <p className="font-bold text-slate-700 text-sm sm:text-base truncate">
                      {formatCurrency(balance.openingBalance)}
                    </p>
                  </div>

                  {balance.email && (
                    <div className="pt-2 border-t border-slate-100">
                      <span className="text-xs text-slate-400 block font-medium">Email</span>
                      <p className="font-medium text-slate-700 text-xs">{balance.email}</p>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center bg-white">
                <p className="text-xs text-slate-400">Loading balance card...</p>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Floating (+) Action Button (Matching Screenshot 2) */}
      <button
        type="button"
        onClick={() => {
          setError("");
          resetForm();
          setCreateModalOpen(true);
        }}
        className="fixed bottom-20 right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-blue-600 text-white shadow-xl hover:bg-blue-700 active:scale-95 transition"
        title="Add Expense"
      >
        <Plus size={28} />
      </button>

      {/* Bottom Mobile Navigation (Matching Screenshots 2-5) */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 mx-auto max-w-md border-t border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="grid grid-cols-5 py-2">
          <button
            type="button"
            onClick={() => setActiveTab("RECENT")}
            className={`flex flex-col items-center gap-1 text-[11px] font-semibold transition ${activeTab === "RECENT" ? "text-blue-600" : "text-slate-500 hover:text-slate-900"
              }`}
          >
            <CreditCard size={18} />
            <span>Recent</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("HISTORY")}
            className={`flex flex-col items-center gap-1 text-[11px] font-semibold transition ${activeTab === "HISTORY" ? "text-blue-600" : "text-slate-500 hover:text-slate-900"
              }`}
          >
            <HistoryIcon size={18} />
            <span>History</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("APPROVAL")}
            className={`relative flex flex-col items-center gap-1 text-[11px] font-semibold transition ${activeTab === "APPROVAL" ? "text-blue-600" : "text-slate-500 hover:text-slate-900"
              }`}
          >
            <AlertTriangle size={18} />
            <span>Approval</span>
            {notApprovedList.length > 0 && (
              <span className="absolute -top-1 right-3 flex h-4 w-4 items-center justify-center rounded-full bg-rose-600 text-[9px] font-bold text-white">
                {notApprovedList.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("FUNDS")}
            className={`flex flex-col items-center gap-1 text-[11px] font-semibold transition ${activeTab === "FUNDS" ? "text-blue-600" : "text-slate-500 hover:text-slate-900"
              }`}
          >
            <Coins size={18} />
            <span>Funds</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("BALANCE")}
            className={`flex flex-col items-center gap-1 text-[11px] font-semibold transition ${activeTab === "BALANCE" ? "text-blue-600" : "text-slate-500 hover:text-slate-900"
              }`}
          >
            <Wallet size={18} />
            <span>Balance</span>
          </button>
        </div>
      </nav>

      {/* DETAILED RECORD VIEW MODAL */}
      {
        selectedRecord && (() => {
          const isFund =
            activeTab === "FUNDS" ||
            selectedRecord.categoryKey === "Fund Transfer" ||
            Boolean(
              user?.employeeId &&
              selectedRecord.recipientEmployeeId === user.employeeId &&
              selectedRecord.paidByEmployeeId !== user.employeeId
            );

          return (
            <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-2xs p-0 sm:p-4 animate-in fade-in">
              <div className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-white p-5 sm:p-6 shadow-2xl max-h-[92vh] overflow-y-auto space-y-4">
                {/* Modal Header */}
                <div className="flex items-start justify-between border-b border-slate-100 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      {isFund ? (
                        <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold bg-emerald-100 text-emerald-800">
                          <Coins size={12} />
                          Fund Received
                        </span>
                      ) : (
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${selectedRecord.status === "APPROVED"
                            ? "bg-emerald-100 text-emerald-800"
                            : selectedRecord.status === "MARKED"
                              ? "bg-rose-100 text-rose-800"
                              : selectedRecord.status === "REJECTED"
                                ? "bg-red-100 text-red-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                        >
                          {selectedRecord.status === "APPROVED" && <CheckCircle2 size={12} />}
                          {selectedRecord.status === "MARKED" && <AlertTriangle size={12} />}
                          {selectedRecord.status === "SUBMITTED" && <Clock size={12} />}
                          {selectedRecord.status}
                        </span>
                      )}
                    </div>
                    <h2 className="text-lg font-bold text-slate-900 mt-1">
                      {selectedRecord.particular || (isFund ? "Company Fund Transfer" : "Expense")}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedRecord(null)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
                  >
                    <X size={20} />
                  </button>
                </div>

                {/* Financial Overview Card */}
                {isFund ? (
                  <div className="rounded-2xl bg-gradient-to-br from-emerald-950 to-slate-900 p-4 text-white shadow-md space-y-2">
                    <div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                        Fund Amount Received
                      </span>
                      <p className="text-2xl font-black text-emerald-400 mt-0.5">
                        {formatCurrency(selectedRecord.amount)}
                      </p>
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-300 pt-2 border-t border-slate-700">
                      <span className="flex items-center gap-1.5">
                        <Calendar size={13} className="text-slate-400" />
                        {displayDate(selectedRecord.date)}
                      </span>
                      <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 font-medium text-emerald-300">
                        Fund Inflow
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl bg-gradient-to-br from-slate-900 to-slate-800 p-4 text-white shadow-md space-y-2">
                    <div className="flex items-baseline justify-between">
                      <div>
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Expense Amount
                        </span>
                        <p className="text-2xl font-black text-emerald-400">
                          {formatCurrency(selectedRecord.amount)}
                        </p>
                      </div>
                      {selectedRecord.latePenalty > 0 && (
                        <div className="text-right">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-rose-300">
                            Late Penalty
                          </span>
                          <p className="text-sm font-bold text-rose-400">
                            -{formatCurrency(selectedRecord.latePenalty)}
                          </p>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-300 pt-2 border-t border-slate-700">
                      <span className="flex items-center gap-1.5">
                        <Calendar size={13} className="text-slate-400" />
                        {displayDate(selectedRecord.date)}
                      </span>
                      <span className="rounded-md bg-white/10 px-2 py-0.5 font-medium text-slate-200">
                        {selectedRecord.categoryKey}
                      </span>
                    </div>
                  </div>
                )}

                {/* Marking Reason Alert (only for expenses, not funds received) */}
                {!isFund && selectedRecord.markingReason && (
                  <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-4 space-y-2 text-xs">
                    <div className="flex items-center gap-1.5 font-bold text-rose-800">
                      <AlertTriangle size={15} />
                      <span>Flagged by Reviewer:</span>
                    </div>
                    <p className="font-semibold text-rose-950 bg-white/70 p-2.5 rounded-xl border border-rose-100">
                      &ldquo;{selectedRecord.markingReason}&rdquo;
                    </p>
                    {selectedRecord.markedBy && (
                      <p className="text-[11px] text-rose-600">
                        Marked by {selectedRecord.markedBy.displayName}
                      </p>
                    )}
                    {selectedRecord.status === "MARKED" && (
                      <button
                        type="button"
                        onClick={() => {
                          const item = selectedRecord;
                          setSelectedRecord(null);
                          openEditModal(item);
                        }}
                        className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 py-2.5 text-xs font-bold text-white hover:bg-rose-700 transition shadow-xs"
                      >
                        <Edit3 size={14} />
                        Edit & Re-Submit Now
                      </button>
                    )}
                  </div>
                )}

                {/* Details Grid */}
                {isFund ? (
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Transfer Details
                    </h3>
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <span className="text-slate-400 block font-medium">Transferred By</span>
                        <p className="font-semibold text-slate-800 mt-0.5">
                          {selectedRecord.paidByCompany
                            ? "RCX Light Co."
                            : selectedRecord.paidByEmployee?.name || "Company / Management"}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-400 block font-medium">Payment Mode</span>
                        <p className="font-semibold text-slate-800 mt-0.5">{selectedRecord.paymentMode || "Bank / UPI"}</p>
                      </div>
                      <div>
                        <span className="text-slate-400 block font-medium">Received By</span>
                        <p className="font-semibold text-slate-800 mt-0.5">
                          {selectedRecord.recipientEmployee?.name || user?.displayName || "You"}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-400 block font-medium">Date Transferred</span>
                        <p className="font-medium text-slate-700 mt-0.5">{displayDate(selectedRecord.date)}</p>
                      </div>
                      {selectedRecord.remarks && (
                        <div className="col-span-2">
                          <span className="text-slate-400 block font-medium">Remarks / Description</span>
                          <p className="font-normal text-slate-700 bg-white p-2.5 rounded-xl border border-slate-200 mt-1 whitespace-pre-wrap">
                            {selectedRecord.remarks}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Complete Record Details
                    </h3>
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <span className="text-slate-400 block font-medium">Payment Mode</span>
                        <p className="font-semibold text-slate-800 mt-0.5">{selectedRecord.paymentMode || "UPI"}</p>
                      </div>
                      <div>
                        <span className="text-slate-400 block font-medium">Location</span>
                        <p className="font-semibold text-slate-800 mt-0.5">{selectedRecord.location || "—"}</p>
                      </div>
                      {selectedRecord.transactionCharge && Number(selectedRecord.transactionCharge) > 0 ? (
                        <div>
                          <span className="text-slate-400 block font-medium">Txn Charge</span>
                          <p className="font-semibold text-slate-800 mt-0.5">{formatCurrency(Number(selectedRecord.transactionCharge))}</p>
                        </div>
                      ) : null}
                      <div>
                        <span className="text-slate-400 block font-medium">Paid By</span>
                        <p className="font-semibold text-slate-800 mt-0.5">
                          {selectedRecord.paidByCompany
                            ? "RCX Light Co."
                            : selectedRecord.paidByEmployee?.name || "Staff"}
                        </p>
                      </div>
                      {Boolean(selectedRecord.recipientEmployee || selectedRecord.recipientName) && (
                        <div>
                          <span className="text-slate-400 block font-medium">Recipient</span>
                          <p className="font-semibold text-slate-800 mt-0.5">
                            {selectedRecord.recipientEmployee?.name || selectedRecord.recipientName || "—"}
                          </p>
                        </div>
                      )}
                      {Boolean(selectedRecord.project) && (
                        <div className="col-span-2">
                          <span className="text-slate-400 block font-medium">Project Allocation</span>
                          <p className="font-semibold text-slate-800 mt-0.5">
                            {selectedRecord.project?.name}
                          </p>
                        </div>
                      )}
                      {Boolean(selectedRecord.periodicBill) && (
                        <div className="col-span-2 rounded-xl bg-blue-50/80 p-2.5 border border-blue-200 flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <CalendarClock size={16} className="text-blue-600 shrink-0" />
                            <div>
                              <span className="text-[10px] font-bold uppercase tracking-wider text-blue-800 block">
                                Linked Periodic Bill
                              </span>
                              <span className="font-semibold text-slate-800 text-xs">
                                #{selectedRecord.periodicBill?.billNumber} {selectedRecord.periodicBill?.name}
                              </span>
                            </div>
                          </div>
                          <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                            {selectedRecord.periodicBill?.categoryKey}
                          </span>
                        </div>
                      )}
                      {selectedRecord.remarks && (
                        <div className="col-span-2">
                          <span className="text-slate-400 block font-medium">Remarks / Description</span>
                          <p className="font-normal text-slate-700 bg-white p-2.5 rounded-xl border border-slate-200 mt-1 whitespace-pre-wrap">
                            {selectedRecord.remarks}
                          </p>
                        </div>
                      )}
                      {selectedRecord.approvedBy && (
                        <div>
                          <span className="text-slate-400 block font-medium">Approved By</span>
                          <p className="font-semibold text-emerald-700 mt-0.5">
                            {selectedRecord.approvedBy.displayName}
                          </p>
                        </div>
                      )}
                      {selectedRecord.approvedAt && (
                        <div>
                          <span className="text-slate-400 block font-medium">Approved At</span>
                          <p className="font-semibold text-slate-700 mt-0.5">
                            {displayDate(selectedRecord.approvedAt)}
                          </p>
                        </div>
                      )}
                      <div>
                        <span className="text-slate-400 block font-medium">Recorded On</span>
                        <p className="font-medium text-slate-600 mt-0.5">
                          {selectedRecord.createdAt ? displayDate(selectedRecord.createdAt) : displayDate(selectedRecord.date)}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Receipt & Voucher Photo Preview Gallery */}
                {(selectedRecord.invoicePhotoKey || selectedRecord.paymentReceiptKey || !isFund) && (
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
                      {isFund ? "Transfer Receipt / Voucher" : "Receipt & Invoice Photos"}
                    </span>
                    {(() => {
                      const allKeys = [
                        ...(selectedRecord.invoicePhotoKey ? selectedRecord.invoicePhotoKey.split(",") : []),
                        ...(selectedRecord.paymentReceiptKey ? selectedRecord.paymentReceiptKey.split(",") : []),
                        ...(selectedRecord.productPhotoKey ? selectedRecord.productPhotoKey.split(",") : []),
                      ].map((s) => s.trim()).filter(Boolean);

                      if (allKeys.length === 0) {
                        return (
                          <div className="py-4 text-center rounded-xl bg-slate-50 border border-dashed border-slate-200">
                            <Receipt className="mx-auto h-6 w-6 text-slate-300 mb-1" />
                            <p className="text-xs text-slate-400">No receipt photo attached to this expense.</p>
                          </div>
                        );
                      }

                      return (
                        <div className="space-y-2">
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                            {allKeys.map((key, idx) => {
                              const cleanKey = key.split(/[\/\\]/).pop() || key;
                              const imgUrl = key.startsWith("http") ? key : `/api/expenses/receipt-file/${encodeURIComponent(cleanKey)}`;
                              return (
                                <div
                                  key={key + idx}
                                  className="relative group overflow-hidden rounded-xl border border-slate-200 bg-slate-50 aspect-square flex items-center justify-center"
                                >
                                  <img
                                    src={imgUrl}
                                    alt={`Receipt ${idx + 1}`}
                                    className="object-cover h-full w-full cursor-pointer hover:opacity-95 transition"
                                    onClick={() => setZoomedImage(imgUrl)}
                                    onError={(ev) => {
                                      (ev.target as HTMLElement).style.display = "none";
                                    }}
                                  />
                                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-1.5 flex items-center justify-between opacity-90">
                                    <span className="text-[10px] text-white font-semibold">
                                      #{idx + 1}
                                    </span>
                                    <div className="flex gap-1">
                                      <button
                                        type="button"
                                        onClick={() => setZoomedImage(imgUrl)}
                                        className="rounded bg-black/60 p-1 text-white hover:bg-black transition"
                                        title="Zoom"
                                      >
                                        <ZoomIn size={12} />
                                      </button>
                                      <a
                                        href={imgUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="rounded bg-black/60 p-1 text-white hover:bg-black transition"
                                        title="Open Full Image"
                                      >
                                        <ExternalLink size={12} />
                                      </a>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                          <span className="text-[10px] text-slate-400 block text-right font-medium">
                            {allKeys.length} photo{allKeys.length > 1 ? "s" : ""} attached · Tap to zoom
                          </span>
                        </div>
                      );
                    })()}
                  </div>
                )}

                {/* Review / Audit Timeline (only for expenses, not funds received) */}
                {!isFund && selectedRecord.logs && selectedRecord.logs.length > 0 && (
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
                      Activity & Review History
                    </span>
                    <div className="space-y-2 text-xs">
                      {selectedRecord.logs.map((log) => (
                        <div
                          key={log.id}
                          className="rounded-xl border border-slate-100 bg-slate-50 p-2.5 space-y-1"
                        >
                          <div className="flex items-center justify-between font-semibold text-slate-800">
                            <span className="font-bold text-blue-700">{log.action}</span>
                            <span className="text-[10px] text-slate-400">{displayDate(log.createdAt)}</span>
                          </div>
                          <p className="text-slate-600">By {log.actorName || "Staff"}</p>
                          {log.reason && (
                            <p className="font-medium text-rose-700 bg-rose-50/50 p-1.5 rounded-lg border border-rose-100">
                              {log.reason}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Action Buttons: Only editable if within 48h OR status === 'MARKED' */}
                {!isFund && selectedRecord.status !== "APPROVED" && (isWithin48h(selectedRecord) || selectedRecord.status === "MARKED") ? (
                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        const item = selectedRecord;
                        setSelectedRecord(null);
                        openEditModal(item);
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 py-2.5 text-xs font-bold text-white hover:bg-blue-700 transition shadow-xs"
                    >
                      <Edit3 size={14} />
                      {selectedRecord.status === "MARKED" ? "Edit & Re-Submit" : "Edit Expense"}
                    </button>

                    {(isWithin48h(selectedRecord) || selectedRecord.status === "MARKED") && (
                      <button
                        type="button"
                        disabled={deletingId === selectedRecord.id}
                        onClick={() => setDeleteConfirmItem(selectedRecord)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700 hover:bg-rose-100 transition shadow-2xs disabled:opacity-50"
                      >
                        <Trash2 size={14} />
                        Delete
                      </button>
                    )}
                  </div>
                ) : !isFund && selectedRecord.status !== "APPROVED" ? (
                  <div className="pt-2 text-center text-[11px] text-slate-400 font-medium border-t border-slate-100">
                    Historical Record · Locked (Edits and deletes are only permitted within 48h of entry)
                  </div>
                ) : null}

                {/* Close Button */}
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setSelectedRecord(null)}
                    className="w-full rounded-xl bg-slate-100 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-200 transition"
                  >
                    Close View
                  </button>
                </div>
              </div>
            </div>
          );
        })()
      }

      {/* FULLSCREEN IMAGE ZOOM MODAL */}
      {
        zoomedImage && (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm animate-in fade-in cursor-pointer"
            onClick={() => setZoomedImage(null)}
          >
            <div className="relative max-h-full max-w-full" onClick={(e) => e.stopPropagation()}>
              <img
                src={zoomedImage}
                alt="Enlarged Receipt"
                className="max-h-[90vh] max-w-[95vw] rounded-2xl object-contain shadow-2xl"
              />
              <button
                type="button"
                onClick={() => setZoomedImage(null)}
                className="absolute -top-3 -right-3 rounded-full bg-white p-2 text-slate-900 shadow-xl hover:bg-slate-200 transition"
              >
                <X size={20} />
              </button>
            </div>
          </div>
        )
      }

      {/* CREATE EXPENSE MODAL */}
      {
        createModalOpen && (
          <div onClick={(e) => { if (e.target === e.currentTarget) { setCreateModalOpen(false); resetForm(); } }} className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-2xs p-0 sm:p-4 animate-in fade-in">
            <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto overflow-x-hidden space-y-4 min-w-0">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-base font-bold text-slate-900">Record New Expense</h2>
                <button
                  type="button"
                  onClick={() => { setCreateModalOpen(false); resetForm(); }}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleCreateSubmit} className="space-y-3.5 w-full min-w-0">
                {modalError && (
                  <div className="flex items-center gap-2 rounded-xl bg-rose-50 p-3 text-xs font-semibold text-rose-800 border border-rose-200 animate-in fade-in">
                    <AlertTriangle size={16} className="text-rose-600 shrink-0" />
                    <span>{modalError}</span>
                  </div>
                )}
                {/* Upload Section (Shifted to Top) */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-800">
                      Upload
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <label
                      className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-white p-2.5 text-xs font-semibold text-slate-700 hover:border-blue-500 hover:bg-blue-50/40 transition text-center ${isAiScanning ? "opacity-50 pointer-events-none" : ""
                        }`}
                    >
                      <Camera size={16} className="text-blue-600 shrink-0" />
                      <span>Upload Photos</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={isAiScanning}
                        onChange={handleFilesChange}
                        className="hidden"
                      />
                    </label>
                    <label
                      className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-white p-2.5 text-xs font-semibold text-slate-700 hover:border-blue-500 hover:bg-blue-50/40 transition text-center ${isAiScanning ? "opacity-50 pointer-events-none" : ""
                        }`}
                    >
                      <FileText size={16} className="text-blue-600 shrink-0" />
                      <span>Upload Document</span>
                      <input
                        type="file"
                        accept="application/pdf,.pdf"
                        multiple
                        disabled={isAiScanning}
                        onChange={handleFilesChange}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <p className="text-[11px] text-slate-500 font-medium">
                    Upload receipt, invoice, or document (PNG, JPG, PDF up to 15MB).
                  </p>

                  {/* Previews */}
                  {(existingPhotos.length > 0 || filePreviews.length > 0) && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {existingPhotos.map((key) => {
                        const cleanKey = key.split(/[\/\\]/).pop() || key;
                        const isPdf = cleanKey.toLowerCase().endsWith(".pdf");
                        const url = key.startsWith("http") ? key : `/api/expenses/receipt-file/${encodeURIComponent(cleanKey)}`;
                        return (
                          <div key={key} className="relative h-16 w-16 rounded-lg border border-slate-200 overflow-hidden group bg-slate-100 flex items-center justify-center">
                            {isPdf ? (
                              <a
                                href={url}
                                target="_blank"
                                rel="noreferrer"
                                className="flex flex-col items-center justify-center p-1 text-center w-full h-full hover:bg-slate-200 transition"
                                title="Open PDF document"
                              >
                                <FileText size={20} className="text-rose-600 mb-0.5" />
                                <span className="text-[9px] font-bold text-slate-700 truncate max-w-full px-1">PDF</span>
                              </a>
                            ) : (
                              <img src={url} alt="Receipt" className="h-full w-full object-cover" />
                            )}
                            <button
                              type="button"
                              onClick={() => removeExistingPhoto(key)}
                              disabled={isAiScanning}
                              className="absolute top-1 right-1 rounded-full bg-black/70 p-0.5 text-white hover:bg-rose-600 transition"
                              title="Remove photo"
                            >
                              <X size={12} />
                            </button>
                          </div>
                        );
                      })}
                      {formFiles.map((file, idx) => {
                        const url = filePreviews[idx];
                        const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
                        return (
                          <div key={idx} className="relative h-16 w-16 rounded-lg border border-blue-300 overflow-hidden group bg-slate-100 flex items-center justify-center">
                            {isPdf ? (
                              <a
                                href={url}
                                target="_blank"
                                rel="noreferrer"
                                className="flex flex-col items-center justify-center p-1 text-center w-full h-full hover:bg-slate-200 transition"
                                title={`Open ${file.name}`}
                              >
                                <FileText size={20} className="text-rose-600 mb-0.5" />
                                <span className="text-[9px] font-bold text-slate-700 truncate max-w-full px-1">PDF</span>
                              </a>
                            ) : (
                              <img src={url} alt="New upload" className="h-full w-full object-cover" />
                            )}
                            <button
                              type="button"
                              onClick={() => removeNewFile(idx)}
                              disabled={isAiScanning}
                              className="absolute top-1 right-1 rounded-full bg-black/70 p-0.5 text-white hover:bg-rose-600 transition"
                              title="Remove photo"
                            >
                              <X size={12} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Single Action / Status Slot (Only one at a time during scan) */}
                  {isAiScanning ? (
                    <div className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-blue-200 bg-blue-50 text-blue-800 text-xs font-semibold animate-pulse">
                      <Sparkles size={14} className="animate-spin text-blue-600 shrink-0" />
                      <span>Reading receipt & auto-filling details...</span>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {(formFiles.length > 0 || existingPhotos.length > 0) && (
                        <button
                          type="button"
                          onClick={handleFetchDataFromUploads}
                          className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 text-xs font-semibold transition cursor-pointer"
                        >
                          <Sparkles size={14} className="text-blue-600 shrink-0" />
                          <span>Fetch Details from Uploaded Files</span>
                        </button>
                      )}
                      {aiScanStatus && (
                        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 animate-in fade-in">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Sparkles size={14} className="text-emerald-600 shrink-0" />
                            <span className="truncate">{aiScanStatus}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setAiScanStatus(null)}
                            className="text-emerald-600 hover:text-emerald-900 ml-2 cursor-pointer"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Form fields (Disabled while auto-filling) */}
                <fieldset disabled={isAiScanning} className={`w-full min-w-0 border-0 p-0 m-0 space-y-3.5 transition ${isAiScanning ? "opacity-50 pointer-events-none select-none" : ""}`}>
                  <div>
                    <label className={labelClass}>Particular / Expense Detail *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Hotel Stay, 1mm wire, Fooding"
                      value={formParticular}
                      onChange={(e) => setFormParticular(e.target.value)}
                      className={inputClass}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={labelClass}>Amount (₹) *</label>
                      <input
                        type="number"
                        required
                        step="0.01"
                        min="0.01"
                        placeholder="0.00"
                        value={formAmount}
                        onChange={(e) => setFormAmount(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Txn Charge (₹) (Optional)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0.00 (optional fee)"
                        value={formTransactionCharge}
                        onChange={(e) => setFormTransactionCharge(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={labelClass}>Date *</label>
                      <input
                        type="date"
                        required
                        value={formDate}
                        onChange={(e) => setFormDate(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <SearchablePicker
                        label="Payment Mode"
                        required
                        allowCustom={false}
                        value={formPaymentMode}
                        placeholder="Select payment mode..."
                        searchPlaceholder="Search payment mode..."
                        itemTypeLabel="Payment Mode"
                        icon={CreditCard}
                        options={paymentModeOptions}
                        onSelect={({ label }) => setFormPaymentMode(label)}
                      />
                    </div>
                  </div>

                  <SearchablePicker
                    label="Category"
                    required
                    allowCustom={false}
                    value={formCategory}
                    placeholder="Select category..."
                    searchPlaceholder="Search category..."
                    itemTypeLabel="Category"
                    icon={Tag}
                    options={categoryOptions}
                    onSelect={({ label }) => {
                      setFormCategory(label);
                      if (label === "Fund Transfer" || label === "Salary") {
                        if (!formRecipientEmployeeId && !isCompanyRecipient(formRecipientName)) {
                          setFormRecipientName("");
                          setFormRecipientEmployeeId("");
                        }
                        setFormPeriodicBillId("");
                      }
                    }}
                  />

                  {/* PERIODIC BILL SELECTOR (When category relates to bills) */}
                  {(formCategory === "Rent" ||
                    formCategory === "Electricity" ||
                    formCategory === "Internet & Mobile Recharge" ||
                    formCategory === "IT" ||
                    formCategory === "Periodic Bills") && (
                      <div className="space-y-1.5 rounded-2xl border border-blue-100 bg-blue-50/40 p-3 animate-in fade-in">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-blue-900 block flex items-center gap-1.5">
                          <CalendarClock size={13} className="text-blue-600" />
                          Linked Periodic Bill ({formCategory})
                        </label>
                        <SearchablePeriodicBillDropdown
                          bills={periodicBillsList}
                          value={formPeriodicBillId}
                          categoryFilter={formCategory === "Periodic Bills" ? undefined : formCategory}
                          placeholder={`Select ${formCategory} Periodic Bill...`}
                          onChange={(billId, bill) => {
                            setFormPeriodicBillId(billId);
                            if (bill) {
                              if (!formRecipientName || formRecipientName.trim() === "") {
                                if (bill.vendorPayee) setFormRecipientName(bill.vendorPayee);
                              }
                              if (!formParticular || formParticular.trim() === "") {
                                setFormParticular(`${bill.name} - Payment`);
                              }
                              if (!formAmount || Number(formAmount) === 0) {
                                if (bill.monthlyAmount > 0) setFormAmount(String(bill.monthlyAmount));
                              }
                              if (bill.location && (!formLocation || formLocation.trim() === "")) {
                                setFormLocation(bill.location);
                              }
                            }
                          }}
                        />
                        <span className="text-[10px] text-blue-700/80 font-medium block">
                          Disbursements will automatically link to and derive this bill's financial ledger.
                        </span>
                      </div>
                    )}

                  {/* PAID TO SEARCHABLE PICKER */}
                  <SearchablePicker
                    label={
                      formCategory === "Fund Transfer"
                        ? "Paid To (Fund Transfer - Employee / Company)"
                        : formCategory === "Salary"
                          ? "Paid To (Salary - Employee)"
                          : formCategory === "Wages"
                            ? "Paid To (Wages)"
                            : `Paid To / Vendor (${formCategory})`
                    }
                    required
                    allowCustom={formCategory !== "Fund Transfer" && formCategory !== "Salary"}
                    value={formRecipientName}
                    placeholder={
                      formCategory === "Fund Transfer"
                        ? "Select employee or RCX00000 Company..."
                        : formCategory === "Salary"
                          ? "Select employee..."
                          : formCategory === "Wages"
                            ? "Select employee, previous wage receiver, or type new..."
                            : categoryPreviousPayees.length > 0
                              ? `Select previous ${formCategory} payee or type new...`
                              : `Type new ${formCategory} payee...`
                    }
                    searchPlaceholder={
                      formCategory === "Fund Transfer"
                        ? "Search employee name, code, or RCX00000..."
                        : formCategory === "Salary"
                          ? "Search employee name or code..."
                          : formCategory === "Wages"
                            ? "Search previous wage receivers, employees, or type new..."
                            : categoryPreviousPayees.length > 0
                              ? `Search previous ${formCategory} payees or type new...`
                              : `Type new ${formCategory} payee...`
                    }
                    itemTypeLabel={
                      formCategory === "Fund Transfer"
                        ? "Recipient"
                        : formCategory === "Salary"
                          ? "Employee"
                          : formCategory === "Wages"
                            ? "Wage Receiver"
                            : "Payee"
                    }
                    icon={User}
                    hasError={Boolean(modalError && (modalError.includes("Paid To") || modalError.includes("recipient")))}
                    options={availablePaidToOptions}
                    helpText={
                      formCategory === "Fund Transfer"
                        ? "Select a company employee or RCX LIGHT PVT. LTD. (RCX00000)."
                        : formCategory === "Salary"
                          ? "Only company employees allowed for Salary."
                          : formCategory === "Wages"
                            ? "Select from previous wage receivers, company employees, or add a custom worker."
                            : categoryPreviousPayees.length > 0
                              ? `Showing previous ${formCategory} payees entered by you under this category. You can also type to add a new payee.`
                              : `No previous payees under ${formCategory} yet. Type any name to add a new payee.`
                    }
                    onSelect={({ label, employeeId }) => {
                      setFormRecipientName(label);
                      setFormRecipientEmployeeId(employeeId || "");
                    }}
                  />

                  <SearchablePicker
                    label="Project (Optional)"
                    allowCustom={false}
                    value={selectedProjectLabel}
                    placeholder="No Project (General Company/Site Expense)"
                    searchPlaceholder="Search project name or ID..."
                    itemTypeLabel="Project"
                    icon={Building}
                    options={projectOptions}
                    onSelect={({ id }) => {
                      const projId = id || "";
                      setFormProject(projId);
                      const chosen = projects.find((p) => p.id === projId);
                      if (chosen?.location && (!formLocation || formLocation.trim() === "")) {
                        setFormLocation(chosen.location);
                      }
                    }}
                  />

                  {/* LOCATION SEARCHABLE PICKER */}
                  <SearchablePicker
                    label={
                      !formProject ? "Location" : "Location (Optional)"
                    }
                    required={!formProject}
                    allowCustom={false}
                    value={formLocation}
                    placeholder={
                      formProject
                        ? "Select Expense Location (Optional)..."
                        : "Select Expense Location * (Required without project)..."
                    }
                    searchPlaceholder="Search configured Expense Locations..."
                    itemTypeLabel="Location"
                    icon={MapPin}
                    hasError={Boolean(modalError && modalError.includes("Location"))}
                    options={availableLocationOptions}
                    helpText={
                      formProject
                        ? "Referenced from configured Expense Locations or selected project site."
                        : "Referenced from configured Expense Locations. Required when no project is selected."
                    }
                    onSelect={({ label }) => {
                      setFormLocation(label);
                    }}
                  />

                  <div>
                    <label className={labelClass}>Remarks / Description</label>
                    <input
                      type="text"
                      placeholder="e.g. 2 days room rent, lunch for 4 staff"
                      value={formRemarks}
                      onChange={(e) => setFormRemarks(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                </fieldset>

                {modalError && (
                  <div className="flex items-center gap-2 rounded-xl bg-rose-50 p-3 text-xs font-semibold text-rose-800 border border-rose-200 animate-in fade-in">
                    <AlertTriangle size={16} className="text-rose-600 shrink-0" />
                    <span>{modalError}</span>
                  </div>
                )}

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={submitting || isAiScanning}
                    className="w-full rounded-xl bg-blue-600 py-3 text-sm font-bold text-white shadow-md hover:bg-blue-700 transition disabled:opacity-50 cursor-pointer"
                  >
                    {submitting ? "Uploading & Saving..." : isAiScanning ? "Reading Receipt..." : "Submit Expense"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )
      }

      {/* EDIT / RESUBMIT MODAL */}
      {
        editingItem && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-2xs p-0 sm:p-4 animate-in fade-in">
            <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto overflow-x-hidden space-y-4 min-w-0">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Edit & Re-Submit Expense</h2>
                  <span className="text-xs text-rose-600 font-medium">Flagged by Manager</span>
                </div>
                <button
                  type="button"
                  onClick={() => { setEditingItem(null); setAiScanStatus(null); setIsAiScanning(false); }}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X size={18} />
                </button>
              </div>

              {editingItem.markingReason && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                  <span className="font-bold">Manager Reason: </span>
                  {editingItem.markingReason}
                </div>
              )}

              <form onSubmit={handleResubmit} className="space-y-3.5 w-full min-w-0">
                {modalError && (
                  <div className="flex items-center gap-2 rounded-xl bg-rose-50 p-3 text-xs font-semibold text-rose-800 border border-rose-200 animate-in fade-in">
                    <AlertTriangle size={16} className="text-rose-600 shrink-0" />
                    <span>{modalError}</span>
                  </div>
                )}
                {/* Upload Section (Shifted to Top) */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-800">
                      Upload
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <label
                      className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-white p-2.5 text-xs font-semibold text-slate-700 hover:border-blue-500 hover:bg-blue-50/40 transition text-center ${isAiScanning ? "opacity-50 pointer-events-none" : ""
                        }`}
                    >
                      <Camera size={16} className="text-blue-600 shrink-0" />
                      <span>Upload Photos</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={isAiScanning}
                        onChange={handleFilesChange}
                        className="hidden"
                      />
                    </label>
                    <label
                      className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-white p-2.5 text-xs font-semibold text-slate-700 hover:border-blue-500 hover:bg-blue-50/40 transition text-center ${isAiScanning ? "opacity-50 pointer-events-none" : ""
                        }`}
                    >
                      <FileText size={16} className="text-blue-600 shrink-0" />
                      <span>Upload Document</span>
                      <input
                        type="file"
                        accept="application/pdf,.pdf"
                        multiple
                        disabled={isAiScanning}
                        onChange={handleFilesChange}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <p className="text-[11px] text-slate-500 font-medium">
                    Upload receipt, invoice, or document (PNG, JPG, PDF up to 15MB).
                  </p>

                  {/* Previews */}
                  {(existingPhotos.length > 0 || filePreviews.length > 0) && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {existingPhotos.map((key) => {
                        const cleanKey = key.split(/[\/\\]/).pop() || key;
                        const isPdf = cleanKey.toLowerCase().endsWith(".pdf");
                        const url = key.startsWith("http") ? key : `/api/expenses/receipt-file/${encodeURIComponent(cleanKey)}`;
                        return (
                          <div key={key} className="relative h-16 w-16 rounded-lg border border-slate-200 overflow-hidden group bg-slate-100 flex items-center justify-center">
                            {isPdf ? (
                              <a
                                href={url}
                                target="_blank"
                                rel="noreferrer"
                                className="flex flex-col items-center justify-center p-1 text-center w-full h-full hover:bg-slate-200 transition"
                                title="Open PDF document"
                              >
                                <FileText size={20} className="text-rose-600 mb-0.5" />
                                <span className="text-[9px] font-bold text-slate-700 truncate max-w-full px-1">PDF</span>
                              </a>
                            ) : (
                              <img src={url} alt="Receipt" className="h-full w-full object-cover" />
                            )}
                            <button
                              type="button"
                              onClick={() => removeExistingPhoto(key)}
                              disabled={isAiScanning}
                              className="absolute top-1 right-1 rounded-full bg-black/70 p-0.5 text-white hover:bg-rose-600 transition"
                              title="Remove photo"
                            >
                              <X size={12} />
                            </button>
                          </div>
                        );
                      })}
                      {formFiles.map((file, idx) => {
                        const url = filePreviews[idx];
                        const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
                        return (
                          <div key={idx} className="relative h-16 w-16 rounded-lg border border-blue-300 overflow-hidden group bg-slate-100 flex items-center justify-center">
                            {isPdf ? (
                              <a
                                href={url}
                                target="_blank"
                                rel="noreferrer"
                                className="flex flex-col items-center justify-center p-1 text-center w-full h-full hover:bg-slate-200 transition"
                                title={`Open ${file.name}`}
                              >
                                <FileText size={20} className="text-rose-600 mb-0.5" />
                                <span className="text-[9px] font-bold text-slate-700 truncate max-w-full px-1">PDF</span>
                              </a>
                            ) : (
                              <img src={url} alt="New upload" className="h-full w-full object-cover" />
                            )}
                            <button
                              type="button"
                              onClick={() => removeNewFile(idx)}
                              disabled={isAiScanning}
                              className="absolute top-1 right-1 rounded-full bg-black/70 p-0.5 text-white hover:bg-rose-600 transition"
                              title="Remove photo"
                            >
                              <X size={12} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Single Action / Status Slot (Only one at a time during scan) */}
                  {isAiScanning ? (
                    <div className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-blue-200 bg-blue-50 text-blue-800 text-xs font-semibold animate-pulse">
                      <Sparkles size={14} className="animate-spin text-blue-600 shrink-0" />
                      <span>Reading receipt & auto-filling details...</span>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {(formFiles.length > 0 || existingPhotos.length > 0) && (
                        <button
                          type="button"
                          onClick={handleFetchDataFromUploads}
                          className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 text-xs font-semibold transition cursor-pointer"
                        >
                          <Sparkles size={14} className="text-blue-600 shrink-0" />
                          <span>Fetch Details from Uploaded Files</span>
                        </button>
                      )}
                      {aiScanStatus && (
                        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 animate-in fade-in">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Sparkles size={14} className="text-emerald-600 shrink-0" />
                            <span className="truncate">{aiScanStatus}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setAiScanStatus(null)}
                            className="text-emerald-600 hover:text-emerald-900 ml-2 cursor-pointer"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Form fields (Disabled while auto-filling) */}
                <fieldset disabled={isAiScanning} className={`w-full min-w-0 border-0 p-0 m-0 space-y-3.5 transition ${isAiScanning ? "opacity-50 pointer-events-none select-none" : ""}`}>
                  <div>
                    <label className={labelClass}>Particular / Expense Detail *</label>
                    <input
                      type="text"
                      required
                      value={formParticular}
                      onChange={(e) => setFormParticular(e.target.value)}
                      className={inputClass}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={labelClass}>Amount (₹) *</label>
                      <input
                        type="number"
                        required
                        step="0.01"
                        min="0.01"
                        placeholder="0.00"
                        value={formAmount}
                        onChange={(e) => setFormAmount(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Txn Charge (₹) (Optional)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0.00 (optional fee)"
                        value={formTransactionCharge}
                        onChange={(e) => setFormTransactionCharge(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={labelClass}>Date *</label>
                      <input
                        type="date"
                        required
                        value={formDate}
                        onChange={(e) => setFormDate(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <SearchablePicker
                        label="Payment Mode"
                        required
                        allowCustom={false}
                        value={formPaymentMode}
                        placeholder="Select payment mode..."
                        searchPlaceholder="Search payment mode..."
                        itemTypeLabel="Payment Mode"
                        icon={CreditCard}
                        options={paymentModeOptions}
                        onSelect={({ label }) => setFormPaymentMode(label)}
                      />
                    </div>
                  </div>

                  <SearchablePicker
                    label="Category"
                    required
                    allowCustom={false}
                    value={formCategory}
                    placeholder="Select category..."
                    searchPlaceholder="Search category..."
                    itemTypeLabel="Category"
                    icon={Tag}
                    options={categoryOptions}
                    onSelect={({ label }) => {
                      setFormCategory(label);
                      if (label === "Fund Transfer" || label === "Salary") {
                        if (!formRecipientEmployeeId) {
                          setFormRecipientName("");
                          setFormRecipientEmployeeId("");
                        }
                      }
                    }}
                  />

                  {/* PERIODIC BILL SELECTOR (When category relates to bills) */}
                  {(formCategory === "Rent" ||
                    formCategory === "Electricity" ||
                    formCategory === "Internet & Mobile Recharge" ||
                    formCategory === "IT" ||
                    formCategory === "Periodic Bills") && (
                      <div className="space-y-1.5 rounded-2xl border border-blue-100 bg-blue-50/40 p-3 animate-in fade-in">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-blue-900 block flex items-center gap-1.5">
                          <CalendarClock size={13} className="text-blue-600" />
                          Linked Periodic Bill ({formCategory})
                        </label>
                        <SearchablePeriodicBillDropdown
                          bills={periodicBillsList}
                          value={formPeriodicBillId}
                          categoryFilter={formCategory === "Periodic Bills" ? undefined : formCategory}
                          placeholder={`Select ${formCategory} Periodic Bill...`}
                          onChange={(billId, bill) => {
                            setFormPeriodicBillId(billId);
                            if (bill) {
                              if (!formRecipientName || formRecipientName.trim() === "") {
                                if (bill.vendorPayee) setFormRecipientName(bill.vendorPayee);
                              }
                              if (!formParticular || formParticular.trim() === "") {
                                setFormParticular(`${bill.name} - Payment`);
                              }
                              if (!formAmount || Number(formAmount) === 0) {
                                if (bill.monthlyAmount > 0) setFormAmount(String(bill.monthlyAmount));
                              }
                              if (bill.location && (!formLocation || formLocation.trim() === "")) {
                                setFormLocation(bill.location);
                              }
                            }
                          }}
                        />
                        <span className="text-[10px] text-blue-700/80 font-medium block">
                          Disbursements will automatically link to and derive this bill's financial ledger.
                        </span>
                      </div>
                    )}

                  {/* PAID TO SEARCHABLE PICKER */}
                  <SearchablePicker
                    label={
                      formCategory === "Fund Transfer"
                        ? "Paid To (Fund Transfer - Employee / Company)"
                        : formCategory === "Salary"
                          ? "Paid To (Salary - Employee)"
                          : formCategory === "Wages"
                            ? "Paid To (Wages)"
                            : `Paid To / Vendor (${formCategory})`
                    }
                    required
                    allowCustom={formCategory !== "Fund Transfer" && formCategory !== "Salary"}
                    value={formRecipientName}
                    placeholder={
                      formCategory === "Fund Transfer"
                        ? "Select employee or RCX00000 Company..."
                        : formCategory === "Salary"
                          ? "Select employee..."
                          : formCategory === "Wages"
                            ? "Select employee, previous wage receiver, or type new..."
                            : categoryPreviousPayees.length > 0
                              ? `Select previous ${formCategory} payee or type new...`
                              : `Type new ${formCategory} payee...`
                    }
                    searchPlaceholder={
                      formCategory === "Fund Transfer"
                        ? "Search employee name, code, or RCX00000..."
                        : formCategory === "Salary"
                          ? "Search employee name or code..."
                          : formCategory === "Wages"
                            ? "Search previous wage receivers, employees, or type new..."
                            : categoryPreviousPayees.length > 0
                              ? `Search previous ${formCategory} payees or type new...`
                              : `Type new ${formCategory} payee...`
                    }
                    itemTypeLabel={
                      formCategory === "Fund Transfer"
                        ? "Recipient"
                        : formCategory === "Salary"
                          ? "Employee"
                          : formCategory === "Wages"
                            ? "Wage Receiver"
                            : "Payee"
                    }
                    icon={User}
                    hasError={Boolean(modalError && (modalError.includes("Paid To") || modalError.includes("recipient")))}
                    options={availablePaidToOptions}
                    helpText={
                      formCategory === "Fund Transfer"
                        ? "Select a company employee or RCX LIGHT PVT. LTD. (RCX00000)."
                        : formCategory === "Salary"
                          ? "Only company employees allowed for Salary."
                          : formCategory === "Wages"
                            ? "Select from previous wage receivers, company employees, or add a custom worker."
                            : categoryPreviousPayees.length > 0
                              ? `Showing previous ${formCategory} payees entered by you under this category. You can also type to add a new payee.`
                              : `No previous payees under ${formCategory} yet. Type any name to add a new payee.`
                    }
                    onSelect={({ label, employeeId }) => {
                      setFormRecipientName(label);
                      setFormRecipientEmployeeId(employeeId || "");
                    }}
                  />

                  <SearchablePicker
                    label="Project (Optional)"
                    allowCustom={false}
                    value={selectedProjectLabel}
                    placeholder="No Project (General Company/Site Expense)"
                    searchPlaceholder="Search project name or ID..."
                    itemTypeLabel="Project"
                    icon={Building}
                    options={projectOptions}
                    onSelect={({ id }) => {
                      const projId = id || "";
                      setFormProject(projId);
                      const chosen = projects.find((p) => p.id === projId);
                      if (chosen?.location && (!formLocation || formLocation.trim() === "")) {
                        setFormLocation(chosen.location);
                      }
                    }}
                  />

                  {/* LOCATION SEARCHABLE PICKER */}
                  <SearchablePicker
                    label={
                      !formProject ? "Location" : "Location (Optional)"
                    }
                    required={!formProject}
                    allowCustom={false}
                    value={formLocation}
                    placeholder={
                      formProject
                        ? "Select Expense Location (Optional)..."
                        : "Select Expense Location * (Required without project)..."
                    }
                    searchPlaceholder="Search configured Expense Locations..."
                    itemTypeLabel="Location"
                    icon={MapPin}
                    hasError={Boolean(modalError && modalError.includes("Location"))}
                    options={availableLocationOptions}
                    helpText={
                      formProject
                        ? "Referenced from configured Expense Locations or selected project site."
                        : "Referenced from configured Expense Locations. Required when no project is selected."
                    }
                    onSelect={({ label }) => {
                      setFormLocation(label);
                    }}
                  />

                  <div>
                    <label className={labelClass}>Remarks / Description</label>
                    <input
                      type="text"
                      placeholder="e.g. 2 days room rent, lunch for 4 staff"
                      value={formRemarks}
                      onChange={(e) => setFormRemarks(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                </fieldset>

                {modalError && (
                  <div className="flex items-center gap-2 rounded-xl bg-rose-50 p-3 text-xs font-semibold text-rose-800 border border-rose-200 animate-in fade-in">
                    <AlertTriangle size={16} className="text-rose-600 shrink-0" />
                    <span>{modalError}</span>
                  </div>
                )}

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={submitting || isAiScanning}
                    className="w-full rounded-xl bg-slate-900 py-3 text-sm font-bold text-white shadow-md hover:bg-black transition disabled:opacity-50 cursor-pointer"
                  >
                    {submitting ? "Re-Submitting..." : isAiScanning ? "Reading Receipt..." : "Save Changes & Re-Submit"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

      {/* DELETE CONFIRMATION POPUP MODAL */}
      {deleteConfirmItem && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-in fade-in duration-150">
          <div
            className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl border border-slate-200 space-y-4 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 border border-rose-200 shadow-xs">
                <Trash2 size={22} />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900">
                  {deleteConfirmItem.status === "MARKED" ? "Delete Marked Expense?" : "Delete Expense Record?"}
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  This action will remove this expense record permanently. It cannot be recovered.
                </p>
              </div>
            </div>

            {/* Record Summary Box */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 truncate pr-2">
                  {deleteConfirmItem.particular}
                </span>
                <span className="font-extrabold text-rose-600 shrink-0 text-sm">
                  {formatCurrency(deleteConfirmItem.amount)}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-500 text-[11px]">
                <span>{displayDate(deleteConfirmItem.date)} · {deleteConfirmItem.categoryKey}</span>
                {deleteConfirmItem.code && (
                  <span className="font-mono bg-white px-1.5 py-0.5 rounded border border-slate-200">
                    {deleteConfirmItem.code}
                  </span>
                )}
              </div>
              {deleteConfirmItem.markingReason && (
                <div className="pt-2 mt-1.5 border-t border-slate-200/80">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-rose-700 block">
                    Marked wrong reason:
                  </span>
                  <p className="text-rose-950 font-medium text-xs mt-0.5 bg-rose-50/60 p-2 rounded-xl border border-rose-100">
                    &ldquo;{deleteConfirmItem.markingReason}&rdquo;
                  </p>
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                disabled={deletingId === deleteConfirmItem.id}
                onClick={() => setDeleteConfirmItem(null)}
                className="flex-1 rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingId === deleteConfirmItem.id}
                onClick={() => handleDeleteExpense(deleteConfirmItem.id)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-rose-700 transition disabled:opacity-50"
              >
                <Trash2 size={14} />
                {deletingId === deleteConfirmItem.id ? "Deleting..." : "Delete Record"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
