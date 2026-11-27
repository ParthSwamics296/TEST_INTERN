"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import AuthGate from "../../auth-gate";
import ConfirmModal from "@/components/confirm-modal";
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
  Wallet,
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
  UserCheck,
  UserX,
  DollarSign,
  Building,
  TrendingUp,
  Receipt,
  FileCheck,
  ArrowRight,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Sparkles,
  History,
  Shield,
  Eye,
  Check,
} from "lucide-react";

// Types
type DashboardEmployee = {
  id: string;
  employeeNumber: number;
  formattedId: string;
  name: string;
  role: string;
  status: string;
  salaryDay: number;
  baseMonthlySalary: number;
  periodBaseSalary: number;
  hasActiveSalaryInPeriod: boolean;
  missingPayrollInPeriod: boolean;
  payrollDetails?: {
    fullDays: number;
    halfDays: number;
    offDays: number;
    paidLeave: number;
    paidDays: number;
    unpaidDays: number;
    dailyWage: number;
    grossWages: number;
    overtime: number;
    penalties: number;
    extras: number;
    loanAdvanceDeduction: number;
    fundPenalty: number;
    arrears: number;
    toPay: number;
  } | null;
  openingBalance: number;
  openingBalanceDate?: string | null;
  payrollStatus: "Found" | "Missing";
  payrollRecordId: string | null;
  payrollThisMonth: number;
  paidThisMonth: number;
  totalAccrued: number;
  totalPaid: number;
  netDue: number;
  bankName: string | null;
  accountNumber: string | null;
  ifscCode: string | null;
};

type DashboardKPIs = {
  totalMonthlyBaseSalary: number;
  payrollGeneratedThisMonth: number;
  disbursedThisMonth: number;
  totalOutstandingDue: number;
};

type DashboardData = {
  period: {
    year: number;
    month: number;
    totalDaysInMonth: number;
  };
  kpis: DashboardKPIs;
  employees: DashboardEmployee[];
};

type PaymentRecord = {
  id: string;
  salaryProfileId?: string;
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

type PayrollRecord = {
  id: string;
  salaryProfileId: string;
  employeeId: string;
  periodDate: string;
  year: number;
  month: number;
  totalDaysInMonth: number;
  baseMonthlySalary: number;
  fullDays: number;
  halfDays: number;
  offDays: number;
  paidLeave: number;
  paidDays: number;
  unpaidDays: number;
  dailyWage: number;
  grossWages: number;
  overtime: number;
  penalties: number;
  extras: number;
  grossEarnings: number;
  loanAdvanceDeduction: number;
  fundPenalty: number;
  arrears: number;
  toPay: number;
  paymentMethod: string | null;
  bankName: string | null;
  ifscCode: string | null;
  createdAt: string;
  updatedAt: string;
  employee: {
    id: string;
    employeeNumber: number;
    name: string;
    role: string | null;
  };
};

type TimelineItem = {
  id: string;
  date: string;
  timestamp: string;
  category: "PROFILE" | "LIFECYCLE" | "PAYROLL" | "DISBURSEMENT";
  type: string;
  title: string;
  description: string;
  amount?: number;
  actor: string;
};

type LedgerEntry = {
  id: string;
  date: string;
  employeeId: string;
  employeeName: string;
  employeeNumber: string;
  type: string;
  description: string;
  baseSalary?: number;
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
    name: string;
    role: string | null;
    baseMonthlySalary: number;
    openingBalance: number;
  openingBalanceDate?: string | null;
  } | null;
  summary: {
    totalCredits: number;
    totalDebits: number;
    netBalance: number;
  };
  entries: LedgerEntry[];
};

type PayrollRunItem = {
  id?: string;
  employeeId: string;
  name: string;
  formattedId: string;
  role: string;
  baseMonthlySalary: number;
  fullDays: number;
  halfDays: number;
  offDays: number;
  paidLeave: number;
  paidDays: number;
  unpaidDays: number;
  dailyWage: number;
  grossWages: number;
  overtime: number;
  penalties: number;
  extras: number;
  grossEarnings: number;
  loanAdvanceDeduction: number;
  fundPenalty: number;
  arrears: number;
  expensePenaltyDue?: number;
  toPay: number;
  isProcessed: boolean;
  missingRecord: boolean;
};

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function formatINR(val: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(val || 0);
}

function numberToWordsINR(amount: number): string {
  const rounded = Math.round(amount);
  if (rounded === 0) return "Zero Rupees Only";
  const a = [
    "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
    "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
  ];
  const b = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

  function inWords(num: number): string {
    if (num < 20) return a[num];
    const digit = num % 10;
    return b[Math.floor(num / 10)] + (digit ? " " + a[digit] : "");
  }

  let words = "";
  let n = Math.abs(rounded);

  const crore = Math.floor(n / 10000000);
  n %= 10000000;
  const lakh = Math.floor(n / 100000);
  n %= 100000;
  const thousand = Math.floor(n / 1000);
  n %= 1000;
  const hundred = Math.floor(n / 100);
  const rem = n % 100;

  if (crore) words += inWords(crore) + " Crore ";
  if (lakh) words += inWords(lakh) + " Lakh ";
  if (thousand) words += inWords(thousand) + " Thousand ";
  if (hundred) words += inWords(hundred) + " Hundred ";
  if (rem) {
    if (words) words += "and ";
    words += inWords(rem) + " ";
  }

  return `${words.trim()} Rupees Only`;
}

// Helper to compute default days so that paidDays === totalDays (100% full base wage)
function computeDefaultDaysForMonth(totalDays: number) {
  const offDays = totalDays === 31 ? 5 : 4;
  const fullDays = totalDays - offDays;
  return { totalDays, offDays, fullDays };
}

