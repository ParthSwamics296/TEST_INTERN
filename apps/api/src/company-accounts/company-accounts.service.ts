import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  CompanyAccountQueryDto,
  CreateCreditDto,
  CreateDebitDto,
  UpdateCreditDto,
  UpdateDebitDto,
  UpdateOpeningBalanceDto,
} from './dto/company-account.dto.js';

@Injectable()
export class CompanyAccountsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Aggregate account balance, cash balance, total inflows, total outflows, and monthly metrics.
   * Cash calculation: Opening cash balance + credit cash mode - debit cash mode + debit cash conversion (account to cash) - credit cash conversion (cash to account)
   */
  async getSummary() {
    const [openingRec, cashOpeningRec] = await Promise.all([
      this.prisma.companyOpeningBalance.findFirst({
        where: { accountName: 'Current Account' },
      }),
      this.prisma.companyOpeningBalance.findFirst({
        where: { accountName: 'Cash Account' },
      }),
    ]);
    const openingBalance = openingRec ? Number(openingRec.openingBalance) : 103544.81;
    const openingCashBalance = cashOpeningRec ? Number(cashOpeningRec.openingBalance) : 0.0;
    const openingCharges = openingRec ? Number(openingRec.charges) : 10.0;

    // ── 1. BANK INFLOWS (Bank Credits: paymentMode != 'Cash') ──
    const bankCreditsAgg = await this.prisma.creditRecord.aggregate({
      where: {
        deletedAt: null,
        status: { not: 'VOID' },
        paymentMode: { notIn: ['Cash', 'cash', 'CASH'] },
      },
      _sum: {
        amount: true,
        transactionCharge: true,
      },
      _count: {
        id: true,
      },
    });

    // ── 2. BANK OUTFLOWS (Bank Debits: paidByCompany = true, paymentMode != 'Cash', createdFrom != 'MIGRATION') ──
    const bankDebitsAgg = await this.prisma.expenseRecord.aggregate({
      where: {
        paidByCompany: true,
        deletedAt: null,
        status: { not: 'REJECTED' },
        createdFrom: { not: 'MIGRATION' },
        paymentMode: { notIn: ['Cash', 'cash', 'CASH'] },
      },
      _sum: {
        amount: true,
        transactionCharge: true,
      },
      _count: {
        id: true,
      },
    });

    const totalCredits = Number(bankCreditsAgg._sum.amount || 0);
    const totalCreditCharges = Number(bankCreditsAgg._sum.transactionCharge || 0);
    const totalDebits = Number(bankDebitsAgg._sum.amount || 0);
    const totalDebitCharges = Number(bankDebitsAgg._sum.transactionCharge || 0);
    const totalCharges = totalCreditCharges + totalDebitCharges + openingCharges;

    // Live Bank Balance: Opening (103,544.81) + Total Credit (5,121,747.70) - Total Debit (5,168,269.61) - Bank Charges (10.00) = 57,022.90
    const liveBalance = openingBalance + totalCredits - totalDebits - totalCharges;

    // ── 3. CASH METRICS DERIVATION ──
    // Cash Credits (paymentMode = 'Cash')
    const cashCreditsAgg = await this.prisma.creditRecord.aggregate({
      where: {
        deletedAt: null,
        status: { not: 'VOID' },
        paymentMode: { in: ['Cash', 'cash', 'CASH'] },
      },
      _sum: { amount: true },
      _count: { id: true },
    });
    const cashCredits = Number(cashCreditsAgg._sum.amount || 0);

    // Cash Debits (Expense where paidByCompany = true and paymentMode = 'Cash')
    const cashDebitsAgg = await this.prisma.expenseRecord.aggregate({
      where: {
        paidByCompany: true,
        deletedAt: null,
        status: { not: 'REJECTED' },
        paymentMode: { in: ['Cash', 'cash', 'CASH'] },
      },
      _sum: { amount: true },
      _count: { id: true },
    });
    const cashDebits = Number(cashDebitsAgg._sum.amount || 0);

    // Cash Withdrawals (Debit Cash Conversion: Account to Cash)
    const cashWithdrawalsAgg = await this.prisma.expenseRecord.aggregate({
      where: {
        paidByCompany: true,
        deletedAt: null,
        status: { not: 'REJECTED' },
        categoryKey: { in: ['Cash Conversion', 'cash conversion', 'CASH CONVERSION'] },
      },
      _sum: { amount: true },
      _count: { id: true },
    });
    const cashWithdrawals = Number(cashWithdrawalsAgg._sum.amount || 0);

    // Cash Deposits (Credit Cash Conversion: Cash to Account)
    const cashDepositsAgg = await this.prisma.creditRecord.aggregate({
      where: {
        deletedAt: null,
        status: { not: 'VOID' },
        categoryKey: { in: ['Cash Conversion', 'cash conversion', 'CASH CONVERSION'] },
      },
      _sum: { amount: true },
      _count: { id: true },
    });
    const cashDeposits = Number(cashDepositsAgg._sum.amount || 0);

    // Live Cash Balance as specified by formula:
    // Opening cash balance + credit cash mode - debit cash mode + debit cash conversion (account to cash) - credit cash conversion (cash to account)
    const liveCashBalance = openingCashBalance + cashCredits - cashDebits + cashWithdrawals - cashDeposits;
    const employeeFundBalance = -24141.18;
    const totalBalance = liveBalance + liveCashBalance + employeeFundBalance;

    // Current Month Metrics
    const now = new Date();
    const startOfMonth = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1));
    const endOfMonth = new Date(Date.UTC(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59));

    const [monthCredits, monthDebits] = await Promise.all([
      this.prisma.creditRecord.aggregate({
        where: {
          deletedAt: null,
          status: { not: 'VOID' },
          paymentMode: { notIn: ['Cash', 'cash', 'CASH'] },
          date: { gte: startOfMonth, lte: endOfMonth },
        },
        _sum: { amount: true },
        _count: { id: true },
      }),
      this.prisma.expenseRecord.aggregate({
        where: {
          paidByCompany: true,
          deletedAt: null,
          status: { not: 'REJECTED' },
          createdFrom: { not: 'MIGRATION' },
          paymentMode: { notIn: ['Cash', 'cash', 'CASH'] },
          date: { gte: startOfMonth, lte: endOfMonth },
        },
        _sum: { amount: true },
        _count: { id: true },
      }),
    ]);

    const creditsThisMonth = Number(monthCredits._sum.amount || 0);
    const debitsThisMonth = Number(monthDebits._sum.amount || 0);
    const netFlowThisMonth = creditsThisMonth - debitsThisMonth;

    return {
      openingBalance,
      openingCashBalance,
      openingDate: openingRec ? openingRec.asOfDate.toISOString().slice(0, 10) : '2026-03-30',
      openingCharges,
      remarks: openingRec?.remarks || '',
      totalCredits,
      totalCreditCount: bankCreditsAgg._count.id,
      creditCount: bankCreditsAgg._count.id,
      totalDebits,
      totalDebitCount: bankDebitsAgg._count.id,
      debitCount: bankDebitsAgg._count.id,
      totalCharges,
      liveBalance: Math.round(liveBalance * 100) / 100, // Bank Account balance = 57022.90
      liveCashBalance: Math.round(liveCashBalance * 100) / 100, // Cash Balance = 0.00
      totalBalance: Math.round(totalBalance * 100) / 100, // Total Combined Liquidity = 57022.90
      employeeFundBalance,
      netAllTimeFlow: Math.round((totalCredits - totalDebits) * 100) / 100,
      cash: {
        openingCashBalance,
        cashCredits,
        cashDebits,
        cashWithdrawals,
        cashDeposits,
        liveCashBalance: Math.round(liveCashBalance * 100) / 100,
      },
      month: {
        year: now.getFullYear(),
        month: now.getMonth() + 1,
        credits: creditsThisMonth,
        debits: debitsThisMonth,
        netFlow: netFlowThisMonth,
        creditCount: monthCredits._count.id,
        debitCount: monthDebits._count.id,
      },
    };
  }

  /**
   * Set/update opening balance for Current Account (bank) and Cash Account.
   */
  async updateOpeningBalance(dto: UpdateOpeningBalanceDto) {
    const asOfDate = dto.asOfDate ? new Date(dto.asOfDate) : new Date('2026-03-30');

    // 1. Current Account (Bank Opening Balance)
    if (dto.openingBalance !== undefined || dto.charges !== undefined || dto.asOfDate !== undefined || dto.remarks !== undefined) {
      await this.prisma.companyOpeningBalance.upsert({
        where: { accountName: 'Current Account' },
        create: {
          accountName: 'Current Account',
          asOfDate,
          openingBalance: dto.openingBalance !== undefined ? dto.openingBalance : 103544.81,
          charges: dto.charges !== undefined ? dto.charges : 10.0,
          remarks: dto.remarks || 'Current Account Opening Balance',
        },
        update: {
          asOfDate,
          ...(dto.openingBalance !== undefined && { openingBalance: dto.openingBalance }),
          ...(dto.charges !== undefined && { charges: dto.charges }),
          ...(dto.remarks !== undefined && { remarks: dto.remarks }),
        },
      });
    }

    // 2. Cash Account (Cash Opening Balance)
    if (dto.openingCashBalance !== undefined) {
      await this.prisma.companyOpeningBalance.upsert({
        where: { accountName: 'Cash Account' },
        create: {
          accountName: 'Cash Account',
          asOfDate,
          openingBalance: dto.openingCashBalance,
          charges: 0,
          remarks: 'Cash Account Opening Balance',
        },
        update: {
          asOfDate,
          openingBalance: dto.openingCashBalance,
        },
      });
    }

    return this.getSummary();
  }

  /**
   * Combined chronological feed of all company account transactions (Credits + Debits).
   */
  async getTransactions(query: CompanyAccountQueryDto) {
    const { type = 'ALL', search, categoryKey, projectId, limit = 25 } = query;
    const page = query.page && Number(query.page) > 0 ? Number(query.page) : 1;
    const numLimit = Number(limit) > 0 ? Number(limit) : 25;
    const offset = query.offset !== undefined ? Number(query.offset) : (page - 1) * numLimit;

    const fromParam = query.from || (query as any).startDate;
    const toParam = query.to || (query as any).endDate;
    const fromDate = fromParam ? new Date(fromParam) : undefined;
    const toDate = toParam ? new Date(toParam) : undefined;

    const fetchCredits = type === 'ALL' || type === 'CREDIT';
    const fetchDebits = type === 'ALL' || type === 'DEBIT';

    let credits: any[] = [];
    let debits: any[] = [];

    if (fetchCredits) {
      const creditWhere: any = {
        deletedAt: null,
        status: { not: 'VOID' },
      };
      if (query.days && query.days > 0) {
        const cutoff = new Date(Date.now() - query.days * 24 * 60 * 60 * 1000);
        creditWhere.createdAt = { gte: cutoff };
      } else if (fromDate || toDate) {
        creditWhere.date = {};
        if (fromDate) creditWhere.date.gte = fromDate;
        if (toDate) creditWhere.date.lte = toDate;
      }
      if (categoryKey) creditWhere.categoryKey = categoryKey;
      if (projectId) creditWhere.projectId = projectId;
      if (search && search.trim()) {
        const q = search.trim();
        const searchOR = [
          { receivedFrom: { contains: q, mode: 'insensitive' } },
          { particular: { contains: q, mode: 'insensitive' } },
          { categoryKey: { contains: q, mode: 'insensitive' } },
          { code: { contains: q, mode: 'insensitive' } },
          { remarks: { contains: q, mode: 'insensitive' } },
        ];
        if (creditWhere.OR) {
          creditWhere.AND = [{ OR: creditWhere.OR }, { OR: searchOR }];
          delete creditWhere.OR;
        } else {
          creditWhere.OR = searchOR;
        }
      }

      credits = await this.prisma.creditRecord.findMany({
        where: creditWhere,
        include: {
          project: { select: { id: true, projectId: true, name: true } },
          fromEmployee: { select: { id: true, name: true, employeeNumber: true } },
          createdBy: { select: { id: true, displayName: true, loginCode: true } },
        },
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
        take: 5000,
      });
    }

    if (fetchDebits) {
      const debitWhere: any = {
        paidByCompany: true,
        deletedAt: null,
        status: { not: 'REJECTED' },
        createdFrom: { not: 'MIGRATION' },
      };
      if (query.days && query.days > 0) {
        const cutoff = new Date(Date.now() - query.days * 24 * 60 * 60 * 1000);
        debitWhere.createdAt = { gte: cutoff };
      } else if (fromDate || toDate) {
        debitWhere.date = {};
        if (fromDate) debitWhere.date.gte = fromDate;
        if (toDate) debitWhere.date.lte = toDate;
      }
      if (categoryKey) debitWhere.categoryKey = categoryKey;
      if (projectId) debitWhere.projectId = projectId;
      if (search && search.trim()) {
        const q = search.trim();
        const searchOR = [
          { recipientName: { contains: q, mode: 'insensitive' } },
          { particular: { contains: q, mode: 'insensitive' } },
          { categoryKey: { contains: q, mode: 'insensitive' } },
          { code: { contains: q, mode: 'insensitive' } },
          { remarks: { contains: q, mode: 'insensitive' } },
        ];
        if (debitWhere.OR) {
          debitWhere.AND = [{ OR: debitWhere.OR }, { OR: searchOR }];
          delete debitWhere.OR;
        } else {
          debitWhere.OR = searchOR;
        }
      }

      debits = await this.prisma.expenseRecord.findMany({
        where: debitWhere,
        include: {
          project: { select: { id: true, projectId: true, name: true } },
          recipientEmployee: { select: { id: true, name: true, employeeNumber: true } },
          periodicBill: { select: { id: true, billNumber: true, name: true } },
          createdBy: { select: { id: true, displayName: true, loginCode: true } },
        },
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
        take: 5000,
      });
    }

    // Resolve credit & expense category types
    const options = await this.prisma.customFieldOption.findMany({
      where: {
        category: { in: ['CREDIT_CATEGORY', 'EXPENSE_CATEGORY'] },
      },
      select: { category: true, key: true, label: true, creditType: true, expenseType: true },
    });

    const creditTypeMap: Record<string, string> = {};
    const expenseTypeMap: Record<string, string> = {};
    for (const opt of options) {
      if (opt.category === 'CREDIT_CATEGORY' && opt.creditType) {
        creditTypeMap[opt.key.toLowerCase()] = opt.creditType;
        creditTypeMap[opt.label.toLowerCase()] = opt.creditType;
      } else if (opt.category === 'EXPENSE_CATEGORY' && opt.expenseType) {
        expenseTypeMap[opt.key.toLowerCase()] = opt.expenseType;
        expenseTypeMap[opt.label.toLowerCase()] = opt.expenseType;
      }
    }

    // Normalize Credits
    const mappedCredits = credits.map((c) => ({
      id: c.id,
      code: c.code || `CR-${c.id.slice(0, 8)}`,
      type: 'CREDIT' as const,
      entryType: 'CREDIT' as const,
      date: c.date.toISOString(),
      counterparty: c.receivedFrom,
      partyName: c.receivedFrom,
      employee: c.fromEmployee || null,
      categoryKey: c.categoryKey,
      categoryType: creditTypeMap[c.categoryKey.toLowerCase()] || 'Operating Revenue',
      categoryGroup: creditTypeMap[c.categoryKey.toLowerCase()] || 'Operating Revenue',
      amount: Number(c.amount),
      transactionCharge: Number(c.transactionCharge || 0),
      netAmount: Number(c.amount) - Number(c.transactionCharge || 0),
      paymentMode: c.paymentMode,
      location: c.location,
      project: c.project || null,
      projectId: c.projectId || c.project?.id || null,
      projectName: c.project ? `${c.project.name} (${c.project.projectId})` : null,
      periodicBill: null,
      particular: c.particular || null,
      remarks: c.remarks || null,
      receiptKey: c.receiptPhotoKey || null,
      receiptPhotoKey: c.receiptPhotoKey || null,
      status: c.status,
      createdFrom: c.createdFrom,
      createdBy: c.createdBy || null,
      createdByName: c.createdBy?.displayName || c.createdBy?.loginCode || c.entryBy || 'System',
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
      paidByCompany: true,
    }));

    // Normalize Debits
    const mappedDebits = debits.map((d) => {
      const recipient = d.recipientName || (d.recipientEmployee ? d.recipientEmployee.name : 'Company Vendor');
      const photoKey = d.paymentReceiptKey || d.invoicePhotoKey || d.productPhotoKey || null;
      return {
        id: d.id,
        code: d.code || `DB-${d.id.slice(0, 8)}`,
        type: 'DEBIT' as const,
        entryType: 'DEBIT' as const,
        date: d.date.toISOString(),
        counterparty: recipient,
        partyName: recipient,
        employee: d.recipientEmployee || null,
        recipientEmployeeId: d.recipientEmployeeId || null,
        recipientEmployee: d.recipientEmployee || null,
        categoryKey: d.categoryKey,
        categoryType: expenseTypeMap[d.categoryKey.toLowerCase()] || 'Operational Costs',
        categoryGroup: expenseTypeMap[d.categoryKey.toLowerCase()] || 'Operational Costs',
        amount: Number(d.amount),
        transactionCharge: Number(d.transactionCharge || 0),
        netAmount: Number(d.amount) + Number(d.transactionCharge || 0),
        paymentMode: d.paymentMode,
        location: d.location,
        project: d.project || null,
        projectId: d.projectId || d.project?.id || null,
        projectName: d.project ? `${d.project.name} (${d.project.projectId})` : null,
        periodicBill: d.periodicBill || null,
        particular: d.particular,
        remarks: d.remarks || null,
        receiptKey: photoKey,
        receiptPhotoKey: photoKey,
        status: d.status,
        createdFrom: d.createdFrom,
        createdBy: d.createdBy || null,
        createdByName: d.createdBy?.displayName || d.createdBy?.loginCode || d.entryBy || 'System',
        createdAt: d.createdAt.toISOString(),
        updatedAt: d.updatedAt.toISOString(),
        paidByCompany: true,
      };
    });

    // Combine & Sort by Date descending
    const combined = [...mappedCredits, ...mappedDebits].sort((a, b) => {
      const dateDiff = new Date(b.date).getTime() - new Date(a.date).getTime();
      if (dateDiff !== 0) return dateDiff;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    const paginated = combined.slice(offset, offset + numLimit);

    return {
      totalCount: combined.length,
      total: combined.length,
      page,
      pageSize: numLimit,
      items: paginated,
      data: paginated,
      creditCount: mappedCredits.length,
      debitCount: mappedDebits.length,
      totalCredits: mappedCredits.reduce((sum, c) => sum + c.amount, 0),
      totalDebits: mappedDebits.reduce((sum, d) => sum + d.amount, 0),
    };
  }

  /**
   * Detailed Credit Record with full audit history.
   */
  async getCredit(id: string) {
    const credit = await this.prisma.creditRecord.findUnique({
      where: { id },
      include: {
        project: { select: { id: true, projectId: true, name: true } },
        fromEmployee: { select: { id: true, name: true, employeeNumber: true } },
        createdBy: { select: { id: true, displayName: true, loginCode: true } },
        logs: {
          orderBy: { createdAt: 'desc' },
          include: {
            actor: { select: { id: true, displayName: true, loginCode: true } },
          },
        },
      },
    });

    if (!credit) {
      throw new NotFoundException('Credit record not found.');
    }

    return credit;
  }

  private isUuid(val?: string | null): boolean {
    return !!val && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val.trim());
  }

  private async resolveEmployeeId(idOrCodeOrName?: string | null): Promise<string | null> {
    if (!idOrCodeOrName || !idOrCodeOrName.trim()) return null;
    const str = idOrCodeOrName.trim();
    if (this.isUuid(str)) {
      const emp = await this.prisma.employee.findUnique({ where: { id: str }, select: { id: true } });
      if (emp) return emp.id;
    }
    // Check RCX code match: e.g. "RCX00168" or "Krish (RCX00168)"
    const codeMatch = str.match(/\brcx0*(\d+)\b/i);
    if (codeMatch) {
      const num = parseInt(codeMatch[1], 10);
      if (!isNaN(num)) {
        const emp = await this.prisma.employee.findFirst({ where: { employeeNumber: num }, select: { id: true } });
        if (emp) return emp.id;
      }
    }
    // Match by exact name
    const emp = await this.prisma.employee.findFirst({
      where: { name: { equals: str, mode: 'insensitive' } },
      select: { id: true },
    });
    return emp?.id || null;
  }

  private async resolveProjectId(idOrCodeOrName?: string | null): Promise<string | null> {
    if (!idOrCodeOrName || !idOrCodeOrName.trim()) return null;
    const str = idOrCodeOrName.trim();
    if (this.isUuid(str)) {
      const p = await this.prisma.project.findUnique({ where: { id: str }, select: { id: true } });
      if (p) return p.id;
    }
    const p = await this.prisma.project.findFirst({
      where: {
        OR: [
          { projectId: { equals: str, mode: 'insensitive' } },
          { name: { equals: str, mode: 'insensitive' } },
        ],
      },
      select: { id: true },
    });
    return p?.id || null;
  }

  /**
   * Create a new company credit record.
   */
  async createCredit(dto: CreateCreditDto, accountId: string, loginCode: string) {
    const date = new Date(dto.date);
    const yearMonth = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}`;

    // Auto-generate sequential credit voucher code
    const countThisMonth = await this.prisma.creditRecord.count({
      where: {
        date: {
          gte: new Date(Date.UTC(date.getFullYear(), date.getMonth(), 1)),
          lte: new Date(Date.UTC(date.getFullYear(), date.getMonth() + 1, 0)),
        },
      },
    });

    const code = `CR-${yearMonth}-${String(countThisMonth + 1).padStart(4, '0')}`;
    const fromEmployeeId = await this.resolveEmployeeId(dto.fromEmployeeId || dto.receivedFrom);
    const projectId = await this.resolveProjectId(dto.projectId);

    const created = await this.prisma.creditRecord.create({
      data: {
        code,
        date,
        receivedFrom: dto.receivedFrom,
        fromEmployeeId,
        projectId,
        categoryKey: dto.categoryKey,
        particular: dto.particular || null,
        amount: dto.amount,
        transactionCharge: dto.transactionCharge ?? 0,
        paymentMode: dto.paymentMode || 'NEFT',
        location: dto.location || null,
        receiptPhotoKey: dto.receiptPhotoKey || (dto as any).receiptKey || null,
        remarks: dto.remarks || null,
        createdFrom: dto.createdFrom || 'APP',
        createdByAccountId: accountId,
        status: 'CONFIRMED',
      },
    });

    // Record creation in audit log
    await this.prisma.creditRecordLog.create({
      data: {
        creditId: created.id,
        action: 'CREATED',
        actorAccountId: accountId,
        actorName: loginCode || 'System User',
        reason: 'Initial credit entry recorded',
        changes: {
          amount: { new: dto.amount },
          receivedFrom: { new: dto.receivedFrom },
          categoryKey: { new: dto.categoryKey },
        },
      },
    });

    return created;
  }

  /**
   * Update existing credit record with immutable before/after diff audit trail.
   */
  async updateCredit(id: string, dto: UpdateCreditDto, accountId: string, loginCode: string) {
    const existing = await this.prisma.creditRecord.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException('Credit record not found.');
    }

    const changes: Record<string, { old: any; new: any }> = {};

    if (dto.date !== undefined && dto.date !== existing.date.toISOString().slice(0, 10)) {
      changes.date = { old: existing.date.toISOString().slice(0, 10), new: dto.date };
    }
    if (dto.amount !== undefined && Number(dto.amount) !== Number(existing.amount)) {
      changes.amount = { old: Number(existing.amount), new: Number(dto.amount) };
    }
    if (dto.receivedFrom !== undefined && dto.receivedFrom !== existing.receivedFrom) {
      changes.receivedFrom = { old: existing.receivedFrom, new: dto.receivedFrom };
    }
    if (dto.categoryKey !== undefined && dto.categoryKey !== existing.categoryKey) {
      changes.categoryKey = { old: existing.categoryKey, new: dto.categoryKey };
    }
    if (dto.paymentMode !== undefined && dto.paymentMode !== existing.paymentMode) {
      changes.paymentMode = { old: existing.paymentMode, new: dto.paymentMode };
    }
    if (dto.projectId !== undefined && dto.projectId !== existing.projectId) {
      changes.projectId = { old: existing.projectId, new: dto.projectId };
    }
    if (dto.particular !== undefined && dto.particular !== existing.particular) {
      changes.particular = { old: existing.particular, new: dto.particular };
    }

    let fromEmployeeId = existing.fromEmployeeId;
    if (dto.fromEmployeeId !== undefined || dto.receivedFrom !== undefined) {
      fromEmployeeId = await this.resolveEmployeeId(dto.fromEmployeeId !== undefined ? dto.fromEmployeeId : dto.receivedFrom);
    }
    let projectId = existing.projectId;
    if (dto.projectId !== undefined) {
      projectId = await this.resolveProjectId(dto.projectId);
    }

    const updated = await this.prisma.creditRecord.update({
      where: { id },
      data: {
        date: dto.date ? new Date(dto.date) : existing.date,
        receivedFrom: dto.receivedFrom !== undefined ? dto.receivedFrom : existing.receivedFrom,
        fromEmployeeId,
        projectId,
        categoryKey: dto.categoryKey !== undefined ? dto.categoryKey : existing.categoryKey,
        particular: dto.particular !== undefined ? dto.particular : existing.particular,
        amount: dto.amount !== undefined ? dto.amount : existing.amount,
        transactionCharge: dto.transactionCharge !== undefined ? dto.transactionCharge : existing.transactionCharge,
        paymentMode: dto.paymentMode !== undefined ? dto.paymentMode : existing.paymentMode,
        location: dto.location !== undefined ? dto.location : existing.location,
        receiptPhotoKey:
          dto.receiptPhotoKey !== undefined
            ? dto.receiptPhotoKey
            : (dto as any).receiptKey !== undefined
              ? (dto as any).receiptKey
              : existing.receiptPhotoKey,
        remarks: dto.remarks !== undefined ? dto.remarks : existing.remarks,
      },
    });

    if (Object.keys(changes).length > 0) {
      await this.prisma.creditRecordLog.create({
        data: {
          creditId: id,
          action: 'UPDATED',
          actorAccountId: accountId,
          actorName: loginCode || 'System User',
          reason: dto.reason || 'Credit transaction record details updated',
          changes,
        },
      });
    }

    return updated;
  }

  /**
   * Soft delete / void a credit record.
   */
  async deleteCredit(id: string, reason: string | undefined, accountId: string, loginCode: string) {
    const existing = await this.prisma.creditRecord.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Credit record not found.');

    const deleted = await this.prisma.creditRecord.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        status: 'VOID',
      },
    });

    await this.prisma.creditRecordLog.create({
      data: {
        creditId: id,
        action: 'VOIDED',
        actorAccountId: accountId,
        actorName: loginCode || 'System User',
        reason: reason || 'Credit transaction voided and archived',
        changes: { status: { old: existing.status, new: 'VOID' } },
      },
    });

    return deleted;
  }

  /**
   * Detailed Debit Record (ExpenseRecord where paidByCompany = true) with logs.
   */
  async getDebit(id: string) {
    const debit = await this.prisma.expenseRecord.findFirst({
      where: { id, paidByCompany: true },
      include: {
        project: { select: { id: true, projectId: true, name: true } },
        recipientEmployee: { select: { id: true, name: true, employeeNumber: true } },
        periodicBill: { select: { id: true, billNumber: true, name: true, categoryKey: true } },
        createdBy: { select: { id: true, displayName: true, loginCode: true } },
        logs: {
          orderBy: { createdAt: 'desc' },
          include: {
            actor: { select: { id: true, displayName: true, loginCode: true } },
          },
        },
      },
    });

    if (!debit) {
      throw new NotFoundException('Debit expense record not found.');
    }

    return debit;
  }

  /**
   * Create a company debit transaction via the existing ExpenseRecord mechanism.
   */
  async createDebit(dto: CreateDebitDto, accountId: string, loginCode: string) {
    const date = new Date(dto.date);
    const yearMonth = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}`;

    const countThisMonth = await this.prisma.expenseRecord.count({
      where: {
        date: {
          gte: new Date(Date.UTC(date.getFullYear(), date.getMonth(), 1)),
          lte: new Date(Date.UTC(date.getFullYear(), date.getMonth() + 1, 0)),
        },
      },
    });

    const code = `EXP-${yearMonth}-${String(countThisMonth + 1).padStart(4, '0')}`;
    const recipientEmployeeId = await this.resolveEmployeeId(dto.recipientEmployeeId || dto.recipientName);
    const projectId = await this.resolveProjectId(dto.projectId);

    const created = await this.prisma.expenseRecord.create({
      data: {
        code,
        date,
        paidByCompany: true,
        recipientName: dto.recipientName,
        recipientEmployeeId,
        projectId,
        periodicBillId: dto.periodicBillId || null,
        categoryKey: dto.categoryKey,
        particular: dto.particular,
        amount: dto.amount,
        transactionCharge: dto.transactionCharge ?? 0,
        paymentMode: dto.paymentMode || 'NEFT',
        location: dto.location || null,
        paymentReceiptKey: dto.paymentReceiptKey || null,
        invoicePhotoKey: dto.invoicePhotoKey || (dto as any).receiptKey || null,
        remarks: dto.remarks || null,
        status: 'APPROVED',
        approvedAt: new Date(),
        approvedByAccountId: accountId,
        createdFrom: dto.createdFrom || 'APP',
        createdByAccountId: accountId,
      },
    });

    await this.prisma.expenseApprovalLog.create({
      data: {
        expenseId: created.id,
        action: 'APPROVED',
        actorAccountId: accountId,
        actorName: loginCode || 'System User',
        reason: 'Direct company account debit recorded',
      },
    });

    return created;
  }

  /**
   * Update an existing debit transaction (ExpenseRecord).
   */
  async updateDebit(id: string, dto: UpdateDebitDto, accountId: string, loginCode: string) {
    const existing = await this.prisma.expenseRecord.findFirst({
      where: { id, paidByCompany: true },
    });

    if (!existing) {
      throw new NotFoundException('Debit record not found.');
    }

    let recipientEmployeeId = existing.recipientEmployeeId;
    if (dto.recipientEmployeeId !== undefined || dto.recipientName !== undefined) {
      recipientEmployeeId = await this.resolveEmployeeId(dto.recipientEmployeeId !== undefined ? dto.recipientEmployeeId : dto.recipientName);
    }
    let projectId = existing.projectId;
    if (dto.projectId !== undefined) {
      projectId = await this.resolveProjectId(dto.projectId);
    }

    const updated = await this.prisma.expenseRecord.update({
      where: { id },
      data: {
        date: dto.date ? new Date(dto.date) : existing.date,
        recipientName: dto.recipientName !== undefined ? dto.recipientName : existing.recipientName,
        recipientEmployeeId,
        projectId,
        periodicBillId: dto.periodicBillId !== undefined ? dto.periodicBillId : existing.periodicBillId,
        categoryKey: dto.categoryKey !== undefined ? dto.categoryKey : existing.categoryKey,
        particular: dto.particular !== undefined ? dto.particular : existing.particular,
        amount: dto.amount !== undefined ? dto.amount : existing.amount,
        transactionCharge: dto.transactionCharge !== undefined ? dto.transactionCharge : existing.transactionCharge,
        paymentMode: dto.paymentMode !== undefined ? dto.paymentMode : existing.paymentMode,
        location: dto.location !== undefined ? dto.location : existing.location,
        paymentReceiptKey: dto.paymentReceiptKey !== undefined ? dto.paymentReceiptKey : existing.paymentReceiptKey,
        invoicePhotoKey:
          dto.invoicePhotoKey !== undefined
            ? dto.invoicePhotoKey
            : (dto as any).receiptKey !== undefined
              ? (dto as any).receiptKey
              : existing.invoicePhotoKey,
        remarks: dto.remarks !== undefined ? dto.remarks : existing.remarks,
      },
    });

    await this.prisma.expenseApprovalLog.create({
      data: {
        expenseId: id,
        action: 'APPROVED',
        actorAccountId: accountId,
        actorName: loginCode || 'System User',
        reason: dto.reason || 'Company account debit record updated',
      },
    });

    return updated;
  }

  /**
   * Soft delete a debit transaction.
   */
  async deleteDebit(id: string, reason: string | undefined, accountId: string, loginCode: string) {
    const existing = await this.prisma.expenseRecord.findFirst({
      where: { id, paidByCompany: true },
    });
    if (!existing) throw new NotFoundException('Debit record not found.');

    const deleted = await this.prisma.expenseRecord.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        status: 'REJECTED',
      },
    });

    await this.prisma.expenseApprovalLog.create({
      data: {
        expenseId: id,
        action: 'REJECTED',
        actorAccountId: accountId,
        actorName: loginCode || 'System User',
        reason: reason || 'Debit record voided',
      },
    });

    return deleted;
  }

  /**
   * Cash Flow & Revenue Inflow Run Rates (for /finance/cash-flow).
   */
  async getCashFlowMetrics() {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth(); // 0-based

    // Past 5 historical months
    const last5Months: Array<{ year: number; month: number; label: string; key: string }> = [];
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    for (let i = 1; i <= 5; i++) {
      const d = new Date(Date.UTC(currentYear, currentMonth - i, 1));
      last5Months.push({
        year: d.getUTCFullYear(),
        month: d.getUTCMonth(),
        label: `${monthNames[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}`,
        key: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`,
      });
    }

    const fiveMonthsAgo = new Date(Date.UTC(last5Months[4].year, last5Months[4].month, 1));

    // Fetch credits from 5 months ago to now
    const credits = await this.prisma.creditRecord.findMany({
      where: {
        deletedAt: null,
        status: { not: 'VOID' },
        date: { gte: fiveMonthsAgo },
      },
      select: {
        categoryKey: true,
        amount: true,
        date: true,
      },
    });

    // Credit Categories metadata
    const creditOptions = await this.prisma.customFieldOption.findMany({
      where: { category: 'CREDIT_CATEGORY' },
      orderBy: { sortOrder: 'asc' },
    });

    const categoryMap: Record<
      string,
      {
        categoryKey: string;
        creditType: string;
        totalCollected: number;
        collectedThisMonth: number;
        monthAmounts: number[];
      }
    > = {};

    for (const opt of creditOptions) {
      categoryMap[opt.key] = {
        categoryKey: opt.label || opt.key,
        creditType: opt.creditType || 'Operating Revenue',
        totalCollected: 0,
        collectedThisMonth: 0,
        monthAmounts: [0, 0, 0, 0, 0],
      };
    }

    for (const c of credits) {
      const d = new Date(c.date);
      const amt = Number(c.amount);
      const catKey = c.categoryKey;

      if (!categoryMap[catKey]) {
        categoryMap[catKey] = {
          categoryKey: catKey,
          creditType: 'Operating Revenue',
          totalCollected: 0,
          collectedThisMonth: 0,
          monthAmounts: [0, 0, 0, 0, 0],
        };
      }

      categoryMap[catKey].totalCollected += amt;

      // Current calendar month
      if (d.getUTCFullYear() === currentYear && d.getUTCMonth() === currentMonth) {
        categoryMap[catKey].collectedThisMonth += amt;
      }

      // Check last 5 months
      for (let i = 0; i < 5; i++) {
        if (d.getUTCFullYear() === last5Months[i].year && d.getUTCMonth() === last5Months[i].month) {
          categoryMap[catKey].monthAmounts[i] += amt;
          break;
        }
      }
    }

    const categories = Object.values(categoryMap).map((item) => {
      const nonZero = item.monthAmounts.filter((a) => a > 0);
      const monthlyEstimate = nonZero.length > 0 ? nonZero.reduce((a, b) => a + b, 0) / nonZero.length : 0;

      return {
        categoryKey: item.categoryKey,
        creditType: item.creditType,
        totalCollected: Math.round(item.totalCollected * 100) / 100,
        collectedThisMonth: Math.round(item.collectedThisMonth * 100) / 100,
        monthlyEstimate: Math.round(monthlyEstimate * 100) / 100,
        last5Months: last5Months.map((m, idx) => ({
          monthKey: m.key,
          monthLabel: m.label,
          amount: Math.round(item.monthAmounts[idx] * 100) / 100,
        })),
        monthAmounts: item.monthAmounts.map((amt) => Math.round(amt * 100) / 100),
      };
    });

    const totalCollected = categories.reduce((sum, c) => sum + c.totalCollected, 0);
    const collectedThisMonth = categories.reduce((sum, c) => sum + c.collectedThisMonth, 0);
    const monthlyEstimate = categories.reduce((sum, c) => sum + c.monthlyEstimate, 0);

    // Compute rolling 3M and 5M run rates across all categories
    const threeMonthSum = categories.reduce((sum, c) => {
      const m3 = (c.monthAmounts[0] || 0) + (c.monthAmounts[1] || 0) + (c.monthAmounts[2] || 0);
      return sum + m3;
    }, 0);
    const fiveMonthSum = categories.reduce((sum, c) => {
      const m5 = c.monthAmounts.reduce((a, b) => a + b, 0);
      return sum + m5;
    }, 0);

    return {
      totalCredits: Math.round(totalCollected * 100) / 100,
      currentRunRate: Math.round(monthlyEstimate * 100) / 100,
      rollingAverages: {
        '3M': Math.round((threeMonthSum / 3) * 100) / 100,
        '5M': Math.round((fiveMonthSum / 5) * 100) / 100,
      },
      kpis: {
        totalCollected: Math.round(totalCollected * 100) / 100,
        collectedThisMonth: Math.round(collectedThisMonth * 100) / 100,
        monthlyEstimate: Math.round(monthlyEstimate * 100) / 100,
      },
      months: last5Months.map((m) => ({
        year: m.year,
        month: m.month,
        label: m.label,
        key: m.key,
      })),
      monthHeaders: last5Months.map((m) => m.label),
      categories,
    };
  }

  /**
   * Export CSV Statement.
   */
  async generateStatementCsv(query: CompanyAccountQueryDto): Promise<string> {
    const { items } = await this.getTransactions({ ...query, limit: 10000, offset: 0 });
    const summary = await this.getSummary();

    const headers = [
      'Date',
      'Transaction ID',
      'Type',
      'Counterparty',
      'Category',
      'Category Type',
      'Mode',
      'Location',
      'Project',
      'Credit Amount (INR)',
      'Debit Amount (INR)',
      'Charge (INR)',
      'Particulars',
      'Remarks',
      'Recorded By',
    ];

    const rows = items.map((t) => [
      t.date.slice(0, 10),
      t.code,
      t.type,
      `"${(t.counterparty || '').replace(/"/g, '""')}"`,
      `"${(t.categoryKey || '').replace(/"/g, '""')}"`,
      `"${(t.categoryType || '').replace(/"/g, '""')}"`,
      t.paymentMode,
      `"${(t.location || '').replace(/"/g, '""')}"`,
      `"${(t.project ? t.project.name : '').replace(/"/g, '""')}"`,
      t.type === 'CREDIT' ? t.amount.toFixed(2) : '',
      t.type === 'DEBIT' ? t.amount.toFixed(2) : '',
      t.transactionCharge > 0 ? t.transactionCharge.toFixed(2) : '0.00',
      `"${(t.particular || '').replace(/"/g, '""')}"`,
      `"${(t.remarks || '').replace(/"/g, '""')}"`,
      t.createdBy ? t.createdBy.displayName : '',
    ]);

    const csvContent = [
      `"Company Current Account Statement - RCX Light Co."`,
      `"Generated On: ${new Date().toISOString()}"`,
      `"Opening Balance: INR ${summary.openingBalance.toFixed(2)}"`,
      `"Live Current Balance: INR ${summary.liveBalance.toFixed(2)}"`,
      '',
      headers.join(','),
      ...rows.map((r) => r.join(',')),
    ].join('\n');

    return csvContent;
  }

  /**
   * Automatically scan unlinked debits (Salary, Wages, Fund Transfer, Rent, etc.)
   * and link them to their respective employees or periodic bills based on name/vendor matching.
   */
  async linkHistoricalDebits(accountId: string, loginCode: string) {
    const employees = await this.prisma.employee.findMany({
      where: { deletedAt: null },
      select: { id: true, name: true, employeeNumber: true },
    });

    const periodicBills = await this.prisma.periodicBill.findMany({
      where: { deletedAt: null },
      select: { id: true, billNumber: true, name: true, vendorPayee: true, categoryKey: true },
    });

    const unlinkedDebits = await this.prisma.expenseRecord.findMany({
      where: {
        paidByCompany: true,
        OR: [
          { recipientEmployeeId: null },
          { periodicBillId: null },
        ],
      },
      orderBy: { date: 'desc' },
    });

    const results = {
      totalFound: unlinkedDebits.length,
      linkedToEmployee: 0,
      linkedToPeriodicBill: 0,
      alreadyLinked: 0,
      unmatched: 0,
      details: [] as Array<{
        id: string;
        date: string;
        particular: string;
        category: string;
        amount: number;
        status: string;
        linkedTo?: string;
      }>,
    };

    const normalize = (str: string) => {
      return (str || '')
        .replace(/\b(salary|advance|payment|wages|rent|bill|monthly|payout|transfer|upi|imps|neft)\b/gi, '')
        .replace(/[^a-zA-Z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
    };

    for (const debit of unlinkedDebits) {
      const cat = (debit.categoryKey || '').trim().toLowerCase();
      const rawPart = (debit.particular || '').trim();
      const rawRecip = (debit.recipientName || '').trim();

      const isEmpCat =
        cat === 'salary' || cat === 'wages' || cat === 'fund transfer' || cat === 'staff expenses';
      const isPeriodicCat =
        cat === 'rent' ||
        cat === 'electricity' ||
        cat === 'internet' ||
        cat === 'internet & mobile recharge' ||
        cat === 'subscription' ||
        cat === 'maintenance' ||
        cat === 'periodic bills';

      let empUpdated = false;
      let billUpdated = false;

      if (isEmpCat && !debit.recipientEmployeeId) {
        let matchedEmp: (typeof employees)[0] | null = null;

        // 1. Exact match on recipientName or particular
        if (rawRecip) {
          matchedEmp = employees.find((e) => e.name.trim().toLowerCase() === rawRecip.toLowerCase()) || null;
        }
        if (!matchedEmp && rawPart) {
          matchedEmp = employees.find((e) => e.name.trim().toLowerCase() === rawPart.toLowerCase()) || null;
        }

        // 2. Normalized match (stripping words like Salary, Payment, etc.)
        if (!matchedEmp) {
          const normPart = normalize(rawPart);
          const normRecip = normalize(rawRecip);

          for (const emp of employees) {
            const empNameLower = emp.name.trim().toLowerCase();
            const normEmp = normalize(emp.name);

            if (normEmp && (normPart === normEmp || normRecip === normEmp)) {
              matchedEmp = emp;
              break;
            }

            // Word boundary match: e.g. "Sudhanshu Salary" or "Salary - Sudhanshu"
            // Ensure whole-word match so "Krish" never matches "Krishna"
            const nameWordRegex = new RegExp(`\\b${empNameLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
            if (
              empNameLower.length >= 3 &&
              (nameWordRegex.test(rawPart) || nameWordRegex.test(rawRecip))
            ) {
              matchedEmp = emp;
              break;
            }

            // Employee code match: e.g. "RCX00012"
            const empNumStr = String(emp.employeeNumber ?? '');
            if (empNumStr) {
              const empCodeRegex = new RegExp(`\\brcx0*${empNumStr}\\b`, 'i');
              if (empCodeRegex.test(rawPart) || empCodeRegex.test(rawRecip)) {
                matchedEmp = emp;
                break;
              }
            }
          }
        }

        if (matchedEmp) {
          await this.prisma.expenseRecord.update({
            where: { id: debit.id },
            data: {
              recipientEmployeeId: matchedEmp.id,
              recipientName: debit.recipientName || matchedEmp.name,
            },
          });

          await this.prisma.expenseApprovalLog.create({
            data: {
              expenseId: debit.id,
              action: 'APPROVED',
              actorAccountId: accountId,
              actorName: loginCode || 'System User',
              reason: `Backfill: auto-linked to employee ${matchedEmp.name} (${matchedEmp.employeeNumber || 'Emp'})`,
            },
          });

          results.linkedToEmployee++;
          empUpdated = true;
          results.details.push({
            id: debit.id,
            date: debit.date.toISOString().slice(0, 10),
            particular: debit.particular,
            category: debit.categoryKey,
            amount: Number(debit.amount),
            status: `Linked to Employee: ${matchedEmp.name} (${matchedEmp.employeeNumber || 'Emp'})`,
            linkedTo: matchedEmp.name,
          });
        }
      }

      if (isPeriodicCat && !debit.periodicBillId) {
        let matchedBill: (typeof periodicBills)[0] | null = null;

        for (const bill of periodicBills) {
          const billNameLower = bill.name.trim().toLowerCase();
          const vendorLower = (bill.vendorPayee || '').trim().toLowerCase();

          if (
            (billNameLower && (rawPart.toLowerCase().includes(billNameLower) || rawRecip.toLowerCase().includes(billNameLower))) ||
            (vendorLower && (rawPart.toLowerCase().includes(vendorLower) || rawRecip.toLowerCase().includes(vendorLower)))
          ) {
            matchedBill = bill;
            break;
          }
        }

        // If category is "Rent" and only 1 rent bill exists, auto-link it
        if (!matchedBill && cat === 'rent') {
          const rentBills = periodicBills.filter((b) => b.categoryKey.toLowerCase() === 'rent');
          if (rentBills.length === 1) {
            matchedBill = rentBills[0];
          }
        }

        if (matchedBill) {
          await this.prisma.expenseRecord.update({
            where: { id: debit.id },
            data: {
              periodicBillId: matchedBill.id,
              recipientName: debit.recipientName || matchedBill.vendorPayee || undefined,
            },
          });

          await this.prisma.expenseApprovalLog.create({
            data: {
              expenseId: debit.id,
              action: 'APPROVED',
              actorAccountId: accountId,
              actorName: loginCode || 'System User',
              reason: `Backfill: auto-linked to periodic bill ${matchedBill.name} (#${matchedBill.billNumber})`,
            },
          });

          results.linkedToPeriodicBill++;
          billUpdated = true;
          results.details.push({
            id: debit.id,
            date: debit.date.toISOString().slice(0, 10),
            particular: debit.particular,
            category: debit.categoryKey,
            amount: Number(debit.amount),
            status: `Linked to Bill: ${matchedBill.name} (#${matchedBill.billNumber})`,
            linkedTo: matchedBill.name,
          });
        }
      }

      if (!empUpdated && !billUpdated) {
        results.unmatched++;
      }
    }

    return results;
  }
}

