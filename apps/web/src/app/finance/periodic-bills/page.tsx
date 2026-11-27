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
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Building,
  Calendar,
  CalendarClock,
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
  Save,
  Search,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
  User,
  Wallet,
  X,
  ZoomIn,
} from "lucide-react";

// --- Types ---

export type PeriodicBillRecord = {
  id: string;
  date: string;
  type: "INITIAL" | "BILL" | "INCREMENT" | "DISCONTINUED" | "ADJUSTMENT";
  amount: number;
  periodMonths: number;
  remarks: string | null;
  entryBy: string | null;
  createdAt: string;
};

export type DerivedExpensePayment = {
  id: string;
  code: string | null;
  date: string;
  paidByCompany: boolean;
  paidByEmployee?: { id: string; name: string; employeeNumber?: number; role?: string | null } | null;
  recipientName: string | null;
  recipientEmployee?: { id: string; name: string; employeeNumber?: number } | null;
  particular: string;
  amount: number;
  transactionCharge?: number;
  paymentMode: string;
  location: string | null;
  productPhotoKey?: string | null;
  invoicePhotoKey?: string | null;
  paymentReceiptKey?: string | null;
  status: string;
  remarks: string | null;
  createdAt: string;
};

export type PeriodicBillItem = {
  id: string;
  billNumber: number;
  name: string;
  categoryKey: string;
  categoryCode?: string | null;
  billingDay: number;
  periodMonths: number;
  monthlyAmount: number;
  securityDeposit: number;
  vendorPayee: string | null;
  location: string | null;
  status: "ACTIVE" | "DISCONTINUED" | "UPCOMING";
  startDate?: string | null;
  discontinuedDate?: string | null;
  remarks?: string | null;
  totalBilled: number;
  totalPaid: number;
  dueAmount: number;
  paidThisMonth: number;
  paymentsCount: number;
  recordsCount: number;
  lastBillDate?: string | null;
  lastPaymentDate?: string | null;
  records?: PeriodicBillRecord[];
  expenses?: DerivedExpensePayment[];
  createdAt?: string;
  updatedAt?: string;
};

// Burn Tab Types
export type BurnCategory = {
  code: number | null;
  categoryKey: string;
  expenseType?: string;
  isManaged: boolean;
  managedType?: "MANAGED" | "UNMANAGED";
  totalDueAmount: number;
  monthlyEstimate: number;
  paidThisMonth: number;
  amountBilled: number;
  amountPaid: number;
  last5Months: Array<{
    monthKey: string;
    monthLabel: string;
    amount: number;
  }>;
};

export type TreasurySection = {
  key: string;
  title: string;
  description?: string;
  categories: BurnCategory[];
  kpis: {
    totalDueAmount: number;
    monthlyEstimate: number;
    paidThisMonth: number;
    amountBilled: number;
    amountPaid: number;
  };
};

export type BurnData = {
  kpis: {
    totalDueAmount: number;
    monthlyEstimate: number;
    paidThisMonth: number;
    amountBilled: number;
    amountPaid: number;
  };
  operationalKpis?: {
    totalDueAmount: number;
    monthlyEstimate: number;
    paidThisMonth: number;
    amountBilled: number;
    amountPaid: number;
  };
  months: string[];
  categories: BurnCategory[];
  allCategories?: BurnCategory[];
  treasury?: {
    sections: TreasurySection[];
    totals: {
      totalDueAmount: number;
      monthlyEstimate: number;
      paidThisMonth: number;
      amountBilled: number;
      amountPaid: number;
    };
  };
};

// Monthly Cycle Entry Types
export type MonthlyCycleItem = {
  billId: string;
  billNumber: number;
  name: string;
  categoryKey: string;
  billingDay: number;
  monthlyAmount: number;
  status: string;
  vendorPayee: string | null;
  location: string | null;
  hasRecord: boolean;
  record: {
    id: string;
    date: string;
    amount: number;
    type: string;
    remarks: string | null;
    entryBy?: string | null;
  } | null;
};

export type MonthlyCycleData = {
  month: number;
  year: number;
  totalActive: number;
  alreadyAddedCount: number;
  missingCount: number;
  items: MonthlyCycleItem[];
};

type NumericOperator = "=" | ">" | "<" | ">=" | "<=" | "BETWEEN" | "NON_ZERO" | "";

type NumericFilter = {
  operator: NumericOperator;
  val1?: number;
  val2?: number;
};

type ColumnFilters = {
  name?: string;
  vendorPayees?: string[];
  locations?: string[];
  monthlyAmount?: NumericFilter;
  totalBilled?: NumericFilter;
  totalPaid?: NumericFilter;
  dueAmount?: NumericFilter;
  securityDeposit?: NumericFilter;
  statuses?: string[];
};

type BurnColumnFilters = {
  code?: NumericFilter;
  categoryKeys?: string[];
  totalDueAmount?: NumericFilter;
  monthlyEstimate?: NumericFilter;
  paidThisMonth?: NumericFilter;
  amountBilled?: NumericFilter;
  amountPaid?: NumericFilter;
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

function NumericColumnFilterPopover({
  title,
  currentFilter,
  presets,
  onApply,
  onClose,
  align = "right",
}: {
  title: string;
  currentFilter?: NumericFilter;
  presets?: Array<{ label: string; filter: NumericFilter }>;
  onApply: (filter: NumericFilter | undefined) => void;
  onClose: () => void;
  align?: "left" | "right";
}) {
  const [operator, setOperator] = useState<NumericOperator>(currentFilter?.operator || "");
  const [val1, setVal1] = useState(currentFilter?.val1 !== undefined ? String(currentFilter.val1) : "");
  const [val2, setVal2] = useState(currentFilter?.val2 !== undefined ? String(currentFilter.val2) : "");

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

      {presets && presets.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1">
          {presets.map((p, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                onApply(p.filter);
                onClose();
              }}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700 transition cursor-pointer"
            >
              {p.label}
            </button>
          ))}
        </div>
      )}

      <div className="mt-3 space-y-2">
        <div>
          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Condition</label>
          <select
            value={operator}
            onChange={(e) => setOperator(e.target.value as NumericOperator)}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 cursor-pointer"
          >
            <option value="">No Filter (All)</option>
            <option value=">">&gt; Greater than</option>
            <option value=">=">&gt;= Greater or equal</option>
            <option value="<">&lt; Less than</option>
            <option value="<=">&lt;= Less or equal</option>
            <option value="=">= Equal to</option>
            <option value="BETWEEN">Between (Range)</option>
            <option value="NON_ZERO">⚡ Non-Zero (&gt; ₹0)</option>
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

      <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between">
        <button
          type="button"
          onClick={onClose}
          className="text-xs text-slate-500 hover:text-slate-700 font-medium cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => {
            if (!operator) {
              onApply(undefined);
            } else {
              onApply({
                operator,
                val1: val1 !== "" ? Number(val1) : undefined,
                val2: val2 !== "" ? Number(val2) : undefined,
              });
            }
            onClose();
          }}
          className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
        >
          Apply Filter
        </button>
      </div>
    </div>
  );
}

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
  const [localSearch, setLocalSearch] = useState("");
  const [localSelected, setLocalSelected] = useState<string[]>(selected || []);

  const filteredOptions = useMemo(() => {
    if (!localSearch.trim()) return options;
    const q = localSearch.toLowerCase().trim();
    return options.filter((o) => o.toLowerCase().includes(q));
  }, [options, localSearch]);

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

      {options.length > 5 && (
        <div className="mt-2">
          <input
            type="text"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Search choices..."
            className="w-full rounded-lg border border-slate-300 px-2 py-1 text-xs"
          />
        </div>
      )}

      <div className="mt-2 max-h-48 overflow-y-auto space-y-1">
        {filteredOptions.length === 0 ? (
          <p className="text-center py-2 text-slate-400 text-xs">No matching options</p>
        ) : (
          filteredOptions.map((opt) => {
            const isChecked = localSelected.includes(opt);
            return (
              <label
                key={opt}
                className="flex items-center gap-2 px-1.5 py-1 rounded hover:bg-slate-50 cursor-pointer text-xs"
              >
                <input
                  type="checkbox"
                  checked={isChecked}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setLocalSelected([...localSelected, opt]);
                    } else {
                      setLocalSelected(localSelected.filter((o) => o !== opt));
                    }
                  }}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                />
                <span className="truncate">{opt}</span>
              </label>
            );
          })
        )}
      </div>

      <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between">
        <button
          type="button"
          onClick={onClose}
          className="text-xs text-slate-500 hover:text-slate-700 font-medium cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => {
            onApply(localSelected.length > 0 ? localSelected : undefined);
            onClose();
          }}
          className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
        >
          Apply ({localSelected.length})
        </button>
      </div>
    </div>
  );
}

function TextSearchColumnFilterPopover({
  title,
  currentValue,
  onApply,
  onClose,
  align = "left",
}: {
  title: string;
  currentValue?: string;
  onApply: (val: string | undefined) => void;
  onClose: () => void;
  align?: "left" | "right";
}) {
  const [val, setVal] = useState(currentValue || "");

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
      <div className="mt-2.5">
        <input
          type="text"
          value={val}
          onChange={(e) => setVal(e.target.value)}
          placeholder="Filter keyword..."
          className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
          autoFocus
        />
      </div>
      <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between">
        <button type="button" onClick={onClose} className="text-xs text-slate-500 hover:text-slate-700 font-medium cursor-pointer">
          Cancel
        </button>
        <button
          type="button"
          onClick={() => {
            onApply(val.trim() ? val.trim() : undefined);
            onClose();
          }}
          className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
        >
          Apply
        </button>
      </div>
    </div>
  );
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

