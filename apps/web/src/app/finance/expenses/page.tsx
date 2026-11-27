"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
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
  AlertTriangle,
  ArrowUpDown,
  Building,
  Calendar,
  CalendarClock,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Coins,
  CreditCard,
  Download,
  Edit2,
  ExternalLink,
  Eye,
  FileText,
  Filter,
  History,
  Layers,
  MapPin,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  User,
  Users,
  Wallet,
  X,
  ZoomIn,
} from "lucide-react";

type ExpenseRecord = {
  id: string;
  code: string | null;
  date: string;
  paidByEmployeeId: string | null;
  paidByCompany: boolean;
  recipientEmployeeId: string | null;
  recipientName: string | null;
  projectId: string | null;
  categoryKey: string;
  particular: string;
  amount: number;
  transactionCharge: number;
  paymentMode: string;
  location: string | null;
  productPhotoKey: string | null;
  invoicePhotoKey: string | null;
  paymentReceiptKey: string | null;
  latePenalty: number;
  remarks: string | null;
  status: "SUBMITTED" | "MARKED" | "RESUBMITTED" | "APPROVED" | "REJECTED";
  markingReason: string | null;
  markedAt: string | null;
  approvedAt: string | null;
  createdFrom: string;
  createdAt: string;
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
    employeeNumber: number;
    name: string;
    role: string | null;
  } | null;
  recipientEmployee?: {
    id: string;
    employeeNumber: number;
    name: string;
    role: string | null;
  } | null;
  project?: {
    id: string;
    projectId: string;
    name: string;
    status: string;
  } | null;
  markedBy?: {
    id: string;
    displayName: string;
    loginCode: string;
  } | null;
  approvedBy?: {
    id: string;
    displayName: string;
    loginCode: string;
  } | null;
  logs?: Array<{
    id: string;
    action: string;
    reason: string | null;
    actorName: string;
    createdAt: string;
  }>;
};

type BalanceItem = {
  employee: {
    id: string;
    employeeNumber: number;
    employeeCode: string;
    name: string;
    role: string | null;
    status: string;
    email: string | null;
  };
  openingBalance: number;
  fundReceived: number;
  fundSpent: number;
  penalty: number;
  penaltyPaid: number;
  penaltyDue: number;
  fundBalance: number;
};

type BalanceResponse = {
  company: {
    employeeCode: string;
    name: string;
    fundSpent: number;
    fundReceived: number;
    fundBalance: number;
    penalty?: number;
    penaltyPaid?: number;
    penaltyDue?: number;
  };
  employees: BalanceItem[];
};

type ExpenseMetrics = {
  totalCount: number;
  totalAmount: number;
  totalTransactionCharges: number;
  totalLatePenalties: number;
  statusBreakdown: Record<string, { count: number; sum: number }>;
};

type CustomOption = {
  id: string;
  category: string;
  key: string;
  label: string;
  color: string | null;
};

function formatCurrency(val: number | null | undefined): string {
  const num = Number(val || 0);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(num);
}

function getStatusBadge(status: string) {
  switch (status) {
    case "APPROVED":
      return {
        label: "Approved",
        bg: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20",
        dot: "bg-emerald-500",
      };
    case "SUBMITTED":
      return {
        label: "Pending Review",
        bg: "bg-amber-50 text-amber-700 ring-1 ring-amber-600/20",
        dot: "bg-amber-500",
      };
    case "RESUBMITTED":
      return {
        label: "Re-Submitted",
        bg: "bg-orange-50 text-orange-700 ring-1 ring-orange-600/20",
        dot: "bg-orange-500",
      };
    case "MARKED":
      return {
        label: "Marked Wrong",
        bg: "bg-rose-50 text-rose-700 ring-1 ring-rose-600/20",
        dot: "bg-rose-500",
      };
    case "REJECTED":
      return {
        label: "Rejected",
        bg: "bg-slate-100 text-slate-700 ring-1 ring-slate-300",
        dot: "bg-slate-400",
      };
    default:
      return {
        label: status,
        bg: "bg-slate-50 text-slate-600",
        dot: "bg-slate-400",
      };
  }
}


// ── Searchable Multi-Select Checkbox Dropdown ──
type SearchableMultiSelectDropdownProps = {
  label: string;
  icon?: React.ReactNode;
  options: Array<{ id: string; label: string; sub?: string }>;
  selectedValues: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
};