export default function PayrollPage() {
  // Main tabs: Dashboard & Overview VS Payroll Entry
  const [mainTab, setMainTab] = useState<"dashboard" | "payroll-entry">("dashboard");

  // Current date anchor
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  // Payroll Entry tab period selector
  const [entryYear, setEntryYear] = useState<number>(currentYear);
  const [entryMonth, setEntryMonth] = useState<number>(currentMonth);

  // Loading & error
  const [loading, setLoading] = useState<boolean>(true);
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Dashboard state
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [viewMode, setViewMode] = useState<"SALARY_ACTIVE" | "ALL">("SALARY_ACTIVE");
  const [dashboardPage, setDashboardPage] = useState<number>(1);
  const [dashboardPageSize, setDashboardPageSize] = useState<number>(25);

  // Payroll Entry pagination state
  const [payrollEntryPage, setPayrollEntryPage] = useState<number>(1);
  const [payrollEntryPageSize, setPayrollEntryPageSize] = useState<number>(50);

  // Sorting state on Dashboard table
  const [sortBy, setSortBy] = useState<
    "employee" | "role" | "base" | "openingBalance" | "payrollThisMonth" | "paidThisMonth" | "netDue"
  >("netDue");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");

  // Central Record Viewing Popup Modal
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null);
  const [modalTab, setModalTab] = useState<"overview" | "disbursements" | "payrolls" | "statement" | "timeline">("overview");

  // Modal sub-actions: Update, Turnover, Edit Profile
  const [subActionModal, setSubActionModal] = useState<"update" | "turnover" | "edit-profile" | null>(null);
  const [selectedPayrollForSlip, setSelectedPayrollForSlip] = useState<PayrollRecord | null>(null);
  const [statementPdfModalOpen, setStatementPdfModalOpen] = useState<boolean>(false);
  const [editingPayroll, setEditingPayroll] = useState<PayrollRecord | null>(null);

  const [editPayrollForm, setEditPayrollForm] = useState({
    fullDays: 0,
    halfDays: 0,
    offDays: 0,
    paidLeave: 0,
    overtime: 0,
    penalties: 0,
    extras: 0,
    loanAdvanceDeduction: 0,
    fundPenalty: 0,
    arrears: 0,
  });

  const [updateForm, setUpdateForm] = useState({
    date: new Date().toISOString().split("T")[0],
    type: "SALARY_UPDATE" as "SALARY_UPDATE" | "HIRED" | "ADJUSTMENT",
    newSalary: "",
    amount: "",
    remarks: "",
  });

  const [turnoverForm, setTurnoverForm] = useState({
    exitDate: new Date().toISOString().split("T")[0],
    reason: "",
  });

  const [editProfileForm, setEditProfileForm] = useState({
    baseMonthlySalary: "",
    openingBalance: "",
    openingBalanceDate: "",
    salaryDay: 1,
    paymentMethod: "Bank Transfer",
    bankName: "",
    accountNumber: "",
    ifscCode: "",
    uan: "",
    pfNumber: "",
    esicNumber: "",
  });

  // Selected employee specific data for modal
  const [modalPayments, setModalPayments] = useState<PaymentRecord[]>([]);
  const [modalPayrolls, setModalPayrolls] = useState<PayrollRecord[]>([]);
  const [modalTimeline, setModalTimeline] = useState<TimelineItem[]>([]);
  const [modalStatement, setModalStatement] = useState<StatementData | null>(null);
  const [modalDataLoading, setModalDataLoading] = useState<boolean>(false);

  // Payroll Entry tab state
  const [calculatorRows, setCalculatorRows] = useState<PayrollRunItem[]>([]);
  const [calculatorBatchSaving, setCalculatorBatchSaving] = useState<boolean>(false);
  const [payrollEntrySearch, setPayrollEntrySearch] = useState<string>("");
  const [entryStatusFilter, setEntryStatusFilter] = useState<"ALL" | "MISSING" | "PROCESSED">("ALL");

  // ─── FETCHING DATA ──────────────────────────────────────────────────

  const fetchDashboard = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      // Fetch for current month so KPI cards show current status
      const res = await apiRequest<DashboardData>(
        `/salary/dashboard?year=${currentYear}&month=${currentMonth}`,
      );
      setDashboardData(res);
    } catch (err: any) {
      setError(err.message || "Failed to load salary dashboard");
    } finally {
      setLoading(false);
    }
  }, [currentYear, currentMonth]);

  // Load calculator rows whenever entryYear or entryMonth changes
  const fetchPayrollEntryPeriod = useCallback(async (year: number, month: number) => {
    try {
      setLoading(true);
      const [res, balRes] = await Promise.all([
        apiRequest<DashboardData>(
          `/salary/dashboard?year=${year}&month=${month}`,
        ),
        apiRequest<{
          employees: Array<{
            employee: { id: string };
            penalty: number;
            penaltyPaid?: number;
            penaltyDue?: number;
          }>;
        }>("/expenses/balances").catch(() => ({ employees: [] })),
      ]);
      const penaltyDueMap = new Map<string, number>();
      for (const b of (balRes?.employees || [])) {
        if (b.employee?.id) {
          penaltyDueMap.set(b.employee.id, b.penaltyDue ?? Math.max(0, b.penalty - (b.penaltyPaid || 0)));
        }
      }

      const daysInMonth = res.period.totalDaysInMonth;
      const { offDays: defaultOffDays, fullDays: defaultFullDays } =
        computeDefaultDaysForMonth(daysInMonth);

      // ONLY show employees with non-zero base salary in that period of the month (using hire and turnover records)
      const periodActiveEmployees = res.employees.filter((emp) => emp.periodBaseSalary > 0);

      const rows: PayrollRunItem[] = periodActiveEmployees.map((emp) => {
        const baseSalary = emp.periodBaseSalary;
        const isProcessed = emp.payrollStatus === "Found";
        const details = emp.payrollDetails;
        const duePenalty = penaltyDueMap.get(emp.id) || 0;

        if (isProcessed && details) {
          return {
            employeeId: emp.id,
            name: emp.name,
            formattedId: emp.formattedId,
            role: emp.role,
            baseMonthlySalary: baseSalary,
            fullDays: details.fullDays,
            halfDays: details.halfDays,
            offDays: details.offDays,
            paidLeave: details.paidLeave,
            paidDays: details.paidDays,
            unpaidDays: details.unpaidDays,
            dailyWage: details.dailyWage,
            grossWages: details.grossWages,
            overtime: details.overtime,
            penalties: details.penalties,
            extras: details.extras,
            grossEarnings:
              Math.round(
                (details.grossWages + details.overtime + details.extras - details.penalties) * 100,
              ) / 100,
            loanAdvanceDeduction: details.loanAdvanceDeduction,
            fundPenalty: details.fundPenalty || 0,
            arrears: details.arrears,
            toPay: details.toPay,
            isProcessed: true,
            missingRecord: false,
            expensePenaltyDue: duePenalty,
          };
        }

        // If not processed yet: Default to full month standard attendance (100% full wage)
        const fullDays = defaultFullDays;
        const offDays = defaultOffDays;
        const halfDays = 0;
        const paidLeave = 0;
        const paidDays = fullDays + offDays;
        const unpaidDays = 0;
        const dailyWage = daysInMonth > 0 ? Math.round((baseSalary / daysInMonth) * 100) / 100 : 0;
        const grossWages = baseSalary;
        const grossEarnings = grossWages;
        const toPay = grossEarnings;

        return {
          employeeId: emp.id,
          name: emp.name,
          formattedId: emp.formattedId,
          role: emp.role,
          baseMonthlySalary: baseSalary,
          fullDays,
          halfDays,
          offDays,
          paidLeave,
          paidDays,
          unpaidDays,
          dailyWage,
          grossWages,
          overtime: 0,
          penalties: 0,
          extras: 0,
          grossEarnings,
          loanAdvanceDeduction: 0,
          fundPenalty: 0,
          arrears: 0,
          toPay,
          isProcessed: false,
          missingRecord: true,
          expensePenaltyDue: duePenalty,
        };
      });
      setCalculatorRows(rows);
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  // Fetch individual employee modal data
  const fetchEmployeeModalData = useCallback(async (empId: string) => {
    try {
      setModalDataLoading(true);
      const [statementRes, paymentsRes, profileRes, payrollsRes, timelineRes] = await Promise.all([
        apiRequest<StatementData>(`/salary/statement?employeeId=${empId}`),
        apiRequest<PaymentRecord[]>(`/salary/payments?employeeId=${empId}`),
        apiRequest<{ employee: any; profile: any }>(`/salary/profile/${empId}`),
        apiRequest<PayrollRecord[]>(`/salary/payroll?employeeId=${empId}`),
        apiRequest<TimelineItem[]>(`/salary/timeline?employeeId=${empId}`),
      ]);
      setModalStatement(statementRes);
      setModalPayments(paymentsRes);
      setModalPayrolls(payrollsRes);
      setModalTimeline(timelineRes);
      if (profileRes.profile) {
        setEditProfileForm({
          baseMonthlySalary: String(profileRes.profile.baseMonthlySalary || ""),
          openingBalance: String(profileRes.profile.openingBalance || ""),
          openingBalanceDate: profileRes.profile.openingBalanceDate
            ? String(profileRes.profile.openingBalanceDate).split("T")[0]
            : "",
          salaryDay: profileRes.profile.salaryDay || 1,
          paymentMethod: profileRes.profile.paymentMethod || "Bank Transfer",
          bankName: profileRes.profile.bankName || "",
          accountNumber: profileRes.profile.accountNumber || "",
          ifscCode: profileRes.profile.ifscCode || "",
          uan: profileRes.profile.uan || "",
          pfNumber: profileRes.profile.pfNumber || "",
          esicNumber: profileRes.profile.esicNumber || "",
        });
      }
    } catch (err: any) {
      console.error(err);
    } finally {
      setModalDataLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  useEffect(() => {
    if (mainTab === "payroll-entry") {
      fetchPayrollEntryPeriod(entryYear, entryMonth);
    }
  }, [mainTab, entryYear, entryMonth, fetchPayrollEntryPeriod]);

  // When an employee is clicked, load their detailed modal data
  useEffect(() => {
    if (selectedEmployeeId) {
      fetchEmployeeModalData(selectedEmployeeId);
    }
  }, [selectedEmployeeId, fetchEmployeeModalData]);

  // Flash message timer
  useEffect(() => {
    if (successMessage) {
      const timer = setTimeout(() => setSuccessMessage(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [successMessage]);

  // Selected Employee object from dashboard
  const selectedEmployee = useMemo(() => {
    if (!dashboardData || !selectedEmployeeId) return null;
    return dashboardData.employees.find((e) => e.id === selectedEmployeeId) || null;
  }, [dashboardData, selectedEmployeeId]);

  // ─── ACTION HANDLERS ────────────────────────────────────────────────

  const openEmployeeModal = (emp: DashboardEmployee) => {
    setSelectedEmployeeId(emp.id);
    setModalTab("overview");
    setSubActionModal(null);
  };

  const handleOpenSalaryUpdate = () => {
    if (!selectedEmployee) return;
    setUpdateForm({
      date: new Date().toISOString().split("T")[0],
      type: "SALARY_UPDATE",
      newSalary: String(selectedEmployee.baseMonthlySalary),
      amount: "",
      remarks: "",
    });
    setSubActionModal("update");
  };

  const handleOpenTurnover = () => {
    if (!selectedEmployee) return;
    setTurnoverForm({
      exitDate: new Date().toISOString().split("T")[0],
      reason: "",
    });
    setSubActionModal("turnover");
  };

  const handleOpenEditPayroll = (rec: PayrollRecord) => {
    setEditingPayroll(rec);
    setEditPayrollForm({
      fullDays: rec.fullDays,
      halfDays: rec.halfDays,
      offDays: rec.offDays,
      paidLeave: rec.paidLeave,
      overtime: rec.overtime,
      penalties: rec.penalties,
      extras: rec.extras,
      loanAdvanceDeduction: rec.loanAdvanceDeduction,
      fundPenalty: rec.fundPenalty || 0,
      arrears: rec.arrears,
    });
  };

  const editedCalculatedValues = useMemo(() => {
    if (!editingPayroll) return null;
    const base = editingPayroll.baseMonthlySalary;
    const daysInMonth = editingPayroll.totalDaysInMonth;
    const paidDays =
      Number(editPayrollForm.fullDays || 0) +
      Number(editPayrollForm.halfDays || 0) * 0.5 +
      Number(editPayrollForm.offDays || 0) +
      Number(editPayrollForm.paidLeave || 0);
    const unpaidDays = Math.max(0, daysInMonth - paidDays);
    const dailyWage = daysInMonth > 0 ? Math.round((base / daysInMonth) * 100) / 100 : 0;
    const grossWages =
      paidDays >= daysInMonth ? base : Math.round(paidDays * dailyWage * 100) / 100;
    const grossEarnings =
      Math.round(
        (grossWages +
          Number(editPayrollForm.overtime || 0) +
          Number(editPayrollForm.extras || 0) -
          Number(editPayrollForm.penalties || 0)) *
          100,
      ) / 100;
    const toPay =
      Math.round(
        (grossEarnings -
          Number(editPayrollForm.loanAdvanceDeduction || 0) -
          Number(editPayrollForm.fundPenalty || 0) +
          Number(editPayrollForm.arrears || 0)) *
          100,
      ) / 100;

    return { paidDays, unpaidDays, dailyWage, grossWages, grossEarnings, toPay };
  }, [editingPayroll, editPayrollForm]);

  const handleSubmitEditedPayroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPayroll || !selectedEmployeeId) return;

    try {
      setActionLoading(true);
      await apiRequest("/salary/payroll/process", {
        method: "POST",
        body: JSON.stringify({
          employeeId: editingPayroll.employeeId,
          year: editingPayroll.year,
          month: editingPayroll.month,
          totalDaysInMonth: editingPayroll.totalDaysInMonth,
          fullDays: editPayrollForm.fullDays,
          halfDays: editPayrollForm.halfDays,
          offDays: editPayrollForm.offDays,
          paidLeave: editPayrollForm.paidLeave,
          overtime: editPayrollForm.overtime,
          penalties: editPayrollForm.penalties,
          extras: editPayrollForm.extras,
          loanAdvanceDeduction: editPayrollForm.loanAdvanceDeduction,
          fundPenalty: editPayrollForm.fundPenalty,
          arrears: editPayrollForm.arrears,
        }),
      });
      setSuccessMessage(
        `Updated payroll for ${MONTH_NAMES[editingPayroll.month - 1]} ${editingPayroll.year}.`,
      );
      setEditingPayroll(null);
      fetchDashboard();
      fetchEmployeeModalData(selectedEmployeeId);
      if (mainTab === "payroll-entry") {
        fetchPayrollEntryPeriod(entryYear, entryMonth);
      }
    } catch (err: any) {
      alert(err.message || "Failed to update payroll record");
    } finally {
      setActionLoading(false);
    }
  };

  const handleSubmitSalaryUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmployeeId || !selectedEmployee) return;

    try {
      setActionLoading(true);
      const newSalary = updateForm.newSalary ? parseFloat(updateForm.newSalary) : undefined;
      const amt = updateForm.amount ? parseFloat(updateForm.amount) : undefined;

      await apiRequest("/salary/update", {
        method: "POST",
        body: JSON.stringify({
          employeeId: selectedEmployeeId,
          date: updateForm.date,
          type: updateForm.type,
          newSalary,
          amount: amt,
          remarks: updateForm.remarks || null,
        }),
      });
      setSuccessMessage(`Updated salary profile for ${selectedEmployee.name}.`);
      setSubActionModal(null);
      fetchDashboard();
      fetchEmployeeModalData(selectedEmployeeId);
    } catch (err: any) {
      alert(err.message || "Failed to update salary");
    } finally {
      setActionLoading(false);
    }
  };

  const handleSubmitTurnover = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmployeeId || !selectedEmployee) return;

    try {
      setActionLoading(true);
      await apiRequest("/salary/turnover", {
        method: "POST",
        body: JSON.stringify({
          employeeId: selectedEmployeeId,
          exitDate: turnoverForm.exitDate,
          reason: turnoverForm.reason || "Turnover recorded via Salary Control",
        }),
      });
      setSuccessMessage(`Recorded turnover for ${selectedEmployee.name}.`);
      setSubActionModal(null);
      fetchDashboard();
      fetchEmployeeModalData(selectedEmployeeId);
    } catch (err: any) {
      alert(err.message || "Failed to record turnover");
    } finally {
      setActionLoading(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmployeeId) return;

    try {
      setActionLoading(true);
      await apiRequest("/salary/profile", {
        method: "POST",
        body: JSON.stringify({
          employeeId: selectedEmployeeId,
          baseMonthlySalary: parseFloat(editProfileForm.baseMonthlySalary) || 0,
          openingBalance: parseFloat(editProfileForm.openingBalance) || 0,
          openingBalanceDate: editProfileForm.openingBalanceDate || null,
          salaryDay: Number(editProfileForm.salaryDay) || 1,
          paymentMethod: editProfileForm.paymentMethod,
          bankName: editProfileForm.bankName || null,
          accountNumber: editProfileForm.accountNumber || null,
          ifscCode: editProfileForm.ifscCode || null,
          uan: editProfileForm.uan || null,
          pfNumber: editProfileForm.pfNumber || null,
          esicNumber: editProfileForm.esicNumber || null,
        }),
      });
      setSuccessMessage("Employee salary profile and banking details saved.");
      setSubActionModal(null);
      fetchDashboard();
      fetchEmployeeModalData(selectedEmployeeId);
    } catch (err: any) {
      alert(err.message || "Failed to save profile");
    } finally {
      setActionLoading(false);
    }
  };

  // Calculator row changes
  const handleCalculatorChange = (
    employeeId: string,
    field: keyof PayrollRunItem,
    value: number,
  ) => {
    const daysInMonth = new Date(Date.UTC(entryYear, entryMonth, 0)).getUTCDate();
    setCalculatorRows((prev) => {
      const next = [...prev];
      const index = next.findIndex((r) => r.employeeId === employeeId);
      if (index === -1) return prev;
      const row = { ...next[index], [field]: value };

      const paidDays = row.fullDays + row.halfDays * 0.5 + row.offDays + row.paidLeave;
      const unpaidDays = Math.max(0, daysInMonth - paidDays);

      // If paid all days of month, gross wages is exactly the full base monthly salary
      const grossWages =
        paidDays >= daysInMonth
          ? row.baseMonthlySalary
          : Math.round(paidDays * row.dailyWage * 100) / 100;

      const grossEarnings =
        Math.round(
          (grossWages + (row.overtime || 0) + (row.extras || 0) - (row.penalties || 0)) * 100,
        ) / 100;

      const toPay =
        Math.round(
          (grossEarnings - (row.loanAdvanceDeduction || 0) - (row.fundPenalty || 0) + (row.arrears || 0)) * 100,
        ) / 100;

      row.paidDays = paidDays;
      row.unpaidDays = unpaidDays;
      row.grossWages = grossWages;
      row.grossEarnings = grossEarnings;
      row.toPay = toPay;

      next[index] = row;
      return next;
    });
  };

  const handleProcessSinglePayroll = async (row: PayrollRunItem) => {
    try {
      setActionLoading(true);
      const daysInMonth = new Date(Date.UTC(entryYear, entryMonth, 0)).getUTCDate();
      await apiRequest("/salary/payroll/process", {
        method: "POST",
        body: JSON.stringify({
          employeeId: row.employeeId,
          year: entryYear,
          month: entryMonth,
          totalDaysInMonth: daysInMonth,
          fullDays: row.fullDays,
          halfDays: row.halfDays,
          offDays: row.offDays,
          paidLeave: row.paidLeave,
          overtime: row.overtime,
          penalties: row.penalties,
          extras: row.extras,
          loanAdvanceDeduction: row.loanAdvanceDeduction,
          fundPenalty: row.fundPenalty,
          arrears: row.arrears,
        }),
      });
      setSuccessMessage(`Processed payroll for ${row.name}: ${formatINR(row.toPay)}`);
      fetchPayrollEntryPeriod(entryYear, entryMonth);
      fetchDashboard();
    } catch (err: any) {
      alert(err.message || "Failed to process payroll");
    } finally {
      setActionLoading(false);
    }
  };

  const handleBatchProcessAll = async () => {
    if (
      !confirm(
        `Are you sure you want to process and commit payroll for all ${calculatorRows.length} employees for ${MONTH_NAMES[entryMonth - 1]} ${entryYear}?`,
      )
    ) {
      return;
    }

    try {
      setCalculatorBatchSaving(true);
      const daysInMonth = new Date(Date.UTC(entryYear, entryMonth, 0)).getUTCDate();
      const payload = {
        payrolls: calculatorRows.map((row) => ({
          employeeId: row.employeeId,
          year: entryYear,
          month: entryMonth,
          totalDaysInMonth: daysInMonth,
          fullDays: row.fullDays,
          halfDays: row.halfDays,
          offDays: row.offDays,
          paidLeave: row.paidLeave,
          overtime: row.overtime,
          penalties: row.penalties,
          extras: row.extras,
          loanAdvanceDeduction: row.loanAdvanceDeduction,
          fundPenalty: row.fundPenalty,
          arrears: row.arrears,
        })),
      };

      await apiRequest("/salary/payroll/batch", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      setSuccessMessage(
        `Successfully batch-processed payroll for ${calculatorRows.length} employees for ${MONTH_NAMES[entryMonth - 1]} ${entryYear}.`,
      );
      fetchPayrollEntryPeriod(entryYear, entryMonth);
      fetchDashboard();
    } catch (err: any) {
      alert(err.message || "Failed to batch process payroll");
    } finally {
      setCalculatorBatchSaving(false);
    }
  };

  // ─── PDF DOWNLOAD & PRINT HELPERS ─────────────────────────────────

  const [pdfGenerating, setPdfGenerating] = useState(false);

  const handleDownloadPayrollPdf = async (
    payrollId: string,
    employeeName: string,
    month: number,
    year: number,
  ) => {
    try {
      setPdfGenerating(true);
      const monthName = MONTH_NAMES[month - 1] || String(month);
      const cleanName = employeeName.replace(/[^a-zA-Z0-9]/g, "_");
      const filename = `Payslip_${cleanName}_${monthName}_${year}.pdf`;
      const downloadEndpoint = `/api/salary/payroll/${payrollId}/pdf?download=true`;

      const res = await fetch(downloadEndpoint, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to generate payslip PDF");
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
      alert(err.message || "Failed to download payslip PDF");
    } finally {
      setPdfGenerating(false);
    }
  };

  const handleDownloadStatementPdf = async (
    employeeId: string,
    employeeName: string,
  ) => {
    try {
      setPdfGenerating(true);
      const cleanName = employeeName.replace(/[^a-zA-Z0-9]/g, "_");
      const filename = `Payroll_Statement_${cleanName}.pdf`;
      const downloadEndpoint = `/api/salary/statement/pdf?employeeId=${employeeId}&download=true`;

      const res = await fetch(downloadEndpoint, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to generate statement PDF");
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
      alert(err.message || "Failed to download statement PDF");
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
        setTimeout(() => document.body.removeChild(iframe), 2500);
      }, 400);
    };
  };

  // ─── FILTERING & SORTING ────────────────────────────────────────────

  const activeSalaryCount = useMemo(() => {
    if (!dashboardData) return 0;
    return dashboardData.employees.filter(
      (e) => e.baseMonthlySalary > 0 || Math.abs(e.netDue) > 0.01,
    ).length;
  }, [dashboardData]);

  const totalEmployeeCount = dashboardData?.employees.length || 0;

  const filteredAndSortedEmployees = useMemo(() => {
    if (!dashboardData) return [];

    let list = dashboardData.employees;

    // By default, hide those who do not have either monthly base non-zero or total net due non-zero
    if (viewMode === "SALARY_ACTIVE") {
      list = list.filter((emp) => emp.baseMonthlySalary > 0 || Math.abs(emp.netDue) > 0.01);
    }

    // Search filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (emp) =>
          emp.name.toLowerCase().includes(q) ||
          emp.formattedId.toLowerCase().includes(q) ||
          emp.role.toLowerCase().includes(q),
      );
    }

    // Sorting
    return [...list].sort((a, b) => {
      let valA: any = 0;
      let valB: any = 0;

      switch (sortBy) {
        case "employee":
          valA = a.name.toLowerCase();
          valB = b.name.toLowerCase();
          break;
        case "role":
          valA = (a.role || "").toLowerCase();
          valB = (b.role || "").toLowerCase();
          break;
        case "base":
          valA = a.baseMonthlySalary;
          valB = b.baseMonthlySalary;
          break;
        case "openingBalance":
          valA = a.openingBalance;
          valB = b.openingBalance;
          break;
        case "payrollThisMonth":
          valA = a.payrollThisMonth;
          valB = b.payrollThisMonth;
          break;
        case "paidThisMonth":
          valA = a.paidThisMonth;
          valB = b.paidThisMonth;
          break;
        case "netDue":
        default:
          valA = a.netDue;
          valB = b.netDue;
          break;
      }

      if (valA < valB) return sortOrder === "asc" ? -1 : 1;
      if (valA > valB) return sortOrder === "asc" ? 1 : -1;
      return 0;
    });
  }, [dashboardData, viewMode, searchQuery, sortBy, sortOrder]);

  const isDashboardFiltered = Boolean(searchQuery.trim() || viewMode !== "ALL");

  // Dynamic KPIs calculated from filtered and sorted employees
  const dynamicKPIs = useMemo(() => {
    if (!dashboardData) {
      return {
        totalMonthlyBaseSalary: 0,
        payrollGeneratedThisMonth: 0,
        disbursedThisMonth: 0,
        totalOutstandingDue: 0,
      };
    }
    const totalMonthlyBaseSalary = filteredAndSortedEmployees.reduce(
      (sum, e) => sum + (e.baseMonthlySalary || 0),
      0,
    );
    const payrollGeneratedThisMonth = filteredAndSortedEmployees.reduce(
      (sum, e) => sum + (e.payrollThisMonth || 0),
      0,
    );
    const disbursedThisMonth = filteredAndSortedEmployees.reduce(
      (sum, e) => sum + (e.paidThisMonth || 0),
      0,
    );
    const totalOutstandingDue = filteredAndSortedEmployees.reduce(
      (sum, e) => sum + (e.netDue || 0),
      0,
    );

    return {
      totalMonthlyBaseSalary,
      payrollGeneratedThisMonth,
      disbursedThisMonth,
      totalOutstandingDue,
    };
  }, [dashboardData, filteredAndSortedEmployees]);

  const paginatedEmployees = useMemo(() => {
    const start = (dashboardPage - 1) * dashboardPageSize;
    return filteredAndSortedEmployees.slice(start, start + dashboardPageSize);
  }, [filteredAndSortedEmployees, dashboardPage, dashboardPageSize]);

  const toggleSort = (column: typeof sortBy) => {
    if (sortBy === column) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(column);
      setSortOrder("desc");
    }
  };

  // Counts in Payroll Entry
  const missingRecordsCount = useMemo(() => {
    return calculatorRows.filter((r) => !r.isProcessed).length;
  }, [calculatorRows]);

  const processedRecordsCount = useMemo(() => {
    return calculatorRows.filter((r) => r.isProcessed).length;
  }, [calculatorRows]);

  // Filtered rows in Payroll Entry
  const filteredCalculatorRows = useMemo(() => {
    let list = calculatorRows;
    if (entryStatusFilter === "MISSING") {
      list = list.filter((r) => !r.isProcessed);
    } else if (entryStatusFilter === "PROCESSED") {
      list = list.filter((r) => r.isProcessed);
    }
    if (!payrollEntrySearch.trim()) return list;
    const q = payrollEntrySearch.toLowerCase().trim();
    return list.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.formattedId.toLowerCase().includes(q) ||
        r.role.toLowerCase().includes(q),
    );
  }, [calculatorRows, entryStatusFilter, payrollEntrySearch]);

  const paginatedCalculatorRows = useMemo(() => {
    const start = (payrollEntryPage - 1) * payrollEntryPageSize;
    return filteredCalculatorRows.slice(start, start + payrollEntryPageSize);
  }, [filteredCalculatorRows, payrollEntryPage, payrollEntryPageSize]);

  const daysInEntryMonth = useMemo(() => {
    return new Date(Date.UTC(entryYear, entryMonth, 0)).getUTCDate();
  }, [entryYear, entryMonth]);

  return (
    <AuthGate>
      <div className="w-full font-sans text-slate-800">
        <div className="mx-auto w-full max-w-[1680px] 2xl:max-w-[1850px] space-y-6">

          {/* ─── TOP HEADER BAR ─────────────────────────────────────── */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-tr from-blue-700 to-indigo-600 text-white shadow-md shadow-blue-500/20">
                <Wallet size={22} className="stroke-[2.2]" />
              </div>
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                  HRM Salary & Payroll
                </h1>
                <p className="text-xs text-slate-500">
                  Compensation register, monthly mass calculations, disbursements & employee records
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={fetchDashboard}
                disabled={loading}
                className={buttonSecondary}
                title="Refresh salary data"
              >
                <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {/* Toast Notification */}
          {successMessage && (
            <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 shadow-sm animate-in fade-in slide-in-from-top duration-200">
              <CheckCircle2 size={18} className="text-emerald-600 flex-shrink-0" />
              <span className="font-medium">{successMessage}</span>
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 shadow-sm">
              <AlertCircle size={18} className="text-rose-600 flex-shrink-0" />
              <span className="font-medium">{error}</span>
            </div>
          )}

          {/* ─── 4 TOP KPI CARDS ────────────────────────────────────── */}
          {dashboardData && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:shadow-md">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Active Monthly Base
                  </span>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                    <Users size={18} />
                  </div>
                </div>
                <div className="mt-3">
                  <div className="text-2xl font-extrabold tracking-tight text-slate-900">
                    {formatINR(dynamicKPIs.totalMonthlyBaseSalary)}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                    <span className="inline-block h-2 w-2 rounded-full bg-blue-500" />
                    <span>
                      {isDashboardFiltered
                        ? `Filtered base (${filteredAndSortedEmployees.length} staff)`
                        : "Company-wide committed base payroll"}
                    </span>
                  </div>
                </div>
              </div>

              <div className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:shadow-md">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Generated This Month
                  </span>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-50 text-purple-700">
                    <Receipt size={18} />
                  </div>
                </div>
                <div className="mt-3">
                  <div className="text-2xl font-extrabold tracking-tight text-purple-950">
                    {formatINR(dynamicKPIs.payrollGeneratedThisMonth)}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                    <span className="inline-block h-2 w-2 rounded-full bg-purple-500" />
                    <span>
                      {isDashboardFiltered
                        ? `Filtered runs (${filteredAndSortedEmployees.length} staff)`
                        : "Processed runs for current month"}
                    </span>
                  </div>
                </div>
              </div>

              <div className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:shadow-md">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Disbursed This Month
                  </span>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                    <ArrowDownRight size={18} />
                  </div>
                </div>
                <div className="mt-3">
                  <div className="text-2xl font-extrabold tracking-tight text-emerald-950">
                    {formatINR(dynamicKPIs.disbursedThisMonth)}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                    <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" />
                    <span>
                      {isDashboardFiltered
                        ? `Filtered disbursed (${filteredAndSortedEmployees.length} staff)`
                        : "Bank transfers & UPI disbursed"}
                    </span>
                  </div>
                </div>
              </div>

              <div className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:shadow-md">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Total Outstanding Due
                  </span>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                    <TrendingUp size={18} />
                  </div>
                </div>
                <div className="mt-3">
                  <div className="text-2xl font-extrabold tracking-tight text-amber-950">
                    {formatINR(dynamicKPIs.totalOutstandingDue)}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                    <span className="inline-block h-2 w-2 rounded-full bg-amber-500" />
                    <span>
                      {isDashboardFiltered
                        ? `Filtered balance (${filteredAndSortedEmployees.length} staff)`
                        : "Cumulative unpaid balance due"}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ─── MAIN TABS: DASHBOARD VS PAYROLL ENTRY ───────────────── */}
          <div className="flex items-center gap-2 border-b border-slate-200/80 pb-1">
            <button
              type="button"
              onClick={() => setMainTab("dashboard")}
              className={`flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition ${
                mainTab === "dashboard"
                  ? "bg-blue-700 text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Users size={16} />
              <span>Dashboard</span>
            </button>

            <button
              type="button"
              onClick={() => setMainTab("payroll-entry")}
              className={`flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition ${
                mainTab === "payroll-entry"
                  ? "bg-blue-700 text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <FileCheck size={16} />
              <span>Payroll Entry</span>
            </button>
          </div>

          {/* ───────────────────────────────────────────────────────────── */}
          {/* TAB 1: DASHBOARD & OVERVIEW                                   */}
          {/* ───────────────────────────────────────────────────────────── */}
          {mainTab === "dashboard" && (
            <div className="space-y-4">
              {/* Filter Bar */}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative flex-1 max-w-md">
                  <Search
                    size={16}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setDashboardPage(1);
                    }}
                    placeholder="Search by name, RCX ID, or role..."
                    className={`${inputClass} pl-9`}
                  />
                </div>

                {/* View Mode Toggle: Active Compensation VS View All */}
                <div className="flex items-center gap-2">
                  <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => {
                        setViewMode("SALARY_ACTIVE");
                        setDashboardPage(1);
                      }}
                      className={`rounded-lg px-3 py-1.5 transition whitespace-nowrap ${
                        viewMode === "SALARY_ACTIVE"
                          ? "bg-blue-700 text-white shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Active ({activeSalaryCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setViewMode("ALL");
                        setDashboardPage(1);
                      }}
                      className={`rounded-lg px-3 py-1.5 transition whitespace-nowrap ${
                        viewMode === "ALL"
                          ? "bg-blue-700 text-white shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      All ({totalEmployeeCount})
                    </button>
                  </div>
                </div>
              </div>

              {/* Clickable Employee Table */}
              <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm text-slate-600">
                    <thead className="border-b border-slate-100 bg-slate-50/75 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th
                          className="py-3.5 pl-6 pr-3 cursor-pointer select-none hover:text-slate-900 transition"
                          onClick={() => toggleSort("employee")}
                        >
                          <div className="flex items-center gap-1.5">
                            <span>Employee</span>
                            {sortBy === "employee" ? (
                              sortOrder === "asc" ? <ArrowUp size={13} className="text-blue-600" /> : <ArrowDown size={13} className="text-blue-600" />
                            ) : (
                              <ArrowUpDown size={12} className="opacity-40" />
                            )}
                          </div>
                        </th>

                        <th
                          className="px-3 py-3.5 cursor-pointer select-none hover:text-slate-900 transition"
                          onClick={() => toggleSort("role")}
                        >
                          <div className="flex items-center gap-1.5">
                            <span>Department / Role</span>
                            {sortBy === "role" ? (
                              sortOrder === "asc" ? <ArrowUp size={13} className="text-blue-600" /> : <ArrowDown size={13} className="text-blue-600" />
                            ) : (
                              <ArrowUpDown size={12} className="opacity-40" />
                            )}
                          </div>
                        </th>

                        <th
                          className="px-3 py-3.5 text-right cursor-pointer select-none hover:text-slate-900 transition"
                          onClick={() => toggleSort("base")}
                        >
                          <div className="flex items-center justify-end gap-1.5">
                            <span>Monthly Base</span>
                            {sortBy === "base" ? (
                              sortOrder === "asc" ? <ArrowUp size={13} className="text-blue-600" /> : <ArrowDown size={13} className="text-blue-600" />
                            ) : (
                              <ArrowUpDown size={12} className="opacity-40" />
                            )}
                          </div>
                        </th>

                        <th
                          className="px-3 py-3.5 text-right cursor-pointer select-none hover:text-slate-900 transition"
                          onClick={() => toggleSort("openingBalance")}
                        >
                          <div className="flex items-center justify-end gap-1.5">
                            <span>Opening Balance</span>
                            {sortBy === "openingBalance" ? (
                              sortOrder === "asc" ? <ArrowUp size={13} className="text-blue-600" /> : <ArrowDown size={13} className="text-blue-600" />
                            ) : (
                              <ArrowUpDown size={12} className="opacity-40" />
                            )}
                          </div>
                        </th>

                        <th
                          className="px-3 py-3.5 text-right cursor-pointer select-none hover:text-slate-900 transition"
                          onClick={() => toggleSort("payrollThisMonth")}
                        >
                          <div className="flex items-center justify-end gap-1.5">
                            <span>This Month Payroll</span>
                            {sortBy === "payrollThisMonth" ? (
                              sortOrder === "asc" ? <ArrowUp size={13} className="text-blue-600" /> : <ArrowDown size={13} className="text-blue-600" />
                            ) : (
                              <ArrowUpDown size={12} className="opacity-40" />
                            )}
                          </div>
                        </th>

                        <th
                          className="px-3 py-3.5 text-right cursor-pointer select-none hover:text-slate-900 transition"
                          onClick={() => toggleSort("paidThisMonth")}
                        >
                          <div className="flex items-center justify-end gap-1.5">
                            <span>Paid This Month</span>
                            {sortBy === "paidThisMonth" ? (
                              sortOrder === "asc" ? <ArrowUp size={13} className="text-blue-600" /> : <ArrowDown size={13} className="text-blue-600" />
                            ) : (
                              <ArrowUpDown size={12} className="opacity-40" />
                            )}
                          </div>
                        </th>

                        <th
                          className="py-3.5 pl-3 pr-6 text-right cursor-pointer select-none hover:text-slate-900 transition"
                          onClick={() => toggleSort("netDue")}
                        >
                          <div className="flex items-center justify-end gap-1.5">
                            <span>Total Net Due</span>
                            {sortBy === "netDue" ? (
                              sortOrder === "asc" ? <ArrowUp size={13} className="text-blue-600" /> : <ArrowDown size={13} className="text-blue-600" />
                            ) : (
                              <ArrowUpDown size={12} className="opacity-40" />
                            )}
                          </div>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {loading ? (
                        <tr>
                          <td colSpan={7} className="py-12 text-center text-slate-400">
                            <RefreshCw size={24} className="mx-auto animate-spin mb-2 text-blue-600" />
                            Loading compensation records...
                          </td>
                        </tr>
                      ) : filteredAndSortedEmployees.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-12 text-center text-slate-400">
                            No employees found. Try switching to &quot;View All Employees&quot; or clearing your search.
                          </td>
                        </tr>
                      ) : (
                        paginatedEmployees.map((emp) => (
                          <tr
                            key={emp.id}
                            onClick={() => openEmployeeModal(emp)}
                            className="transition hover:bg-blue-50/40 cursor-pointer group select-none"
                          >
                            <td className="py-3.5 pl-6 pr-3">
                              <div className="flex items-center gap-3">
                                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 font-bold text-xs text-slate-700 border border-slate-200/60 group-hover:bg-blue-100 group-hover:text-blue-800 transition">
                                  {emp.name.substring(0, 2).toUpperCase()}
                                </div>
                                <div>
                                  <div className="font-semibold text-slate-900 group-hover:text-blue-700 transition flex items-center gap-2">
                                    <span>{emp.name}</span>
                                    {emp.status !== "Working" && emp.status !== "Part Time" && (
                                      <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                                        {emp.status}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-xs font-mono text-slate-400">
                                    {emp.formattedId}
                                  </div>
                                </div>
                              </div>
                            </td>

                            <td className="px-3 py-3.5">
                              <span className="inline-block max-w-[200px] truncate text-slate-700 font-medium">
                                {emp.role || "Unassigned"}
                              </span>
                            </td>

                            <td className="px-3 py-3.5 text-right font-semibold text-slate-900">
                              {emp.baseMonthlySalary > 0 ? formatINR(emp.baseMonthlySalary) : "—"}
                            </td>

                            <td className="px-3 py-3.5 text-right font-medium">
                              {emp.openingBalance !== 0 ? (
                                <div>
                                  <span className="font-semibold text-slate-900">{formatINR(emp.openingBalance)}</span>
                                  {emp.openingBalanceDate && (
                                    <div className="text-[10px] text-slate-400 font-normal">
                                      as of {emp.openingBalanceDate}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>

                            <td className="px-3 py-3.5 text-right font-medium text-slate-900">
                              {emp.payrollThisMonth > 0 ? formatINR(emp.payrollThisMonth) : "—"}
                            </td>

                            <td className="px-3 py-3.5 text-right font-medium text-slate-700">
                              {emp.paidThisMonth > 0 ? formatINR(emp.paidThisMonth) : "—"}
                            </td>

                            <td className="py-3.5 pl-3 pr-6 text-right">
                              <span
                                className={`font-bold text-base ${
                                  emp.netDue > 0
                                    ? "text-amber-800"
                                    : emp.netDue < 0
                                      ? "text-emerald-700"
                                      : "text-slate-400"
                                }`}
                              >
                                {formatINR(emp.netDue)}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination & Records Per Page */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-slate-200 bg-slate-50/60 px-5 py-3 text-xs text-slate-500">
                  <div className="flex flex-wrap items-center gap-3">
                    <span>
                      {filteredAndSortedEmployees.length > 0
                        ? `Showing ${(dashboardPage - 1) * dashboardPageSize + 1}–${Math.min(
                            dashboardPage * dashboardPageSize,
                            filteredAndSortedEmployees.length,
                          )} of ${filteredAndSortedEmployees.length} employees`
                        : "No employees found"}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-slate-400">Records per page:</span>
                      <select
                        value={dashboardPageSize}
                        onChange={(e) => {
                          setDashboardPageSize(Number(e.target.value));
                          setDashboardPage(1);
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-700 outline-none focus:border-blue-600 cursor-pointer"
                      >
                        <option value={10}>10</option>
                        <option value={25}>25</option>
                        <option value={50}>50</option>
                        <option value={100}>100</option>
                        <option value={1000}>All</option>
                      </select>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={dashboardPage <= 1}
                      onClick={() => setDashboardPage((p) => Math.max(1, p - 1))}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <span className="font-medium text-slate-700 px-2">
                      Page {dashboardPage} of {Math.max(Math.ceil(filteredAndSortedEmployees.length / dashboardPageSize), 1)}
                    </span>
                    <button
                      type="button"
                      disabled={dashboardPage >= Math.ceil(filteredAndSortedEmployees.length / dashboardPageSize)}
                      onClick={() => setDashboardPage((p) => p + 1)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ───────────────────────────────────────────────────────────── */}
          {/* TAB 2: PAYROLL ENTRY                                          */}
          {/* ───────────────────────────────────────────────────────────── */}
          {mainTab === "payroll-entry" && (
            <div className="space-y-4">
              {/* Period Selector Bar Inside Tab */}
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2">
                    <Calendar size={18} className="text-blue-700" />
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                      Select Period:
                    </span>
                  </div>

                  <select
                    value={entryMonth}
                    onChange={(e) => setEntryMonth(Number(e.target.value))}
                    className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 outline-none hover:bg-slate-100 transition"
                  >
                    {MONTH_NAMES.map((m, idx) => (
                      <option key={m} value={idx + 1}>
                        {m}
                      </option>
                    ))}
                  </select>

                  <select
                    value={entryYear}
                    onChange={(e) => setEntryYear(Number(e.target.value))}
                    className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 outline-none hover:bg-slate-100 transition"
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
                      setEntryMonth(currentMonth);
                      setEntryYear(currentYear);
                    }}
                    className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50 transition"
                  >
                    Current Month
                  </button>

                  <div className="flex items-center gap-1.5 rounded-xl bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-900 border border-blue-200/60">
                    <span>{daysInEntryMonth} Days in Month</span>
                    <span className="text-blue-400 font-normal">
                      ({entryMonth === 3 || daysInEntryMonth === 31 ? "26 Full + 5 Off" : "26 Full + 4 Off"} = 100% Full Salary)
                    </span>
                  </div>

                  {/* Status Quick Filters */}
                  <div className="flex items-center gap-1.5 border-l border-slate-200 pl-3">
                    <button
                      type="button"
                      onClick={() => setEntryStatusFilter("ALL")}
                      className={`rounded-xl px-2.5 py-1 text-xs font-semibold transition ${
                        entryStatusFilter === "ALL"
                          ? "bg-slate-900 text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      All Active ({calculatorRows.length})
                    </button>

                    <button
                      type="button"
                      onClick={() => setEntryStatusFilter("MISSING")}
                      className={`flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-bold transition ${
                        entryStatusFilter === "MISSING"
                          ? "bg-amber-500 text-white shadow-sm"
                          : "bg-amber-50 text-amber-900 border border-amber-300 hover:bg-amber-100"
                      }`}
                    >
                      <AlertCircle size={12} className={entryStatusFilter === "MISSING" ? "text-white" : "text-amber-600"} />
                      <span>No Record ({missingRecordsCount})</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setEntryStatusFilter("PROCESSED")}
                      className={`flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-semibold transition ${
                        entryStatusFilter === "PROCESSED"
                          ? "bg-emerald-600 text-white shadow-sm"
                          : "bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100"
                      }`}
                    >
                      <CheckCircle2 size={12} className={entryStatusFilter === "PROCESSED" ? "text-white" : "text-emerald-600"} />
                      <span>Already Added ({processedRecordsCount})</span>
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={payrollEntrySearch}
                      onChange={(e) => setPayrollEntrySearch(e.target.value)}
                      placeholder="Filter entry staff..."
                      className="rounded-xl border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs outline-none"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleBatchProcessAll}
                    disabled={calculatorBatchSaving || calculatorRows.length === 0}
                    className={`${buttonPrimary} whitespace-nowrap shrink-0`}
                  >
                    <CheckCircle2 size={15} />
                    <span>
                      {calculatorBatchSaving ? "Committing..." : "Commit Batch"}
                    </span>
                  </button>
                </div>
              </div>

              {/* Mass Run Table */}
              <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-700">
                    <thead className="border-b border-slate-100 bg-slate-50/75 font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="py-3 pl-4 pr-2">Employee</th>
                        <th className="px-2 py-3 text-right">Base Salary</th>
                        <th className="px-2 py-3 text-center">Full Days</th>
                        <th className="px-2 py-3 text-center">Half Days</th>
                        <th className="px-2 py-3 text-center">Off Days</th>
                        <th className="px-2 py-3 text-center">Paid Leave</th>
                        <th className="px-2 py-3 text-center bg-blue-50/40">Paid Days</th>
                        <th className="px-2 py-3 text-right">Daily Wage</th>
                        <th className="px-2 py-3 text-right">Gross Wages</th>
                        <th className="px-2 py-3 text-center">Overtime</th>
                        <th className="px-2 py-3 text-center">Penalties</th>
                        <th className="px-2 py-3 text-center">Extras</th>
                        <th className="px-2 py-3 text-center text-rose-700 bg-rose-50/40">Fund Penalty</th>
                        <th className="px-2 py-3 text-right bg-emerald-50/40 font-bold">To Pay (Net)</th>
                        <th className="px-2 py-3 text-center">Status</th>
                        <th className="py-3 pl-2 pr-4 text-center">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredCalculatorRows.length === 0 ? (
                        <tr>
                          <td colSpan={16} className="py-8 text-center text-slate-400">
                            No employees with active base salary in this period.
                          </td>
                        </tr>
                      ) : (
                        paginatedCalculatorRows.map((row) => (
                          <tr
                            key={row.employeeId}
                            className={`transition ${
                              !row.isProcessed
                                ? "bg-amber-50/20 hover:bg-amber-50/45 border-l-4 border-l-amber-500"
                                : "hover:bg-slate-50/60 border-l-4 border-l-transparent"
                            }`}
                          >
                            <td className="py-2.5 pl-4 pr-2">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-slate-900">{row.name}</span>
                                {!row.isProcessed && (
                                  <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900 border border-amber-300">
                                    <AlertCircle size={10} className="text-amber-600" />
                                    No Record
                                  </span>
                                )}
                              </div>
                              <div className="font-mono text-[11px] text-slate-400">
                                {row.formattedId} &bull; <span className="font-sans text-slate-500">{row.role}</span>
                              </div>
                            </td>

                            <td className="px-2 py-2.5 text-right font-medium">
                              {formatINR(row.baseMonthlySalary)}
                            </td>

                            <td className="px-1 py-2.5 text-center">
                              <input
                                type="number"
                                min={0}
                                max={31}
                                step="0.5"
                                value={row.fullDays}
                                onChange={(e) =>
                                  handleCalculatorChange(
                                    row.employeeId,
                                    "fullDays",
                                    parseFloat(e.target.value) || 0,
                                  )
                                }
                                className="w-14 rounded-lg border border-slate-200 px-1.5 py-1 text-center font-medium text-xs outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-100"
                              />
                            </td>

                            <td className="px-1 py-2.5 text-center">
                              <input
                                type="number"
                                min={0}
                                max={31}
                                step="0.5"
                                value={row.halfDays}
                                onChange={(e) =>
                                  handleCalculatorChange(
                                    row.employeeId,
                                    "halfDays",
                                    parseFloat(e.target.value) || 0,
                                  )
                                }
                                className="w-14 rounded-lg border border-slate-200 px-1.5 py-1 text-center font-medium text-xs outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-100"
                              />
                            </td>

                            <td className="px-1 py-2.5 text-center">
                              <input
                                type="number"
                                min={0}
                                max={10}
                                value={row.offDays}
                                onChange={(e) =>
                                  handleCalculatorChange(
                                    row.employeeId,
                                    "offDays",
                                    parseFloat(e.target.value) || 0,
                                  )
                                }
                                className="w-14 rounded-lg border border-slate-200 px-1.5 py-1 text-center font-medium text-xs outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-100"
                              />
                            </td>

                            <td className="px-1 py-2.5 text-center">
                              <input
                                type="number"
                                min={0}
                                max={15}
                                value={row.paidLeave}
                                onChange={(e) =>
                                  handleCalculatorChange(
                                    row.employeeId,
                                    "paidLeave",
                                    parseFloat(e.target.value) || 0,
                                  )
                                }
                                className="w-14 rounded-lg border border-slate-200 px-1.5 py-1 text-center font-medium text-xs outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-100"
                              />
                            </td>

                            <td className="px-2 py-2.5 text-center font-semibold bg-blue-50/40 text-blue-900">
                              {row.paidDays}
                            </td>

                            <td className="px-2 py-2.5 text-right text-slate-500 font-mono">
                              {formatINR(row.dailyWage)}
                            </td>

                            <td className="px-2 py-2.5 text-right font-medium text-slate-800">
                              {formatINR(row.grossWages)}
                            </td>

                            <td className="px-1 py-2.5 text-center">
                              <input
                                type="number"
                                min={0}
                                step="100"
                                value={row.overtime || ""}
                                placeholder="0"
                                onChange={(e) =>
                                  handleCalculatorChange(
                                    row.employeeId,
                                    "overtime",
                                    parseFloat(e.target.value) || 0,
                                  )
                                }
                                className="w-16 rounded-lg border border-slate-200 px-1.5 py-1 text-right text-xs outline-none focus:border-blue-600 focus:ring-1"
                              />
                            </td>

                            <td className="px-1 py-2.5 text-center">
                              <input
                                type="number"
                                min={0}
                                step="50"
                                value={row.penalties || ""}
                                placeholder="0"
                                onChange={(e) =>
                                  handleCalculatorChange(
                                    row.employeeId,
                                    "penalties",
                                    parseFloat(e.target.value) || 0,
                                  )
                                }
                                className="w-16 rounded-lg border border-slate-200 px-1.5 py-1 text-right text-xs outline-none focus:border-blue-600 focus:ring-1 text-rose-700"
                              />
                            </td>

                            <td className="px-1 py-2.5 text-center">
                              <input
                                type="number"
                                min={0}
                                step="100"
                                value={row.extras || ""}
                                placeholder="0"
                                onChange={(e) =>
                                  handleCalculatorChange(
                                    row.employeeId,
                                    "extras",
                                    parseFloat(e.target.value) || 0,
                                  )
                                }
                                className="w-16 rounded-lg border border-slate-200 px-1.5 py-1 text-right text-xs outline-none focus:border-blue-600 focus:ring-1"
                              />
                            </td>

                            <td className="px-1 py-2.5 text-center bg-rose-50/20">
                              <input
                                type="number"
                                min={0}
                                step="50"
                                value={row.fundPenalty || ""}
                                placeholder="0"
                                title="Fund Penalty deduction (settles late expense penalties)"
                                onChange={(e) =>
                                  handleCalculatorChange(
                                    row.employeeId,
                                    "fundPenalty",
                                    parseFloat(e.target.value) || 0,
                                  )
                                }
                                className="w-16 rounded-lg border border-rose-200 bg-white px-1.5 py-1 text-right text-xs outline-none focus:border-rose-600 focus:ring-1 text-rose-700 font-semibold"
                              />
                              {(row.expensePenaltyDue || 0) > 0 && (
                                <button
                                  type="button"
                                  onClick={() => handleCalculatorChange(row.employeeId, "fundPenalty", row.expensePenaltyDue || 0)}
                                  className="block w-full text-center text-[10px] text-rose-600 hover:text-rose-800 hover:underline font-medium mt-0.5 truncate"
                                  title="Click to apply pending expense penalty"
                                >
                                  Due: {formatINR(row.expensePenaltyDue || 0)}
                                </button>
                              )}
                            </td>

                            <td className="px-2 py-2.5 text-right font-bold text-emerald-800 bg-emerald-50/40 text-sm">
                              {formatINR(row.toPay)}
                            </td>

                            <td className="px-2 py-2.5 text-center whitespace-nowrap">
                              {row.isProcessed ? (
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-700 border border-emerald-200">
                                  <CheckCircle2 size={12} className="text-emerald-600" /> Already Added
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-bold text-amber-900 border border-amber-300 shadow-sm animate-pulse">
                                  <AlertCircle size={12} className="text-amber-600 shrink-0" /> Active Base • No Record
                                </span>
                              )}
                            </td>

                            <td className="py-2.5 pl-2 pr-4 text-center">
                              <button
                                type="button"
                                onClick={() => handleProcessSinglePayroll(row)}
                                disabled={actionLoading}
                                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-white transition ${
                                  row.isProcessed
                                    ? "bg-slate-800 hover:bg-slate-900"
                                    : "bg-blue-700 hover:bg-blue-800 shadow-sm shadow-blue-500/20"
                                }`}
                              >
                                {row.isProcessed ? "Update" : "Add Payroll"}
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination & Records Per Page */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-slate-200 bg-slate-50/60 px-5 py-3 text-xs text-slate-500">
                  <div className="flex flex-wrap items-center gap-3">
                    <span>
                      {filteredCalculatorRows.length > 0
                        ? `Showing ${(payrollEntryPage - 1) * payrollEntryPageSize + 1}–${Math.min(
                            payrollEntryPage * payrollEntryPageSize,
                            filteredCalculatorRows.length,
                          )} of ${filteredCalculatorRows.length} entry records`
                        : "No entry records found"}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-slate-400">Records per page:</span>
                      <select
                        value={payrollEntryPageSize}
                        onChange={(e) => {
                          setPayrollEntryPageSize(Number(e.target.value));
                          setPayrollEntryPage(1);
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-700 outline-none focus:border-blue-600 cursor-pointer"
                      >
                        <option value={10}>10</option>
                        <option value={25}>25</option>
                        <option value={50}>50</option>
                        <option value={100}>100</option>
                        <option value={1000}>All</option>
                      </select>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={payrollEntryPage <= 1}
                      onClick={() => setPayrollEntryPage((p) => Math.max(1, p - 1))}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <span className="font-medium text-slate-700 px-2">
                      Page {payrollEntryPage} of {Math.max(Math.ceil(filteredCalculatorRows.length / payrollEntryPageSize), 1)}
                    </span>
                    <button
                      type="button"
                      disabled={payrollEntryPage >= Math.ceil(filteredCalculatorRows.length / payrollEntryPageSize)}
                      onClick={() => setPayrollEntryPage((p) => p + 1)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

        </div>

        {/* ───────────────────────────────────────────────────────────── */}
        {/* CENTRAL RECORD VIEWING POPUP MODAL (REFERENCED FROM LEADS)    */}
        {/* ───────────────────────────────────────────────────────────── */}
        {selectedEmployee && (
          <div
            className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/60 p-2 sm:p-5 backdrop-blur-sm flex justify-center items-start sm:items-center animate-in fade-in duration-150"
            role="dialog"
            aria-modal="true"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setSelectedEmployeeId(null);
            }}
          >
            <div className="w-full max-w-6xl xl:max-w-[1560px] 2xl:max-w-[1680px] rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-200">

              {/* 1. Modal Header */}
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
                        {selectedEmployee.status}
                      </span>
                    </div>
                    <h2 className="text-xl font-bold tracking-tight text-slate-950 sm:text-2xl mt-0.5">
                      {selectedEmployee.name}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {selectedEmployee.role || "Staff Member"} • Preferred Pay Day: {selectedEmployee.salaryDay} of month
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right hidden sm:block">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 block">
                      Net Balance Due
                    </span>
                    <span className="text-xl font-extrabold text-amber-800">
                      {formatINR(selectedEmployee.netDue)}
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

              {/* 2. Action Buttons Bar */}
              <div className="border-b border-slate-200 bg-slate-50/80 px-6 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleOpenSalaryUpdate}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-blue-800 transition whitespace-nowrap shrink-0"
                  >
                    <Edit3 size={14} />
                    <span>Revision</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleOpenTurnover}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 transition whitespace-nowrap shrink-0"
                  >
                    <UserX size={14} />
                    <span>Exit</span>
                  </button>
                </div>

                <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
                  <Shield size={14} className="text-emerald-600" />
                  <span>HRM & Payroll Control</span>
                </div>
              </div>

              {/* 3. Inner Tabs */}
              <div className="border-b border-slate-200 bg-white px-6 flex gap-6 text-sm font-semibold overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setModalTab("overview")}
                  className={`py-3 border-b-2 transition whitespace-nowrap shrink-0 ${
                    modalTab === "overview"
                      ? "border-blue-700 text-blue-700"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Overview
                </button>

                <button
                  type="button"
                  onClick={() => setModalTab("disbursements")}
                  className={`py-3 border-b-2 transition whitespace-nowrap shrink-0 ${
                    modalTab === "disbursements"
                      ? "border-blue-700 text-blue-700"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Disbursements ({modalPayments.length})
                </button>

                <button
                  type="button"
                  onClick={() => setModalTab("payrolls")}
                  className={`py-3 border-b-2 transition whitespace-nowrap shrink-0 ${
                    modalTab === "payrolls"
                      ? "border-blue-700 text-blue-700"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Payrolls ({modalPayrolls.length})
                </button>

                <button
                  type="button"
                  onClick={() => setModalTab("statement")}
                  className={`py-3 border-b-2 transition whitespace-nowrap shrink-0 ${
                    modalTab === "statement"
                      ? "border-blue-700 text-blue-700"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Financial Ledger
                </button>

                <button
                  type="button"
                  onClick={() => setModalTab("timeline")}
                  className={`py-3 border-b-2 transition whitespace-nowrap shrink-0 ${
                    modalTab === "timeline"
                      ? "border-blue-700 text-blue-700"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Timeline ({modalTimeline.length})
                </button>
              </div>

              {/* 4. Tab Body Content */}
              <div className="flex-1 overflow-y-auto p-6 bg-slate-50/50">
                {modalDataLoading ? (
                  <div className="py-12 text-center text-slate-400">
                    <RefreshCw size={24} className="mx-auto animate-spin mb-2 text-blue-600" />
                    Loading employee profile & ledger...
                  </div>
                ) : (
                  <>
                    {/* INNER TAB 1: OVERVIEW & PROFILE */}
                    {modalTab === "overview" && (
                      <div className="space-y-6">
                        {/* Financial Cards */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block">
                              Base Monthly Wage
                            </span>
                            <span className="text-xl font-bold text-slate-900 mt-1 block">
                              {formatINR(selectedEmployee.baseMonthlySalary)}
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
                              {formatINR(selectedEmployee.totalAccrued)}
                            </span>
                          </div>

                          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block">
                              Total Lifetime Paid
                            </span>
                            <span className="text-xl font-bold text-emerald-800 mt-1 block">
                              {formatINR(selectedEmployee.totalPaid)}
                            </span>
                          </div>
                        </div>

                        {/* Banking & Payout Details */}
                        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
                          <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
                            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                              <Building size={16} className="text-blue-700" />
                              Banking & Disbursement Account Details
                            </h3>
                            <button
                              type="button"
                              onClick={() => setSubActionModal("edit-profile")}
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
                                {editProfileForm.bankName || "—"}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400 block font-medium">Account Number</span>
                              <span className="font-semibold font-mono text-slate-800 text-sm">
                                {editProfileForm.accountNumber || "—"}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400 block font-medium">IFSC Code</span>
                              <span className="font-semibold font-mono text-slate-800 text-sm">
                                {editProfileForm.ifscCode || "—"}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400 block font-medium">Payment Method</span>
                              <span className="font-semibold text-slate-800">
                                {editProfileForm.paymentMethod || "Bank Transfer"}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400 block font-medium">Preferred Salary Day</span>
                              <span className="font-semibold text-slate-800">
                                Day {editProfileForm.salaryDay} of month
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400 block font-medium">UAN Number</span>
                              <span className="font-semibold font-mono text-slate-800">
                                {editProfileForm.uan || "—"}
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
                              Derived Salary Disbursements (Expense Records)
                            </span>
                            <span>
                              All salary disbursement records are derived automatically from finance expense records submitted upon this employee (Category: Salary). Manual creation, editing, or deletion is prohibited in HRM to prevent reconciliation mismatch.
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
                                      No expense salary disbursements found for this employee.
                                    </td>
                                  </tr>
                                ) : (
                                  modalPayments.map((p) => (
                                    <tr key={p.id} className="hover:bg-slate-50/70">
                                      <td className="py-3 pl-4 pr-2 font-medium text-slate-900">
                                        {displayDate(p.paymentDate)}
                                      </td>
                                      <td className="px-3 py-3 font-mono text-slate-600 font-semibold">
                                        {p.referenceNumber || "—"}
                                      </td>
                                      <td className="px-3 py-3">
                                        <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                                          {p.paymentMode}
                                        </span>
                                      </td>
                                      <td className="px-3 py-3 text-slate-600 max-w-sm truncate">
                                        {p.remarks || "Salary Disbursement"}
                                      </td>
                                      <td className="px-3 py-3 text-center">
                                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 border border-emerald-200">
                                          <CheckCircle2 size={10} className="text-emerald-600" />
                                          {p.status || "APPROVED"}
                                        </span>
                                      </td>
                                      <td className="py-3 pl-2 pr-4 text-right font-bold text-emerald-700 text-sm">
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

                    {/* INNER TAB 3: PAYROLLS (EDITABLE & PRINT PAY SLIP) */}
                    {modalTab === "payrolls" && (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <h3 className="text-sm font-bold text-slate-900">
                              Monthly Payroll Records
                            </h3>
                            <p className="text-xs text-slate-500">
                              Review payroll calculations, edit attendance and earnings, or print individual month payslips.
                            </p>
                          </div>
                        </div>

                        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                          <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs text-slate-600">
                              <thead className="border-b border-slate-100 bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
                                <tr>
                                  <th className="py-3 pl-4 pr-2">Period</th>
                                  <th className="px-2 py-3 text-right">Base Salary</th>
                                  <th className="px-2 py-3 text-center">Attendance (Paid / Days)</th>
                                  <th className="px-2 py-3 text-right">Gross Wages</th>
                                  <th className="px-2 py-3 text-right">Overtime</th>
                                  <th className="px-2 py-3 text-right text-rose-700">Penalties</th>
                                  <th className="px-2 py-3 text-right">Extras</th>
                                  <th className="px-2 py-3 text-right text-rose-700">Fund Penalty</th>
                                  <th className="px-2 py-3 text-right font-bold text-slate-900">Net To Pay</th>
                                  <th className="py-3 pl-2 pr-4 text-center">Actions</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {modalPayrolls.length === 0 ? (
                                  <tr>
                                    <td colSpan={10} className="py-8 text-center text-slate-400">
                                      No payroll records processed yet for this employee.
                                    </td>
                                  </tr>
                                ) : (
                                  modalPayrolls.map((rec) => (
                                    <tr key={rec.id} className="hover:bg-slate-50/70">
                                      <td className="py-3 pl-4 pr-2 font-bold text-slate-900">
                                        {MONTH_NAMES[rec.month - 1]} {rec.year}
                                        <span className="block font-normal text-[11px] text-slate-400">
                                          Total {rec.totalDaysInMonth} days
                                        </span>
                                      </td>
                                      <td className="px-2 py-3 text-right font-medium">
                                        {formatINR(rec.baseMonthlySalary)}
                                      </td>
                                      <td className="px-2 py-3 text-center">
                                        <span className="font-semibold text-blue-900 bg-blue-50/60 px-2 py-0.5 rounded-md">
                                          {rec.paidDays} / {rec.totalDaysInMonth}
                                        </span>
                                        <span className="block text-[10px] text-slate-400 mt-0.5">
                                          {rec.fullDays} full • {rec.offDays} off {rec.halfDays > 0 ? `• ${rec.halfDays} half` : ""}
                                        </span>
                                      </td>
                                      <td className="px-2 py-3 text-right text-slate-700">
                                        {formatINR(rec.grossWages)}
                                      </td>
                                      <td className="px-2 py-3 text-right text-slate-700">
                                        {rec.overtime > 0 ? formatINR(rec.overtime) : "—"}
                                      </td>
                                      <td className="px-2 py-3 text-right text-rose-700">
                                        {rec.penalties > 0 ? `-${formatINR(rec.penalties)}` : "—"}
                                      </td>
                                      <td className="px-2 py-3 text-right text-slate-700">
                                        {rec.extras > 0 ? formatINR(rec.extras) : "—"}
                                      </td>
                                      <td className="px-2 py-3 text-right text-rose-700 font-medium">
                                        {(rec.fundPenalty || 0) > 0 ? `-${formatINR(rec.fundPenalty)}` : "—"}
                                      </td>
                                      <td className="px-2 py-3 text-right font-extrabold text-emerald-800 text-sm">
                                        {formatINR(rec.toPay)}
                                      </td>
                                      <td className="py-3 pl-2 pr-4 text-center">
                                        <div className="flex items-center justify-center gap-1.5">
                                          <button
                                            type="button"
                                            onClick={() => handleOpenEditPayroll(rec)}
                                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 transition shadow-2xs whitespace-nowrap shrink-0"
                                            title="Edit payroll record"
                                          >
                                            <Edit3 size={12} />
                                            <span>Edit</span>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setSelectedPayrollForSlip(rec)}
                                            className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-800 transition shadow-2xs whitespace-nowrap shrink-0"
                                            title="View & print payslip"
                                          >
                                            <Printer size={12} />
                                            <span>Pay Slip</span>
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

                    {/* INNER TAB 4: FINANCIAL STATEMENT & COMBINED LEDGER */}
                    {modalTab === "statement" && (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between gap-4">
                          <div>
                            <h3 className="text-sm font-bold text-slate-900">
                              Financial Ledger
                            </h3>
                            <p className="text-xs text-slate-500">
                              Consolidated chronological ledger of base salary, monthly payrolls, and disbursements.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setStatementPdfModalOpen(true)}
                            className={`${buttonPrimary} whitespace-nowrap shrink-0`}
                          >
                            <Printer size={14} />
                            <span>Payroll Statement</span>
                          </button>
                        </div>

                        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                          <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs text-slate-600">
                              <thead className="border-b border-slate-100 bg-slate-50 font-sans font-semibold uppercase tracking-wider text-slate-500">
                                <tr>
                                  <th className="py-3 pl-4 pr-2">Date</th>
                                  <th className="px-3 py-3">Event Type</th>
                                  <th className="px-3 py-3 text-right">Base Salary</th>
                                  <th className="px-3 py-3">Description</th>
                                  <th className="px-3 py-3 text-right text-purple-700">Accrual / Credit (+)</th>
                                  <th className="px-3 py-3 text-right text-emerald-700">Disbursed / Debit (-)</th>
                                  <th className="py-3 pl-2 pr-4 text-right font-bold text-slate-900">Running Balance</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 font-mono">
                                {!modalStatement || modalStatement.entries.length === 0 ? (
                                  <tr>
                                    <td colSpan={7} className="py-8 text-center text-slate-400 font-sans">
                                      No ledger entries recorded yet.
                                    </td>
                                  </tr>
                                ) : (
                                  modalStatement.entries.map((entry) => (
                                    <tr key={entry.id} className="hover:bg-slate-50/70">
                                      <td className="py-2.5 pl-4 pr-2 text-slate-900 font-medium">
                                        {entry.date}
                                      </td>
                                      <td className="px-3 py-2.5 font-sans">
                                        <span
                                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                                            entry.type === "PAYROLL"
                                              ? "bg-purple-50 text-purple-700 border border-purple-200"
                                              : entry.type === "DISBURSEMENT" || entry.type === "PAYMENT"
                                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                                : entry.type === "HIRED"
                                                  ? "bg-blue-50 text-blue-700 border border-blue-200"
                                                  : entry.type === "SALARY_UPDATE"
                                                    ? "bg-indigo-50 text-indigo-700 border border-indigo-200"
                                                    : entry.type === "TURNOVER"
                                                      ? "bg-rose-50 text-rose-700 border border-rose-200"
                                                      : entry.type === "OPENING_BALANCE"
                                                        ? "bg-amber-50 text-amber-700 border border-amber-200"
                                                        : "bg-slate-100 text-slate-700 border border-slate-200"
                                          }`}
                                        >
                                          {entry.type === "SALARY_UPDATE"
                                            ? "SALARY REVISION"
                                            : entry.type}
                                        </span>
                                      </td>
                                      <td className="px-3 py-2.5 text-right font-sans font-medium text-slate-700">
                                        {entry.baseSalary !== undefined && entry.baseSalary > 0
                                          ? formatINR(entry.baseSalary)
                                          : "—"}
                                      </td>
                                      <td className="px-3 py-2.5 font-sans font-medium text-slate-800">
                                        {entry.description}
                                        {entry.remarks && (
                                          <span className="block text-[11px] text-slate-400 font-normal">
                                            {entry.remarks}
                                          </span>
                                        )}
                                      </td>
                                      <td className="px-3 py-2.5 text-right font-semibold text-purple-700">
                                        {entry.credit > 0 ? formatINR(entry.credit) : "—"}
                                      </td>
                                      <td className="px-3 py-2.5 text-right font-semibold text-emerald-700">
                                        {entry.debit > 0 ? formatINR(entry.debit) : "—"}
                                      </td>
                                      <td className="py-2.5 pl-2 pr-4 text-right font-bold text-slate-900">
                                        {formatINR(entry.balance)}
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

                    {/* INNER TAB 5: COMPLETE AUDIT TIMELINE */}
                    {modalTab === "timeline" && (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <h3 className="text-sm font-bold text-slate-900">
                              Complete History & Audit Timeline
                            </h3>
                            <p className="text-xs text-slate-500">
                              Chronological record of data changes, revisions, payroll runs, and payments.
                            </p>
                          </div>
                          <span className="text-xs font-semibold text-slate-500 bg-white border border-slate-200 px-2.5 py-1 rounded-xl shadow-2xs">
                            {modalTimeline.length} Total Events
                          </span>
                        </div>

                        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                          {modalTimeline.length === 0 ? (
                            <p className="text-sm text-slate-400 text-center py-6">
                              No chronological activity logged yet.
                            </p>
                          ) : (
                            <div className="relative border-l-2 border-slate-200 ml-4 space-y-6">
                              {modalTimeline.map((item) => {
                                const isProfile = item.category === "PROFILE";
                                const isLifecycle = item.category === "LIFECYCLE";
                                const isPayroll = item.category === "PAYROLL";
                                const isDisbursement = item.category === "DISBURSEMENT";

                                return (
                                  <div key={item.id} className="relative pl-6">
                                    <div
                                      className={`absolute -left-2 top-1 h-3.5 w-3.5 rounded-full border-2 border-white shadow-xs ${
                                        isProfile
                                          ? "bg-blue-600"
                                          : isLifecycle
                                            ? "bg-indigo-600"
                                            : isPayroll
                                              ? "bg-purple-600"
                                              : "bg-emerald-600"
                                      }`}
                                    />
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div className="flex items-center gap-2">
                                        <span
                                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                                            isProfile
                                              ? "bg-blue-50 text-blue-700 border border-blue-200"
                                              : isLifecycle
                                                ? "bg-indigo-50 text-indigo-700 border border-indigo-200"
                                                : isPayroll
                                                  ? "bg-purple-50 text-purple-700 border border-purple-200"
                                                  : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                          }`}
                                        >
                                          {item.category}
                                        </span>
                                        <span className="font-bold text-slate-900 text-xs">
                                          {item.title}
                                        </span>
                                      </div>
                                      <span className="text-[11px] text-slate-400">
                                        {displayDate(item.date)}
                                      </span>
                                    </div>

                                    <p className="text-xs text-slate-600 mt-1">
                                      {item.description}
                                    </p>

                                    <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1.5">
                                      <span>Recorded by: <span className="font-semibold text-slate-600">{item.actor}</span></span>
                                      {item.amount !== undefined && (
                                        <span className={`font-mono font-bold text-xs ${isDisbursement ? "text-emerald-700" : "text-purple-700"}`}>
                                          {formatINR(item.amount)}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ─── MODAL ACTION: EDIT PAYROLL RECORD ───────────────────── */}
        {editingPayroll && selectedEmployee && (
          <div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
            <div className="relative w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Edit Payroll Record — {MONTH_NAMES[editingPayroll.month - 1]} {editingPayroll.year}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {selectedEmployee.name} ({selectedEmployee.formattedId}) • Base: {formatINR(editingPayroll.baseMonthlySalary)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingPayroll(null)}
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleSubmitEditedPayroll} className="space-y-4 text-xs">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-2">
                    Attendance Days (Month has {editingPayroll.totalDaysInMonth} Days)
                  </span>
                  <div className="grid grid-cols-4 gap-2">
                    <div>
                      <label className={labelClass}>Full Days</label>
                      <input
                        type="number"
                        min="0"
                        max="31"
                        step="0.5"
                        required
                        value={editPayrollForm.fullDays}
                        onChange={(e) =>
                          setEditPayrollForm((p) => ({
                            ...p,
                            fullDays: parseFloat(e.target.value) || 0,
                          }))
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Half Days</label>
                      <input
                        type="number"
                        min="0"
                        max="31"
                        step="0.5"
                        value={editPayrollForm.halfDays}
                        onChange={(e) =>
                          setEditPayrollForm((p) => ({
                            ...p,
                            halfDays: parseFloat(e.target.value) || 0,
                          }))
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Off Days</label>
                      <input
                        type="number"
                        min="0"
                        max="10"
                        value={editPayrollForm.offDays}
                        onChange={(e) =>
                          setEditPayrollForm((p) => ({
                            ...p,
                            offDays: parseFloat(e.target.value) || 0,
                          }))
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Paid Leave</label>
                      <input
                        type="number"
                        min="0"
                        max="15"
                        value={editPayrollForm.paidLeave}
                        onChange={(e) =>
                          setEditPayrollForm((p) => ({
                            ...p,
                            paidLeave: parseFloat(e.target.value) || 0,
                          }))
                        }
                        className={inputClass}
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-2">
                    Earnings & Deductions
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className={labelClass}>Overtime (₹)</label>
                      <input
                        type="number"
                        min="0"
                        step="100"
                        value={editPayrollForm.overtime || ""}
                        placeholder="0"
                        onChange={(e) =>
                          setEditPayrollForm((p) => ({
                            ...p,
                            overtime: parseFloat(e.target.value) || 0,
                          }))
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Penalties (₹)</label>
                      <input
                        type="number"
                        min="0"
                        step="50"
                        value={editPayrollForm.penalties || ""}
                        placeholder="0"
                        onChange={(e) =>
                          setEditPayrollForm((p) => ({
                            ...p,
                            penalties: parseFloat(e.target.value) || 0,
                          }))
                        }
                        className={`${inputClass} text-rose-700`}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Extras / Bonus (₹)</label>
                      <input
                        type="number"
                        min="0"
                        step="100"
                        value={editPayrollForm.extras || ""}
                        placeholder="0"
                        onChange={(e) =>
                          setEditPayrollForm((p) => ({
                            ...p,
                            extras: parseFloat(e.target.value) || 0,
                          }))
                        }
                        className={inputClass}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 mt-2">
                    <div>
                      <label className={labelClass}>Advance Deduction (₹)</label>
                      <input
                        type="number"
                        min="0"
                        step="100"
                        value={editPayrollForm.loanAdvanceDeduction || ""}
                        placeholder="0"
                        onChange={(e) =>
                          setEditPayrollForm((p) => ({
                            ...p,
                            loanAdvanceDeduction: parseFloat(e.target.value) || 0,
                          }))
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Fund Penalty (₹)</label>
                      <input
                        type="number"
                        min="0"
                        step="50"
                        value={editPayrollForm.fundPenalty || ""}
                        placeholder="0"
                        onChange={(e) =>
                          setEditPayrollForm((p) => ({
                            ...p,
                            fundPenalty: parseFloat(e.target.value) || 0,
                          }))
                        }
                        className={inputClass + " text-rose-700 font-semibold"}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Arrears (₹)</label>
                      <input
                        type="number"
                        min="0"
                        step="100"
                        value={editPayrollForm.arrears || ""}
                        placeholder="0"
                        onChange={(e) =>
                          setEditPayrollForm((p) => ({
                            ...p,
                            arrears: parseFloat(e.target.value) || 0,
                          }))
                        }
                        className={inputClass}
                      />
                    </div>
                  </div>
                </div>

                {/* Real-time Calculation Summary */}
                {editedCalculatedValues && (
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-2 text-xs">
                    <div className="flex justify-between items-center text-slate-600">
                      <span>Total Paid Days:</span>
                      <span className="font-bold text-blue-900">
                        {editedCalculatedValues.paidDays} / {editingPayroll.totalDaysInMonth} days
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-slate-600">
                      <span>Daily Wage Rate:</span>
                      <span className="font-mono">{formatINR(editedCalculatedValues.dailyWage)}</span>
                    </div>
                    <div className="flex justify-between items-center text-slate-600">
                      <span>Gross Earned Wages:</span>
                      <span className="font-medium text-slate-900">{formatINR(editedCalculatedValues.grossWages)}</span>
                    </div>
                    <div className="flex justify-between items-center text-slate-600">
                      <span>Total Gross Earnings:</span>
                      <span className="font-medium text-slate-900">{formatINR(editedCalculatedValues.grossEarnings)}</span>
                    </div>
                    <div className="flex justify-between items-center border-t border-slate-200 pt-2 font-bold text-sm text-emerald-800">
                      <span>Recalculated Net To Pay:</span>
                      <span>{formatINR(editedCalculatedValues.toPay)}</span>
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setEditingPayroll(null)} className={buttonSecondary}>
                    Cancel
                  </button>
                  <button type="submit" disabled={actionLoading} className={buttonPrimary}>
                    <CheckCircle2 size={15} />
                    <span>{actionLoading ? "Updating..." : "Save Payroll Changes"}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ─── MODAL ACTION: SALARY REVISION ───────────────────────── */}
        {subActionModal === "update" && selectedEmployee && (
          <div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
            <div className="relative w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900">Salary Revision / Update</h3>
                  <p className="text-xs text-slate-500">{selectedEmployee.name} ({selectedEmployee.formattedId})</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSubActionModal(null)}
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleSubmitSalaryUpdate} className="space-y-4 text-xs">
                <div>
                  <label className={labelClass}>Effective Date</label>
                  <input
                    type="date"
                    required
                    value={updateForm.date}
                    onChange={(e) => setUpdateForm((u) => ({ ...u, date: e.target.value }))}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Event Type</label>
                  <select
                    value={updateForm.type}
                    onChange={(e: any) => setUpdateForm((u) => ({ ...u, type: e.target.value }))}
                    className={inputClass}
                  >
                    <option value="SALARY_UPDATE">Salary Update / Increment</option>
                    <option value="ADJUSTMENT">One-time Adjustment</option>
                    <option value="HIRED">Initial Hired Salary</option>
                  </select>
                </div>

                <div>
                  <label className={labelClass}>New Base Monthly Salary (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="100"
                    value={updateForm.newSalary}
                    onChange={(e) => setUpdateForm((u) => ({ ...u, newSalary: e.target.value }))}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Adjustment Amount (if applicable)</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="e.g. 2500"
                    value={updateForm.amount}
                    onChange={(e) => setUpdateForm((u) => ({ ...u, amount: e.target.value }))}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Remarks / Reason</label>
                  <textarea
                    rows={2}
                    value={updateForm.remarks}
                    onChange={(e) => setUpdateForm((u) => ({ ...u, remarks: e.target.value }))}
                    className={inputClass}
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setSubActionModal(null)} className={buttonSecondary}>
                    Cancel
                  </button>
                  <button type="submit" disabled={actionLoading} className={buttonPrimary}>
                    <CheckCircle2 size={15} />
                    <span>{actionLoading ? "Saving..." : "Save Revision"}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ─── MODAL ACTION: EDIT BANKING & PROFILE ────────────────── */}
        {subActionModal === "edit-profile" && selectedEmployee && (
          <div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
            <div className="relative w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900">Banking & Salary Profile</h3>
                  <p className="text-xs text-slate-500">{selectedEmployee.name} ({selectedEmployee.formattedId})</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSubActionModal(null)}
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleSaveProfile} className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className={labelClass}>Base Monthly Salary (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={editProfileForm.baseMonthlySalary}
                      onChange={(e) => setEditProfileForm((p) => ({ ...p, baseMonthlySalary: e.target.value }))}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Opening Balance (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={editProfileForm.openingBalance}
                      onChange={(e) => setEditProfileForm((p) => ({ ...p, openingBalance: e.target.value }))}
                      placeholder="0.00"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Opening Balance Date (Optional)</label>
                    <input
                      type="date"
                      value={editProfileForm.openingBalanceDate}
                      onChange={(e) => setEditProfileForm((p) => ({ ...p, openingBalanceDate: e.target.value }))}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>Bank Name</label>
                    <input
                      type="text"
                      placeholder="e.g. HDFC Bank"
                      value={editProfileForm.bankName}
                      onChange={(e) => setEditProfileForm((p) => ({ ...p, bankName: e.target.value }))}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Account Number</label>
                    <input
                      type="text"
                      placeholder="Account Number"
                      value={editProfileForm.accountNumber}
                      onChange={(e) => setEditProfileForm((p) => ({ ...p, accountNumber: e.target.value }))}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>IFSC Code</label>
                    <input
                      type="text"
                      placeholder="e.g. HDFC0001234"
                      value={editProfileForm.ifscCode}
                      onChange={(e) => setEditProfileForm((p) => ({ ...p, ifscCode: e.target.value }))}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Preferred Pay Day</label>
                    <input
                      type="number"
                      min="1"
                      max="31"
                      value={editProfileForm.salaryDay}
                      onChange={(e) => setEditProfileForm((p) => ({ ...p, salaryDay: Number(e.target.value) || 1 }))}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>UAN Number</label>
                    <input
                      type="text"
                      value={editProfileForm.uan}
                      onChange={(e) => setEditProfileForm((p) => ({ ...p, uan: e.target.value }))}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Payment Method</label>
                    <select
                      value={editProfileForm.paymentMethod}
                      onChange={(e) => setEditProfileForm((p) => ({ ...p, paymentMethod: e.target.value }))}
                      className={inputClass}
                    >
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="UPI">UPI</option>
                      <option value="Cash">Cash</option>
                    </select>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setSubActionModal(null)} className={buttonSecondary}>
                    Cancel
                  </button>
                  <button type="submit" disabled={actionLoading} className={buttonPrimary}>
                    <CheckCircle2 size={15} />
                    <span>{actionLoading ? "Saving..." : "Save Profile"}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ─── MODAL ACTION: TURNOVER EXIT ─────────────────────────── */}
        {subActionModal === "turnover" && selectedEmployee && (
          <div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
            <div className="relative w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
                <div>
                  <h3 className="text-base font-bold text-rose-800">Record Employee Exit (Turnover)</h3>
                  <p className="text-xs text-slate-500">{selectedEmployee.name} ({selectedEmployee.formattedId})</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSubActionModal(null)}
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleSubmitTurnover} className="space-y-4 text-xs">
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-rose-800">
                  Confirming turnover will log an exit event and mark employee status to &quot;Not working&quot;.
                </div>

                <div>
                  <label className={labelClass}>Exit Date</label>
                  <input
                    type="date"
                    required
                    value={turnoverForm.exitDate}
                    onChange={(e) => setTurnoverForm((t) => ({ ...t, exitDate: e.target.value }))}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Turnover Reason</label>
                  <textarea
                    rows={3}
                    required
                    placeholder="Reason for resignation / exit"
                    value={turnoverForm.reason}
                    onChange={(e) => setTurnoverForm((t) => ({ ...t, reason: e.target.value }))}
                    className={inputClass}
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setSubActionModal(null)} className={buttonSecondary}>
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={actionLoading}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-rose-800 transition"
                  >
                    <UserX size={15} />
                    <span>{actionLoading ? "Saving..." : "Confirm Turnover"}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ─── PRINTABLE CORPORATE SALARY SLIP MODAL ──────────────── */}
        {selectedPayrollForSlip && selectedEmployee && (
          <div className="fixed inset-0 z-70 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-2 sm:p-4 overflow-y-auto print:p-0 print:bg-white print:static print:inset-auto">
            <div className="w-full max-w-3xl bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-200 animate-in zoom-in-95 duration-200 my-auto print:border-none print:shadow-none print:max-w-none print:m-0 print:rounded-none">
              
              {/* Header Action Bar (Hidden in Print) */}
              <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-slate-50 print:hidden">
                <div className="flex items-center gap-2">
                  <Printer size={18} className="text-blue-700" />
                  <span className="text-sm font-bold text-slate-800">
                    Pay Slip — {MONTH_NAMES[selectedPayrollForSlip.month - 1]} {selectedPayrollForSlip.year}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleDownloadPayrollPdf(
                        selectedPayrollForSlip.id,
                        selectedEmployee.name,
                        selectedPayrollForSlip.month,
                        selectedPayrollForSlip.year,
                      )
                    }
                    disabled={pdfGenerating}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-blue-800 transition whitespace-nowrap shrink-0"
                  >
                    <Download size={14} />
                    <span>{pdfGenerating ? "Generating..." : "Download PDF"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePrintPdfUrl(`/api/salary/payroll/${selectedPayrollForSlip.id}/pdf`)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition whitespace-nowrap shrink-0"
                  >
                    <Printer size={14} />
                    <span>Print</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedPayrollForSlip(null)}
                    className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-200 transition"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              {/* Printable Pay Slip A4 Content */}
              <div className="p-8 sm:p-10 space-y-6 text-slate-900 bg-white">
                {/* 1. Company Letterhead */}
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
                    <span className="inline-block rounded-lg bg-slate-900 text-white font-mono font-bold text-xs uppercase px-3 py-1 tracking-wider shadow-xs">
                      SALARY PAY SLIP
                    </span>
                    <p className="text-xs font-bold text-slate-800 mt-1.5">
                      Period: {MONTH_NAMES[selectedPayrollForSlip.month - 1]} {selectedPayrollForSlip.year}
                    </p>
                  </div>
                </div>

                {/* 2. Employee & Banking Details */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 rounded-2xl border border-slate-200 bg-slate-50/60 p-4 text-xs">
                  <div>
                    <span className="text-slate-400 block font-medium">Employee Name</span>
                    <span className="font-bold text-slate-900 text-sm">{selectedEmployee.name}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block font-medium">Employee Code</span>
                    <span className="font-bold text-slate-900 text-sm font-mono">{selectedEmployee.formattedId}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block font-medium">Designation / Role</span>
                    <span className="font-semibold text-slate-800">{selectedEmployee.role || "Staff Member"}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block font-medium">Base Monthly Salary</span>
                    <span className="font-bold text-slate-900">{formatINR(selectedPayrollForSlip.baseMonthlySalary)}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block font-medium">Bank Name</span>
                    <span className="font-semibold text-slate-800">
                      {selectedPayrollForSlip.bankName || editProfileForm.bankName || "—"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block font-medium">Account Number</span>
                    <span className="font-mono font-semibold text-slate-800">
                      {editProfileForm.accountNumber || "—"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block font-medium">IFSC Code</span>
                    <span className="font-mono font-semibold text-slate-800">
                      {selectedPayrollForSlip.ifscCode || editProfileForm.ifscCode || "—"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block font-medium">Payment Method</span>
                    <span className="font-semibold text-slate-800">
                      {selectedPayrollForSlip.paymentMethod || editProfileForm.paymentMethod || "Bank Transfer"}
                    </span>
                  </div>
                </div>

                {/* 3. Attendance Days Summary */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50/40 p-4">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                    Attendance & Days Breakdown
                  </h4>
                  <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 text-center text-xs">
                    <div className="bg-white rounded-xl p-2 border border-slate-200">
                      <span className="text-slate-400 text-[10px] block">Month Days</span>
                      <span className="font-bold text-slate-800 text-sm">{selectedPayrollForSlip.totalDaysInMonth}</span>
                    </div>
                    <div className="bg-white rounded-xl p-2 border border-slate-200">
                      <span className="text-slate-400 text-[10px] block">Full Days</span>
                      <span className="font-bold text-slate-800 text-sm">{selectedPayrollForSlip.fullDays}</span>
                    </div>
                    <div className="bg-white rounded-xl p-2 border border-slate-200">
                      <span className="text-slate-400 text-[10px] block">Half Days</span>
                      <span className="font-bold text-slate-800 text-sm">{selectedPayrollForSlip.halfDays}</span>
                    </div>
                    <div className="bg-white rounded-xl p-2 border border-slate-200">
                      <span className="text-slate-400 text-[10px] block">Off Days</span>
                      <span className="font-bold text-slate-800 text-sm">{selectedPayrollForSlip.offDays}</span>
                    </div>
                    <div className="bg-white rounded-xl p-2 border border-slate-200">
                      <span className="text-slate-400 text-[10px] block">Paid Leave</span>
                      <span className="font-bold text-slate-800 text-sm">{selectedPayrollForSlip.paidLeave}</span>
                    </div>
                    <div className="bg-blue-50 rounded-xl p-2 border border-blue-200">
                      <span className="text-blue-600 text-[10px] font-bold block">Paid Days</span>
                      <span className="font-extrabold text-blue-950 text-sm">{selectedPayrollForSlip.paidDays}</span>
                    </div>
                    <div className="bg-amber-50 rounded-xl p-2 border border-amber-200">
                      <span className="text-amber-700 text-[10px] font-bold block">Unpaid / LOP</span>
                      <span className="font-bold text-amber-950 text-sm">{selectedPayrollForSlip.unpaidDays}</span>
                    </div>
                    <div className="bg-white rounded-xl p-2 border border-slate-200">
                      <span className="text-slate-400 text-[10px] block">Daily Wage</span>
                      <span className="font-bold text-slate-800 font-mono">{formatINR(selectedPayrollForSlip.dailyWage)}</span>
                    </div>
                  </div>
                </div>

                {/* 4. Earnings and Deductions Table */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Earnings */}
                  <div className="rounded-2xl border border-slate-200 overflow-hidden">
                    <div className="bg-slate-100/80 px-4 py-2 border-b border-slate-200">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                        Earnings
                      </h4>
                    </div>
                    <div className="divide-y divide-slate-100 text-xs p-3 space-y-2">
                      <div className="flex justify-between items-center py-1">
                        <span className="text-slate-600">Basic Earned Wages</span>
                        <span className="font-semibold">{formatINR(selectedPayrollForSlip.grossWages)}</span>
                      </div>
                      <div className="flex justify-between items-center py-1">
                        <span className="text-slate-600">Overtime Allowance</span>
                        <span className="font-semibold">{formatINR(selectedPayrollForSlip.overtime)}</span>
                      </div>
                      <div className="flex justify-between items-center py-1">
                        <span className="text-slate-600">Performance / Extras</span>
                        <span className="font-semibold">{formatINR(selectedPayrollForSlip.extras)}</span>
                      </div>
                      <div className="flex justify-between items-center py-1">
                        <span className="text-slate-600">Arrears</span>
                        <span className="font-semibold">{formatINR(selectedPayrollForSlip.arrears)}</span>
                      </div>
                      <div className="flex justify-between items-center pt-2 font-bold text-sm text-slate-900 border-t border-slate-200">
                        <span>Total Gross Earnings</span>
                        <span>{formatINR(selectedPayrollForSlip.grossEarnings)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Deductions */}
                  <div className="rounded-2xl border border-slate-200 overflow-hidden">
                    <div className="bg-slate-100/80 px-4 py-2 border-b border-slate-200">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                        Deductions
                      </h4>
                    </div>
                    <div className="divide-y divide-slate-100 text-xs p-3 space-y-2">
                      <div className="flex justify-between items-center py-1">
                        <span className="text-slate-600">Penalties / Deductions</span>
                        <span className="font-semibold text-rose-700">{formatINR(selectedPayrollForSlip.penalties)}</span>
                      </div>
                      <div className="flex justify-between items-center py-1">
                        <span className="text-slate-600">Advance / Loan Repayment</span>
                        <span className="font-semibold text-rose-700">{formatINR(selectedPayrollForSlip.loanAdvanceDeduction)}</span>
                      </div>
                      <div className="flex justify-between items-center py-1">
                        <span className="text-slate-600">Fund Penalty Recovery</span>
                        <span className="font-semibold text-rose-700">{formatINR(selectedPayrollForSlip.fundPenalty || 0)}</span>
                      </div>
                      <div className="flex justify-between items-center py-1 text-slate-400">
                        <span>Loss of Pay (LOP) [{selectedPayrollForSlip.unpaidDays} Days]</span>
                        <span>Adjusted in Gross</span>
                      </div>
                      <div className="flex justify-between items-center py-1 text-slate-400">
                        <span>Statutory PF / ESIC</span>
                        <span>As per policy</span>
                      </div>
                      <div className="flex justify-between items-center pt-2 font-bold text-sm text-rose-900 border-t border-slate-200">
                        <span>Total Deductions</span>
                        <span>{formatINR(selectedPayrollForSlip.penalties + selectedPayrollForSlip.loanAdvanceDeduction + (selectedPayrollForSlip.fundPenalty || 0))}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 5. Net Payable Banner */}
                <div className="rounded-2xl border-2 border-emerald-600 bg-emerald-50/70 p-5 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <span className="text-xs uppercase font-extrabold tracking-wider text-emerald-800 block">
                      Net Salary Payable (Take Home)
                    </span>
                    <span className="text-xs text-emerald-700 font-medium mt-0.5 block italic">
                      Amount in words: {numberToWordsINR(selectedPayrollForSlip.toPay)}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-3xl font-black text-emerald-950 font-mono">
                      {formatINR(selectedPayrollForSlip.toPay)}
                    </span>
                  </div>
                </div>

                <p className="text-[10px] text-slate-400 text-center italic pt-4">
                  Note: This is a computer-generated salary slip and does not require a physical seal or signature when digitally transmitted.
                </p>
              </div>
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
                    Payroll Statement — {selectedEmployee.name} ({selectedEmployee.formattedId})
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleDownloadStatementPdf(selectedEmployee.id, selectedEmployee.name)}
                    disabled={pdfGenerating}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-blue-800 transition whitespace-nowrap shrink-0"
                  >
                    <Download size={14} />
                    <span>{pdfGenerating ? "Generating..." : "Download PDF"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePrintPdfUrl(`/api/salary/statement/pdf?employeeId=${selectedEmployee.id}`)}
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
                      PAYROLL STATEMENT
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
                    <span className="text-slate-400 block font-medium">Employee Name</span>
                    <span className="font-bold text-slate-900 text-sm">{selectedEmployee.name}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block font-medium">Employee Code</span>
                    <span className="font-bold text-slate-900 text-sm font-mono">{selectedEmployee.formattedId}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block font-medium">Designation / Role</span>
                    <span className="font-semibold text-slate-800">{selectedEmployee.role || "Staff Member"}</span>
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
                      {formatINR(modalStatement.summary.totalCredits)}
                    </span>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 block">
                      Total Disbursements / Debits
                    </span>
                    <span className="text-xl font-black text-emerald-800 mt-1 block font-mono">
                      {formatINR(modalStatement.summary.totalDebits)}
                    </span>
                  </div>
                  <div className="rounded-2xl border-2 border-amber-600 bg-amber-50/70 p-4 shadow-2xs">
                    <span className="text-[10px] uppercase font-extrabold tracking-wider text-amber-900 block">
                      Net Balance Due
                    </span>
                    <span className="text-xl font-black text-amber-950 mt-1 block font-mono">
                      {formatINR(modalStatement.summary.netBalance)}
                    </span>
                  </div>
                </div>

                {/* 4. Combined Statement Table */}
                <div className="rounded-2xl border border-slate-200 overflow-hidden">
                  <table className="w-full text-left text-xs text-slate-700">
                    <thead className="border-b border-slate-200 bg-slate-100 font-semibold uppercase tracking-wider text-slate-600">
                      <tr>
                        <th className="py-2.5 pl-4 pr-2">Date</th>
                        <th className="px-3 py-2.5">Event Type</th>
                        <th className="px-3 py-2.5 text-right">Base Salary</th>
                        <th className="px-3 py-2.5">Description</th>
                        <th className="px-3 py-2.5 text-right">Credit (+)</th>
                        <th className="px-3 py-2.5 text-right">Debit (-)</th>
                        <th className="py-2.5 pl-2 pr-4 text-right font-bold">Running Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono text-xs">
                      {modalStatement.entries.map((entry) => (
                        <tr key={entry.id} className="hover:bg-slate-50/60">
                          <td className="py-2.5 pl-4 pr-2 text-slate-900 font-medium">
                            {entry.date}
                          </td>
                          <td className="px-3 py-2.5 font-sans">
                            <span className="font-semibold text-slate-800">
                              {entry.type === "SALARY_UPDATE" ? "SALARY REVISION" : entry.type}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right font-sans text-slate-700">
                            {entry.baseSalary !== undefined && entry.baseSalary > 0
                              ? formatINR(entry.baseSalary)
                              : "—"}
                          </td>
                          <td className="px-3 py-2.5 font-sans text-slate-800">
                            {entry.description}
                            {entry.remarks && (
                              <span className="block text-[11px] text-slate-400 font-normal">
                                {entry.remarks}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right font-semibold text-purple-700">
                            {entry.credit > 0 ? formatINR(entry.credit) : "—"}
                          </td>
                          <td className="px-3 py-2.5 text-right font-semibold text-emerald-700">
                            {entry.debit > 0 ? formatINR(entry.debit) : "—"}
                          </td>
                          <td className="py-2.5 pl-2 pr-4 text-right font-bold text-slate-950">
                            {formatINR(entry.balance)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <p className="text-[10px] text-slate-400 text-center italic pt-4">
                  This official payroll statement reflects all validated transactions recorded in the corporate ERP ledger as of {new Date().toLocaleDateString("en-IN")}.
                </p>
              </div>
            </div>
          </div>
        )}

      </div>
    </AuthGate>
  );
}
