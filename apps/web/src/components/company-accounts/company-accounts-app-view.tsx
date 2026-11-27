"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/app/auth-gate";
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
  AlertCircle,
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Building,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Coins,
  CreditCard,
  Edit2,
  Edit3,
  ExternalLink,
  Eye,
  FileCheck,
  FileText,
  Filter,
  Flame,
  History as HistoryIcon,
  Landmark,
  Layers,
  MapPin,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Sparkles,
  Tag,
  Trash2,
  TrendingDown,
  TrendingUp,
  Upload,
  User,
  Users,
  Banknote,
  Settings,
  Wallet,
  X,
  ZoomIn,
  CalendarClock,
} from "lucide-react";
import ConfirmModal from "@/components/confirm-modal";
import {
  SearchablePeriodicBillDropdown,
  type SearchablePeriodicBillItem,
} from "@/components/searchable-periodic-bill-dropdown";

// ── Types ──

export type UnifiedTransaction = {
  id: string;
  entryType: "CREDIT" | "DEBIT";
  code: string | null;
  date: string;
  amount: number;
  transactionCharge?: number;
  netAmount: number;
  categoryKey: string;
  categoryCode?: string | null;
  categoryGroup?: string | null;
  paymentMode: string;
  location: string | null;
  partyName: string | null;
  particular: string;
  remarks: string | null;
  receiptKey: string | null;
  projectId: string | null;
  projectName: string | null;
  createdAt: string;
  createdByName?: string | null;
  paidByCompany: boolean;
  employee?: { id: string; name: string; employeeNumber?: string | number | null } | null;
  periodicBill?: { id: string; billNumber?: string | number | null; name: string; categoryKey?: string | null } | null;
};

export type AccountSummary = {
  openingBalance: number;
  openingCashBalance: number;
  openingDate?: string;
  openingCharges: number;
  remarks?: string;
  totalCredits: number;
  totalDebits: number;
  totalCharges: number;
  liveBalance: number;
  liveCashBalance: number;
  totalBalance: number;
  employeeFundBalance?: number;
  creditCount?: number;
  debitCount?: number;
  totalCreditCount?: number;
  totalDebitCount?: number;
  cash?: {
    openingCashBalance: number;
    cashCredits: number;
    cashDebits: number;
    cashWithdrawals: number;
    cashDeposits: number;
    liveCashBalance: number;
  };
  currentMonthCredits?: number;
  currentMonthDebits?: number;
  netMonthFlow?: number;
  netAllTimeFlow?: number;
};

// Helper: Check if a transaction is recent (within 5 calendar days)
export function isWithin5Days(dateStr?: string | null, createdAtStr?: string | null): boolean {
  if (!createdAtStr) return false;
  const now = Date.now();
  const fiveDaysMs = 5 * 24 * 60 * 60 * 1000;
  const t = new Date(createdAtStr).getTime();
  if (isNaN(t)) return false;
  const diff = now - t;
  return diff >= 0 && diff <= fiveDaysMs;
}

export type CustomCategoryOption = {
  id: string;
  key: string;
  label: string;
  color?: string | null;
  creditType?: string | null;
  expenseType?: string | null;
};

export type ProjectOption = {
  id: string;
  projectId: string;
  name: string;
};

export type EmployeeOption = {
  id: string;
  name: string;
  employeeCode?: string | null;
  role?: string | null;
  status?: string | null;
};

type SearchableOption = {
  id: string;
  label: string;
  subtext?: string;
  badge?: string;
  employeeId?: string;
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

const PAYMENT_MODES = [
  "Bank Transfer",
  "UPI",
  "IMPS",
  "NEFT/RTGS",
  "Cheque",
  "Card",
  "Cash",
  "Net Banking",
  "Demand Draft",
  "Other",
];

function formatCurrency(val: number | undefined | null) {
  if (val === undefined || val === null || isNaN(val)) return "₹0.00";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val);
}

function getReceiptPhotoUrl(key: string): string {
  if (!key) return "";
  const cleanKey = key.split(/[\/\\]/).pop() || key;
  return cleanKey.startsWith("http")
    ? cleanKey
    : `/api/expenses/receipt-file/${encodeURIComponent(cleanKey)}`;
}

