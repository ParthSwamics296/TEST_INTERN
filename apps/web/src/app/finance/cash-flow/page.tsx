"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import AuthGate, { useAuth } from "../../auth-gate";
import {
  apiRequest,
  buttonGhost,
  buttonPrimary,
  buttonSecondary,
  displayDate,
  inputClass,
} from "@/lib/ui";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowDownLeft,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  Building,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Coins,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Filter,
  Flame,
  History,
  Landmark,
  Layers,
  MapPin,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Tag,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";

// ── Types ──

export type CreditCashFlowCategory = {
  categoryKey: string;
  creditType: string;
  totalCollected: number;
  collectedThisMonth: number;
  monthlyEstimate: number;
  last5Months: Array<{ label: string; amount: number }>;
  monthAmounts: number[];
};

export type CreditCashFlowData = {
  totalCredits: number;
  currentRunRate: number;
  rollingAverages: {
    "3M": number;
    "5M": number;
  };
  months: Array<{ year: number; month: number; label: string; key: string }>;
  categories: CreditCashFlowCategory[];
};

export type BurnCategory = {
  code: number | null;
  categoryKey: string;
  expenseType?: string;
  isManaged: boolean;
  activeBillCount: number;
  totalDueAmount: number;
  monthlyEstimate: number;
  paidThisMonth: number;
  amountBilled: number;
  amountPaid: number;
  last5Months: Array<{ label: string; amount: number }>;
  fiveMonthAverage: number;
  bills: Array<{
    id: string;
    billNumber: number;
    name: string;
    monthlyAmount: number;
    dueAmount: number;
    status: string;
  }>;
};

export type TreasurySection = {
  key: string;
  title: string;
  description?: string;
  categories: BurnCategory[];
  kpis: {
    monthlyEstimate: number;
    paidThisMonth: number;
    amountPaid: number;
    totalDueAmount: number;
  };
};

