"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import AuthGate, { useAuth } from "../../auth-gate";
import ConfirmModal from "@/components/confirm-modal";
import { SearchableEmployeeDropdown } from "@/components/searchable-employee-dropdown";
import { SearchableProjectDropdown } from "@/components/searchable-project-dropdown";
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
  ArrowDown,
  ArrowDownLeft,
  ArrowLeft,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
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
  Download,
  Edit2,
  Edit3,
  ExternalLink,
  Eye,
  FileCheck,
  FileText,
  Filter,
  Flame,
  History,
  Landmark,
  Layers,
  MapPin,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Tag,
  Trash2,
  TrendingUp,
  Upload,
  User,
  Users,
  Banknote,
  Settings,
  Wallet,
  X,
  ZoomIn,
} from "lucide-react";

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
  recipientEmployeeId?: string | null;
  recipientEmployee?: any | null;
  particular: string;
  remarks: string | null;
  receiptKey: string | null;
  projectId: string | null;
  projectName: string | null;
  createdAt: string;
  createdByName?: string | null;
  paidByCompany: boolean;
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
  const now = Date.now();
  const fiveDaysMs = 5 * 24 * 60 * 60 * 1000;
  if (createdAtStr) {
    const t = new Date(createdAtStr).getTime();
    if (!isNaN(t) && Math.abs(now - t) <= fiveDaysMs) return true;
  }
  if (dateStr) {
    const t = new Date(dateStr).getTime();
    if (!isNaN(t) && Math.abs(now - t) <= fiveDaysMs) return true;
  }
  return false;
}

export type CustomCategoryOption = {
  id: string;
  key: string;
  label: string;
  creditType?: string | null;
  expenseType?: string | null;
};

export type ProjectOption = {
  id: string;
  projectId: string;
  name: string;
};

type NumericOperator = "=" | ">" | "<" | ">=" | "<=" | "BETWEEN" | "NON_ZERO" | "";

type NumericFilter = {
  operator: NumericOperator;
  val1?: number;
  val2?: number;
};

function formatCurrency(val: number | null | undefined): string {
  const num = Number(val || 0);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(num);
}

function renderSortIcon(col: string, currentSort: string, currentOrder: "asc" | "desc") {
  if (currentSort === col) {
    return currentOrder === "asc" ? (
      <ArrowUp size={13} className="text-blue-600 shrink-0" />
    ) : (
      <ArrowDown size={13} className="text-blue-600 shrink-0" />
    );
  }
  return <ArrowUpDown size={12} className="text-slate-400 group-hover:text-slate-600 shrink-0" />;
}

// ── MultiSelect Filter Popover Component ──
function MultiSelectColumnFilterPopover({
  title,
  options,
  selected,
  onApply,
  onClose,
  align = "left",
}: {
  title: string;
  options: string[];
  selected?: string[];
  onApply: (values: string[] | undefined) => void;
  onClose: () => void;
  align?: "left" | "right";
}) {
  const [currentSelected, setCurrentSelected] = useState<string[]>(selected || []);
  const [search, setSearch] = useState("");

  const filteredOptions = useMemo(() => {
    if (!search.trim()) return options;
    return options.filter((o) => o.toLowerCase().includes(search.toLowerCase()));
  }, [options, search]);

  const toggleOption = (val: string) => {
    if (currentSelected.includes(val)) {
      setCurrentSelected(currentSelected.filter((v) => v !== val));
    } else {
      setCurrentSelected([...currentSelected, val]);
    }
  };

  return (
    <div
      className={`absolute ${align === "right" ? "right-0" : "left-0"} z-30 mt-2 w-64 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xl text-xs font-normal text-slate-700 select-text`}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between border-b border-slate-100 pb-2">
        <span className="font-bold text-slate-900">{title}</span>
        <button
          type="button"
          onClick={() => {
            onApply(undefined);
            onClose();
          }}
          className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
        >
          Reset
        </button>
      </div>

      <div className="mt-2">
        <input
          type="text"
          placeholder="Search..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs"
        />
      </div>

      <div className="mt-2 max-h-44 overflow-y-auto space-y-1">
        {filteredOptions.length === 0 ? (
          <div className="py-2 text-center text-slate-400">No matches</div>
        ) : (
          filteredOptions.map((opt) => {
            const isChecked = currentSelected.includes(opt);
            return (
              <label
                key={opt}
                className="flex items-center gap-2 rounded-lg px-2 py-1 hover:bg-slate-50 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={isChecked}
                  onChange={() => toggleOption(opt)}
                  className="rounded text-blue-600"
                />
                <span className="truncate">{opt}</span>
              </label>
            );
          })
        )}
      </div>

      <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between">
        <button
          type="button"
          onClick={onClose}
          className="text-xs text-slate-500 hover:text-slate-700"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => {
            onApply(currentSelected.length ? currentSelected : undefined);
            onClose();
          }}
          className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700"
        >
          Apply ({currentSelected.length})
        </button>
      </div>
    </div>
  );
}

