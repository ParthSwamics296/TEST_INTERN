"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import AuthGate from "../../auth-gate";
import ConfirmModal from "@/components/confirm-modal";
import { SearchableEmployeeDropdown } from "@/components/searchable-employee-dropdown";
import { SearchableProjectDropdown } from "@/components/searchable-project-dropdown";
import {
  inputClass,
  labelClass,
  buttonPrimary,
  buttonSecondary,
  buttonDanger,
  buttonGhost,
  displayDate,
  apiRequest,
} from "@/lib/ui";
import {
  Coins,
  Users,
  CreditCard,
  FileText,
  Calendar,
  Search,
  RefreshCw,
  Plus,
  ArrowUpRight,
  ArrowDownRight,
  ChevronRight,
  ChevronDown,
  X,
  SlidersHorizontal,
  CheckCircle2,
  AlertCircle,
  Download,
  Printer,
  Edit3,
  Trash2,
  Clock,
  Building,
  Briefcase,
  Layers,
  ArrowRight,
  Shield,
  Eye,
  Check,
  CalendarDays,
  IndianRupee,
  Activity,
  History,
  FileCheck2,
  Receipt,
  UserCheck,
  UserX,
  FileSpreadsheet,
  UploadCloud,
  AlertTriangle,
  FileUp,
} from "lucide-react";

// ─── Formatters & Helpers ──────────────────────────────────────────

export function formatINR(val: number | null | undefined): string {
  if (val === null || val === undefined) return "₹0.00";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val);
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

// ─── CSV CSV Parser & Types ────────────────────────────────────

export interface CsvConflictDetails {
  id: string;
  date: string;
  employeeId: string;
  employeeName: string;
  employeeNumber: number;
  projectId: string | null;
  projectCode: string | null;
  projectName: string | null;
  hourlyRate: number;
  standardHours: number;
  overtimeHours: number;
  totalHours: number;
  standardWage: number;
  overtimePay: number;
  offDayPay: number;
  adjustment: number;
  penalties: number;
  grossWage: number;
  advanceDeduction: number;
  netWage: number;
  remarks: string | null;
  status: string;
  createdAt?: string;
}

export interface CsvEntryRecord {
  id: string;
  batchId: string;
  batchFilename: string;
  employeeId?: string;
  employeeNumber?: number;
  employeeCode?: string;
  employeeName: string;
  projectId?: string;
  projectCode?: string;
  projectName?: string;
  date: string; // YYYY-MM-DD
  endDate?: string;
  hourlyRate: number;
  standardHours: number;
  overtimeHours: number;
  totalHours: number;
  standardWage: number;
  overtimePay: number;
  offDayPay: number;
  adjustment: number;
  penalties: number;
  grossWage: number;
  advanceDeduction: number;
  netWage: number;
  remarks?: string;
  status: "pending" | "conflict" | "submitted" | "skipped" | "error";
  errorMessage?: string;
  hasConflict?: boolean;
  conflictDetails?: CsvConflictDetails;
}

export interface CsvBatch {
  id: string;
  filename: string;
  uploadedAt: string;
  records: CsvEntryRecord[];
}

function parseCSV(content: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = "";
  let inQuotes = false;
  for (let i = 0; i < content.length; i++) {
    const c = content[i];
    if (c === '"') {
      if (inQuotes && content[i + 1] === '"') {
        currentField += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (c === "," && !inQuotes) {
      currentRow.push(currentField.trim());
      currentField = "";
    } else if ((c === "\r" || c === "\n") && !inQuotes) {
      if (c === "\r" && content[i + 1] === "\n") i++;
      currentRow.push(currentField.trim());
      currentField = "";
      if (currentRow.some((col) => col.length > 0)) rows.push(currentRow);
      currentRow = [];
    } else {
      currentField += c;
    }
  }
  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((col) => col.length > 0)) rows.push(currentRow);
  }
  return rows;
}

function cleanAmount(str: unknown): number {
  if (!str) return 0;
  const cleaned = String(str).replace(/[₹,\s]/g, "");
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : Math.round(num * 100) / 100;
}

function parseHours(str: unknown): number {
  if (!str) return 0;
  const s = String(str).trim();
  const hm = s.match(/(\d+)h\s*(\d+)m/i);
  if (hm) {
    const h = parseInt(hm[1], 10);
    const m = parseInt(hm[2], 10);
    return Math.round((h + m / 60) * 100) / 100;
  }
  const num = parseFloat(s);
  return isNaN(num) ? 0 : num;
}

function formatToISODate(dateStr: string): string {
  if (!dateStr) return new Date().toISOString().split("T")[0];
  const s = String(dateStr).trim();

  // Already YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;

  // DD-MM-YYYY or DD/MM/YYYY
  const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmy) {
    const d = dmy[1].padStart(2, "0");
    const m = dmy[2].padStart(2, "0");
    const y = dmy[3];
    return `${y}-${m}-${d}`;
  }

  // DD-MM-YY or DD/MM/YY (2-digit year)
  const dmyShort = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2})$/);
  if (dmyShort) {
    const d = dmyShort[1].padStart(2, "0");
    const m = dmyShort[2].padStart(2, "0");
    const y = `20${dmyShort[3]}`;
    return `${y}-${m}-${d}`;
  }

  // Text month like 24 Oct 2026, 24-Oct-2026, 24-October-2026
  const monthMap: Record<string, string> = {
    jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
    jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12",
  };
  const textMonthMatch = s.match(/^(\d{1,2})[- \/]([a-zA-Z]+)[- \/](\d{2,4})$/);
  if (textMonthMatch) {
    const d = textMonthMatch[1].padStart(2, "0");
    const monthKey = textMonthMatch[2].toLowerCase().substring(0, 3);
    const m = monthMap[monthKey];
    let y = textMonthMatch[3];
    if (y.length === 2) y = `20${y}`;
    if (m) return `${y}-${m}-${d}`;
  }

  // Fallback to JS Date
  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, "0");
    const d = String(parsed.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  return s;
}

function extractProjectCode(str: string): string | null {
  if (!str) return null;
  const match = String(str).match(/PRJ-\d+-\d+/i);
  return match ? match[0].toUpperCase() : null;
}

// ─── Types ─────────────────────────────────────────────────────────

type DashboardEmployee = {
  employeeId: string;
  employeeNumber: number;
  formattedId: string;
  name: string;
  role: string | null;
  jobType: string | null;
  status: string;
  hourlyRate: number;
  standardDailyHours: number;
  openingBalance: number;
  openingBalanceDate?: string | null;
  paymentMethod: string;
  bankName: string | null;
  ifscCode: string | null;
  accountNumber: string | null;
  monthDaysWorked: number;
  monthHours: number;
  payrollThisMonth: number;
  paidThisMonth: number;
  netAmount: number;
  paidAmount: number;
  dueAmount: number;
  netWorkedAllTime: number;
  monthGrossWage: number;
  monthNetWage: number;
  totalEarnedAllTime: number;
  totalPaidAllTime: number;
  netDue: number;
};

type WagesDashboardData = {
  period: { year: number; month: number };
  kpis: {
    totalGrossWages: number;
    totalNetWages: number;
    totalPaid: number;
    totalOutstandingDue: number;
    totalHoursWorked: number;
    activeTechniciansCount: number;
  };
  technicians: DashboardEmployee[];
};

type DailyWageItem = {
  id: string;
  wageProfileId: string;
  employeeId: string;
  projectId: string | null;
  date: string;
  hourlyRate: number;
  standardHours: number;
  overtimeHours: number;
  totalHours: number;
  standardWage: number;
  overtimePay: number;
  offDayPay: number;
  adjustment: number;
  penalties: number;
  grossWage: number;
  advanceDeduction: number;
  fundPenalty: number;
  netWage: number;
  remarks: string | null;
  status: string;
  formattedId: string;
  employee: {
    id: string;
    employeeNumber: number;
    name: string;
    role: string | null;
    jobType: string | null;
  };
  project?: {
    id: string;
    projectId?: string | null;
    projectCode?: string | null;
    name: string;
  } | null;
};

type PaymentItem = {
  id: string;
  employeeId: string;
  paymentDate: string;
  amountPaid: number;
  paymentMode: string;
  referenceNumber: string | null;
  remarks: string | null;
  status?: string;
  formattedId: string;
  employee: {
    id: string;
    employeeNumber: number;
    name: string;
    role: string | null;
  } | null;
};

type ProjectItem = {
  id: string;
  projectId?: string | null;
  projectCode?: string | null;
  name: string;
  status?: string;
};

type EmployeeOption = {
  id: string;
  employeeNumber: number;
  name: string;
  role: string | null;
  jobType?: string | null;
  status?: string;
  hourlyRate?: number;
};

type StatementEntry = {
  id: string;
  date: string;
  employeeId: string;
  employeeName: string;
  employeeNumber: string;
  projectName?: string | null;
  type: string;
  description: string;
  hoursWorked?: number;
  credit: number;
  debit: number;
  balance: number;
  reference?: string | null;
  remarks?: string | null;
};

type StatementData = {
  employee: {
    id: string;
    employeeNumber: number;
    formattedId: string;
    name: string;
    role?: string | null;
    openingBalance: number;
    openingBalanceDate?: string | null;
    hourlyRate: number;
    standardDailyHours: number;
  } | null;
  openingBalance: number;
  openingBalanceDate?: string | null;
  closingBalance: number;
  summary: {
    totalCredits: number;
    totalDebits: number;
    netBalance: number;
  };
  entries: StatementEntry[];
};

type TimelineItem = {
  id: string;
  date: string;
  type: string;
  title: string;
  description: string;
  amount?: number;
  grossAmount?: number;
  referenceNumber?: string | null;
  badgeColor?: string;
};

export default function HrmWagesPage() {
  return (
    <AuthGate>
      <WagesManager />
    </AuthGate>
  );
}