export type BurnData = {
  month: number;
  year: number;
  monthName: string;
  totalBurnEstimate: number;
  managedTotal: number;
  unmanagedTotal: number;
  fiveMonthAverageTotal: number;
  totalDueAmount: number;
  paidThisMonthTotal: number;
  monthHeaders: string[];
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

export type AccountSummary = {
  openingBalance: number;
  openingCharges: number;
  totalCredits: number;
  totalDebits: number;
  totalCharges: number;
  liveBalance: number;
  creditCount: number;
  debitCount: number;
  currentMonthCredits: number;
  currentMonthDebits: number;
  netMonthFlow: number;
};

function formatCurrency(val: number | null | undefined): string {
  const num = Number(val || 0);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(num);
}

function CashFlowContent() {
  const { user, hasPermission } = useAuth();

  // Tab: "revenue" | "burn" | "treasury" | "netflow"
  const [activeTab, setActiveTab] = useState<"revenue" | "burn" | "treasury" | "netflow">("revenue");

  // Summary State
  const [summary, setSummary] = useState<AccountSummary | null>(null);

  // Credit Cash Flow (Revenue Run Rate)
  const [creditFlow, setCreditFlow] = useState<CreditCashFlowData | null>(null);
  const [creditLoading, setCreditLoading] = useState(false);
  const [creditSearch, setCreditSearch] = useState("");
  const [creditTypeFilter, setCreditTypeFilter] = useState<string>("ALL");
  const [creditSortCol, setCreditSortCol] = useState<string>("estimate");
  const [creditSortOrder, setCreditSortOrder] = useState<"asc" | "desc">("desc");

  // Operational Burn Data
  const [burnData, setBurnData] = useState<BurnData | null>(null);
  const [burnLoading, setBurnLoading] = useState(false);
  const [burnSearch, setBurnSearch] = useState("");
  const [burnFilterChip, setBurnFilterChip] = useState<"ALL" | "MANAGED" | "UNMANAGED" | "IN_DEBT" | "SETTLED">("ALL");
  const [burnSortCol, setBurnSortCol] = useState<string>("default");
  const [burnSortOrder, setBurnSortOrder] = useState<"asc" | "desc">("asc");

  // Treasury, Debt & Assets Data
  const [treasurySearch, setTreasurySearch] = useState("");
  const [treasuryActiveFilter, setTreasuryActiveFilter] = useState<string>("ALL");
  const [treasuryExpandedSections, setTreasuryExpandedSections] = useState<Record<string, boolean>>({
    Debt: true,
    Assets: true,
    Tax: true,
    Finance: true,
    Other: true,
  });

  // ── Fetchers ──

  const loadSummary = useCallback(async () => {
    try {
      const res = await apiRequest<AccountSummary>("/company-accounts/summary");
      setSummary(res);
    } catch (err) {
      console.error("Failed to load summary:", err);
    }
  }, []);

  const loadCreditFlow = useCallback(async () => {
    try {
      setCreditLoading(true);
      const res = await apiRequest<CreditCashFlowData>("/company-accounts/cash-flow");
      setCreditFlow(res);
    } catch (err) {
      console.error("Failed to load credit cash flow:", err);
    } finally {
      setCreditLoading(false);
    }
  }, []);

  const loadBurn = useCallback(async () => {
    try {
      setBurnLoading(true);
      const res = await apiRequest<BurnData>("/periodic-bills/burn");
      setBurnData(res);
    } catch (err) {
      console.error("Failed to load operational burn:", err);
    } finally {
      setBurnLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    if (activeTab === "revenue" || activeTab === "netflow") {
      if (!creditFlow) void loadCreditFlow();
    }
    if (activeTab === "burn" || activeTab === "treasury" || activeTab === "netflow") {
      if (!burnData) void loadBurn();
    }
  }, [activeTab, creditFlow, burnData, loadCreditFlow, loadBurn]);

  // ── Filtered & Sorted Credit Inflows ──
  const filteredCreditCategories = useMemo(() => {
    if (!creditFlow?.categories) return [];
    let list = [...creditFlow.categories];

    if (creditSearch.trim()) {
      const q = creditSearch.toLowerCase();
      list = list.filter((c) => c.categoryKey.toLowerCase().includes(q));
    }

    if (creditTypeFilter !== "ALL") {
      list = list.filter((c) => c.creditType === creditTypeFilter);
    }

    list.sort((a, b) => {
      let valA = a.monthlyEstimate;
      let valB = b.monthlyEstimate;
      if (creditSortCol === "categoryKey") {
        return creditSortOrder === "asc"
          ? a.categoryKey.localeCompare(b.categoryKey)
          : b.categoryKey.localeCompare(a.categoryKey);
      }
      if (creditSortCol === "total") {
        valA = a.totalCollected;
        valB = b.totalCollected;
      } else if (creditSortCol === "thisMonth") {
        valA = a.collectedThisMonth;
        valB = b.collectedThisMonth;
      }
      return creditSortOrder === "asc" ? valA - valB : valB - valA;
    });

    return list;
  }, [creditFlow, creditSearch, creditTypeFilter, creditSortCol, creditSortOrder]);

  // ── Filtered & Sorted Burn Categories ──
  const filteredBurnCategories = useMemo(() => {
    if (!burnData?.categories) return [];
    let list = [...burnData.categories];

    if (burnSearch.trim()) {
      const q = burnSearch.toLowerCase();
      list = list.filter(
        (c) =>
          c.categoryKey.toLowerCase().includes(q) ||
          (c.code !== null && String(c.code).includes(q)),
      );
    }

    if (burnFilterChip === "MANAGED") list = list.filter((c) => c.isManaged);
    else if (burnFilterChip === "UNMANAGED") list = list.filter((c) => !c.isManaged);
    else if (burnFilterChip === "IN_DEBT") list = list.filter((c) => c.totalDueAmount > 0);
    else if (burnFilterChip === "SETTLED") list = list.filter((c) => c.totalDueAmount <= 0);

    return list;
  }, [burnData, burnSearch, burnFilterChip]);

  // Distinct credit types for filter
  const distinctCreditTypes = useMemo(() => {
    if (!creditFlow?.categories) return [];
    const set = new Set<string>();
    creditFlow.categories.forEach((c) => c.creditType && set.add(c.creditType));
    return Array.from(set);
  }, [creditFlow]);

  return (
    <div className="space-y-6 pb-20 select-text">
      {/* ── TOP HEADER ── */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-xs">
              <TrendingUp size={20} />
            </span>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900">Company Cash Flow & Run Rates</h1>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Unified inflows run rate, operational overhead burn, treasury & capital obligations, and liquidity runway.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/finance/accounts"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 shadow-2xs transition"
          >
            <Landmark size={14} />
            <span>Bank Accounts Ledger</span>
          </Link>
          <button
            type="button"
            onClick={() => {
              void loadSummary();
              if (activeTab === "revenue") void loadCreditFlow();
              if (activeTab === "burn" || activeTab === "treasury") void loadBurn();
            }}
            className="rounded-xl border border-slate-200 bg-white p-2 text-slate-500 hover:bg-slate-50 hover:text-blue-600 shadow-2xs transition cursor-pointer"
            title="Refresh"
          >
            <RefreshCw size={15} className={creditLoading || burnLoading ? "animate-spin text-blue-600" : ""} />
          </button>
        </div>
      </div>

      {/* ── TOP KPI RIBBON ── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {/* Card 1: 5M Revenue Inflow Run Rate */}
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-900 block">
              Inflows Run Rate (5M)
            </span>
            <ArrowDownLeft size={15} className="text-emerald-600" />
          </div>
          <p className="mt-1 font-mono text-xl sm:text-2xl font-black text-emerald-800">
            {formatCurrency(creditFlow?.currentRunRate)}
          </p>
          <span className="text-[10px] text-emerald-700 font-medium">Average monthly receipts</span>
        </div>

        {/* Card 2: Monthly Operational Burn */}
        <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-rose-900 block">
              Operational Burn
            </span>
            <Flame size={15} className="text-rose-600" />
          </div>
          <p className="mt-1 font-mono text-xl sm:text-2xl font-black text-rose-800">
            {formatCurrency(burnData?.totalBurnEstimate)}
          </p>
          <span className="text-[10px] text-rose-700 font-medium">Overhead + 5M averages</span>
        </div>

        {/* Card 3: Net Cash Inflow/Outflow Delta */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
              Net Operating Delta
            </span>
            <Coins size={15} className="text-slate-400" />
          </div>
          {(() => {
            const inRate = creditFlow?.currentRunRate ?? 0;
            const outRate = burnData?.totalBurnEstimate ?? 0;
            const delta = inRate - outRate;
            return (
              <>
                <p
                  className={`mt-1 font-mono text-xl sm:text-2xl font-black ${
                    delta >= 0 ? "text-emerald-700" : "text-rose-700"
                  }`}
                >
                  {delta >= 0 ? "+" : ""}
                  {formatCurrency(delta)}
                </p>
                <span className="text-[10px] text-slate-400 font-medium">
                  {delta >= 0 ? "Monthly surplus cash flow" : "Monthly operational deficit"}
                </span>
              </>
            );
          })()}
        </div>

        {/* Card 4: Live Liquidity Runway */}
        <div className="rounded-2xl border border-blue-200 bg-blue-50/50 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-900 block">
              Liquidity Runway
            </span>
            <Wallet size={15} className="text-blue-600" />
          </div>
          {(() => {
            const liveBal = summary?.liveBalance ?? 0;
            const burn = burnData?.totalBurnEstimate ?? 1;
            const months = burn > 0 ? (liveBal / burn).toFixed(1) : "—";
            return (
              <>
                <p className="mt-1 font-mono text-xl sm:text-2xl font-black text-blue-900">
                  {months} Months
                </p>
                <span className="text-[10px] text-blue-700 font-medium">
                  On current account balance
                </span>
              </>
            );
          })()}
        </div>
      </div>

      {/* ── TAB SELECTOR BAR ── */}
      <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-200 pb-2">
        {[
          { key: "revenue", label: "Revenue & Inflows Run Rate", icon: ArrowDownLeft },
          { key: "burn", label: "Operational Burn", icon: Flame },
          { key: "treasury", label: "Treasury, Debt & Assets", icon: Landmark },
          { key: "netflow", label: "Net Cash Flow & Liquidity", icon: TrendingUp },
        ].map((t) => {
          const Icon = t.icon;
          const isActive = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key as any)}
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

      {/* ── TAB 1: REVENUE & INFLOWS RUN RATE ── */}
      {activeTab === "revenue" && (
        <div className="space-y-5">
          {/* Controls Bar */}
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-black text-slate-900">Incoming Collections & Category Run Rates</h3>
              <p className="text-xs text-slate-500">
                Direct incoming bank receipts categorized with 5-month historical actuals and estimated monthly run-rate.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Filter category..."
                  value={creditSearch}
                  onChange={(e) => setCreditSearch(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50/50 py-1.5 pl-8 pr-3 text-xs placeholder-slate-400 focus:bg-white focus:outline-hidden"
                />
              </div>

              <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setCreditTypeFilter("ALL")}
                  className={`rounded-lg px-2.5 py-1 transition ${
                    creditTypeFilter === "ALL"
                      ? "bg-white text-slate-900 shadow-2xs font-bold"
                      : "text-slate-500 hover:text-slate-900"
                  }`}
                >
                  All Types
                </button>
                {distinctCreditTypes.map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setCreditTypeFilter(type)}
                    className={`rounded-lg px-2.5 py-1 transition ${
                      creditTypeFilter === type
                        ? "bg-white text-slate-900 shadow-2xs font-bold"
                        : "text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    {type}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/75 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3.5">Category</th>
                    <th className="px-3 py-3.5">Type</th>
                    {(creditFlow?.months || []).map((m: any, idx: number) => (
                      <th key={typeof m === "string" ? m : m.key || idx} className="px-3 py-3.5 text-right font-mono">
                        {typeof m === "string" ? m : m.label}
                      </th>
                    ))}
                    <th className="px-4 py-3.5 text-right bg-emerald-50/30 text-emerald-800 font-bold">
                      5M Run Rate
                    </th>
                    <th className="px-4 py-3.5 text-right">This Month</th>
                    <th className="px-4 py-3.5 text-right">All-Time Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {creditLoading ? (
                    <tr>
                      <td colSpan={10} className="py-16 text-center text-slate-400">
                        <RefreshCw size={24} className="mx-auto mb-2 animate-spin text-emerald-600" />
                        Calculating revenue inflows run-rate...
                      </td>
                    </tr>
                  ) : filteredCreditCategories.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-16 text-center text-slate-400">
                        No credit categories match your filter.
                      </td>
                    </tr>
                  ) : (
                    filteredCreditCategories.map((c) => {
                      const amounts = c.monthAmounts || c.last5Months?.map((m: any) => m.amount) || [];
                      return (
                        <tr key={c.categoryKey} className="hover:bg-slate-50/70 transition">
                          <td className="px-4 py-3 font-bold text-slate-900">
                            {c.categoryKey}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold border ${
                                c.creditType === "Operating Revenue"
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : c.creditType === "Financing & Debt"
                                ? "bg-amber-50 text-amber-700 border-amber-200"
                                : "bg-purple-50 text-purple-700 border-purple-200"
                            }`}
                            >
                              {c.creditType}
                            </span>
                          </td>
                          {amounts.map((amt, idx) => (
                            <td
                              key={idx}
                              className={`px-3 py-3 text-right font-mono ${
                                amt > 0 ? "font-bold text-slate-800" : "text-slate-300"
                              }`}
                            >
                              {amt > 0 ? formatCurrency(amt) : "—"}
                            </td>
                          ))}
                          <td className="px-4 py-3 text-right font-mono font-black text-emerald-700 bg-emerald-50/20">
                            {formatCurrency(c.monthlyEstimate)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold text-slate-700">
                            {c.collectedThisMonth > 0 ? formatCurrency(c.collectedThisMonth) : "—"}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                            {formatCurrency(c.totalCollected)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 2: OPERATIONAL BURN (OVERHEAD CATEGORIES & ESTIMATES) ── */}
      {activeTab === "burn" && (
        <div className="space-y-5">
          {/* Operational Burn Control Bar */}
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-black text-slate-900">Operational Overhead & Category Run Rates</h3>
              <p className="text-xs text-slate-500">
                Excludes capital debt, asset acquisitions, and internal transfers. Combines managed commitments + 5-month direct actuals.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Filter category or code..."
                  value={burnSearch}
                  onChange={(e) => setBurnSearch(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50/50 py-1.5 pl-8 pr-3 text-xs placeholder-slate-400 focus:bg-white focus:outline-hidden"
                />
              </div>

              <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold">
                {(["ALL", "MANAGED", "UNMANAGED", "IN_DEBT", "SETTLED"] as const).map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setBurnFilterChip(chip)}
                    className={`rounded-lg px-2.5 py-1 transition ${
                      burnFilterChip === chip
                        ? "bg-white text-slate-900 shadow-2xs font-bold"
                        : "text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    {chip === "ALL"
                      ? "All"
                      : chip === "MANAGED"
                      ? "Managed"
                      : chip === "UNMANAGED"
                      ? "Direct"
                      : chip === "IN_DEBT"
                      ? "In Debt"
                      : "Settled"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/75 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-3 py-3.5 w-12 text-center">Code</th>
                    <th className="px-4 py-3.5">Category</th>
                    <th className="px-3 py-3.5">Nature</th>
                    {burnData?.monthHeaders?.map((m, idx) => (
                      <th key={idx} className="px-3 py-3.5 text-right font-mono">
                        {m}
                      </th>
                    ))}
                    <th className="px-4 py-3.5 text-right bg-blue-50/40 text-blue-800 font-bold">
                      Monthly Burn
                    </th>
                    <th className="px-4 py-3.5 text-right">Paid This Month</th>
                    <th className="px-4 py-3.5 text-right">Due Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {burnLoading ? (
                    <tr>
                      <td colSpan={12} className="py-16 text-center text-slate-400">
                        <RefreshCw size={24} className="mx-auto mb-2 animate-spin text-rose-600" />
                        Calculating overhead burn rates...
                      </td>
                    </tr>
                  ) : filteredBurnCategories.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="py-16 text-center text-slate-400">
                        No operational categories match your filter.
                      </td>
                    </tr>
                  ) : (
                    filteredBurnCategories.map((c) => (
                      <tr key={c.categoryKey} className="hover:bg-slate-50/70 transition">
                        <td className="px-3 py-3 text-center font-mono text-[11px] text-slate-400">
                          {c.code !== null ? `#${c.code}` : "—"}
                        </td>
                        <td className="px-4 py-3 font-bold text-slate-900">
                          {c.categoryKey}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          {c.isManaged ? (
                            <span className="rounded-full bg-purple-50 px-2 py-0.5 text-[10px] font-bold text-purple-700 border border-purple-200">
                              Managed Bill
                            </span>
                          ) : (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                              Direct Actuals
                            </span>
                          )}
                        </td>
                        {c.last5Months?.map((m, idx) => (
                          <td
                            key={idx}
                            className={`px-3 py-3 text-right font-mono ${
                              m.amount > 0 ? "font-bold text-slate-800" : "text-slate-300"
                            }`}
                          >
                            {m.amount > 0 ? formatCurrency(m.amount) : "—"}
                          </td>
                        ))}
                        <td className="px-4 py-3 text-right font-mono font-black text-rose-700 bg-rose-50/20">
                          {formatCurrency(c.monthlyEstimate)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold text-slate-700">
                          {c.paidThisMonth > 0 ? formatCurrency(c.paidThisMonth) : "—"}
                        </td>
                        <td className="px-4 py-3 text-right font-mono">
                          {c.totalDueAmount > 0 ? (
                            <span className="font-bold text-rose-600">
                              {formatCurrency(c.totalDueAmount)}
                            </span>
                          ) : (
                            <span className="text-slate-300 font-medium">Cleared</span>
                          )}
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

      {/* ── TAB 3: TREASURY, DEBT & ASSETS ── */}
      {activeTab === "treasury" && (
        <div className="space-y-5">
          {/* Top KPI Cards for Treasury */}
          {burnData?.treasury && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-4 shadow-2xs">
                <span className="text-[11px] font-bold uppercase tracking-wider text-rose-900 block">
                  Debt & Loans Paid
                </span>
                <p className="mt-1 text-xl sm:text-2xl font-black text-rose-700">
                  {formatCurrency(
                    burnData.treasury.sections.find((s) => s.key === "Debt")?.kpis.amountPaid || 0,
                  )}
                </p>
                <span className="text-[10px] text-slate-400">Loan & interest repayments</span>
              </div>

              <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 shadow-2xs">
                <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-900 block">
                  Capital Assets Acquired
                </span>
                <p className="mt-1 text-xl sm:text-2xl font-black text-indigo-700">
                  {formatCurrency(
                    burnData.treasury.sections.find((s) => s.key === "Assets")?.kpis.amountPaid || 0,
                  )}
                </p>
                <span className="text-[10px] text-slate-400">Equipment & tooling</span>
              </div>

              <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 shadow-2xs">
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-900 block">
                  Statutory Tax Paid
                </span>
                <p className="mt-1 text-xl sm:text-2xl font-black text-amber-700">
                  {formatCurrency(
                    burnData.treasury.sections.find((s) => s.key === "Tax")?.kpis.amountPaid || 0,
                  )}
                </p>
                <span className="text-[10px] text-slate-400">GST & Income Tax</span>
              </div>

              <div className="rounded-2xl border border-purple-200 bg-purple-50/50 p-4 shadow-2xs">
                <span className="text-[11px] font-bold uppercase tracking-wider text-purple-900 block">
                  Internal Transfers
                </span>
                <p className="mt-1 text-xl sm:text-2xl font-black text-purple-700">
                  {formatCurrency(
                    burnData.treasury.sections.find((s) => s.key === "Finance")?.kpis.amountPaid || 0,
                  )}
                </p>
                <span className="text-[10px] text-slate-400">Fund transfers & cash conversions</span>
              </div>
            </div>
          )}

          {/* Section Accordions */}
          {burnData?.treasury?.sections?.map((sec) => {
            const isExpanded = treasuryExpandedSections[sec.key] ?? true;
            return (
              <div
                key={sec.key}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs"
              >
                <div
                  onClick={() =>
                    setTreasuryExpandedSections((prev) => ({
                      ...prev,
                      [sec.key]: !prev[sec.key],
                    }))
                  }
                  className="flex items-center justify-between p-4 bg-slate-50/70 hover:bg-slate-100/70 transition cursor-pointer border-b border-slate-200"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-black text-slate-900 text-sm">{sec.title}</span>
                    <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                      {sec.categories.length} categories
                    </span>
                    {sec.description && (
                      <span className="hidden sm:inline text-xs text-slate-400">
                        · {sec.description}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-4">
                    <span className="font-mono font-black text-slate-900 text-sm">
                      Total: {formatCurrency(sec.kpis.amountPaid)}
                    </span>
                    <ChevronDown
                      size={16}
                      className={`text-slate-400 transition-transform ${
                        isExpanded ? "rotate-180" : ""
                      }`}
                    />
                  </div>
                </div>

                {isExpanded && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-100 bg-white text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          <th className="px-4 py-2.5">Category</th>
                          <th className="px-4 py-2.5 text-right">5M Average</th>
                          <th className="px-4 py-2.5 text-right">Paid This Month</th>
                          <th className="px-4 py-2.5 text-right">Cumulative Outflow</th>
                          <th className="px-4 py-2.5 text-right">Pending Balance</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {sec.categories.map((c) => (
                          <tr key={c.categoryKey} className="hover:bg-slate-50/60">
                            <td className="px-4 py-3 font-bold text-slate-800">
                              {c.categoryKey}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-slate-600">
                              {formatCurrency(c.fiveMonthAverage)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-semibold text-slate-800">
                              {c.paidThisMonth > 0 ? formatCurrency(c.paidThisMonth) : "—"}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                              {formatCurrency(c.amountPaid)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono">
                              {c.totalDueAmount > 0 ? (
                                <span className="font-bold text-rose-600">
                                  {formatCurrency(c.totalDueAmount)}
                                </span>
                              ) : (
                                <span className="text-slate-300">Cleared</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ── TAB 4: NET CASH FLOW & LIQUIDITY ── */}
      {activeTab === "netflow" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Left Box: Monthly Inflows */}
            <div className="rounded-3xl border border-emerald-200 bg-emerald-50/30 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 block">
                    Operating Inflow Capacity
                  </span>
                  <h3 className="text-2xl font-black text-emerald-900 font-mono mt-1">
                    +{formatCurrency(creditFlow?.currentRunRate)} / mo
                  </h3>
                </div>
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-sm">
                  <ArrowDownLeft size={24} />
                </div>
              </div>
              <p className="text-xs text-emerald-800/80 leading-relaxed">
                Based on historical actual collections across client payments and commercial accounts over the rolling 5-month window.
              </p>
              <div className="border-t border-emerald-200/60 pt-3 flex items-center justify-between text-xs font-bold text-emerald-900">
                <span>3-Month Rolling Average</span>
                <span className="font-mono">+{formatCurrency(creditFlow?.rollingAverages?.["3M"])}</span>
              </div>
            </div>

            {/* Right Box: Monthly Outflows */}
            <div className="rounded-3xl border border-rose-200 bg-rose-50/30 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-rose-800 block">
                    Operating Overhead Outflow
                  </span>
                  <h3 className="text-2xl font-black text-rose-900 font-mono mt-1">
                    −{formatCurrency(burnData?.totalBurnEstimate)} / mo
                  </h3>
                </div>
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-600 text-white shadow-sm">
                  <Flame size={24} />
                </div>
              </div>
              <p className="text-xs text-rose-800/80 leading-relaxed">
                Includes office leases, electricity, managed HR commitments (Salary, Wages, Rent), and actual 5-month field averages.
              </p>
              <div className="border-t border-rose-200/60 pt-3 flex items-center justify-between text-xs font-bold text-rose-900">
                <span>Managed Contract Commitments</span>
                <span className="font-mono">−{formatCurrency(burnData?.managedTotal)}</span>
              </div>
            </div>
          </div>

          {/* Net Flow Summary Card */}
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <h3 className="text-base font-black text-slate-900">Net Monthly Cash Flow Equation</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-center">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/60">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Total Inflows</span>
                <p className="mt-1 font-mono font-black text-lg text-emerald-700">
                  +{formatCurrency(creditFlow?.currentRunRate)}
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/60">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Total Overhead Burn</span>
                <p className="mt-1 font-mono font-black text-lg text-rose-700">
                  −{formatCurrency(burnData?.totalBurnEstimate)}
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-blue-50/60 border border-blue-200">
                <span className="text-[11px] font-bold text-blue-900 uppercase tracking-wider block">Net Monthly Position</span>
                {(() => {
                  const delta = (creditFlow?.currentRunRate ?? 0) - (burnData?.totalBurnEstimate ?? 0);
                  return (
                    <p
                      className={`mt-1 font-mono font-black text-xl ${
                        delta >= 0 ? "text-emerald-700" : "text-rose-700"
                      }`}
                    >
                      {delta >= 0 ? "+" : ""}
                      {formatCurrency(delta)}
                    </p>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function CashFlowPage() {
  return (
    <AuthGate>
      <CashFlowContent />
    </AuthGate>
  );
}