// ── Numeric Filter Popover Component ──
function NumericColumnFilterPopover({
  title,
  currentFilter,
  onApply,
  onClose,
  align = "right",
}: {
  title: string;
  currentFilter?: NumericFilter;
  onApply: (filter: NumericFilter | undefined) => void;
  onClose: () => void;
  align?: "left" | "right";
}) {
  const [operator, setOperator] = useState<NumericOperator>(currentFilter?.operator || "");
  const [val1, setVal1] = useState(currentFilter?.val1 !== undefined ? String(currentFilter.val1) : "");
  const [val2, setVal2] = useState(currentFilter?.val2 !== undefined ? String(currentFilter.val2) : "");

  return (
    <div
      className={`absolute ${align === "right" ? "right-0" : "left-0"} z-30 mt-2 w-60 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xl text-xs font-normal text-slate-700 select-text`}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between border-b border-slate-100 pb-2">
        <span className="font-bold text-slate-900">{title}</span>
        <button
          type="button"
          onClick={() => {
            onApply(undefined);
            onClose();
          }}
          className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
        >
          Reset
        </button>
      </div>

      <div className="mt-3 space-y-2">
        <div>
          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
            Condition
          </label>
          <select
            value={operator}
            onChange={(e) => setOperator(e.target.value as NumericOperator)}
            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
          >
            <option value="">No Filter (All)</option>
            <option value=">">&gt; Greater than</option>
            <option value=">=">&gt;= Greater or equal</option>
            <option value="<">&lt; Less than</option>
            <option value="<=">&lt;= Less or equal</option>
            <option value="=">= Equal to</option>
            <option value="BETWEEN">Between (Range)</option>
            <option value="NON_ZERO">Non-Zero (&gt; ₹0)</option>
          </select>
        </div>

        {operator && operator !== "NON_ZERO" && (
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              value={val1}
              onChange={(e) => setVal1(e.target.value)}
              placeholder={operator === "BETWEEN" ? "Min ₹" : "Value ₹"}
              className="w-full rounded-lg border border-slate-300 px-2 py-1 text-xs"
            />
            {operator === "BETWEEN" && (
              <>
                <span className="text-slate-400 font-bold">-</span>
                <input
                  type="number"
                  value={val2}
                  onChange={(e) => setVal2(e.target.value)}
                  placeholder="Max ₹"
                  className="w-full rounded-lg border border-slate-300 px-2 py-1 text-xs"
                />
              </>
            )}
          </div>
        )}
      </div>

      <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between">
        <button
          type="button"
          onClick={onClose}
          className="text-xs text-slate-500 hover:text-slate-700"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => {
            if (!operator) onApply(undefined);
            else
              onApply({
                operator,
                val1: val1 !== "" ? Number(val1) : undefined,
                val2: val2 !== "" ? Number(val2) : undefined,
              });
            onClose();
          }}
          className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700"
        >
          Apply
        </button>
      </div>
    </div>
  );
}