function SearchableMultiSelectDropdown({
  label,
  icon,
  options,
  selectedValues,
  onChange,
  placeholder = "Search...",
}: SearchableMultiSelectDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const dropdownRef = useState<{ current: HTMLDivElement | null }>({ current: null })[0];

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen, dropdownRef]);

  const filtered = useMemo(() => {
    if (!query.trim()) return options;
    const q = query.toLowerCase().trim();
    return options.filter(
      (opt) => opt.label.toLowerCase().includes(q) || (opt.sub && opt.sub.toLowerCase().includes(q))
    );
  }, [options, query]);

  const toggleOption = (id: string) => {
    if (selectedValues.includes(id)) {
      onChange(selectedValues.filter((v) => v !== id));
    } else {
      onChange([...selectedValues, id]);
    }
  };

  const selectAll = () => {
    const allIds = Array.from(new Set([...selectedValues, ...filtered.map((o) => o.id)]));
    onChange(allIds);
  };

  const clearAll = () => {
    onChange([]);
  };

  return (
    <div className="relative" ref={(el) => { dropdownRef.current = el; }}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold shadow-2xs transition cursor-pointer ${
          selectedValues.length > 0
            ? "border-blue-400 bg-blue-50/70 text-blue-900"
            : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
        }`}
      >
        {icon}
        <span>{label}</span>
        {selectedValues.length > 0 && (
          <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-bold text-white">
            {selectedValues.length}
          </span>
        )}
        <ChevronDown size={14} className={`transition-transform ${isOpen ? "rotate-180 text-blue-600" : "text-slate-400"}`} />
      </button>

      {isOpen && (
        <div className="absolute left-0 top-full z-50 mt-1.5 w-72 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-xl animate-in fade-in">
          {/* Search box */}
          <div className="relative mb-2">
            <Search size={14} className="absolute left-2.5 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder={placeholder}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-1.5 pl-8 pr-7 text-xs text-slate-800 placeholder-slate-400 outline-none focus:border-blue-500 focus:bg-white"
              autoFocus
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-2 top-2 text-slate-400 hover:text-slate-600"
              >
                <X size={12} />
              </button>
            )}
          </div>

          {/* Quick Actions */}
          <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-1.5 px-1 text-[11px]">
            <button
              type="button"
              onClick={selectAll}
              className="font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
            >
              Select All
            </button>
            <span className="text-slate-300">|</span>
            <button
              type="button"
              onClick={clearAll}
              className="font-semibold text-slate-500 hover:text-slate-700 cursor-pointer"
            >
              Clear All ({selectedValues.length})
            </button>
          </div>

          {/* Option List */}
          <div className="max-h-60 overflow-y-auto space-y-0.5 pr-0.5">
            {filtered.length === 0 ? (
              <div className="py-4 text-center text-xs text-slate-400">No matches found</div>
            ) : (
              filtered.map((opt) => {
                const isChecked = selectedValues.includes(opt.id);
                return (
                  <label
                    key={opt.id}
                    className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs transition cursor-pointer select-none ${
                      isChecked ? "bg-blue-50/80 text-blue-900 font-semibold" : "hover:bg-slate-50 text-slate-700"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggleOption(opt.id)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="truncate text-xs">{opt.label}</p>
                      {opt.sub && <p className="truncate text-[10px] text-slate-400 font-normal">{opt.sub}</p>}
                    </div>
                  </label>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function ExpenseRegisterContent() {
  const { user, hasPermission } = useAuth();
  const isSuperAdmin = user?.loginCode === "RCX00000" || Boolean(user?.isSystemAccount);
  const canAccessCompanyExpenses =
    isSuperAdmin ||
    hasPermission("expenses.read") ||
    hasPermission("expenses.review") ||
    hasPermission("expenses.approve") ||
    hasPermission("expenses.manage_funds") ||
    hasPermission("expenses.admin");

  const [activeTab, setActiveTab] = useState<"ALL" | "APPROVALS" | "BALANCES">("ALL");
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [metrics, setMetrics] = useState<ExpenseMetrics | null>(null);
  const [balances, setBalances] = useState<BalanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Filters & Search
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [paymentModeFilter, setPaymentModeFilter] = useState("");
  const [selectedPaidBy, setSelectedPaidBy] = useState<string[]>([]);
  const [selectedPaidTo, setSelectedPaidTo] = useState<string[]>([]);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [employeesList, setEmployeesList] = useState<Array<{ id: string; name: string; employeeCode?: string; role?: string | null }>>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [totalPages, setTotalPages] = useState(1);

  // Custom Options
  const [categories, setCategories] = useState<CustomOption[]>([]);
  const [paymentModes, setPaymentModes] = useState<CustomOption[]>([]);

  // Selection & Collective Actions
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Viewer / Central Modal state
  const [viewerItem, setViewerItem] = useState<ExpenseRecord | null>(null);
  const [viewerTab, setViewerTab] = useState<"overview" | "receipts" | "audit">("overview");
  const [viewerLoading, setViewerLoading] = useState(false);
  const [markingReasonInput, setMarkingReasonInput] = useState("");
  const [actionBusy, setActionBusy] = useState(false);

  // Imprest Balances search, filter, and sorting
  const [imprestSearch, setImprestSearch] = useState("");
  const [imprestBalanceFilter, setImprestBalanceFilter] = useState<
    "ALL" | "NON_ZERO" | "POSITIVE" | "NEGATIVE" | "RECEIVED_GT_ZERO" | "SPENT_GT_ZERO" | "PENALTY_DUE"
  >("ALL");
  const [imprestSort, setImprestSort] = useState<
    "balanceDesc" | "balanceAsc" | "spentDesc" | "receivedDesc" | "nameAsc"
  >("balanceDesc");
  const [imprestPage, setImprestPage] = useState(1);
  const [imprestPageSize, setImprestPageSize] = useState(25);

  const imprestFilterCounts = useMemo(() => {
    if (!balances?.employees) {
      return { all: 0, nonZero: 0, positive: 0, negative: 0, receivedGtZero: 0, spentGtZero: 0 };
    }
    return {
      all: balances.employees.length,
      nonZero: balances.employees.filter((b) => Math.abs(b.fundBalance) >= 0.01).length,
      positive: balances.employees.filter((b) => b.fundBalance > 0.009).length,
      negative: balances.employees.filter((b) => b.fundBalance < -0.009).length,
      receivedGtZero: balances.employees.filter((b) => b.fundReceived > 0).length,
      spentGtZero: balances.employees.filter((b) => b.fundSpent > 0).length,
      penaltyDue: balances.employees.filter((b) => (b.penaltyDue ?? Math.max(0, b.penalty - (b.penaltyPaid || 0))) > 0.009).length,
    };
  }, [balances?.employees]);

  const filteredAndSortedEmployees = useMemo(() => {
    if (!balances?.employees) return [];
    const list = balances.employees.filter((b) => {
      // 1. Imprest balance filter
      if (imprestBalanceFilter === "NON_ZERO" && Math.abs(b.fundBalance) < 0.01) return false;
      if (imprestBalanceFilter === "POSITIVE" && b.fundBalance <= 0.009) return false;
      if (imprestBalanceFilter === "NEGATIVE" && b.fundBalance >= -0.009) return false;
      if (imprestBalanceFilter === "RECEIVED_GT_ZERO" && b.fundReceived <= 0) return false;
      if (imprestBalanceFilter === "SPENT_GT_ZERO" && b.fundSpent <= 0) return false;
      if (imprestBalanceFilter === "PENALTY_DUE" && (b.penaltyDue ?? Math.max(0, b.penalty - (b.penaltyPaid || 0))) <= 0.009) return false;

      // 2. Search query
      if (!imprestSearch.trim()) return true;
      const q = imprestSearch.toLowerCase().trim();
      return (
        b.employee.name?.toLowerCase().includes(q) ||
        b.employee.employeeCode?.toLowerCase().includes(q) ||
        (b.employee.role && b.employee.role.toLowerCase().includes(q))
      );
    });

    return [...list].sort((a, b) => {
      switch (imprestSort) {
        case "balanceDesc":
          return b.fundBalance - a.fundBalance;
        case "balanceAsc":
          return a.fundBalance - b.fundBalance;
        case "spentDesc":
          return b.fundSpent - a.fundSpent;
        case "receivedDesc":
          return b.fundReceived - a.fundReceived;
        case "nameAsc":
          return (a.employee.name || "").localeCompare(b.employee.name || "");
        default:
          return b.fundBalance - a.fundBalance;
      }
    });
  }, [balances?.employees, imprestBalanceFilter, imprestSearch, imprestSort]);

  const imprestTotalPages = Math.ceil(filteredAndSortedEmployees.length / imprestPageSize) || 1;
  const paginatedEmployees = useMemo(() => {
    const start = (imprestPage - 1) * imprestPageSize;
    return filteredAndSortedEmployees.slice(start, start + imprestPageSize);
  }, [filteredAndSortedEmployees, imprestPage, imprestPageSize]);

  // Modals
  const [bulkMarkModalOpen, setBulkMarkModalOpen] = useState(false);
  const [bulkMarkReason, setBulkMarkReason] = useState("");
  const [photoModalUrl, setPhotoModalUrl] = useState<string | null>(null);

  // Load custom options
  useEffect(() => {
    if (!canAccessCompanyExpenses) return;
    async function loadOptions() {
      try {
        const [cats, modes] = await Promise.all([
          apiRequest<CustomOption[]>("/crm/custom-options?category=EXPENSE_CATEGORY"),
          apiRequest<CustomOption[]>("/crm/custom-options?category=EXPENSE_PAYMENT_MODE"),
        ]);
        setCategories(cats);
        setPaymentModes(modes);
        void apiRequest<any>("/employees?limit=500")
          .then((res) => {
            const list = Array.isArray(res) ? res : res.items || res.data || [];
            setEmployeesList(list);
          })
          .catch(() => {});
      } catch (err) {
        console.error("Failed loading expense options", err);
      }
    }
    void loadOptions();
  }, [canAccessCompanyExpenses]);

    // Dropdown options for Paid By and Paid To
  const paidByOptions = useMemo(() => {
    return [
      { id: "COMPANY", label: "RCX Light (Company)", sub: "Corporate Account" },
      ...employeesList.map((emp) => ({
        id: emp.id,
        label: emp.name,
        sub: [emp.employeeCode, emp.role].filter(Boolean).join(" · ") || "Staff",
      })),
    ];
  }, [employeesList]);

  const paidToOptions = useMemo(() => {
    const opts: Array<{ id: string; label: string; sub?: string }> = [];
    employeesList.forEach((emp) => {
      opts.push({
        id: emp.id,
        label: emp.name,
        sub: [emp.employeeCode, emp.role].filter(Boolean).join(" · ") || "Employee",
      });
    });
    const seenVendors = new Set<string>();
    expenses.forEach((e) => {
      if (e.recipientName && !seenVendors.has(e.recipientName.trim().toLowerCase())) {
        seenVendors.add(e.recipientName.trim().toLowerCase());
        opts.push({
          id: e.recipientName.trim(),
          label: e.recipientName.trim(),
          sub: "Vendor / Payee",
        });
      }
    });
    return opts;
  }, [employeesList, expenses]);

  // Fetch Expenses
  const fetchExpenses = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (statusFilter) params.set("status", statusFilter);
      if (activeTab === "APPROVALS") {
        // Approval queue: SUBMITTED or RESUBMITTED
        if (!statusFilter) params.set("status", "SUBMITTED");
      }
      if (categoryFilter) params.set("categoryKey", categoryFilter);
      if (paymentModeFilter) params.set("paymentMode", paymentModeFilter);
      if (selectedPaidBy.length > 0) params.set("paidBy", selectedPaidBy.join(","));
      if (selectedPaidTo.length > 0) params.set("paidTo", selectedPaidTo.join(","));
      if (fromDate) params.set("from", fromDate);
      if (toDate) params.set("to", toDate);
      params.set("page", String(page));
      params.set("limit", String(pageSize));

      const res = await apiRequest<{
        items: ExpenseRecord[];
        total: number;
        totalPages: number;
        metrics: ExpenseMetrics;
      }>(`/expenses?${params.toString()}`);

      setExpenses(res.items);
      setMetrics(res.metrics);
      setTotalPages(res.totalPages || 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load expenses.");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, categoryFilter, paymentModeFilter, selectedPaidBy, selectedPaidTo, fromDate, toDate, page, pageSize, activeTab]);

  // Fetch Balances
  const fetchBalances = useCallback(async () => {
    try {
      const res = await apiRequest<BalanceResponse>("/expenses/balances");
      setBalances(res);
    } catch (err) {
      console.error("Failed to load balances", err);
    }
  }, []);

  useEffect(() => {
    if (!canAccessCompanyExpenses) return;
    if (activeTab === "BALANCES") {
      void fetchBalances();
    } else {
      void fetchExpenses();
    }
  }, [activeTab, fetchExpenses, fetchBalances, canAccessCompanyExpenses]);

  // Open Viewer Modal for an item
  const openViewer = async (item: ExpenseRecord) => {
    setViewerItem(item);
    setViewerTab("overview");
    setMarkingReasonInput(item.markingReason || "");
    setViewerLoading(true);
    try {
      const full = await apiRequest<ExpenseRecord>(`/expenses/${item.id}`);
      setViewerItem(full);
      setMarkingReasonInput(full.markingReason || "");
    } catch {
      // fallback to item
    } finally {
      setViewerLoading(false);
    }
  };

  const closeViewer = () => {
    setViewerItem(null);
    setMarkingReasonInput("");
  };

  // Single Approve Action
  const handleApprove = async (id: string) => {
    setActionBusy(true);
    try {
      await apiRequest(`/expenses/${id}/approve`, {
        method: "POST",
        body: JSON.stringify({ reason: "Approved via Expense Viewer" }),
      });
      setNotice("Expense successfully approved.");
      closeViewer();
      await fetchExpenses();
      setTimeout(() => setNotice(""), 3500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to approve expense.");
    } finally {
      setActionBusy(false);
    }
  };

  // Single Mark Action
  const handleMark = async (id: string) => {
    if (!markingReasonInput.trim()) {
      alert("Please provide a reason for marking this expense as wrong / requiring correction.");
      return;
    }

    if (viewerItem?.status === "APPROVED") {
      if (
        !confirm(
          "This expense is currently APPROVED. Marking it wrong will revoke its approved status and return it to the employee for revision. Are you sure you want to proceed?",
        )
      ) {
        return;
      }
    }

    setActionBusy(true);
    try {
      await apiRequest(`/expenses/${id}/review`, {
        method: "POST",
        body: JSON.stringify({
          action: "MARKED",
          reason: markingReasonInput.trim(),
        }),
      });
      setNotice(
        viewerItem?.status === "APPROVED"
          ? "Approval revoked and expense marked wrong successfully."
          : "Expense marked as wrong (excluded from calculations until resolved).",
      );
      closeViewer();
      await fetchExpenses();
      setTimeout(() => setNotice(""), 3500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to mark expense.");
    } finally {
      setActionBusy(false);
    }
  };

  // Selection toggles
  const toggleSelectAll = () => {
    if (selectedIds.size === expenses.length && expenses.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(expenses.map((e) => e.id)));
    }
  };

  const toggleSelectOne = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  // Bulk Approve
  const handleBulkApprove = async () => {
    if (selectedIds.size === 0) return;
    if (!confirm(`Are you sure you want to approve ${selectedIds.size} selected expenses?`)) return;

    setActionBusy(true);
    try {
      await apiRequest("/expenses/bulk-review", {
        method: "POST",
        body: JSON.stringify({
          ids: Array.from(selectedIds),
          action: "APPROVED",
          reason: "Bulk approved by finance manager",
        }),
      });
      setNotice(`Successfully approved ${selectedIds.size} expenses.`);
      setSelectedIds(new Set());
      await fetchExpenses();
      setTimeout(() => setNotice(""), 3500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bulk approval failed.");
    } finally {
      setActionBusy(false);
    }
  };

  // Bulk Mark Confirm
  const handleBulkMarkSubmit = async () => {
    if (selectedIds.size === 0) return;
    setActionBusy(true);
    try {
      await apiRequest("/expenses/bulk-review", {
        method: "POST",
        body: JSON.stringify({
          ids: Array.from(selectedIds),
          action: "MARKED",
          reason: bulkMarkReason.trim() || "Flagged in bulk review for revision",
        }),
      });
      setNotice(`Marked ${selectedIds.size} expenses as wrong.`);
      setSelectedIds(new Set());
      setBulkMarkModalOpen(false);
      setBulkMarkReason("");
      await fetchExpenses();
      setTimeout(() => setNotice(""), 3500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bulk mark failed.");
    } finally {
      setActionBusy(false);
    }
  };

  // Export CSV
  const handleExportCSV = () => {
    const toExport = selectedIds.size > 0
      ? expenses.filter((e) => selectedIds.has(e.id))
      : expenses;

    if (toExport.length === 0) {
      alert("No records to export.");
      return;
    }

    const headers = [
      "Code",
      "Date",
      "Paid By",
      "Project",
      "Particular",
      "Category",
      "Amount",
      "Transaction Charge",
      "Payment Mode",
      "Recipient",
      "Status",
      "Remarks",
    ];

    const rows = toExport.map((e) => [
      e.code || "",
      e.date.slice(0, 10),
      e.paidByCompany ? "RCX Light Private Limited" : e.paidByEmployee?.name || "",
      e.project ? `${e.project.projectId} ${e.project.name}` : "",
      `"${(e.particular || "").replace(/"/g, '""')}"`,
      e.categoryKey,
      e.amount,
      e.transactionCharge,
      e.paymentMode,
      `"${(e.recipientName || "").replace(/"/g, '""')}"`,
      e.status,
      `"${(e.remarks || "").replace(/"/g, '""')}"`,
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `expenses_export_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (user && !canAccessCompanyExpenses) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 mb-4 shadow-sm">
          <AlertTriangle size={28} />
        </div>
        <h2 className="text-xl font-bold text-slate-900 mb-2">Access Denied</h2>
        <p className="text-sm text-slate-600 leading-relaxed mb-6">
          You do not have permission to view or manage the Company Expense Register. If you need to submit or track your own personal expenses, please use the Expenses application.
        </p>
        <Link
          href="/app/expenses"
          className="inline-flex items-center justify-center rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 transition"
        >
          Go to Expenses App
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1560px] px-3 py-6 sm:px-6 lg:px-8 space-y-6 text-slate-800">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-blue-100 p-1.5 text-blue-700">
              <Receipt size={20} />
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Expense Register & Approvals
            </h1>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Company-wide financial register for site expenditures, fund advances, and approval reviews.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/app/expenses"
            target="_blank"
            className={buttonSecondary}
            title="Open Expenses App"
          >
            <Smartphone size={16} />
            Expense App
          </Link>
          <button
            type="button"
            onClick={() => {
              if (activeTab === "BALANCES") void fetchBalances();
              else void fetchExpenses();
            }}
            className={buttonSecondary}
            title="Refresh"
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            className={buttonSecondary}
          >
            <Download size={15} />
            Export CSV
          </button>
        </div>
      </div>

      {/* Notices & Alerts */}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 flex items-center gap-2">
          <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 flex items-center gap-2">
          <AlertTriangle size={16} className="text-rose-600 shrink-0" />
          {error}
        </div>
      )}

      {/* Top Metric Cards */}
      {metrics && (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-5 shadow-2xs min-w-0">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider truncate">Total Volume</span>
              <Receipt size={16} className="text-blue-600 shrink-0" />
            </div>
            <p className="mt-2 text-base sm:text-2xl font-bold text-slate-900 truncate" title={formatCurrency(metrics.totalAmount)}>
              {formatCurrency(metrics.totalAmount)}
            </p>
            <span className="mt-1 block text-[11px] sm:text-xs text-slate-400 truncate">
              {metrics.totalCount} total entries
            </span>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-5 shadow-2xs min-w-0">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider truncate">Approved</span>
              <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
            </div>
            <p className="mt-2 text-base sm:text-2xl font-bold text-emerald-600 truncate" title={formatCurrency(metrics.statusBreakdown?.APPROVED?.sum || 0)}>
              {formatCurrency(metrics.statusBreakdown?.APPROVED?.sum || 0)}
            </p>
            <span className="mt-1 block text-[11px] sm:text-xs text-slate-400 truncate">
              {metrics.statusBreakdown?.APPROVED?.count || 0} approved records
            </span>
          </div>

          <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-3.5 sm:p-5 shadow-2xs min-w-0">
            <div className="flex items-center justify-between text-amber-700">
              <span className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider truncate">Pending Review</span>
              <Clock size={16} className="text-amber-600 shrink-0" />
            </div>
            <p className="mt-2 text-base sm:text-2xl font-bold text-amber-700 truncate">
              {metrics.statusBreakdown?.SUBMITTED?.count || 0}
            </p>
            <span className="mt-1 block text-[11px] sm:text-xs text-amber-600/80 truncate">
              {formatCurrency(metrics.statusBreakdown?.SUBMITTED?.sum || 0)} awaiting sign-off
            </span>
          </div>

          <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-3.5 sm:p-5 shadow-2xs min-w-0">
            <div className="flex items-center justify-between text-rose-700">
              <span className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider truncate">Marked Wrong</span>
              <AlertTriangle size={16} className="text-rose-600 shrink-0" />
            </div>
            <p className="mt-2 text-base sm:text-2xl font-bold text-rose-700 truncate">
              {metrics.statusBreakdown?.MARKED?.count || 0}
            </p>
            <span className="mt-1 block text-[11px] sm:text-xs text-rose-600/80 truncate">
              Excluded from live balance
            </span>
          </div>
        </div>
      )}

      {/* Tab Navigation */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-3 overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab("ALL")}
          className={`shrink-0 rounded-xl px-4 py-2 text-sm font-semibold transition ${activeTab === "ALL"
              ? "bg-slate-900 text-white"
              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
        >
          All Expenses ({metrics?.totalCount || 0})
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab("APPROVALS");
            setStatusFilter("SUBMITTED");
          }}
          className={`shrink-0 rounded-xl px-4 py-2 text-sm font-semibold transition flex items-center gap-2 ${activeTab === "APPROVALS"
              ? "bg-amber-600 text-white"
              : "bg-amber-50 text-amber-700 hover:bg-amber-100"
            }`}
        >
          <Clock size={15} />
          Approval Queue ({metrics?.statusBreakdown?.SUBMITTED?.count || 0})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("BALANCES")}
          className={`shrink-0 rounded-xl px-4 py-2 text-sm font-semibold transition flex items-center gap-2 ${activeTab === "BALANCES"
              ? "bg-blue-600 text-white"
              : "bg-blue-50 text-blue-700 hover:bg-blue-100"
            }`}
        >
          <Wallet size={15} />
          Imprest Balances
        </button>
      </div>

      {/* TAB 1 & 2: Expense Register Table */}
      {activeTab !== "BALANCES" && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xs">
            <div className="relative min-w-[240px] flex-1">
              <Search size={16} className="absolute left-3.5 top-3 text-slate-400" />
              <input
                type="text"
                placeholder="Search particular, vendor, code, employee..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className={`${inputClass} pl-9`}
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-blue-600"
            >
              <option value="">All Statuses</option>
              <option value="SUBMITTED">Pending Review</option>
              <option value="APPROVED">Approved</option>
              <option value="MARKED">Marked Wrong</option>
              <option value="RESUBMITTED">Re-Submitted</option>
              <option value="REJECTED">Rejected</option>
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-blue-600 max-w-[180px]"
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.label}>
                  {c.label}
                </option>
              ))}
            </select>

            <select
              value={paymentModeFilter}
              onChange={(e) => {
                setPaymentModeFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-blue-600 shadow-2xs"
            >
              <option value="">All Modes</option>
              {paymentModes.map((m) => (
                <option key={m.id} value={m.label}>
                  {m.label}
                </option>
              ))}
            </select>

            {/* Paid By Searchable Dropdown Checkbox */}
            <SearchableMultiSelectDropdown
              label="Paid By"
              icon={<User size={13} className="text-slate-500" />}
              options={paidByOptions}
              selectedValues={selectedPaidBy}
              onChange={(values) => {
                setSelectedPaidBy(values);
                setPage(1);
              }}
              placeholder="Search employee or company..."
            />

            {/* Paid To Searchable Dropdown Checkbox */}
            <SearchableMultiSelectDropdown
              label="Paid To"
              icon={<Users size={13} className="text-slate-500" />}
              options={paidToOptions}
              selectedValues={selectedPaidTo}
              onChange={(values) => {
                setSelectedPaidTo(values);
                setPage(1);
              }}
              placeholder="Search recipient or vendor..."
            />

            {/* From Date Filter */}
            <div className="flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 shadow-2xs focus-within:border-blue-600">
              <Calendar size={13} className="text-slate-400 shrink-0" />
              <span className="text-[11px] font-semibold text-slate-400 shrink-0">From:</span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setPage(1);
                }}
                className="bg-transparent text-xs font-semibold text-slate-700 outline-none cursor-pointer"
              />
              {fromDate && (
                <button
                  type="button"
                  onClick={() => {
                    setFromDate("");
                    setPage(1);
                  }}
                  className="text-slate-400 hover:text-slate-600 cursor-pointer"
                  title="Clear from date"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            {/* To Date Filter */}
            <div className="flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 shadow-2xs focus-within:border-blue-600">
              <Calendar size={13} className="text-slate-400 shrink-0" />
              <span className="text-[11px] font-semibold text-slate-400 shrink-0">To:</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setPage(1);
                }}
                className="bg-transparent text-xs font-semibold text-slate-700 outline-none cursor-pointer"
              />
              {toDate && (
                <button
                  type="button"
                  onClick={() => {
                    setToDate("");
                    setPage(1);
                  }}
                  className="text-slate-400 hover:text-slate-600 cursor-pointer"
                  title="Clear to date"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            {(search || statusFilter || categoryFilter || paymentModeFilter || selectedPaidBy.length > 0 || selectedPaidTo.length > 0 || fromDate || toDate) && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setStatusFilter("");
                  setCategoryFilter("");
                  setPaymentModeFilter("");
                  setSelectedPaidBy([]);
                  setSelectedPaidTo([]);
                  setFromDate("");
                  setToDate("");
                  setPage(1);
                }}
                className={buttonGhost + " text-xs py-1.5 px-2.5"}
              >
                <X size={14} />
                Clear Filters
              </button>
            )}
          </div>

          {/* Collective Action Bar */}
          {selectedIds.size > 0 && (
            <div className="flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-semibold text-blue-900 shadow-xs animate-in fade-in">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-xs text-white">
                  {selectedIds.size}
                </span>
                <span>records selected</span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleBulkApprove}
                  disabled={actionBusy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 transition"
                >
                  <Check size={14} />
                  Bulk Approve
                </button>

                <button
                  type="button"
                  onClick={() => setBulkMarkModalOpen(true)}
                  disabled={actionBusy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700 transition"
                >
                  <AlertTriangle size={14} />
                  Bulk Mark Wrong
                </button>

                <button
                  type="button"
                  onClick={handleExportCSV}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 border border-slate-300 transition"
                >
                  <Download size={14} />
                  Export
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set())}
                  className="text-xs text-blue-700 hover:underline px-2"
                >
                  Deselect All
                </button>
              </div>
            </div>
          )}

          {/* Main Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[960px] lg:min-w-0 lg:w-full text-left text-sm text-slate-600">
                <thead className="border-b border-slate-200 bg-slate-50/75 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="w-10 px-3.5 py-3.5 whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={selectedIds.size === expenses.length && expenses.length > 0}
                        onChange={toggleSelectAll}
                        className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                    </th>
                    <th className="px-3.5 py-3.5 whitespace-nowrap">Date</th>
                    <th className="px-3.5 py-3.5 whitespace-nowrap">Paid By</th>
                    <th className="px-3.5 py-3.5 whitespace-nowrap">Project</th>
                    <th className="px-3.5 py-3.5 min-w-[180px] lg:min-w-0">Particular</th>
                    <th className="px-3.5 py-3.5 whitespace-nowrap">Category</th>
                    <th className="px-3.5 py-3.5 text-right whitespace-nowrap">Amount</th>
                    <th className="px-3.5 py-3.5 whitespace-nowrap">Mode</th>
                    <th className="px-3.5 py-3.5 whitespace-nowrap">Status</th>
                    <th className="px-3.5 py-3.5 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={10} className="px-4 py-12 text-center text-slate-400">
                        <RefreshCw className="mx-auto mb-2 h-6 w-6 animate-spin text-slate-300" />
                        Loading expenses...
                      </td>
                    </tr>
                  ) : expenses.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="px-4 py-12 text-center text-slate-400">
                        No expense records found matching your filters.
                      </td>
                    </tr>
                  ) : (
                    expenses.map((item) => {
                      const badge = getStatusBadge(item.status);
                      const isSelected = selectedIds.has(item.id);

                      return (
                        <tr
                          key={item.id}
                          className={`transition hover:bg-slate-50/80 cursor-pointer ${isSelected ? "bg-blue-50/40" : ""
                            }`}
                          onClick={() => openViewer(item)}
                        >
                          <td
                            className="px-3.5 py-3 whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelectOne(item.id)}
                              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                            />
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-3 font-medium text-slate-900">
                            {displayDate(item.date)}
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-3">
                            {item.paidByCompany ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                                <Building size={14} className="text-slate-400" />
                                RCX Light Co.
                              </span>
                            ) : (
                              <span className="font-medium text-slate-700">
                                {item.paidByEmployee?.name || "Field Staff"}
                              </span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-3">
                            {item.project ? (
                              <span className="inline-flex items-center gap-1 text-blue-700 font-medium">
                                {item.project.projectId}
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="px-3.5 py-3 font-semibold text-slate-900 max-w-[220px] truncate lg:max-w-none">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span>{item.particular}</span>
                              {item.periodicBill && (
                                <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 border border-blue-200 shrink-0">
                                  <CalendarClock size={11} className="text-blue-600" />
                                  Bill #{item.periodicBill.billNumber}
                                </span>
                              )}
                            </div>
                            {item.markingReason && (
                              <span className="block text-[11px] font-normal text-rose-600 truncate">
                                ⚠ {item.markingReason}
                              </span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-3">
                            <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                              {item.categoryKey}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-3 text-right font-bold text-slate-900">
                            {formatCurrency(item.amount)}
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-3 text-xs font-medium text-slate-600">
                            {item.paymentMode}
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-3">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${badge.bg}`}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} />
                              {badge.label}
                            </span>
                          </td>
                          <td
                            className="whitespace-nowrap px-3.5 py-3 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => openViewer(item)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                            >
                              <Eye size={13} />
                              View
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination & Records Per Page */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-slate-200 px-4 py-3 text-xs font-medium text-slate-500">
              <div className="flex flex-wrap items-center gap-3">
                <span>
                  {metrics && metrics.totalCount > 0
                    ? `Showing ${(page - 1) * pageSize + 1} to ${Math.min(page * pageSize, metrics.totalCount)} of ${metrics.totalCount} records`
                    : "No records"}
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
              <div className="flex items-center gap-2">
                <span>Page {page} of {totalPages}</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded-lg border border-slate-200 px-2.5 py-1 disabled:opacity-40 hover:bg-slate-50 transition"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="rounded-lg border border-slate-200 px-2.5 py-1 disabled:opacity-40 hover:bg-slate-50 transition"
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Imprest Balances Dashboard */}
      {activeTab === "BALANCES" && balances && (
        <div className="space-y-6">
          {/* Company Master Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-2xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-100 pb-4 gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  {balances.company.name} ({balances.company.employeeCode})
                </h2>
                <p className="text-xs text-slate-500">Master Company Cash Account</p>
              </div>
              <div className="text-left sm:text-right">
                <span className="text-xs font-semibold uppercase text-slate-400">Net Fund Position</span>
                <p className="text-xl sm:text-2xl font-black text-slate-900 truncate">
                  {formatCurrency(balances.company.fundBalance)}
                </p>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 pt-3 border-t border-slate-100">
              <div className="min-w-0">
                <span className="text-[11px] sm:text-xs text-slate-500 block truncate">Total Capital In</span>
                <p className="text-base sm:text-lg font-bold text-emerald-600 truncate">
                  {formatCurrency(balances.company.fundReceived)}
                </p>
              </div>
              <div className="min-w-0">
                <span className="text-[11px] sm:text-xs text-slate-500 block truncate">Direct Spend</span>
                <p className="text-base sm:text-lg font-bold text-slate-900 truncate">
                  {formatCurrency(balances.company.fundSpent)}
                </p>
              </div>
              <div className="min-w-0">
                <span className="text-[11px] sm:text-xs text-slate-500 block truncate">Penalties Paid (Salary)</span>
                <p className="text-base sm:text-lg font-bold text-emerald-600 truncate">
                  {formatCurrency(balances.company.penaltyPaid || 0)}
                </p>
              </div>
              <div className="min-w-0">
                <span className="text-[11px] sm:text-xs text-slate-500 block truncate">Penalties Due</span>
                <p className="text-base sm:text-lg font-bold text-rose-600 truncate">
                  {formatCurrency(balances.company.penaltyDue || 0)}
                </p>
              </div>
            </div>
          </div>

          {/* Employee Imprest Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-200 px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h3 className="font-bold text-slate-900">Employee Imprest Cash Ledgers</h3>
                <p className="text-xs text-slate-500">
                  Live calculated balances: Opening + Received - Funds Spent. Penalties are counted separately and settled via salary fund penalties.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative min-w-[200px] sm:min-w-[240px]">
                  <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={imprestSearch}
                    onChange={(e) => setImprestSearch(e.target.value)}
                    placeholder="Search employee, ID, role..."
                    className={inputClass + " pl-8 text-xs py-1.5 shadow-2xs"}
                  />
                  {imprestSearch && (
                    <button
                      type="button"
                      onClick={() => setImprestSearch("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <Filter size={14} className="text-slate-400 shrink-0" />
                  <select
                    value={imprestBalanceFilter}
                    onChange={(e) => setImprestBalanceFilter(e.target.value as any)}
                    className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs hover:border-slate-400 cursor-pointer"
                  >
                    <option value="ALL">All Balances ({imprestFilterCounts.all})</option>
                    <option value="NON_ZERO">⚡ Non-Zero Balances ({imprestFilterCounts.nonZero})</option>
                    <option value="POSITIVE">🟢 Positive (+ve / In Hand) ({imprestFilterCounts.positive})</option>
                    <option value="NEGATIVE">🔴 Negative (-ve / Due to Staff) ({imprestFilterCounts.negative})</option>
                    <option value="RECEIVED_GT_ZERO">📥 Funds Received &gt; 0 ({imprestFilterCounts.receivedGtZero})</option>
                    <option value="SPENT_GT_ZERO">💸 Funds Spent &gt; 0 ({imprestFilterCounts.spentGtZero})</option>
                    <option value="PENALTY_DUE">⚠️ Penalty Due ({imprestFilterCounts.penaltyDue})</option>
                  </select>
                </div>

                <div className="flex items-center gap-1.5">
                  <ArrowUpDown size={14} className="text-slate-400 shrink-0" />
                  <select
                    value={imprestSort}
                    onChange={(e) => setImprestSort(e.target.value as any)}
                    className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-2xs hover:border-slate-400 cursor-pointer"
                  >
                    <option value="balanceDesc">Highest Balance First</option>
                    <option value="balanceAsc">Lowest / Due to Staff First</option>
                    <option value="spentDesc">Highest Spend First</option>
                    <option value="receivedDesc">Highest Received First</option>
                    <option value="nameAsc">Employee Name (A-Z)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Quick Imprest Balance Filter Pills */}
            <div className="px-6 py-2.5 bg-slate-50/60 border-b border-slate-100 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="font-semibold text-slate-500 mr-1 text-[11px]">Filter Balances:</span>
              <button
                type="button"
                onClick={() => setImprestBalanceFilter("ALL")}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  imprestBalanceFilter === "ALL" ? "bg-slate-900 text-white shadow-2xs" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
                }`}
              >
                All ({imprestFilterCounts.all})
              </button>
              <button
                type="button"
                onClick={() => setImprestBalanceFilter("NON_ZERO")}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  imprestBalanceFilter === "NON_ZERO" ? "bg-indigo-600 text-white shadow-2xs" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
                }`}
              >
                Non-Zero ({imprestFilterCounts.nonZero})
              </button>
              <button
                type="button"
                onClick={() => setImprestBalanceFilter("POSITIVE")}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  imprestBalanceFilter === "POSITIVE" ? "bg-emerald-600 text-white shadow-2xs" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
                }`}
              >
                +ve In Hand ({imprestFilterCounts.positive})
              </button>
              <button
                type="button"
                onClick={() => setImprestBalanceFilter("NEGATIVE")}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  imprestBalanceFilter === "NEGATIVE" ? "bg-rose-600 text-white shadow-2xs" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
                }`}
              >
                -ve Due to Staff ({imprestFilterCounts.negative})
              </button>
              <button
                type="button"
                onClick={() => setImprestBalanceFilter("RECEIVED_GT_ZERO")}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  imprestBalanceFilter === "RECEIVED_GT_ZERO" ? "bg-blue-600 text-white shadow-2xs" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
                }`}
              >
                Received &gt; 0 ({imprestFilterCounts.receivedGtZero})
              </button>
              <button
                type="button"
                onClick={() => setImprestBalanceFilter("SPENT_GT_ZERO")}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  imprestBalanceFilter === "SPENT_GT_ZERO" ? "bg-amber-600 text-white shadow-2xs" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
                }`}
              >
                Spent &gt; 0 ({imprestFilterCounts.spentGtZero})
              </button>
              <button
                type="button"
                onClick={() => setImprestBalanceFilter("PENALTY_DUE")}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  imprestBalanceFilter === "PENALTY_DUE" ? "bg-rose-600 text-white shadow-2xs" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
                }`}
              >
                Penalty Due ({imprestFilterCounts.penaltyDue})
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[880px] lg:min-w-0 lg:w-full text-left text-sm text-slate-600">
                <thead className="border-b border-slate-200 bg-slate-50/75 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5 whitespace-nowrap">Employee</th>
                    <th className="px-5 py-3.5 text-right whitespace-nowrap">Opening</th>
                    <th className="px-5 py-3.5 text-right whitespace-nowrap">Funds Received</th>
                    <th className="px-5 py-3.5 text-right whitespace-nowrap">Funds Spent</th>
                    <th className="px-5 py-3.5 text-right whitespace-nowrap">Late Penalty</th>
                    <th className="px-5 py-3.5 text-right whitespace-nowrap">Penalty Paid</th>
                    <th className="px-5 py-3.5 text-right whitespace-nowrap">Penalty Due</th>
                    <th className="px-5 py-3.5 text-right whitespace-nowrap">Live Imprest Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedEmployees.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-5 py-10 text-center text-xs text-slate-400">
                        {imprestSearch ? `No employee ledgers matching "${imprestSearch}".` : "No employee imprest accounts found."}
                      </td>
                    </tr>
                  ) : (
                    paginatedEmployees.map((b) => {
                      const isNegative = b.fundBalance < 0;
                      const due = b.penaltyDue ?? Math.max(0, b.penalty - (b.penaltyPaid || 0));
                      return (
                        <tr key={b.employee.id} className="hover:bg-slate-50/70 transition">
                          <td className="px-5 py-3.5 font-medium text-slate-900 whitespace-nowrap">
                            <div>{b.employee.name}</div>
                            <div className="text-xs text-slate-400 font-mono">
                              {b.employee.employeeCode} · {b.employee.role || "Staff"}
                            </div>
                          </td>
                          <td className="px-5 py-3.5 text-right font-medium text-slate-600 whitespace-nowrap">
                            {formatCurrency(b.openingBalance)}
                          </td>
                          <td className="px-5 py-3.5 text-right font-bold text-emerald-600 whitespace-nowrap">
                            {formatCurrency(b.fundReceived)}
                          </td>
                          <td className="px-5 py-3.5 text-right font-bold text-slate-900 whitespace-nowrap">
                            {formatCurrency(b.fundSpent)}
                          </td>
                          <td className="px-5 py-3.5 text-right text-rose-600 font-medium whitespace-nowrap">
                            {b.penalty > 0 ? formatCurrency(b.penalty) : "₹0.00"}
                          </td>
                          <td className="px-5 py-3.5 text-right text-emerald-600 font-medium whitespace-nowrap">
                            {(b.penaltyPaid || 0) > 0 ? formatCurrency(b.penaltyPaid) : "₹0.00"}
                          </td>
                          <td className="px-5 py-3.5 text-right whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold ${
                                due > 0
                                  ? "bg-rose-50 text-rose-700 ring-1 ring-rose-200"
                                  : "text-slate-500"
                              }`}
                            >
                              {formatCurrency(due)}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-right whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
                                isNegative
                                  ? "bg-rose-50 text-rose-700 ring-1 ring-rose-600/20"
                                  : "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20"
                              }`}
                            >
                              {formatCurrency(b.fundBalance)}
                              {isNegative && " (Due to staff)"}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Imprest Balances Pagination */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-slate-200 px-4 py-3 text-xs font-medium text-slate-500">
              <div className="flex flex-wrap items-center gap-3">
                <span>
                  {filteredAndSortedEmployees.length > 0
                    ? `Showing ${(imprestPage - 1) * imprestPageSize + 1} to ${Math.min(imprestPage * imprestPageSize, filteredAndSortedEmployees.length)} of ${filteredAndSortedEmployees.length} employees`
                    : "No records"}
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-400">Records per page:</span>
                  <select
                    value={imprestPageSize}
                    onChange={(e) => {
                      setImprestPageSize(Number(e.target.value));
                      setImprestPage(1);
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
              <div className="flex items-center gap-2">
                <span>Page {imprestPage} of {imprestTotalPages}</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={imprestPage <= 1}
                    onClick={() => setImprestPage((p) => Math.max(1, p - 1))}
                    className="rounded-lg border border-slate-200 px-2.5 py-1 disabled:opacity-40 hover:bg-slate-50 transition"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={imprestPage >= imprestTotalPages}
                    onClick={() => setImprestPage((p) => Math.min(imprestTotalPages, p + 1))}
                    className="rounded-lg border border-slate-200 px-2.5 py-1 disabled:opacity-40 hover:bg-slate-50 transition"
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Central Pop Up Modal: Expense Record Details & Review (Referenced from Leads & Employee Management) */}
      {viewerItem && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/65 backdrop-blur-xs p-2 sm:p-4 lg:p-6 flex items-center justify-center animate-in fade-in duration-150"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeViewer();
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="expense-viewer-title"
            className="relative mx-auto my-auto flex w-full max-w-4xl max-h-[92vh] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 shadow-2xl"
          >
            {/* Header: Overview info, Status badge, Quick Actions & Close Button */}
            <header className="border-b border-slate-200 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-7">
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-50 border border-blue-200 text-blue-700">
                    <Receipt size={24} />
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold uppercase tracking-wider text-slate-500">
                        {viewerItem.code ? `#${viewerItem.code}` : `#${viewerItem.id.slice(0, 8)}`}
                      </span>
                      {(() => {
                        const badge = getStatusBadge(viewerItem.status);
                        return (
                          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.bg}`}>
                            <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} />
                            {badge.label}
                          </span>
                        );
                      })()}
                      {viewerItem.paidByCompany && (
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700">
                          Company Paid
                        </span>
                      )}
                    </div>

                    <h2
                      id="expense-viewer-title"
                      className="mt-1 truncate text-lg sm:text-xl font-bold tracking-tight text-slate-900"
                    >
                      {viewerItem.particular}
                    </h2>
                    <p className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5 mt-0.5">
                      <span>{displayDate(viewerItem.date)}</span>
                      <span>•</span>
                      <span className="font-medium text-slate-700">{viewerItem.categoryKey}</span>
                      <span>•</span>
                      <span>{viewerItem.paymentMode}</span>
                      {viewerItem.location && (
                        <>
                          <span>•</span>
                          <span>{viewerItem.location}</span>
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right hidden sm:block">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">Total Amount</span>
                    <span className="text-xl font-black text-slate-900">
                      {formatCurrency(viewerItem.amount)}
                    </span>
                  </div>

                  <button
                    type="button"
                    aria-label="Close expense viewer"
                    onClick={closeViewer}
                    className="rounded-xl border border-slate-200 bg-white p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              {/* Navigation Tabs (Overview, Receipts, Audit History) */}
              <nav
                aria-label="Expense detail sections"
                className="flex gap-1 overflow-x-auto border-t border-slate-100 px-5 sm:px-7"
              >
                {[
                  { key: "overview", label: "Overview", icon: FileText },
                  {
                    key: "receipts",
                    label: "Receipts & Vouchers",
                    icon: Camera,
                    badge: [
                      ...(viewerItem.invoicePhotoKey ? viewerItem.invoicePhotoKey.split(",") : []),
                      ...(viewerItem.paymentReceiptKey ? viewerItem.paymentReceiptKey.split(",") : []),
                      ...(viewerItem.productPhotoKey ? viewerItem.productPhotoKey.split(",") : []),
                    ].filter(Boolean).length,
                  },
                  {
                    key: "audit",
                    label: "Approval Timeline & Logs",
                    icon: History,
                    badge: viewerItem.logs?.length || 0,
                  },
                ].map((t) => {
                  const Icon = t.icon;
                  const isActive = viewerTab === t.key;
                  return (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setViewerTab(t.key as "overview" | "receipts" | "audit")}
                      className={`shrink-0 flex items-center gap-2 border-b-2 px-4 py-3 text-xs sm:text-sm font-semibold transition ${
                        isActive
                          ? "border-blue-600 text-blue-700"
                          : "border-transparent text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      <Icon size={15} />
                      {t.label}
                      {t.badge !== undefined && t.badge > 0 && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            isActive ? "bg-blue-100 text-blue-800" : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {t.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </header>

            {/* Modal Body Content */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-7 space-y-6">
              {/* TAB 1: OVERVIEW */}
              {viewerTab === "overview" && (
                <div className="space-y-6">
                  {/* Financial Breakdown Cards */}
                  <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                    <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-3.5 shadow-2xs min-w-0">
                      <span className="text-[11px] font-semibold text-slate-400 block truncate">Total Claimed</span>
                      <p className="text-sm sm:text-lg font-black text-slate-900 mt-1 truncate">
                        {formatCurrency(viewerItem.amount)}
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-3.5 shadow-2xs min-w-0">
                      <span className="text-[11px] font-semibold text-slate-400 block truncate">Tx Charges</span>
                      <p className="text-sm sm:text-lg font-bold text-slate-700 mt-1 truncate">
                        {viewerItem.transactionCharge > 0 ? formatCurrency(viewerItem.transactionCharge) : "₹0.00"}
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-3.5 shadow-2xs min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-semibold text-slate-400 block truncate">Late Penalty</span>
                        {viewerItem.latePenalty > 0 && (
                          <span className="text-[9px] font-medium text-rose-600 bg-rose-50 px-1 py-0.2 rounded shrink-0">Salary Deduction</span>
                        )}
                      </div>
                      <p className={`text-sm sm:text-lg font-bold mt-1 truncate ${viewerItem.latePenalty > 0 ? "text-rose-600" : "text-slate-700"}`}>
                        {viewerItem.latePenalty > 0 ? `- ${formatCurrency(viewerItem.latePenalty)}` : "₹0.00"}
                      </p>
                    </div>
                  </div>

                  {/* Marking Alert Box (if currently flagged) */}
                  {viewerItem.markingReason && (
                    <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 space-y-1 text-xs">
                      <div className="flex items-center gap-2 font-bold text-rose-800">
                        <AlertTriangle size={16} className="text-rose-600 shrink-0" />
                        <span>Manager Flag / Reason for Correction</span>
                      </div>
                      <p className="text-rose-700 leading-relaxed font-medium pl-6">
                        {viewerItem.markingReason}
                      </p>
                    </div>
                  )}

                  {/* 2-Column Responsive Information Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Attribution & Payment Details */}
                    <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3.5 shadow-2xs">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100 pb-2">
                        Payment & Staff Attribution
                      </h3>

                      <div className="space-y-2 text-xs">
                        <div className="flex justify-between py-1 border-b border-slate-50">
                          <span className="text-slate-500">Paid By</span>
                          <span className="font-bold text-slate-900 text-right">
                            {viewerItem.paidByCompany ? "RCX Light Private Limited" : viewerItem.paidByEmployee?.name || "Field Staff"}
                            {viewerItem.paidByEmployee?.employeeNumber ? ` (RCX${String(viewerItem.paidByEmployee.employeeNumber).padStart(5, "0")})` : ""}
                          </span>
                        </div>

                        <div className="flex justify-between py-1 border-b border-slate-50">
                          <span className="text-slate-500">Paid / Fund To</span>
                          <span className="font-semibold text-slate-800 text-right">
                            {viewerItem.recipientName || viewerItem.recipientEmployee?.name || "Direct Vendor / Shop"}
                          </span>
                        </div>

                        <div className="flex justify-between py-1 border-b border-slate-50">
                          <span className="text-slate-500">Payment Mode</span>
                          <span className="font-semibold text-slate-800">{viewerItem.paymentMode}</span>
                        </div>

                        <div className="flex justify-between py-1 border-b border-slate-50">
                          <span className="text-slate-500">Category</span>
                          <span className="font-semibold text-slate-800">{viewerItem.categoryKey}</span>
                        </div>

                        <div className="flex justify-between py-1">
                          <span className="text-slate-500">Expense Location</span>
                          <span className="font-semibold text-slate-800">{viewerItem.location || "Not specified"}</span>
                        </div>
                      </div>
                    </div>

                    {/* Timeline & Project Details */}
                    <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3.5 shadow-2xs">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100 pb-2">
                        Project & Timeline Audit
                      </h3>

                      <div className="space-y-2 text-xs">
                        <div className="flex justify-between py-1 border-b border-slate-50">
                          <span className="text-slate-500">Associated Project</span>
                          <span className="font-bold text-blue-700 text-right">
                            {viewerItem.project ? `${viewerItem.project.projectId} - ${viewerItem.project.name}` : "General / Head Office"}
                          </span>
                        </div>

                        {viewerItem.periodicBill && (
                          <div className="flex justify-between py-1 border-b border-slate-50 items-center">
                            <span className="text-slate-500">Linked Periodic Bill</span>
                            <Link
                              href="/finance/periodic-bills"
                              className="inline-flex items-center gap-1 font-bold text-blue-700 hover:underline"
                            >
                              <CalendarClock size={13} className="text-blue-600" />
                              #{viewerItem.periodicBill.billNumber} {viewerItem.periodicBill.name}
                            </Link>
                          </div>
                        )}

                        <div className="flex justify-between py-1 border-b border-slate-50">
                          <span className="text-slate-500">Expense Bill Date</span>
                          <span className="font-semibold text-slate-800">{displayDate(viewerItem.date)}</span>
                        </div>

                        <div className="flex justify-between py-1 border-b border-slate-50">
                          <span className="text-slate-500">Recorded / Submitted On</span>
                          <span className="font-semibold text-slate-800">
                            {viewerItem.createdAt ? displayDate(viewerItem.createdAt) : displayDate(viewerItem.date)}
                          </span>
                        </div>

                        <div className="flex justify-between py-1 border-b border-slate-50">
                          <span className="text-slate-500">Approved At</span>
                          <span className="font-semibold text-slate-800">
                            {viewerItem.approvedAt ? displayDate(viewerItem.approvedAt) : "Pending"}
                          </span>
                        </div>

                        <div className="flex justify-between py-1">
                          <span className="text-slate-500">Source Platform</span>
                          <span className="font-mono text-xs font-semibold text-slate-700">{viewerItem.createdFrom || "WEB"}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Remarks */}
                  {viewerItem.remarks && (
                    <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-1.5 shadow-2xs">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block">
                        Employee Remarks & Particulars Note
                      </span>
                      <p className="text-xs text-slate-700 leading-relaxed italic bg-slate-50 p-3 rounded-xl border border-slate-100">
                        "{viewerItem.remarks}"
                      </p>
                    </div>
                  )}

                  {/* Review / Marking Input Box */}
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 space-y-2">
                    <label className="block text-xs font-bold text-amber-900">
                      {viewerItem.status === "APPROVED" ? "Revoke Approval & Mark Wrong Reason" : "Reviewer Note / Marking Reason"}
                    </label>
                    <p className="text-[11px] text-amber-700 leading-tight">
                      {viewerItem.status === "APPROVED"
                        ? "Marking this approved record wrong will revoke its approval, exclude it from calculations, and return it to the employee for revision."
                        : "Required when marking this record wrong. Explains to the employee what needs to be fixed before approval."}
                    </p>
                    <textarea
                      rows={2}
                      placeholder={viewerItem.status === "APPROVED"
                        ? "State reason for revoking approval (e.g. invalid receipt discovered, wrong amount)..."
                        : "e.g. Please upload proper bill invoice; amount does not match receipt..."}
                      value={markingReasonInput}
                      onChange={(e) => setMarkingReasonInput(e.target.value)}
                      className="w-full rounded-xl border border-amber-300 bg-white p-2.5 text-xs text-slate-900 outline-none focus:border-amber-600 focus:ring-1 focus:ring-amber-600"
                    />
                  </div>
                </div>
              )}

              {/* TAB 2: RECEIPTS & PHOTOS */}
              {viewerTab === "receipts" && (
                <div className="space-y-4">
                  {(() => {
                    const allPhotos = [
                      ...(viewerItem.invoicePhotoKey ? viewerItem.invoicePhotoKey.split(",") : []),
                      ...(viewerItem.paymentReceiptKey ? viewerItem.paymentReceiptKey.split(",") : []),
                      ...(viewerItem.productPhotoKey ? viewerItem.productPhotoKey.split(",") : []),
                    ].map((s) => s.trim()).filter(Boolean);

                    if (allPhotos.length === 0) {
                      return (
                        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center space-y-2">
                          <Receipt className="mx-auto h-10 w-10 text-slate-300" />
                          <h4 className="text-sm font-bold text-slate-700">No Attachments</h4>
                          <p className="text-xs text-slate-400">
                            No invoice receipt or voucher photos were uploaded for this expense.
                          </p>
                        </div>
                      );
                    }

                    return (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {allPhotos.map((key, idx) => {
                          const cleanKey = key.split(/[\/\\]/).pop() || key;
                          const imgUrl = key.startsWith("http") ? key : `/api/expenses/receipt-file/${encodeURIComponent(cleanKey)}`;
                          return (
                            <div
                              key={key + idx}
                              className="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs hover:border-blue-400 transition"
                            >
                              <div
                                className="relative aspect-4/3 w-full bg-slate-100 flex items-center justify-center overflow-hidden cursor-pointer"
                                onClick={() => setPhotoModalUrl(imgUrl)}
                              >
                                <img
                                  src={imgUrl}
                                  alt={`Attachment ${idx + 1}`}
                                  className="h-full w-full object-contain p-2 group-hover:scale-102 transition duration-200"
                                  onError={(e) => {
                                    (e.target as HTMLElement).style.display = "none";
                                  }}
                                />
                                <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition flex items-center justify-center gap-2">
                                  <button
                                    type="button"
                                    onClick={(ev) => {
                                      ev.stopPropagation();
                                      setPhotoModalUrl(imgUrl);
                                    }}
                                    className="rounded-full bg-white/90 p-2 text-slate-800 hover:bg-white shadow"
                                    title="Zoom"
                                  >
                                    <ZoomIn size={16} />
                                  </button>
                                  <a
                                    href={imgUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    onClick={(ev) => ev.stopPropagation()}
                                    className="rounded-full bg-white/90 p-2 text-slate-800 hover:bg-white shadow"
                                    title="Open Full Image"
                                  >
                                    <ExternalLink size={16} />
                                  </a>
                                </div>
                              </div>
                              <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-3.5 py-2 text-xs">
                                <span className="font-semibold text-slate-700">Receipt #{idx + 1}</span>
                                <span className="text-[10px] text-slate-400 font-mono">Attached</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* TAB 3: TIMELINE & AUDIT LOGS */}
              {viewerTab === "audit" && (
                <div className="space-y-4">
                  {viewerItem.logs && viewerItem.logs.length > 0 ? (
                    <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-3 before:bottom-3 before:w-0.5 before:bg-slate-200">
                      {viewerItem.logs.map((log) => (
                        <div key={log.id} className="relative space-y-1">
                          <div className="absolute -left-6 top-1 h-3 w-3 rounded-full border-2 border-white bg-blue-600 shadow-xs" />
                          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold text-xs uppercase tracking-wider text-blue-700">
                                {log.action}
                              </span>
                              <span className="text-[11px] text-slate-400">
                                {displayDate(log.createdAt)}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600">
                              By <span className="font-semibold text-slate-800">{log.actorName || "Staff"}</span>
                            </p>
                            {log.reason && (
                              <p className="text-xs text-rose-700 bg-rose-50/60 p-2.5 rounded-xl border border-rose-100 font-medium mt-1">
                                "{log.reason}"
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center space-y-2">
                      <History className="mx-auto h-10 w-10 text-slate-300" />
                      <h4 className="text-sm font-bold text-slate-700">No Review Logs</h4>
                      <p className="text-xs text-slate-400">
                        This expense has not undergone any reviewer actions or state revisions yet.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Sticky Action Footer */}
            <footer className="border-t border-slate-200 bg-white px-5 sm:px-7 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-400 font-mono hidden sm:block">
                ID: {viewerItem.code || viewerItem.id.slice(0, 8)}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto justify-end">
                <button
                  type="button"
                  onClick={closeViewer}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
                >
                  Close
                </button>

                <button
                  type="button"
                  onClick={() => handleMark(viewerItem.id)}
                  disabled={actionBusy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-white hover:bg-amber-600 transition shadow-xs disabled:opacity-50"
                >
                  <AlertTriangle size={14} />
                  {viewerItem.status === "APPROVED" ? "Mark Wrong (Revoke Approval)" : "Mark Wrong"}
                </button>

                {viewerItem.status !== "APPROVED" && (
                  <button
                    type="button"
                    onClick={() => handleApprove(viewerItem.id)}
                    disabled={actionBusy}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-700 transition shadow-xs disabled:opacity-50"
                  >
                    <Check size={14} />
                    Approve Expense
                  </button>
                )}
              </div>
            </footer>
          </section>
        </div>
      )}

      {/* Bulk Mark Reason Modal */}
      {bulkMarkModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-2xs p-4 animate-in fade-in">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-2 text-rose-600">
              <AlertTriangle size={20} />
              <h3 className="font-bold text-slate-900">Bulk Mark Wrong</h3>
            </div>
            <p className="text-sm text-slate-500">
              Flag {selectedIds.size} selected expenses as wrong. These items will be excluded from calculation until employees resolve them.
            </p>

            {Array.from(selectedIds).some((id) => expenses.find((e) => e.id === id)?.status === "APPROVED") && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-900 font-medium">
                ⚠️ Notice: Some selected records are currently <strong>Approved</strong>. Confirming bulk mark will revoke their approval and return them to the employee.
              </div>
            )}

            <div>
              <label className={labelClass}>Marking Reason</label>
              <textarea
                rows={3}
                required
                placeholder="Explain why these expenses are flagged..."
                value={bulkMarkReason}
                onChange={(e) => setBulkMarkReason(e.target.value)}
                className={inputClass}
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setBulkMarkModalOpen(false);
                  setBulkMarkReason("");
                }}
                className={buttonSecondary}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleBulkMarkSubmit}
                disabled={actionBusy}
                className={buttonDanger}
              >
                Confirm Bulk Mark
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Photo Zoom Modal */}
      {photoModalUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPhotoModalUrl(null)}
        >
          <div className="relative max-w-3xl max-h-[90vh]">
            <img
              src={photoModalUrl}
              alt="Receipt Full Preview"
              className="max-h-[85vh] rounded-xl object-contain shadow-2xl"
            />
            <button
              type="button"
              onClick={() => setPhotoModalUrl(null)}
              className="absolute top-2 right-2 rounded-full bg-black/60 p-2 text-white hover:bg-black/80"
            >
              <X size={20} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ExpenseRegisterPage() {
  return (
    <AuthGate>
      <ExpenseRegisterContent />
    </AuthGate>
  );
}