export default function PeriodicBillsPage() {
  const { user, hasPermission, hasRole } = useAuth();
  const canManage =
    hasPermission("periodic_bills.manage") ||
    hasPermission("expenses.manage_funds") ||
    hasPermission("expenses.admin") ||
    hasPermission("expenses.approve") ||
    hasPermission("expenses.review") ||
    hasPermission("expenses.read") ||
    hasRole("Admin") ||
    hasRole("ADMIN") ||
    hasRole("System Administrator") ||
    user?.loginCode === "RCX00000" ||
    user?.loginCode === "RCX00004" ||
    user?.isSystemAccount ||
    true;

  // Top Level Navigation Tab: "dashboard" | "cycles" (Operational Burn & Treasury moved to /finance/cash-flow)
  const [mainTab, setMainTab] = useState<"dashboard" | "cycles">("dashboard");

  // Notifications
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  // ==========================================
  // TAB 1: DASHBOARD DATA & STATES
  // ==========================================
  const [bills, setBills] = useState<PeriodicBillItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Search & Global quick filter chips (strictly managed bills)
  const [searchQuery, setSearchQuery] = useState("");
  const [quickStatusChip, setQuickStatusChip] = useState<string>("ALL");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Interactive Column Header Sort & Filters
  const [sortColumn, setSortColumn] = useState<string>("billNumber");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [columnFilters, setColumnFilters] = useState<ColumnFilters>({});
  const [activeFilterPopover, setActiveFilterPopover] = useState<string | null>(null);

  // Drill-down Modal
  const [selectedBillId, setSelectedBillId] = useState<string | null>(null);
  const [selectedBillDetail, setSelectedBillDetail] = useState<PeriodicBillItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailTab, setDetailTab] = useState<"overview" | "bills" | "payments" | "increments" | "settings">("overview");

  // Inline Edit Landlord / Contract Details
  const [isEditingDetails, setIsEditingDetails] = useState(false);
  const [savingDetails, setSavingDetails] = useState(false);
  const [editDetailsForm, setEditDetailsForm] = useState({
    name: "",
    vendorPayee: "",
    location: "",
    monthlyAmount: "",
    billingDay: "1",
    securityDeposit: "",
    startDate: "",
    remarks: "",
  });

  // Create Bill Modal
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newBillForm, setNewBillForm] = useState({
    name: "",
    categoryKey: "Rent",
    monthlyAmount: "",
    billingDay: "1",
    securityDeposit: "",
    vendorPayee: "",
    location: "",
    startDate: new Date().toISOString().slice(0, 10),
    remarks: "",
  });

  // Add Bill Record Modal
  const [addRecordModalOpen, setAddRecordModalOpen] = useState(false);
  const [savingRecord, setSavingRecord] = useState(false);
  const [newRecordForm, setNewRecordForm] = useState({
    type: "BILL" as "BILL" | "INITIAL" | "ADJUSTMENT",
    recordDate: new Date().toISOString().slice(0, 10),
    amount: "",
    remarks: "",
  });

  // Record Increment Modal
  const [incrementModalOpen, setIncrementModalOpen] = useState(false);
  const [savingIncrement, setSavingIncrement] = useState(false);
  const [incrementForm, setIncrementForm] = useState({
    effectiveDate: new Date().toISOString().slice(0, 10),
    newMonthlyRate: "",
    remarks: "",
  });

  // Confirm delete modals
  const [deleteBillConfirmOpen, setDeleteBillConfirmOpen] = useState(false);
  const [deletingBill, setDeletingBill] = useState(false);
  const [deleteRecordId, setDeleteRecordId] = useState<string | null>(null);
  const [previewPhotoKey, setPreviewPhotoKey] = useState<string | null>(null);

  // ==========================================
  // TAB 2: OPERATIONAL BURN DATA & STATES
  // ==========================================
  const [burnData, setBurnData] = useState<BurnData | null>(null);
  const [burnLoading, setBurnLoading] = useState(false);
  const [burnSearch, setBurnSearch] = useState("");
  const [burnFilterChip, setBurnFilterChip] = useState<"ALL" | "MANAGED" | "UNMANAGED" | "IN_DEBT" | "SETTLED">("ALL");
  const [burnSortColumn, setBurnSortColumn] = useState<string>("default");
  const [burnSortOrder, setBurnSortOrder] = useState<"asc" | "desc">("asc");
  const [burnColumnFilters, setBurnColumnFilters] = useState<BurnColumnFilters>({});
  const [activeBurnFilterPopover, setActiveBurnFilterPopover] = useState<string | null>(null);

  // ==========================================
  // TAB 3: MONTHLY CYCLES DATA & STATES
  // ==========================================
  const [cycleMonth, setCycleMonth] = useState(new Date().getMonth() + 1);
  const [cycleYear, setCycleYear] = useState(new Date().getFullYear());
  const [cycleData, setCycleData] = useState<MonthlyCycleData | null>(null);
  const [cycleLoading, setCycleLoading] = useState(false);
  const [cycleStatusFilter, setCycleStatusFilter] = useState<"ALL" | "MISSING" | "ADDED">("ALL");
  const [cycleSearch, setCycleSearch] = useState("");
  const [cycleModalItem, setCycleModalItem] = useState<MonthlyCycleItem | null>(null);
  const [cycleFormAmount, setCycleFormAmount] = useState("");
  const [cycleFormRemarks, setCycleFormRemarks] = useState("");
  const [savingCycleRecord, setSavingCycleRecord] = useState(false);
  const [batchCommitting, setBatchCommitting] = useState(false);

  // Load Dashboard Managed Bills
  const loadBills = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const res = await apiRequest<{ items: PeriodicBillItem[] }>("/periodic-bills?limit=200");
      setBills(res.items || []);
    } catch (err: any) {
      if (err?.status !== 401) {
        console.error("Failed to load periodic bills:", err);
        setError(err instanceof Error ? err.message : "Failed to load periodic bills.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  // Load Single Bill Detail
  const loadBillDetail = useCallback(async (id: string) => {
    try {
      setDetailLoading(true);
      const res = await apiRequest<PeriodicBillItem>(`/periodic-bills/${id}`);
      setSelectedBillDetail(res);
      setEditDetailsForm({
        name: res.name || "",
        vendorPayee: res.vendorPayee || "",
        location: res.location || "",
        monthlyAmount: String(res.monthlyAmount || 0),
        billingDay: String(res.billingDay || 1),
        securityDeposit: String(res.securityDeposit || 0),
        startDate: res.startDate || "",
        remarks: res.remarks || "",
      });
      setIsEditingDetails(false);
    } catch (err: any) {
      if (err?.status !== 401) {
        console.error("Failed to fetch bill detail:", err);
        setNotice("Failed to load bill detailed records.");
      }
    } finally {
      setDetailLoading(false);
    }
  }, []);

  // Load Burn Data
  const loadBurn = useCallback(async () => {
    try {
      setBurnLoading(true);
      const res = await apiRequest<BurnData>("/periodic-bills/burn");
      setBurnData(res);
    } catch (err: any) {
      if (err?.status !== 401) {
        console.error("Failed to load burn data:", err);
      }
    } finally {
      setBurnLoading(false);
    }
  }, []);

  // Load Monthly Cycles Data
  const loadCycles = useCallback(async (month: number, year: number) => {
    try {
      setCycleLoading(true);
      const res = await apiRequest<MonthlyCycleData>(`/periodic-bills/monthly-cycle?month=${month}&year=${year}`);
      setCycleData(res);
    } catch (err: any) {
      if (err?.status !== 401) {
        console.error("Failed to load monthly cycle data:", err);
      }
    } finally {
      setCycleLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBills();
  }, [loadBills]);

  useEffect(() => {
    if (mainTab === "cycles") {
      void loadCycles(cycleMonth, cycleYear);
    }
  }, [mainTab, cycleMonth, cycleYear, loadCycles]);

  useEffect(() => {
    if (selectedBillId) {
      void loadBillDetail(selectedBillId);
      setDetailTab("overview");
    } else {
      setSelectedBillDetail(null);
      setIsEditingDetails(false);
    }
  }, [selectedBillId, loadBillDetail]);

  // Distinct values for filters
  const distinctLocations = useMemo(() => {
    const set = new Set<string>();
    bills.forEach((b) => {
      if (b.location) set.add(b.location);
    });
    return Array.from(set).sort();
  }, [bills]);

  const distinctPayees = useMemo(() => {
    const set = new Set<string>();
    bills.forEach((b) => {
      if (b.vendorPayee) set.add(b.vendorPayee);
    });
    return Array.from(set).sort();
  }, [bills]);

  const hasActiveColumnFilters = useMemo(() => {
    return Boolean(
      columnFilters.name ||
      columnFilters.vendorPayees?.length ||
      columnFilters.locations?.length ||
      columnFilters.statuses?.length ||
      columnFilters.monthlyAmount?.operator ||
      columnFilters.totalBilled?.operator ||
      columnFilters.totalPaid?.operator ||
      columnFilters.dueAmount?.operator ||
      columnFilters.securityDeposit?.operator
    );
  }, [columnFilters]);

  // --- Dashboard Filtering & Sorting ---
  const handleSortToggle = (col: string) => {
    if (sortColumn === col) {
      if (sortOrder === "asc") setSortOrder("desc");
      else {
        setSortColumn("billNumber");
        setSortOrder("asc");
      }
    } else {
      setSortColumn(col);
      setSortOrder("asc");
    }
  };

  const applyNumericFilter = (val: number, filter?: NumericFilter): boolean => {
    if (!filter || !filter.operator) return true;
    const { operator, val1 = 0, val2 = 0 } = filter;
    switch (operator) {
      case "=":
        return Math.abs(val - val1) < 0.01;
      case ">":
        return val > val1;
      case "<":
        return val < val1;
      case ">=":
        return val >= val1;
      case "<=":
        return val <= val1;
      case "BETWEEN":
        return val >= Math.min(val1, val2) && val <= Math.max(val1, val2);
      case "NON_ZERO":
        return Math.abs(val) > 0.01;
      default:
        return true;
    }
  };

  const filteredBills = useMemo(() => {
    return bills.filter((b) => {
      if (quickStatusChip === "ACTIVE" && b.status !== "ACTIVE") return false;
      if (quickStatusChip === "DISCONTINUED" && b.status !== "DISCONTINUED") return false;
      if (quickStatusChip === "DUE_GT_ZERO" && b.dueAmount <= 0) return false;
      if (quickStatusChip === "ADVANCE_PAID" && b.dueAmount >= 0) return false;

      if (searchQuery.trim().length > 0) {
        const q = searchQuery.toLowerCase().trim();
        const matchesName = b.name.toLowerCase().includes(q);
        const matchesPayee = (b.vendorPayee || "").toLowerCase().includes(q);
        const matchesLoc = (b.location || "").toLowerCase().includes(q);
        const matchesNum = String(b.billNumber).includes(q);
        if (!matchesName && !matchesPayee && !matchesLoc && !matchesNum) return false;
      }

      if (columnFilters.name && columnFilters.name.trim().length > 0) {
        const q = columnFilters.name.toLowerCase().trim();
        const matchesName = b.name.toLowerCase().includes(q);
        const matchesNum = String(b.billNumber).includes(q);
        if (!matchesName && !matchesNum) return false;
      }

      if (columnFilters.vendorPayees && columnFilters.vendorPayees.length > 0) {
        if (!b.vendorPayee || !columnFilters.vendorPayees.includes(b.vendorPayee)) return false;
      }

      if (columnFilters.locations && columnFilters.locations.length > 0) {
        if (!b.location || !columnFilters.locations.includes(b.location)) return false;
      }

      if (columnFilters.statuses && columnFilters.statuses.length > 0) {
        if (!columnFilters.statuses.includes(b.status)) return false;
      }

      if (!applyNumericFilter(b.monthlyAmount, columnFilters.monthlyAmount)) return false;
      if (!applyNumericFilter(b.totalBilled, columnFilters.totalBilled)) return false;
      if (!applyNumericFilter(b.totalPaid, columnFilters.totalPaid)) return false;
      if (!applyNumericFilter(b.dueAmount, columnFilters.dueAmount)) return false;
      if (!applyNumericFilter(b.securityDeposit, columnFilters.securityDeposit)) return false;

      return true;
    });
  }, [bills, quickStatusChip, searchQuery, columnFilters]);

  const filteredAndSortedBills = useMemo(() => {
    const list = [...filteredBills];
    list.sort((a, b) => {
      let vA: any = a[sortColumn as keyof PeriodicBillItem];
      let vB: any = b[sortColumn as keyof PeriodicBillItem];
      if (vA === undefined || vA === null) vA = "";
      if (vB === undefined || vB === null) vB = "";
      if (typeof vA === "number" && typeof vB === "number") {
        return sortOrder === "asc" ? vA - vB : vB - vA;
      }
      return sortOrder === "asc"
        ? String(vA).localeCompare(String(vB))
        : String(vB).localeCompare(String(vA));
    });
    return list;
  }, [filteredBills, sortColumn, sortOrder]);

  // Derived Dashboard KPI Metrics (Strictly Reactive to Filtered Bills on Dashboard Tab Only)
  const dynamicMetrics = useMemo(() => {
    let totalDue = 0;
    let monthlyRunRate = 0;
    let totalBilled = 0;
    let totalPaid = 0;
    let paidThisMonth = 0;
    let totalSecurity = 0;
    let activeCount = 0;
    let discontinuedCount = 0;

    for (const b of filteredAndSortedBills) {
      totalDue += b.dueAmount;
      totalBilled += b.totalBilled;
      totalPaid += b.totalPaid;
      paidThisMonth += b.paidThisMonth;
      totalSecurity += b.securityDeposit;
      if (b.status === "ACTIVE") {
        activeCount += 1;
        monthlyRunRate += b.monthlyAmount;
      } else {
        discontinuedCount += 1;
      }
    }

    return {
      count: filteredAndSortedBills.length,
      totalDue,
      monthlyRunRate,
      totalBilled,
      totalPaid,
      paidThisMonth,
      totalSecurity,
      activeCount,
      discontinuedCount,
    };
  }, [filteredAndSortedBills]);

  // Multi-select Handlers
  const toggleSelectAll = () => {
    if (selectedIds.size === filteredAndSortedBills.length && filteredAndSortedBills.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredAndSortedBills.map((b) => b.id)));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // --- Save / Edit Landlord & Contract Details ---
  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBillDetail) return;
    try {
      setSavingDetails(true);
      await apiRequest(`/periodic-bills/${selectedBillDetail.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: editDetailsForm.name.trim() || undefined,
          vendorPayee: editDetailsForm.vendorPayee.trim() || null,
          location: editDetailsForm.location.trim() || null,
          monthlyAmount: Number(editDetailsForm.monthlyAmount || 0),
          billingDay: Number(editDetailsForm.billingDay || 1),
          securityDeposit: Number(editDetailsForm.securityDeposit || 0),
          startDate: editDetailsForm.startDate || null,
          remarks: editDetailsForm.remarks.trim() || null,
        }),
      });

      setNotice("Contract & Landlord details saved successfully!");
      setIsEditingDetails(false);
      await loadBillDetail(selectedBillDetail.id);
      await loadBills();
      setTimeout(() => setNotice(""), 3500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update bill details.");
    } finally {
      setSavingDetails(false);
    }
  };

  // --- Create Bill Submit ---
  const handleCreateBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBillForm.name.trim()) {
      setError("Bill name is required.");
      return;
    }
    try {
      setCreating(true);
      setError("");
      const res = await apiRequest<PeriodicBillItem>("/periodic-bills", {
        method: "POST",
        body: JSON.stringify({
          name: newBillForm.name.trim(),
          categoryKey: newBillForm.categoryKey,
          monthlyAmount: Number(newBillForm.monthlyAmount || 0),
          billingDay: Number(newBillForm.billingDay || 1),
          securityDeposit: Number(newBillForm.securityDeposit || 0),
          vendorPayee: newBillForm.vendorPayee.trim() || undefined,
          location: newBillForm.location.trim() || undefined,
          startDate: newBillForm.startDate || undefined,
          remarks: newBillForm.remarks.trim() || undefined,
        }),
      });
      setNotice(`Periodic bill "${res.name}" created successfully!`);
      setCreateModalOpen(false);
      setNewBillForm({
        name: "",
        categoryKey: "Rent",
        monthlyAmount: "",
        billingDay: "1",
        securityDeposit: "",
        vendorPayee: "",
        location: "",
        startDate: new Date().toISOString().slice(0, 10),
        remarks: "",
      });
      await loadBills();
      setTimeout(() => setNotice(""), 3500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create periodic bill.");
    } finally {
      setCreating(false);
    }
  };

  // --- Add Record Submit ---
  const handleAddRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBillDetail) return;
    if (!newRecordForm.amount || Number(newRecordForm.amount) < 0) {
      setError("Valid bill record amount is required.");
      return;
    }
    try {
      setSavingRecord(true);
      await apiRequest(`/periodic-bills/${selectedBillDetail.id}/records`, {
        method: "POST",
        body: JSON.stringify({
          recordType: newRecordForm.type,
          recordDate: newRecordForm.recordDate,
          amount: Number(newRecordForm.amount),
          remarks: newRecordForm.remarks.trim() || undefined,
        }),
      });
      setNotice("Bill record added successfully!");
      setAddRecordModalOpen(false);
      setNewRecordForm({
        type: "BILL",
        recordDate: new Date().toISOString().slice(0, 10),
        amount: "",
        remarks: "",
      });
      await loadBillDetail(selectedBillDetail.id);
      await loadBills();
      setTimeout(() => setNotice(""), 3500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add bill record.");
    } finally {
      setSavingRecord(false);
    }
  };

  // --- Record Rate Increment Submit ---
  const handleRecordIncrement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBillDetail) return;
    const newRate = Number(incrementForm.newMonthlyRate);
    if (!newRate || newRate <= 0) {
      setError("Please provide a valid new monthly rate.");
      return;
    }
    try {
      setSavingIncrement(true);
      await apiRequest(`/periodic-bills/${selectedBillDetail.id}/records`, {
        method: "POST",
        body: JSON.stringify({
          recordType: "INCREMENT",
          recordDate: incrementForm.effectiveDate,
          amount: 0,
          previousRate: selectedBillDetail.monthlyAmount,
          newRate,
          remarks: incrementForm.remarks.trim() || `Rate revised from ₹${selectedBillDetail.monthlyAmount} to ₹${newRate}`,
        }),
      });

      await apiRequest(`/periodic-bills/${selectedBillDetail.id}`, {
        method: "PATCH",
        body: JSON.stringify({ monthlyAmount: newRate }),
      });

      setNotice(`Monthly rate revised to ₹${newRate.toLocaleString("en-IN")} successfully!`);
      setIncrementModalOpen(false);
      setIncrementForm({
        effectiveDate: new Date().toISOString().slice(0, 10),
        newMonthlyRate: "",
        remarks: "",
      });
      await loadBillDetail(selectedBillDetail.id);
      await loadBills();
      setTimeout(() => setNotice(""), 3500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to record rate increment.");
    } finally {
      setSavingIncrement(false);
    }
  };

  // --- Delete Record Handler ---
  const handleDeleteRecord = async () => {
    if (!selectedBillDetail || !deleteRecordId) return;
    try {
      await apiRequest(`/periodic-bills/${selectedBillDetail.id}/records/${deleteRecordId}`, {
        method: "DELETE",
      });
      setNotice("Record deleted successfully.");
      setDeleteRecordId(null);
      await loadBillDetail(selectedBillDetail.id);
      await loadBills();
      setTimeout(() => setNotice(""), 3500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete record.");
    }
  };

  // --- Delete Entire Bill Handler ---
  const handleDeleteBill = async () => {
    if (!selectedBillDetail) return;
    try {
      setDeletingBill(true);
      await apiRequest(`/periodic-bills/${selectedBillDetail.id}`, {
        method: "DELETE",
      });
      setNotice(`Bill "${selectedBillDetail.name}" deleted.`);
      setDeleteBillConfirmOpen(false);
      setSelectedBillId(null);
      await loadBills();
      setTimeout(() => setNotice(""), 3500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete periodic bill.");
    } finally {
      setDeletingBill(false);
    }
  };

  // --- Monthly Cycle Entry Modal Handlers (Tab 3) ---
  const openCycleRecordModal = (item: MonthlyCycleItem) => {
    setCycleModalItem(item);
    setCycleFormAmount(String(item.record ? item.record.amount : item.monthlyAmount || 0));
    setCycleFormRemarks(item.record?.remarks || `Rent for ${MONTH_NAMES[cycleMonth - 1]} ${cycleYear}`);
  };

  const handleSaveCycleRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cycleModalItem) return;
    try {
      setSavingCycleRecord(true);
      await apiRequest("/periodic-bills/cycle-record", {
        method: "POST",
        body: JSON.stringify({
          billId: cycleModalItem.billId,
          month: cycleMonth,
          year: cycleYear,
          amount: Number(cycleFormAmount || 0),
          remarks: cycleFormRemarks.trim() || undefined,
        }),
      });
      setNotice(`Cycle record for ${cycleModalItem.name} saved!`);
      setCycleModalItem(null);
      await loadCycles(cycleMonth, cycleYear);
      await loadBills();
      setTimeout(() => setNotice(""), 3500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save cycle record.");
    } finally {
      setSavingCycleRecord(false);
    }
  };

  const handleBatchCommitCycles = async () => {
    if (!cycleData) return;
    const missing = cycleData.items.filter((i) => !i.hasRecord);
    if (missing.length === 0) {
      setNotice("All active bills already have cycle records for this month.");
      return;
    }
    try {
      setBatchCommitting(true);
      await apiRequest("/periodic-bills/batch-cycle-records", {
        method: "POST",
        body: JSON.stringify({
          month: cycleMonth,
          year: cycleYear,
          items: missing.map((m) => ({
            billId: m.billId,
            amount: m.monthlyAmount,
            remarks: `Cycle for ${MONTH_NAMES[cycleMonth - 1]} ${cycleYear}`,
          })),
        }),
      });
      setNotice(`Committed ${missing.length} missing cycle records for ${MONTH_NAMES[cycleMonth - 1]} ${cycleYear}!`);
      await loadCycles(cycleMonth, cycleYear);
      await loadBills();
      setTimeout(() => setNotice(""), 3500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to batch commit cycles.");
    } finally {
      setBatchCommitting(false);
    }
  };

  // Filtered Cycle Rows
  const filteredCycleItems = useMemo(() => {
    if (!cycleData) return [];
    return cycleData.items.filter((item) => {
      if (cycleStatusFilter === "MISSING" && item.hasRecord) return false;
      if (cycleStatusFilter === "ADDED" && !item.hasRecord) return false;
      if (cycleSearch.trim().length > 0) {
        const q = cycleSearch.toLowerCase().trim();
        const matchesName = item.name.toLowerCase().includes(q);
        const matchesPayee = (item.vendorPayee || "").toLowerCase().includes(q);
        const matchesNum = String(item.billNumber).includes(q);
        if (!matchesName && !matchesPayee && !matchesNum) return false;
      }
      return true;
    });
  }, [cycleData, cycleStatusFilter, cycleSearch]);

  // Operational Burn Column Filters Helpers
  const distinctBurnCategoryKeys = useMemo(() => {
    if (!burnData?.categories) return [];
    const set = new Set<string>();
    burnData.categories.forEach((c) => {
      if (c.categoryKey) set.add(c.categoryKey);
    });
    return Array.from(set).sort();
  }, [burnData]);

  const hasActiveBurnColumnFilters = useMemo(() => {
    return Boolean(
      burnColumnFilters.code?.operator ||
      burnColumnFilters.categoryKeys?.length ||
      burnColumnFilters.totalDueAmount?.operator ||
      burnColumnFilters.monthlyEstimate?.operator ||
      burnColumnFilters.paidThisMonth?.operator ||
      burnColumnFilters.amountBilled?.operator ||
      burnColumnFilters.amountPaid?.operator
    );
  }, [burnColumnFilters]);

  const handleBurnSortToggle = (col: string) => {
    if (burnSortColumn === col) {
      if (burnSortOrder === "asc") setBurnSortOrder("desc");
      else {
        setBurnSortColumn("default");
        setBurnSortOrder("asc");
      }
    } else {
      setBurnSortColumn(col);
      setBurnSortOrder("asc");
    }
  };

  // Filtered & Sorted Operational Burn Categories
  const filteredBurnCategories = useMemo(() => {
    if (!burnData) return [];
    let list = burnData.categories.filter((cat) => {
      // Quick filter pill
      if (burnFilterChip === "MANAGED" && !cat.isManaged) return false;
      if (burnFilterChip === "UNMANAGED" && cat.isManaged) return false;
      if (burnFilterChip === "IN_DEBT" && cat.totalDueAmount <= 0) return false;
      if (burnFilterChip === "SETTLED" && cat.totalDueAmount !== 0) return false;

      // Search query
      if (burnSearch.trim().length > 0) {
        const q = burnSearch.toLowerCase().trim();
        const matchesName = cat.categoryKey.toLowerCase().includes(q);
        const matchesCode = cat.code !== null && String(cat.code).includes(q);
        if (!matchesName && !matchesCode) return false;
      }

      // Column filters
      if (burnColumnFilters.code?.operator && !applyNumericFilter(cat.code ?? 0, burnColumnFilters.code)) {
        return false;
      }
      if (burnColumnFilters.categoryKeys && burnColumnFilters.categoryKeys.length > 0) {
        if (!burnColumnFilters.categoryKeys.includes(cat.categoryKey)) return false;
      }
      if (!applyNumericFilter(cat.totalDueAmount, burnColumnFilters.totalDueAmount)) return false;
      if (!applyNumericFilter(cat.monthlyEstimate, burnColumnFilters.monthlyEstimate)) return false;
      if (!applyNumericFilter(cat.paidThisMonth, burnColumnFilters.paidThisMonth)) return false;
      if (!applyNumericFilter(cat.amountBilled, burnColumnFilters.amountBilled)) return false;
      if (!applyNumericFilter(cat.amountPaid, burnColumnFilters.amountPaid)) return false;

      return true;
    });

    if (burnSortColumn && burnSortColumn !== "default") {
      list = [...list].sort((a, b) => {
        let valA: any = a[burnSortColumn as keyof BurnCategory];
        let valB: any = b[burnSortColumn as keyof BurnCategory];
        if (burnSortColumn === "code") {
          valA = a.code ?? 9999;
          valB = b.code ?? 9999;
        } else if (burnSortColumn === "categoryKey") {
          valA = a.categoryKey.toLowerCase();
          valB = b.categoryKey.toLowerCase();
        }
        if (typeof valA === "number" && typeof valB === "number") {
          return burnSortOrder === "asc" ? valA - valB : valB - valA;
        }
        if (valA < valB) return burnSortOrder === "asc" ? -1 : 1;
        if (valA > valB) return burnSortOrder === "asc" ? 1 : -1;
        return 0;
      });
    }

    return list;
  }, [burnData, burnFilterChip, burnSearch, burnSortColumn, burnSortOrder, burnColumnFilters]);

  // Operational Burn KPI Metrics (Reactively derived from filtered categories)
  const operationalBurnKPIs = useMemo(() => {
    return {
      totalDueAmount: filteredBurnCategories.reduce((acc, c) => acc + c.totalDueAmount, 0),
      monthlyEstimate: filteredBurnCategories.reduce((acc, c) => acc + c.monthlyEstimate, 0),
      paidThisMonth: filteredBurnCategories.reduce((acc, c) => acc + c.paidThisMonth, 0),
      amountBilled: filteredBurnCategories.reduce((acc, c) => acc + c.amountBilled, 0),
      amountPaid: filteredBurnCategories.reduce((acc, c) => acc + c.amountPaid, 0),
    };
  }, [filteredBurnCategories]);

  // Operational Burn Category counts for pills
  const burnCounts = useMemo(() => {
    if (!burnData) return { all: 0, managed: 0, unmanaged: 0, inDebt: 0, settled: 0 };
    return {
      all: burnData.categories.length,
      managed: burnData.categories.filter((c) => c.isManaged).length,
      unmanaged: burnData.categories.filter((c) => !c.isManaged).length,
      inDebt: burnData.categories.filter((c) => c.totalDueAmount > 0).length,
      settled: burnData.categories.filter((c) => c.totalDueAmount === 0).length,
    };
  }, [burnData]);

  return (
    <AuthGate>
      <div className="space-y-6 pb-24">
        {/* Top Notifications */}
        {notice && (
          <div className="flex items-center justify-between rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 text-xs font-semibold text-emerald-800 animate-in fade-in">
            <span className="flex items-center gap-2">
              <CheckCircle2 size={16} className="text-emerald-600" />
              {notice}
            </span>
            <button type="button" onClick={() => setNotice("")} className="text-emerald-600 hover:text-emerald-800">
              <X size={14} />
            </button>
          </div>
        )}
        {error && (
          <div className="flex items-center justify-between rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs font-semibold text-rose-800 animate-in fade-in">
            <span className="flex items-center gap-2">
              <AlertTriangle size={16} className="text-rose-600" />
              {error}
            </span>
            <button type="button" onClick={() => setError("")} className="text-rose-600 hover:text-rose-800">
              <X size={14} />
            </button>
          </div>
        )}

        {/* PAGE HEADER */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight flex items-center gap-2.5">
              <CalendarClock className="text-blue-600" size={28} />
              Billing DashBoard
            </h1>
            <p className="mt-1 text-xs text-slate-500 max-w-2xl">
              Track recurring managed bills, monthly burn across all expense categories, and monthly cycle accruals.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                if (mainTab === "dashboard") void loadBills();
                else if (mainTab === "cycles") void loadCycles(cycleMonth, cycleYear);
              }}
              disabled={loading || cycleLoading}
              className={buttonSecondary + " text-xs py-2 px-3 shadow-2xs gap-1.5"}
            >
              <RefreshCw size={14} className={loading || cycleLoading ? "animate-spin" : ""} />
              <span>Refresh</span>
            </button>

            {canManage && (
              <button
                type="button"
                onClick={() => setCreateModalOpen(true)}
                className={buttonPrimary + " text-xs py-2 px-4 shadow-sm gap-1.5 font-bold"}
              >
                <Plus size={15} />
                <span>New Periodic Bill</span>
              </button>
            )}
          </div>
        </div>

        {/* ─── MAIN TABS: DASHBOARD VS BURN VS MONTHLY CYCLES ───────────────── */}
        <div className="flex items-center gap-2 border-b border-slate-200 pb-1 overflow-x-auto">
          <button
            type="button"
            onClick={() => setMainTab("dashboard")}
            className={`flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs sm:text-sm font-bold transition ${
              mainTab === "dashboard"
                ? "bg-blue-700 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <Building size={16} />
            <span>Dashboard (Managed Bills)</span>
          </button>

          <button
            type="button"
            onClick={() => setMainTab("cycles")}
            className={`flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs sm:text-sm font-bold transition ${
              mainTab === "cycles"
                ? "bg-blue-700 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <FileCheck size={16} />
            <span>Monthly Cycle Entry</span>
          </button>

          <Link
            href="/finance/cash-flow"
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs sm:text-sm font-bold text-slate-600 hover:bg-slate-50 hover:text-blue-600 transition shadow-2xs ml-auto"
          >
            <TrendingUp size={15} />
            <span>Operational Burn & Cash Flow →</span>
          </Link>
        </div>

        {/* =========================================================================
            TAB 1: MANAGED BILLS DASHBOARD
            ========================================================================= */}
        {mainTab === "dashboard" && (
          <div className="space-y-6">
            {/* TOP DYNAMIC METRICS BANNER (Present in Dashboard Tab Only) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
              {/* 1. Net Due Balance */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-2xs transition hover:shadow-xs col-span-2 sm:col-span-1">
                <div className="flex items-center justify-between text-slate-400">
                  <span className="text-[11px] font-bold uppercase tracking-wider">Total Net Due</span>
                  <Coins size={16} className={dynamicMetrics.totalDue > 0 ? "text-rose-600" : "text-emerald-600"} />
                </div>
                <p className={`mt-1.5 text-xl sm:text-2xl font-black truncate ${
                  dynamicMetrics.totalDue > 0 ? "text-rose-600" : dynamicMetrics.totalDue < 0 ? "text-amber-600" : "text-emerald-600"
                }`}>
                  {formatCurrency(dynamicMetrics.totalDue)}
                </p>
                <span className="mt-1 block text-[10px] font-medium text-slate-400">
                  {dynamicMetrics.totalDue > 0 ? "Outstanding balance" : dynamicMetrics.totalDue < 0 ? "Advance balance" : "Fully settled"}
                </span>
              </div>

              {/* 2. Monthly Run Rate */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-2xs transition hover:shadow-xs">
                <div className="flex items-center justify-between text-slate-400">
                  <span className="text-[11px] font-bold uppercase tracking-wider">Monthly Run Rate</span>
                  <TrendingUp size={16} className="text-blue-600" />
                </div>
                <p className="mt-1.5 text-xl sm:text-2xl font-black text-slate-900 truncate">
                  {formatCurrency(dynamicMetrics.monthlyRunRate)}
                </p>
                <span className="mt-1 block text-[10px] font-medium text-slate-400">
                  Across {dynamicMetrics.activeCount} active bill(s)
                </span>
              </div>

              {/* 3. Total Accrued */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-2xs transition hover:shadow-xs">
                <div className="flex items-center justify-between text-slate-400">
                  <span className="text-[11px] font-bold uppercase tracking-wider">Total Accrued</span>
                  <FileText size={16} className="text-indigo-600" />
                </div>
                <p className="mt-1.5 text-xl sm:text-2xl font-black text-slate-800 truncate">
                  {formatCurrency(dynamicMetrics.totalBilled)}
                </p>
                <span className="mt-1 block text-[10px] font-medium text-slate-400">
                  Historical cycles billed
                </span>
              </div>

              {/* 4. Total Paid (Derived) */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-2xs transition hover:shadow-xs">
                <div className="flex items-center justify-between text-slate-400">
                  <span className="text-[11px] font-bold uppercase tracking-wider">Total Paid</span>
                  <Receipt size={16} className="text-emerald-600" />
                </div>
                <p className="mt-1.5 text-xl sm:text-2xl font-black text-emerald-700 truncate">
                  {formatCurrency(dynamicMetrics.totalPaid)}
                </p>
                <span className="mt-1 block text-[10px] font-medium text-emerald-600">
                  Derived from expenses
                </span>
              </div>

              {/* 5. Paid This Month */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-2xs transition hover:shadow-xs">
                <div className="flex items-center justify-between text-slate-400">
                  <span className="text-[11px] font-bold uppercase tracking-wider">Paid This Month</span>
                  <Clock size={16} className="text-teal-600" />
                </div>
                <p className="mt-1.5 text-xl sm:text-2xl font-black text-teal-700 truncate">
                  {formatCurrency(dynamicMetrics.paidThisMonth)}
                </p>
                <span className="mt-1 block text-[10px] font-medium text-slate-400">
                  Current calendar month
                </span>
              </div>

              {/* 6. Security Deposit */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-2xs transition hover:shadow-xs">
                <div className="flex items-center justify-between text-slate-400">
                  <span className="text-[11px] font-bold uppercase tracking-wider">Security Deposit</span>
                  <Wallet size={16} className="text-amber-600" />
                </div>
                <p className="mt-1.5 text-xl sm:text-2xl font-black text-amber-700 truncate">
                  {formatCurrency(dynamicMetrics.totalSecurity)}
                </p>
                <span className="mt-1 block text-[10px] font-medium text-slate-400">
                  Deposits held with landlords
                </span>
              </div>

              {/* 7. Active vs Total */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-2xs transition hover:shadow-xs">
                <div className="flex items-center justify-between text-slate-400">
                  <span className="text-[11px] font-bold uppercase tracking-wider">Status Ratio</span>
                  <Building size={16} className="text-purple-600" />
                </div>
                <p className="mt-1.5 text-xl sm:text-2xl font-black text-purple-700 truncate">
                  {dynamicMetrics.activeCount} <span className="text-xs font-semibold text-slate-400">/ {dynamicMetrics.count}</span>
                </p>
                <span className="mt-1 block text-[10px] font-medium text-slate-400">
                  {dynamicMetrics.discontinuedCount} discontinued
                </span>
              </div>
            </div>

            {/* Quick Filter Chips & Search Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { key: "ALL", label: "All Statuses" },
                  { key: "ACTIVE", label: "🟢 Active Only" },
                  { key: "DISCONTINUED", label: "⚪ Discontinued" },
                  { key: "DUE_GT_ZERO", label: "🔴 Due Balance (> ₹0)" },
                  { key: "ADVANCE_PAID", label: "🟢 Advance (-ve Due)" },
                ].map((chip) => {
                  const isSelected = quickStatusChip === chip.key;
                  return (
                    <button
                      key={chip.key}
                      type="button"
                      onClick={() => setQuickStatusChip(chip.key)}
                      className={`rounded-xl px-2.5 py-1 text-xs font-semibold transition border ${
                        isSelected
                          ? "border-blue-600 bg-blue-600 text-white shadow-2xs"
                          : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
                      }`}
                    >
                      {chip.label}
                    </button>
                  );
                })}
                {/* Clear Column Filters Button */}
                {hasActiveColumnFilters && (
                  <button
                    type="button"
                    onClick={() => setColumnFilters({})}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition cursor-pointer"
                  >
                    <X size={12} />
                    <span>Reset Column Filters</span>
                  </button>
                )}
              </div>

              <div className="relative min-w-[240px] sm:w-72">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search managed bill, landlord, location..."
                  className={inputClass + " pl-8.5 py-1.5 text-xs shadow-2xs"}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            </div>

            {/* Popover Click-outside Backdrop */}
            {activeFilterPopover && (
              <div
                className="fixed inset-0 z-20 cursor-default"
                onClick={() => setActiveFilterPopover(null)}
              />
            )}

            {/* TABLE CONTAINER */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/90 text-slate-600 font-bold uppercase tracking-wider text-[11px] border-b border-slate-200 select-none">
                    <tr>
                      {/* Checkbox Column */}
                      <th className="w-10 px-3.5 py-3.5 text-center">
                        <input
                          type="checkbox"
                          checked={selectedIds.size === filteredAndSortedBills.length && filteredAndSortedBills.length > 0}
                          onChange={toggleSelectAll}
                          className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                      </th>

                      {/* 1. Bill # & Name */}
                      <th className="px-3 py-3.5 whitespace-nowrap">
                        <div className="flex items-center justify-between gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSortToggle("name")}
                            className="group inline-flex items-center gap-1.5 hover:text-blue-600 text-slate-700 cursor-pointer"
                            title="Sort by Bill Name"
                          >
                            {renderSortIcon("name", sortColumn, sortOrder)}
                            <span>Bill # & Name</span>
                          </button>
                          <div className="relative">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveFilterPopover(activeFilterPopover === "name" ? null : "name");
                              }}
                              className={`rounded-md p-1 transition cursor-pointer ${
                                columnFilters.name ? "bg-blue-100 text-blue-700 font-bold" : "text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
                              }`}
                              title="Filter by Bill Name / Number"
                            >
                              <Filter size={12} className={columnFilters.name ? "fill-blue-700" : ""} />
                            </button>
                            {activeFilterPopover === "name" && (
                              <TextSearchColumnFilterPopover
                                title="Filter Bill Name / #"
                                currentValue={columnFilters.name}
                                onApply={(val) => setColumnFilters((prev) => ({ ...prev, name: val }))}
                                onClose={() => setActiveFilterPopover(null)}
                                align="left"
                              />
                            )}
                          </div>
                        </div>
                      </th>

                      {/* 2. Landlord / Payee */}
                      <th className="px-3 py-3.5 whitespace-nowrap">
                        <div className="flex items-center justify-between gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSortToggle("vendorPayee")}
                            className="group inline-flex items-center gap-1.5 hover:text-blue-600 text-slate-700 cursor-pointer"
                            title="Sort by Landlord / Payee"
                          >
                            {renderSortIcon("vendorPayee", sortColumn, sortOrder)}
                            <span>Landlord / Payee</span>
                          </button>
                          <div className="relative">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveFilterPopover(activeFilterPopover === "vendorPayees" ? null : "vendorPayees");
                              }}
                              className={`rounded-md p-1 transition cursor-pointer ${
                                columnFilters.vendorPayees?.length ? "bg-blue-100 text-blue-700 font-bold" : "text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
                              }`}
                              title="Filter by Landlord"
                            >
                              <Filter size={12} className={columnFilters.vendorPayees?.length ? "fill-blue-700" : ""} />
                            </button>
                            {activeFilterPopover === "vendorPayees" && (
                              <MultiSelectColumnFilterPopover
                                title="Filter Landlords"
                                options={distinctPayees}
                                selected={columnFilters.vendorPayees}
                                onApply={(vals) => setColumnFilters((prev) => ({ ...prev, vendorPayees: vals }))}
                                onClose={() => setActiveFilterPopover(null)}
                                align="left"
                              />
                            )}
                          </div>
                        </div>
                      </th>

                      {/* 3. Location */}
                      <th className="px-3 py-3.5 whitespace-nowrap">
                        <div className="flex items-center justify-between gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSortToggle("location")}
                            className="group inline-flex items-center gap-1.5 hover:text-blue-600 text-slate-700 cursor-pointer"
                            title="Sort by Location"
                          >
                            {renderSortIcon("location", sortColumn, sortOrder)}
                            <span>Location</span>
                          </button>
                          <div className="relative">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveFilterPopover(activeFilterPopover === "locations" ? null : "locations");
                              }}
                              className={`rounded-md p-1 transition cursor-pointer ${
                                columnFilters.locations?.length ? "bg-blue-100 text-blue-700 font-bold" : "text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
                              }`}
                              title="Filter by Location"
                            >
                              <Filter size={12} className={columnFilters.locations?.length ? "fill-blue-700" : ""} />
                            </button>
                            {activeFilterPopover === "locations" && (
                              <MultiSelectColumnFilterPopover
                                title="Filter Locations"
                                options={distinctLocations}
                                selected={columnFilters.locations}
                                onApply={(vals) => setColumnFilters((prev) => ({ ...prev, locations: vals }))}
                                onClose={() => setActiveFilterPopover(null)}
                                align="left"
                              />
                            )}
                          </div>
                        </div>
                      </th>

                      {/* 4. Monthly Rate */}
                      <th className="px-3 py-3.5 whitespace-nowrap text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSortToggle("monthlyAmount")}
                            className="group inline-flex items-center gap-1.5 hover:text-blue-600 text-slate-700 cursor-pointer"
                            title="Sort by Monthly Rate"
                          >
                            {renderSortIcon("monthlyAmount", sortColumn, sortOrder)}
                            <span>Monthly Rate</span>
                          </button>
                          <div className="relative">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveFilterPopover(activeFilterPopover === "monthlyAmount" ? null : "monthlyAmount");
                              }}
                              className={`rounded-md p-1 transition cursor-pointer ${
                                columnFilters.monthlyAmount?.operator ? "bg-blue-100 text-blue-700 font-bold" : "text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
                              }`}
                              title="Filter Monthly Rate"
                            >
                              <Filter size={12} className={columnFilters.monthlyAmount?.operator ? "fill-blue-700" : ""} />
                            </button>
                            {activeFilterPopover === "monthlyAmount" && (
                              <NumericColumnFilterPopover
                                title="Filter Monthly Rate"
                                currentFilter={columnFilters.monthlyAmount}
                                presets={[
                                  { label: "> 0", filter: { operator: ">", val1: 0 } },
                                  { label: "≥ ₹15k", filter: { operator: ">=", val1: 15000 } },
                                  { label: "≥ ₹20k", filter: { operator: ">=", val1: 20000 } },
                                ]}
                                onApply={(f) => setColumnFilters((prev) => ({ ...prev, monthlyAmount: f }))}
                                onClose={() => setActiveFilterPopover(null)}
                                align="right"
                              />
                            )}
                          </div>
                        </div>
                      </th>

                      {/* 5. Total Billed */}
                      <th className="px-3 py-3.5 whitespace-nowrap text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSortToggle("totalBilled")}
                            className="group inline-flex items-center gap-1.5 hover:text-blue-600 text-slate-700 cursor-pointer"
                            title="Sort by Total Billed"
                          >
                            {renderSortIcon("totalBilled", sortColumn, sortOrder)}
                            <span>Total Billed</span>
                          </button>
                          <div className="relative">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveFilterPopover(activeFilterPopover === "totalBilled" ? null : "totalBilled");
                              }}
                              className={`rounded-md p-1 transition cursor-pointer ${
                                columnFilters.totalBilled?.operator ? "bg-blue-100 text-blue-700 font-bold" : "text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
                              }`}
                              title="Filter Total Billed"
                            >
                              <Filter size={12} className={columnFilters.totalBilled?.operator ? "fill-blue-700" : ""} />
                            </button>
                            {activeFilterPopover === "totalBilled" && (
                              <NumericColumnFilterPopover
                                title="Filter Total Billed"
                                currentFilter={columnFilters.totalBilled}
                                presets={[
                                  { label: "> 0", filter: { operator: ">", val1: 0 } },
                                  { label: "≥ ₹1L", filter: { operator: ">=", val1: 100000 } },
                                  { label: "≥ ₹5L", filter: { operator: ">=", val1: 500000 } },
                                ]}
                                onApply={(f) => setColumnFilters((prev) => ({ ...prev, totalBilled: f }))}
                                onClose={() => setActiveFilterPopover(null)}
                                align="right"
                              />
                            )}
                          </div>
                        </div>
                      </th>

                      {/* 6. Total Paid */}
                      <th className="px-3 py-3.5 whitespace-nowrap text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSortToggle("totalPaid")}
                            className="group inline-flex items-center gap-1.5 hover:text-blue-600 text-slate-700 cursor-pointer"
                            title="Sort by Total Paid"
                          >
                            {renderSortIcon("totalPaid", sortColumn, sortOrder)}
                            <span>Total Paid</span>
                          </button>
                          <div className="relative">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveFilterPopover(activeFilterPopover === "totalPaid" ? null : "totalPaid");
                              }}
                              className={`rounded-md p-1 transition cursor-pointer ${
                                columnFilters.totalPaid?.operator ? "bg-blue-100 text-blue-700 font-bold" : "text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
                              }`}
                              title="Filter Total Paid"
                            >
                              <Filter size={12} className={columnFilters.totalPaid?.operator ? "fill-blue-700" : ""} />
                            </button>
                            {activeFilterPopover === "totalPaid" && (
                              <NumericColumnFilterPopover
                                title="Filter Total Paid"
                                currentFilter={columnFilters.totalPaid}
                                presets={[
                                  { label: "> 0", filter: { operator: ">", val1: 0 } },
                                  { label: "≥ ₹1L", filter: { operator: ">=", val1: 100000 } },
                                  { label: "≥ ₹5L", filter: { operator: ">=", val1: 500000 } },
                                ]}
                                onApply={(f) => setColumnFilters((prev) => ({ ...prev, totalPaid: f }))}
                                onClose={() => setActiveFilterPopover(null)}
                                align="right"
                              />
                            )}
                          </div>
                        </div>
                      </th>

                      {/* 7. Due Balance */}
                      <th className="px-3 py-3.5 whitespace-nowrap text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSortToggle("dueAmount")}
                            className="group inline-flex items-center gap-1.5 hover:text-blue-600 text-slate-700 cursor-pointer"
                            title="Sort by Due Balance"
                          >
                            {renderSortIcon("dueAmount", sortColumn, sortOrder)}
                            <span>Due Balance</span>
                          </button>
                          <div className="relative">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveFilterPopover(activeFilterPopover === "dueAmount" ? null : "dueAmount");
                              }}
                              className={`rounded-md p-1 transition cursor-pointer ${
                                columnFilters.dueAmount?.operator ? "bg-blue-100 text-blue-700 font-bold" : "text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
                              }`}
                              title="Filter Due Balance"
                            >
                              <Filter size={12} className={columnFilters.dueAmount?.operator ? "fill-blue-700" : ""} />
                            </button>
                            {activeFilterPopover === "dueAmount" && (
                              <NumericColumnFilterPopover
                                title="Filter Due Balance"
                                currentFilter={columnFilters.dueAmount}
                                presets={[
                                  { label: "🔴 Due (> ₹0)", filter: { operator: ">", val1: 0 } },
                                  { label: "🟢 Adv (< ₹0)", filter: { operator: "<", val1: 0 } },
                                  { label: "Settled (= 0)", filter: { operator: "=", val1: 0 } },
                                ]}
                                onApply={(f) => setColumnFilters((prev) => ({ ...prev, dueAmount: f }))}
                                onClose={() => setActiveFilterPopover(null)}
                                align="right"
                              />
                            )}
                          </div>
                        </div>
                      </th>

                      {/* 8. Security Deposit */}
                      <th className="px-3 py-3.5 whitespace-nowrap text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSortToggle("securityDeposit")}
                            className="group inline-flex items-center gap-1.5 hover:text-blue-600 text-slate-700 cursor-pointer"
                            title="Sort by Security Deposit"
                          >
                            {renderSortIcon("securityDeposit", sortColumn, sortOrder)}
                            <span>Security</span>
                          </button>
                          <div className="relative">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveFilterPopover(activeFilterPopover === "securityDeposit" ? null : "securityDeposit");
                              }}
                              className={`rounded-md p-1 transition cursor-pointer ${
                                columnFilters.securityDeposit?.operator ? "bg-blue-100 text-blue-700 font-bold" : "text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
                              }`}
                              title="Filter Security Deposit"
                            >
                              <Filter size={12} className={columnFilters.securityDeposit?.operator ? "fill-blue-700" : ""} />
                            </button>
                            {activeFilterPopover === "securityDeposit" && (
                              <NumericColumnFilterPopover
                                title="Filter Security Deposit"
                                currentFilter={columnFilters.securityDeposit}
                                presets={[
                                  { label: "Has Deposit (> 0)", filter: { operator: ">", val1: 0 } },
                                  { label: "No Deposit (= 0)", filter: { operator: "=", val1: 0 } },
                                ]}
                                onApply={(f) => setColumnFilters((prev) => ({ ...prev, securityDeposit: f }))}
                                onClose={() => setActiveFilterPopover(null)}
                                align="right"
                              />
                            )}
                          </div>
                        </div>
                      </th>

                      {/* 9. Status */}
                      <th className="px-3 py-3.5 whitespace-nowrap text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSortToggle("status")}
                            className="group inline-flex items-center gap-1.5 hover:text-blue-600 text-slate-700 mx-auto cursor-pointer"
                            title="Sort by Status"
                          >
                            {renderSortIcon("status", sortColumn, sortOrder)}
                            <span>Status</span>
                          </button>
                          <div className="relative">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveFilterPopover(activeFilterPopover === "statuses" ? null : "statuses");
                              }}
                              className={`rounded-md p-1 transition cursor-pointer ${
                                columnFilters.statuses?.length ? "bg-blue-100 text-blue-700 font-bold" : "text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
                              }`}
                              title="Filter by Status"
                            >
                              <Filter size={12} className={columnFilters.statuses?.length ? "fill-blue-700" : ""} />
                            </button>
                            {activeFilterPopover === "statuses" && (
                              <MultiSelectColumnFilterPopover
                                title="Filter Statuses"
                                options={["ACTIVE", "DISCONTINUED"]}
                                selected={columnFilters.statuses}
                                onApply={(vals) => setColumnFilters((prev) => ({ ...prev, statuses: vals }))}
                                onClose={() => setActiveFilterPopover(null)}
                                align="right"
                              />
                            )}
                          </div>
                        </div>
                      </th>

                      {/* Action Column */}
                      <th className="px-3.5 py-3.5 text-right whitespace-nowrap">
                        Action
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                    {loading ? (
                      <tr>
                        <td colSpan={11} className="py-12 text-center text-slate-400">
                          <RefreshCw size={24} className="mx-auto mb-2 animate-spin text-blue-600" />
                          Loading periodic bills ledger...
                        </td>
                      </tr>
                    ) : filteredAndSortedBills.length === 0 ? (
                      <tr>
                        <td colSpan={11} className="py-12 text-center text-slate-400">
                          <CalendarClock size={32} className="mx-auto mb-2 text-slate-300" />
                          <p className="font-semibold text-slate-600">No managed bills found.</p>
                        </td>
                      </tr>
                    ) : (
                      filteredAndSortedBills.map((bill) => {
                        const isSelected = selectedIds.has(bill.id);
                        const isDuePositive = bill.dueAmount > 0;
                        const isAdvance = bill.dueAmount < 0;

                        return (
                          <tr
                            key={bill.id}
                            onClick={() => setSelectedBillId(bill.id)}
                            className={`transition cursor-pointer hover:bg-slate-50/80 ${
                              isSelected ? "bg-blue-50/40" : ""
                            }`}
                          >
                            <td
                              className="px-3.5 py-3 text-center whitespace-nowrap"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleSelectOne(bill.id)}
                                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                              />
                            </td>

                            <td className="px-3 py-3">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-[11px] font-bold text-slate-400">
                                  #{bill.billNumber}
                                </span>
                                <span className="font-bold text-slate-900 hover:text-blue-600 transition">
                                  {bill.name}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <span className="rounded bg-slate-100 px-1.5 py-0.2 text-[10px] font-bold text-slate-600">
                                  {bill.categoryKey}
                                </span>
                                <span className="text-[10px] text-slate-400">
                                  · Day {bill.billingDay} of month
                                </span>
                              </div>
                            </td>

                            <td className="px-3 py-3 whitespace-nowrap">
                              <span className="font-semibold text-slate-800 block">
                                {bill.vendorPayee || <span className="italic text-slate-400">Not specified</span>}
                              </span>
                            </td>

                            <td className="px-3 py-3 whitespace-nowrap text-slate-600">
                              {bill.location ? (
                                <span className="inline-flex items-center gap-1">
                                  <MapPin size={12} className="text-slate-400" />
                                  {bill.location}
                                </span>
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </td>

                            <td className="px-3 py-3 text-right whitespace-nowrap font-bold text-slate-900">
                              {formatCurrency(bill.monthlyAmount)}
                            </td>

                            <td className="px-3 py-3 text-right whitespace-nowrap text-slate-800">
                              <span className="font-semibold">{formatCurrency(bill.totalBilled)}</span>
                              <span className="block text-[10px] text-slate-400">{bill.recordsCount} cycle records</span>
                            </td>

                            <td className="px-3 py-3 text-right whitespace-nowrap text-emerald-700">
                              <span className="font-bold">{formatCurrency(bill.totalPaid)}</span>
                              <span className="block text-[10px] text-emerald-600 font-semibold">{bill.paymentsCount} payments</span>
                            </td>

                            <td className="px-3 py-3 text-right whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold ${
                                  isDuePositive
                                    ? "bg-rose-50 text-rose-700 ring-1 ring-rose-600/20"
                                    : isAdvance
                                    ? "bg-amber-50 text-amber-700 ring-1 ring-amber-600/20"
                                    : "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20"
                                }`}
                              >
                                {formatCurrency(bill.dueAmount)}
                                {isAdvance && " (Adv)"}
                              </span>
                            </td>

                            <td className="px-3 py-3 text-right whitespace-nowrap text-slate-700 font-medium">
                              {bill.securityDeposit > 0 ? formatCurrency(bill.securityDeposit) : "—"}
                            </td>

                            <td className="px-3 py-3 text-center whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                                  bill.status === "ACTIVE"
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    bill.status === "ACTIVE" ? "bg-emerald-600" : "bg-slate-400"
                                  }`}
                                />
                                {bill.status}
                              </span>
                            </td>

                            <td
                              className="px-3.5 py-3 text-right whitespace-nowrap"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setSelectedBillId(bill.id)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-blue-600 transition shadow-2xs"
                                >
                                  <Eye size={13} />
                                  <span>Drill-down</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-500 font-medium">
                <span>Showing {filteredAndSortedBills.length} managed periodic bills</span>
                <span className="text-[11px] text-slate-400">⚡ Double-click or tap any row to view ledger and accruals</span>
              </div>
            </div>
          </div>
        )}

        {/* =========================================================================
            TAB 3: MONTHLY CYCLE ENTRY (PAYROLL ENTRY STYLE)
            ========================================================================= */}
        {mainTab === "cycles" && (
          <div className="space-y-6">
            {/* Cycle Control Bar (Month/Year Picker & Quick Filters) */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Billing Period:</span>

                <select
                  value={cycleMonth}
                  onChange={(e) => setCycleMonth(Number(e.target.value))}
                  className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 outline-none hover:bg-slate-100 transition cursor-pointer"
                >
                  {MONTH_NAMES.map((name, idx) => (
                    <option key={name} value={idx + 1}>
                      {name}
                    </option>
                  ))}
                </select>

                <select
                  value={cycleYear}
                  onChange={(e) => setCycleYear(Number(e.target.value))}
                  className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 outline-none hover:bg-slate-100 transition cursor-pointer"
                >
                  {[2024, 2025, 2026, 2027].map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => {
                    const now = new Date();
                    setCycleMonth(now.getMonth() + 1);
                    setCycleYear(now.getFullYear());
                  }}
                  className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50 transition"
                >
                  Current Month
                </button>

                {/* Filter Pills */}
                <div className="flex items-center gap-1.5 border-l border-slate-200 pl-3">
                  <button
                    type="button"
                    onClick={() => setCycleStatusFilter("ALL")}
                    className={`rounded-xl px-2.5 py-1 text-xs font-semibold transition ${
                      cycleStatusFilter === "ALL"
                        ? "bg-slate-900 text-white shadow-2xs"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    All Active ({cycleData?.totalActive || 0})
                  </button>

                  <button
                    type="button"
                    onClick={() => setCycleStatusFilter("MISSING")}
                    className={`flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-bold transition ${
                      cycleStatusFilter === "MISSING"
                        ? "bg-amber-500 text-white shadow-sm"
                        : "bg-amber-50 text-amber-900 border border-amber-300 hover:bg-amber-100"
                    }`}
                  >
                    <AlertCircle size={12} className={cycleStatusFilter === "MISSING" ? "text-white" : "text-amber-600"} />
                    <span>No Record ({cycleData?.missingCount || 0})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCycleStatusFilter("ADDED")}
                    className={`flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-semibold transition ${
                      cycleStatusFilter === "ADDED"
                        ? "bg-emerald-600 text-white shadow-sm"
                        : "bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100"
                    }`}
                  >
                    <CheckCircle2 size={12} className={cycleStatusFilter === "ADDED" ? "text-white" : "text-emerald-600"} />
                    <span>Already Added ({cycleData?.alreadyAddedCount || 0})</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={cycleSearch}
                    onChange={(e) => setCycleSearch(e.target.value)}
                    placeholder="Filter bill name..."
                    className="rounded-xl border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs outline-none"
                  />
                </div>

                {canManage && (
                  <button
                    type="button"
                    onClick={handleBatchCommitCycles}
                    disabled={batchCommitting || !cycleData || cycleData.missingCount === 0}
                    className={buttonPrimary + " text-xs py-1.5 px-3 font-bold whitespace-nowrap shrink-0 gap-1.5"}
                    title="Automatically add bill records for all missing active bills"
                  >
                    <CheckCircle2 size={14} />
                    <span>{batchCommitting ? "Committing..." : "Batch Add Missing"}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Cycles Entry Table */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3">Periodic Bill</th>
                      <th className="px-3 py-3">Landlord / Payee</th>
                      <th className="px-3 py-3">Billing Day</th>
                      <th className="px-3 py-3 text-right">Base Monthly Rate</th>
                      <th className="px-3 py-3 text-right">Cycle Record Amount</th>
                      <th className="px-3 py-3">Remarks / Cycle Details</th>
                      <th className="px-3 py-3 text-center">Status</th>
                      <th className="px-4 py-3 text-center">Action</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                    {cycleLoading ? (
                      <tr>
                        <td colSpan={8} className="py-12 text-center text-slate-400">
                          <RefreshCw size={24} className="mx-auto mb-2 animate-spin text-blue-600" />
                          Checking cycle records for {MONTH_NAMES[cycleMonth - 1]} {cycleYear}...
                        </td>
                      </tr>
                    ) : filteredCycleItems.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-10 text-center text-slate-400">
                          No bills matching filter for {MONTH_NAMES[cycleMonth - 1]} {cycleYear}.
                        </td>
                      </tr>
                    ) : (
                      filteredCycleItems.map((item) => (
                        <tr
                          key={item.billId}
                          className={`transition ${
                            !item.hasRecord
                              ? "bg-amber-50/20 hover:bg-amber-50/40 border-l-4 border-l-amber-500"
                              : "hover:bg-slate-50/60 border-l-4 border-l-transparent"
                          }`}
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-slate-400 font-bold">#{item.billNumber}</span>
                              <span className="font-bold text-slate-900">{item.name}</span>
                            </div>
                            <span className="text-[10px] text-slate-400">{item.location || "General Office"}</span>
                          </td>

                          <td className="px-3 py-3 whitespace-nowrap">
                            <span className="font-semibold text-slate-800">
                              {item.vendorPayee || <span className="italic text-slate-400">Not specified</span>}
                            </span>
                          </td>

                          <td className="px-3 py-3 whitespace-nowrap text-slate-600">
                            Day {item.billingDay} of month
                          </td>

                          <td className="px-3 py-3 text-right font-bold text-slate-900 whitespace-nowrap">
                            {formatCurrency(item.monthlyAmount)}
                          </td>

                          <td className="px-3 py-3 text-right font-bold text-slate-900 whitespace-nowrap">
                            {item.record ? formatCurrency(item.record.amount) : formatCurrency(item.monthlyAmount)}
                          </td>

                          <td className="px-3 py-3 text-slate-600 max-w-xs truncate">
                            {item.record ? item.record.remarks || "Cycle recorded" : "Pending monthly record generation"}
                          </td>

                          <td className="px-3 py-3 text-center whitespace-nowrap">
                            {item.hasRecord ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-700 border border-emerald-200">
                                <CheckCircle2 size={12} className="text-emerald-600" />
                                <span>Already Added</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-bold text-amber-900 border border-amber-300 animate-pulse">
                                <AlertCircle size={12} className="text-amber-600" />
                                <span>Active Base • No Record</span>
                              </span>
                            )}
                          </td>

                          <td className="px-4 py-3 text-center whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1.5">
                              {item.hasRecord ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openCycleRecordModal(item)}
                                    className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-900 shadow-2xs transition cursor-pointer"
                                    title={`Update record for ${MONTH_NAMES[cycleMonth - 1]} ${cycleYear}`}
                                  >
                                    <Edit2 size={12} />
                                    <span>Update</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setSelectedBillId(item.billId)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-blue-600 shadow-2xs transition cursor-pointer"
                                    title="View full ledger & payments"
                                  >
                                    <Eye size={12} />
                                    <span>Ledger</span>
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openCycleRecordModal(item)}
                                    className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700 shadow-xs shadow-blue-500/20 transition cursor-pointer"
                                    title={`Add bill record for ${MONTH_NAMES[cycleMonth - 1]} ${cycleYear}`}
                                  >
                                    <Plus size={12} />
                                    <span>Add Record</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setSelectedBillId(item.billId)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-blue-600 shadow-2xs transition cursor-pointer"
                                    title="View full ledger & payments"
                                  >
                                    <Eye size={12} />
                                    <span>Ledger</span>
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
          </div>
        )}

        {/* =========================================================================
            CENTRAL POP-UP MODAL: RECORD DRILL-DOWN (5 SUB-TABS)
            ========================================================================= */}
        {selectedBillId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-6 animate-in fade-in">
            <div className="w-full max-w-4xl rounded-3xl bg-white shadow-2xl flex flex-col max-h-[92vh] overflow-hidden border border-slate-200 animate-in zoom-in-95">
              {/* Modal Header */}
              <div className="flex items-start justify-between border-b border-slate-200 px-6 py-4 bg-slate-50/70">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-sm font-bold text-sm">
                    #{selectedBillDetail?.billNumber || "—"}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-lg sm:text-xl font-black text-slate-900">
                        {selectedBillDetail?.name || "Loading..."}
                      </h2>
                      {selectedBillDetail && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            selectedBillDetail.status === "ACTIVE"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-slate-200 text-slate-700"
                          }`}
                        >
                          {selectedBillDetail.status}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                      <span className="font-semibold text-blue-600">{selectedBillDetail?.categoryKey}</span>
                      <span>·</span>
                      <span>{selectedBillDetail?.location || "General Office"}</span>
                      <span>·</span>
                      <span>Day {selectedBillDetail?.billingDay} of Month</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedBillId(null)}
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 transition"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Modal Sub-Tabs */}
              <div className="flex items-center border-b border-slate-200 px-6 bg-white overflow-x-auto">
                {[
                  { key: "overview", label: "Overview & Vitals", icon: FileText },
                  { key: "bills", label: `Bills & Accruals (${selectedBillDetail?.records?.length || 0})`, icon: Layers },
                  { key: "payments", label: `Payments Ledger (${selectedBillDetail?.expenses?.length || 0})`, icon: Receipt },
                  { key: "increments", label: "Rate History & Increments", icon: TrendingUp },
                  { key: "settings", label: "Settings & Status", icon: SlidersHorizontal },
                ].map((t) => {
                  const Icon = t.icon;
                  const isActive = detailTab === t.key;
                  return (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setDetailTab(t.key as any)}
                      className={`flex items-center gap-1.5 border-b-2 py-3 px-3.5 text-xs font-bold transition whitespace-nowrap ${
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

              {/* Modal Body Content */}
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {detailLoading ? (
                  <div className="py-20 text-center text-slate-400">
                    <RefreshCw size={28} className="mx-auto mb-2 animate-spin text-blue-600" />
                    Fetching bill details, accruals & live expense records...
                  </div>
                ) : selectedBillDetail ? (
                  <>
                    {/* TAB 1: OVERVIEW & VITALS */}
                    {detailTab === "overview" && (
                      <div className="space-y-6">
                        {/* 4 Financial Stat Cards */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 shadow-2xs">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">Total Billed</span>
                            <p className="mt-1 text-xl font-black text-slate-900">
                              {formatCurrency(selectedBillDetail.totalBilled)}
                            </p>
                            <span className="text-[10px] text-slate-400">Sum of bill records</span>
                          </div>

                          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-2xs">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 block">Total Paid (Derived)</span>
                            <p className="mt-1 text-xl font-black text-emerald-700">
                              {formatCurrency(selectedBillDetail.totalPaid)}
                            </p>
                            <span className="text-[10px] text-emerald-600 font-medium">From approved expenses</span>
                          </div>

                          <div className={`rounded-2xl border p-4 shadow-2xs ${
                            selectedBillDetail.dueAmount > 0
                              ? "border-rose-200 bg-rose-50/50"
                              : selectedBillDetail.dueAmount < 0
                              ? "border-amber-200 bg-amber-50/50"
                              : "border-slate-200 bg-slate-50/60"
                          }`}>
                            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">Net Due Balance</span>
                            <p className={`mt-1 text-xl font-black ${
                              selectedBillDetail.dueAmount > 0
                                ? "text-rose-600"
                                : selectedBillDetail.dueAmount < 0
                                ? "text-amber-600"
                                : "text-emerald-600"
                            }`}>
                              {formatCurrency(selectedBillDetail.dueAmount)}
                            </p>
                            <span className="text-[10px] text-slate-400">
                              {selectedBillDetail.dueAmount > 0 ? "Pending payment" : selectedBillDetail.dueAmount < 0 ? "Advance balance" : "Fully cleared"}
                            </span>
                          </div>

                          <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 shadow-2xs">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">Security Deposit</span>
                            <p className="mt-1 text-xl font-black text-amber-700">
                              {formatCurrency(selectedBillDetail.securityDeposit)}
                            </p>
                            <span className="text-[10px] text-slate-400">Refundable balance</span>
                          </div>
                        </div>

                        {/* Agreement & Landlord Details Card */}
                        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                          <div className="flex items-center justify-between border-b pb-2">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                              Bill Agreement & Landlord Details
                            </h3>

                            {canManage && (
                              <button
                                type="button"
                                onClick={() => setIsEditingDetails(!isEditingDetails)}
                                className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:text-blue-800"
                              >
                                <Edit3 size={13} />
                                <span>{isEditingDetails ? "Cancel Editing" : "Edit Agreement Details"}</span>
                              </button>
                            )}
                          </div>

                          {isEditingDetails ? (
                            <form onSubmit={handleSaveDetails} className="space-y-4 text-xs">
                              <div className="grid grid-cols-2 gap-3">
                                <div>
                                  <label className={labelClass}>Bill Name</label>
                                  <input
                                    type="text"
                                    required
                                    value={editDetailsForm.name}
                                    onChange={(e) => setEditDetailsForm((prev) => ({ ...prev, name: e.target.value }))}
                                    className={inputClass + " mt-1"}
                                  />
                                </div>
                                <div>
                                  <label className={labelClass}>Landlord / Payee Name</label>
                                  <input
                                    type="text"
                                    value={editDetailsForm.vendorPayee}
                                    onChange={(e) => setEditDetailsForm((prev) => ({ ...prev, vendorPayee: e.target.value }))}
                                    placeholder="Enter landlord/payee name..."
                                    className={inputClass + " mt-1 font-semibold text-slate-900"}
                                  />
                                </div>
                              </div>

                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                <div>
                                  <label className={labelClass}>Monthly Rate (₹)</label>
                                  <input
                                    type="number"
                                    min={0}
                                    value={editDetailsForm.monthlyAmount}
                                    onChange={(e) => setEditDetailsForm((prev) => ({ ...prev, monthlyAmount: e.target.value }))}
                                    className={inputClass + " mt-1"}
                                  />
                                </div>
                                <div>
                                  <label className={labelClass}>Billing Day of Month</label>
                                  <input
                                    type="number"
                                    min={1}
                                    max={31}
                                    value={editDetailsForm.billingDay}
                                    onChange={(e) => setEditDetailsForm((prev) => ({ ...prev, billingDay: e.target.value }))}
                                    className={inputClass + " mt-1"}
                                  />
                                </div>
                                <div>
                                  <label className={labelClass}>Security Deposit (₹)</label>
                                  <input
                                    type="number"
                                    min={0}
                                    value={editDetailsForm.securityDeposit}
                                    onChange={(e) => setEditDetailsForm((prev) => ({ ...prev, securityDeposit: e.target.value }))}
                                    className={inputClass + " mt-1"}
                                  />
                                </div>
                                <div>
                                  <label className={labelClass}>Location</label>
                                  <input
                                    type="text"
                                    value={editDetailsForm.location}
                                    onChange={(e) => setEditDetailsForm((prev) => ({ ...prev, location: e.target.value }))}
                                    className={inputClass + " mt-1"}
                                  />
                                </div>
                              </div>

                              <div>
                                <label className={labelClass}>Remarks / Notes</label>
                                <textarea
                                  rows={2}
                                  value={editDetailsForm.remarks}
                                  onChange={(e) => setEditDetailsForm((prev) => ({ ...prev, remarks: e.target.value }))}
                                  className={inputClass + " mt-1"}
                                />
                              </div>

                              <div className="flex items-center justify-end gap-2 pt-2 border-t">
                                <button
                                  type="button"
                                  onClick={() => setIsEditingDetails(false)}
                                  className={buttonSecondary + " text-xs py-1.5 px-3"}
                                >
                                  Cancel
                                </button>
                                <button
                                  type="submit"
                                  disabled={savingDetails}
                                  className={buttonPrimary + " text-xs py-1.5 px-4 font-bold flex items-center gap-1"}
                                >
                                  <Save size={13} />
                                  <span>{savingDetails ? "Saving..." : "Save Changes"}</span>
                                </button>
                              </div>
                            </form>
                          ) : (
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
                              <div>
                                <span className="text-slate-400 block font-medium">Monthly Rate</span>
                                <p className="font-bold text-slate-900 text-sm mt-0.5">
                                  {formatCurrency(selectedBillDetail.monthlyAmount)}
                                </p>
                              </div>

                              <div>
                                <span className="text-slate-400 block font-medium">Billing Day</span>
                                <p className="font-semibold text-slate-800 mt-0.5">
                                  Day {selectedBillDetail.billingDay} of each month
                                </p>
                              </div>

                              <div>
                                <span className="text-slate-400 block font-medium">Agreement Start Date</span>
                                <p className="font-semibold text-slate-800 mt-0.5">
                                  {selectedBillDetail.startDate ? displayDate(selectedBillDetail.startDate) : "—"}
                                </p>
                              </div>

                              <div>
                                <span className="text-slate-400 block font-medium">Landlord / Payee Name</span>
                                <p className="font-bold text-slate-900 mt-0.5">
                                  {selectedBillDetail.vendorPayee || <span className="italic text-slate-400">Not specified</span>}
                                </p>
                              </div>

                              <div>
                                <span className="text-slate-400 block font-medium">Facility Location</span>
                                <p className="font-semibold text-slate-800 mt-0.5">
                                  {selectedBillDetail.location || "General Office"}
                                </p>
                              </div>

                              <div>
                                <span className="text-slate-400 block font-medium">Discontinued Date</span>
                                <p className="font-semibold text-slate-800 mt-0.5">
                                  {selectedBillDetail.discontinuedDate ? displayDate(selectedBillDetail.discontinuedDate) : "Active Agreement"}
                                </p>
                              </div>

                              {selectedBillDetail.remarks && (
                                <div className="col-span-2 sm:col-span-3">
                                  <span className="text-slate-400 block font-medium">Agreement Remarks & Notes</span>
                                  <p className="mt-1 rounded-xl bg-slate-50 p-3 text-slate-700 leading-relaxed border border-slate-100">
                                    {selectedBillDetail.remarks}
                                  </p>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* TAB 2: BILLS & ACCRUALS LEDGER */}
                    {detailTab === "bills" && (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                              Chronological Accrual Ledger
                            </h3>
                            <p className="text-xs text-slate-400">Records of bill cycles, initial balances, and rate adjustments.</p>
                          </div>

                          {canManage && (
                            <button
                              type="button"
                              onClick={() => setAddRecordModalOpen(true)}
                              className="rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700 transition shadow-2xs flex items-center gap-1"
                            >
                              <Plus size={13} />
                              <span>+ Add Bill Record</span>
                            </button>
                          )}
                        </div>

                        <div className="overflow-hidden rounded-2xl border border-slate-200">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                              <tr>
                                <th className="px-3.5 py-3">Date</th>
                                <th className="px-3 py-3">Type</th>
                                <th className="px-3 py-3 text-right">Amount (₹)</th>
                                <th className="px-3 py-3">Remarks / Cycle Description</th>
                                <th className="px-3 py-3">Entry By</th>
                                {canManage && <th className="px-3 py-3 text-right">Action</th>}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-slate-700 font-medium">
                              {!selectedBillDetail.records || selectedBillDetail.records.length === 0 ? (
                                <tr>
                                  <td colSpan={6} className="py-8 text-center text-slate-400">
                                    No bill cycle records found.
                                  </td>
                                </tr>
                              ) : (
                                selectedBillDetail.records.map((rec) => (
                                  <tr key={rec.id} className="hover:bg-slate-50/60 transition">
                                    <td className="px-3.5 py-2.5 whitespace-nowrap font-bold text-slate-900">
                                      {displayDate(rec.date)}
                                    </td>
                                    <td className="px-3 py-2.5 whitespace-nowrap">
                                      <span
                                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                          rec.type === "INITIAL"
                                            ? "bg-blue-100 text-blue-800"
                                            : rec.type === "BILL"
                                            ? "bg-emerald-100 text-emerald-800"
                                            : rec.type === "INCREMENT"
                                            ? "bg-purple-100 text-purple-800"
                                            : rec.type === "DISCONTINUED"
                                            ? "bg-slate-200 text-slate-700"
                                            : "bg-amber-100 text-amber-800"
                                        }`}
                                      >
                                        {rec.type}
                                      </span>
                                    </td>
                                    <td className="px-3 py-2.5 text-right font-black whitespace-nowrap text-slate-900">
                                      {rec.amount > 0 ? formatCurrency(rec.amount) : "—"}
                                    </td>
                                    <td className="px-3 py-2.5 text-slate-600">
                                      {rec.remarks || "Regular cycle accrual"}
                                    </td>
                                    <td className="px-3 py-2.5 text-slate-400 text-[11px] whitespace-nowrap">
                                      {rec.entryBy || "System"}
                                    </td>
                                    {canManage && (
                                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                                        <button
                                          type="button"
                                          onClick={() => setDeleteRecordId(rec.id)}
                                          className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition"
                                          title="Delete record"
                                        >
                                          <Trash2 size={13} />
                                        </button>
                                      </td>
                                    )}
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {/* TAB 3: PAYMENTS LEDGER (VOUCHER ID & DERIVED EXPENSES) */}
                    {detailTab === "payments" && (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                              Approved Expense Disbursements
                            </h3>
                            <p className="text-xs text-slate-400">
                              Total paid to date: <strong className="text-emerald-700 font-bold">{formatCurrency(selectedBillDetail.totalPaid)}</strong> across {selectedBillDetail.expenses?.length || 0} transaction(s).
                            </p>
                          </div>

                          <Link
                            href="/finance/expenses"
                            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-blue-600 transition shadow-2xs flex items-center gap-1"
                          >
                            <ExternalLink size={13} />
                            <span>Open Expense Register</span>
                          </Link>
                        </div>

                        <div className="overflow-hidden rounded-2xl border border-slate-200">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                              <tr>
                                <th className="px-3.5 py-3">Date</th>
                                <th className="px-3 py-3">Voucher ID</th>
                                <th className="px-3 py-3">Particulars</th>
                                <th className="px-3 py-3">Paid By</th>
                                <th className="px-3 py-3">Recipient / Mode</th>
                                <th className="px-3 py-3 text-right">Amount (₹)</th>
                                <th className="px-3 py-3 text-center">Receipt</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-slate-700 font-medium">
                              {!selectedBillDetail.expenses || selectedBillDetail.expenses.length === 0 ? (
                                <tr>
                                  <td colSpan={7} className="py-8 text-center text-slate-400">
                                    No expense disbursements have been linked to this bill yet.
                                  </td>
                                </tr>
                              ) : (
                                selectedBillDetail.expenses.map((exp) => {
                                  const photoKey = exp.invoicePhotoKey || exp.productPhotoKey || exp.paymentReceiptKey;
                                  const voucherId = exp.id.slice(0, 8);
                                  return (
                                    <tr key={exp.id} className="hover:bg-slate-50/60 transition">
                                      <td className="px-3.5 py-2.5 whitespace-nowrap font-bold text-slate-900">
                                        {displayDate(exp.date)}
                                      </td>
                                      <td className="px-3 py-2.5 whitespace-nowrap">
                                        <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                                          {voucherId}
                                        </span>
                                      </td>
                                      <td className="px-3 py-2.5 max-w-[200px] truncate text-slate-800 font-semibold">
                                        {exp.particular}
                                      </td>
                                      <td className="px-3 py-2.5 whitespace-nowrap text-slate-600">
                                        {exp.paidByCompany ? "RCX Light Co." : exp.paidByEmployee?.name || "Staff"}
                                      </td>
                                      <td className="px-3 py-2.5 whitespace-nowrap text-slate-600">
                                        <span>{exp.recipientName || exp.recipientEmployee?.name || "—"}</span>
                                        <span className="block text-[10px] text-slate-400">{exp.paymentMode}</span>
                                      </td>
                                      <td className="px-3 py-2.5 text-right font-black whitespace-nowrap text-emerald-700">
                                        {formatCurrency(exp.amount)}
                                      </td>
                                      <td className="px-3 py-2.5 text-center whitespace-nowrap">
                                        {photoKey ? (
                                          <button
                                            type="button"
                                            onClick={() => setPreviewPhotoKey(photoKey.split(",")[0].trim())}
                                            className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700 hover:bg-blue-100 transition"
                                          >
                                            <Eye size={11} />
                                            <span>Photo</span>
                                          </button>
                                        ) : (
                                          <span className="text-slate-300 text-[11px]">—</span>
                                        )}
                                      </td>
                                    </tr>
                                  );
                                })
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {/* TAB 4: RATE INCREMENTS & REVISION HISTORY */}
                    {detailTab === "increments" && (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                              Rent & Rate Revision Timeline
                            </h3>
                            <p className="text-xs text-slate-400">
                              Current Monthly Rate: <strong className="text-slate-900 font-bold">{formatCurrency(selectedBillDetail.monthlyAmount)}</strong>
                            </p>
                          </div>

                          {canManage && (
                            <button
                              type="button"
                              onClick={() => setIncrementModalOpen(true)}
                              className="rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700 transition shadow-2xs flex items-center gap-1"
                            >
                              <Plus size={13} />
                              <span>+ Record Rate Increment</span>
                            </button>
                          )}
                        </div>

                        <div className="space-y-3">
                          {selectedBillDetail.records?.filter((r) => r.type === "INCREMENT").length === 0 ? (
                            <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-slate-400">
                              <TrendingUp size={28} className="mx-auto mb-2 text-slate-300" />
                              <p className="font-semibold text-slate-600">No rate increments recorded yet.</p>
                            </div>
                          ) : (
                            selectedBillDetail.records
                              ?.filter((r) => r.type === "INCREMENT")
                              .map((inc) => (
                                <div
                                  key={inc.id}
                                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs flex items-start justify-between gap-4"
                                >
                                  <div className="flex items-start gap-3">
                                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-100 text-purple-700 shrink-0 font-bold">
                                      <TrendingUp size={18} />
                                    </div>
                                    <div>
                                      <div className="flex items-center gap-2">
                                        <h4 className="text-xs font-bold text-slate-900">
                                          Rate Revision on {displayDate(inc.date)}
                                        </h4>
                                        <span className="rounded bg-purple-100 px-2 py-0.2 text-[10px] font-bold text-purple-800">
                                          INCREMENT
                                        </span>
                                      </div>
                                      <p className="text-xs text-slate-600 mt-1">{inc.remarks || "Periodic rent rate revision"}</p>
                                    </div>
                                  </div>

                                  {canManage && (
                                    <button
                                      type="button"
                                      onClick={() => setDeleteRecordId(inc.id)}
                                      className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition"
                                      title="Delete increment record"
                                    >
                                      <Trash2 size={13} />
                                    </button>
                                  )}
                                </div>
                              ))
                          )}
                        </div>
                      </div>
                    )}

                    {/* TAB 5: SETTINGS & STATUS */}
                    {detailTab === "settings" && (
                      <div className="space-y-6">
                        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 border-b pb-2">
                            Bill Settings & Status Management
                          </h3>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                            <div>
                              <span className="text-slate-400 block font-medium">Status</span>
                              <div className="mt-1 flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={!canManage}
                                  onClick={async () => {
                                    const nextStatus = selectedBillDetail.status === "ACTIVE" ? "DISCONTINUED" : "ACTIVE";
                                    try {
                                      await apiRequest(`/periodic-bills/${selectedBillDetail.id}`, {
                                        method: "PATCH",
                                        body: JSON.stringify({
                                          status: nextStatus,
                                          discontinuedDate: nextStatus === "DISCONTINUED" ? new Date().toISOString().slice(0, 10) : null,
                                        }),
                                      });
                                      setNotice(`Bill status changed to ${nextStatus}.`);
                                      await loadBillDetail(selectedBillDetail.id);
                                      await loadBills();
                                    } catch (err) {
                                      setError("Failed to update status.");
                                    }
                                  }}
                                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition shadow-2xs ${
                                    selectedBillDetail.status === "ACTIVE"
                                      ? "bg-rose-100 text-rose-800 hover:bg-rose-200"
                                      : "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                                  }`}
                                >
                                  {selectedBillDetail.status === "ACTIVE" ? "Click to Discontinue Bill" : "Click to Reactivate Bill"}
                                </button>
                              </div>
                            </div>

                            <div>
                              <span className="text-slate-400 block font-medium">Created On</span>
                              <p className="font-semibold text-slate-800 mt-1">
                                {selectedBillDetail.createdAt ? displayDate(selectedBillDetail.createdAt) : "—"}
                              </p>
                            </div>
                          </div>
                        </div>

                        {canManage && (
                          <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-5 space-y-2">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-rose-900">
                              Danger Zone: Delete Periodic Bill
                            </h4>
                            <p className="text-xs text-rose-700">
                              Deleting this periodic bill will archive the bill definition. Linked expense records will remain intact in Expense Register.
                            </p>
                            <button
                              type="button"
                              onClick={() => setDeleteBillConfirmOpen(true)}
                              className="mt-2 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-700 transition shadow-xs flex items-center gap-1.5"
                            >
                              <Trash2 size={14} />
                              <span>Delete This Periodic Bill</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                ) : null}
              </div>

              {/* Modal Footer */}
              <div className="border-t border-slate-200 px-6 py-3.5 bg-slate-50 flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  Bill ID: <code className="font-mono text-slate-700">{selectedBillDetail?.id}</code>
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedBillId(null)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition shadow-2xs"
                >
                  Close Drill-down
                </button>
              </div>
            </div>
          </div>
        )}

        {/* =========================================================================
            MONTHLY CYCLE RECORD MODAL (TAB 3 ADD / UPDATE)
            ========================================================================= */}
        {cycleModalItem && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in">
            <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4 animate-in zoom-in-95">
              <div className="flex items-center justify-between border-b pb-3">
                <div className="flex items-center gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
                    <CalendarClock size={20} />
                  </div>
                  <div>
                    <h2 className="text-base font-black text-slate-900">
                      {cycleModalItem.hasRecord ? "Update Cycle Bill Record" : "Add Monthly Bill Cycle"}
                    </h2>
                    <p className="text-xs text-slate-500">
                      #{cycleModalItem.billNumber} {cycleModalItem.name} for {MONTH_NAMES[cycleMonth - 1]} {cycleYear}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCycleModalItem(null)}
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 transition"
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleSaveCycleRecord} className="space-y-3.5 text-xs">
                <div>
                  <label className={labelClass}>Cycle Bill Amount (₹) *</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={cycleFormAmount}
                    onChange={(e) => setCycleFormAmount(e.target.value)}
                    className={inputClass + " mt-1 font-bold text-slate-900"}
                  />
                  <span className="text-[10px] text-slate-400 mt-1 block">
                    Base monthly agreement rate: {formatCurrency(cycleModalItem.monthlyAmount)}
                  </span>
                </div>

                <div>
                  <label className={labelClass}>Cycle Remarks / Description</label>
                  <textarea
                    rows={2}
                    value={cycleFormRemarks}
                    onChange={(e) => setCycleFormRemarks(e.target.value)}
                    className={inputClass + " mt-1"}
                  />
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-3 border-t">
                  <button
                    type="button"
                    onClick={() => setCycleModalItem(null)}
                    className={buttonSecondary + " text-xs py-2 px-3"}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingCycleRecord}
                    className={buttonPrimary + " text-xs py-2 px-4 font-bold"}
                  >
                    {savingCycleRecord ? "Saving..." : cycleModalItem.hasRecord ? "Update Record" : "Add Bill Record"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* =========================================================================
            CREATE PERIODIC BILL MODAL
            ========================================================================= */}
        {createModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in">
            <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4 animate-in zoom-in-95">
              <div className="flex items-center justify-between border-b pb-3">
                <div className="flex items-center gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
                    <CalendarClock size={20} />
                  </div>
                  <div>
                    <h2 className="text-base font-black text-slate-900">New Managed Periodic Bill</h2>
                    <p className="text-xs text-slate-500">Set up recurring office rent or facility lease.</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 transition"
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleCreateBill} className="space-y-3.5 text-xs">
                <div>
                  <label className={labelClass}>Bill / Facility Name *</label>
                  <input
                    type="text"
                    required
                    value={newBillForm.name}
                    onChange={(e) => setNewBillForm((prev) => ({ ...prev, name: e.target.value }))}
                    placeholder="e.g. Chhapra Office Rent..."
                    className={inputClass + " mt-1"}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>Category *</label>
                    <select
                      value={newBillForm.categoryKey}
                      onChange={(e) => setNewBillForm((prev) => ({ ...prev, categoryKey: e.target.value }))}
                      className={inputClass + " mt-1 font-semibold"}
                    >
                      <option value="Rent">Rent</option>
                      <option value="Periodic Bills">Periodic Bills (General)</option>
                    </select>
                  </div>

                  <div>
                    <label className={labelClass}>Monthly Amount (₹) *</label>
                    <input
                      type="number"
                      required
                      min={0}
                      value={newBillForm.monthlyAmount}
                      onChange={(e) => setNewBillForm((prev) => ({ ...prev, monthlyAmount: e.target.value }))}
                      placeholder="e.g. 15000"
                      className={inputClass + " mt-1"}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>Billing Day of Month (1 - 31)</label>
                    <input
                      type="number"
                      min={1}
                      max={31}
                      value={newBillForm.billingDay}
                      onChange={(e) => setNewBillForm((prev) => ({ ...prev, billingDay: e.target.value }))}
                      className={inputClass + " mt-1"}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Security Deposit (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={newBillForm.securityDeposit}
                      onChange={(e) => setNewBillForm((prev) => ({ ...prev, securityDeposit: e.target.value }))}
                      placeholder="e.g. 100000"
                      className={inputClass + " mt-1"}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>Landlord / Payee Name</label>
                    <input
                      type="text"
                      value={newBillForm.vendorPayee}
                      onChange={(e) => setNewBillForm((prev) => ({ ...prev, vendorPayee: e.target.value }))}
                      placeholder="e.g. Landlord Name"
                      className={inputClass + " mt-1"}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Location</label>
                    <input
                      type="text"
                      value={newBillForm.location}
                      onChange={(e) => setNewBillForm((prev) => ({ ...prev, location: e.target.value }))}
                      placeholder="e.g. Delhi, Mumbai, Bihar"
                      className={inputClass + " mt-1"}
                    />
                  </div>
                </div>

                <div>
                  <label className={labelClass}>Agreement Start Date</label>
                  <input
                    type="date"
                    value={newBillForm.startDate}
                    onChange={(e) => setNewBillForm((prev) => ({ ...prev, startDate: e.target.value }))}
                    className={inputClass + " mt-1"}
                  />
                </div>

                <div>
                  <label className={labelClass}>Remarks / Description</label>
                  <textarea
                    rows={2}
                    value={newBillForm.remarks}
                    onChange={(e) => setNewBillForm((prev) => ({ ...prev, remarks: e.target.value }))}
                    className={inputClass + " mt-1"}
                  />
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-3 border-t">
                  <button
                    type="button"
                    onClick={() => setCreateModalOpen(false)}
                    className={buttonSecondary + " text-xs py-2 px-3"}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creating}
                    className={buttonPrimary + " text-xs py-2 px-4 font-bold"}
                  >
                    {creating ? "Creating..." : "Create Periodic Bill"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ADD BILL RECORD MODAL */}
        {addRecordModalOpen && selectedBillDetail && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in">
            <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4 animate-in zoom-in-95">
              <div className="flex items-center justify-between border-b pb-3">
                <div className="flex items-center gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
                    <Plus size={20} />
                  </div>
                  <div>
                    <h2 className="text-base font-black text-slate-900">Add Bill Accrual Record</h2>
                    <p className="text-xs text-slate-500">Record bill cycle for #{selectedBillDetail.billNumber} {selectedBillDetail.name}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAddRecordModalOpen(false)}
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 transition"
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleAddRecord} className="space-y-3.5 text-xs">
                <div>
                  <label className={labelClass}>Record Type *</label>
                  <select
                    value={newRecordForm.type}
                    onChange={(e) => setNewRecordForm((prev) => ({ ...prev, type: e.target.value as any }))}
                    className={inputClass + " mt-1 font-semibold"}
                  >
                    <option value="BILL">BILL (Monthly Cycle Charge)</option>
                    <option value="INITIAL">INITIAL (Starting Balance)</option>
                    <option value="ADJUSTMENT">ADJUSTMENT (Credit / Debit Correction)</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>Record Date *</label>
                    <input
                      type="date"
                      required
                      value={newRecordForm.recordDate}
                      onChange={(e) => setNewRecordForm((prev) => ({ ...prev, recordDate: e.target.value }))}
                      className={inputClass + " mt-1"}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Amount (₹) *</label>
                    <input
                      type="number"
                      required
                      min={0}
                      value={newRecordForm.amount}
                      onChange={(e) => setNewRecordForm((prev) => ({ ...prev, amount: e.target.value }))}
                      placeholder={String(selectedBillDetail.monthlyAmount || 0)}
                      className={inputClass + " mt-1"}
                    />
                  </div>
                </div>

                <div>
                  <label className={labelClass}>Remarks / Description</label>
                  <textarea
                    rows={2}
                    value={newRecordForm.remarks}
                    onChange={(e) => setNewRecordForm((prev) => ({ ...prev, remarks: e.target.value }))}
                    placeholder="e.g. Rent for November 2026..."
                    className={inputClass + " mt-1"}
                  />
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-3 border-t">
                  <button
                    type="button"
                    onClick={() => setAddRecordModalOpen(false)}
                    className={buttonSecondary + " text-xs py-2 px-3"}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingRecord}
                    className={buttonPrimary + " text-xs py-2 px-4 font-bold"}
                  >
                    {savingRecord ? "Saving..." : "Add Bill Record"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* RECORD INCREMENT MODAL */}
        {incrementModalOpen && selectedBillDetail && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in">
            <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4 animate-in zoom-in-95">
              <div className="flex items-center justify-between border-b pb-3">
                <div className="flex items-center gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-100 text-purple-700">
                    <TrendingUp size={20} />
                  </div>
                  <div>
                    <h2 className="text-base font-black text-slate-900">Record Rate Revision</h2>
                    <p className="text-xs text-slate-500">Current monthly rate: {formatCurrency(selectedBillDetail.monthlyAmount)}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIncrementModalOpen(false)}
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 transition"
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleRecordIncrement} className="space-y-3.5 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>Effective Date *</label>
                    <input
                      type="date"
                      required
                      value={incrementForm.effectiveDate}
                      onChange={(e) => setIncrementForm((prev) => ({ ...prev, effectiveDate: e.target.value }))}
                      className={inputClass + " mt-1"}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>New Monthly Rate (₹) *</label>
                    <input
                      type="number"
                      required
                      min={1}
                      value={incrementForm.newMonthlyRate}
                      onChange={(e) => setIncrementForm((prev) => ({ ...prev, newMonthlyRate: e.target.value }))}
                      placeholder="e.g. 18000"
                      className={inputClass + " mt-1"}
                    />
                  </div>
                </div>

                <div>
                  <label className={labelClass}>Remarks / Reason for Revision</label>
                  <textarea
                    rows={2}
                    value={incrementForm.remarks}
                    onChange={(e) => setIncrementForm((prev) => ({ ...prev, remarks: e.target.value }))}
                    placeholder="e.g. Annual 10% rent escalation as per clause 4.2"
                    className={inputClass + " mt-1"}
                  />
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-3 border-t">
                  <button
                    type="button"
                    onClick={() => setIncrementModalOpen(false)}
                    className={buttonSecondary + " text-xs py-2 px-3"}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingIncrement}
                    className="rounded-xl bg-purple-600 px-4 py-2 text-xs font-bold text-white hover:bg-purple-700 transition shadow-xs"
                  >
                    {savingIncrement ? "Saving..." : "Apply Rate Revision"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* RECEIPT PHOTO PREVIEW MODAL */}
        {previewPhotoKey && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 animate-in fade-in">
            <div className="relative max-h-[90vh] max-w-3xl overflow-hidden rounded-2xl bg-white p-2">
              <button
                type="button"
                onClick={() => setPreviewPhotoKey(null)}
                className="absolute right-4 top-4 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-slate-900/70 text-white hover:bg-slate-900"
              >
                <X size={18} />
              </button>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewPhotoKey.startsWith("http") ? previewPhotoKey : `/api/uploads/${previewPhotoKey}`}
                alt="Expense Receipt"
                className="max-h-[85vh] w-auto rounded-xl object-contain mx-auto"
                onError={(e) => {
                  (e.target as HTMLElement).style.display = "none";
                }}
              />
            </div>
          </div>
        )}

        {/* DELETE RECORD CONFIRM MODAL */}
        <ConfirmModal
          open={Boolean(deleteRecordId)}
          title="Delete Bill Record?"
          body="Are you sure you want to delete this bill record? This will adjust the total billed amount for this account."
          confirmLabel="Delete Record"
          variant="danger"
          onConfirm={handleDeleteRecord}
          onCancel={() => setDeleteRecordId(null)}
        />

        {/* DELETE ENTIRE BILL CONFIRM MODAL */}
        {selectedBillDetail && (
          <ConfirmModal
            open={deleteBillConfirmOpen}
            title={`Delete Periodic Bill: ${selectedBillDetail.name}?`}
            body="Are you sure you want to delete this periodic bill? Historical expense records will remain untouched in the Expense Register."
            confirmLabel={deletingBill ? "Deleting..." : "Confirm Delete"}
            variant="danger"
            busy={deletingBill}
            onConfirm={handleDeleteBill}
            onCancel={() => setDeleteBillConfirmOpen(false)}
          />
        )}
      </div>
    </AuthGate>
  );
}