// ── Main Page Component ──
function CompanyAccountsContent() {
  const { user, hasPermission } = useAuth();

  const isSuperAdmin = user?.loginCode === "RCX00000" || Boolean(user?.isSystemAccount);
  const canManage =
    isSuperAdmin ||
    hasPermission("company_accounts.manage") ||
    hasPermission("company_accounts.admin");

  // Main Tabs: "all" | "credits" | "debits"
  const [mainTab, setMainTab] = useState<"all" | "credits" | "debits">("all");

  // Summary State
  const [summary, setSummary] = useState<AccountSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);

  // Transactions State
  const [transactions, setTransactions] = useState<UnifiedTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [totalRecords, setTotalRecords] = useState(0);

  // Reference lists
  const [creditCategories, setCreditCategories] = useState<CustomCategoryOption[]>([]);
  const [expenseCategories, setExpenseCategories] = useState<CustomCategoryOption[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);

  // Search & Global Filters
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  // Column Sort state
  const [sortColumn, setSortColumn] = useState<string>("date");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");

  // Column Filter popover states
  const [activeFilterPopover, setActiveFilterPopover] = useState<string | null>(null);
  const [filterTypes, setFilterTypes] = useState<string[] | undefined>(undefined);
  const [filterCategories, setFilterCategories] = useState<string[] | undefined>(undefined);
  const [filterProjects, setFilterProjects] = useState<string[] | undefined>(undefined);
  const [filterModes, setFilterModes] = useState<string[] | undefined>(undefined);
  const [filterLocations, setFilterLocations] = useState<string[] | undefined>(undefined);
  const [filterAmount, setFilterAmount] = useState<NumericFilter | undefined>(undefined);

  // Detail Pop-up Modal State
  const [selectedTx, setSelectedTx] = useState<UnifiedTransaction | null>(null);
  const [detailTab, setDetailTab] = useState<"overview" | "edit" | "logs" | "receipt">("overview");
  const [txDetails, setTxDetails] = useState<any | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [saveLoading, setSaveLoading] = useState(false);
  const [modalNotice, setModalNotice] = useState("");
  const [modalError, setModalError] = useState("");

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
    projectId: "",
    remarks: "",
    receiptKey: "",
  });

  // Delete Confirm
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Zoom Image Modal
  const [zoomedImage, setZoomedImage] = useState<string | null>(null);

  // Add modals
  const [isAddCreditOpen, setIsAddCreditOpen] = useState(false);
  const [isAddDebitOpen, setIsAddDebitOpen] = useState(false);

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

  // ── Data Fetching ──

  const loadSummary = useCallback(async () => {
    try {
      setSummaryLoading(true);
      const res = await apiRequest<AccountSummary>("/company-accounts/summary");
      setSummary(res);
    } catch (err: unknown) {
      console.error("Failed to load account summary:", err);
    } finally {
      setSummaryLoading(false);
    }
  }, []);

  const loadTransactions = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const params = new URLSearchParams();
      if (mainTab === "credits") params.set("type", "CREDIT");
      else if (mainTab === "debits") params.set("type", "DEBIT");
      else params.set("type", "ALL");

      if (search.trim()) params.set("search", search.trim());
      if (dateFrom) params.set("startDate", dateFrom);
      if (dateTo) params.set("endDate", dateTo);
      params.set("limit", "1000"); // Load full ledger for interactive local sorting/filtering

      const res = await apiRequest<{ data?: UnifiedTransaction[]; items?: UnifiedTransaction[]; total?: number; totalCount?: number }>(
        `/company-accounts/transactions?${params.toString()}`,
      );
      const list = res.data || res.items || [];
      setTransactions(list);
      setTotalRecords(res.total || res.totalCount || list.length);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load transactions.");
    } finally {
      setLoading(false);
    }
  }, [mainTab, search, dateFrom, dateTo]);

  const loadReferenceData = useCallback(async () => {
    try {
      const [credCats, expCats, projs, emps] = await Promise.all([
        apiRequest<CustomCategoryOption[]>("/crm/custom-options?category=CREDIT_CATEGORY"),
        apiRequest<CustomCategoryOption[]>("/crm/custom-options?category=EXPENSE_CATEGORY"),
        apiRequest<{ data: ProjectOption[] }>("/projects?limit=300"),
        apiRequest<any>("/employees?limit=1000").catch(() => ({ data: [] })),
      ]);
      setCreditCategories(credCats || []);
      setExpenseCategories(expCats || []);
      if (projs?.data) setProjects(projs.data);
      const empList = Array.isArray(emps) ? emps : (emps?.data || emps?.items || []);
      setEmployees(empList);
    } catch (err) {
      console.error("Failed to load reference data:", err);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
    void loadReferenceData();
  }, [loadSummary, loadReferenceData]);

  useEffect(() => {
    void loadTransactions();
  }, [loadTransactions]);

  // Distinct options for column filter popovers
  const distinctCategories = useMemo(() => {
    const set = new Set<string>();
    transactions.forEach((t) => t.categoryKey && set.add(t.categoryKey));
    return Array.from(set).sort();
  }, [transactions]);

  const distinctProjects = useMemo(() => {
    const set = new Set<string>();
    transactions.forEach((t) => t.projectName && set.add(t.projectName));
    return Array.from(set).sort();
  }, [transactions]);

  const distinctModes = useMemo(() => {
    const set = new Set<string>();
    transactions.forEach((t) => t.paymentMode && set.add(t.paymentMode));
    return Array.from(set).sort();
  }, [transactions]);

  const distinctLocations = useMemo(() => {
    const set = new Set<string>();
    transactions.forEach((t) => t.location && set.add(t.location));
    return Array.from(set).sort();
  }, [transactions]);

  // Sort Toggle Handler
  const handleSortToggle = (col: string) => {
    if (sortColumn === col) {
      if (sortOrder === "asc") setSortOrder("desc");
      else {
        setSortColumn("date");
        setSortOrder("desc");
      }
    } else {
      setSortColumn(col);
      setSortOrder("asc");
    }
  };

  // Filtered & Sorted Transactions
  const filteredTransactions = useMemo(() => {
    let list = [...transactions];

    // Filter by Type
    if (filterTypes && filterTypes.length > 0) {
      list = list.filter((t) => filterTypes.includes(t.entryType));
    }

    // Filter by Category
    if (filterCategories && filterCategories.length > 0) {
      list = list.filter((t) => filterCategories.includes(t.categoryKey));
    }

    // Filter by Project
    if (filterProjects && filterProjects.length > 0) {
      list = list.filter((t) => t.projectName && filterProjects.includes(t.projectName));
    }

    // Filter by Payment Mode
    if (filterModes && filterModes.length > 0) {
      list = list.filter((t) => filterModes.includes(t.paymentMode));
    }

    // Filter by Location
    if (filterLocations && filterLocations.length > 0) {
      list = list.filter((t) => t.location && filterLocations.includes(t.location));
    }

    // Filter by Amount
    if (filterAmount && filterAmount.operator) {
      const op = filterAmount.operator;
      const v1 = filterAmount.val1 ?? 0;
      const v2 = filterAmount.val2 ?? 0;
      list = list.filter((t) => {
        const val = Number(t.amount || 0);
        if (op === ">") return val > v1;
        if (op === ">=") return val >= v1;
        if (op === "<") return val < v1;
        if (op === "<=") return val <= v1;
        if (op === "=") return Math.abs(val - v1) < 0.01;
        if (op === "BETWEEN") return val >= v1 && val <= v2;
        if (op === "NON_ZERO") return val > 0;
        return true;
      });
    }

    // Sorting
    list.sort((a, b) => {
      let valA: any = a[sortColumn as keyof UnifiedTransaction];
      let valB: any = b[sortColumn as keyof UnifiedTransaction];

      if (sortColumn === "date") {
        valA = new Date(a.date).getTime();
        valB = new Date(b.date).getTime();
      } else if (sortColumn === "amount") {
        valA = Number(a.amount || 0);
        valB = Number(b.amount || 0);
      } else if (typeof valA === "string") {
        valA = valA.toLowerCase();
        valB = (valB || "").toLowerCase();
      }

      if (valA < valB) return sortOrder === "asc" ? -1 : 1;
      if (valA > valB) return sortOrder === "asc" ? 1 : -1;
      return 0;
    });

    return list;
  }, [
    transactions,
    filterTypes,
    filterCategories,
    filterProjects,
    filterModes,
    filterLocations,
    filterAmount,
    sortColumn,
    sortOrder,
  ]);

  // Open Transaction Modal
  const openTransactionModal = async (tx: UnifiedTransaction) => {
    setSelectedTx(tx);
    setDetailTab("overview");
    setModalNotice("");
    setModalError("");
    setDetailLoading(true);

    try {
      const endpoint =
        tx.entryType === "CREDIT"
          ? `/company-accounts/credits/${tx.id}`
          : `/company-accounts/debits/${tx.id}`;
      const data = await apiRequest<any>(endpoint);
      setTxDetails(data);

      const initialRecipientId = data?.recipientEmployeeId || tx.recipientEmployeeId || data?.recipientEmployee?.id || "";
      let resolvedRecipId = initialRecipientId;
      if (!resolvedRecipId && tx.partyName) {
        const norm = tx.partyName.trim().toLowerCase();
        const found = employees.find((e) => e.name.trim().toLowerCase() === norm);
        if (found) resolvedRecipId = found.id;
      }

      setEditForm({
        date: tx.date ? tx.date.slice(0, 10) : "",
        amount: String(tx.amount || ""),
        transactionCharge: String(tx.transactionCharge || "0"),
        categoryKey: tx.categoryKey || "",
        particular: tx.particular || "",
        paymentMode: tx.paymentMode || "",
        location: tx.location || "",
        partyName: tx.partyName || "",
        recipientEmployeeId: resolvedRecipId,
        projectId: data?.projectId || tx.projectId || data?.project?.id || "",
        remarks: tx.remarks || "",
        receiptKey: tx.receiptKey || "",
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
    setSaveLoading(true);
    setModalError("");
    setModalNotice("");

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
            location: editForm.location,
            receivedFrom: editForm.partyName,
            projectId: editForm.projectId || null,
            remarks: editForm.remarks || null,
            receiptKey: editForm.receiptKey || null,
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
            location: editForm.location,
            recipientName: editForm.partyName,
            recipientEmployeeId: editForm.recipientEmployeeId || null,
            projectId: editForm.projectId || null,
            remarks: editForm.remarks || null,
            invoicePhotoKey: editForm.receiptKey || null,
          }),
        });
      }

      setModalNotice("Transaction updated and logged successfully!");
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
      void loadSummary();
      void loadTransactions();
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message : "Failed to delete transaction");
    } finally {
      setDeleteLoading(false);
    }
  };

  // Download statement as CSV
  const handleDownloadStatement = () => {
    const params = new URLSearchParams();
    if (mainTab === "credits") params.set("type", "CREDIT");
    else if (mainTab === "debits") params.set("type", "DEBIT");
    if (dateFrom) params.set("startDate", dateFrom);
    if (dateTo) params.set("endDate", dateTo);
    window.open(`/api/company-accounts/statement?${params.toString()}`, "_blank");
  };

  return (
    <div className="space-y-6 pb-20 select-text" onClick={() => setActiveFilterPopover(null)}>
      {/* ── TOP HEADER & SUMMARY BANNER ── */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-xs">
              <Landmark size={20} />
            </span>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900">Company Accounts Ledger</h1>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Real-time current bank account tracking, verified incoming credits, and direct company debits.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleOpenOpeningBalanceModal}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 shadow-2xs transition cursor-pointer"
            title="Configure Bank and Cash Opening Balances"
          >
            <Settings size={14} className="text-slate-600" />
            <span>Set Opening Balance</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadStatement}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 shadow-2xs transition cursor-pointer"
            title="Export filtered transactions to CSV statement"
          >
            <Download size={14} />
            <span>Download Statement</span>
          </button>

          <Link
            href="/app/accounts"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 shadow-2xs transition"
          >
            <span>Open Quick App</span>
            <ExternalLink size={13} />
          </Link>

          <button
            type="button"
            onClick={() => {
              void loadSummary();
              void loadTransactions();
            }}
            className="rounded-xl border border-slate-200 bg-white p-2 text-slate-500 hover:bg-slate-50 hover:text-blue-600 shadow-2xs transition"
            title="Refresh"
          >
            <RefreshCw size={15} className={summaryLoading || loading ? "animate-spin text-blue-600" : ""} />
          </button>
        </div>
      </div>

      {/* ── TOP AGGREGATE STATS RIBBON ── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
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
            <p className="font-mono text-2xl font-black text-blue-950">
              {formatCurrency(summary?.liveBalance)}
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
            <p className="font-mono text-2xl font-black text-indigo-950">
              {formatCurrency(summary?.liveCashBalance)}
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
            <p className="font-mono text-2xl font-black text-amber-950">
              {formatCurrency(summary?.employeeFundBalance ?? -24141.18)}
            </p>
            <span className="text-[11px] text-slate-500 font-medium">
              Staff Fund Net
            </span>
          </div>
        </div>
      </div>

      {/* ── MAIN TABS SELECTOR ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-2">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {[
            { key: "all", label: `All Transactions (${totalRecords})`, icon: Landmark },
            { key: "credits", label: `Credits Only (${summary?.totalCreditCount ?? summary?.creditCount ?? 0})`, icon: ArrowDownLeft },
            { key: "debits", label: `Debits Only (${summary?.totalDebitCount ?? summary?.debitCount ?? 0})`, icon: ArrowUpRight },
          ].map((t) => {
            const Icon = t.icon;
            const isActive = mainTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setMainTab(t.key as any)}
                className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition cursor-pointer whitespace-nowrap ${
                  isActive
                    ? "bg-blue-700 text-white shadow-xs"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon size={15} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Search & Date Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search particular, party, code..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-48 sm:w-64 rounded-xl border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs placeholder-slate-400 focus:border-blue-500 focus:outline-hidden"
            />
          </div>

          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 focus:outline-hidden"
            title="Start Date"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 focus:outline-hidden"
            title="End Date"
          />

          {(search || dateFrom || dateTo || filterTypes || filterCategories || filterProjects || filterModes || filterLocations || filterAmount) && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setDateFrom("");
                setDateTo("");
                setFilterTypes(undefined);
                setFilterCategories(undefined);
                setFilterProjects(undefined);
                setFilterModes(undefined);
                setFilterLocations(undefined);
                setFilterAmount(undefined);
              }}
              className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-50"
              title="Clear all filters"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* ── TRANSACTIONS TABLE WITH INTERACTIVE SORT & FILTER HEADERS ── */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/75 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {/* 1. Date */}
                <th className="px-4 py-3.5 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSortToggle("date")}
                    className="inline-flex items-center gap-1.5 hover:text-blue-600 cursor-pointer"
                  >
                    {renderSortIcon("date", sortColumn, sortOrder)}
                    <span>Date</span>
                  </button>
                </th>

                {/* 2. Type (Only on 'all' tab) */}
                {mainTab === "all" && (
                  <th className="px-3 py-3.5 whitespace-nowrap">
                    <div className="flex items-center justify-between gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSortToggle("entryType")}
                        className="inline-flex items-center gap-1.5 hover:text-blue-600 cursor-pointer"
                      >
                        {renderSortIcon("entryType", sortColumn, sortOrder)}
                        <span>Type</span>
                      </button>
                      <div className="relative">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveFilterPopover(activeFilterPopover === "type" ? null : "type");
                          }}
                          className={`rounded-md p-1 transition cursor-pointer ${
                            filterTypes?.length ? "bg-blue-100 text-blue-700 font-bold" : "text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
                          }`}
                          title="Filter by Type"
                        >
                          <Filter size={11} className={filterTypes?.length ? "fill-blue-700" : ""} />
                        </button>
                        {activeFilterPopover === "type" && (
                          <MultiSelectColumnFilterPopover
                            title="Filter Inflow / Debit"
                            options={["CREDIT", "DEBIT"]}
                            selected={filterTypes}
                            onApply={(vals) => setFilterTypes(vals)}
                            onClose={() => setActiveFilterPopover(null)}
                          />
                        )}
                      </div>
                    </div>
                  </th>
                )}

                {/* 3. Code */}
                <th className="px-3 py-3.5 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSortToggle("code")}
                    className="inline-flex items-center gap-1.5 hover:text-blue-600 cursor-pointer"
                  >
                    {renderSortIcon("code", sortColumn, sortOrder)}
                    <span>Ref Code</span>
                  </button>
                </th>

                {/* 4. Party / Particulars */}
                <th className="px-4 py-3.5">
                  <button
                    type="button"
                    onClick={() => handleSortToggle("particular")}
                    className="inline-flex items-center gap-1.5 hover:text-blue-600 cursor-pointer"
                  >
                    {renderSortIcon("particular", sortColumn, sortOrder)}
                    <span>Party & Particulars</span>
                  </button>
                </th>

                {/* 5. Category */}
                <th className="px-3 py-3.5 whitespace-nowrap">
                  <div className="flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleSortToggle("categoryKey")}
                      className="inline-flex items-center gap-1.5 hover:text-blue-600 cursor-pointer"
                    >
                      {renderSortIcon("categoryKey", sortColumn, sortOrder)}
                      <span>Category</span>
                    </button>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveFilterPopover(activeFilterPopover === "category" ? null : "category");
                        }}
                        className={`rounded-md p-1 transition cursor-pointer ${
                          filterCategories?.length ? "bg-blue-100 text-blue-700 font-bold" : "text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
                        }`}
                        title="Filter Category"
                      >
                        <Filter size={11} className={filterCategories?.length ? "fill-blue-700" : ""} />
                      </button>
                      {activeFilterPopover === "category" && (
                        <MultiSelectColumnFilterPopover
                          title="Filter Categories"
                          options={distinctCategories}
                          selected={filterCategories}
                          onApply={(vals) => setFilterCategories(vals)}
                          onClose={() => setActiveFilterPopover(null)}
                        />
                      )}
                    </div>
                  </div>
                </th>

                {/* 6. Project */}
                <th className="px-3 py-3.5 whitespace-nowrap">
                  <div className="flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleSortToggle("projectName")}
                      className="inline-flex items-center gap-1.5 hover:text-blue-600 cursor-pointer"
                    >
                      {renderSortIcon("projectName", sortColumn, sortOrder)}
                      <span>Project</span>
                    </button>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveFilterPopover(activeFilterPopover === "project" ? null : "project");
                        }}
                        className={`rounded-md p-1 transition cursor-pointer ${
                          filterProjects?.length ? "bg-blue-100 text-blue-700 font-bold" : "text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
                        }`}
                        title="Filter Project"
                      >
                        <Filter size={11} className={filterProjects?.length ? "fill-blue-700" : ""} />
                      </button>
                      {activeFilterPopover === "project" && (
                        <MultiSelectColumnFilterPopover
                          title="Filter Projects"
                          options={distinctProjects}
                          selected={filterProjects}
                          onApply={(vals) => setFilterProjects(vals)}
                          onClose={() => setActiveFilterPopover(null)}
                        />
                      )}
                    </div>
                  </div>
                </th>

                {/* 7. Mode & Location */}
                <th className="px-3 py-3.5 whitespace-nowrap">
                  <div className="flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleSortToggle("paymentMode")}
                      className="inline-flex items-center gap-1.5 hover:text-blue-600 cursor-pointer"
                    >
                      {renderSortIcon("paymentMode", sortColumn, sortOrder)}
                      <span>Channel</span>
                    </button>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveFilterPopover(activeFilterPopover === "mode" ? null : "mode");
                        }}
                        className={`rounded-md p-1 transition cursor-pointer ${
                          filterModes?.length ? "bg-blue-100 text-blue-700 font-bold" : "text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
                        }`}
                        title="Filter Channel"
                      >
                        <Filter size={11} className={filterModes?.length ? "fill-blue-700" : ""} />
                      </button>
                      {activeFilterPopover === "mode" && (
                        <MultiSelectColumnFilterPopover
                          title="Filter Channels"
                          options={distinctModes}
                          selected={filterModes}
                          onApply={(vals) => setFilterModes(vals)}
                          onClose={() => setActiveFilterPopover(null)}
                        />
                      )}
                    </div>
                  </div>
                </th>

                {/* 8. Amount */}
                <th className="px-4 py-3.5 text-right whitespace-nowrap">
                  <div className="flex items-center justify-end gap-1.5">
                    <div className="relative">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveFilterPopover(activeFilterPopover === "amount" ? null : "amount");
                        }}
                        className={`rounded-md p-1 transition cursor-pointer ${
                          filterAmount?.operator ? "bg-blue-100 text-blue-700 font-bold" : "text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
                        }`}
                        title="Filter Amount"
                      >
                        <Filter size={11} className={filterAmount?.operator ? "fill-blue-700" : ""} />
                      </button>
                      {activeFilterPopover === "amount" && (
                        <NumericColumnFilterPopover
                          title="Filter Amount"
                          currentFilter={filterAmount}
                          onApply={(filter) => setFilterAmount(filter)}
                          onClose={() => setActiveFilterPopover(null)}
                        />
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSortToggle("amount")}
                      className="inline-flex items-center gap-1.5 hover:text-blue-600 cursor-pointer"
                    >
                      {renderSortIcon("amount", sortColumn, sortOrder)}
                      <span>Amount</span>
                    </button>
                  </div>
                </th>

                {/* 9. Receipt */}
                <th className="px-3 py-3.5 text-center whitespace-nowrap">Doc</th>

                {/* 10. Actions */}
                <th className="px-4 py-3.5 text-right whitespace-nowrap">Action</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={10} className="py-20 text-center text-slate-400">
                    <RefreshCw size={24} className="mx-auto mb-2 animate-spin text-blue-600" />
                    Loading account transactions & audit logs...
                  </td>
                </tr>
              ) : filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-20 text-center text-slate-400">
                    <Coins size={36} className="mx-auto mb-2 text-slate-300" />
                    <p className="text-sm font-semibold">No transactions match your current filters.</p>
                  </td>
                </tr>
              ) : (
                filteredTransactions.map((tx, idx) => (
                  <tr
                    key={tx.id || tx.code || `tx-${idx}`}
                    onClick={() => openTransactionModal(tx)}
                    className="hover:bg-slate-50/80 transition cursor-pointer group"
                  >
                    {/* Date */}
                    <td className="px-4 py-3 font-mono font-medium text-slate-600 whitespace-nowrap">
                      {displayDate(tx.date)}
                    </td>

                    {/* Type */}
                    {mainTab === "all" && (
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            tx.entryType === "CREDIT"
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : "bg-rose-50 text-rose-700 border border-rose-200"
                          }`}
                        >
                          {tx.entryType === "CREDIT" ? (
                            <ArrowDownLeft size={11} />
                          ) : (
                            <ArrowUpRight size={11} />
                          )}
                          <span>{tx.entryType}</span>
                        </span>
                      </td>
                    )}

                    {/* Submitter */}
                    <td className="px-3 py-3 text-xs text-slate-600 whitespace-nowrap">
                      <div className="flex items-center gap-1.5 font-medium">
                        <User size={12} className="text-slate-400 shrink-0" />
                        <span>{tx.createdByName || "System"}</span>
                      </div>
                    </td>

                    {/* Party & Particulars */}
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900 group-hover:text-blue-600 transition">
                        {tx.particular}
                      </div>
                      {tx.partyName && (
                        <div className="text-[11px] text-slate-500 font-medium flex items-center gap-1.5 flex-wrap">
                          <span>{tx.partyName}</span>
                          {(tx.recipientEmployeeId || tx.recipientEmployee) && (
                            <span className="rounded bg-indigo-50 px-1 py-0.2 text-[9px] font-mono font-bold text-indigo-700 border border-indigo-200">
                              {(() => {
                                const emp = tx.recipientEmployee || employees.find((e) => e.id === tx.recipientEmployeeId);
                                return emp?.employeeNumber ? `RCX${String(emp.employeeNumber).padStart(5, "0")}` : "Emp";
                              })()}
                            </span>
                          )}
                        </div>
                      )}
                    </td>

                    {/* Category */}
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 border border-slate-200/60">
                        {tx.categoryKey}
                      </span>
                    </td>

                    {/* Project */}
                    <td className="px-3 py-3 whitespace-nowrap">
                      {tx.projectName ? (
                        <span className="font-bold text-blue-600">{tx.projectName}</span>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>

                    {/* Mode & Location */}
                    <td className="px-3 py-3 whitespace-nowrap">
                      <div className="text-slate-700 font-medium">{tx.paymentMode}</div>
                      {tx.location && <div className="text-[10px] text-slate-400">{tx.location}</div>}
                    </td>

                    {/* Amount */}
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <span
                        className={`font-mono font-black text-xs sm:text-sm ${
                          tx.entryType === "CREDIT" ? "text-emerald-700" : "text-rose-700"
                        }`}
                      >
                        {tx.entryType === "CREDIT" ? "+" : "−"}
                        {formatCurrency(tx.amount)}
                      </span>
                      {tx.transactionCharge && tx.transactionCharge > 0 ? (
                        <div className="text-[10px] font-mono text-slate-400">
                          fee ₹{tx.transactionCharge}
                        </div>
                      ) : null}
                    </td>

                    {/* Receipt */}
                    <td className="px-3 py-3 text-center whitespace-nowrap">
                      {tx.receiptKey ? (
                        <span className="inline-flex items-center text-blue-600" title="Receipt attached">
                          <Receipt size={14} />
                        </span>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {isWithin5Days(tx.date, tx.createdAt) && (
                          <span
                            className="inline-flex items-center gap-0.5 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700 border border-emerald-200"
                            title="Created or dated within the last 5 days · Edit/Delete permitted"
                          >
                            Recent (5d)
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openTransactionModal(tx);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-blue-600 shadow-2xs transition"
                          title="View transaction overview and audit trail"
                        >
                          <Eye size={12} />
                          <span>View</span>
                        </button>
                        {(canManage || isWithin5Days(tx.date, tx.createdAt)) && (
                          <>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openTransactionModal(tx);
                                setDetailTab("edit");
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100 shadow-2xs transition"
                              title="Edit this recent transaction"
                            >
                              <Edit3 size={12} />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedTx(tx);
                                setDeleteConfirmOpen(true);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 shadow-2xs transition"
                              title="Delete this transaction"
                            >
                              <Trash2 size={12} />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── CENTRAL POP-UP MODAL WITH SUB-TABS (Overview, Edit, Logs, Receipt) ── */}
      {selectedTx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-6 animate-in fade-in">
          <div className="w-full max-w-3xl rounded-3xl bg-white shadow-2xl flex flex-col max-h-[92vh] overflow-hidden border border-slate-200 animate-in zoom-in-95">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-slate-50/70">
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-2xl font-bold ${
                    selectedTx.entryType === "CREDIT"
                      ? "bg-emerald-600 text-white shadow-xs"
                      : "bg-rose-600 text-white shadow-xs"
                  }`}
                >
                  {selectedTx.entryType === "CREDIT" ? (
                    <ArrowDownLeft size={20} />
                  ) : (
                    <ArrowUpRight size={20} />
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base sm:text-lg font-black text-slate-900">
                      {selectedTx.code || (selectedTx.entryType === "CREDIT" ? "Credit Inflow" : "Debit Expense")}
                    </h2>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        selectedTx.entryType === "CREDIT"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-rose-100 text-rose-800"
                      }`}
                    >
                      {selectedTx.entryType}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {displayDate(selectedTx.date)} · {selectedTx.categoryKey} · {selectedTx.paymentMode}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 transition"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Sub-Tabs */}
            <div className="flex items-center border-b border-slate-200 px-6 bg-white overflow-x-auto">
              {[
                { key: "overview", label: "Overview & Vitals", icon: FileText },
                ...((canManage || isWithin5Days(selectedTx?.date, selectedTx?.createdAt))
                  ? [{ key: "edit", label: "Edit Record", icon: Edit3 }]
                  : []),
                { key: "logs", label: `Audit Trail (${txDetails?.logs?.length || 0})`, icon: History },
                { key: "receipt", label: "Receipt / Voucher", icon: Receipt },
              ].map((t) => {
                const Icon = t.icon;
                const isActive = detailTab === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setDetailTab(t.key as any)}
                    className={`flex items-center gap-1.5 border-b-2 py-3 px-3.5 text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                      isActive
                        ? "border-blue-600 text-blue-600"
                        : "border-transparent text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    <Icon size={14} />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {modalNotice && (
                <div className="rounded-xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-700 border border-emerald-200 flex items-center gap-2">
                  <CheckCircle2 size={15} />
                  <span>{modalNotice}</span>
                </div>
              )}
              {modalError && (
                <div className="rounded-xl bg-red-50 p-3 text-xs font-semibold text-red-700 border border-red-200 flex items-center gap-2">
                  <AlertCircle size={15} />
                  <span>{modalError}</span>
                </div>
              )}

              {detailLoading ? (
                <div className="py-20 text-center text-slate-400">
                  <RefreshCw size={28} className="mx-auto mb-2 animate-spin text-blue-600" />
                  Fetching transaction record & audit logs...
                </div>
              ) : (
                <>
                  {/* SUB-TAB 1: OVERVIEW */}
                  {detailTab === "overview" && (
                    <div className="space-y-4">
                      {/* Financial Hero Box */}
                      <div className="rounded-2xl border border-slate-200 bg-slate-50/75 p-4 flex items-center justify-between">
                        <div>
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                            Ledger Amount
                          </span>
                          <p
                            className={`mt-1 text-2xl font-black font-mono ${
                              selectedTx.entryType === "CREDIT" ? "text-emerald-700" : "text-rose-700"
                            }`}
                          >
                            {selectedTx.entryType === "CREDIT" ? "+" : "−"}
                            {formatCurrency(selectedTx.amount)}
                          </p>
                          {selectedTx.transactionCharge && selectedTx.transactionCharge > 0 ? (
                            <span className="text-[11px] font-mono text-slate-500">
                              Fee: ₹{selectedTx.transactionCharge} · Net:{" "}
                              {formatCurrency(selectedTx.netAmount)}
                            </span>
                          ) : null}
                        </div>

                        <div className="text-right">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                            Payment Channel
                          </span>
                          <p className="mt-1 font-bold text-slate-800 text-sm">
                            {selectedTx.paymentMode}
                          </p>
                          <span className="text-[11px] text-slate-500">{selectedTx.location || "General"}</span>
                        </div>
                      </div>

                      {/* Detail Fields Grid */}
                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div className="rounded-xl border border-slate-200 p-3 bg-white">
                          <span className="font-semibold text-slate-400 block">Particulars</span>
                          <p className="mt-0.5 font-bold text-slate-900">{selectedTx.particular}</p>
                        </div>
                        <div className="rounded-xl border border-slate-200 p-3 bg-white">
                          <span className="font-semibold text-slate-400 block">Category</span>
                          <p className="mt-0.5 font-bold text-slate-900">{selectedTx.categoryKey}</p>
                        </div>
                        <div className="rounded-xl border border-slate-200 p-3 bg-white">
                          <span className="font-semibold text-slate-400 block">
                            {selectedTx.entryType === "CREDIT" ? "Received From" : "Recipient / Payee"}
                          </span>
                          <div className="mt-0.5 flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-slate-900">{selectedTx.partyName || "—"}</span>
                            {(() => {
                              const empId = txDetails?.recipientEmployeeId || selectedTx.recipientEmployeeId;
                              const emp = txDetails?.recipientEmployee || (empId ? employees.find((e) => e.id === empId) : null);
                              if (!emp) return null;
                              const code = emp.employeeNumber != null ? `RCX${String(emp.employeeNumber).padStart(5, "0")}` : "";
                              return (
                                <span className="inline-flex items-center gap-1 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-mono font-bold text-indigo-700 border border-indigo-200">
                                  {code || "Employee"} · {emp.name}
                                </span>
                              );
                            })()}
                          </div>
                        </div>
                        <div className="rounded-xl border border-slate-200 p-3 bg-white">
                          <span className="font-semibold text-slate-400 block">Linked Project</span>
                          <p className="mt-0.5 font-bold text-blue-600">{selectedTx.projectName || "None"}</p>
                        </div>
                      </div>

                      {selectedTx.remarks && (
                        <div className="rounded-xl border border-slate-200 p-3 bg-white text-xs">
                          <span className="font-semibold text-slate-400 block">Remarks / Notes</span>
                          <p className="mt-0.5 text-slate-700">{selectedTx.remarks}</p>
                        </div>
                      )}

                      <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-100">
                        <span>Created: {new Date(selectedTx.createdAt).toLocaleString()}</span>
                        {selectedTx.createdByName && <span>Recorded By: {selectedTx.createdByName}</span>}
                      </div>
                    </div>
                  )}

                  {/* SUB-TAB 2: EDIT TRANSACTION (DIRECTLY MAINTAINED WITH AUDIT) */}
                  {detailTab === "edit" && (canManage || isWithin5Days(selectedTx?.date, selectedTx?.createdAt)) && (
                    <form onSubmit={handleSaveEdit} className="space-y-4">
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className={labelClass}>Amount (₹) *</label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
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
                            min="0"
                            value={editForm.transactionCharge}
                            onChange={(e) => setEditForm({ ...editForm, transactionCharge: e.target.value })}
                            className={`${inputClass} font-mono`}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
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
                        <div>
                          <label className={labelClass}>Category *</label>
                          <select
                            required
                            value={editForm.categoryKey}
                            onChange={(e) => setEditForm({ ...editForm, categoryKey: e.target.value })}
                            className={inputClass}
                          >
                            {(selectedTx.entryType === "CREDIT" ? creditCategories : expenseCategories).map(
                              (c) => (
                                <option key={c.id} value={c.key}>
                                  {c.label}
                                </option>
                              ),
                            )}
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className={labelClass}>Particulars *</label>
                        <input
                          type="text"
                          required
                          value={editForm.particular}
                          onChange={(e) => setEditForm({ ...editForm, particular: e.target.value })}
                          className={inputClass}
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className={labelClass}>
                              {editForm.categoryKey?.toLowerCase() === "wages" ? "Technician / Employee (Party)" : "Party / Recipient"}
                            </label>
                            {editForm.recipientEmployeeId && (
                              <span className="text-[10px] font-semibold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200">
                                Employee Linked
                              </span>
                            )}
                          </div>
                          <SearchableEmployeeDropdown
                            employees={employees.map((e) => ({
                              id: e.id,
                              name: e.name,
                              role: e.role,
                              employeeNumber: e.employeeNumber,
                            }))}
                            value={editForm.recipientEmployeeId}
                            onChange={(id, emp) => {
                              setEditForm({
                                ...editForm,
                                recipientEmployeeId: id,
                                partyName: emp ? emp.name : editForm.partyName,
                              });
                            }}
                            allowClear
                            placeholder="-- Choose Employee / Technician --"
                          />
                          {(!editForm.recipientEmployeeId || editForm.categoryKey?.toLowerCase() !== "wages") && (
                            <input
                              type="text"
                              placeholder="Or enter custom Party Name"
                              value={editForm.partyName}
                              onChange={(e) => setEditForm({ ...editForm, partyName: e.target.value })}
                              className={`${inputClass} mt-1.5`}
                            />
                          )}
                        </div>


                        <div>
                          <label className={labelClass}>Payment Channel</label>
                          <input
                            type="text"
                            value={editForm.paymentMode}
                            onChange={(e) => setEditForm({ ...editForm, paymentMode: e.target.value })}
                            className={inputClass}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className={labelClass}>Linked Project</label>
                          <SearchableProjectDropdown
                            projects={projects}
                            value={editForm.projectId}
                            onChange={(id) => setEditForm({ ...editForm, projectId: id })}
                            placeholder="-- Select Linked Project --"
                            clearLabel="No Project Linked"
                            allowClear
                          />
                        </div>
                        <div>
                          <label className={labelClass}>Location</label>
                          <input
                            type="text"
                            value={editForm.location}
                            onChange={(e) => setEditForm({ ...editForm, location: e.target.value })}
                            className={inputClass}
                          />
                        </div>
                      </div>

                      <div>
                        <label className={labelClass}>Remarks / Voucher Notes</label>
                        <input
                          type="text"
                          value={editForm.remarks}
                          onChange={(e) => setEditForm({ ...editForm, remarks: e.target.value })}
                          className={inputClass}
                        />
                      </div>

                      <div className="border-t border-slate-200 pt-4 flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => setDeleteConfirmOpen(true)}
                          className={buttonDanger}
                        >
                          <Trash2 size={14} />
                          <span>Delete</span>
                        </button>
                        <button
                          type="submit"
                          disabled={saveLoading}
                          className={buttonPrimary}
                        >
                          {saveLoading ? "Saving..." : "Save Changes"}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* SUB-TAB 3: ACTIVITY AUDIT LOG */}
                  {detailTab === "logs" && (
                    <div className="space-y-3">
                      {!txDetails?.logs || txDetails.logs.length === 0 ? (
                        <div className="py-12 text-center text-slate-400 text-xs">
                          No audit modification records for this transaction.
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-100">
                          {txDetails.logs.map((log: any) => (
                            <div key={log.id} className="py-2.5 text-xs">
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-slate-900">{log.action}</span>
                                <span className="font-mono text-[10px] text-slate-400">
                                  {new Date(log.createdAt).toLocaleString()}
                                </span>
                              </div>
                              <p className="text-slate-600 mt-0.5">{log.reason || "Updated"}</p>
                              <span className="text-[10px] text-slate-400">By {log.actorName}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* SUB-TAB 4: RECEIPT / VOUCHER PHOTO */}
                  {detailTab === "receipt" && (
                    <div className="space-y-3">
                      {selectedTx.receiptKey ? (
                        <div className="space-y-2">
                          {selectedTx.receiptKey.split(",").map((k, idx) => {
                            const cleanKey = k.trim().split(/[\/\\]/).pop() || k.trim();
                            const imgUrl = cleanKey.startsWith("http")
                              ? cleanKey
                              : `/api/expenses/receipt-file/${encodeURIComponent(cleanKey)}`;
                            return (
                              <div
                                key={cleanKey + idx}
                                className="relative rounded-2xl border border-slate-200 bg-slate-50 p-2 overflow-hidden flex items-center justify-center max-h-96"
                              >
                                <img
                                  src={imgUrl}
                                  alt={`Receipt ${idx + 1}`}
                                  className="object-contain max-h-80 w-auto rounded-xl cursor-pointer hover:opacity-95 transition"
                                  onClick={() => setZoomedImage(imgUrl)}
                                  onError={(ev) => {
                                    (ev.target as HTMLElement).style.display = "none";
                                  }}
                                />
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="py-12 text-center text-slate-400 text-xs">
                          <Receipt className="mx-auto h-8 w-8 text-slate-300 mb-2" />
                          No receipt document attached to this transaction.
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── IMAGE ZOOM MODAL ── */}
      {zoomedImage && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 animate-in fade-in"
          onClick={() => setZoomedImage(null)}
        >
          <div className="relative max-h-[90vh] max-w-[90vw] overflow-hidden rounded-2xl bg-white p-2 shadow-2xl">
            <button
              type="button"
              onClick={() => setZoomedImage(null)}
              className="absolute right-3 top-3 rounded-full bg-slate-900/70 p-1.5 text-white hover:bg-slate-900 transition"
            >
              <X size={18} />
            </button>
            <img
              src={zoomedImage}
              alt="Zoomed document"
              className="max-h-[85vh] max-w-[85vw] object-contain rounded-xl"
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
                  <p className="text-[11px] text-slate-500">Set bank and cash opening balances as per baseline records</p>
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
                  <span className="text-[10px] text-slate-400 mt-0.5 block">RCX Current Account</span>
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

      {/* ── DELETE CONFIRM MODAL ── */}
      <ConfirmModal
        open={deleteConfirmOpen}
        title="Delete Transaction"
        body="Are you sure you want to delete this bank ledger transaction? This action will permanently remove it and adjust the current live balance."
        confirmLabel={deleteLoading ? "Deleting..." : "Delete Transaction"}
        variant="danger"
        busy={deleteLoading}
        onConfirm={handleDeleteTransaction}
        onCancel={() => setDeleteConfirmOpen(false)}
      />
    </div>
  );
}

export default function CompanyAccountsPage() {
  return (
    <AuthGate>
      <CompanyAccountsContent />
    </AuthGate>
  );
}