function WagesManager() {
  const now = new Date();
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth() + 1);

  // Top Tabs: 'dashboard' | 'csv' | 'daily' | 'payments'
  const [activeTab, setActiveTab] = useState<"dashboard" | "csv" | "daily" | "payments">("dashboard");

  const csvFileInputRef = useRef<HTMLInputElement>(null);

  // CSV Entry Batches (persisted in localStorage)
  const [csvBatches, setCsvBatches] = useState<CsvBatch[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("rcx_csv_entry_batches");
        if (saved) return JSON.parse(saved);
      } catch { }
    }
    return [];
  });

  const [isProcessingCsv, setIsProcessingCsv] = useState(false);
  const [csvSubmittingId, setCsvSubmittingId] = useState<string | null>(null);
  const [selectedConflictModal, setSelectedConflictModal] = useState<{
    record: CsvEntryRecord;
    batchId: string;
  } | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("rcx_csv_entry_batches", JSON.stringify(csvBatches));
      } catch { }
    }
  }, [csvBatches]);

  const totalPendingCsv = useMemo(() => {
    return csvBatches.reduce(
      (sum, b) => sum + b.records.filter((r) => r.status === "pending" || r.status === "conflict" || r.status === "error").length,
      0,
    );
  }, [csvBatches]);

  const totalSubmittedCsv = useMemo(() => {
    return csvBatches.reduce(
      (sum, b) => sum + b.records.filter((r) => r.status === "submitted").length,
      0,
    );
  }, [csvBatches]);

  // State
  const [dashboardData, setDashboardData] = useState<WagesDashboardData | null>(null);
  const [dailyEntries, setDailyEntries] = useState<DailyWageItem[]>([]);
  const [payments, setPayments] = useState<PaymentItem[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [allEmployees, setAllEmployees] = useState<EmployeeOption[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [dailyFilterDate, setDailyFilterDate] = useState<string>("");
  const [dailyFilterProject, setDailyFilterProject] = useState<string>("");

  // ─── RECORD POP-UP MODAL (Similar to Salary / Payroll Modal) ──────
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null);
  const [modalTab, setModalTab] = useState<"overview" | "disbursements" | "daily" | "statement" | "timeline">("overview");
  const [modalDataLoading, setModalDataLoading] = useState(false);
  const [modalStatement, setModalStatement] = useState<StatementData | null>(null);
  const [modalPayments, setModalPayments] = useState<PaymentItem[]>([]);
  const [modalDailyEntries, setModalDailyEntries] = useState<DailyWageItem[]>([]);
  const [modalTimeline, setModalTimeline] = useState<TimelineItem[]>([]);

  // Selected Employee object derived from Dashboard
  const selectedEmployee = useMemo(() => {
    if (!selectedEmployeeId || !dashboardData?.technicians) return null;
    return dashboardData.technicians.find((t) => t.employeeId === selectedEmployeeId) || null;
  }, [selectedEmployeeId, dashboardData]);

  // Action Modals
  const [showLogModal, setShowLogModal] = useState(false);
  const [editingEntry, setEditingEntry] = useState<DailyWageItem | null>(null);
  const [showRevisionModal, setShowRevisionModal] = useState(false);
  const [statementPdfModalOpen, setStatementPdfModalOpen] = useState(false);
  const [pdfGenerating, setPdfGenerating] = useState(false);

  // Delete Confirm Modal
  const [deleteConfirm, setDeleteConfirm] = useState<{
    open: boolean;
    type: "daily" | "payment";
    id: string;
    title: string;
    message: string;
  }>({
    open: false,
    type: "daily",
    id: "",
    title: "",
    message: "",
  });
  const [deleteBusy, setDeleteBusy] = useState(false);

  // Form States
  const [logForm, setLogForm] = useState({
    employeeId: "",
    date: new Date().toISOString().split("T")[0],
    projectId: "",
    standardHours: 8,
    overtimeHours: 0,
    hourlyRate: 0,
    offDayPay: 0,
    adjustment: 0,
    penalties: 0,
    advanceDeduction: 0,
    fundPenalty: 0,
    remarks: "",
  });


  const [revisionForm, setRevisionForm] = useState({
    employeeId: "",
    hourlyRate: "",
    standardDailyHours: 8,
    overtimeHourlyRate: "",
    openingBalance: "0",
    openingBalanceDate: "",
    paymentMethod: "Bank Transfer",
    bankName: "",
    ifscCode: "",
    accountNumber: "",
    notes: "",
  });

  // Auto-hide toast
  useEffect(() => {
    if (!successToast) return;
    const t = setTimeout(() => setSuccessToast(null), 4000);
    return () => clearTimeout(t);
  }, [successToast]);

  // Load Projects & Employees once
  useEffect(() => {
    async function loadMeta() {
      try {
        const [projRes, empRes] = await Promise.all([
          apiRequest<any>("/projects?limit=1000").catch(() => ({ items: [] })),
          apiRequest<any>("/employees?limit=1000").catch(() => ({ data: [] })),
        ]);
        const projList = Array.isArray(projRes) ? projRes : (projRes?.items || projRes?.data || []);
        const empList = Array.isArray(empRes) ? empRes : (empRes?.data || empRes?.items || []);
        setProjects(projList);
        setAllEmployees(empList);
      } catch (err) {
        console.error("Failed to load metadata", err);
      }
    }
    loadMeta();
  }, []);

  // Auto-resolve missing employee IDs or project IDs in existing loaded batches
  useEffect(() => {
    if (csvBatches.length === 0) return;
    const hasEmployees = allEmployees.length > 0 || (dashboardData?.technicians && dashboardData.technicians.length > 0);
    if (!hasEmployees) return;

    setCsvBatches((prev) => {
      let changed = false;
      const updated = prev.map((batch) => {
        let batchChanged = false;
        const newRecords = batch.records.map((r) => {
          let updatedRecord = { ...r };
          // If employeeId is missing, attempt to resolve it
          if (!updatedRecord.employeeId) {
            const matchedEmp = allEmployees.find(
              (e) => (updatedRecord.employeeNumber && e.employeeNumber === updatedRecord.employeeNumber) ||
                     (updatedRecord.employeeName && e.name.toLowerCase().trim() === updatedRecord.employeeName.toLowerCase().trim())
            );
            const matchedTech = dashboardData?.technicians.find(
              (t) => (updatedRecord.employeeNumber && t.employeeNumber === updatedRecord.employeeNumber) ||
                     (updatedRecord.employeeName && t.name.toLowerCase().trim() === updatedRecord.employeeName.toLowerCase().trim())
            );
            const resolvedId = matchedEmp?.id || matchedTech?.employeeId;
            if (resolvedId) {
              updatedRecord.employeeId = resolvedId;
              batchChanged = true;
            }
          }
          // If projectId is missing, attempt to resolve it
          if (!updatedRecord.projectId && updatedRecord.projectCode && projects.length > 0) {
            const matchedProj = projects.find(
              (p) => p.projectId && p.projectId.toUpperCase() === updatedRecord.projectCode?.toUpperCase()
            );
            if (matchedProj?.id) {
              updatedRecord.projectId = matchedProj.id;
              batchChanged = true;
            }
          }
          return updatedRecord;
        });

        if (batchChanged) {
          changed = true;
          return { ...batch, records: newRecords };
        }
        return batch;
      });
      return changed ? updated : prev;
    });
  }, [allEmployees, dashboardData, projects, csvBatches.length]);

  // Synchronize batch submitted/pending statuses with live database records
  useEffect(() => {
    if (csvBatches.length === 0) return;
    async function reVerifyBatchesWithDb() {
      try {
        const allItemsToCheck = csvBatches.flatMap((b) =>
          b.records.map((r) => ({
            clientRefId: r.id,
            employeeId: r.employeeId,
            employeeNumber: r.employeeNumber,
            date: r.date,
          }))
        );
        if (allItemsToCheck.length === 0) return;

        const conflictRes = await apiRequest<{
          conflicts: Array<{ clientRefId: string; existingEntry: any }>;
        }>("/wages/daily/check-conflicts", {
          method: "POST",
          body: JSON.stringify({ items: allItemsToCheck }),
        });

        const conflictMap = new Map<string, any>();
        (conflictRes?.conflicts || []).forEach((c) => {
          conflictMap.set(c.clientRefId, c.existingEntry);
        });

        setCsvBatches((prev) =>
          prev.map((batch) => ({
            ...batch,
            records: batch.records.map((r) => {
              const existing = conflictMap.get(r.id);
              if (existing) {
                const existingNet = Number(existing.netWage);
                const recordNet = Number(r.netWage);
                const existingHours = Number(existing.standardHours);
                const recordHours = Number(r.standardHours);

                // If user already submitted/synced it, or if hours match and netWage matches within rounding difference
                const isSaved =
                  r.status === "submitted" ||
                  (Math.abs(existingHours - recordHours) < 0.01 &&
                    (Math.abs(existingNet - recordNet) <= 1.0 ||
                      (existing.hourlyRate != null && Math.abs(Number(existing.hourlyRate) - Number(r.hourlyRate)) < 0.01)));

                if (isSaved) {
                  return {
                    ...r,
                    status: "submitted" as const,
                    hasConflict: false,
                    netWage: existingNet,
                  };
                }
                return { ...r, status: "conflict" as const, hasConflict: true, conflictDetails: existing };
              } else {
                // If record does not exist in DB (e.g. database wiped or deleted), mark as pending
                if (r.status === "submitted") {
                  return { ...r, status: "pending" as const, hasConflict: false };
                }
                return r;
              }
            }),
          }))
        );
      } catch { }
    }

    reVerifyBatchesWithDb();
  }, [dailyEntries.length]);

  // Fetch Dashboard & Entries
  const fetchWagesData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dashRes, dailyRes, payRes] = await Promise.all([
        apiRequest<WagesDashboardData>(
          `/wages/dashboard?year=${selectedYear}&month=${selectedMonth}${searchQuery ? `&search=${encodeURIComponent(searchQuery)}` : ""}`,
        ),
        apiRequest<DailyWageItem[]>(
          `/wages/daily?year=${selectedYear}&month=${selectedMonth}${dailyFilterDate ? `&date=${dailyFilterDate}` : ""
          }${dailyFilterProject ? `&projectId=${dailyFilterProject}` : ""}${searchQuery ? `&search=${encodeURIComponent(searchQuery)}` : ""
          }`,
        ),
        apiRequest<PaymentItem[]>("/wages/payments"),
      ]);

      setDashboardData(dashRes);
      setDailyEntries(dailyRes);
      setPayments(payRes);
    } catch (err: any) {
      setError(err.message || "Failed to load Wages data");
    } finally {
      setLoading(false);
    }
  }, [selectedYear, selectedMonth, searchQuery, dailyFilterDate, dailyFilterProject]);

  useEffect(() => {
    fetchWagesData();
  }, [fetchWagesData]);

  // Fetch individual employee modal data when modal opens
  const fetchEmployeeModalData = useCallback(async (empId: string) => {
    setModalDataLoading(true);
    try {
      const [statementRes, paymentsRes, dailyRes, timelineRes, profileRes] = await Promise.all([
        apiRequest<StatementData>(`/wages/statement?employeeId=${empId}`),
        apiRequest<PaymentItem[]>(`/wages/payments?employeeId=${empId}`),
        apiRequest<DailyWageItem[]>(`/wages/daily?employeeId=${empId}`),
        apiRequest<TimelineItem[]>(`/wages/timeline?employeeId=${empId}`),
        apiRequest<any>(`/wages/profile/${empId}`),
      ]);
      setModalStatement(statementRes);
      setModalPayments(paymentsRes);
      setModalDailyEntries(dailyRes);
      setModalTimeline(timelineRes);

      if (profileRes) {
        setRevisionForm({
          employeeId: empId,
          hourlyRate: String(profileRes.hourlyRate || ""),
          standardDailyHours: profileRes.standardDailyHours || 8,
          overtimeHourlyRate: profileRes.overtimeHourlyRate ? String(profileRes.overtimeHourlyRate) : "",
          openingBalance: String(profileRes.openingBalance || "0"),
          openingBalanceDate: profileRes.openingBalanceDate ? String(profileRes.openingBalanceDate).split("T")[0] : "",
          paymentMethod: profileRes.paymentMethod || "Bank Transfer",
          bankName: profileRes.bankName || "",
          ifscCode: profileRes.ifscCode || "",
          accountNumber: profileRes.accountNumber || "",
          notes: profileRes.notes || "",
        });
      }
    } catch (err: any) {
      console.error("Error fetching modal data", err);
    } finally {
      setModalDataLoading(false);
    }
  }, []);

  function handleOpenEmployeeModal(empId: string) {
    setSelectedEmployeeId(empId);
    setModalTab("overview");
    fetchEmployeeModalData(empId);
  }

  // Open Log Modal for Single Entry
  function handleOpenLogModal(empId?: string) {
    const targetEmpId = empId || selectedEmployeeId || (dashboardData?.technicians[0]?.employeeId || allEmployees[0]?.id || "");
    const tech = dashboardData?.technicians.find((t) => t.employeeId === targetEmpId);

    setLogForm({
      employeeId: targetEmpId,
      date: new Date().toISOString().split("T")[0],
      projectId: projects[0]?.id || "",
      standardHours: tech?.standardDailyHours || 8,
      overtimeHours: 0,
      hourlyRate: tech?.hourlyRate || 0,
      offDayPay: 0,
      adjustment: 0,
      penalties: 0,
      advanceDeduction: 0,
      fundPenalty: 0,
      remarks: "",
    });
    setEditingEntry(null);
    setShowLogModal(true);
  }

  // Open Edit Modal for Daily Entry
  function handleEditDailyEntry(entry: DailyWageItem) {
    setEditingEntry(entry);
    setLogForm({
      employeeId: entry.employeeId,
      date: entry.date,
      projectId: entry.projectId || "",
      standardHours: entry.standardHours,
      overtimeHours: entry.overtimeHours,
      hourlyRate: entry.hourlyRate,
      offDayPay: entry.offDayPay,
      adjustment: entry.adjustment,
      penalties: entry.penalties,
      advanceDeduction: entry.advanceDeduction,
      fundPenalty: entry.fundPenalty,
      remarks: entry.remarks || "",
    });
    setShowLogModal(true);
  }

  // Open Revision Modal
  function handleOpenRevision(emp?: DashboardEmployee) {
    const target = emp || selectedEmployee;
    if (!target) return;
    setRevisionForm({
      employeeId: target.employeeId,
      hourlyRate: String(target.hourlyRate || ""),
      standardDailyHours: target.standardDailyHours || 8,
      overtimeHourlyRate: "",
      openingBalance: String(target.openingBalance || "0"),
      openingBalanceDate: target.openingBalanceDate ? String(target.openingBalanceDate).split("T")[0] : "",
      paymentMethod: target.paymentMethod || "Bank Transfer",
      bankName: target.bankName || "",
      ifscCode: target.ifscCode || "",
      accountNumber: target.accountNumber || "",
      notes: "",
    });
    setShowRevisionModal(true);
  }

  // Submit Daily Entry
  async function handleSubmitDailyLog(e: React.FormEvent) {
    e.preventDefault();
    if (!logForm.employeeId) return;

    try {
      if (editingEntry) {
        await apiRequest(`/wages/daily/${editingEntry.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            date: logForm.date,
            projectId: logForm.projectId || undefined,
            standardHours: Number(logForm.standardHours),
            overtimeHours: Number(logForm.overtimeHours),
            hourlyRate: Number(logForm.hourlyRate),
            offDayPay: Number(logForm.offDayPay),
            adjustment: Number(logForm.adjustment),
            penalties: Number(logForm.penalties),
            advanceDeduction: Number(logForm.advanceDeduction),
            fundPenalty: Number(logForm.fundPenalty),
            remarks: logForm.remarks || undefined,
          }),
        });
        setSuccessToast("Daily wage log updated successfully");
      } else {
        await apiRequest("/wages/daily", {
          method: "POST",
          body: JSON.stringify({
            employeeId: logForm.employeeId,
            date: logForm.date,
            projectId: logForm.projectId || undefined,
            standardHours: Number(logForm.standardHours),
            overtimeHours: Number(logForm.overtimeHours),
            hourlyRate: Number(logForm.hourlyRate),
            offDayPay: Number(logForm.offDayPay),
            adjustment: Number(logForm.adjustment),
            penalties: Number(logForm.penalties),
            advanceDeduction: Number(logForm.advanceDeduction),
            fundPenalty: Number(logForm.fundPenalty),
            remarks: logForm.remarks || undefined,
          }),
        });
        setSuccessToast("Daily wage work logged successfully");
      }
      setShowLogModal(false);
      fetchWagesData();
      if (selectedEmployeeId) {
        fetchEmployeeModalData(selectedEmployeeId);
      }
    } catch (err: any) {
      alert(err.message || "Failed to save daily wage entry");
    }
  }


  // Submit Wage Profile Revision
  async function handleSubmitRevision(e: React.FormEvent) {
    e.preventDefault();
    if (!revisionForm.employeeId) return;

    try {
      await apiRequest("/wages/profile", {
        method: "POST",
        body: JSON.stringify({
          employeeId: revisionForm.employeeId,
          hourlyRate: Number(revisionForm.hourlyRate || 0),
          standardDailyHours: Number(revisionForm.standardDailyHours || 8),
          overtimeHourlyRate: revisionForm.overtimeHourlyRate ? Number(revisionForm.overtimeHourlyRate) : undefined,
          openingBalance: Number(revisionForm.openingBalance || 0),
          openingBalanceDate: revisionForm.openingBalanceDate || null,
          paymentMethod: revisionForm.paymentMethod,
          bankName: revisionForm.bankName || undefined,
          ifscCode: revisionForm.ifscCode || undefined,
          accountNumber: revisionForm.accountNumber || undefined,
          notes: revisionForm.notes || undefined,
        }),
      });

      setSuccessToast("Wage profile revision saved successfully");
      setShowRevisionModal(false);
      fetchWagesData();
      if (selectedEmployeeId) {
        fetchEmployeeModalData(selectedEmployeeId);
      }
    } catch (err: any) {
      alert(err.message || "Failed to save wage revision");
    }
  }

  // Delete Action Dispatcher
  async function handleConfirmDelete() {
    setDeleteBusy(true);
    try {
      if (deleteConfirm.type === "daily") {
        await apiRequest(`/wages/daily/${deleteConfirm.id}`, { method: "DELETE" });
        setSuccessToast("Daily wage log deleted");
      } else {
        await apiRequest(`/wages/payments/${deleteConfirm.id}`, { method: "DELETE" });
        setSuccessToast("Wage payment record deleted");
      }
      setDeleteConfirm((prev) => ({ ...prev, open: false }));
      fetchWagesData();
      if (selectedEmployeeId) {
        fetchEmployeeModalData(selectedEmployeeId);
      }
    } catch (err: any) {
      alert(err.message || "Failed to delete record");
    } finally {
      setDeleteBusy(false);
    }
  }

  // Quick Prev/Next Month
  function changeMonth(delta: number) {
    let nextM = selectedMonth + delta;
    let nextY = selectedYear;
    if (nextM > 12) {
      nextM = 1;
      nextY++;
    } else if (nextM < 1) {
      nextM = 12;
      nextY--;
    }
    setSelectedMonth(nextM);
    setSelectedYear(nextY);
  }

  // Reactive calculation for Single Log Modal preview
  const logCalc = useMemo(() => {
    const hours = Number(logForm.standardHours || 0);
    const otHours = Number(logForm.overtimeHours || 0);
    const rate = Number(logForm.hourlyRate || 0);
    const stdWage = Math.round(hours * rate * 100) / 100;
    const otPay = Math.round(otHours * rate * 100) / 100;
    const offDay = Number(logForm.offDayPay || 0);
    const adj = Number(logForm.adjustment || 0);
    const pen = Number(logForm.penalties || 0);
    const gross = Math.round((stdWage + otPay + offDay + adj - pen) * 100) / 100;
    const adv = Number(logForm.advanceDeduction || 0);
    const fund = Number(logForm.fundPenalty || 0);
    const net = Math.round((gross - adv - fund) * 100) / 100;

    return { stdWage, otPay, gross, net };
  }, [logForm]);

  const handleDownloadStatementPdf = async (
    employeeId: string,
    employeeName: string,
  ) => {
    try {
      setPdfGenerating(true);
      const cleanName = employeeName.replace(/[^a-zA-Z0-9]/g, "_");
      const filename = `Wages_Statement_${cleanName}.pdf`;
      const downloadEndpoint = `/api/wages/statement/pdf?employeeId=${employeeId}&download=true`;

      const res = await fetch(downloadEndpoint, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to generate wages statement PDF");
      const arrayBuffer = await res.arrayBuffer();
      const blob = new Blob([arrayBuffer], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", filename);
      link.style.display = "none";
      document.body.appendChild(link);

      requestAnimationFrame(() => {
        link.click();
        setTimeout(() => {
          if (link.parentNode) link.parentNode.removeChild(link);
          URL.revokeObjectURL(url);
        }, 3000);
      });
    } catch (err: any) {
      alert(err.message || "Failed to download wages statement PDF");
    } finally {
      setPdfGenerating(false);
    }
  };

  const handlePrintPdfUrl = (url: string) => {
    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "none";
    iframe.src = url;
    document.body.appendChild(iframe);
    iframe.onload = () => {
      setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        setTimeout(() => {
          if (document.body.contains(iframe)) {
            document.body.removeChild(iframe);
          }
        }, 2500);
      }, 400);
    };
  };

  // ─── CSV Entry Handlers ─────────────────────────────────────

  const processCsvFile = async (content: string, filename: string) => {
    setIsProcessingCsv(true);
    try {
      const rows = parseCSV(content);
      if (rows.length === 0) {
        setError("The uploaded CSV file is empty.");
        return;
      }

      // Locate header row
      const headerIdx = rows.findIndex(
        (r) =>
          r.some((c) => /project/i.test(c)) &&
          r.some((c) => /employee/i.test(c) || /hourly/i.test(c) || /from/i.test(c)),
      );

      if (headerIdx === -1) {
        setError(
          "Could not identify the header row in CSV. Expected columns like: Project, From, To, Employee ID, Employee Name, Hourly Wage, Standard Worked Hours, etc.",
        );
        return;
      }

      const header = rows[headerIdx].map((h) => h.toLowerCase().trim());
      const getCol = (patterns: string[]) =>
        header.findIndex((h) => patterns.some((p) => h.includes(p)));

      const projCol = getCol(["project"]);
      const fromCol = getCol(["from", "date"]);
      const toCol = getCol(["to"]);
      const empIdCol = getCol(["employee id", "rcx"]);
      const eidCol = getCol(["eid"]);
      const nameCol = getCol(["employee name", "name"]);
      const rateCol = getCol(["hourly wage", "hourly", "rate"]);
      const stdHoursCol = getCol(["standard worked hours", "standard hours"]);
      const otHoursCol = getCol(["overtime hours", "ot hours"]);
      const totalHoursCol = getCol(["total worked hours", "total hours"]);
      const grossWagesCol = getCol(["gross wages"]);
      const otPayCol = getCol(["overtime pay"]);
      const offDayPayCol = getCol(["off day pay"]);
      const adjCol = getCol(["adjustment"]);
      const penCol = getCol(["penalities", "penalties"]);
      const grossPayCol = getCol(["gross pay"]);
      const advanceCol = getCol(["loan & advance", "advance"]);
      const toPayCol = getCol(["to pay", "net pay", "net wage"]);

      const batchId = `batch-${Date.now()}`;
      const parsedRecords: CsvEntryRecord[] = [];

      for (let i = headerIdx + 1; i < rows.length; i++) {
        const r = rows[i];
        const projStr = projCol !== -1 ? r[projCol] : "";
        const fromStr = fromCol !== -1 ? r[fromCol] : "";
        const toStr = toCol !== -1 ? r[toCol] : "";
        const rcxStr = empIdCol !== -1 ? r[empIdCol] : "";
        const eidStr = eidCol !== -1 ? r[eidCol] : "";
        const nameStr = nameCol !== -1 ? r[nameCol] : "";

        if (!fromStr && !rcxStr && !nameStr) continue;

        const dateISO = formatToISODate(fromStr);
        const endDateISO = toStr ? formatToISODate(toStr) : undefined;

        // Match Employee
        const numFromStr = parseInt(eidStr || rcxStr.replace(/\D/g, ""), 10);
        const matchedEmp = allEmployees.find(
          (e) =>
            (!isNaN(numFromStr) && e.employeeNumber === numFromStr) ||
            (nameStr && e.name.toLowerCase().trim() === nameStr.toLowerCase().trim()),
        );
        const matchedTech = dashboardData?.technicians.find(
          (t) =>
            (!isNaN(numFromStr) && t.employeeNumber === numFromStr) ||
            (nameStr && t.name.toLowerCase().trim() === nameStr.toLowerCase().trim()),
        );

        // Match Project
        const pCode = extractProjectCode(projStr);
        const normProjStr = (projStr || "").trim().toLowerCase();
        const matchedProj = projects.find((p) => {
          if (pCode && p.projectId && p.projectId.toUpperCase() === pCode.toUpperCase()) return true;
          if (normProjStr && p.name && p.name.trim().toLowerCase() === normProjStr) return true;
          if (normProjStr && p.name && (normProjStr.includes(p.name.trim().toLowerCase()) || p.name.trim().toLowerCase().includes(normProjStr))) return true;
          return false;
        });

        const hourlyRate =
          rateCol !== -1
            ? cleanAmount(r[rateCol])
            : (matchedTech?.hourlyRate || matchedEmp?.hourlyRate || 75);
        const standardHours = stdHoursCol !== -1 ? parseHours(r[stdHoursCol]) : 8;
        const overtimeHours = otHoursCol !== -1 ? parseHours(r[otHoursCol]) : 0;
        const totalHours = totalHoursCol !== -1 ? parseHours(r[totalHoursCol]) : (standardHours + overtimeHours);
        const standardWage = grossWagesCol !== -1 ? cleanAmount(r[grossWagesCol]) : (standardHours * hourlyRate);
        const overtimePay = otPayCol !== -1 ? cleanAmount(r[otPayCol]) : 0;
        const offDayPay = offDayPayCol !== -1 ? cleanAmount(r[offDayPayCol]) : 0;
        const adjustment = adjCol !== -1 ? cleanAmount(r[adjCol]) : 0;
        const penalties = penCol !== -1 ? cleanAmount(r[penCol]) : 0;
        const grossWage = grossPayCol !== -1 ? cleanAmount(r[grossPayCol]) : (standardWage + overtimePay + offDayPay + adjustment - penalties);
        const advanceDeduction = advanceCol !== -1 ? cleanAmount(r[advanceCol]) : 0;
        const netWage = toPayCol !== -1 ? cleanAmount(r[toPayCol]) : (grossWage - advanceDeduction);

        const employeeId = matchedEmp?.id || matchedTech?.employeeId;
        const employeeNumber = matchedEmp?.employeeNumber || matchedTech?.employeeNumber || (!isNaN(numFromStr) ? numFromStr : undefined);
        const employeeCode = matchedEmp
          ? `RCX${String(matchedEmp.employeeNumber).padStart(5, "0")}`
          : matchedTech
            ? `RCX${String(matchedTech.employeeNumber).padStart(5, "0")}`
            : (rcxStr || (numFromStr ? `RCX${String(numFromStr).padStart(5, "0")}` : "RCX-UNKNOWN"));
        const employeeName = matchedEmp?.name || matchedTech?.name || nameStr || "Unknown Staff";

        const hasMatchedEmployee = !!employeeId;

        parsedRecords.push({
          id: `csv-${Date.now()}-${i}`,
          batchId,
          batchFilename: filename,
          employeeId,
          employeeNumber,
          employeeCode,
          employeeName,
          projectId: matchedProj?.id || undefined,
          projectCode: matchedProj?.projectId || pCode || undefined,
          projectName: matchedProj?.name || projStr || undefined,
          date: dateISO,
          endDate: endDateISO,
          hourlyRate,
          standardHours,
          overtimeHours,
          totalHours,
          standardWage,
          overtimePay,
          offDayPay,
          adjustment,
          penalties,
          grossWage,
          advanceDeduction,
          netWage,
          remarks: `CSV entry from ${filename}`,
          status: hasMatchedEmployee ? "pending" : "error",
          errorMessage: hasMatchedEmployee
            ? undefined
            : `Employee '${employeeName}' (${employeeCode}) not found in Employee Register. Please create this employee first.`,
        });
      }

      if (parsedRecords.length === 0) {
        setError("No valid work log records could be extracted from this CSV.");
        return;
      }

      // Check for conflicts with database!
      const checkPayload = parsedRecords.map((r) => ({
        clientRefId: r.id,
        employeeId: r.employeeId,
        employeeNumber: r.employeeNumber,
        date: r.date,
      }));

      const conflictRes = await apiRequest<{
        conflicts: Array<{
          clientRefId: string;
          existingEntry: any;
        }>;
      }>("/wages/daily/check-conflicts", {
        method: "POST",
        body: JSON.stringify({ items: checkPayload }),
      });

      const conflictMap = new Map<string, any>();
      (conflictRes?.conflicts || []).forEach((c) => {
        conflictMap.set(c.clientRefId, c.existingEntry);
      });

      const recordsWithConflicts = parsedRecords.map((rec) => {
        const existing = conflictMap.get(rec.id);
        if (existing) {
          const existingNet = Number(existing.netWage);
          const recordNet = Number(rec.netWage);
          const existingHours = Number(existing.standardHours);
          const recordHours = Number(rec.standardHours);

          // If the entry already exists in the database with matching hours and rate/netWage within rounding, it's ALREADY SUBMITTED!
          const isIdentical =
            Math.abs(existingHours - recordHours) < 0.01 &&
            (Math.abs(existingNet - recordNet) <= 1.0 ||
              (existing.hourlyRate != null && Math.abs(Number(existing.hourlyRate) - Number(rec.hourlyRate)) < 0.01));

          if (isIdentical) {
            return {
              ...rec,
              status: "submitted" as const,
              hasConflict: false,
              netWage: existingNet,
            };
          }

          return {
            ...rec,
            status: "conflict" as const,
            hasConflict: true,
            conflictDetails: existing,
          };
        }
        return rec;
      });

      const newBatch: CsvBatch = {
        id: batchId,
        filename,
        uploadedAt: new Date().toISOString(),
        records: recordsWithConflicts,
      };

      // Prepend so newest is on top, oldest below!
      setCsvBatches((prev) => [newBatch, ...prev]);
      const conflictCount = recordsWithConflicts.filter((r) => r.hasConflict).length;
      setSuccessToast(
        `Loaded ${recordsWithConflicts.length} records from ${filename}.${conflictCount > 0 ? ` ⚠️ ${conflictCount} duplicate daily records detected.` : ""
        }`,
      );
    } catch (err: any) {
      setError(err?.message || "Failed to parse and process CSV file.");
    } finally {
      setIsProcessingCsv(false);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        processCsvFile(content, file.name);
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleSubmitSingleCsv = async (record: CsvEntryRecord, batchId: string, forceUpdate = false) => {
    let empId = record.employeeId;
    if (!empId) {
      const matchedEmp = allEmployees.find(
        (e) => (record.employeeNumber && e.employeeNumber === record.employeeNumber) ||
               (record.employeeName && e.name.toLowerCase().trim() === record.employeeName.toLowerCase().trim())
      );
      const matchedTech = dashboardData?.technicians.find(
        (t) => (record.employeeNumber && t.employeeNumber === record.employeeNumber) ||
               (record.employeeName && t.name.toLowerCase().trim() === record.employeeName.toLowerCase().trim())
      );
      empId = matchedEmp?.id || matchedTech?.employeeId;
    }

    if (!empId) {
      setError(`Cannot update wage log for '${record.employeeName}': Employee is not in Employee Register. Please create this employee first.`);
      return;
    }

    if (!empId) {
      setError(`Cannot submit wage log for '${record.employeeName}': Employee is not in Employee Register. Please create this employee first.`);
      return;
    }

    if (record.hasConflict && !forceUpdate) {
      setSelectedConflictModal({ record: { ...record, employeeId: empId }, batchId });
      return;
    }

    setCsvSubmittingId(record.id);
    try {
      await apiRequest("/wages/daily", {
        method: "POST",
        body: JSON.stringify({
          employeeId: empId,
          employeeNumber: record.employeeNumber,
          employeeName: record.employeeName,
          projectId: record.projectId || undefined,
          date: record.date,
          hourlyRate: record.hourlyRate,
          standardHours: record.standardHours,
          overtimeHours: record.overtimeHours,
          overtimePay: record.overtimePay,
          offDayPay: record.offDayPay,
          adjustment: record.adjustment,
          penalties: record.penalties,
          advanceDeduction: record.advanceDeduction,
          fundPenalty: 0,
          remarks: record.remarks,
          allowUpdate: true,
        }),
      });

      setCsvBatches((prev) =>
        prev.map((b) =>
          b.id === batchId
            ? {
              ...b,
              records: b.records.map((r) =>
                r.id === record.id ? { ...r, employeeId: empId, status: "submitted" as const, hasConflict: false, errorMessage: undefined } : r,
              ),
            }
            : b,
        ),
      );

      setSuccessToast(
        forceUpdate || record.hasConflict
          ? `Successfully updated daily wage for ${record.employeeName} (${record.date})`
          : `Successfully submitted daily wage for ${record.employeeName} (${record.date})`
      );
      fetchWagesData();
    } catch (err: any) {
      setError(err?.message || "Failed to submit daily wage entry.");
      setCsvBatches((prev) =>
        prev.map((b) =>
          b.id === batchId
            ? {
              ...b,
              records: b.records.map((r) =>
                r.id === record.id ? { ...r, status: "error" as const, errorMessage: err?.message || "Submission failed" } : r,
              ),
            }
            : b,
        ),
      );
    } finally {
      setCsvSubmittingId(null);
    }
  };

  const handleSubmitBatchCsv = async (batchId: string, mode: "new" | "updates" | "all" = "new") => {
    const batch = csvBatches.find((b) => b.id === batchId);
    if (!batch) return;

    let toProcess: CsvEntryRecord[] = [];
    if (mode === "new") {
      toProcess = batch.records.filter(
        (r) => (r.status === "pending" || r.status === "error") && !r.hasConflict
      );
    } else if (mode === "updates") {
      toProcess = batch.records.filter(
        (r) => r.hasConflict || r.status === "conflict" || r.status === "submitted"
      );
    } else {
      toProcess = batch.records;
    }

    if (toProcess.length === 0) {
      if (mode === "new") {
        if (batch.records.some((r) => r.hasConflict || r.status === "conflict")) {
          setSuccessToast("No new records to submit. Existing records can be updated using 'Sync Updates'.");
        } else {
          setSuccessToast("All new records in this batch are already submitted.");
        }
      } else if (mode === "updates") {
        setSuccessToast("No conflicting or existing records found to update in this batch.");
      } else {
        setSuccessToast("No records found in this batch.");
      }
      return;
    }

    setCsvSubmittingId(`batch-${batchId}`);
    let successCount = 0;
    let failCount = 0;
    let firstError = "";
    const updatedStatusMap = new Map<string, { status: "submitted" | "error"; employeeId?: string; error?: string }>();

    try {
      const chunkSize = 5;
      for (let i = 0; i < toProcess.length; i += chunkSize) {
        const chunk = toProcess.slice(i, i + chunkSize);
        await Promise.all(
          chunk.map(async (rec) => {
            let empId = rec.employeeId;
            if (!empId) {
              const matchedEmp = allEmployees.find(
                (e) => (rec.employeeNumber && e.employeeNumber === rec.employeeNumber) ||
                       (rec.employeeName && e.name.toLowerCase().trim() === rec.employeeName.toLowerCase().trim())
              );
              const matchedTech = dashboardData?.technicians.find(
                (t) => (rec.employeeNumber && t.employeeNumber === rec.employeeNumber) ||
                       (rec.employeeName && t.name.toLowerCase().trim() === rec.employeeName.toLowerCase().trim())
              );
              empId = matchedEmp?.id || matchedTech?.employeeId;
            }

            if (!empId) {
              failCount++;
              if (!firstError) firstError = `Employee '${rec.employeeName}' not found in Employee Register`;
              updatedStatusMap.set(rec.id, {
                status: "error",
                error: `Employee '${rec.employeeName}' not found in Employee Register. Create employee first.`,
              });
              return;
            }

            try {
              await apiRequest("/wages/daily", {
                method: "POST",
                body: JSON.stringify({
                  employeeId: empId,
                  employeeNumber: rec.employeeNumber,
                  employeeName: rec.employeeName,
                  projectId: rec.projectId || undefined,
                  date: rec.date,
                  hourlyRate: rec.hourlyRate,
                  standardHours: rec.standardHours,
                  overtimeHours: rec.overtimeHours,
                  overtimePay: rec.overtimePay,
                  offDayPay: rec.offDayPay,
                  adjustment: rec.adjustment,
                  penalties: rec.penalties,
                  advanceDeduction: rec.advanceDeduction,
                  fundPenalty: 0,
                  remarks: rec.remarks,
                  allowUpdate: true,
                }),
              });
              successCount++;
              updatedStatusMap.set(rec.id, { status: "submitted", employeeId: empId });
            } catch (err: any) {
              failCount++;
              if (!firstError) firstError = err?.message || "Failed to record daily wage";
              updatedStatusMap.set(rec.id, { status: "error", error: err?.message || "Failed" });
            }
          })
        );
      }

      setCsvBatches((prev) =>
        prev.map((b) =>
          b.id === batchId
            ? {
              ...b,
              records: b.records.map((r) => {
                const update = updatedStatusMap.get(r.id);
                if (update) {
                  return {
                    ...r,
                    status: update.status,
                    employeeId: update.employeeId || r.employeeId,
                    errorMessage: update.error,
                    hasConflict: false,
                  };
                }
                return r;
              }),
            }
            : b,
        ),
      );

      if (successCount > 0) {
        if (mode === "updates") {
          setSuccessToast(`Successfully synced/updated ${successCount} daily wage records!${failCount > 0 ? ` (${failCount} failed)` : ""}`);
        } else if (mode === "new") {
          setSuccessToast(`Successfully submitted ${successCount} new daily wage records!${failCount > 0 ? ` (${failCount} failed)` : ""}`);
        } else {
          setSuccessToast(`Successfully submitted & updated ${successCount} daily wage records!${failCount > 0 ? ` (${failCount} failed)` : ""}`);
        }
        fetchWagesData();
      } else {
        setError(`Failed to submit records: ${firstError || "No records could be saved."}`);
      }
    } catch (err: any) {
      setError(err?.message || "Error submitting batch records.");
    } finally {
      setCsvSubmittingId(null);
    }
  };

  const handleConfirmConflictUpdate = async () => {
    if (!selectedConflictModal) return;
    const { record, batchId } = selectedConflictModal;

    let empId = record.employeeId;
    if (!empId) {
      const matchedEmp = allEmployees.find(
        (e) => (record.employeeNumber && e.employeeNumber === record.employeeNumber) ||
               (record.employeeName && e.name.toLowerCase().trim() === record.employeeName.toLowerCase().trim())
      );
      const matchedTech = dashboardData?.technicians.find(
        (t) => (record.employeeNumber && t.employeeNumber === record.employeeNumber) ||
               (record.employeeName && t.name.toLowerCase().trim() === record.employeeName.toLowerCase().trim())
      );
      empId = matchedEmp?.id || matchedTech?.employeeId;
    }

    if (!empId) {
      setError(`Cannot update wage log for '${record.employeeName}': Employee is not in Employee Register. Please create this employee first.`);
      return;
    }

    setCsvSubmittingId(record.id);
    try {
      await apiRequest("/wages/daily", {
        method: "POST",
        body: JSON.stringify({
          employeeId: empId,
          employeeNumber: record.employeeNumber,
          employeeName: record.employeeName,
          projectId: record.projectId || undefined,
          date: record.date,
          hourlyRate: record.hourlyRate,
          standardHours: record.standardHours,
          overtimeHours: record.overtimeHours,
          overtimePay: record.overtimePay,
          offDayPay: record.offDayPay,
          adjustment: record.adjustment,
          penalties: record.penalties,
          advanceDeduction: record.advanceDeduction,
          fundPenalty: 0,
          remarks: record.remarks,
          allowUpdate: true,
        }),
      });

      setCsvBatches((prev) =>
        prev.map((b) =>
          b.id === batchId
            ? {
              ...b,
              records: b.records.map((r) =>
                r.id === record.id ? { ...r, employeeId: empId, status: "submitted" as const, hasConflict: false, errorMessage: undefined } : r,
              ),
            }
            : b,
        ),
      );

      setSelectedConflictModal(null);
      setSuccessToast(`Updated existing daily wage record for ${record.employeeName} on ${record.date}`);
      fetchWagesData();
    } catch (err: any) {
      setError(err?.message || "Failed to update conflicting wage entry.");
    } finally {
      setCsvSubmittingId(null);
    }
  };

  const handleSkipConflict = () => {
    if (!selectedConflictModal) return;
    const { record, batchId } = selectedConflictModal;
    setCsvBatches((prev) =>
      prev.map((b) =>
        b.id === batchId
          ? {
            ...b,
            records: b.records.map((r) =>
              r.id === record.id ? { ...r, status: "skipped" as const } : r,
            ),
          }
          : b,
      ),
    );
    setSelectedConflictModal(null);
    setSuccessToast(`Skipped entry for ${record.employeeName} on ${record.date}`);
  };

  const handleRemoveBatch = (batchId: string) => {
    setCsvBatches((prev) => prev.filter((b) => b.id !== batchId));
    setSuccessToast("Batch removed from view.");
  };

  const handleClearSavedFromBatch = (batchId: string) => {
    setCsvBatches((prev) =>
      prev
        .map((b) => {
          if (b.id !== batchId) return b;
          return {
            ...b,
            records: b.records.filter((r) => r.status !== "submitted"),
          };
        })
        .filter((b) => b.records.length > 0),
    );
    setSuccessToast("Cleared saved entries from batch view.");
  };

  const handleClearAllSaved = () => {
    setCsvBatches((prev) =>
      prev
        .map((b) => ({
          ...b,
          records: b.records.filter((r) => r.status !== "submitted"),
        }))
        .filter((b) => b.records.length > 0),
    );
    setSuccessToast("Cleared all saved entries from CSV view.");
  };

  const handleRemoveRecord = (recordId: string, batchId: string) => {
    setCsvBatches((prev) =>
      prev.map((b) =>
        b.id === batchId
          ? { ...b, records: b.records.filter((r) => r.id !== recordId) }
          : b,
      ),
    );
  };

  return (
    <div className="min-h-screen bg-slate-50/50 pb-24 text-slate-900">
      {/* ─── Top Header Banner ─────────────────────────────────── */}
      <div className="border-b border-slate-200/80 bg-white/80 backdrop-blur-md sticky top-0 z-20">
        <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            {/* Title & Badge */}
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-tr from-amber-600 via-amber-500 to-amber-400 text-white shadow-lg shadow-amber-500/25 ring-1 ring-black/5">
                <Coins size={24} className="stroke-[2.2]" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-xl font-bold tracking-tight text-slate-950">Daily Wages Register</h1>
                  <span className="inline-flex items-center rounded-md bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700 ring-1 ring-inset ring-amber-600/20">
                    HRM · Daily Work Logs
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  Technician work logs, hourly rates, daily overtime, disbursements & running ledgers
                </p>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={fetchWagesData}
                disabled={loading}
                className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 shadow-sm transition"
                title="Refresh data"
              >
                <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
              </button>

              <input
                type="file"
                ref={csvFileInputRef}
                accept=".csv"
                onChange={handleFileInputChange}
                className="hidden"
              />
            </div>
          </div>

          {/* Sub Navigation Tabs */}
          <div className="mt-4 flex gap-1 border-t border-slate-200/60 pt-3">
            {[
              { id: "dashboard", label: "Dashboard", icon: Users },
              { id: "csv", label: "CSV Entry", icon: FileSpreadsheet },
              { id: "daily", label: "Daily Logs Register", icon: CalendarDays },
              { id: "payments", label: "Disbursements & Payments", icon: CreditCard },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${isActive
                      ? "bg-slate-900 text-white shadow-sm"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                >
                  <Icon size={14} className={isActive ? "text-amber-400" : "text-slate-400"} />
                  {tab.label}
                  {tab.id === "csv" && totalPendingCsv > 0 && (
                    <span className="ml-1 rounded-full bg-amber-500/20 px-1.5 py-0.2 text-[10px] font-bold text-amber-700">
                      {totalPendingCsv}
                    </span>
                  )}
                  {tab.id === "daily" && dailyEntries.length > 0 && (
                    <span className="ml-1 rounded-full bg-slate-200/60 px-1.5 py-0.2 text-[10px] text-slate-700">
                      {dailyEntries.length}
                    </span>
                  )}
                  {tab.id === "payments" && payments.length > 0 && (
                    <span className="ml-1 rounded-full bg-slate-200/60 px-1.5 py-0.2 text-[10px] text-slate-700">
                      {payments.length}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ─── Toast Notification ─────────────────────────────────── */}
      {successToast && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 rounded-2xl bg-slate-900 px-4 py-3 text-sm font-medium text-white shadow-2xl ring-1 ring-white/10 animate-[fadeInUp_0.2s_ease-out]">
          <CheckCircle2 size={18} className="text-emerald-400 shrink-0" />
          <span>{successToast}</span>
        </div>
      )}

      {/* ─── Main Content ───────────────────────────────────────── */}
      <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8 space-y-6">
        {/* Error Alert */}
        {error && (
          <div className="flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <AlertCircle size={18} className="shrink-0 text-red-600" />
            <p className="flex-1">{error}</p>
            <button
              onClick={() => setError(null)}
              className="text-red-500 hover:text-red-700"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {/* ─── TAB 1: DASHBOARD (Similar to Salary / Payroll Management) ─ */}
        {activeTab === "dashboard" && (
          <div className="space-y-6">
            {/* Month Slider & Navigation Bar */}
            <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:flex-row md:items-center md:justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <CalendarDays size={18} className="text-amber-600" />
                  <h2 className="text-sm font-bold text-slate-900">Monthly Payroll & Wages Period</h2>
                  <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 border border-amber-200">
                    {MONTH_NAMES[selectedMonth - 1]} {selectedYear}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Showing derived wage accruals, monthly expense disbursements, and net balances for {MONTH_NAMES[selectedMonth - 1]} {selectedYear}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Month Stepper */}
                <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 shadow-sm p-1">
                  <button
                    type="button"
                    onClick={() => changeMonth(-1)}
                    className="rounded-lg p-1.5 text-slate-600 hover:bg-white hover:shadow-xs transition"
                    title="Previous month"
                  >
                    <ChevronRight size={16} className="rotate-180" />
                  </button>
                  <div className="flex items-center gap-1.5 px-3 text-xs font-bold text-slate-800">
                    <span>
                      {MONTH_NAMES[selectedMonth - 1]} {selectedYear}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => changeMonth(1)}
                    className="rounded-lg p-1.5 text-slate-600 hover:bg-white hover:shadow-xs transition"
                    title="Next month"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>

                {/* Year Selector */}
                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm focus:border-amber-500 focus:outline-none"
                >
                  {[2024, 2025, 2026, 2027].map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>

                {/* Month Dropdown */}
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(Number(e.target.value))}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm focus:border-amber-500 focus:outline-none"
                >
                  {MONTH_NAMES.map((name, idx) => (
                    <option key={name} value={idx + 1}>
                      {name}
                    </option>
                  ))}
                </select>

                {/* Jump to Current Month */}
                <button
                  type="button"
                  onClick={() => {
                    const today = new Date();
                    setSelectedYear(today.getFullYear());
                    setSelectedMonth(today.getMonth() + 1);
                  }}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-sm transition"
                >
                  Current Month
                </button>
              </div>
            </div>

            {/* ─── Top KPI Cards ────────────────────────────────────── */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {/* Payroll This Month */}
              <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm hover:shadow-md transition">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Payroll ({MONTH_NAMES[selectedMonth - 1].slice(0, 3)})
                  </span>
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                    <Coins size={16} />
                  </div>
                </div>
                <div className="mt-2 text-2xl font-bold tracking-tight text-slate-950">
                  {formatINR(dashboardData?.kpis.totalGrossWages || 0)}
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                  <span>Standard + Overtime Accruals</span>
                </div>
              </div>

              {/* Net Earned */}
              <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm hover:shadow-md transition">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Net Earned ({MONTH_NAMES[selectedMonth - 1].slice(0, 3)})
                  </span>
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                    <FileCheck2 size={16} />
                  </div>
                </div>
                <div className="mt-2 text-2xl font-bold tracking-tight text-blue-900">
                  {formatINR(dashboardData?.kpis.totalNetWages || 0)}
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                  <span>After advances & deductions</span>
                </div>
              </div>

              {/* Paid This Month */}
              <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm hover:shadow-md transition">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Paid ({MONTH_NAMES[selectedMonth - 1].slice(0, 3)})
                  </span>
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                    <CreditCard size={16} />
                  </div>
                </div>
                <div className="mt-2 text-2xl font-bold tracking-tight text-emerald-800">
                  {formatINR(dashboardData?.kpis.totalPaid || 0)}
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-xs text-emerald-600 font-medium">
                  <span>From Expense Register (Wages)</span>
                </div>
              </div>

              {/* Due Amount / Outstanding Balance */}
              <div className="relative overflow-hidden rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-500/10 via-amber-500/5 to-transparent p-4 shadow-sm hover:shadow-md transition">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-amber-900">
                    Total Due Amount (All-time)
                  </span>
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-600 text-white shadow-sm">
                    <ArrowUpRight size={16} />
                  </div>
                </div>
                <div className="mt-2 text-2xl font-bold tracking-tight text-amber-950">
                  {formatINR(dashboardData?.kpis.totalOutstandingDue || 0)}
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-xs text-amber-800">
                  <span>Net Balance Due to Staff</span>
                </div>
              </div>

              {/* Active Technicians & Total Hours */}
              <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm hover:shadow-md transition">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Staff & Net Worked
                  </span>
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-purple-50 text-purple-700">
                    <Clock size={16} />
                  </div>
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-2xl font-bold text-slate-950">
                    {dashboardData?.kpis.activeTechniciansCount || 0}
                  </span>
                  <span className="text-xs text-slate-500 font-medium">technicians</span>
                  <span className="ml-auto text-sm font-semibold text-purple-700">
                    {dashboardData?.kpis.totalHoursWorked || 0} hrs
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                  <span>Hours logged this month</span>
                </div>
              </div>
            </div>

            {/* Technicians Table Card */}
            <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
              <div className="flex flex-col gap-3 p-4 border-b border-slate-200 sm:flex-row sm:items-center sm:justify-between bg-slate-50/50">
                <div className="flex items-center gap-3">
                  <div className="relative">
                    <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search technician by name or ID..."
                      className="w-72 rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-4 text-xs font-medium text-slate-800 placeholder-slate-400 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                    />
                  </div>
                </div>
                <div className="text-xs font-medium text-slate-500">
                  Showing {dashboardData?.technicians.length || 0} active wage staff
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 border-b border-slate-200 uppercase font-semibold text-slate-500 tracking-wider">
                    <tr>
                      <th className="px-4 py-3.5">Employee</th>
                      <th className="px-4 py-3.5">Hourly Rate</th>
                      <th className="px-4 py-3.5">Opening Balance</th>
                      <th className="px-4 py-3.5">Payroll This Month</th>
                      <th className="px-4 py-3.5">Paid This Month</th>
                      <th className="px-4 py-3.5">Net Amount</th>
                      <th className="px-4 py-3.5">Paid Amount</th>
                      <th className="px-4 py-3.5 text-right">Due Amount</th>
                      <th className="px-4 py-3.5">Net Worked (All-Time)</th>
                      <th className="px-4 py-3.5 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {loading ? (
                      <tr>
                        <td colSpan={10} className="px-4 py-12 text-center text-slate-400">
                          <RefreshCw size={20} className="mx-auto mb-2 animate-spin text-amber-600" />
                          Loading wages dashboard...
                        </td>
                      </tr>
                    ) : dashboardData?.technicians.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="px-4 py-12 text-center text-slate-500">
                          <Users size={32} className="mx-auto mb-2 text-slate-300" />
                          No wages records found. Log daily work entries or configure technician wage profiles.
                        </td>
                      </tr>
                    ) : (
                      dashboardData?.technicians.map((t) => (
                        <tr
                          key={t.employeeId}
                          onClick={() => handleOpenEmployeeModal(t.employeeId)}
                          className="hover:bg-slate-50/80 cursor-pointer transition group"
                        >
                          {/* Employee */}
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-amber-600 to-amber-500 font-bold text-white text-xs shadow-xs">
                                {t.name.slice(0, 2).toUpperCase()}
                              </div>
                              <div>
                                <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                                  <span className="group-hover:text-blue-700 transition">{t.name}</span>
                                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-mono text-slate-600">
                                    {t.formattedId}
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                                  <span>{t.role || "Technician"}</span>
                                  <span className="rounded-full bg-slate-100 px-1.5 py-0.2 text-[9px] font-medium text-slate-600">
                                    {t.status || "Working"}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Hourly Rate */}
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900">
                              {formatINR(t.hourlyRate)} / hr
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {t.standardDailyHours || 8}h std/day
                            </div>
                          </td>

                          {/* Opening Balance */}
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900">
                              {t.openingBalance !== 0 ? formatINR(t.openingBalance) : "—"}
                            </div>
                            {t.openingBalance !== 0 && t.openingBalanceDate && (
                              <div className="text-[10px] text-slate-400">as of {t.openingBalanceDate}</div>
                            )}
                          </td>

                          {/* Payroll This Month */}
                          <td className="px-4 py-3 font-semibold text-slate-900">
                            {formatINR(t.payrollThisMonth)}
                            <div className="text-[10px] text-slate-400 font-normal">
                              {t.monthHours} hrs ({t.monthDaysWorked}d)
                            </div>
                          </td>

                          {/* Paid This Month */}
                          <td className="px-4 py-3 font-semibold text-emerald-800">
                            {formatINR(t.paidThisMonth)}
                          </td>

                          {/* Net Amount (Lifetime Accrued) */}
                          <td className="px-4 py-3 font-semibold text-purple-900">
                            {formatINR(t.netAmount)}
                          </td>

                          {/* Paid Amount (Lifetime Paid) */}
                          <td className="px-4 py-3 font-semibold text-emerald-800">
                            {formatINR(t.paidAmount)}
                          </td>

                          {/* Due Amount (Net Balance Due) */}
                          <td className="px-4 py-3 text-right">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${t.dueAmount > 0
                                  ? "bg-amber-100 text-amber-800 ring-1 ring-amber-600/20"
                                  : t.dueAmount < 0
                                    ? "bg-blue-100 text-blue-800"
                                    : "bg-emerald-100 text-emerald-800"
                                }`}
                            >
                              {formatINR(t.dueAmount)}
                            </span>
                          </td>

                          {/* Net Worked All-Time */}
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900">
                              {t.netWorkedAllTime} hrs
                            </div>
                            <div className="text-[10px] text-slate-400">Total lifetime logged</div>
                          </td>

                          {/* Actions */}
                          <td className="px-4 py-3 text-center" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleOpenEmployeeModal(t.employeeId)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition shadow-2xs"
                                title="View Employee Record & Ledger"
                              >
                                <Eye size={13} className="text-slate-500" />
                                <span>View</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenLogModal(t.employeeId)}
                                className="rounded-lg p-1 text-amber-600 hover:bg-amber-50 transition"
                                title="Log Daily Wage"
                              >
                                <Plus size={15} />
                              </button>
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

        {/* ─── TAB 2: CSV ENTRY (Batch Sync) ───────────────── */}
        {activeTab === "csv" && (
          <div className="space-y-6">
            {/* Header Banner */}
            <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:flex-row md:items-center md:justify-between">
              <div className="flex items-start gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-tr from-amber-600 to-amber-500 text-white shadow-md shadow-amber-500/20">
                  <FileSpreadsheet size={22} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold text-slate-900">CSV Daily Wages Sync</h2>
                    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 border border-amber-200">
                      CSV Batch Processing
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Import daily attendance and wage calculations from CSV files. Uploaded batches are organized chronologically with newest on top. Every employee must have a unique record for each date.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => csvFileInputRef.current?.click()}
                  disabled={isProcessingCsv}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-amber-700 transition"
                >
                  <FileUp size={15} />
                  {isProcessingCsv ? "Processing CSV..." : "Upload CSV File"}
                </button>

                {totalSubmittedCsv > 0 && (
                  <button
                    type="button"
                    onClick={handleClearAllSaved}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition"
                    title="Remove all submitted/saved records across all batches from view"
                  >
                    <CheckCircle2 size={13} className="text-emerald-600" />
                    Clear Saved Entries ({totalSubmittedCsv})
                  </button>
                )}

                {csvBatches.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm("Are you sure you want to clear all CSV batches from view?")) {
                        setCsvBatches([]);
                        setSuccessToast("All batches cleared.");
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition"
                  >
                    <Trash2 size={13} />
                    Clear All Batches
                  </button>
                )}
              </div>
            </div>

            {/* Empty State / Dropzone when no batches loaded */}
            {csvBatches.length === 0 && (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  const file = e.dataTransfer.files?.[0];
                  if (file) {
                    const reader = new FileReader();
                    reader.onload = (event) => {
                      const content = event.target?.result as string;
                      if (content) processCsvFile(content, file.name);
                    };
                    reader.readAsText(file);
                  }
                }}
                className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-white p-12 text-center shadow-sm hover:border-amber-400 hover:bg-amber-50/20 transition cursor-pointer"
                onClick={() => csvFileInputRef.current?.click()}
              >
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 shadow-inner mb-4">
                  <UploadCloud size={28} />
                </div>
                <h3 className="text-sm font-bold text-slate-900">
                  Drop your Payroll & Daily Wages CSV here, or click to browse
                </h3>
                <p className="mt-1 max-w-md text-xs text-slate-500">
                  Upload daily attendance and wages CSV file (supported columns: Project, From, To, Employee ID, Employee Name, Hourly Wage, Standard Worked Hours, Overtime Hours, Gross Pay, To Pay).
                </p>
                <div className="mt-5 flex items-center justify-center">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      csvFileInputRef.current?.click();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-slate-800 transition"
                  >
                    <FileUp size={14} />
                    Select CSV File
                  </button>
                </div>
              </div>
            )}

            {/* Batches Rendered Chronologically: Newest on Top, Oldest Below */}
            {csvBatches.length > 0 && (
              <div className="space-y-6">
                {csvBatches.map((batch, batchIdx) => {
                  const total = batch.records.length;
                  const pending = batch.records.filter((r) => r.status === "pending").length;
                  const conflicts = batch.records.filter((r) => r.status === "conflict").length;
                  const submitted = batch.records.filter((r) => r.status === "submitted").length;
                  const errors = batch.records.filter((r) => r.status === "error").length;
                  const isSubmittingBatch = csvSubmittingId === `batch-${batch.id}`;

                  return (
                    <div
                      key={batch.id}
                      className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden"
                    >
                      {/* Batch Header Card */}
                      <div className="flex flex-col gap-3 p-4 border-b border-slate-200 sm:flex-row sm:items-center sm:justify-between bg-slate-50/70">
                        <div className="flex flex-wrap items-center gap-3">
                          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                            <FileSpreadsheet size={18} />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="text-sm font-bold text-slate-950">{batch.filename}</h3>
                              {batchIdx === 0 && (
                                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 border border-emerald-200">
                                  Newest Upload
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500">
                              Uploaded {new Date(batch.uploadedAt).toLocaleString()} · Batch ID: {batch.id}
                            </p>
                          </div>
                        </div>

                        {/* Batch Stats & Actions */}
                        <div className="flex flex-wrap items-center gap-2">
                          {/* Stats Badges */}
                          <div className="flex items-center gap-1.5 mr-2">
                            <span className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700">
                              Total: {total}
                            </span>
                            {pending > 0 && (
                              <span className="rounded-lg bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-700 border border-amber-200">
                                Pending: {pending}
                              </span>
                            )}
                            {conflicts > 0 && (
                              <span className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-bold text-rose-700 border border-rose-200">
                                <AlertTriangle size={12} />
                                Conflicts: {conflicts}
                              </span>
                            )}
                            {errors > 0 && (
                              <span className="inline-flex items-center gap-1 rounded-lg bg-red-100 px-2 py-1 text-[11px] font-bold text-red-700 border border-red-300">
                                <AlertTriangle size={12} />
                                Errors: {errors}
                              </span>
                            )}
                            {submitted > 0 && (
                              <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 border border-emerald-200">
                                <CheckCircle2 size={12} />
                                Submitted: {submitted}
                              </span>
                            )}
                          </div>

                          {/* 3 Top Action Buttons */}
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {/* Submit New */}
                            <button
                              type="button"
                              onClick={() => handleSubmitBatchCsv(batch.id, "new")}
                              disabled={isSubmittingBatch}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50 transition"
                              title="Submit only new wage records that do not exist in the database yet"
                            >
                              {isSubmittingBatch ? (
                                <RefreshCw size={13} className="animate-spin" />
                              ) : (
                                <CheckCircle2 size={13} className="text-emerald-400" />
                              )}
                              Submit New
                            </button>

                            {/* Sync Updates */}
                            <button
                              type="button"
                              onClick={() => handleSubmitBatchCsv(batch.id, "updates")}
                              disabled={isSubmittingBatch}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-amber-700 disabled:opacity-50 transition"
                              title="Update and overwrite existing wage records in the database with these values"
                            >
                              {isSubmittingBatch ? (
                                <RefreshCw size={13} className="animate-spin" />
                              ) : (
                                <RefreshCw size={13} />
                              )}
                              Sync Updates
                            </button>

                            {/* Submit All */}
                            <button
                              type="button"
                              onClick={() => handleSubmitBatchCsv(batch.id, "all")}
                              disabled={isSubmittingBatch}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50 transition"
                              title="Submit all records in this batch, inserting new ones and updating existing ones"
                            >
                              <UploadCloud size={13} className="text-blue-600" />
                              Submit All
                            </button>
                          </div>

                          {/* Clear Saved Records from this batch */}
                          {submitted > 0 && (
                            <button
                              type="button"
                              onClick={() => handleClearSavedFromBatch(batch.id)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition"
                              title="Clear saved records from this batch view"
                            >
                              <CheckCircle2 size={13} className="text-emerald-600" />
                              Clear Saved ({submitted})
                            </button>
                          )}

                          {/* Remove Batch */}
                          <button
                            type="button"
                            onClick={() => handleRemoveBatch(batch.id)}
                            className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-50 hover:text-rose-600 transition"
                            title="Remove batch from view"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>

                      {/* Records Table */}
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs text-slate-700">
                          <thead className="bg-slate-50/80 border-b border-slate-200 uppercase font-semibold text-slate-500 tracking-wider">
                            <tr>
                              <th className="px-4 py-3">Status</th>
                              <th className="px-4 py-3">Date</th>
                              <th className="px-4 py-3">Employee</th>
                              <th className="px-4 py-3">Project</th>
                              <th className="px-4 py-3 text-right">Hours</th>
                              <th className="px-4 py-3 text-right">Rate</th>
                              <th className="px-4 py-3 text-right">Gross Pay</th>
                              <th className="px-4 py-3 text-right">Net Wage</th>
                              <th className="px-4 py-3 text-center">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 font-medium">
                            {batch.records.map((rec) => {
                              const isRowSubmitting = csvSubmittingId === rec.id;

                              return (
                                <tr
                                  key={rec.id}
                                  className={`transition hover:bg-slate-50/80 ${rec.status === "conflict"
                                      ? "bg-rose-50/20"
                                      : rec.status === "submitted"
                                        ? "bg-emerald-50/15"
                                        : ""
                                    }`}
                                >
                                  {/* Status */}
                                  <td className="px-4 py-3">
                                    {rec.status === "error" && (
                                      <span
                                        className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800 border border-rose-300"
                                        title={rec.errorMessage || "Submission failed"}
                                      >
                                        <AlertTriangle size={11} />
                                        Failed
                                      </span>
                                    )}
                                    {rec.status === "conflict" && (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 border border-rose-200">
                                        <AlertTriangle size={11} />
                                        Duplicate Entry
                                      </span>
                                    )}
                                    {rec.status === "pending" && (
                                      <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 border border-amber-200">
                                        Pending
                                      </span>
                                    )}
                                    {rec.status === "submitted" && (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 border border-emerald-200">
                                        <CheckCircle2 size={11} />
                                        Submitted
                                      </span>
                                    )}
                                    {rec.status === "skipped" && (
                                      <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                                        Skipped
                                      </span>
                                    )}
                                  </td>

                                  {/* Date */}
                                  <td className="px-4 py-3 text-slate-900 font-semibold whitespace-nowrap">
                                    {displayDate(rec.date)}
                                  </td>

                                  {/* Employee */}
                                  <td className="px-4 py-3">
                                    <div className="flex items-center gap-2">
                                      <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-100 text-amber-800 text-[11px] font-bold">
                                        {rec.employeeName.charAt(0).toUpperCase()}
                                      </div>
                                      <div>
                                        <div className="font-semibold text-slate-900">{rec.employeeName}</div>
                                        <div className="text-[10px] text-slate-400 font-mono">
                                          {rec.employeeCode || `RCX${String(rec.employeeNumber || "").padStart(5, "0")}`}
                                        </div>
                                      </div>
                                    </div>
                                  </td>

                                  {/* Project */}
                                  <td className="px-4 py-3">
                                    {rec.projectCode ? (
                                      <div>
                                        <span className="inline-flex items-center rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 border border-blue-200">
                                          {rec.projectCode}
                                        </span>
                                        <div className="text-[11px] text-slate-600 line-clamp-1 mt-0.5">
                                          {rec.projectName || "Project"}
                                        </div>
                                      </div>
                                    ) : (
                                      <span className="text-slate-400 italic">General / Unassigned</span>
                                    )}
                                  </td>

                                  {/* Hours */}
                                  <td className="px-4 py-3 text-right">
                                    <span className="font-bold text-slate-900">{rec.totalHours} hrs</span>
                                    <div className="text-[10px] text-slate-400">
                                      {rec.standardHours}h std {rec.overtimeHours > 0 ? `+ ${rec.overtimeHours}h OT` : ""}
                                    </div>
                                  </td>

                                  {/* Hourly Rate */}
                                  <td className="px-4 py-3 text-right text-slate-700 font-medium">
                                    {formatINR(rec.hourlyRate)}/hr
                                  </td>

                                  {/* Gross Pay */}
                                  <td className="px-4 py-3 text-right font-semibold text-slate-900">
                                    {formatINR(rec.grossWage)}
                                  </td>

                                  {/* Net Wage */}
                                  <td className="px-4 py-3 text-right font-bold text-emerald-700">
                                    {formatINR(rec.netWage)}
                                  </td>

                                  {/* Action */}
                                  <td className="px-4 py-3 text-center">
                                    <div className="flex items-center justify-center gap-1.5">
                                      {/* If already present or has conflict: Show UPDATE button */}
                                      {(rec.hasConflict || rec.status === "conflict") ? (
                                        <button
                                          type="button"
                                          onClick={() => handleSubmitSingleCsv(rec, batch.id, true)}
                                          disabled={isRowSubmitting}
                                          className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white shadow-xs hover:bg-amber-700 transition"
                                          title="Record already exists in database. Click to update/overwrite."
                                        >
                                          {isRowSubmitting ? (
                                            <RefreshCw size={11} className="animate-spin" />
                                          ) : (
                                            <RefreshCw size={11} />
                                          )}
                                          Update
                                        </button>
                                      ) : (rec.status === "pending" || rec.status === "error") ? (
                                        <button
                                          type="button"
                                          onClick={() => handleSubmitSingleCsv(rec, batch.id, false)}
                                          disabled={isRowSubmitting}
                                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-white shadow-xs transition ${
                                            rec.status === "error"
                                              ? "bg-rose-600 hover:bg-rose-700"
                                              : "bg-blue-600 hover:bg-blue-700"
                                          }`}
                                          title={rec.errorMessage || "Submit record"}
                                        >
                                          {isRowSubmitting ? (
                                            <RefreshCw size={11} className="animate-spin" />
                                          ) : (
                                            <Check size={12} />
                                          )}
                                          {rec.status === "error" ? "Retry" : "Submit"}
                                        </button>
                                      ) : null}

                                      {rec.status === "submitted" && (
                                        <div className="flex items-center gap-1">
                                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                                            <Check size={11} />
                                            Saved
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() => handleSubmitSingleCsv(rec, batch.id, true)}
                                            disabled={isRowSubmitting}
                                            className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-medium text-slate-500 hover:text-amber-700 hover:bg-amber-50 transition"
                                            title="Update and re-sync this entry in database"
                                          >
                                            <RefreshCw size={10} />
                                            Update
                                          </button>
                                        </div>
                                      )}

                                      <button
                                        type="button"
                                        onClick={() => handleRemoveRecord(rec.id, batch.id)}
                                        className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-rose-600 transition"
                                        title="Remove entry"
                                      >
                                        <X size={13} />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* ─── Conflict Review Modal (Old vs New Side-by-side) ───── */}
            {selectedConflictModal && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm animate-[fadeIn_0.15s_ease-out]">
                <div className="relative w-full max-w-3xl rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
                  {/* Modal Header */}
                  <div className="flex items-start justify-between border-b border-slate-200 p-5 bg-gradient-to-r from-rose-50/50 via-amber-50/30 to-white">
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-rose-100 text-rose-700 shadow-xs">
                        <AlertTriangle size={20} />
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-slate-950">
                          Duplicate Entry Detected: Unique Daily Record Required
                        </h3>
                        <p className="text-xs text-slate-600 mt-0.5">
                          <span className="font-semibold text-slate-900">
                            {selectedConflictModal.record.employeeName}
                          </span>{" "}
                          ({selectedConflictModal.record.employeeCode}) already has a wage record on{" "}
                          <span className="font-semibold text-slate-900">
                            {displayDate(selectedConflictModal.record.date)}
                          </span>
                          . Review the comparison below to decide whether to update the database.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedConflictModal(null)}
                      className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
                    >
                      <X size={18} />
                    </button>
                  </div>

                  {/* Modal Comparison Body */}
                  <div className="flex-1 overflow-y-auto p-6 space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Existing DB Record (Old) */}
                      <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
                        <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-200/80 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                            Existing Database Record (Old)
                          </span>
                          <span className="text-[10px] text-slate-500 font-mono">
                            ID: {selectedConflictModal.record.conflictDetails?.id.slice(0, 8)}...
                          </span>
                        </div>

                        <div className="space-y-2 text-xs">
                          <div className="flex justify-between py-1 border-b border-slate-200/40">
                            <span className="text-slate-500">Date</span>
                            <span className="font-semibold text-slate-900">
                              {displayDate(selectedConflictModal.record.conflictDetails?.date || selectedConflictModal.record.date)}
                            </span>
                          </div>
                          <div className="flex justify-between py-1 border-b border-slate-200/40">
                            <span className="text-slate-500">Project</span>
                            <span className="font-semibold text-slate-900 text-right line-clamp-1 max-w-[180px]">
                              {selectedConflictModal.record.conflictDetails?.projectCode
                                ? `${selectedConflictModal.record.conflictDetails.projectCode} - ${selectedConflictModal.record.conflictDetails.projectName || ""}`
                                : "Unassigned"}
                            </span>
                          </div>
                          <div className="flex justify-between py-1 border-b border-slate-200/40">
                            <span className="text-slate-500">Standard / OT Hours</span>
                            <span className="font-semibold text-slate-900">
                              {selectedConflictModal.record.conflictDetails?.standardHours || 0}h std +{" "}
                              {selectedConflictModal.record.conflictDetails?.overtimeHours || 0}h OT (
                              {selectedConflictModal.record.conflictDetails?.totalHours || 0} hrs)
                            </span>
                          </div>
                          <div className="flex justify-between py-1 border-b border-slate-200/40">
                            <span className="text-slate-500">Hourly Rate</span>
                            <span className="font-semibold text-slate-900">
                              {formatINR(selectedConflictModal.record.conflictDetails?.hourlyRate || 0)}/hr
                            </span>
                          </div>
                          <div className="flex justify-between py-1 border-b border-slate-200/40">
                            <span className="text-slate-500">Gross Wage</span>
                            <span className="font-semibold text-slate-900">
                              {formatINR(selectedConflictModal.record.conflictDetails?.grossWage || 0)}
                            </span>
                          </div>
                          <div className="flex justify-between py-1 border-b border-slate-200/40">
                            <span className="text-slate-500">Deductions</span>
                            <span className="font-semibold text-rose-700">
                              {formatINR(selectedConflictModal.record.conflictDetails?.advanceDeduction || 0)}
                            </span>
                          </div>
                          <div className="flex justify-between py-1.5 bg-slate-100 rounded-lg px-2">
                            <span className="font-bold text-slate-700">Net Wage</span>
                            <span className="font-bold text-emerald-800">
                              {formatINR(selectedConflictModal.record.conflictDetails?.netWage || 0)}
                            </span>
                          </div>
                          <div className="flex justify-between py-1 text-[11px] text-slate-500">
                            <span>Status</span>
                            <span className="uppercase font-semibold text-slate-700">
                              {selectedConflictModal.record.conflictDetails?.status || "APPROVED"}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* New Record from CSV (New) */}
                      <div className="rounded-2xl border-2 border-amber-300 bg-amber-50/20 p-4 space-y-3">
                        <div className="flex items-center justify-between border-b border-amber-200/80 pb-2">
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                            New Record from CSV (New)
                          </span>
                          <span className="text-[10px] text-amber-700 font-medium">
                            From: {selectedConflictModal.record.batchFilename}
                          </span>
                        </div>

                        <div className="space-y-2 text-xs">
                          <div className="flex justify-between py-1 border-b border-amber-100">
                            <span className="text-slate-500">Date</span>
                            <span className="font-semibold text-slate-900">
                              {displayDate(selectedConflictModal.record.date)}
                            </span>
                          </div>
                          <div className="flex justify-between py-1 border-b border-amber-100">
                            <span className="text-slate-500">Project</span>
                            <span className="font-semibold text-slate-900 text-right line-clamp-1 max-w-[180px]">
                              {selectedConflictModal.record.projectCode
                                ? `${selectedConflictModal.record.projectCode} - ${selectedConflictModal.record.projectName || ""}`
                                : "Unassigned"}
                            </span>
                          </div>
                          <div className="flex justify-between py-1 border-b border-amber-100">
                            <span className="text-slate-500">Standard / OT Hours</span>
                            <span className="font-semibold text-slate-900">
                              {selectedConflictModal.record.standardHours}h std +{" "}
                              {selectedConflictModal.record.overtimeHours}h OT (
                              {selectedConflictModal.record.totalHours} hrs)
                            </span>
                          </div>
                          <div className="flex justify-between py-1 border-b border-amber-100">
                            <span className="text-slate-500">Hourly Rate</span>
                            <span className="font-semibold text-slate-900">
                              {formatINR(selectedConflictModal.record.hourlyRate)}/hr
                            </span>
                          </div>
                          <div className="flex justify-between py-1 border-b border-amber-100">
                            <span className="text-slate-500">Gross Wage</span>
                            <span className="font-semibold text-slate-900">
                              {formatINR(selectedConflictModal.record.grossWage)}
                            </span>
                          </div>
                          <div className="flex justify-between py-1 border-b border-amber-100">
                            <span className="text-slate-500">Deductions</span>
                            <span className="font-semibold text-rose-700">
                              {formatINR(selectedConflictModal.record.advanceDeduction)}
                            </span>
                          </div>
                          <div className="flex justify-between py-1.5 bg-amber-100/60 rounded-lg px-2">
                            <span className="font-bold text-amber-900">Net Wage</span>
                            <span className="font-bold text-emerald-800">
                              {formatINR(selectedConflictModal.record.netWage)}
                            </span>
                          </div>
                          <div className="flex justify-between py-1 text-[11px] text-slate-500">
                            <span>Status</span>
                            <span className="font-semibold text-amber-700">Pending Import</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Modal Footer Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/70 p-4">
                    <span className="text-xs text-slate-500">
                      Choosing &quot;Confirm &amp; Update&quot; overwrites the existing database record.
                    </span>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedConflictModal(null)}
                        className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                      >
                        Cancel
                      </button>

                      <button
                        type="button"
                        onClick={handleSkipConflict}
                        className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition"
                      >
                        Skip CSV Entry (Keep Old)
                      </button>

                      <button
                        type="button"
                        onClick={handleConfirmConflictUpdate}
                        disabled={csvSubmittingId === selectedConflictModal.record.id}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-amber-700 transition"
                      >
                        {csvSubmittingId === selectedConflictModal.record.id ? (
                          <>
                            <RefreshCw size={13} className="animate-spin" />
                            Updating...
                          </>
                        ) : (
                          <>
                            <Check size={14} />
                            Confirm &amp; Update Database Record
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ─── TAB 2: DAILY LOGS REGISTER ─────────────────────────── */}
        {activeTab === "daily" && (
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden space-y-4">
            {/* Filter Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 border-b border-slate-200 bg-slate-50/50">
              <div className="flex flex-wrap items-center gap-2">
                {/* Specific Date Filter */}
                <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 shadow-sm">
                  <span className="text-slate-400 font-medium">Date:</span>
                  <input
                    type="date"
                    value={dailyFilterDate}
                    onChange={(e) => setDailyFilterDate(e.target.value)}
                    className="border-0 bg-transparent p-0 text-xs font-semibold text-slate-800 focus:outline-none"
                  />
                  {dailyFilterDate && (
                    <button
                      onClick={() => setDailyFilterDate("")}
                      className="text-slate-400 hover:text-slate-600"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                {/* Project Filter */}
                <select
                  value={dailyFilterProject}
                  onChange={(e) => setDailyFilterProject(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm focus:border-amber-500 focus:outline-none"
                >
                  <option value="">All Projects / Sites</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.projectId || p.projectCode ? `${p.projectId || p.projectCode} · ` : ""}
                      {p.name}
                    </option>
                  ))}
                </select>

                {/* Search */}
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search technician..."
                    className="w-48 rounded-xl border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs font-medium text-slate-800 placeholder-slate-400 focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenLogModal()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-amber-700 transition"
                >
                  <Plus size={14} />
                  Log Daily Wage
                </button>
              </div>
            </div>

            {/* Daily Entries Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 border-b border-slate-200 uppercase font-semibold text-slate-500 tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Technician</th>
                    <th className="px-4 py-3">Project / Site</th>
                    <th className="px-4 py-3">Hours (Std + OT)</th>
                    <th className="px-4 py-3">Hourly Rate</th>
                    <th className="px-4 py-3">Standard Wage</th>
                    <th className="px-4 py-3">OT / Off Day</th>
                    <th className="px-4 py-3">Gross Wage</th>
                    <th className="px-4 py-3">Deductions</th>
                    <th className="px-4 py-3 font-bold text-slate-900">Net Wage (To Pay)</th>
                    <th className="px-4 py-3">Remarks</th>
                    <th className="px-4 py-3 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={12} className="px-4 py-12 text-center text-slate-400">
                        <RefreshCw size={20} className="mx-auto mb-2 animate-spin text-amber-600" />
                        Loading daily logs...
                      </td>
                    </tr>
                  ) : dailyEntries.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="px-4 py-12 text-center text-slate-500">
                        <CalendarDays size={32} className="mx-auto mb-2 text-slate-300" />
                        No daily wages recorded for this period. Click "+ Log Daily Wage" above to record daily work.
                      </td>
                    </tr>
                  ) : (
                    dailyEntries.map((e) => (
                      <tr key={e.id} className="hover:bg-slate-50/70 transition">
                        <td className="px-4 py-3 font-semibold text-slate-900 whitespace-nowrap">
                          {displayDate(e.date)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{e.employee.name}</div>
                          <div className="text-[10px] font-mono text-slate-400">{e.formattedId}</div>
                        </td>
                        <td className="px-4 py-3">
                          {e.project ? (
                            <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                              <Building size={11} className="text-slate-400" />
                              {e.project.projectId || e.project.projectCode ? `${e.project.projectId || e.project.projectCode} · ` : ""}
                              {e.project.name}
                            </span>
                          ) : (
                            <span className="text-slate-400 italic">General Site</span>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className="font-semibold text-slate-900">{e.standardHours}h</span>
                          {e.overtimeHours > 0 && (
                            <span className="ml-1 rounded bg-purple-100 px-1.5 py-0.2 text-[10px] font-bold text-purple-700">
                              +{e.overtimeHours}h OT
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-700">
                          {formatINR(e.hourlyRate)}/hr
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-800">
                          {formatINR(e.standardWage)}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {e.overtimePay > 0 || e.offDayPay > 0 ? (
                            <span>{formatINR(e.overtimePay + e.offDayPay)}</span>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-900">
                          {formatINR(e.grossWage)}
                        </td>
                        <td className="px-4 py-3 text-red-600 font-medium">
                          {e.advanceDeduction > 0 || e.penalties > 0 ? (
                            <span>-{formatINR(e.advanceDeduction + e.penalties)}</span>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="px-4 py-3 font-bold text-amber-900">
                          {formatINR(e.netWage)}
                        </td>
                        <td className="px-4 py-3 text-slate-500 max-w-xs truncate">
                          {e.remarks || "—"}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleEditDailyEntry(e)}
                              className="rounded p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
                              title="Edit daily entry"
                            >
                              <Edit3 size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteConfirm({
                                  open: true,
                                  type: "daily",
                                  id: e.id,
                                  title: "Delete Daily Wage Entry",
                                  message: `Are you sure you want to delete the daily wage entry of ₹${e.netWage} for ${e.employee.name} on ${e.date}?`,
                                })
                              }
                              className="rounded p-1 text-red-400 hover:text-red-700 hover:bg-red-50 transition"
                              title="Delete daily entry"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ─── TAB 3: DISBURSEMENTS / PAYMENTS (Derived from Expense Records) ─ */}
        {activeTab === "payments" && (
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden space-y-4">
            <div className="p-4 border-b border-slate-200 bg-slate-50/50 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <CreditCard size={16} className="text-emerald-700" />
                  Derived Wage Disbursements & Payouts
                </h3>
                <p className="text-xs text-slate-500">
                  Derived automatically from finance expense records submitted upon technicians (Category:{" "}
                  <span className="font-semibold text-emerald-700">Wages</span>)
                </p>
              </div>

              <div className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
                <Shield size={14} className="text-emerald-600" />
                <span>Derived from Expense Register (Category: Wages)</span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 border-b border-slate-200 uppercase font-semibold text-slate-500 tracking-wider">
                  <tr>
                    <th className="px-4 py-3.5">Payment Date</th>
                    <th className="px-4 py-3.5">Technician</th>
                    <th className="px-4 py-3.5">Amount Disbursed</th>
                    <th className="px-4 py-3.5">Payment Mode</th>
                    <th className="px-4 py-3.5">Reference / Txn #</th>
                    <th className="px-4 py-3.5">Particulars / Remarks</th>
                    <th className="px-4 py-3.5 text-center">Status</th>
                    <th className="px-4 py-3.5 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payments.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-12 text-center text-slate-500">
                        <CreditCard size={32} className="mx-auto mb-2 text-slate-300" />
                        No wage disbursements recorded yet. Click "+ Record Wage Payment" above.
                      </td>
                    </tr>
                  ) : (
                    payments.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/70 transition">
                        <td className="px-4 py-3 font-semibold text-slate-900 whitespace-nowrap">
                          {displayDate(p.paymentDate)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">
                            {p.employee?.name || "Technician"}
                          </div>
                          <div className="text-[10px] font-mono text-slate-400">
                            {p.formattedId}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-bold text-emerald-800 text-sm">
                          {formatINR(p.amountPaid)}
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                            {p.paymentMode}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-500">
                          {p.referenceNumber || "—"}
                        </td>
                        <td className="px-4 py-3 text-slate-600 max-w-sm truncate">
                          {p.remarks || "Wage Disbursement"}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                            APPROVED
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteConfirm({
                                open: true,
                                type: "payment",
                                id: p.id,
                                title: "Delete Wage Disbursement",
                                message: `Are you sure you want to delete this disbursement of ₹${p.amountPaid} for ${p.employee?.name}? This will remove it from Expenses and update the technician's due balance.`,
                              })
                            }
                            className="rounded p-1 text-red-400 hover:text-red-700 hover:bg-red-50 transition"
                            title="Delete disbursement"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* ─── FULL RECORD POP-UP MODAL (Similar to Salary / Payroll Modal) ─ */}
      {selectedEmployeeId && selectedEmployee && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 overflow-y-auto"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSelectedEmployeeId(null);
          }}
        >
          <div className="w-full max-w-6xl xl:max-w-[1560px] 2xl:max-w-[1680px] rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-200">
            {/* 1. Modal Header (Matching Screenshot) */}
            <div className="border-b border-slate-200 bg-white px-6 py-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-tr from-blue-700 to-indigo-600 text-white font-extrabold text-xl shadow-md">
                  {selectedEmployee.name.substring(0, 2).toUpperCase()}
                </div>

                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-blue-700 font-mono">
                      {selectedEmployee.formattedId}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                      {selectedEmployee.status || "Working"}
                    </span>
                  </div>
                  <h2 className="text-xl font-bold tracking-tight text-slate-950 sm:text-2xl mt-0.5">
                    {selectedEmployee.name}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {selectedEmployee.role || "Technician"} • Hourly Rate: {formatINR(selectedEmployee.hourlyRate)}/hr • Standard: {selectedEmployee.standardDailyHours} hrs/day
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="text-right hidden sm:block">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 block">
                    Net Balance Due
                  </span>
                  <span
                    className={`text-2xl font-extrabold ${selectedEmployee.dueAmount > 0
                        ? "text-amber-800"
                        : selectedEmployee.dueAmount < 0
                          ? "text-blue-700"
                          : "text-emerald-800"
                      }`}
                  >
                    {formatINR(selectedEmployee.dueAmount)}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedEmployeeId(null)}
                  className="rounded-2xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* 2. Action Buttons Bar (Matching Screenshot) */}
            <div className="border-b border-slate-200 bg-slate-50/80 px-6 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenRevision(selectedEmployee)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-blue-800 transition whitespace-nowrap shrink-0"
                >
                  <Edit3 size={14} />
                  <span>Revision</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleOpenLogModal(selectedEmployee.employeeId)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 transition whitespace-nowrap shrink-0"
                >
                  <Plus size={14} />
                  <span>Log Daily Wage</span>
                </button>
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
                <Shield size={14} className="text-emerald-600" />
                <span>HRM & Wages Control</span>
              </div>
            </div>

            {/* 3. Inner Sub-Tabs (Matching Screenshot) */}
            <div className="border-b border-slate-200 bg-white px-6 flex gap-6 text-sm font-semibold overflow-x-auto">
              <button
                type="button"
                onClick={() => setModalTab("overview")}
                className={`py-3 border-b-2 transition whitespace-nowrap shrink-0 ${modalTab === "overview"
                    ? "border-blue-700 text-blue-700"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
              >
                Overview
              </button>

              <button
                type="button"
                onClick={() => setModalTab("disbursements")}
                className={`py-3 border-b-2 transition whitespace-nowrap shrink-0 ${modalTab === "disbursements"
                    ? "border-blue-700 text-blue-700"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
              >
                Disbursements ({modalPayments.length})
              </button>

              <button
                type="button"
                onClick={() => setModalTab("daily")}
                className={`py-3 border-b-2 transition whitespace-nowrap shrink-0 ${modalTab === "daily"
                    ? "border-blue-700 text-blue-700"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
              >
                Daily Wages ({modalDailyEntries.length})
              </button>

              <button
                type="button"
                onClick={() => setModalTab("statement")}
                className={`py-3 border-b-2 transition whitespace-nowrap shrink-0 ${modalTab === "statement"
                    ? "border-blue-700 text-blue-700"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
              >
                Financial Ledger
              </button>

              <button
                type="button"
                onClick={() => setModalTab("timeline")}
                className={`py-3 border-b-2 transition whitespace-nowrap shrink-0 ${modalTab === "timeline"
                    ? "border-blue-700 text-blue-700"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
              >
                Timeline ({modalTimeline.length})
              </button>
            </div>

            {/* 4. Sub-Tab Body Content */}
            <div className="flex-1 overflow-y-auto p-6 bg-slate-50/50">
              {modalDataLoading ? (
                <div className="py-12 text-center text-slate-400">
                  <RefreshCw size={24} className="mx-auto animate-spin mb-2 text-blue-600" />
                  Loading technician profile & ledger...
                </div>
              ) : (
                <>
                  {/* INNER TAB 1: OVERVIEW & PROFILE (Matching Screenshot) */}
                  {modalTab === "overview" && (
                    <div className="space-y-6">
                      {/* Financial Metric Cards (4 Cards matching screenshot) */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block">
                            Hourly Wage Rate
                          </span>
                          <span className="text-xl font-bold text-slate-900 mt-1 block">
                            {formatINR(selectedEmployee.hourlyRate)}/hr
                          </span>
                        </div>

                        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block">
                            Opening Balance Offset
                          </span>
                          <span className="text-xl font-bold text-slate-900 mt-1 block">
                            {formatINR(selectedEmployee.openingBalance)}
                          </span>
                          {selectedEmployee.openingBalanceDate && (
                            <span className="text-[11px] text-slate-400 mt-0.5 block">
                              as of {selectedEmployee.openingBalanceDate}
                            </span>
                          )}
                        </div>

                        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block">
                            Total Lifetime Accrued
                          </span>
                          <span className="text-xl font-bold text-purple-900 mt-1 block">
                            {formatINR(selectedEmployee.netAmount)}
                          </span>
                        </div>

                        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block">
                            Total Lifetime Paid
                          </span>
                          <span className="text-xl font-bold text-emerald-800 mt-1 block">
                            {formatINR(selectedEmployee.paidAmount)}
                          </span>
                        </div>
                      </div>

                      {/* Banking & Disbursement Account Details (Matching Screenshot) */}
                      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
                          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                            <Building size={16} className="text-blue-700" />
                            Banking & Disbursement Account Details
                          </h3>
                          <button
                            type="button"
                            onClick={() => handleOpenRevision(selectedEmployee)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition shadow-2xs"
                          >
                            <Edit3 size={12} />
                            <span>Edit Banking & Profile Details</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-y-4 gap-x-6 text-xs">
                          <div>
                            <span className="text-slate-400 block font-medium">Bank Name</span>
                            <span className="font-semibold text-slate-800 text-sm">
                              {selectedEmployee.bankName || "—"}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 block font-medium">Account Number</span>
                            <span className="font-semibold font-mono text-slate-800 text-sm">
                              {selectedEmployee.accountNumber || "—"}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 block font-medium">IFSC Code</span>
                            <span className="font-semibold font-mono text-slate-800 text-sm">
                              {selectedEmployee.ifscCode || "—"}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 block font-medium">Payment Method</span>
                            <span className="font-semibold text-slate-800">
                              {selectedEmployee.paymentMethod || "Bank Transfer"}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 block font-medium">Standard Daily Hours</span>
                            <span className="font-semibold text-slate-800">
                              {selectedEmployee.standardDailyHours || 8} hours per day
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 block font-medium">Net Worked Lifetime</span>
                            <span className="font-semibold text-purple-700 font-mono">
                              {selectedEmployee.netWorkedAllTime} hours
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* INNER TAB 2: DISBURSEMENTS (DERIVED FROM EXPENSE RECORDS) */}
                  {modalTab === "disbursements" && (
                    <div className="space-y-4">
                      <div className="rounded-2xl border border-blue-200/80 bg-blue-50/50 p-4 text-xs text-blue-900 flex items-start gap-3">
                        <Receipt size={18} className="text-blue-700 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-bold block text-blue-950">
                            Derived Wage Disbursements (Expense Records)
                          </span>
                          <span>
                            All wage disbursement records are derived automatically from finance expense records submitted upon this technician (Category: Wages). Manual creation or editing outside Expense register is prohibited to guarantee financial ledger integrity.
                          </span>
                        </div>
                      </div>

                      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs text-slate-600">
                            <thead className="border-b border-slate-100 bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
                              <tr>
                                <th className="py-3 pl-4 pr-2">Date</th>
                                <th className="px-3 py-3">Voucher Ref</th>
                                <th className="px-3 py-3">Payment Mode</th>
                                <th className="px-3 py-3">Particulars / Remarks</th>
                                <th className="px-3 py-3 text-center">Status</th>
                                <th className="py-3 pl-2 pr-4 text-right">Amount Disbursed</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {modalPayments.length === 0 ? (
                                <tr>
                                  <td colSpan={6} className="py-8 text-center text-slate-400">
                                    No disbursement expense records found for this technician.
                                  </td>
                                </tr>
                              ) : (
                                modalPayments.map((p) => (
                                  <tr key={p.id} className="hover:bg-slate-50 transition">
                                    <td className="py-2.5 pl-4 pr-2 font-semibold text-slate-900 whitespace-nowrap">
                                      {displayDate(p.paymentDate)}
                                    </td>
                                    <td className="px-3 py-2.5 font-mono text-slate-500">
                                      {p.referenceNumber || "—"}
                                    </td>
                                    <td className="px-3 py-2.5 font-medium text-slate-800">
                                      {p.paymentMode}
                                    </td>
                                    <td className="px-3 py-2.5 text-slate-600 max-w-sm truncate">
                                      {p.remarks || "Wage Disbursement"}
                                    </td>
                                    <td className="px-3 py-2.5 text-center">
                                      <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                                        APPROVED
                                      </span>
                                    </td>
                                    <td className="py-2.5 pl-2 pr-4 text-right font-bold text-emerald-800">
                                      {formatINR(p.amountPaid)}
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

                  {/* INNER TAB 3: DAILY WAGES (LOGGED WORK ENTRIES) */}
                  {modalTab === "daily" && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500">
                          {modalDailyEntries.length} daily work logs recorded
                        </span>
                        <button
                          type="button"
                          onClick={() => handleOpenLogModal(selectedEmployee.employeeId)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-amber-700 transition"
                        >
                          <Plus size={14} />
                          Log Daily Work
                        </button>
                      </div>

                      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs text-slate-600">
                            <thead className="border-b border-slate-100 bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
                              <tr>
                                <th className="py-3 pl-4 pr-2">Date</th>
                                <th className="px-3 py-3">Project / Site</th>
                                <th className="px-3 py-3">Hours (Std + OT)</th>
                                <th className="px-3 py-3">Hourly Rate</th>
                                <th className="px-3 py-3">Standard Wage</th>
                                <th className="px-3 py-3">OT Pay</th>
                                <th className="px-3 py-3">Gross Wage</th>
                                <th className="px-3 py-3">Deductions</th>
                                <th className="px-3 py-3 font-bold text-slate-900">Net To Pay</th>
                                <th className="px-3 py-3">Remarks</th>
                                <th className="py-3 pl-2 pr-4 text-center">Actions</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {modalDailyEntries.length === 0 ? (
                                <tr>
                                  <td colSpan={11} className="py-8 text-center text-slate-400">
                                    No daily wage entries logged yet for this technician.
                                  </td>
                                </tr>
                              ) : (
                                modalDailyEntries.map((e) => (
                                  <tr key={e.id} className="hover:bg-slate-50 transition">
                                    <td className="py-2.5 pl-4 pr-2 font-semibold text-slate-900 whitespace-nowrap">
                                      {displayDate(e.date)}
                                    </td>
                                    <td className="px-3 py-2.5">
                                      {e.project ? (
                                        <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                                          <Building size={11} className="text-slate-400" />
                                          {e.project.projectId || e.project.projectCode ? `${e.project.projectId || e.project.projectCode} · ` : ""}
                                          {e.project.name}
                                        </span>
                                      ) : (
                                        <span className="text-slate-400 italic">General Site</span>
                                      )}
                                    </td>
                                    <td className="px-3 py-2.5 whitespace-nowrap">
                                      <span className="font-semibold text-slate-900">{e.standardHours}h</span>
                                      {e.overtimeHours > 0 && (
                                        <span className="ml-1 rounded bg-purple-100 px-1.5 py-0.2 text-[10px] font-bold text-purple-700">
                                          +{e.overtimeHours}h OT
                                        </span>
                                      )}
                                    </td>
                                    <td className="px-3 py-2.5 font-medium text-slate-700">
                                      {formatINR(e.hourlyRate)}/hr
                                    </td>
                                    <td className="px-3 py-2.5 font-medium text-slate-800">
                                      {formatINR(e.standardWage)}
                                    </td>
                                    <td className="px-3 py-2.5 text-slate-600">
                                      {e.overtimePay > 0 ? formatINR(e.overtimePay) : "—"}
                                    </td>
                                    <td className="px-3 py-2.5 font-semibold text-slate-900">
                                      {formatINR(e.grossWage)}
                                    </td>
                                    <td className="px-3 py-2.5 text-red-600 font-medium">
                                      {e.advanceDeduction > 0 || e.penalties > 0 ? (
                                        <span>-{formatINR(e.advanceDeduction + e.penalties)}</span>
                                      ) : (
                                        "—"
                                      )}
                                    </td>
                                    <td className="px-3 py-2.5 font-bold text-amber-900">
                                      {formatINR(e.netWage)}
                                    </td>
                                    <td className="px-3 py-2.5 text-slate-500 max-w-xs truncate">
                                      {e.remarks || "—"}
                                    </td>
                                    <td className="py-2.5 pl-2 pr-4 text-center">
                                      <div className="flex items-center justify-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => handleEditDailyEntry(e)}
                                          className="rounded p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
                                          title="Edit entry"
                                        >
                                          <Edit3 size={14} />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setDeleteConfirm({
                                              open: true,
                                              type: "daily",
                                              id: e.id,
                                              title: "Delete Daily Wage Entry",
                                              message: `Are you sure you want to delete this daily wage entry of ₹${e.netWage} on ${e.date}?`,
                                            })
                                          }
                                          className="rounded p-1 text-red-400 hover:text-red-700 hover:bg-red-50 transition"
                                          title="Delete entry"
                                        >
                                          <Trash2 size={14} />
                                        </button>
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

                  {/* INNER TAB 4: FINANCIAL STATEMENT & RUNNING LEDGER */}
                  {modalTab === "statement" && (
                    <div className="space-y-4">
                      {/* Summary Banner */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-white p-4 rounded-2xl border border-slate-200">
                        <div>
                          <span className="text-[11px] font-semibold uppercase text-slate-400 block">
                            Opening Balance
                          </span>
                          <span className="text-base font-bold text-slate-900 mt-0.5 block">
                            {formatINR(modalStatement?.openingBalance || 0)}
                          </span>
                          {(modalStatement?.openingBalanceDate || selectedEmployee.openingBalanceDate) && (
                            <span className="text-[10px] text-slate-400 block">
                              as of {modalStatement?.openingBalanceDate || selectedEmployee.openingBalanceDate}
                            </span>
                          )}
                        </div>
                        <div>
                          <span className="text-[11px] font-semibold uppercase text-slate-400 block">
                            Total Accrued (+)
                          </span>
                          <span className="text-base font-bold text-purple-900 mt-0.5 block">
                            {formatINR(selectedEmployee.netAmount)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[11px] font-semibold uppercase text-slate-400 block">
                            Total Disbursed (-)
                          </span>
                          <span className="text-base font-bold text-emerald-800 mt-0.5 block">
                            {formatINR(selectedEmployee.paidAmount)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[11px] font-semibold uppercase text-amber-800 block">
                            Net Balance Due (=)
                          </span>
                          <span className="text-base font-bold text-amber-950 mt-0.5 block">
                            {formatINR(modalStatement?.closingBalance || selectedEmployee.dueAmount)}
                          </span>
                        </div>
                      </div>

                      {/* Ledger Table */}
                      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-slate-50 border-b border-slate-200 uppercase font-semibold text-slate-500">
                              <tr>
                                <th className="py-2.5 px-3">Date</th>
                                <th className="py-2.5 px-3">Description / Project</th>
                                <th className="py-2.5 px-3 text-right">Credit (+)</th>
                                <th className="py-2.5 px-3 text-right">Debit (-)</th>
                                <th className="py-2.5 px-3 text-right font-bold">Running Balance</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {modalStatement?.entries.length === 0 ? (
                                <tr>
                                  <td colSpan={5} className="py-8 text-center text-slate-400">
                                    No ledger entries recorded yet.
                                  </td>
                                </tr>
                              ) : (
                                modalStatement?.entries.map((entry) => (
                                  <tr key={entry.id} className="hover:bg-slate-50/60 transition">
                                    <td className="py-2.5 px-3 whitespace-nowrap text-slate-700 font-semibold">
                                      {entry.date}
                                    </td>
                                    <td className="py-2.5 px-3">
                                      <div className="font-semibold text-slate-900">{entry.description}</div>
                                      {entry.projectName && (
                                        <div className="text-[10px] text-amber-700">{entry.projectName}</div>
                                      )}
                                      {entry.remarks && (
                                        <div className="text-[10px] text-slate-400 italic">{entry.remarks}</div>
                                      )}
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-medium text-slate-900">
                                      {entry.credit > 0 ? formatINR(entry.credit) : "—"}
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-medium text-emerald-700">
                                      {entry.debit > 0 ? formatINR(entry.debit) : "—"}
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-bold text-amber-950">
                                      {formatINR(entry.balance)}
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => setStatementPdfModalOpen(true)}
                          className={`${buttonPrimary} whitespace-nowrap shrink-0`}
                        >
                          <Printer size={14} />
                          <span>Wages Statement</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* INNER TAB 5: TIMELINE */}
                  {modalTab === "timeline" && (
                    <div className="space-y-4">
                      {modalTimeline.length === 0 ? (
                        <div className="py-12 text-center text-slate-400">
                          <History size={32} className="mx-auto mb-2 text-slate-300" />
                          No timeline events logged yet.
                        </div>
                      ) : (
                        <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-3 before:bottom-3 before:w-0.5 before:bg-slate-200">
                          {modalTimeline.map((item) => (
                            <div key={item.id} className="relative group">
                              <div
                                className={`absolute -left-6 top-1 h-3.5 w-3.5 rounded-full ring-4 ring-white ${item.badgeColor === "emerald"
                                    ? "bg-emerald-600"
                                    : item.badgeColor === "purple"
                                      ? "bg-purple-600"
                                      : item.badgeColor === "amber"
                                        ? "bg-amber-600"
                                        : "bg-blue-600"
                                  }`}
                              />
                              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                                <div className="flex items-center justify-between text-xs">
                                  <span className="font-bold text-slate-900">{item.title}</span>
                                  <span className="text-slate-400 font-mono">{displayDate(item.date)}</span>
                                </div>
                                <p className="text-xs text-slate-600 mt-1">{item.description}</p>
                                {item.amount !== undefined && item.amount > 0 && (
                                  <div className="mt-2 text-xs font-bold text-slate-900">
                                    Amount: {formatINR(item.amount)}
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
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

      {/* ─── MODAL 1: LOG SINGLE DAILY WAGE ───────────────────────── */}
      {showLogModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl animate-[fadeInUp_0.15s_ease-out]">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Coins size={18} className="text-amber-600" />
                {editingEntry ? "Edit Daily Wage Entry" : "Log Daily Technician Wage"}
              </h3>
              <button
                onClick={() => setShowLogModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:text-slate-600"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmitDailyLog} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>Technician</label>
                  <SearchableEmployeeDropdown
                    employees={allEmployees.map((e) => ({
                      id: e.id,
                      name: e.name,
                      role: e.role,
                      employeeNumber: e.employeeNumber,
                    }))}
                    value={logForm.employeeId}
                    disabled={!!editingEntry}
                    onChange={(id) => {
                      const tech = dashboardData?.technicians.find((t) => t.employeeId === id);
                      setLogForm((prev) => ({
                        ...prev,
                        employeeId: id,
                        hourlyRate: tech?.hourlyRate || prev.hourlyRate,
                      }));
                    }}
                    placeholder="-- Select Technician / Employee --"
                    required
                  />
                </div>

                <div>
                  <label className={labelClass}>Work Date</label>
                  <input
                    type="date"
                    value={logForm.date}
                    onChange={(e) => setLogForm((prev) => ({ ...prev, date: e.target.value }))}
                    className={inputClass}
                    required
                  />
                </div>
              </div>

              <div>
                <label className={labelClass}>Project / Site Allocation</label>
                <SearchableProjectDropdown
                  projects={projects}
                  value={logForm.projectId}
                  onChange={(id) => setLogForm((prev) => ({ ...prev, projectId: id }))}
                  placeholder="-- Select Project / Site Allocation --"
                  clearLabel="No Project (General Site / HQ)"
                  allowClear
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className={labelClass}>Standard Hours</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={logForm.standardHours}
                    onChange={(e) =>
                      setLogForm((prev) => ({ ...prev, standardHours: parseFloat(e.target.value) || 0 }))
                    }
                    className={inputClass}
                    required
                  />
                </div>

                <div>
                  <label className={labelClass}>Overtime Hours</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={logForm.overtimeHours}
                    onChange={(e) =>
                      setLogForm((prev) => ({ ...prev, overtimeHours: parseFloat(e.target.value) || 0 }))
                    }
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Hourly Rate (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={logForm.hourlyRate}
                    onChange={(e) =>
                      setLogForm((prev) => ({ ...prev, hourlyRate: parseFloat(e.target.value) || 0 }))
                    }
                    className={inputClass}
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className={labelClass}>Adjustment (+/-)</label>
                  <input
                    type="number"
                    step="1"
                    value={logForm.adjustment}
                    onChange={(e) =>
                      setLogForm((prev) => ({ ...prev, adjustment: parseFloat(e.target.value) || 0 }))
                    }
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Penalties (₹)</label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    value={logForm.penalties}
                    onChange={(e) =>
                      setLogForm((prev) => ({ ...prev, penalties: parseFloat(e.target.value) || 0 }))
                    }
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Advance Deduction</label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    value={logForm.advanceDeduction}
                    onChange={(e) =>
                      setLogForm((prev) => ({ ...prev, advanceDeduction: parseFloat(e.target.value) || 0 }))
                    }
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className={labelClass}>Remarks / Work Description</label>
                <input
                  type="text"
                  value={logForm.remarks}
                  onChange={(e) => setLogForm((prev) => ({ ...prev, remarks: e.target.value }))}
                  placeholder="e.g. Electrical wiring, fixture installation"
                  className={inputClass}
                />
              </div>

              <div className="rounded-xl bg-slate-50 p-3 border border-slate-200/80 flex items-center justify-between text-xs">
                <div>
                  <span className="text-slate-500">Gross Wage: </span>
                  <span className="font-semibold text-slate-800">{formatINR(logCalc.gross)}</span>
                </div>
                <div className="border-l border-slate-200 pl-3">
                  <span className="text-slate-500">Net Payable: </span>
                  <span className="font-bold text-amber-700 text-sm">{formatINR(logCalc.net)}</span>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowLogModal(false)}
                  className={buttonSecondary}
                >
                  Cancel
                </button>
                <button type="submit" className={buttonPrimary}>
                  {editingEntry ? "Update Daily Wage" : "Save Daily Wage Log"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── MODAL 3: WAGE PROFILE REVISION ─────────────────────── */}
      {showRevisionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl animate-[fadeInUp_0.15s_ease-out]">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Edit3 size={18} className="text-blue-700" />
                  Technician Wage Profile Revision
                </h3>
              </div>
              <button
                onClick={() => setShowRevisionModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:text-slate-600"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmitRevision} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>Standard Hourly Rate (₹/hr)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={revisionForm.hourlyRate}
                    onChange={(e) => setRevisionForm((prev) => ({ ...prev, hourlyRate: e.target.value }))}
                    placeholder="e.g. 62.50"
                    className={inputClass}
                    required
                  />
                </div>

                <div>
                  <label className={labelClass}>Standard Daily Hours</label>
                  <input
                    type="number"
                    step="0.5"
                    min="1"
                    value={revisionForm.standardDailyHours}
                    onChange={(e) =>
                      setRevisionForm((prev) => ({ ...prev, standardDailyHours: parseFloat(e.target.value) || 8 }))
                    }
                    className={inputClass}
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className={labelClass}>Overtime Hourly Rate (₹/hr)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={revisionForm.overtimeHourlyRate}
                    onChange={(e) => setRevisionForm((prev) => ({ ...prev, overtimeHourlyRate: e.target.value }))}
                    placeholder="Leave blank for standard rate"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Opening Balance Due (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={revisionForm.openingBalance}
                    onChange={(e) => setRevisionForm((prev) => ({ ...prev, openingBalance: e.target.value }))}
                    placeholder="0.00"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Opening Balance Date (Optional)</label>
                  <input
                    type="date"
                    value={revisionForm.openingBalanceDate}
                    onChange={(e) => setRevisionForm((prev) => ({ ...prev, openingBalanceDate: e.target.value }))}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="border-t border-slate-200/60 pt-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Payout & Banking Details
                </h4>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>Payment Method</label>
                    <select
                      value={revisionForm.paymentMethod}
                      onChange={(e) => setRevisionForm((prev) => ({ ...prev, paymentMethod: e.target.value }))}
                      className={inputClass}
                    >
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="UPI">UPI</option>
                      <option value="Cash">Cash</option>
                    </select>
                  </div>

                  <div>
                    <label className={labelClass}>Bank Name</label>
                    <input
                      type="text"
                      value={revisionForm.bankName}
                      onChange={(e) => setRevisionForm((prev) => ({ ...prev, bankName: e.target.value }))}
                      placeholder="e.g. State Bank of India"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Account Number</label>
                    <input
                      type="text"
                      value={revisionForm.accountNumber}
                      onChange={(e) => setRevisionForm((prev) => ({ ...prev, accountNumber: e.target.value }))}
                      placeholder="Bank account number"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>IFSC Code</label>
                    <input
                      type="text"
                      value={revisionForm.ifscCode}
                      onChange={(e) => setRevisionForm((prev) => ({ ...prev, ifscCode: e.target.value }))}
                      placeholder="e.g. SBIN0000054"
                      className={inputClass}
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowRevisionModal(false)}
                  className={buttonSecondary}
                >
                  Cancel
                </button>
                <button type="submit" className={buttonPrimary}>
                  Save Wage Revision
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── PRINTABLE FINANCIAL STATEMENT & COMBINED LEDGER MODAL ─── */}
      {statementPdfModalOpen && selectedEmployee && modalStatement && (
        <div className="fixed inset-0 z-70 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-2 sm:p-4 overflow-y-auto print:p-0 print:bg-white print:static print:inset-auto">
          <div className="w-full max-w-4xl bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-200 animate-in zoom-in-95 duration-200 my-auto print:border-none print:shadow-none print:max-w-none print:m-0 print:rounded-none">
            
            {/* Header Action Bar (Hidden in Print) */}
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-slate-50 print:hidden">
              <div className="flex items-center gap-2">
                <Printer size={18} className="text-blue-700" />
                <span className="text-sm font-bold text-slate-800">
                  Wages Statement — {selectedEmployee.name} ({selectedEmployee.formattedId})
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadStatementPdf(selectedEmployee.employeeId, selectedEmployee.name)}
                  disabled={pdfGenerating}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-blue-800 transition whitespace-nowrap shrink-0"
                >
                  <Download size={14} />
                  <span>{pdfGenerating ? "Generating..." : "Download PDF"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handlePrintPdfUrl(`/api/wages/statement/pdf?employeeId=${selectedEmployee.employeeId}`)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition whitespace-nowrap shrink-0"
                >
                  <Printer size={14} />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStatementPdfModalOpen(false)}
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-200 transition"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Printable Statement A4 Content */}
            <div className="p-8 sm:p-10 space-y-6 text-slate-900 bg-white">
              {/* 1. Corporate Header */}
              <div className="flex items-start justify-between border-b-2 border-slate-900 pb-5">
                <div>
                  <h1 className="text-2xl font-black tracking-tight text-slate-950">
                    RCX LIGHT PVT. LTD.
                  </h1>
                  <p className="text-xs text-slate-600 mt-1 font-medium">
                    CIN: U52190BR2021PTC052042 • GSTIN: 10AALCR0047E1ZY • PAN: AALCR0047E
                  </p>
                </div>
                <div className="text-right">
                  <span className="inline-block rounded-lg bg-blue-900 text-white font-mono font-bold text-xs uppercase px-3 py-1 tracking-wider shadow-xs">
                    WAGES STATEMENT
                  </span>
                  <p className="text-xs font-bold text-slate-800 mt-1.5">
                    Statement Date: {new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Period: Entire Service History to Present
                  </p>
                </div>
              </div>

              {/* 2. Employee Details & Summary Box */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 rounded-2xl border border-slate-200 bg-slate-50/60 p-4 text-xs">
                <div>
                  <span className="text-slate-400 block font-medium">Technician / Employee</span>
                  <span className="font-bold text-slate-900 text-sm">{selectedEmployee.name}</span>
                </div>
                <div>
                  <span className="text-slate-400 block font-medium">Employee Code</span>
                  <span className="font-bold text-slate-900 text-sm font-mono">{selectedEmployee.formattedId}</span>
                </div>
                <div>
                  <span className="text-slate-400 block font-medium">Role / Hourly Rate</span>
                  <span className="font-semibold text-slate-800">
                    {selectedEmployee.role || "Technician"} ({formatINR(selectedEmployee.hourlyRate)}/hr)
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block font-medium">Opening Balance</span>
                  <span className="font-bold text-slate-900 text-sm">
                    {selectedEmployee.openingBalance ? formatINR(selectedEmployee.openingBalance) : "₹0.00"}
                    {selectedEmployee.openingBalanceDate && (
                      <span className="text-[10px] text-slate-500 font-normal block">
                        as of {selectedEmployee.openingBalanceDate}
                      </span>
                    )}
                  </span>
                </div>
              </div>

              {/* 3. Financial Summary */}
              <div className="grid grid-cols-3 gap-4 text-center">
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 block">
                    Total Accruals / Credits
                  </span>
                  <span className="text-xl font-black text-purple-900 mt-1 block font-mono">
                    {formatINR(modalStatement.summary?.totalCredits ?? selectedEmployee.netAmount)}
                  </span>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 block">
                    Total Disbursements / Debits
                  </span>
                  <span className="text-xl font-black text-emerald-800 mt-1 block font-mono">
                    {formatINR(modalStatement.summary?.totalDebits ?? selectedEmployee.paidAmount)}
                  </span>
                </div>
                <div className="rounded-2xl border-2 border-amber-500/50 bg-amber-50/20 p-4 shadow-2xs">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-amber-900 block">
                    Net Balance Due
                  </span>
                  <span className="text-xl font-black text-amber-950 mt-1 block font-mono">
                    {formatINR(modalStatement.summary?.netBalance ?? modalStatement.closingBalance ?? selectedEmployee.dueAmount)}
                  </span>
                </div>
              </div>

              {/* 4. Complete Audit Ledger Table */}
              <div className="overflow-hidden rounded-2xl border border-slate-200">
                <table className="w-full text-left text-xs text-slate-600">
                  <thead className="border-b border-slate-200 bg-slate-100 font-semibold uppercase tracking-wider text-slate-600">
                    <tr>
                      <th className="py-2.5 pl-4 pr-2">Date</th>
                      <th className="px-3 py-2.5">Event Type</th>
                      <th className="px-3 py-2.5">Project / Site</th>
                      <th className="px-3 py-2.5">Description</th>
                      <th className="px-3 py-2.5 text-right">Credit (+)</th>
                      <th className="px-3 py-2.5 text-right">Debit (-)</th>
                      <th className="py-2.5 pl-2 pr-4 text-right font-bold">Running Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                    {modalStatement.entries.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-400 font-sans">
                          No transactions found on ledger.
                        </td>
                      </tr>
                    ) : (
                      modalStatement.entries.map((entry) => (
                        <tr key={entry.id} className="hover:bg-slate-50/80 transition">
                          <td className="py-2 pl-4 pr-2 text-slate-900 font-medium whitespace-nowrap">
                            {entry.date}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            <span
                              className={`inline-block rounded-md px-1.5 py-0.5 text-[9px] font-sans font-bold uppercase tracking-wider ${
                                entry.type === "DAILY_WAGE"
                                  ? "bg-purple-100 text-purple-800"
                                  : entry.type === "PAYMENT"
                                    ? "bg-emerald-100 text-emerald-800"
                                    : entry.type === "OPENING_BALANCE"
                                      ? "bg-amber-100 text-amber-800 border border-amber-200"
                                      : "bg-slate-100 text-slate-700"
                              }`}
                            >
                              {entry.type === "DAILY_WAGE" ? "DAILY WAGE" : entry.type === "PAYMENT" ? "DISBURSEMENT" : entry.type}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-slate-600 font-sans text-xs">
                            {entry.projectName || "—"}
                          </td>
                          <td className="px-3 py-2 text-slate-800 font-sans text-xs max-w-xs truncate">
                            {entry.description}
                            {entry.remarks && (
                              <span className="text-slate-400 text-[10px] block truncate">
                                {entry.remarks}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right font-medium text-purple-800">
                            {entry.credit > 0 ? formatINR(entry.credit) : "—"}
                          </td>
                          <td className="px-3 py-2 text-right font-medium text-emerald-800">
                            {entry.debit > 0 ? formatINR(entry.debit) : "—"}
                          </td>
                          <td className="py-2 pl-2 pr-4 text-right font-bold text-slate-900">
                            {formatINR(entry.balance)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* 5. Statement Footer Attestation */}
              <div className="pt-4 border-t border-slate-200 text-center text-[10px] text-slate-400">
                This official wages statement reflects all validated transactions recorded in the corporate ERP ledger as of {new Date().toLocaleDateString("en-IN")}.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── CONFIRM DELETE MODAL ───────────────────────────────── */}
      <ConfirmModal
        open={deleteConfirm.open}
        title={deleteConfirm.title}
        body={<p className="text-xs text-slate-600">{deleteConfirm.message}</p>}
        confirmLabel="Delete Record"
        variant="danger"
        busy={deleteBusy}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteConfirm((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