// ── Searchable Picker Component (Mobile-First Sheet / Modal) ──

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
  onSelect: (item: { label: string; id?: string; employeeId?: string }) => void;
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
  const inputRef = useRef<HTMLInputElement>(null);

  // Keep native validity synchronized so validation bubble shows on the field without getting stuck
  useEffect(() => {
    if (inputRef.current) {
      if (required && !value) {
        const msg =
          itemTypeLabel.toLowerCase() === "location"
            ? "Please select a location."
            : itemTypeLabel.toLowerCase() === "project"
              ? "Please select a project."
              : itemTypeLabel.toLowerCase().includes("category")
                ? "Please select a category."
                : itemTypeLabel.toLowerCase() === "payment mode"
                  ? "Please select a payment mode."
                  : `Please select or enter ${itemTypeLabel.toLowerCase()}.`;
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
    onSelect({ label: opt.label, id: opt.id, employeeId: opt.employeeId });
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
                  ? "Please select a location."
                  : itemTypeLabel.toLowerCase() === "project"
                    ? "Please select a project."
                    : itemTypeLabel.toLowerCase().includes("category")
                      ? "Please select a category."
                      : itemTypeLabel.toLowerCase() === "payment mode"
                        ? "Please select a payment mode."
                        : `Please select or enter ${itemTypeLabel.toLowerCase()}.`;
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
              <span className="text-slate-400 text-sm truncate">
                {placeholder || `Select ${itemTypeLabel}...`}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0 ml-2">
            {value && !required && (
              <span
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect({ label: "", id: "" });
                }}
                className="p-1 text-slate-300 hover:text-slate-600 hover:bg-slate-100 rounded-md transition cursor-pointer"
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

      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsOpen(false);
          }}
        >
          <div className="w-full sm:max-w-md h-[80vh] sm:h-[580px] max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-slate-200 bg-white shadow-2xl animate-in slide-in-from-bottom-4 sm:zoom-in-95 duration-200 overflow-hidden">
            {/* Header */}
            <div className="shrink-0 flex items-center justify-between border-b border-slate-100 px-4 py-3 sm:px-5">
              <div className="flex items-center gap-2">
                {Icon && <Icon size={16} className="text-blue-600" />}
                <h3 className="font-bold text-slate-900 text-sm">Select {itemTypeLabel}</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-full transition cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Search Box */}
            <div className="shrink-0 p-3 border-b border-slate-100 bg-slate-50/50">
              <div className="relative">
                <Search
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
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
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            </div>

            {/* Quick Add Custom Button */}
            {allowCustom && query.trim() && !hasExactMatch && (
              <div className="shrink-0 p-2.5 sm:px-4 bg-blue-50/70 border-b border-blue-100">
                <button
                  type="button"
                  onClick={() => handleAddNew(query)}
                  className="w-full flex items-center justify-between p-2.5 rounded-xl bg-blue-600 text-white hover:bg-blue-700 transition shadow-xs text-xs font-bold cursor-pointer"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <Plus size={15} className="shrink-0" />
                    <span>Use &ldquo;{query.trim()}&rdquo;</span>
                  </span>
                  <span className="rounded bg-blue-500 px-2 py-0.5 text-[10px] shrink-0 font-semibold">
                    + Use This
                  </span>
                </button>
              </div>
            )}

            {/* Options List */}
            <div className="flex-1 min-h-0 overflow-y-auto p-2 divide-y divide-slate-50 space-y-1">
              {filteredOptions.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  <p>No matching {itemTypeLabel.toLowerCase()} found.</p>
                  {allowCustom && query.trim() && (
                    <button
                      type="button"
                      onClick={() => handleAddNew(query)}
                      className="mt-2 text-xs font-bold text-blue-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus size={13} /> Use &ldquo;{query.trim()}&rdquo;
                    </button>
                  )}
                </div>
              ) : (
                filteredOptions.map((opt) => {
                  const isSelected = value.trim().toLowerCase() === opt.label.trim().toLowerCase();
                  return (
                    <button
                      key={opt.id || opt.label}
                      type="button"
                      onClick={() => handleChoose(opt)}
                      className={`w-full min-h-[44px] flex items-center justify-between rounded-xl px-3 py-2.5 text-left transition cursor-pointer ${
                        isSelected
                          ? "bg-blue-50/80 text-blue-900 font-bold"
                          : "hover:bg-slate-50 text-slate-800"
                      }`}
                    >
                      <div className="min-w-0 pr-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs sm:text-sm font-semibold truncate">{opt.label}</span>
                          {opt.badge && (
                            <span className="text-[10px] px-1.5 py-0.2 rounded font-medium bg-slate-100 text-slate-600">
                              {opt.badge}
                            </span>
                          )}
                        </div>
                        {opt.subtext && (
                          <span className="text-[11px] text-slate-400 block truncate">
                            {opt.subtext}
                          </span>
                        )}
                      </div>
                      {isSelected && <Check size={16} className="text-blue-600 shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Main Mobile-First Component ──

export default function CompanyAccountsAppView() {
  const { user, hasPermission } = useAuth();

  // Permission access check
  const isSuperAdmin = user?.loginCode === "RCX00000" || Boolean(user?.isSystemAccount);
  const canAccessApp =
    isSuperAdmin ||
    hasPermission("apps.accounts.self") ||
    hasPermission("company_accounts.read") ||
    hasPermission("company_accounts.create") ||
    hasPermission("company_accounts.manage") ||
    hasPermission("company_accounts.admin");

  const canCreate =
    isSuperAdmin ||
    hasPermission("company_accounts.create") ||
    hasPermission("company_accounts.manage") ||
    hasPermission("company_accounts.admin") ||
    hasPermission("apps.accounts.self");

  const canManage =
    isSuperAdmin ||
    hasPermission("company_accounts.manage") ||
    hasPermission("company_accounts.admin");

  // Main Tabs matching user requirement: CREDITS | DEBITS | HISTORY | BALANCE
  const [activeTab, setActiveTab] = useState<"CREDITS" | "DEBITS" | "HISTORY" | "BALANCE">("CREDITS");

  // Summary State
  const [summary, setSummary] = useState<AccountSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);

  // Transactions Feed
  const [transactions, setTransactions] = useState<UnifiedTransaction[]>([]);
  const [feedLoading, setFeedLoading] = useState(false);
  const [feedTotal, setFeedTotal] = useState(0);

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState("");
  const [historyPage, setHistoryPage] = useState(1);
  const [historyPageSize, setHistoryPageSize] = useState(25);
  const [historyTypeFilter, setHistoryTypeFilter] = useState<"ALL" | "CREDIT" | "DEBIT">("ALL");

  // Dropdown reference data
  const [creditCategories, setCreditCategories] = useState<CustomCategoryOption[]>([]);
  const [expenseCategories, setExpenseCategories] = useState<CustomCategoryOption[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [periodicBillsList, setPeriodicBillsList] = useState<SearchablePeriodicBillItem[]>([]);
  const [linkingHistoricalDebits, setLinkingHistoricalDebits] = useState(false);

  // Feedback banners
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  // Quick Action menu modal for FAB
  const [isFabMenuOpen, setIsFabMenuOpen] = useState(false);

  // Opening Balance Modal State
  const [isOpeningBalanceModalOpen, setIsOpeningBalanceModalOpen] = useState(false);
  const [openingBalanceLoading, setOpeningBalanceLoading] = useState(false);
  const [openingForm, setOpeningForm] = useState({
    openingBalance: "103544.81",
    openingCashBalance: "0.00",
    charges: "10.00",
    asOfDate: "2026-03-30",
    remarks: "Current Account & Cash Opening Balance",
  });

  const handleOpenOpeningBalanceModal = () => {
    if (summary) {
      setOpeningForm({
        openingBalance: String(summary.openingBalance ?? 103544.81),
        openingCashBalance: String(summary.openingCashBalance ?? 0),
        charges: String(summary.openingCharges ?? 10),
        asOfDate: summary.openingDate ? summary.openingDate.slice(0, 10) : "2026-03-30",
        remarks: summary.remarks || "Current Account & Cash Opening Balance",
      });
    }
    setIsOpeningBalanceModalOpen(true);
  };

  const handleSaveOpeningBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    setOpeningBalanceLoading(true);
    try {
      await apiRequest("/company-accounts/opening-balance", {
        method: "POST",
        body: JSON.stringify({
          openingBalance: parseFloat(openingForm.openingBalance) || 0,
          openingCashBalance: parseFloat(openingForm.openingCashBalance) || 0,
          charges: parseFloat(openingForm.charges) || 0,
          asOfDate: openingForm.asOfDate,
          remarks: openingForm.remarks,
        }),
      });
      setIsOpeningBalanceModalOpen(false);
      void loadSummary();
      void loadTransactions();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to update opening balance");
    } finally {
      setOpeningBalanceLoading(false);
    }
  };

  // Add Credit Modal State
  const [isAddCreditOpen, setIsAddCreditOpen] = useState(false);
  const [creditSubmitting, setCreditSubmitting] = useState(false);
  const [creditFormError, setCreditFormError] = useState("");
  const [creditReceiptKeys, setCreditReceiptKeys] = useState<string[]>([]);
  const [creditForm, setCreditForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    amount: "",
    transactionCharge: "0",
    categoryKey: "Project Payment",
    particular: "",
    paymentMode: "Bank Transfer",
    location: "",
    receivedFrom: "",
    fromEmployeeId: "",
    projectId: "",
    remarks: "",
  });

  // Add Debit Modal State
  const [isAddDebitOpen, setIsAddDebitOpen] = useState(false);
  const [debitSubmitting, setDebitSubmitting] = useState(false);
  const [debitFormError, setDebitFormError] = useState("");
  const [debitReceiptKeys, setDebitReceiptKeys] = useState<string[]>([]);
  const [debitForm, setDebitForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    amount: "",
    transactionCharge: "0",
    categoryKey: "Office Expense",
    particular: "",
    paymentMode: "UPI",
    location: "",
    recipientName: "",
    recipientEmployeeId: "",
    periodicBillId: "",
    projectId: "",
    remarks: "",
  });

  // Photo upload & AI extraction state
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [aiScanningTarget, setAiScanningTarget] = useState<"CREDIT" | "DEBIT" | "EDIT" | null>(null);
  const [aiScanStatus, setAiScanStatus] = useState<string | null>(null);

  // Central Pop-up Drill-Down Modal State
  const [selectedTx, setSelectedTx] = useState<UnifiedTransaction | null>(null);
  const [detailTab, setDetailTab] = useState<"overview" | "edit" | "logs">("overview");
  const [txDetails, setTxDetails] = useState<any | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [saveLoading, setSaveLoading] = useState(false);
  const [modalNotice, setModalNotice] = useState("");
  const [modalError, setModalError] = useState("");
  const [editReceiptKeys, setEditReceiptKeys] = useState<string[]>([]);

  // Edit fields for selected tx
  const [editForm, setEditForm] = useState({
    date: "",
    amount: "",
    transactionCharge: "0",
    categoryKey: "",
    particular: "",
    paymentMode: "",
    location: "",
    partyName: "",
    recipientEmployeeId: "",
    periodicBillId: "",
    projectId: "",
    remarks: "",
  });

  // Delete confirm
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Zoom preview
  const [zoomReceiptUrl, setZoomReceiptUrl] = useState<string | null>(null);

  // ── Loaders ──

  const loadSummary = useCallback(async () => {
    setSummaryLoading(true);
    try {
      const data = await apiRequest<AccountSummary>("/company-accounts/summary");
      setSummary(data);
    } catch (err: unknown) {
      console.error("Failed to load company accounts summary:", err);
    } finally {
      setSummaryLoading(false);
    }
  }, []);

  const loadTransactions = useCallback(async () => {
    setFeedLoading(true);
    try {
      const params = new URLSearchParams();

      if (activeTab === "CREDITS") {
        params.set("type", "CREDIT");
        params.set("days", "5");
        params.set("limit", "500");
      } else if (activeTab === "DEBITS") {
        params.set("type", "DEBIT");
        params.set("days", "5");
        params.set("limit", "500");
      } else if (activeTab === "HISTORY") {
        if (historyTypeFilter !== "ALL") {
          params.set("type", historyTypeFilter);
        }
        params.set("limit", String(historyPageSize));
        params.set("page", String(historyPage));
      }

      if (searchQuery.trim()) {
        params.set("search", searchQuery.trim());
      }

      const res = await apiRequest<any>(`/company-accounts/transactions?${params.toString()}`);
      let items: UnifiedTransaction[] = res?.data || res?.items || [];
      if (activeTab === "CREDITS" || activeTab === "DEBITS") {
        items = items.filter((tx) => isWithin5Days(tx.date, tx.createdAt));
      }
      const total = res?.totalCount ?? res?.total ?? items.length;

      setTransactions(items);
      setFeedTotal(total);
    } catch (err: unknown) {
      console.error("Failed to load transactions feed:", err);
      setError("Failed to load transactions.");
    } finally {
      setFeedLoading(false);
    }
  }, [activeTab, historyTypeFilter, searchQuery, historyPage, historyPageSize]);

  const loadDropdownData = useCallback(async () => {
    try {
      const [credCats, expCats, projRes, empRes, pBills] = await Promise.all([
        apiRequest<CustomCategoryOption[]>("/crm/custom-options?category=CREDIT_CATEGORY"),
        apiRequest<CustomCategoryOption[]>("/crm/custom-options?category=EXPENSE_CATEGORY"),
        apiRequest<any>("/projects?limit=500&sortBy=projectId&sortOrder=desc"),
        apiRequest<any>("/employees?limit=500"),
        apiRequest<SearchablePeriodicBillItem[]>("/periodic-bills/lookup").catch(() => []),
      ]);

      if (credCats) setCreditCategories(credCats);
      if (expCats) setExpenseCategories(expCats);
      if (pBills && Array.isArray(pBills)) setPeriodicBillsList(pBills);

      // Parse projects safely and sort recent to oldest by ID / code
      const rawProjects: ProjectOption[] = Array.isArray(projRes)
        ? projRes
        : projRes?.data || projRes?.items || [];

      const sortedProjects = [...rawProjects].sort((a, b) => {
        const codeA = a.projectId || "";
        const codeB = b.projectId || "";
        if (codeA && codeB) {
          return codeB.localeCompare(codeA, undefined, { numeric: true, sensitivity: "base" });
        }
        return (b.id || "").localeCompare(a.id || "");
      });
      setProjects(sortedProjects);

      // Load active employees list with complete directory details
      let rawEmployees: any[] = [];
      try {
        const dir = await apiRequest<any[]>("/expenses/recipients-directory");
        if (Array.isArray(dir) && dir.length > 0) {
          rawEmployees = dir;
        }
      } catch {
        // fallback to /employees
      }
      if (rawEmployees.length === 0) {
        rawEmployees = Array.isArray(empRes) ? empRes : empRes?.data || empRes?.items || [];
      }

      const formattedEmployees: EmployeeOption[] = rawEmployees.map((e: any) => ({
        id: e.id,
        name: e.name,
        employeeCode: e.employeeCode || (e.employeeNumber ? `RCX${String(e.employeeNumber).padStart(5, "0")}` : null),
        role: e.role || null,
        status: e.status || null,
      }));
      setEmployees(formattedEmployees);
    } catch (err) {
      console.error("Failed to load reference dropdowns:", err);
    }
  }, []);

  const loadAll = useCallback(() => {
    void loadSummary();
    void loadTransactions();
    void loadDropdownData();
  }, [loadSummary, loadTransactions, loadDropdownData]);

  useEffect(() => {
    if (canAccessApp) {
      loadAll();
    }
  }, [canAccessApp, loadAll]);

  useEffect(() => {
    if (canAccessApp) {
      void loadTransactions();
    }
  }, [canAccessApp, activeTab, historyTypeFilter, searchQuery, historyPage, historyPageSize, loadTransactions]);

  // Options for SearchablePicker
  const creditCategoryOptions: SearchableOption[] = useMemo(() => {
    return creditCategories.map((c) => ({
      id: c.key,
      label: c.label || c.key,
      subtext: c.creditType ? `Type: ${c.creditType}` : undefined,
      badge: "Credit Category",
    }));
  }, [creditCategories]);

  const expenseCategoryOptions: SearchableOption[] = useMemo(() => {
    return expenseCategories.map((c) => ({
      id: c.key,
      label: c.label || c.key,
      subtext: c.expenseType ? `Classification: ${c.expenseType}` : undefined,
      badge: "Expense Category",
    }));
  }, [expenseCategories]);

  const projectOptions: SearchableOption[] = useMemo(() => {
    return projects.map((p) => ({
      id: p.id,
      label: p.projectId ? `[${p.projectId}] ${p.name}` : p.name,
      subtext: p.projectId ? `Project Code: ${p.projectId}` : undefined,
      badge: p.projectId || "Project",
    }));
  }, [projects]);

  const locationOptions: SearchableOption[] = useMemo(() => {
    return DEFAULT_LOCATIONS.map((loc) => ({
      id: loc,
      label: loc,
      badge: "State / UT",
    }));
  }, []);

  const paymentModeOptions: SearchableOption[] = useMemo(() => {
    return PAYMENT_MODES.map((m) => ({
      id: m,
      label: m,
      badge: "Payment Mode",
    }));
  }, []);

  // Periodic bills category detector
  const isPeriodicBillCategory = useCallback((cat: string) => {
    const c = (cat || "").trim().toLowerCase();
    return (
      c === "rent" ||
      c === "electricity" ||
      c === "internet & mobile recharge" ||
      c === "internet" ||
      c === "it" ||
      c === "periodic bills" ||
      c === "subscription" ||
      c === "maintenance"
    );
  }, []);

  // Category-specific historical reference options for "Paid To" (Debits)
  // Copies exact disambiguation and strict employee enforcement from Expense App
  const getDebitPayeeOptions = useCallback(
    (categoryKey: string): SearchableOption[] => {
      const cleanCat = (categoryKey || "").trim().toLowerCase();
      const isSalary = cleanCat === "salary";
      const isFundTransfer = cleanCat === "fund transfer";
      const isEmployeeOnly = isSalary || isFundTransfer;
      const isWages = cleanCat === "wages";

      // Count name occurrences across all employees to disambiguate identical names
      const nameCounts = new Map<string, number>();
      for (const emp of employees) {
        const k = emp.name.trim().toLowerCase();
        nameCounts.set(k, (nameCounts.get(k) || 0) + 1);
      }

      const list: SearchableOption[] = [];

      // 1. SALARY & FUND TRANSFER: Only show company employees (NO previous transaction text, NO custom addition)
      if (isEmployeeOnly) {
        const seenIds = new Set<string>();

        // For fund transfers, allow selecting company account itself
        if (isFundTransfer) {
          list.push({
            id: "RCX00000",
            label: "RCX00000 RCX LIGHT PRIVATE LIMITED",
            subtext: "RCX00000 · Company Account · Head Office",
            badge: "Company",
          });
        }

        for (const emp of employees) {
          if (!seenIds.has(emp.id)) {
            seenIds.add(emp.id);
            const hasDuplicateName = (nameCounts.get(emp.name.trim().toLowerCase()) || 0) > 1;
            const disambiguatedLabel = hasDuplicateName && emp.employeeCode
              ? `${emp.name} (${emp.employeeCode})`
              : emp.name;

            list.push({
              id: emp.id,
              label: disambiguatedLabel,
              subtext: emp.employeeCode
                ? `Code: ${emp.employeeCode}${emp.role ? ` · ${emp.role}` : ""}${emp.status ? ` · ${emp.status}` : ""}`
                : emp.role || "Staff Employee",
              badge: emp.status || "Employee",
              employeeId: emp.id,
            });
          }
        }
        return list;
      }

      // 2. WAGES: Show previous wage payees + company employees (with code disambiguation) + allow custom
      if (isWages) {
        const seen = new Set<string>();

        // Previous payees under Wages
        for (const tx of transactions) {
          if (
            tx.entryType === "DEBIT" &&
            (tx.categoryKey || "").trim().toLowerCase() === "wages" &&
            tx.partyName?.trim()
          ) {
            const name = tx.partyName.trim();
            const lower = name.toLowerCase();
            if (!seen.has(lower)) {
              seen.add(lower);
              const matchedEmp = employees.find((e) => e.name.toLowerCase() === lower);
              list.push({
                id: `prev-wages-${lower}`,
                label: name,
                subtext: matchedEmp ? `Code: ${matchedEmp.employeeCode || "Staff"}` : "Previous Wages receiver",
                badge: matchedEmp ? "Employee" : "Previous Payee",
                employeeId: matchedEmp?.id,
              });
            }
          }
        }

        // All employees
        const seenIds = new Set<string>();
        for (const emp of employees) {
          if (!seenIds.has(emp.id)) {
            seenIds.add(emp.id);
            const hasDuplicateName = (nameCounts.get(emp.name.trim().toLowerCase()) || 0) > 1;
            const disambiguatedLabel = hasDuplicateName && emp.employeeCode
              ? `${emp.name} (${emp.employeeCode})`
              : emp.name;

            list.push({
              id: emp.id,
              label: disambiguatedLabel,
              subtext: emp.employeeCode
                ? `Code: ${emp.employeeCode}${emp.role ? ` · ${emp.role}` : ""}`
                : "Staff Employee",
              badge: emp.status || "Employee",
              employeeId: emp.id,
            });
          }
        }
        return list;
      }

      // 3. ALL OTHER CATEGORIES: Show ONLY previous payees for this exact category
      const seen = new Set<string>();
      for (const tx of transactions) {
        if (
          tx.entryType === "DEBIT" &&
          (tx.categoryKey || "").trim().toLowerCase() === cleanCat &&
          tx.partyName?.trim()
        ) {
          const name = tx.partyName.trim();
          const lower = name.toLowerCase();
          if (!seen.has(lower)) {
            seen.add(lower);
            list.push({
              id: `prev-payee-${cleanCat}-${lower}`,
              label: name,
              subtext: `Previous ${tx.categoryKey} payee`,
              badge: "Previous Payee",
            });
          }
        }
      }

      return list;
    },
    [transactions, employees]
  );

  // Category-specific historical reference options for "Received From" (Credits)
  const getCreditReceivedFromOptions = useCallback(
    (categoryKey: string): SearchableOption[] => {
      const cleanCat = (categoryKey || "").trim().toLowerCase();
      const seen = new Set<string>();
      const list: SearchableOption[] = [];

      const isEmployeeCategory =
        cleanCat === "fund transfer" || cleanCat === "temporary loan received";

      // Only show previous payers for this exact category
      for (const tx of transactions) {
        if (
          tx.entryType === "CREDIT" &&
          (tx.categoryKey || "").trim().toLowerCase() === cleanCat &&
          tx.partyName?.trim()
        ) {
          const name = tx.partyName.trim();
          const lower = name.toLowerCase();
          if (!seen.has(lower)) {
            seen.add(lower);
            list.push({
              id: `prev-payer-${cleanCat}-${lower}`,
              label: name,
              subtext: `Previous ${tx.categoryKey} party`,
              badge: "Previous Party",
            });
          }
        }
      }

      if (isEmployeeCategory) {
        for (const emp of employees) {
          const lower = emp.name.trim().toLowerCase();
          if (!seen.has(lower)) {
            seen.add(lower);
            list.push({
              id: emp.id,
              label: emp.name,
              subtext: emp.employeeCode ? `Code: ${emp.employeeCode}` : "Staff Employee",
              badge: "Employee",
              employeeId: emp.id,
            });
          }
        }
      }

      // For fund transfers, also allow selecting company account itself
      if (cleanCat === "fund transfer") {
        list.push({
          id: "RCX00000",
          label: "RCX00000 RCX LIGHT PRIVATE LIMITED",
          subtext: "RCX00000 · Company Account · Head Office",
          badge: "Company",
        });
      }

      return list;
    },
    [transactions, employees]
  );

  const debitPayeeOptions = useMemo(
    () => getDebitPayeeOptions(debitForm.categoryKey),
    [getDebitPayeeOptions, debitForm.categoryKey]
  );

  const creditReceivedFromOptions = useMemo(
    () => getCreditReceivedFromOptions(creditForm.categoryKey),
    [getCreditReceivedFromOptions, creditForm.categoryKey]
  );

  // Category-based project visibility checks
  const isCreditProjectPayment =
    creditForm.categoryKey.trim().toLowerCase() === "project payment";

  const isDebitProjectCategory =
    debitForm.categoryKey.trim().toLowerCase().includes("project") ||
    debitForm.categoryKey.trim().toLowerCase().includes("material") ||
    debitForm.categoryKey.trim().toLowerCase().includes("labour") ||
    expenseCategories.find((c) => c.key === debitForm.categoryKey)?.expenseType === "Project Costs";

  const isEditProjectCategory =
    editForm.categoryKey.trim().toLowerCase().includes("project");

// Ensure receipt images are optimized for OCR without losing fine print (2K max dimension, high quality)
async function compressImageForOcr(file: File): Promise<File> {
  // If not a standard web image or already under 1MB, keep original untouched
  if (!file.type.startsWith("image/") || file.type === "image/heic" || file.size < 1024 * 1024) return file;
  return new Promise((resolve) => {
    let finished = false;
    const finish = (result: File) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      resolve(result);
    };
    const timer = setTimeout(() => {
      finish(file); // Fail-safe: don't hang if image takes >2.5s
    }, 2500);

    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      try {
        const maxDim = 2048; // 2K resolution — preserves even tiny 6pt font & 12-digit UTR numbers
        let { width, height } = img;
        if (width <= maxDim && height <= maxDim) {
          return finish(file); // Already within ideal resolution, do not re-encode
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
        if (!ctx) return finish(file);
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (!blob) return finish(file);
            finish(new File([blob], file.name.replace(/\.[^.]+$/, ".jpg"), { type: "image/jpeg" }));
          },
          "image/jpeg",
          0.90 // High quality preserving sharp character edges
        );
      } catch {
        finish(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      finish(file);
    };
    img.src = url;
  });
}

// Smart payee auto-fitting (e.g. "Airtel Postpaid" -> "Airtel")
function matchPayeeString(rawPayee: string, candidates: string[]): string {
  if (!rawPayee || !rawPayee.trim()) return rawPayee;
  const raw = rawPayee.trim();
  const lower = raw.toLowerCase();

  const exact = candidates.find((c) => c.toLowerCase() === lower);
  if (exact) return exact;

  const stripped = lower
    .replace(/\b(ltd|limited|pvt|private|corp|corporation|enterprises|store|shop|bunk|pump|postpaid|prepaid|bill|recharge|payment)\b/gi, "")
    .trim();

  const sub = candidates.find((c) => {
    const cLower = c.toLowerCase();
    if (cLower.length < 3) return false;
    return lower.includes(cLower) || (stripped.length >= 3 && cLower.includes(stripped));
  });
  if (sub) return sub;

  return raw;
}

  // Multi-photo upload handler with AI auto-fill (Single request for all files)
  // Multi-photo/document upload handler (Fast upload, saves to disk without AI delay)
  const handleMultiPhotoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: "CREDIT" | "DEBIT" | "EDIT"
  ) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    // Validate 15MB maximum file size limit
    const MAX_FILE_SIZE = 15 * 1024 * 1024; // 15 MB
    const oversized = Array.from(files).find((f) => f.size > MAX_FILE_SIZE);
    if (oversized) {
      alert(`File "${oversized.name}" exceeds the 15 MB limit. Please select a smaller photo or document.`);
      e.target.value = "";
      return;
    }

    setUploadingPhoto(true);

    try {
      const fileList = Array.from(files).slice(0, 5);
      const compressedFiles = await Promise.all(fileList.map((f) => compressImageForOcr(f)));

      const formData = new FormData();
      for (const file of compressedFiles) {
        formData.append("files", file);
      }
      formData.append("noScan", "true");

      const res = await fetch("/api/expenses/scan-receipt", {
        method: "POST",
        body: formData,
        credentials: "include",
      });

      const uploadedFilenames: string[] = [];

      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.files)) {
          for (const item of json.files) {
            if (item.filename) uploadedFilenames.push(item.filename);
          }
        } else if (json.file?.filename || json.filename) {
          uploadedFilenames.push(json.file?.filename || json.filename);
        }
      }

      if (target === "CREDIT") {
        setCreditReceiptKeys((prev) => [...prev, ...uploadedFilenames]);
      } else if (target === "DEBIT") {
        setDebitReceiptKeys((prev) => [...prev, ...uploadedFilenames]);
      } else {
        setEditReceiptKeys((prev) => [...prev, ...uploadedFilenames]);
      }
    } catch {
      if (target === "CREDIT") {
        setCreditFormError("Failed to process upload. Please try again.");
      } else if (target === "DEBIT") {
        setDebitFormError("Failed to process upload. Please try again.");
      } else {
        setModalError("Failed to process upload. Please try again.");
      }
    } finally {
      setUploadingPhoto(false);
      e.target.value = "";
    }
  };

  const openAddCreditModal = () => {
    setCreditFormError("");
    setError("");
    setAiScanStatus(null);
    setAiScanningTarget(null);
    setIsAddCreditOpen(true);
  };

  const closeAddCreditModal = () => {
    setIsAddCreditOpen(false);
    setCreditFormError("");
    setAiScanStatus(null);
    setAiScanningTarget(null);
    setCreditReceiptKeys([]);
    setCreditForm({
      date: new Date().toISOString().slice(0, 10),
      amount: "",
      transactionCharge: "0",
      categoryKey: creditCategories[0]?.key || "Project Payment",
      particular: "",
      paymentMode: "Bank Transfer",
      location: "",
      receivedFrom: "",
      fromEmployeeId: "",
      projectId: "",
      remarks: "",
    });
  };

  const openAddDebitModal = () => {
    setDebitFormError("");
    setError("");
    setAiScanStatus(null);
    setAiScanningTarget(null);
    setIsAddDebitOpen(true);
  };

  const closeAddDebitModal = () => {
    setIsAddDebitOpen(false);
    setDebitFormError("");
    setAiScanStatus(null);
    setAiScanningTarget(null);
    setDebitReceiptKeys([]);
    setDebitForm({
      date: new Date().toISOString().slice(0, 10),
      amount: "",
      transactionCharge: "0",
      categoryKey: "Office Expense",
      particular: "",
      paymentMode: "UPI",
      location: "",
      recipientName: "",
      recipientEmployeeId: "",
      periodicBillId: "",
      projectId: "",
      remarks: "",
    });
  };

    // Dedicated button action to fetch data using already uploaded photos and documents
  const handleFetchDataFromUploads = async (target: "CREDIT" | "DEBIT") => {
    const keys = target === "CREDIT" ? creditReceiptKeys : debitReceiptKeys;
    if (keys.length === 0) return;

    setAiScanningTarget(target);
    setAiScanStatus(target === "CREDIT" ? "Reading slip & auto-filling details..." : "Reading receipt & auto-filling details...");

    try {
      const formData = new FormData();
      formData.append("filenames", JSON.stringify(keys));
      const existingData = target === "CREDIT" ? {
        amount: creditForm.amount ? Number(creditForm.amount) : null,
        date: creditForm.date || null,
        particular: creditForm.particular || null,
        recipientName: creditForm.receivedFrom || null,
        paymentMode: creditForm.paymentMode || null,
        categoryKey: creditForm.categoryKey || null,
      } : {
        amount: debitForm.amount ? Number(debitForm.amount) : null,
        date: debitForm.date || null,
        particular: debitForm.particular || null,
        recipientName: debitForm.recipientName || null,
        paymentMode: debitForm.paymentMode || null,
        categoryKey: debitForm.categoryKey || null,
      };
      formData.append("existingData", JSON.stringify(existingData));

      const res = await fetch("/api/expenses/scan-receipt", {
        method: "POST",
        body: formData,
        credentials: "include",
        signal: AbortSignal.timeout(14000), // Genuine 14s client timeout (matches backend 12s budget)
      });

      let latestScanData: any = null;
      let scanErrorMessage: string | null = null;

      if (res.ok) {
        const json = await res.json();
        if (json.data) {
          latestScanData = json.data;
        } else if (json.error) {
          scanErrorMessage = json.error;
          console.warn("[Auto-Fill Scan Error]", json.error);
        }
      } else {
        const errorText = await res.text().catch(() => "");
        console.warn("[Auto-Fill Request Error]", res.status, errorText);
      }

      if (target === "CREDIT") {
        if (latestScanData) {
          let filledCount = 0;
          setCreditForm((prev) => {
            const updated = { ...prev };
            if (latestScanData.amount !== null && latestScanData.amount !== undefined && !isNaN(Number(latestScanData.amount))) {
              updated.amount = String(latestScanData.amount);
              filledCount++;
            }
            if (latestScanData.transactionCharge !== null && latestScanData.transactionCharge !== undefined && !isNaN(Number(latestScanData.transactionCharge))) {
              updated.transactionCharge = String(latestScanData.transactionCharge);
            }
            if (latestScanData.date) {
              updated.date = latestScanData.date;
              filledCount++;
            }
            if (latestScanData.location && latestScanData.location.trim()) {
              updated.location = latestScanData.location.trim();
              filledCount++;
            }
            if (latestScanData.particular && latestScanData.particular.trim()) {
              if (!prev.particular || prev.particular.trim() === "" || latestScanData.particular.length > 5) {
                updated.particular = latestScanData.particular;
                filledCount++;
              }
            }
            if (latestScanData.recipientName) {
              const knownCreditParties = Array.from(
                new Set(
                  transactions
                    .filter((tx) => tx.entryType === "CREDIT" && tx.partyName?.trim())
                    .map((tx) => tx.partyName!.trim())
                )
              );
              const fitted = matchPayeeString(latestScanData.recipientName, knownCreditParties);
              updated.receivedFrom = fitted;
              filledCount++;
            }
            if (latestScanData.paymentMode) {
              const matchedMode = PAYMENT_MODES.find(
                (m) => m.toLowerCase() === latestScanData.paymentMode?.toLowerCase()
              );
              if (matchedMode) {
                updated.paymentMode = matchedMode;
                filledCount++;
              }
            }
            if (latestScanData.categoryKey) {
              const matchedCat = creditCategories.find(
                (c) =>
                  c.label.toLowerCase() === latestScanData.categoryKey?.toLowerCase() ||
                  c.key.toLowerCase() === latestScanData.categoryKey?.toLowerCase()
              );
              if (matchedCat) {
                updated.categoryKey = matchedCat.label || matchedCat.key;
                filledCount++;
              }
            }
            if (latestScanData.referenceCode && latestScanData.referenceCode.trim()) {
              const refStr = `Ref: ${latestScanData.referenceCode.trim()}`;
              updated.remarks = prev.remarks && prev.remarks.trim() !== ""
                ? prev.remarks.includes(latestScanData.referenceCode.trim())
                  ? prev.remarks
                  : `${prev.remarks} · ${refStr}`
                : refStr;
            }
            return updated;
          });
          if (filledCount > 0) {
            setAiScanStatus("Auto-filled from upload! Please verify details.");
          } else {
            setAiScanStatus("Details fetched. Please verify details.");
          }
        } else {
          if (scanErrorMessage) {
            if (/429|quota|rate limit|RESOURCE_EXHAUSTED/i.test(scanErrorMessage)) {
              setAiScanStatus("AI rate limit reached. Please wait a moment.");
            } else if (/503|500|UNAVAILABLE|busy/i.test(scanErrorMessage)) {
              setAiScanStatus("AI service temporarily busy on Google Cloud. Please try again shortly.");
            } else if (/timed out/i.test(scanErrorMessage)) {
              setAiScanStatus("Scan timed out. Please enter details manually.");
            } else {
              setAiScanStatus("Could not auto-fill from this file. Please enter details manually.");
            }
          } else {
            setAiScanStatus("Could not auto-fill from this file. Please enter details manually.");
          }
        }
      } else if (target === "DEBIT") {
        if (latestScanData) {
          let filledCount = 0;
          setDebitForm((prev) => {
            const updated = { ...prev };
            if (latestScanData.amount !== null && latestScanData.amount !== undefined && !isNaN(Number(latestScanData.amount))) {
              updated.amount = String(latestScanData.amount);
              filledCount++;
            }
            if (latestScanData.transactionCharge !== null && latestScanData.transactionCharge !== undefined && !isNaN(Number(latestScanData.transactionCharge))) {
              updated.transactionCharge = String(latestScanData.transactionCharge);
            }
            if (latestScanData.date) {
              updated.date = latestScanData.date;
              filledCount++;
            }
            if (latestScanData.location && latestScanData.location.trim()) {
              updated.location = latestScanData.location.trim();
              filledCount++;
            }
            if (latestScanData.particular && latestScanData.particular.trim()) {
              if (!prev.particular || prev.particular.trim() === "" || latestScanData.particular.length > 5) {
                updated.particular = latestScanData.particular;
                filledCount++;
              }
            }
            if (latestScanData.categoryKey) {
              const matchedCat = expenseCategories.find(
                (c) =>
                  c.label.toLowerCase() === latestScanData.categoryKey?.toLowerCase() ||
                  c.key.toLowerCase() === latestScanData.categoryKey?.toLowerCase()
              );
              if (matchedCat) {
                updated.categoryKey = matchedCat.label || matchedCat.key;
                filledCount++;
              }
            }
            if (latestScanData.recipientName) {
              const payeeOptions = getDebitPayeeOptions(updated.categoryKey || "");
              const knownDebitParties = payeeOptions.map((o) => o.label);
              const fitted = matchPayeeString(latestScanData.recipientName, knownDebitParties);
              updated.recipientName = fitted;
              const matchedOpt = payeeOptions.find((o) => o.label.toLowerCase() === fitted.toLowerCase());
              if (matchedOpt?.employeeId) {
                updated.recipientEmployeeId = matchedOpt.employeeId;
              }
              filledCount++;
            }
            if (latestScanData.paymentMode) {
              const matchedMode = PAYMENT_MODES.find(
                (m) => m.toLowerCase() === latestScanData.paymentMode?.toLowerCase()
              );
              if (matchedMode) {
                updated.paymentMode = matchedMode;
                filledCount++;
              }
            }
            if (latestScanData.referenceCode && latestScanData.referenceCode.trim()) {
              const refStr = `Ref: ${latestScanData.referenceCode.trim()}`;
              updated.remarks = prev.remarks && prev.remarks.trim() !== ""
                ? prev.remarks.includes(latestScanData.referenceCode.trim())
                  ? prev.remarks
                  : `${prev.remarks} · ${refStr}`
                : refStr;
            }
            return updated;
          });
          if (filledCount > 0) {
            setAiScanStatus("Auto-filled from upload! Please verify details.");
          } else {
            setAiScanStatus("Details fetched. Please verify details.");
          }
        } else {
          if (scanErrorMessage) {
            if (/429|quota|rate limit|RESOURCE_EXHAUSTED/i.test(scanErrorMessage)) {
              setAiScanStatus("AI rate limit reached. Please wait a moment.");
            } else if (/503|500|UNAVAILABLE|busy/i.test(scanErrorMessage)) {
              setAiScanStatus("AI service temporarily busy on Google Cloud. Please try again shortly.");
            } else if (/timed out/i.test(scanErrorMessage)) {
              setAiScanStatus("Scan timed out. Please enter details manually.");
            } else {
              setAiScanStatus("Could not auto-fill from this file. Please enter details manually.");
            }
          } else {
            setAiScanStatus("Could not auto-fill from this file. Please enter details manually.");
          }
        }
      }
    } catch (err: any) {
      console.warn("[Auto-Fill Exception]", err);
      if (err?.name === "TimeoutError" || err?.name === "AbortError") {
        setAiScanStatus("Scan timed out. Please enter details manually.");
      } else {
        setAiScanStatus("Could not auto-fill from this file. Please enter details manually.");
      }
    } finally {
      setAiScanningTarget(null);
    }
  };

  const removeReceiptKey = (idxToRemove: number, target: "CREDIT" | "DEBIT" | "EDIT") => {
    if (target === "CREDIT") {
      setCreditReceiptKeys((prev) => prev.filter((_, i) => i !== idxToRemove));
    } else if (target === "DEBIT") {
      setDebitReceiptKeys((prev) => prev.filter((_, i) => i !== idxToRemove));
    } else {
      setEditReceiptKeys((prev) => prev.filter((_, i) => i !== idxToRemove));
    }
  };

  // Open transaction detail modal
  const openTransactionModal = async (tx: UnifiedTransaction, initialTab: "overview" | "edit" = "overview") => {
    setSelectedTx(tx);
    setDetailTab(activeTab === "HISTORY" ? "overview" : initialTab);
    
    setModalNotice("");
    setModalError("");
    setDetailLoading(true);

    const keys = (tx.receiptKey || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    setEditReceiptKeys(keys);

    try {
      const endpoint =
        tx.entryType === "CREDIT"
          ? `/company-accounts/credits/${tx.id}`
          : `/company-accounts/debits/${tx.id}`;
      const data = await apiRequest<any>(endpoint);
      setTxDetails(data);

      const rawEmpId = data?.recipientEmployeeId || data?.recipientEmployee?.id || tx.employee?.id || "";
      let resolvedEmpId = rawEmpId;
      if (!resolvedEmpId && tx.partyName) {
        const norm = tx.partyName.trim().toLowerCase();
        const found = employees.find((e) => e.name.trim().toLowerCase() === norm);
        if (found) resolvedEmpId = found.id;
      }

      setEditForm({
        date: tx.date ? tx.date.slice(0, 10) : "",
        amount: String(tx.amount || ""),
        transactionCharge: String(tx.transactionCharge || "0"),
        categoryKey: tx.categoryKey || "",
        particular: tx.particular || "",
        paymentMode: tx.paymentMode || "NEFT",
        location: tx.location || "",
        partyName: tx.partyName || "",
        recipientEmployeeId: resolvedEmpId,
        periodicBillId: data?.periodicBillId || data?.periodicBill?.id || tx.periodicBill?.id || "",
        projectId: data?.projectId || tx.projectId || data?.project?.id || "",
        remarks: tx.remarks || "",
      });
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message : "Failed to load transaction details");
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTx) return;
    if (!editForm.amount || parseFloat(editForm.amount) <= 0) {
      setModalError("A valid positive amount is required.");
      return;
    }
    if (!editForm.particular.trim()) {
      setModalError("Particulars is required.");
      return;
    }
    if (!editForm.partyName.trim()) {
      setModalError(selectedTx.entryType === "CREDIT" ? "Received From (Client / Party) is required." : "Paid To (Payee / Vendor) is required.");
      return;
    }
    if (!editForm.paymentMode.trim()) {
      setModalError("Payment Mode is required.");
      return;
    }
    if (selectedTx.entryType === "DEBIT" && editForm.categoryKey === "Salary" && !editForm.recipientEmployeeId) {
      setModalError("Please select a valid employee from the list for Salary.");
      return;
    }

    setSaveLoading(true);
    setModalError("");
    setModalNotice("");

    const photoKeysJoined = editReceiptKeys.join(",") || null;

    try {
      if (selectedTx.entryType === "CREDIT") {
        await apiRequest(`/company-accounts/credits/${selectedTx.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            date: editForm.date,
            amount: parseFloat(editForm.amount),
            transactionCharge: parseFloat(editForm.transactionCharge || "0"),
            categoryKey: editForm.categoryKey,
            particular: editForm.particular,
            paymentMode: editForm.paymentMode,
            location: editForm.location || null,
            receivedFrom: editForm.partyName,
            projectId: isEditProjectCategory ? editForm.projectId || null : null,
            remarks: editForm.remarks || null,
            receiptKey: photoKeysJoined,
            receiptPhotoKey: photoKeysJoined,
          }),
        });
      } else {
        await apiRequest(`/company-accounts/debits/${selectedTx.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            date: editForm.date,
            amount: parseFloat(editForm.amount),
            transactionCharge: parseFloat(editForm.transactionCharge || "0"),
            categoryKey: editForm.categoryKey,
            particular: editForm.particular,
            paymentMode: editForm.paymentMode,
            location: editForm.location || null,
            recipientName: editForm.partyName,
            recipientEmployeeId: editForm.recipientEmployeeId || null,
            periodicBillId: isPeriodicBillCategory(editForm.categoryKey) ? editForm.periodicBillId || null : null,
            projectId: isEditProjectCategory ? editForm.projectId || null : null,
            remarks: editForm.remarks || null,
            receiptKey: photoKeysJoined,
            invoicePhotoKey: photoKeysJoined,
          }),
        });
      }

      setModalNotice("Transaction updated successfully!");
      const endpoint =
        selectedTx.entryType === "CREDIT"
          ? `/company-accounts/credits/${selectedTx.id}`
          : `/company-accounts/debits/${selectedTx.id}`;
      const freshData = await apiRequest<any>(endpoint);
      setTxDetails(freshData);
      void loadSummary();
      void loadTransactions();
      setTimeout(() => setModalNotice(""), 3500);
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message : "Failed to save updates");
    } finally {
      setSaveLoading(false);
    }
  };

  const handleDeleteTransaction = async () => {
    if (!selectedTx) return;
    setDeleteLoading(true);
    try {
      const endpoint =
        selectedTx.entryType === "CREDIT"
          ? `/company-accounts/credits/${selectedTx.id}`
          : `/company-accounts/debits/${selectedTx.id}`;
      await apiRequest(endpoint, { method: "DELETE" });

      setDeleteConfirmOpen(false);
      setSelectedTx(null);
      setNotice("Transaction deleted successfully.");
      void loadSummary();
      void loadTransactions();
      setTimeout(() => setNotice(""), 3500);
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message : "Failed to delete transaction");
    } finally {
      setDeleteLoading(false);
    }
  };

  // Submit New Credit
  const handleAddCreditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!creditForm.amount || parseFloat(creditForm.amount) <= 0) {
      setCreditFormError("A valid positive amount is required.");
      return;
    }
    if (!creditForm.particular.trim()) {
      setCreditFormError("Particulars / reason for inflow is required.");
      return;
    }
    if (!creditForm.receivedFrom.trim()) {
      setCreditFormError("Received From (Client / Party) is required.");
      return;
    }
    if (!creditForm.paymentMode.trim()) {
      setCreditFormError("Payment Mode is required.");
      return;
    }
    if (isCreditProjectPayment && !creditForm.projectId) {
      setCreditFormError("Selecting a project is mandatory for Project Payment category.");
      return;
    }

    setCreditSubmitting(true);
    setCreditFormError("");

    const photoKeysJoined = creditReceiptKeys.join(",") || undefined;

    try {
      await apiRequest("/company-accounts/credits", {
        method: "POST",
        body: JSON.stringify({
          date: creditForm.date,
          amount: parseFloat(creditForm.amount),
          transactionCharge: parseFloat(creditForm.transactionCharge || "0"),
          categoryKey: creditForm.categoryKey,
          particular: creditForm.particular.trim(),
          paymentMode: creditForm.paymentMode,
          location: creditForm.location.trim() || undefined,
          receivedFrom: creditForm.receivedFrom.trim() || undefined,
          fromEmployeeId: creditForm.fromEmployeeId || undefined,
          projectId: isCreditProjectPayment ? creditForm.projectId || undefined : undefined,
          remarks: creditForm.remarks.trim() || undefined,
          receiptKey: photoKeysJoined,
          receiptPhotoKey: photoKeysJoined,
        }),
      });

      setIsAddCreditOpen(false);
      setNotice("Credit inflow recorded successfully!");
      setCreditReceiptKeys([]);
      setCreditForm({
        date: new Date().toISOString().slice(0, 10),
        amount: "",
        transactionCharge: "0",
        categoryKey: creditCategories[0]?.key || "Project Payment",
        particular: "",
        paymentMode: "Bank Transfer",
        location: "",
        receivedFrom: "",
        fromEmployeeId: "",
        projectId: "",
        remarks: "",
      });

      void loadSummary();
      void loadTransactions();
      setTimeout(() => setNotice(""), 3500);
    } catch (err: unknown) {
      setCreditFormError(err instanceof Error ? err.message : "Failed to record credit.");
    } finally {
      setCreditSubmitting(false);
    }
  };

  // Submit New Debit
  const handleAddDebitSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!debitForm.amount || parseFloat(debitForm.amount) <= 0) {
      setDebitFormError("A valid positive amount is required.");
      return;
    }
    if (!debitForm.particular.trim()) {
      setDebitFormError("Particulars / reason for expense is required.");
      return;
    }
    if (!debitForm.recipientName.trim()) {
      setDebitFormError("Paid To (Payee / Vendor) is required.");
      return;
    }
    if (!debitForm.paymentMode.trim()) {
      setDebitFormError("Payment Mode is required.");
      return;
    }
    if (debitForm.categoryKey === "Salary") {
      if (!debitForm.recipientEmployeeId) {
        setDebitFormError("Please select a valid employee from the list for Salary.");
        return;
      }
    }
    if (debitForm.categoryKey === "Fund Transfer") {
      if (
        !debitForm.recipientEmployeeId &&
        debitForm.recipientName !== "RCX00000 RCX LIGHT PRIVATE LIMITED" &&
        debitForm.recipientName !== "RCX LIGHT PVT. LTD. (RCX00000)"
      ) {
        setDebitFormError("Please select a recipient employee or RCX Light Company Account for Fund Transfer.");
        return;
      }
    }

    setDebitSubmitting(true);
    setDebitFormError("");

    const photoKeysJoined = debitReceiptKeys.join(",") || undefined;

    try {
      await apiRequest("/company-accounts/debits", {
        method: "POST",
        body: JSON.stringify({
          date: debitForm.date,
          amount: parseFloat(debitForm.amount),
          transactionCharge: parseFloat(debitForm.transactionCharge || "0"),
          categoryKey: debitForm.categoryKey,
          particular: debitForm.particular.trim(),
          paymentMode: debitForm.paymentMode,
          location: debitForm.location.trim() || undefined,
          recipientName: debitForm.recipientName.trim() || undefined,
          recipientEmployeeId: debitForm.recipientEmployeeId || undefined,
          periodicBillId: isPeriodicBillCategory(debitForm.categoryKey) && debitForm.periodicBillId ? debitForm.periodicBillId : undefined,
          projectId: isDebitProjectCategory ? debitForm.projectId || undefined : undefined,
          remarks: debitForm.remarks.trim() || undefined,
          receiptKey: photoKeysJoined,
          invoicePhotoKey: photoKeysJoined,
        }),
      });

      setIsAddDebitOpen(false);
      setNotice("Company direct debit recorded successfully!");
      setDebitReceiptKeys([]);
      setDebitForm({
        date: new Date().toISOString().slice(0, 10),
        amount: "",
        transactionCharge: "0",
        categoryKey: expenseCategories[0]?.key || "Office Expense",
        particular: "",
        paymentMode: "UPI",
        location: "",
        recipientName: "",
        recipientEmployeeId: "",
        periodicBillId: "",
        projectId: "",
        remarks: "",
      });

      void loadSummary();
      void loadTransactions();
      setTimeout(() => setNotice(""), 3500);
    } catch (err: unknown) {
      setDebitFormError(err instanceof Error ? err.message : "Failed to record debit.");
    } finally {
      setDebitSubmitting(false);
    }
  };

  const handleAutoLinkDebits = async () => {
    if (
      !window.confirm(
        "Scan unlinked debit records (Salary, Wages, Rent, Bills) and automatically link them to their employees or periodic bills by name matching?"
      )
    ) {
      return;
    }
    setLinkingHistoricalDebits(true);
    try {
      const res = await apiRequest<{
        totalFound: number;
        linkedToEmployee: number;
        linkedToPeriodicBill: number;
        unmatched: number;
      }>("/company-accounts/link-historical-debits", {
        method: "POST",
      });
      setNotice(
        `Auto-linked ${res.linkedToEmployee} employee record(s) and ${res.linkedToPeriodicBill} periodic bill(s)!`
      );
      void loadSummary();
      void loadTransactions();
      setTimeout(() => setNotice(""), 6000);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to link historical records.");
    } finally {
      setLinkingHistoricalDebits(false);
    }
  };

  // ── Access Denied View ──
  if (!canAccessApp) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center bg-slate-50 p-6 text-center shadow-xl border-x border-slate-200">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 border border-amber-200 mb-4 shadow-sm">
          <AlertTriangle size={28} />
        </div>
        <h2 className="text-xl font-bold text-slate-900">Company Accounts Restricted</h2>
        <p className="mt-2 text-xs text-slate-600 leading-relaxed">
          Your account does not have permission to access company bank ledger transactions.
          Please contact your administrator to request `apps.accounts.self` or `company_accounts.read` permissions.
        </p>
        <div className="mt-6">
          <Link href="/app" className={buttonSecondary}>
            <ArrowLeft size={16} />
            <span>Return to Apps</span>
          </Link>
        </div>
      </div>
    );
  }

  // ── Mobile-First PWA Viewport ──
  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col bg-slate-50 text-slate-900 shadow-xl border-x border-slate-200">
      {/* ── Top Mobile Header (Matching Expense App) ── */}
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
              <Landmark size={15} className="text-blue-600" />
              Company Accounts
            </h1>
            <p className="text-[11px] text-slate-500 font-medium">
              {user?.displayName || "Main Current Account"}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => loadAll()}
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 transition cursor-pointer"
          title="Refresh Ledger"
        >
          <RefreshCw size={18} className={summaryLoading || feedLoading ? "animate-spin text-blue-600" : ""} />
        </button>
      </header>

      {/* ── Notice & Error Banners ── */}
      {notice && (
        <div className="m-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-800 flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="m-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800 flex items-center gap-2 animate-in fade-in">
          <AlertTriangle size={16} className="text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* ── Main Scrollable Body ── */}
      <main className="flex-1 overflow-y-auto pb-24">
        {/* ── TAB 1: CREDITS (RECENT INFLOWS) ── */}
        {activeTab === "CREDITS" && (
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
                  Recent Credits
                </span>
                <span className="text-[10px] text-emerald-600 font-semibold">Submitted in last 5 days</span>
              </div>
              <span className="text-xs text-slate-400 font-medium">
                {feedTotal} recorded
              </span>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="absolute left-3 top-2.5 text-slate-400" size={16} />
              <input
                type="text"
                placeholder="Search credits by particular, party..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-8 text-xs placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-emerald-500 shadow-2xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {/* Inflows List */}
            {feedLoading ? (
              <div className="py-12 text-center text-xs text-slate-400">Loading credits...</div>
            ) : transactions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center bg-white space-y-2">
                <Coins className="mx-auto h-8 w-8 text-slate-300" />
                <p className="text-sm font-semibold text-slate-700">No credits found</p>
                <p className="text-xs text-slate-400">
                  {searchQuery ? "No matches for your search." : "Tap (+) to log an incoming bank credit."}
                </p>
              </div>
            ) : (
              transactions.map((tx, idx) => (
                <div
                  key={tx.id || tx.code || `tx-${idx}`}
                  onClick={() => openTransactionModal(tx)}
                  className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs space-y-2 transition hover:border-emerald-400 hover:shadow-md cursor-pointer active:scale-[0.99] group"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-slate-900 group-hover:text-emerald-700 transition truncate">
                          {tx.particular || tx.categoryKey}
                        </span>
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          {tx.categoryKey}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-500 block mt-0.5">
                        {displayDate(tx.date)} · {tx.paymentMode}
                        {tx.location ? ` · ${tx.location}` : ""}
                      </span>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-base font-extrabold text-emerald-600 font-mono">
                        +{formatCurrency(tx.amount)}
                      </span>
                    </div>
                  </div>

                  {tx.partyName && (
                    <div className="rounded-lg bg-emerald-50/70 px-2.5 py-1 text-[11px] font-semibold text-emerald-900 flex items-center justify-between">
                      <span className="truncate">From: {tx.partyName}</span>
                    </div>
                  )}

                  {tx.projectName && (
                    <div className="rounded-lg bg-blue-50/70 px-2.5 py-1 text-[11px] font-medium text-blue-800 flex items-center justify-between">
                      <span className="truncate">Project: {tx.projectName}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-[11px]">
                    <div className="flex items-center gap-1.5 text-slate-500 font-medium text-[11px] min-w-0" title={`Submitted by ${tx.createdByName || "System"}`}>
                      <User size={12} className="text-slate-400 shrink-0" />
                      <span className="truncate max-w-[170px]">By: {tx.createdByName || "System"}</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {canManage && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void openTransactionModal(tx, "edit");
                          }}
                          className="rounded-lg p-1 text-slate-500 hover:bg-emerald-50 hover:text-emerald-700 transition cursor-pointer"
                          title="Edit Record"
                        >
                          <Edit3 size={14} />
                        </button>
                      )}
                      <span className="text-emerald-600 font-semibold flex items-center gap-0.5 text-[11px]">
                        Details <ChevronRight size={13} />
                      </span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* ── TAB 2: DEBITS (RECENT OUTFLOWS) ── */}
        {activeTab === "DEBITS" && (
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
                  Recent Debits
                </span>
                <span className="text-[10px] text-rose-600 font-semibold">Submitted in last 5 days</span>
              </div>
              <div className="flex items-center gap-2">
                {canManage && (
                  <button
                    type="button"
                    disabled={linkingHistoricalDebits}
                    onClick={handleAutoLinkDebits}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 transition shadow-2xs cursor-pointer disabled:opacity-50"
                    title="Scan and auto-link historical unlinked debits by matching employee and bill names"
                  >
                    <RefreshCw size={11} className={linkingHistoricalDebits ? "animate-spin text-blue-600" : "text-slate-500"} />
                    <span>{linkingHistoricalDebits ? "Linking..." : "Link Past Debits"}</span>
                  </button>
                )}
                <span className="text-xs text-slate-400 font-medium">
                  {feedTotal} recorded
                </span>
              </div>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="absolute left-3 top-2.5 text-slate-400" size={16} />
              <input
                type="text"
                placeholder="Search debits by particular, payee..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-8 text-xs placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-rose-500 shadow-2xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {/* Debits List */}
            {feedLoading ? (
              <div className="py-12 text-center text-xs text-slate-400">Loading debits...</div>
            ) : transactions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center bg-white space-y-2">
                <Receipt className="mx-auto h-8 w-8 text-slate-300" />
                <p className="text-sm font-semibold text-slate-700">No debits found</p>
                <p className="text-xs text-slate-400">
                  {searchQuery ? "No matches for your search." : "Tap (+) to log a company direct debit."}
                </p>
              </div>
            ) : (
              transactions.map((tx, idx) => (
                <div
                  key={tx.id || tx.code || `tx-${idx}`}
                  onClick={() => openTransactionModal(tx)}
                  className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs space-y-2 transition hover:border-rose-400 hover:shadow-md cursor-pointer active:scale-[0.99] group"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-slate-900 group-hover:text-rose-700 transition truncate">
                          {tx.particular || tx.categoryKey}
                        </span>
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800">
                          {tx.categoryKey}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-500 block mt-0.5">
                        {displayDate(tx.date)} · {tx.paymentMode}
                        {tx.location ? ` · ${tx.location}` : ""}
                      </span>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-base font-extrabold text-rose-600 font-mono">
                        −{formatCurrency(tx.amount)}
                      </span>
                    </div>
                  </div>

                  {(tx.employee || tx.partyName) && (
                    <div className="rounded-lg bg-rose-50/70 px-2.5 py-1 text-[11px] font-semibold text-rose-900 flex items-center justify-between">
                      <span className="truncate flex items-center gap-1.5">
                        <User size={11} className="text-rose-600 shrink-0" />
                        <span>Paid To: {tx.partyName || tx.employee?.name}</span>
                        {tx.employee?.employeeNumber ? (
                          <span className="font-mono text-[10px] text-rose-700 bg-rose-100 px-1 py-0.5 rounded">
                            RCX{String(tx.employee.employeeNumber).padStart(5, "0")}
                          </span>
                        ) : null}
                      </span>
                    </div>
                  )}

                  {tx.periodicBill && (
                    <div className="rounded-lg bg-blue-50/70 px-2.5 py-1 text-[11px] font-medium text-blue-900 flex items-center justify-between">
                      <span className="truncate flex items-center gap-1.5">
                        <CalendarClock size={11} className="text-blue-600 shrink-0" />
                        <span>Bill #{tx.periodicBill.billNumber} · {tx.periodicBill.name}</span>
                      </span>
                    </div>
                  )}

                  {tx.projectName && (
                    <div className="rounded-lg bg-blue-50/70 px-2.5 py-1 text-[11px] font-medium text-blue-800 flex items-center justify-between">
                      <span className="truncate">Project: {tx.projectName}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-[11px]">
                    <div className="flex items-center gap-1.5 text-slate-500 font-medium text-[11px] min-w-0" title={`Submitted by ${tx.createdByName || "System"}`}>
                      <User size={12} className="text-slate-400 shrink-0" />
                      <span className="truncate max-w-[170px]">By: {tx.createdByName || "System"}</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {canManage && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void openTransactionModal(tx, "edit");
                          }}
                          className="rounded-lg p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-700 transition cursor-pointer"
                          title="Edit Record"
                        >
                          <Edit3 size={14} />
                        </button>
                      )}
                      <span className="text-rose-600 font-semibold flex items-center gap-0.5 text-[11px]">
                        Details <ChevronRight size={13} />
                      </span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* ── TAB 3: COMBINED HISTORY ── */}
        {activeTab === "HISTORY" && (
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
                  Combined History
                </span>
                <span className="text-[10px] text-blue-600 font-semibold">
                  All Bank Account Activity
                </span>
              </div>
              <span className="text-xs text-slate-400 font-medium">
                {feedTotal} total
              </span>
            </div>

            {/* Quick Filter Segment Pills (Clean Labels Without Dynamic Counts) */}
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-200/80">
              <button
                type="button"
                onClick={() => setHistoryTypeFilter("ALL")}
                className={`py-1.5 text-xs font-bold rounded-lg transition cursor-pointer ${
                  historyTypeFilter === "ALL"
                    ? "bg-white text-slate-900 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setHistoryTypeFilter("CREDIT")}
                className={`py-1.5 text-xs font-bold rounded-lg transition cursor-pointer ${
                  historyTypeFilter === "CREDIT"
                    ? "bg-white text-emerald-700 shadow-2xs"
                    : "text-slate-600 hover:text-emerald-700"
                }`}
              >
                Credits
              </button>
              <button
                type="button"
                onClick={() => setHistoryTypeFilter("DEBIT")}
                className={`py-1.5 text-xs font-bold rounded-lg transition cursor-pointer ${
                  historyTypeFilter === "DEBIT"
                    ? "bg-white text-rose-700 shadow-2xs"
                    : "text-slate-600 hover:text-rose-700"
                }`}
              >
                Debits
              </button>
            </div>

            {/* Search Input & Records Per Page */}
            <div className="space-y-2">
              <div className="relative">
                <Search className="absolute left-3 top-2.5 text-slate-400" size={16} />
                <input
                  type="text"
                  placeholder="Search history by code, particular, party..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setHistoryPage(1);
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-8 text-xs placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-500 shadow-2xs"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setHistoryPage(1);
                    }}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 px-1 text-xs text-slate-500">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-medium text-slate-500">Records per page:</span>
                  <select
                    value={historyPageSize}
                    onChange={(e) => {
                      setHistoryPageSize(Number(e.target.value));
                      setHistoryPage(1);
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-xs font-semibold text-slate-700 shadow-2xs focus:ring-1 focus:ring-blue-500 cursor-pointer"
                  >
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                  </select>
                </div>
                <span className="text-[11px] font-medium text-slate-400">
                  Page {historyPage} of {Math.max(1, Math.ceil(feedTotal / historyPageSize))}
                </span>
              </div>
            </div>

            {/* History Feed List */}
            {feedLoading ? (
              <div className="py-12 text-center text-xs text-slate-400">Loading history...</div>
            ) : transactions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center bg-white space-y-2">
                <HistoryIcon className="mx-auto h-8 w-8 text-slate-300" />
                <p className="text-sm font-semibold text-slate-700">No transactions recorded</p>
                <p className="text-xs text-slate-400">
                  {searchQuery ? "No matches for your search query." : "No transactions match your current filter."}
                </p>
              </div>
            ) : (
              transactions.map((tx, idx) => {
                const isCredit = tx.entryType === "CREDIT";
                return (
                  <div
                    key={tx.id || tx.code || `tx-${idx}`}
                    onClick={() => openTransactionModal(tx)}
                    className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs space-y-2 transition hover:border-blue-400 hover:shadow-md cursor-pointer active:scale-[0.99] group"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md font-bold text-[11px] ${
                              isCredit
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-rose-100 text-rose-800"
                            }`}
                          >
                            {isCredit ? "+" : "−"}
                          </span>
                          <span className="text-sm font-bold text-slate-900 group-hover:text-blue-600 transition truncate">
                            {tx.particular || tx.categoryKey}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              isCredit
                                ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                                : "bg-rose-50 text-rose-800 border border-rose-200"
                            }`}
                          >
                            {tx.categoryKey}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-500 block mt-0.5">
                          {displayDate(tx.date)} · {tx.paymentMode}
                          {tx.partyName || tx.employee?.name ? ` · ${tx.partyName || tx.employee?.name}` : ""}
                          {tx.employee?.employeeNumber ? ` (RCX${String(tx.employee.employeeNumber).padStart(5, "0")})` : ""}
                        </span>
                      </div>

                      <div className="text-right shrink-0">
                        <span
                          className={`text-base font-extrabold font-mono ${
                            isCredit ? "text-emerald-600" : "text-rose-600"
                          }`}
                        >
                          {isCredit ? "+" : "−"}{formatCurrency(tx.amount)}
                        </span>
                      </div>
                    </div>

                    {tx.periodicBill && (
                      <div className="rounded-lg bg-blue-50/70 px-2.5 py-1 text-[11px] font-medium text-blue-900 flex items-center justify-between">
                        <span className="truncate flex items-center gap-1.5">
                          <CalendarClock size={11} className="text-blue-600 shrink-0" />
                          <span>Bill #{tx.periodicBill.billNumber} · {tx.periodicBill.name}</span>
                        </span>
                      </div>
                    )}

                    {tx.projectName && (
                      <div className="rounded-lg bg-blue-50/70 px-2.5 py-1 text-[11px] font-medium text-blue-800 flex items-center justify-between">
                        <span className="truncate">Project: {tx.projectName}</span>
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-[11px]">
                      <div className="flex items-center gap-1.5 text-slate-500 font-medium text-[11px] min-w-0" title={`Submitted by ${tx.createdByName || "System"}`}>
                        <User size={12} className="text-slate-400 shrink-0" />
                        <span className="truncate max-w-[170px]">By: {tx.createdByName || "System"}</span>
                      </div>
                      <span className="text-blue-600 font-semibold flex items-center gap-0.5 text-[11px]">
                        Details <ChevronRight size={13} />
                      </span>
                    </div>
                  </div>
                );
              })
            )}

            {/* Pagination Navigation Footer */}
            {feedTotal > 0 && (
              <div className="flex items-center justify-between border-t border-slate-200 pt-3 pb-6 px-1">
                <span className="text-xs font-semibold text-slate-600">
                  Page {historyPage} of {Math.max(1, Math.ceil(feedTotal / historyPageSize))} ({feedTotal} records)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={historyPage <= 1}
                    onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition active:scale-95"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={historyPage >= Math.ceil(feedTotal / historyPageSize)}
                    onClick={() => setHistoryPage((p) => p + 1)}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition active:scale-95"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── TAB 4: BALANCE & ACCOUNT OVERVIEW ── */}
        {activeTab === "BALANCE" && (
          <div className="p-4 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
                  Account Balances
                </h2>
                <span className="text-[11px] text-slate-400 font-medium">
                  Current Liquid & Fund Status
                </span>
              </div>
              <button
                type="button"
                onClick={handleOpenOpeningBalanceModal}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 shadow-2xs transition cursor-pointer"
                title="Configure Opening Balances"
              >
                <Settings size={13} className="text-slate-500" />
                <span>Opening Balance</span>
              </button>
            </div>

            {/* Three Clean Cards */}
            <div className="space-y-3">
              {/* Card 1: Bank Balance */}
              <div className="rounded-2xl border border-blue-200 bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                      <Landmark size={18} />
                    </div>
                    <div>
                      <span className="text-xs font-bold text-slate-800 block">
                        Bank Balance
                      </span>
                      <span className="text-[10px] text-slate-400 font-medium">
                        RCX Current Account
                      </span>
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex items-baseline justify-between">
                  <p className="text-2xl font-black font-mono text-blue-950">
                    {summaryLoading ? "..." : formatCurrency(summary?.liveBalance)}
                  </p>
                  <span className="text-[11px] text-slate-500 font-medium">
                    Opening: {formatCurrency(summary?.openingBalance)}
                  </span>
                </div>
              </div>

              {/* Card 2: Cash Balance */}
              <div className="rounded-2xl border border-indigo-200 bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                      <Wallet size={18} />
                    </div>
                    <div>
                      <span className="text-xs font-bold text-slate-800 block">
                        Cash Balance
                      </span>
                      <span className="text-[10px] text-slate-400 font-medium">
                        Cash in Hand Register
                      </span>
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex items-baseline justify-between">
                  <p className="text-2xl font-black font-mono text-indigo-950">
                    {summaryLoading ? "..." : formatCurrency(summary?.liveCashBalance)}
                  </p>
                  <span className="text-[11px] text-slate-500 font-medium">
                    Opening: {formatCurrency(summary?.openingCashBalance)}
                  </span>
                </div>
              </div>

              {/* Card 3: Employee Fund Balance */}
              <div className="rounded-2xl border border-amber-200 bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                      <Users size={18} />
                    </div>
                    <div>
                      <span className="text-xs font-bold text-slate-800 block">
                        Employee Fund Balance
                      </span>
                      <span className="text-[10px] text-slate-400 font-medium">
                        Current Ledger Net
                      </span>
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex items-baseline justify-between">
                  <p className="text-2xl font-black font-mono text-amber-950">
                    {summaryLoading ? "..." : formatCurrency(summary?.employeeFundBalance ?? -24141.18)}
                  </p>
                  <span className="text-[11px] text-slate-500 font-medium">
                    Staff Fund Net
                  </span>
                </div>
              </div>

              {/* Card 4: Combined Balance on Bottom */}
              <div className="rounded-2xl border border-slate-300 bg-slate-900 text-white p-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-800 text-amber-400">
                      <Coins size={18} />
                    </div>
                    <div>
                      <span className="text-xs font-bold text-slate-200 block">
                        Combined Balance
                      </span>
                      <span className="text-[10px] text-slate-400 font-medium">
                        Bank + Cash + Employee Fund
                      </span>
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex items-baseline justify-between">
                  <p className="text-2xl font-black font-mono text-white">
                    {summaryLoading ? "..." : formatCurrency(summary?.totalBalance ?? ((summary?.liveBalance || 0) + (summary?.liveCashBalance || 0) + (summary?.employeeFundBalance ?? -24141.18)))}
                  </p>
                  <span className="text-[11px] text-slate-400 font-medium">
                    Total Liquidity
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ── Floating Action Button (FAB) ── */}
      {canCreate && (
        <>
          {activeTab === "CREDITS" ? (
            <button
              type="button"
              onClick={openAddCreditModal}
              className="fixed bottom-20 right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-white shadow-xl hover:bg-emerald-700 active:scale-95 transition cursor-pointer"
              title="Add Credit Inflow"
            >
              <Plus size={28} />
            </button>
          ) : activeTab === "DEBITS" ? (
            <button
              type="button"
              onClick={openAddDebitModal}
              className="fixed bottom-20 right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-rose-600 text-white shadow-xl hover:bg-rose-700 active:scale-95 transition cursor-pointer"
              title="Add Debit Outflow"
            >
              <Plus size={28} />
            </button>
          ) : null}
        </>
      )}

      {/* ── FAB Action Picker Sheet ── */}
      {isFabMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 sm:p-4 backdrop-blur-xs animate-in fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsFabMenuOpen(false);
          }}
        >
          <div className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl space-y-3 animate-in slide-in-from-bottom-6">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Record New Transaction
              </span>
              <button
                type="button"
                onClick={() => setIsFabMenuOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setIsFabMenuOpen(false);
                openAddCreditModal();
              }}
              className="w-full flex items-center justify-between p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 hover:bg-emerald-100 transition cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white">
                  <ArrowDownLeft size={20} />
                </span>
                <div className="text-left">
                  <p className="text-sm font-bold">Record Credit (Deposit)</p>
                  <p className="text-[11px] text-emerald-700">Bank inflow, client payment, funding</p>
                </div>
              </div>
              <ChevronRight size={16} className="text-emerald-600" />
            </button>

            <button
              type="button"
              onClick={() => {
                setIsFabMenuOpen(false);
                openAddDebitModal();
              }}
              className="w-full flex items-center justify-between p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 hover:bg-rose-100 transition cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-600 text-white">
                  <ArrowUpRight size={20} />
                </span>
                <div className="text-left">
                  <p className="text-sm font-bold">Record Debit (Disbursement)</p>
                  <p className="text-[11px] text-rose-700">Company direct spend, vendor payout, bill</p>
                </div>
              </div>
              <ChevronRight size={16} className="text-rose-600" />
            </button>
          </div>
        </div>
      )}

      {/* ── Bottom Mobile Sticky Navigation ── */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 mx-auto max-w-md border-t border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="grid grid-cols-4 py-2">
          <button
            type="button"
            onClick={() => setActiveTab("CREDITS")}
            className={`flex flex-col items-center gap-1 text-[11px] font-semibold transition cursor-pointer ${
              activeTab === "CREDITS" ? "text-emerald-600" : "text-slate-500 hover:text-slate-900"
            }`}
          >
            <Coins size={18} />
            <span>Credits</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("DEBITS")}
            className={`flex flex-col items-center gap-1 text-[11px] font-semibold transition cursor-pointer ${
              activeTab === "DEBITS" ? "text-rose-600" : "text-slate-500 hover:text-slate-900"
            }`}
          >
            <Receipt size={18} />
            <span>Debits</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("HISTORY")}
            className={`flex flex-col items-center gap-1 text-[11px] font-semibold transition cursor-pointer ${
              activeTab === "HISTORY" ? "text-blue-600" : "text-slate-500 hover:text-slate-900"
            }`}
          >
            <HistoryIcon size={18} />
            <span>History</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("BALANCE")}
            className={`flex flex-col items-center gap-1 text-[11px] font-semibold transition cursor-pointer ${
              activeTab === "BALANCE" ? "text-indigo-600" : "text-slate-500 hover:text-slate-900"
            }`}
          >
            <Wallet size={18} />
            <span>Balance</span>
          </button>
        </div>
      </nav>

      {/* ── DETAILED RECORD VIEW MODAL ── */}
      {selectedTx && (() => {
        const isCredit = selectedTx.entryType === "CREDIT";
        const receiptPhotos = (selectedTx.receiptKey || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);

        return (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-2xs p-0 sm:p-4 animate-in fade-in">
            <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-5 sm:p-6 shadow-2xl max-h-[92vh] overflow-y-auto space-y-4">
              {/* Modal Header */}
              <div className="flex items-start justify-between border-b border-slate-100 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        isCredit
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-rose-100 text-rose-800"
                      }`}
                    >
                      {isCredit ? <ArrowDownLeft size={12} /> : <ArrowUpRight size={12} />}
                      {isCredit ? "Bank Credit / Deposit" : "Direct Company Debit"}
                    </span>
                    {selectedTx.code && (
                      <span className="font-mono text-[10px] text-slate-400 font-bold">
                        {selectedTx.code}
                      </span>
                    )}
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 mt-1">
                    {selectedTx.particular || (isCredit ? "Incoming Credit" : "Company Expense")}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedTx(null)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Notice & Error inside modal */}
              {modalNotice && (
                <div className="rounded-xl bg-emerald-50 p-2.5 text-xs font-semibold text-emerald-800 border border-emerald-200 flex items-center gap-2">
                  <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                  <span>{modalNotice}</span>
                </div>
              )}
              {modalError && (
                <div className="rounded-xl bg-rose-50 p-2.5 text-xs font-semibold text-rose-800 border border-rose-200 flex items-center gap-2">
                  <AlertTriangle size={15} className="text-rose-600 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              {/* Sub-tabs: Overview | Edit | Logs */}
              <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setDetailTab("overview")}
                  className={`flex-1 py-1.5 rounded-lg transition cursor-pointer ${
                    detailTab === "overview" ? "bg-white text-slate-900 shadow-2xs" : "text-slate-600"
                  }`}
                >
                  Overview
                </button>
                {activeTab !== "HISTORY" && (canManage || isWithin5Days(selectedTx?.date, selectedTx?.createdAt)) && (
                  <button
                    type="button"
                    onClick={() => setDetailTab("edit")}
                    className={`flex-1 py-1.5 rounded-lg transition cursor-pointer ${
                      detailTab === "edit" ? "bg-white text-blue-700 shadow-2xs" : "text-slate-600"
                    }`}
                  >
                    Edit Record
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDetailTab("logs")}
                  className={`flex-1 py-1.5 rounded-lg transition cursor-pointer ${
                    detailTab === "logs" ? "bg-white text-slate-900 shadow-2xs" : "text-slate-600"
                  }`}
                >
                  Activity ({txDetails?.logs?.length || 0})
                </button>
              </div>

              {/* Financial Overview Card */}
              {detailTab === "overview" && (
                <div className="space-y-4">
                  <div
                    className={`rounded-2xl p-4 text-white shadow-md space-y-2 ${
                      isCredit
                        ? "bg-gradient-to-br from-emerald-950 to-slate-900"
                        : "bg-gradient-to-br from-rose-950 to-slate-900"
                    }`}
                  >
                    <div className="flex items-baseline justify-between">
                      <div>
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                          {isCredit ? "Credit Deposit Amount" : "Debit Outflow Amount"}
                        </span>
                        <p
                          className={`text-2xl font-black mt-0.5 ${
                            isCredit ? "text-emerald-400" : "text-rose-400"
                          }`}
                        >
                          {isCredit ? "+" : "−"}{formatCurrency(selectedTx.amount)}
                        </p>
                      </div>
                      {Boolean(selectedTx.transactionCharge) && (
                        <div className="text-right">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                            Txn Fee
                          </span>
                          <p className="text-sm font-bold text-amber-400">
                            -{formatCurrency(selectedTx.transactionCharge)}
                          </p>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-300 pt-2 border-t border-slate-700">
                      <span className="flex items-center gap-1.5">
                        <Calendar size={13} className="text-slate-400" />
                        {displayDate(selectedTx.date)}
                      </span>
                      <span className="rounded-md bg-white/10 px-2 py-0.5 font-medium text-slate-200">
                        {selectedTx.categoryKey}
                      </span>
                    </div>
                  </div>

                  {/* Details Grid */}
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-3.5 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 font-medium">Payment Mode</span>
                      <span className="font-semibold text-slate-900">{selectedTx.paymentMode}</span>
                    </div>
                    {selectedTx.partyName && (
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500 font-medium">
                          {isCredit ? "Received From" : "Paid To (Payee)"}
                        </span>
                        <span className="font-bold text-slate-900">{selectedTx.partyName}</span>
                      </div>
                    )}
                    {(txDetails?.recipientEmployee || selectedTx.employee) && (
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500 font-medium">Linked Staff</span>
                        <span className="font-bold text-slate-900">
                          {(txDetails?.recipientEmployee || selectedTx.employee)?.name}
                          {(txDetails?.recipientEmployee || selectedTx.employee)?.employeeNumber ? ` (RCX${String((txDetails?.recipientEmployee || selectedTx.employee)?.employeeNumber).padStart(5, "0")})` : ""}
                        </span>
                      </div>
                    )}
                    {(txDetails?.periodicBill || selectedTx.periodicBill) && (
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500 font-medium">Linked Periodic Bill</span>
                        <span className="font-bold text-blue-800">
                          {(txDetails?.periodicBill || selectedTx.periodicBill)?.name}
                          {(txDetails?.periodicBill || selectedTx.periodicBill)?.billNumber ? ` (#${(txDetails?.periodicBill || selectedTx.periodicBill)?.billNumber})` : ""}
                        </span>
                      </div>
                    )}
                    {selectedTx.location && (
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500 font-medium">Location</span>
                        <span className="font-semibold text-slate-900">{selectedTx.location}</span>
                      </div>
                    )}
                    {selectedTx.projectName && (
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500 font-medium">Project</span>
                        <span className="font-bold text-blue-600">{selectedTx.projectName}</span>
                      </div>
                    )}
                    {selectedTx.createdByName && (
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500 font-medium">Logged By</span>
                        <span className="font-semibold text-slate-700">{selectedTx.createdByName}</span>
                      </div>
                    )}
                    {selectedTx.remarks && (
                      <div className="pt-2 border-t border-slate-200">
                        <span className="text-slate-500 font-medium block">Remarks:</span>
                        <p className="mt-0.5 text-slate-800 font-medium">{selectedTx.remarks}</p>
                      </div>
                    )}
                  </div>

                  {/* Receipt Image(s) Gallery */}
                  {receiptPhotos.length > 0 && (
                    <div className="rounded-2xl border border-slate-200 bg-white p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-700">
                          Attached Photos / Receipts ({receiptPhotos.length})
                        </span>
                        <span className="text-[10px] text-slate-400">Tap to enlarge</span>
                      </div>
                      <div
                        className={`grid gap-2 ${
                          receiptPhotos.length === 1 ? "grid-cols-1" : "grid-cols-2 sm:grid-cols-3"
                        }`}
                      >
                        {receiptPhotos.map((k, idx) => (
                          <div
                            key={k + idx}
                            className="relative h-28 rounded-xl overflow-hidden bg-slate-100 border border-slate-200 cursor-pointer group"
                            onClick={() => setZoomReceiptUrl(getReceiptPhotoUrl(k))}
                          >
                            <img
                              src={getReceiptPhotoUrl(k)}
                              alt={`Receipt ${idx + 1}`}
                              className="h-full w-full object-cover group-hover:scale-105 transition duration-300"
                            />
                            <div className="absolute inset-0 bg-slate-900/30 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white text-xs font-bold gap-1">
                              <ZoomIn size={14} /> View #{idx + 1}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Actions Footer */}
                  {activeTab !== "HISTORY" && (canManage || isWithin5Days(selectedTx?.date, selectedTx?.createdAt)) && (
                    <div className="flex items-center gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setDetailTab("edit")}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-bold text-white hover:bg-blue-700 transition cursor-pointer"
                      >
                        <Edit3 size={14} />
                        <span>Edit Details</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteConfirmOpen(true)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 transition cursor-pointer"
                      >
                        <Trash2 size={14} />
                        <span>Delete</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Edit Mode Tab */}
              {detailTab === "edit" && (
                <form onSubmit={handleSaveEdit} className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className={labelClass}>Amount (₹) *</label>
                      <input
                        type="number"
                        step="0.01"
                        required
                        value={editForm.amount}
                        onChange={(e) => setEditForm({ ...editForm, amount: e.target.value })}
                        className={`${inputClass} font-mono font-bold`}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Txn Fee (₹)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={editForm.transactionCharge}
                        onChange={(e) => setEditForm({ ...editForm, transactionCharge: e.target.value })}
                        className={`${inputClass} font-mono`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className={labelClass}>Date *</label>
                    <input
                      type="date"
                      required
                      value={editForm.date}
                      onChange={(e) => setEditForm({ ...editForm, date: e.target.value })}
                      className={inputClass}
                    />
                  </div>

                  {/* Category Picker restricted to appropriate list */}
                  <SearchablePicker
                    label="Category"
                    required
                    value={editForm.categoryKey}
                    onSelect={(item) => {
                      const newCat = item.label;
                      setEditForm((prev) => {
                        const isNewPeriodic = isPeriodicBillCategory(newCat);
                        const isNewEmpOnly = !isCredit && (newCat === "Salary" || newCat === "Fund Transfer");
                        return {
                          ...prev,
                          categoryKey: newCat,
                          periodicBillId: isNewPeriodic ? prev.periodicBillId : "",
                          partyName: isNewEmpOnly && !prev.recipientEmployeeId ? "" : prev.partyName,
                          recipientEmployeeId: isNewEmpOnly && !prev.recipientEmployeeId ? "" : prev.recipientEmployeeId,
                        };
                      });
                    }}
                    options={isCredit ? creditCategoryOptions : expenseCategoryOptions}
                    itemTypeLabel={isCredit ? "Credit Category" : "Expense Category"}
                    icon={Tag}
                    allowCustom={false}
                    hasError={Boolean(modalError && modalError.toLowerCase().includes("category"))}
                  />

                  {/* Periodic Bill Dropdown in Edit Mode for debits */}
                  {!isCredit && isPeriodicBillCategory(editForm.categoryKey) && (
                    <div className="space-y-1.5 rounded-2xl border border-blue-100 bg-blue-50/40 p-3 animate-in fade-in">
                      <label className="text-[11px] font-bold uppercase tracking-wider text-blue-900 block flex items-center gap-1.5">
                        <CalendarClock size={13} className="text-blue-600" />
                        Linked Periodic Bill ({editForm.categoryKey})
                      </label>
                      <SearchablePeriodicBillDropdown
                        bills={periodicBillsList}
                        value={editForm.periodicBillId}
                        categoryFilter={editForm.categoryKey === "Periodic Bills" ? undefined : editForm.categoryKey}
                        placeholder={`Select ${editForm.categoryKey} Periodic Bill...`}
                        onChange={(billId, bill) => {
                          setEditForm((prev) => {
                            const updated = { ...prev, periodicBillId: billId };
                            if (bill && (!prev.partyName || prev.partyName.trim() === "")) {
                              if (bill.vendorPayee) updated.partyName = bill.vendorPayee;
                            }
                            return updated;
                          });
                        }}
                      />
                    </div>
                  )}

                  <div>
                    <label className={labelClass}>Particulars / Reason *</label>
                    <input
                      type="text"
                      required
                      value={editForm.particular}
                      onChange={(e) => setEditForm({ ...editForm, particular: e.target.value })}
                      className={inputClass}
                    />
                  </div>

                  {/* Searchable Historical Reference for Counterparty */}
                  <SearchablePicker
                    label={
                      isCredit
                        ? "Received From (Client / Party)"
                        : editForm.categoryKey === "Salary"
                          ? "Employee (Salary Recipient) *"
                          : "Paid To (Payee / Vendor)"
                    }
                    required={true}
                    value={editForm.partyName}
                    onSelect={(item) =>
                      setEditForm({
                        ...editForm,
                        partyName: item.label,
                        recipientEmployeeId: item.employeeId || "",
                      })
                    }
                    options={
                      isCredit
                        ? getCreditReceivedFromOptions(editForm.categoryKey)
                        : getDebitPayeeOptions(editForm.categoryKey)
                    }
                    itemTypeLabel={
                      isCredit
                        ? "Client / Party"
                        : editForm.categoryKey === "Salary"
                          ? "Employee"
                          : "Payee / Vendor"
                    }
                    icon={User}
                    allowCustom={
                      isCredit
                        ? true
                        : editForm.categoryKey !== "Salary" && editForm.categoryKey !== "Fund Transfer"
                    }
                    searchPlaceholder={
                      !isCredit && editForm.categoryKey === "Salary"
                        ? "Search employee by name or code..."
                        : !isCredit && editForm.categoryKey === "Fund Transfer"
                          ? "Search employee or company account..."
                          : "Search previous history or type new..."
                    }
                    hasError={Boolean(
                      modalError &&
                        (modalError.toLowerCase().includes("paid to") ||
                          modalError.toLowerCase().includes("received from") ||
                          modalError.toLowerCase().includes("party") ||
                          modalError.toLowerCase().includes("employee"))
                    )}
                  />

                  <div className="grid grid-cols-2 gap-2">
                    <SearchablePicker
                      label="Payment Mode"
                      required={true}
                      value={editForm.paymentMode}
                      onSelect={(item) => setEditForm({ ...editForm, paymentMode: item.label })}
                      options={paymentModeOptions}
                      itemTypeLabel="Payment Mode"
                      icon={CreditCard}
                      allowCustom={false}
                      hasError={Boolean(modalError && modalError.toLowerCase().includes("payment mode"))}
                    />

                    <SearchablePicker
                      label="Location (Optional)"
                      value={editForm.location}
                      onSelect={(item) => setEditForm({ ...editForm, location: item.label })}
                      options={locationOptions}
                      itemTypeLabel="Location"
                      icon={MapPin}
                      placeholder="Optional..."
                      allowCustom={false}
                    />
                  </div>

                  {/* Only show Project field for project-related categories */}
                  {isEditProjectCategory && (
                    <SearchablePicker
                      label="Project"
                      value={
                        (() => {
                          const p = projects.find((pr) => pr.id === editForm.projectId);
                          return p ? `${p.projectId ? `[${p.projectId}] ` : ""}${p.name}` : "";
                        })()
                      }
                      onSelect={(item) => setEditForm({ ...editForm, projectId: item.id || "" })}
                      options={projectOptions}
                      itemTypeLabel="Project"
                      icon={Building}
                      allowCustom={false}
                      searchPlaceholder="Search project by name or PRJ code..."
                    />
                  )}

                  <div>
                    <label className={labelClass}>Remarks / Ref No</label>
                    <input
                      type="text"
                      value={editForm.remarks}
                      onChange={(e) => setEditForm({ ...editForm, remarks: e.target.value })}
                      className={inputClass}
                    />
                  </div>

                  {/* Multiple photo/document upload in edit mode */}
                  <div>
                    <label className={labelClass}>Receipt & Document Uploads</label>
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        <label className="flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer transition">
                          <Camera size={14} className="text-slate-500" />
                          <span>Upload Photos</span>
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            className="hidden"
                            disabled={uploadingPhoto}
                            onChange={(e) => handleMultiPhotoUpload(e, "EDIT")}
                          />
                        </label>
                        <label className="flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer transition">
                          <FileText size={14} className="text-slate-500" />
                          <span>Upload Document</span>
                          <input
                            type="file"
                            accept="application/pdf,.pdf"
                            multiple
                            className="hidden"
                            disabled={uploadingPhoto}
                            onChange={(e) => handleMultiPhotoUpload(e, "EDIT")}
                          />
                        </label>
                      </div>
                      {editReceiptKeys.length > 0 && (
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          {editReceiptKeys.map((key, idx) => {
                            const isPdf = key.toLowerCase().endsWith(".pdf");
                            const url = getReceiptPhotoUrl(key);
                            return (
                              <div
                                key={key + idx}
                                className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-1.5 text-[11px] text-slate-700"
                              >
                                <div
                                  className="flex items-center gap-1.5 truncate cursor-pointer hover:text-blue-600"
                                  onClick={() => {
                                    if (isPdf) {
                                      window.open(url, "_blank");
                                    } else {
                                      setZoomReceiptUrl(url);
                                    }
                                  }}
                                >
                                  {isPdf ? (
                                    <span className="h-7 w-7 rounded bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0 text-rose-600">
                                      <FileText size={14} />
                                    </span>
                                  ) : (
                                    <img
                                      src={url}
                                      alt="Receipt"
                                      className="h-7 w-7 rounded object-cover border border-slate-200 shrink-0"
                                    />
                                  )}
                                  <span className="truncate font-medium">{isPdf ? "PDF Document" : `Receipt #${idx + 1}`}</span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => removeReceiptKey(idx, "EDIT")}
                                  className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                                  title="Remove"
                                >
                                  <X size={13} />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  {modalError && (
                    <div className="flex items-center gap-2 rounded-xl bg-rose-50 p-2.5 text-xs text-rose-700 border border-rose-200">
                      <AlertCircle size={15} />
                      <span>{modalError}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setDetailTab("overview")}
                      className={buttonSecondary}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={saveLoading || uploadingPhoto}
                      className={buttonPrimary}
                    >
                      {saveLoading ? "Saving..." : "Save Changes"}
                    </button>
                  </div>
                </form>
              )}

              {/* Activity Logs Tab */}
              {detailTab === "logs" && (
                <div className="space-y-3">
                  {!txDetails?.logs || txDetails.logs.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-400">
                      No modification history recorded yet.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
                      {txDetails.logs.map((log: any) => (
                        <div key={log.id} className="p-3 space-y-1 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-900">{log.action}</span>
                            <span className="font-mono text-[10px] text-slate-400">
                              {displayDate(log.createdAt)}
                            </span>
                          </div>
                          <p className="text-slate-600">
                            By <span className="font-semibold">{log.actorName}</span>
                          </p>
                          {log.reason && (
                            <p className="text-[11px] text-slate-500 italic">&ldquo;{log.reason}&rdquo;</p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* ── MODAL: ADD CREDIT MODAL (RESTRICTED TO CREDIT_CATEGORY) ── */}
      {isAddCreditOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4 backdrop-blur-xs animate-in fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeAddCreditModal();
          }}
        >
          <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-5 sm:p-6 shadow-2xl max-h-[92vh] overflow-y-auto overflow-x-hidden space-y-4 min-w-0">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
                  <ArrowDownLeft size={16} />
                </span>
                <div>
                  <h2 className="text-base font-black text-slate-900">Record Bank Credit</h2>
                  <p className="text-[11px] text-slate-500">Incoming Funds & Client Payments</p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeAddCreditModal}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddCreditSubmit} className="space-y-3 w-full min-w-0">
              {/* Upload Section (Shifted to Top) */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-800">
                    Upload
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label
                    className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-white p-2.5 text-xs font-semibold text-slate-700 hover:border-emerald-500 hover:bg-emerald-50/40 transition text-center ${
                      uploadingPhoto ? "opacity-50 pointer-events-none" : ""
                    }`}
                  >
                    <Camera size={16} className="text-emerald-600 shrink-0" />
                    <span>Upload Photos</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={uploadingPhoto}
                      onChange={(e) => handleMultiPhotoUpload(e, "CREDIT")}
                      className="hidden"
                    />
                  </label>
                  <label
                    className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-white p-2.5 text-xs font-semibold text-slate-700 hover:border-emerald-500 hover:bg-emerald-50/40 transition text-center ${
                      uploadingPhoto ? "opacity-50 pointer-events-none" : ""
                    }`}
                  >
                    <FileText size={16} className="text-emerald-600 shrink-0" />
                    <span>Upload Document</span>
                    <input
                      type="file"
                      accept="application/pdf,.pdf"
                      multiple
                      disabled={uploadingPhoto}
                      onChange={(e) => handleMultiPhotoUpload(e, "CREDIT")}
                      className="hidden"
                    />
                  </label>
                </div>

                <p className="text-[11px] text-slate-500 font-medium">
                  Upload deposit slip, bank advice, or payment confirmation.
                </p>

                {/* Previews */}
                {creditReceiptKeys.length > 0 && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    {creditReceiptKeys.map((key, idx) => {
                      const isPdf = key.toLowerCase().endsWith(".pdf");
                      const url = getReceiptPhotoUrl(key);
                      return (
                        <div
                          key={key + idx}
                          className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-1.5 text-[11px] text-slate-700"
                        >
                          <div
                            className="flex items-center gap-1.5 truncate cursor-pointer hover:text-emerald-700"
                            onClick={() => {
                              if (isPdf) {
                                window.open(url, "_blank");
                              } else {
                                setZoomReceiptUrl(url);
                              }
                            }}
                          >
                            {isPdf ? (
                              <span className="h-7 w-7 rounded bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0 text-rose-600">
                                <FileText size={14} />
                              </span>
                            ) : (
                              <img
                                src={url}
                                alt="Receipt"
                                className="h-7 w-7 rounded object-cover border border-slate-200 shrink-0"
                              />
                            )}
                            <span className="truncate font-medium">{isPdf ? "PDF Document" : `Slip #${idx + 1}`}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeReceiptKey(idx, "CREDIT")}
                            disabled={uploadingPhoto}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                            title="Remove"
                          >
                            <X size={13} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Single Action / Status Slot (Only one at a time) */}
                {aiScanningTarget === "CREDIT" ? (
                  <div className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-semibold animate-pulse">
                    <Sparkles size={14} className="animate-spin text-emerald-600 shrink-0" />
                    <span>Reading slip & auto-filling details...</span>
                  </div>
                ) : aiScanStatus ? (
                  <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900 shadow-2xs animate-in fade-in">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Sparkles size={14} className="text-emerald-600 shrink-0" />
                      <span className="truncate">{aiScanStatus}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAiScanStatus(null)}
                      className="text-emerald-700 hover:text-emerald-900 shrink-0 ml-2 cursor-pointer"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ) : creditReceiptKeys.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => handleFetchDataFromUploads("CREDIT")}
                    className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold transition cursor-pointer"
                  >
                    <Sparkles size={14} className="text-emerald-600 shrink-0" />
                    <span>Fetch Details from Uploaded Files</span>
                  </button>
                ) : null}
              </div>

              {creditFormError && (
                <div className="flex items-center gap-2 rounded-xl bg-rose-50 p-2.5 text-xs text-rose-700 border border-rose-200">
                  <AlertCircle size={15} />
                  <span>{creditFormError}</span>
                </div>
              )}

              {/* Form fields (Disabled while auto-filling) */}
              <fieldset disabled={uploadingPhoto || Boolean(aiScanningTarget)} className={`w-full min-w-0 border-0 p-0 m-0 space-y-3 transition ${uploadingPhoto || aiScanningTarget ? "opacity-50 pointer-events-none select-none" : ""}`}>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className={labelClass}>Amount (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    placeholder="0.00"
                    value={creditForm.amount}
                    onChange={(e) => setCreditForm({ ...creditForm, amount: e.target.value })}
                    className={`${inputClass} font-mono font-bold text-emerald-700`}
                  />
                </div>
                <div>
                  <label className={labelClass}>Txn Fee (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    value={creditForm.transactionCharge}
                    onChange={(e) => setCreditForm({ ...creditForm, transactionCharge: e.target.value })}
                    className={`${inputClass} font-mono`}
                  />
                </div>
              </div>

              <div>
                <label className={labelClass}>Date *</label>
                <input
                  type="date"
                  required
                  value={creditForm.date}
                  onChange={(e) => setCreditForm({ ...creditForm, date: e.target.value })}
                  className={inputClass}
                />
              </div>

              {/* Credit Category Restricted */}
              <SearchablePicker
                label="Credit Category"
                required
                value={creditForm.categoryKey}
                onSelect={(item) => setCreditForm({ ...creditForm, categoryKey: item.label })}
                options={creditCategoryOptions}
                itemTypeLabel="Credit Category"
                icon={Coins}
                allowCustom={false}
                hasError={Boolean(creditFormError && creditFormError.toLowerCase().includes("category"))}
              />

              <div>
                <label className={labelClass}>Particulars / Reason *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Stage lighting milestone payment, loan disbursement..."
                  value={creditForm.particular}
                  onChange={(e) => setCreditForm({ ...creditForm, particular: e.target.value })}
                  className={inputClass}
                />
              </div>

              {/* Received From with Historical Reference Searchable Picker */}
              <SearchablePicker
                label="Received From (Client / Party)"
                required={true}
                value={creditForm.receivedFrom}
                onSelect={(item) =>
                  setCreditForm({
                    ...creditForm,
                    receivedFrom: item.label,
                    fromEmployeeId: item.employeeId || "",
                  })
                }
                options={creditReceivedFromOptions}
                itemTypeLabel="Client / Party"
                icon={User}
                allowCustom={true}
                searchPlaceholder="Search previous client or type new..."
                hasError={Boolean(creditFormError && (creditFormError.toLowerCase().includes("received from") || creditFormError.toLowerCase().includes("client") || creditFormError.toLowerCase().includes("party")))}
              />

              <div className="grid grid-cols-2 gap-2">
                <SearchablePicker
                  label="Payment Mode"
                  required={true}
                  value={creditForm.paymentMode}
                  onSelect={(item) => setCreditForm({ ...creditForm, paymentMode: item.label })}
                  options={paymentModeOptions}
                  itemTypeLabel="Payment Mode"
                  icon={CreditCard}
                  allowCustom={false}
                  hasError={Boolean(creditFormError && creditFormError.toLowerCase().includes("payment mode"))}
                />

                <SearchablePicker
                  label="Location (Optional)"
                  value={creditForm.location}
                  onSelect={(item) => setCreditForm({ ...creditForm, location: item.label })}
                  options={locationOptions}
                  itemTypeLabel="Location"
                  icon={MapPin}
                  placeholder="Optional..."
                  allowCustom={false}
                  hasError={Boolean(creditFormError && creditFormError.toLowerCase().includes("location"))}
                />
              </div>

              {/* Project is MANDATORY for Project Payment, and HIDDEN for other categories */}
              {isCreditProjectPayment && (
                <SearchablePicker
                  label="Project"
                  required={true}
                  value={
                    (() => {
                      const p = projects.find((pr) => pr.id === creditForm.projectId);
                      return p ? `${p.projectId ? `[${p.projectId}] ` : ""}${p.name}` : "";
                    })()
                  }
                  onSelect={(item) => setCreditForm({ ...creditForm, projectId: item.id || "" })}
                  options={projectOptions}
                  itemTypeLabel="Project"
                  icon={Building}
                  allowCustom={false}
                  searchPlaceholder="Search project by name or PRJ code..."
                  helpText="Mandatory for Project Payment category"
                  hasError={Boolean(creditFormError && creditFormError.toLowerCase().includes("project"))}
                />
              )}

                <div>
                  <label className={labelClass}>Remarks / UTR Ref</label>
                  <input
                    type="text"
                    placeholder="Bank UTR or check number"
                    value={creditForm.remarks}
                    onChange={(e) => setCreditForm({ ...creditForm, remarks: e.target.value })}
                    className={inputClass}
                  />
                </div>
              </fieldset>

              {creditFormError && (
                <div className="flex items-center gap-2 rounded-xl bg-rose-50 p-2.5 text-xs text-rose-700 border border-rose-200">
                  <AlertCircle size={15} />
                  <span>{creditFormError}</span>
                </div>
              )}

              <div className="border-t border-slate-100 pt-3">
                <button
                  type="submit"
                  disabled={creditSubmitting || uploadingPhoto}
                  className="w-full rounded-2xl bg-emerald-600 py-3.5 text-sm font-bold text-white shadow-md hover:bg-emerald-700 active:scale-[0.99] transition disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
                >
                  {creditSubmitting ? "Saving..." : uploadingPhoto ? "Reading Slip..." : "Record Credit"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: ADD DEBIT MODAL (RESTRICTED TO EXPENSE_CATEGORY) ── */}
      {isAddDebitOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4 backdrop-blur-xs animate-in fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeAddDebitModal();
          }}
        >
          <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-5 sm:p-6 shadow-2xl max-h-[92vh] overflow-y-auto overflow-x-hidden space-y-4 min-w-0">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-600 text-white shadow-xs">
                  <ArrowUpRight size={16} />
                </span>
                <div>
                  <h2 className="text-base font-black text-slate-900">Record Direct Debit</h2>
                  <p className="text-[11px] text-slate-500">Outflow / Spends Paid by Company</p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeAddDebitModal}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddDebitSubmit} className="space-y-3 w-full min-w-0">
              {/* Upload Section (Shifted to Top) */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-800">
                    Upload
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label
                    className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-white p-2.5 text-xs font-semibold text-slate-700 hover:border-rose-500 hover:bg-rose-50/40 transition text-center ${
                      uploadingPhoto ? "opacity-50 pointer-events-none" : ""
                    }`}
                  >
                    <Camera size={16} className="text-rose-600 shrink-0" />
                    <span>Upload Photos</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={uploadingPhoto}
                      onChange={(e) => handleMultiPhotoUpload(e, "DEBIT")}
                      className="hidden"
                    />
                  </label>
                  <label
                    className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-white p-2.5 text-xs font-semibold text-slate-700 hover:border-rose-500 hover:bg-rose-50/40 transition text-center ${
                      uploadingPhoto ? "opacity-50 pointer-events-none" : ""
                    }`}
                  >
                    <FileText size={16} className="text-rose-600 shrink-0" />
                    <span>Upload Document</span>
                    <input
                      type="file"
                      accept="application/pdf,.pdf"
                      multiple
                      disabled={uploadingPhoto}
                      onChange={(e) => handleMultiPhotoUpload(e, "DEBIT")}
                      className="hidden"
                    />
                  </label>
                </div>

                <p className="text-[11px] text-slate-500 font-medium">
                  Upload receipt, invoice, or UPI screenshot.
                </p>

                {/* Previews */}
                {debitReceiptKeys.length > 0 && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    {debitReceiptKeys.map((key, idx) => {
                      const isPdf = key.toLowerCase().endsWith(".pdf");
                      const url = getReceiptPhotoUrl(key);
                      return (
                        <div
                          key={key + idx}
                          className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-1.5 text-[11px] text-slate-700"
                        >
                          <div
                            className="flex items-center gap-1.5 truncate cursor-pointer hover:text-rose-700"
                            onClick={() => {
                              if (isPdf) {
                                window.open(url, "_blank");
                              } else {
                                setZoomReceiptUrl(url);
                              }
                            }}
                          >
                            {isPdf ? (
                              <span className="h-7 w-7 rounded bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0 text-rose-600">
                                <FileText size={14} />
                              </span>
                            ) : (
                              <img
                                src={url}
                                alt="Receipt"
                                className="h-7 w-7 rounded object-cover border border-slate-200 shrink-0"
                              />
                            )}
                            <span className="truncate font-medium">{isPdf ? "PDF Document" : `Receipt #${idx + 1}`}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeReceiptKey(idx, "DEBIT")}
                            disabled={uploadingPhoto}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                            title="Remove"
                          >
                            <X size={13} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Single Action / Status Slot (Only one at a time during scan) */}
                {aiScanningTarget === "DEBIT" ? (
                  <div className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-xs font-semibold animate-pulse">
                    <Sparkles size={14} className="animate-spin text-rose-600 shrink-0" />
                    <span>Reading receipt & auto-filling details...</span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {debitReceiptKeys.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleFetchDataFromUploads("DEBIT")}
                        className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-semibold transition cursor-pointer"
                      >
                        <Sparkles size={14} className="text-rose-600 shrink-0" />
                        <span>Fetch Details from Uploaded Files</span>
                      </button>
                    )}
                    {aiScanStatus && (
                      <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-900 shadow-2xs animate-in fade-in">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Sparkles size={14} className="text-rose-600 shrink-0" />
                          <span className="truncate">{aiScanStatus}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setAiScanStatus(null)}
                          className="text-rose-700 hover:text-rose-900 shrink-0 ml-2 cursor-pointer"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {debitFormError && (
                <div className="flex items-center gap-2 rounded-xl bg-rose-50 p-2.5 text-xs text-rose-700 border border-rose-200">
                  <AlertCircle size={15} />
                  <span>{debitFormError}</span>
                </div>
              )}

              {/* Form fields (Disabled while auto-filling) */}
              <fieldset disabled={uploadingPhoto || Boolean(aiScanningTarget)} className={`w-full min-w-0 border-0 p-0 m-0 space-y-3 transition ${uploadingPhoto || aiScanningTarget ? "opacity-50 pointer-events-none select-none" : ""}`}>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className={labelClass}>Amount (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    placeholder="0.00"
                    value={debitForm.amount}
                    onChange={(e) => setDebitForm({ ...debitForm, amount: e.target.value })}
                    className={`${inputClass} font-mono font-bold text-rose-700`}
                  />
                </div>
                <div>
                  <label className={labelClass}>Txn Fee (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    value={debitForm.transactionCharge}
                    onChange={(e) => setDebitForm({ ...debitForm, transactionCharge: e.target.value })}
                    className={`${inputClass} font-mono`}
                  />
                </div>
              </div>

              <div>
                <label className={labelClass}>Date *</label>
                <input
                  type="date"
                  required
                  value={debitForm.date}
                  onChange={(e) => setDebitForm({ ...debitForm, date: e.target.value })}
                  className={inputClass}
                />
              </div>

              {/* Expense Category Restricted */}
              <SearchablePicker
                label="Expense Category"
                required
                value={debitForm.categoryKey}
                onSelect={(item) => {
                  const newCat = item.label;
                  setDebitForm((prev) => {
                    const isNewPeriodic = isPeriodicBillCategory(newCat);
                    const isNewEmpOnly = newCat === "Salary" || newCat === "Fund Transfer";
                    return {
                      ...prev,
                      categoryKey: newCat,
                      periodicBillId: isNewPeriodic ? prev.periodicBillId : "",
                      recipientName: isNewEmpOnly && !prev.recipientEmployeeId ? "" : prev.recipientName,
                      recipientEmployeeId: isNewEmpOnly && !prev.recipientEmployeeId ? "" : prev.recipientEmployeeId,
                    };
                  });
                }}
                options={expenseCategoryOptions}
                itemTypeLabel="Expense Category"
                icon={Receipt}
                allowCustom={false}
                hasError={Boolean(debitFormError && debitFormError.toLowerCase().includes("category"))}
              />

              {/* PERIODIC BILL SELECTOR */}
              {isPeriodicBillCategory(debitForm.categoryKey) && (
                <div className="space-y-1.5 rounded-2xl border border-blue-100 bg-blue-50/40 p-3 animate-in fade-in">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-blue-900 block flex items-center gap-1.5">
                    <CalendarClock size={13} className="text-blue-600" />
                    Linked Periodic Bill ({debitForm.categoryKey})
                  </label>
                  <SearchablePeriodicBillDropdown
                    bills={periodicBillsList}
                    value={debitForm.periodicBillId}
                    categoryFilter={debitForm.categoryKey === "Periodic Bills" ? undefined : debitForm.categoryKey}
                    placeholder={`Select ${debitForm.categoryKey} Periodic Bill...`}
                    onChange={(billId, bill) => {
                      setDebitForm((prev) => {
                        const updated = { ...prev, periodicBillId: billId };
                        if (bill) {
                          if (!prev.recipientName || prev.recipientName.trim() === "") {
                            if (bill.vendorPayee) updated.recipientName = bill.vendorPayee;
                          }
                          if (!prev.amount || prev.amount.trim() === "" || prev.amount === "0") {
                            if (bill.monthlyAmount) updated.amount = String(bill.monthlyAmount);
                          }
                        }
                        return updated;
                      });
                    }}
                  />
                </div>
              )}

              <div>
                <label className={labelClass}>Particulars / Purpose *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Office electricity bill, team travel, vendor payment..."
                  value={debitForm.particular}
                  onChange={(e) => setDebitForm({ ...debitForm, particular: e.target.value })}
                  className={inputClass}
                />
              </div>

              {/* Searchable Historical Reference for Paid To (Payee) */}
              <SearchablePicker
                label={
                  debitForm.categoryKey === "Salary"
                    ? "Employee (Salary Recipient) *"
                    : "Paid To (Payee / Vendor) *"
                }
                required={true}
                value={debitForm.recipientName}
                onSelect={(item) =>
                  setDebitForm({
                    ...debitForm,
                    recipientName: item.label,
                    recipientEmployeeId: item.employeeId || "",
                  })
                }
                options={debitPayeeOptions}
                itemTypeLabel={debitForm.categoryKey === "Salary" ? "Employee" : "Payee / Vendor"}
                icon={User}
                allowCustom={debitForm.categoryKey !== "Salary" && debitForm.categoryKey !== "Fund Transfer"}
                searchPlaceholder={
                  debitForm.categoryKey === "Salary"
                    ? "Search employee by name or code..."
                    : debitForm.categoryKey === "Fund Transfer"
                      ? "Search employee or company account..."
                      : "Search previous payee or type new..."
                }
                hasError={Boolean(
                  debitFormError &&
                    (debitFormError.toLowerCase().includes("paid to") ||
                      debitFormError.toLowerCase().includes("payee") ||
                      debitFormError.toLowerCase().includes("vendor") ||
                      debitFormError.toLowerCase().includes("employee"))
                )}
              />

              <div className="grid grid-cols-2 gap-2">
                <SearchablePicker
                  label="Payment Mode"
                  required={true}
                  value={debitForm.paymentMode}
                  onSelect={(item) => setDebitForm({ ...debitForm, paymentMode: item.label })}
                  options={paymentModeOptions}
                  itemTypeLabel="Payment Mode"
                  icon={CreditCard}
                  allowCustom={false}
                  hasError={Boolean(debitFormError && debitFormError.toLowerCase().includes("payment mode"))}
                />

                <SearchablePicker
                  label="Location (Optional)"
                  value={debitForm.location}
                  onSelect={(item) => setDebitForm({ ...debitForm, location: item.label })}
                  options={locationOptions}
                  itemTypeLabel="Location"
                  icon={MapPin}
                  placeholder="Optional..."
                  allowCustom={false}
                  hasError={Boolean(debitFormError && debitFormError.toLowerCase().includes("location"))}
                />
              </div>

              {/* Only show Project field for project-related expense categories */}
              {isDebitProjectCategory && (
                <SearchablePicker
                  label="Project (Optional)"
                  value={
                    (() => {
                      const p = projects.find((pr) => pr.id === debitForm.projectId);
                      return p ? `${p.projectId ? `[${p.projectId}] ` : ""}${p.name}` : "";
                    })()
                  }
                  onSelect={(item) => setDebitForm({ ...debitForm, projectId: item.id || "" })}
                  options={projectOptions}
                  itemTypeLabel="Project"
                  icon={Building}
                  allowCustom={false}
                  searchPlaceholder="Search project by name or PRJ code..."
                  hasError={Boolean(debitFormError && debitFormError.toLowerCase().includes("project"))}
                />
              )}

                <div>
                  <label className={labelClass}>Remarks / Invoice Ref</label>
                  <input
                    type="text"
                    placeholder="Invoice number or notes"
                    value={debitForm.remarks}
                    onChange={(e) => setDebitForm({ ...debitForm, remarks: e.target.value })}
                    className={inputClass}
                  />
                </div>
              </fieldset>

              {debitFormError && (
                <div className="flex items-center gap-2 rounded-xl bg-rose-50 p-2.5 text-xs text-rose-700 border border-rose-200">
                  <AlertCircle size={15} />
                  <span>{debitFormError}</span>
                </div>
              )}

              <div className="border-t border-slate-100 pt-3">
                <button
                  type="submit"
                  disabled={debitSubmitting || uploadingPhoto}
                  className="w-full rounded-2xl bg-rose-600 py-3.5 text-sm font-bold text-white shadow-md hover:bg-rose-700 active:scale-[0.99] transition disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
                >
                  {debitSubmitting ? "Saving..." : uploadingPhoto ? "Reading Receipt..." : "Record Debit"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Zoom Preview Modal ── */}
      {zoomReceiptUrl && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-black/90 p-4"
          onClick={() => setZoomReceiptUrl(null)}
        >
          <div className="relative max-h-full max-w-full">
            <button
              type="button"
              onClick={() => setZoomReceiptUrl(null)}
              className="absolute -top-10 right-0 p-2 text-white hover:text-slate-300 cursor-pointer"
            >
              <X size={24} />
            </button>
            <img
              src={zoomReceiptUrl}
              alt="Receipt zoom"
              className="max-h-[85vh] max-w-[90vw] object-contain rounded-xl shadow-2xl"
            />
          </div>
        </div>
      )}

      {/* ── CONFIGURE OPENING BALANCE MODAL ── */}
      {isOpeningBalanceModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-6 animate-in fade-in">
          <div className="w-full max-w-lg rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-slate-50/80">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
                  <Settings size={18} />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">Configure Opening Balance</h3>
                  <p className="text-[11px] text-slate-500">Set bank and cash opening balances</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsOpeningBalanceModalOpen(false)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 transition cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveOpeningBalance} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>Bank Opening Balance (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={openingForm.openingBalance}
                    onChange={(e) => setOpeningForm({ ...openingForm, openingBalance: e.target.value })}
                    className={`${inputClass} font-mono font-bold`}
                    placeholder="103544.81"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">Current Account</span>
                </div>

                <div>
                  <label className={labelClass}>Cash Opening Balance (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={openingForm.openingCashBalance}
                    onChange={(e) => setOpeningForm({ ...openingForm, openingCashBalance: e.target.value })}
                    className={`${inputClass} font-mono font-bold`}
                    placeholder="0.00"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">Cash in hand</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>Opening Bank Charges (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={openingForm.charges}
                    onChange={(e) => setOpeningForm({ ...openingForm, charges: e.target.value })}
                    className={`${inputClass} font-mono`}
                    placeholder="10.00"
                  />
                </div>

                <div>
                  <label className={labelClass}>As of Date *</label>
                  <input
                    type="date"
                    required
                    value={openingForm.asOfDate}
                    onChange={(e) => setOpeningForm({ ...openingForm, asOfDate: e.target.value })}
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className={labelClass}>Remarks / Description</label>
                <input
                  type="text"
                  value={openingForm.remarks}
                  onChange={(e) => setOpeningForm({ ...openingForm, remarks: e.target.value })}
                  className={inputClass}
                  placeholder="Baseline balance as per statement"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsOpeningBalanceModalOpen(false)}
                  className={buttonSecondary}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={openingBalanceLoading}
                  className={buttonPrimary}
                >
                  {openingBalanceLoading ? "Saving..." : "Update Opening Balance"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Delete Confirm Modal ── */}
      <ConfirmModal
        open={deleteConfirmOpen}
        title="Delete Transaction"
        body={`Are you sure you want to permanently delete this ${
          selectedTx?.entryType === "CREDIT" ? "credit" : "debit"
        } of ${formatCurrency(selectedTx?.amount)}? This will recalculate the live account balance.`}
        confirmLabel={deleteLoading ? "Deleting..." : "Delete"}
        variant="danger"
        busy={deleteLoading}
        onConfirm={handleDeleteTransaction}
        onCancel={() => setDeleteConfirmOpen(false)}
      />
    </div>
  );
}
