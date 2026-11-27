import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreatePeriodicBillDto } from './dto/create-periodic-bill.dto.js';
import { UpdatePeriodicBillDto } from './dto/update-periodic-bill.dto.js';
import { CreateBillRecordDto } from './dto/create-bill-record.dto.js';
import { ListPeriodicBillsQueryDto } from './dto/list-periodic-bills-query.dto.js';

export interface AuthContextUser {
  accountId: string;
  loginCode: string;
  displayName: string;
  employeeId: string | null;
  roles: string[];
  permissions: string[];
}

@Injectable()
export class PeriodicBillsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * List all periodic bills with derived financial metrics (totalBilled, totalPaid, dueAmount, paidThisMonth).
   * All payment figures are strictly derived from ExpenseRecord.
   */
  async list(query: ListPeriodicBillsQueryDto) {
    const {
      search,
      status,
      categoryKey,
      page = 1,
      limit = 50,
      sortBy = 'billNumber',
      sortOrder = 'asc',
    } = query;

    const where: Prisma.PeriodicBillWhereInput = {
      deletedAt: null,
    };

    if (status && status !== 'ALL') {
      where.status = status as any;
    }

    if (categoryKey && categoryKey !== 'ALL') {
      where.categoryKey = { equals: categoryKey, mode: 'insensitive' };
    }

    if (search && search.trim().length > 0) {
      const q = search.trim();
      const num = parseInt(q, 10);
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { vendorPayee: { contains: q, mode: 'insensitive' } },
        { location: { contains: q, mode: 'insensitive' } },
        { categoryKey: { contains: q, mode: 'insensitive' } },
        ...(Number.isNaN(num) ? [] : [{ billNumber: num }]),
      ];
    }

    // Fetch all matching bills with their bill records
    const bills = await this.prisma.periodicBill.findMany({
      where,
      include: {
        records: {
          orderBy: { date: 'desc' },
        },
      },
    });

    // Fetch all approved expenses linked to these bills
    const billIds = bills.map((b) => b.id);
    const expenses = await this.prisma.expenseRecord.findMany({
      where: {
        periodicBillId: { in: billIds },
        status: 'APPROVED',
        deletedAt: null,
      },
      select: {
        id: true,
        periodicBillId: true,
        date: true,
        amount: true,
        status: true,
      },
    });

    // Group expenses by periodicBillId
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();

    const expensesByBill = new Map<string, Array<{ amount: number; date: Date }>>();
    for (const exp of expenses) {
      if (!exp.periodicBillId) continue;
      if (!expensesByBill.has(exp.periodicBillId)) {
        expensesByBill.set(exp.periodicBillId, []);
      }
      expensesByBill.get(exp.periodicBillId)!.push({
        amount: Number(exp.amount),
        date: new Date(exp.date),
      });
    }

    // Compute derived metrics for each bill
    const computedBills = bills.map((bill) => {
      const billExpenses = expensesByBill.get(bill.id) || [];

      // Total Billed = sum of BILL and INITIAL records
      const totalBilled = bill.records
        .filter((r) => r.type === 'BILL' || r.type === 'INITIAL')
        .reduce((acc, r) => acc + Number(r.amount), 0);

      // Total Paid = sum of approved expenses
      const totalPaid = billExpenses.reduce((acc, e) => acc + e.amount, 0);

      // Net Due Amount = Total Billed - Total Paid
      const dueAmount = totalBilled - totalPaid;

      // Paid this month
      const paidThisMonth = billExpenses
        .filter((e) => e.date.getFullYear() === currentYear && e.date.getMonth() === currentMonth)
        .reduce((acc, e) => acc + e.amount, 0);

      // Last bill date
      const lastBill = bill.records.find((r) => r.type === 'BILL' || r.type === 'INITIAL');
      const lastBillDate = lastBill ? lastBill.date.toISOString().slice(0, 10) : null;

      return {
        id: bill.id,
        billNumber: bill.billNumber,
        name: bill.name,
        categoryKey: bill.categoryKey,
        categoryCode: bill.categoryCode,
        billingDay: bill.billingDay,
        periodMonths: Number(bill.periodMonths),
        monthlyAmount: Number(bill.monthlyAmount),
        securityDeposit: Number(bill.securityDeposit),
        vendorPayee: bill.vendorPayee,
        location: bill.location,
        status: bill.status,
        startDate: bill.startDate ? bill.startDate.toISOString().slice(0, 10) : null,
        discontinuedDate: bill.discontinuedDate ? bill.discontinuedDate.toISOString().slice(0, 10) : null,
        remarks: bill.remarks,
        createdAt: bill.createdAt.toISOString(),
        totalBilled,
        totalPaid,
        dueAmount,
        paidThisMonth,
        lastBillDate,
        recordCount: bill.records.length,
      };
    });

    // Top metrics computed across the filtered bills
    const metrics = {
      totalDueAmount: computedBills.reduce((acc, b) => acc + b.dueAmount, 0),
      monthlyEstimate: computedBills
        .filter((b) => b.status === 'ACTIVE')
        .reduce((acc, b) => acc + b.monthlyAmount, 0),
      totalAmountBilled: computedBills.reduce((acc, b) => acc + b.totalBilled, 0),
      totalAmountPaid: computedBills.reduce((acc, b) => acc + b.totalPaid, 0),
      paidThisMonth: computedBills.reduce((acc, b) => acc + b.paidThisMonth, 0),
      totalSecurity: computedBills.reduce((acc, b) => acc + b.securityDeposit, 0),
      totalBills: computedBills.length,
      activeCount: computedBills.filter((b) => b.status === 'ACTIVE').length,
      discontinuedCount: computedBills.filter((b) => b.status === 'DISCONTINUED').length,
    };

    // Client-side / in-memory sorting of derived fields
    computedBills.sort((a: any, b: any) => {
      let valA = a[sortBy];
      let valB = b[sortBy];
      if (typeof valA === 'string') valA = valA.toLowerCase();
      if (typeof valB === 'string') valB = valB.toLowerCase();
      if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
      if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
      return 0;
    });

    const total = computedBills.length;
    const paginatedItems = computedBills.slice((page - 1) * limit, page * limit);

    return {
      items: paginatedItems,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      metrics,
    };
  }

  /**
   * Consolidated KPI Dashboard metrics.
   */
  async dashboard() {
    const listRes = await this.list({ limit: 1000 });
    return listRes.metrics;
  }

  /**
   * Burn Dashboard: All expense categories and their monthly estimates.
   * Managed categories (Rent) directly use their monthly amounts.
   * Non-managed categories (Electricity, IT, Internet, etc.) use last 5 months average of what was present.
   * Amount Billed and Amount Paid are equal for non-managed (what we spent is what we used).
   */
  async burn() {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();

    // Identify last 5 completed calendar months
    const last5Months: Array<{ year: number; month: number; key: string; label: string }> = [];
    for (let i = 1; i <= 5; i++) {
      const d = new Date(currentYear, currentMonth - i, 1);
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const yyyy = d.getFullYear();
      const key = `${mm}-${yyyy}`;
      const label = d.toLocaleString('en-US', { month: 'short', year: 'numeric' });
      last5Months.push({ year: yyyy, month: d.getMonth(), key, label });
    }

    // 1. Fetch all managed Periodic Bills
    const managedBills = await this.prisma.periodicBill.findMany({
      where: { deletedAt: null },
      include: {
        records: true,
      },
    });

    const activeRentBills = managedBills.filter((b) => b.categoryKey === 'Rent' && b.status === 'ACTIVE');
    const rentMonthlyEstimate = activeRentBills.reduce((acc, b) => acc + Number(b.monthlyAmount), 0);

    const rentTotalBilled = managedBills
      .filter((b) => b.categoryKey === 'Rent')
      .flatMap((b) => b.records)
      .filter((r) => r.type === 'BILL' || r.type === 'INITIAL')
      .reduce((acc, r) => acc + Number(r.amount), 0);

    // 2. Fetch active employee base salaries for managed Salary calculation
    const activeSalaryProfiles = await this.prisma.employeeSalaryProfile.findMany({
      where: {
        employee: {
          status: { in: ['Working', 'Active', 'WORKING', 'ACTIVE'] },
          deletedAt: null,
        },
      },
      select: { baseMonthlySalary: true },
    });
    const totalActiveMonthlySalary = activeSalaryProfiles.reduce((acc, p) => acc + Number(p.baseMonthlySalary), 0);

    // 3. Fetch custom enum options to identify managed vs unmanaged expense categories and their expenseType
    const customOptions = await this.prisma.customFieldOption.findMany({
      where: { category: 'EXPENSE_CATEGORY' },
      select: { key: true, label: true, managedType: true, expenseType: true },
    });
    const managedCategorySet = new Set<string>();
    const categoryTypeMap = new Map<string, string>();
    for (const opt of customOptions) {
      if (opt.managedType === 'MANAGED') {
        managedCategorySet.add(opt.key.toLowerCase());
        managedCategorySet.add(opt.label.toLowerCase());
      }
      if (opt.expenseType) {
        categoryTypeMap.set(opt.key.toLowerCase(), opt.expenseType);
        categoryTypeMap.set(opt.label.toLowerCase(), opt.expenseType);
      }
    }
    // Guaranteed managed defaults
    managedCategorySet.add('rent');
    managedCategorySet.add('salary');
    managedCategorySet.add('wages');

    const resolveExpenseType = (catKey: string): string => {
      const norm = (catKey || '').toLowerCase().trim();
      if (categoryTypeMap.has(norm)) return categoryTypeMap.get(norm)!;
      if (['project material'].includes(norm)) return 'Project Costs';
      if (['fooding', 'travelling', 'transportation', 'lodging', 'wages', 'repair & maintenance', 'fuel', 'medical', 'insurance', 'documentation', 'it', 'marketing', 'professional fees', 'service'].includes(norm)) return 'Project & Operational';
      if (['salary', 'rent', 'electricity', 'internet & mobile recharge', 'office expense', 'staff expenses', 'staff welfare', 'bank charges'].includes(norm)) return 'Operational Costs';
      if (['fund transfer', 'temporary loan', 'temporary loan given', 'credit card bill', 'cash conversion'].includes(norm)) return 'Finance';
      if (['loan repayment', 'interest payment'].includes(norm)) return 'Debt';
      if (['asset', 'one time use asset'].includes(norm)) return 'Assets';
      if (['gst payment', 'income tax'].includes(norm)) return 'Tax';
      return 'Other';
    };

    // 4. Fetch WageRecords from HRM Wages Management & calculate total wage payments across company
    const allWageRecords = await this.prisma.wageRecord.findMany();
    const opWageRecords = allWageRecords.filter((r) => r.projectId === null);
    const projectWagesBuilt = allWageRecords
      .filter((r) => r.projectId !== null && (r.type === 'DAILY_WAGE' || r.type === 'OPENING_BALANCE'))
      .reduce((acc, r) => acc + Number(r.amount), 0);

    const wageRecordPaymentsTotal = allWageRecords
      .filter((r) => r.type === 'PAYMENT')
      .reduce((acc, r) => acc + Number(r.amountPaid), 0);

    const allExpenseWages = await this.prisma.expenseRecord.findMany({
      where: {
        categoryKey: { in: ['Wages', 'wages'] },
        status: 'APPROVED',
        deletedAt: null,
      },
    });

    const totalExpensePayments = allExpenseWages.reduce((acc, e) => acc + Number(e.amount), 0);
    const totalWagePayments = wageRecordPaymentsTotal > 0 ? wageRecordPaymentsTotal : totalExpensePayments;

    // 5. Fetch all approved OPERATIONAL ExpenseRecords (NOT linked to any project)
    const expenses = await this.prisma.expenseRecord.findMany({
      where: {
        status: 'APPROVED',
        deletedAt: null,
        projectId: null, // Operational overhead only (project linked expenses handled in project module)
      },
      select: {
        categoryKey: true,
        amount: true,
        date: true,
      },
    });

    // Group expenses by categoryKey
    const categoryStats = new Map<
      string,
      {
        totalPaid: number;
        paidThisMonth: number;
        monthAmounts: number[];
      }
    >();

    for (const exp of expenses) {
      const cat = exp.categoryKey || 'Uncategorized';
      if (!categoryStats.has(cat)) {
        categoryStats.set(cat, {
          totalPaid: 0,
          paidThisMonth: 0,
          monthAmounts: [0, 0, 0, 0, 0],
        });
      }
      const stat = categoryStats.get(cat)!;
      const amt = Number(exp.amount);
      stat.totalPaid += amt;

      const d = new Date(exp.date);
      if (d.getFullYear() === currentYear && d.getMonth() === currentMonth) {
        stat.paidThisMonth += amt;
      }

      for (let i = 0; i < 5; i++) {
        if (d.getFullYear() === last5Months[i].year && d.getMonth() === last5Months[i].month) {
          stat.monthAmounts[i] += amt;
        }
      }
    }

    // Known priority categories with predefined codes matching AllBills.csv
    const categoryCodeMap: Record<string, number> = {
      Rent: 22,
      Salary: 16,
      Wages: 18,
      'Internet & Mobile Recharge': 24,
      IT: 17,
      Electricity: 23,
      Fooding: 1,
      Travelling: 2,
      Lodging: 3,
      Fuel: 4,
      Asset: 5,
      'Office Expense': 6,
      'Repair & Maintenance': 7,
    };

    // Build category list
    const allCategoryKeys = Array.from(new Set(['Rent', ...categoryStats.keys()]));
    const categories: any[] = [];

    for (const cat of allCategoryKeys) {
      const isManaged = managedCategorySet.has(cat.toLowerCase());
      const stat = categoryStats.get(cat) || {
        totalPaid: 0,
        paidThisMonth: 0,
        monthAmounts: [0, 0, 0, 0, 0],
      };

      let totalDueAmount = 0;
      let monthlyEstimate = 0;
      let amountBilled = stat.totalPaid;
      let amountPaid = stat.totalPaid;
      let paidThisMonth = stat.paidThisMonth;
      const last5 = stat.monthAmounts.map((amt, idx) => ({
        monthKey: last5Months[idx].key,
        monthLabel: last5Months[idx].label,
        amount: Math.round(amt * 100) / 100,
      }));

      const nonZeroMonths = stat.monthAmounts.filter((amt) => amt > 0);
      const averageNonZero = nonZeroMonths.length > 0 ? nonZeroMonths.reduce((a, b) => a + b, 0) / nonZeroMonths.length : 0;

      if (cat.toLowerCase() === 'rent') {
        amountBilled = rentTotalBilled;
        totalDueAmount = rentTotalBilled - amountPaid;
        monthlyEstimate = rentMonthlyEstimate;
        last5.forEach((m) => {
          m.amount = rentMonthlyEstimate;
        });
      } else if (cat.toLowerCase() === 'salary') {
        // Managed through HRM Salary Profiles
        monthlyEstimate = totalActiveMonthlySalary > 0 ? totalActiveMonthlySalary : averageNonZero;
        totalDueAmount = 0;
      } else if (cat.toLowerCase() === 'wages') {
        // Managed through HRM Wages Management (strictly non-project records: projectId == null)
        // Rule: Payments never have projects linked.
        // If total payment is less than total project wages: wages paid = 0.
        // If total payment is greater than project wages: operational wages paid = total payment - project wages built.
        const operationalWagesBuilt = opWageRecords
          .filter((r) => r.type === 'DAILY_WAGE' || r.type === 'OPENING_BALANCE')
          .reduce((acc, r) => acc + Number(r.amount), 0);

        let operationalWagesPaid = 0;
        if (totalWagePayments > projectWagesBuilt) {
          operationalWagesPaid = totalWagePayments - projectWagesBuilt;
        }

        amountBilled = operationalWagesBuilt;
        amountPaid = operationalWagesPaid;
        totalDueAmount = operationalWagesBuilt - operationalWagesPaid;

        // Paid this month for operational wages
        paidThisMonth = totalWagePayments > projectWagesBuilt ? Math.min(operationalWagesPaid, stat.paidThisMonth) : 0;

        // Populate historical months from operational daily wage records
        for (let i = 0; i < 5; i++) {
          const recAmt = opWageRecords
            .filter((r) => {
              const d = new Date(r.date);
              return (
                r.type === 'DAILY_WAGE' &&
                d.getFullYear() === last5Months[i].year &&
                d.getMonth() === last5Months[i].month
              );
            })
            .reduce((acc, r) => acc + Number(r.amount), 0);
          last5[i].amount = Math.round(recAmt * 100) / 100;
        }

        const wageNonZero = last5.map((m) => m.amount).filter((amt) => amt > 0);
        monthlyEstimate =
          wageNonZero.length > 0
            ? wageNonZero.reduce((a, b) => a + b, 0) / wageNonZero.length
            : 0;
      } else if (isManaged) {
        // Other managed categories via HRM / Finance
        monthlyEstimate = averageNonZero;
        totalDueAmount = 0;
      } else {
        // Direct unmanaged expenses: what was spent was used (zero credit/debit)
        monthlyEstimate = averageNonZero;
        totalDueAmount = 0;
      }

      const expenseType = resolveExpenseType(cat);
      categories.push({
        code: categoryCodeMap[cat] || null,
        categoryKey: cat,
        expenseType,
        isManaged,
        managedType: isManaged ? 'MANAGED' : 'UNMANAGED',
        totalDueAmount: Math.round(totalDueAmount * 100) / 100,
        monthlyEstimate: Math.round(monthlyEstimate * 100) / 100,
        paidThisMonth: Math.round(paidThisMonth * 100) / 100,
        amountBilled: Math.round(amountBilled * 100) / 100,
        amountPaid: Math.round(amountPaid * 100) / 100,
        last5Months: last5,
      });
    }

    // Priority sort: Rent, Salary, Wages, Internet, IT, Electricity, then others by amountPaid desc
    const priority = ['Rent', 'Salary', 'Wages', 'Internet & Mobile Recharge', 'IT', 'Electricity'];
    categories.sort((a, b) => {
      const idxA = priority.indexOf(a.categoryKey);
      const idxB = priority.indexOf(b.categoryKey);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return b.amountPaid - a.amountPaid;
    });

    const computeKpis = (cats: any[]) => ({
      totalDueAmount: Math.round(cats.reduce((acc, c) => acc + c.totalDueAmount, 0) * 100) / 100,
      monthlyEstimate: Math.round(cats.reduce((acc, c) => acc + c.monthlyEstimate, 0) * 100) / 100,
      paidThisMonth: Math.round(cats.reduce((acc, c) => acc + c.paidThisMonth, 0) * 100) / 100,
      amountBilled: Math.round(cats.reduce((acc, c) => acc + c.amountBilled, 0) * 100) / 100,
      amountPaid: Math.round(cats.reduce((acc, c) => acc + c.amountPaid, 0) * 100) / 100,
    });

    // 1. Pure Operational Burn categories (strictly Operational Costs & Project & Operational overhead)
    // Exclude Finance, Debt, Assets, Tax, Other, Project Material from inflating operational burn!
    const operationalCategories = categories.filter(
      (c) => c.expenseType === 'Operational Costs' || c.expenseType === 'Project & Operational',
    );

    // 2. Treasury / Non-OpEx categories
    const debtCategories = categories.filter((c) => c.expenseType === 'Debt');
    const assetsCategories = categories.filter((c) => c.expenseType === 'Assets');
    const taxCategories = categories.filter((c) => c.expenseType === 'Tax');
    const financeCategories = categories.filter((c) => c.expenseType === 'Finance');
    const otherCategories = categories.filter((c) => c.expenseType === 'Other');

    const operationalKpis = computeKpis(operationalCategories);
    const treasuryCategories = [
      ...debtCategories,
      ...assetsCategories,
      ...taxCategories,
      ...financeCategories,
      ...otherCategories,
    ];
    const treasuryTotals = computeKpis(treasuryCategories);

    return {
      kpis: operationalKpis, // default kpis is pure operational burn!
      operationalKpis,
      months: last5Months.map((m) => m.key),
      categories: operationalCategories, // strictly operational categories for the burn table
      allCategories: categories, // all categories tagged with expenseType
      treasury: {
        sections: [
          {
            key: 'Debt',
            title: 'Debt & Liabilities',
            description: 'Loan repayments and interest debt servicing',
            categories: debtCategories,
            kpis: computeKpis(debtCategories),
          },
          {
            key: 'Assets',
            title: 'Assets & Capital Expenditures (CapEx)',
            description: 'Permanent assets, machinery, office setup, and one-time tools',
            categories: assetsCategories,
            kpis: computeKpis(assetsCategories),
          },
          {
            key: 'Tax',
            title: 'Statutory & Taxation',
            description: 'GST compliance payments and direct corporate/income taxes',
            categories: taxCategories,
            kpis: computeKpis(taxCategories),
          },
          {
            key: 'Finance',
            title: 'Treasury & Internal Financing',
            description: 'Internal fund transfers, credit card clearing, temporary loans, and cash conversions',
            categories: financeCategories,
            kpis: computeKpis(financeCategories),
          },
          {
            key: 'Other',
            title: 'Other & Adjustments',
            description: 'Customer refunds, CSR initiatives, personal drawings, and adjustments',
            categories: otherCategories,
            kpis: computeKpis(otherCategories),
          },
        ],
        totals: treasuryTotals,
      },
    };
  }

  /**
   * Monthly Cycle Entry: All active periodic bills and their billing record for a chosen month/year.
   * Modeled after Payroll Entry where users can check 'Already Added' vs 'No Record' and add/update.
   */
  async monthlyCycle(month: number, year: number) {
    const activeBills = await this.prisma.periodicBill.findMany({
      where: {
        status: 'ACTIVE',
        deletedAt: null,
      },
      include: {
        records: {
          orderBy: { date: 'desc' },
        },
      },
      orderBy: { billNumber: 'asc' },
    });

    const items = activeBills.map((bill) => {
      const rec = bill.records.find((r) => {
        const d = new Date(r.date);
        return d.getFullYear() === year && d.getMonth() === month - 1;
      });

      return {
        billId: bill.id,
        billNumber: bill.billNumber,
        name: bill.name,
        categoryKey: bill.categoryKey,
        billingDay: bill.billingDay,
        monthlyAmount: Number(bill.monthlyAmount),
        status: bill.status,
        vendorPayee: bill.vendorPayee,
        location: bill.location,
        hasRecord: Boolean(rec),
        record: rec
          ? {
              id: rec.id,
              date: rec.date.toISOString().slice(0, 10),
              amount: Number(rec.amount),
              type: rec.type,
              remarks: rec.remarks,
              entryBy: rec.entryBy,
            }
          : null,
      };
    });

    const alreadyAddedCount = items.filter((i) => i.hasRecord).length;
    const missingCount = items.filter((i) => !i.hasRecord).length;

    return {
      month,
      year,
      totalActive: items.length,
      alreadyAddedCount,
      missingCount,
      items,
    };
  }

  /**
   * Quick Add or Update a cycle record for a bill for month/year.
   */
  async saveCycleRecord(
    dto: {
      billId: string;
      month: number;
      year: number;
      amount: number;
      remarks?: string;
    },
    userLoginCode?: string,
  ) {
    const bill = await this.prisma.periodicBill.findUnique({
      where: { id: dto.billId },
      include: { records: true },
    });

    if (!bill || bill.deletedAt) {
      throw new NotFoundException('Periodic bill not found.');
    }

    const existingRecord = bill.records.find((r) => {
      const d = new Date(r.date);
      return d.getFullYear() === dto.year && d.getMonth() === dto.month - 1;
    });

    if (existingRecord) {
      const updated = await this.prisma.periodicBillRecord.update({
        where: { id: existingRecord.id },
        data: {
          amount: dto.amount,
          remarks: dto.remarks ?? existingRecord.remarks,
        },
      });
      return { action: 'UPDATED', record: updated };
    } else {
      const day = Math.min(bill.billingDay || 1, 28);
      const recordDate = new Date(Date.UTC(dto.year, dto.month - 1, day));
      const created = await this.prisma.periodicBillRecord.create({
        data: {
          periodicBillId: bill.id,
          date: recordDate,
          type: 'BILL',
          amount: dto.amount,
          periodMonths: 1.0,
          remarks: dto.remarks || `Cycle for ${dto.month}/${dto.year}`,
          entryBy: userLoginCode || 'Admin',
        },
      });
      return { action: 'CREATED', record: created };
    }
  }

  /**
   * Batch process cycle records for month/year.
   */
  async batchSaveCycleRecords(
    dto: {
      month: number;
      year: number;
      items: Array<{ billId: string; amount: number; remarks?: string }>;
    },
    userLoginCode?: string,
  ) {
    const results: any[] = [];
    for (const item of dto.items) {
      const res = await this.saveCycleRecord(
        {
          billId: item.billId,
          month: dto.month,
          year: dto.year,
          amount: item.amount,
          remarks: item.remarks,
        },
        userLoginCode,
      );
      results.push(res);
    }
    return {
      committedCount: results.length,
      results,
    };
  }

  /**
   * Fast lookup directory for dropdowns in Expense Add/Edit forms.
   */
  async lookup() {
    const bills = await this.prisma.periodicBill.findMany({
      where: {
        deletedAt: null,
      },
      select: {
        id: true,
        billNumber: true,
        name: true,
        categoryKey: true,
        monthlyAmount: true,
        billingDay: true,
        vendorPayee: true,
        location: true,
        status: true,
      },
      orderBy: [{ status: 'asc' }, { billNumber: 'asc' }],
    });

    return bills.map((b) => ({
      ...b,
      monthlyAmount: Number(b.monthlyAmount),
    }));
  }

  /**
   * Detailed single bill profile with its complete bills & accruals log
   * and derived payment records from ExpenseRecord.
   */
  async findOne(id: string) {
    const bill = await this.prisma.periodicBill.findUnique({
      where: { id },
      include: {
        records: {
          orderBy: { date: 'desc' },
        },
      },
    });

    if (!bill || bill.deletedAt) {
      throw new NotFoundException('Periodic bill not found.');
    }

    // Derived Payments: Strictly queried from ExpenseRecord
    const expenses = await this.prisma.expenseRecord.findMany({
      where: {
        periodicBillId: bill.id,
        deletedAt: null,
      },
      include: {
        paidByEmployee: {
          select: { id: true, name: true, employeeNumber: true, role: true },
        },
        recipientEmployee: {
          select: { id: true, name: true, employeeNumber: true },
        },
      },
      orderBy: { date: 'desc' },
    });

    const totalBilled = bill.records
      .filter((r) => r.type === 'BILL' || r.type === 'INITIAL')
      .reduce((acc, r) => acc + Number(r.amount), 0);

    const approvedExpenses = expenses.filter((e) => e.status === 'APPROVED');
    const totalPaid = approvedExpenses.reduce((acc, e) => acc + Number(e.amount), 0);
    const dueAmount = totalBilled - totalPaid;

    const now = new Date();
    const paidThisMonth = approvedExpenses
      .filter((e) => {
        const d = new Date(e.date);
        return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
      })
      .reduce((acc, e) => acc + Number(e.amount), 0);

    return {
      id: bill.id,
      billNumber: bill.billNumber,
      name: bill.name,
      categoryKey: bill.categoryKey,
      categoryCode: bill.categoryCode,
      billingDay: bill.billingDay,
      periodMonths: Number(bill.periodMonths),
      monthlyAmount: Number(bill.monthlyAmount),
      securityDeposit: Number(bill.securityDeposit),
      vendorPayee: bill.vendorPayee,
      location: bill.location,
      status: bill.status,
      startDate: bill.startDate ? bill.startDate.toISOString().slice(0, 10) : null,
      discontinuedDate: bill.discontinuedDate ? bill.discontinuedDate.toISOString().slice(0, 10) : null,
      remarks: bill.remarks,
      createdAt: bill.createdAt.toISOString(),
      updatedAt: bill.updatedAt.toISOString(),
      totalBilled,
      totalPaid,
      dueAmount,
      paidThisMonth,
      records: bill.records.map((r) => ({
        id: r.id,
        date: r.date.toISOString().slice(0, 10),
        type: r.type,
        amount: Number(r.amount),
        periodMonths: Number(r.periodMonths),
        remarks: r.remarks,
        entryBy: r.entryBy,
        createdAt: r.createdAt.toISOString(),
      })),
      expenses: expenses.map((e) => ({
        id: e.id,
        code: e.code,
        date: e.date.toISOString().slice(0, 10),
        paidByCompany: e.paidByCompany,
        paidByEmployee: e.paidByEmployee,
        recipientName: e.recipientName,
        recipientEmployee: e.recipientEmployee,
        particular: e.particular,
        amount: Number(e.amount),
        transactionCharge: Number(e.transactionCharge),
        paymentMode: e.paymentMode,
        location: e.location,
        productPhotoKey: e.productPhotoKey,
        invoicePhotoKey: e.invoicePhotoKey,
        paymentReceiptKey: e.paymentReceiptKey,
        status: e.status,
        remarks: e.remarks,
        createdAt: e.createdAt.toISOString(),
      })),
    };
  }

  /**
   * Create a new PeriodicBill profile and initial setup record.
   */
  async create(dto: CreatePeriodicBillDto, accountId: string) {
    const created = await this.prisma.periodicBill.create({
      data: {
        name: dto.name.trim(),
        categoryKey: dto.categoryKey.trim(),
        categoryCode: dto.categoryCode ?? null,
        billingDay: dto.billingDay,
        periodMonths: dto.periodMonths ?? 1.0,
        monthlyAmount: dto.monthlyAmount,
        securityDeposit: dto.securityDeposit ?? 0,
        vendorPayee: dto.vendorPayee ? dto.vendorPayee.trim() : null,
        location: dto.location ? dto.location.trim() : null,
        status: dto.status ?? 'ACTIVE',
        startDate: dto.startDate ? new Date(dto.startDate) : new Date(),
        discontinuedDate: dto.discontinuedDate ? new Date(dto.discontinuedDate) : null,
        remarks: dto.remarks ? dto.remarks.trim() : null,
        createdByAccountId: accountId,
      },
    });

    // Create initial setup record
    if (dto.startDate) {
      await this.prisma.periodicBillRecord.create({
        data: {
          periodicBillId: created.id,
          date: new Date(dto.startDate),
          type: 'INITIAL',
          amount: 0,
          periodMonths: dto.periodMonths ?? 1.0,
          remarks: 'Initial agreement / bill setup',
          entryBy: 'admin',
          createdByAccountId: accountId,
        },
      });
    }

    return this.findOne(created.id);
  }

  /**
   * Update periodic bill vitals.
   */
  async update(id: string, dto: UpdatePeriodicBillDto) {
    const bill = await this.prisma.periodicBill.findUnique({ where: { id } });
    if (!bill || bill.deletedAt) {
      throw new NotFoundException('Periodic bill not found.');
    }

    const updated = await this.prisma.periodicBill.update({
      where: { id },
      data: {
        name: dto.name ? dto.name.trim() : undefined,
        categoryKey: dto.categoryKey ? dto.categoryKey.trim() : undefined,
        categoryCode: dto.categoryCode !== undefined ? dto.categoryCode : undefined,
        billingDay: dto.billingDay !== undefined ? dto.billingDay : undefined,
        periodMonths: dto.periodMonths !== undefined ? dto.periodMonths : undefined,
        monthlyAmount: dto.monthlyAmount !== undefined ? dto.monthlyAmount : undefined,
        securityDeposit: dto.securityDeposit !== undefined ? dto.securityDeposit : undefined,
        vendorPayee: dto.vendorPayee !== undefined ? (dto.vendorPayee ? dto.vendorPayee.trim() : null) : undefined,
        location: dto.location !== undefined ? (dto.location ? dto.location.trim() : null) : undefined,
        status: dto.status !== undefined ? (dto.status as any) : undefined,
        startDate: dto.startDate ? new Date(dto.startDate) : undefined,
        discontinuedDate: dto.discontinuedDate ? new Date(dto.discontinuedDate) : undefined,
        remarks: dto.remarks !== undefined ? (dto.remarks ? dto.remarks.trim() : null) : undefined,
      },
    });

    return this.findOne(updated.id);
  }

  /**
   * Add a bill cycle, increment, or adjustment record.
   * If type === 'INCREMENT', updates the bill's monthlyAmount automatically.
   */
  async addRecord(billId: string, dto: CreateBillRecordDto, accountId: string, loginCode: string) {
    const bill = await this.prisma.periodicBill.findUnique({ where: { id: billId } });
    if (!bill || bill.deletedAt) {
      throw new NotFoundException('Periodic bill not found.');
    }

    const record = await this.prisma.periodicBillRecord.create({
      data: {
        periodicBillId: bill.id,
        date: new Date(dto.date),
        type: dto.type,
        amount: dto.amount,
        periodMonths: dto.periodMonths ?? 1.0,
        remarks: dto.remarks ? dto.remarks.trim() : null,
        entryBy: loginCode || 'admin',
        createdByAccountId: accountId,
      },
    });

    // If increment, revise monthly commitment
    if (dto.type === 'INCREMENT' && dto.amount > 0) {
      const currentRate = Number(bill.monthlyAmount);
      await this.prisma.periodicBill.update({
        where: { id: bill.id },
        data: {
          monthlyAmount: currentRate + dto.amount,
        },
      });
    }

    return record;
  }

  /**
   * Delete an accrual record.
   */
  async deleteRecord(billId: string, recordId: string) {
    const record = await this.prisma.periodicBillRecord.findFirst({
      where: { id: recordId, periodicBillId: billId },
    });
    if (!record) {
      throw new NotFoundException('Record not found.');
    }

    await this.prisma.periodicBillRecord.delete({ where: { id: recordId } });
    return { success: true, deletedId: recordId };
  }

  /**
   * Bulk discontinue or reactivate selected bills.
   */
  async bulkStatus(ids: string[], status: 'ACTIVE' | 'DISCONTINUED') {
    if (!ids || ids.length === 0) {
      throw new BadRequestException('No bill IDs provided.');
    }

    await this.prisma.periodicBill.updateMany({
      where: { id: { in: ids } },
      data: {
        status: status as any,
        discontinuedDate: status === 'DISCONTINUED' ? new Date() : null,
      },
    });

    return { success: true, count: ids.length, status };
  }

  /**
   * Generate monthly recurring bill cycles for active bills.
   */
  async generateCycle(billIds?: string[], targetDate?: string, loginCode?: string) {
    const date = targetDate ? new Date(targetDate) : new Date();

    const where: Prisma.PeriodicBillWhereInput = {
      status: 'ACTIVE',
      deletedAt: null,
      ...(billIds && billIds.length > 0 ? { id: { in: billIds } } : {}),
    };

    const bills = await this.prisma.periodicBill.findMany({ where });
    let createdCount = 0;

    for (const bill of bills) {
      if (Number(bill.monthlyAmount) <= 0) continue;

      // Ensure billing date aligns with billing day
      const billDate = new Date(date.getFullYear(), date.getMonth(), bill.billingDay);

      // Check if already generated for this month
      const existing = await this.prisma.periodicBillRecord.findFirst({
        where: {
          periodicBillId: bill.id,
          date: billDate,
          type: 'BILL',
        },
      });

      if (!existing) {
        await this.prisma.periodicBillRecord.create({
          data: {
            periodicBillId: bill.id,
            date: billDate,
            type: 'BILL',
            amount: bill.monthlyAmount,
            periodMonths: bill.periodMonths,
            remarks: 'Auto Bill',
            entryBy: loginCode || 'System',
          },
        });
        createdCount++;
      }
    }

    return { success: true, generatedCount: createdCount };
  }
}
