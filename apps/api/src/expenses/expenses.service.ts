import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { createWriteStream, existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { basename, extname, join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateExpenseDto } from './dto/create-expense.dto.js';
import { UpdateExpenseDto } from './dto/update-expense.dto.js';
import { BulkReviewDto, ReviewAction, ReviewExpenseDto } from './dto/review-expense.dto.js';
import { ListExpensesQueryDto } from './dto/list-expenses-query.dto.js';

export interface AuthContextUser {
  accountId: string;
  loginCode: string;
  displayName: string;
  employeeId: string | null;
  roles: string[];
  permissions: string[];
}

/**
 * Calculates late submission penalty:
 * 25 * (calendar days between expense date and submission date - 2)
 * Applies only when older than 2 days.
 */
function calculateSubmissionPenalty(expenseDate: Date, submissionDate: Date = new Date()): number {
  const d1 = new Date(expenseDate);
  const d2 = new Date(submissionDate);
  const utc1 = Date.UTC(d1.getFullYear(), d1.getMonth(), d1.getDate());
  const utc2 = Date.UTC(d2.getFullYear(), d2.getMonth(), d2.getDate());
  const diffDays = Math.floor((utc2 - utc1) / (1000 * 60 * 60 * 24));
  if (diffDays > 2) {
    return (diffDays - 2) * 25;
  }
  return 0;
}

/**
 * Calculates penalty when fixing a MARKED expense:
 * User is supposed to fix within 1 day. If fixed after > 1 day, penalty adds 25 per extra day.
 */
function calculateMarkedLatePenalty(markedAt: Date, resubmissionDate: Date = new Date()): number {
  const d1 = new Date(markedAt);
  const d2 = new Date(resubmissionDate);
  const utc1 = Date.UTC(d1.getFullYear(), d1.getMonth(), d1.getDate());
  const utc2 = Date.UTC(d2.getFullYear(), d2.getMonth(), d2.getDate());
  const diffDays = Math.floor((utc2 - utc1) / (1000 * 60 * 60 * 24));
  if (diffDays > 1) {
    return (diffDays - 1) * 25;
  }
  return 0;
}

@Injectable()
export class ExpensesService {
  private readonly logger = new Logger(ExpensesService.name);
  private readonly uploadDir: string;

  constructor(private readonly prisma: PrismaService) {
    const baseUpload =
      process.env.EXPENSE_UPLOAD_DIR ||
      process.env.EMPLOYEE_UPLOAD_DIR ||
      resolve(process.cwd(), 'uploads');
    this.uploadDir = baseUpload.endsWith('expenses')
      ? baseUpload
      : join(baseUpload, 'expenses');
    void mkdir(this.uploadDir, { recursive: true }).catch(() => {
      /* ignore */
    });
  }

  async list(query: ListExpensesQueryDto, user: AuthContextUser) {
    const {
      search,
      status,
      categoryKey,
      projectId,
      paidByEmployeeId,
      paymentMode,
      startDate,
      endDate,
      page = 1,
      limit = 50,
    } = query;

    const hasCompanyWideAccess =
      user.permissions.includes('expenses.read') ||
      user.permissions.includes('expenses.review') ||
      user.permissions.includes('expenses.approve') ||
      user.permissions.includes('expenses.manage_funds') ||
      user.permissions.includes('expenses.admin') ||
      user.loginCode === 'RCX00000';

    const whereBase: Prisma.ExpenseRecordWhereInput = {
      deletedAt: null,
    };

    const mustScopeToSelf = Boolean(query.onlyMine) || !hasCompanyWideAccess;

    // If user lacks company-wide permissions or requested onlyMine, strictly scope to their own transactions
    if (mustScopeToSelf) {
      if (!user.employeeId) {
        if (!hasCompanyWideAccess) {
          throw new ForbiddenException('User is not associated with an employee profile.');
        }
        // Administrator without an employee profile: allow querying all records or specific employee
        if (paidByEmployeeId) {
          whereBase.paidByEmployeeId = paidByEmployeeId;
        } else if (query.onlyMine) {
          whereBase.paidByCompany = true;
        }
      } else if (paidByEmployeeId) {
        if (!hasCompanyWideAccess && paidByEmployeeId !== user.employeeId) {
          throw new ForbiddenException('You can only view your own expense records.');
        }
        whereBase.paidByEmployeeId = user.employeeId;
      } else {
        whereBase.OR = [
          { paidByEmployeeId: user.employeeId },
          { recipientEmployeeId: user.employeeId },
        ];
      }
    } else if (query.paidBy || paidByEmployeeId) {
      const paidByRaw = query.paidBy || paidByEmployeeId;
      const tokens = String(paidByRaw)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const includesCompany = tokens.some((t) => t.toUpperCase() === 'COMPANY');
      const empIds = tokens.filter((t) => t.toUpperCase() !== 'COMPANY' && /^[0-9a-f-]{36}$/i.test(t));
      if (includesCompany && empIds.length > 0) {
        whereBase.OR = [
          { paidByCompany: true },
          { paidByEmployeeId: { in: empIds } },
        ];
      } else if (includesCompany) {
        whereBase.paidByCompany = true;
      } else if (empIds.length > 0) {
        whereBase.paidByEmployeeId = { in: empIds };
      }
    }

    if (query.paidTo) {
      const tokens = String(query.paidTo)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (tokens.length > 0) {
        const uuids = tokens.filter((t) => /^[0-9a-f-]{36}$/i.test(t));
        const names = tokens.filter((t) => !/^[0-9a-f-]{36}$/i.test(t));
        const orList: Prisma.ExpenseRecordWhereInput[] = [];
        if (uuids.length > 0) {
          orList.push({ recipientEmployeeId: { in: uuids } });
        }
        if (names.length > 0) {
          orList.push({ recipientName: { in: names } });
        }
        if (orList.length > 0) {
          if (whereBase.AND) {
            (whereBase.AND as any[]).push({ OR: orList });
          } else {
            whereBase.AND = [{ OR: orList }];
          }
        }
      }
    }

    const effectiveStart = startDate || (query as any).from;
    const effectiveEnd = endDate || (query as any).to;
    if (effectiveStart || effectiveEnd) {
      whereBase.date = {};
      if (effectiveStart) {
        whereBase.date.gte = new Date(effectiveStart);
      }
      if (effectiveEnd) {
        const endDateObj = new Date(effectiveEnd);
        if (typeof effectiveEnd === 'string' && effectiveEnd.length <= 10) {
          endDateObj.setHours(23, 59, 59, 999);
        }
        whereBase.date.lte = endDateObj;
      }
    }

    if (categoryKey) {
      whereBase.categoryKey = categoryKey;
    }

    if (projectId) {
      whereBase.projectId = projectId;
    }

    if (paymentMode) {
      whereBase.paymentMode = paymentMode;
    }

    if (startDate || endDate) {
      whereBase.date = {};
      if (startDate) {
        whereBase.date.gte = new Date(startDate);
      }
      if (endDate) {
        whereBase.date.lte = new Date(endDate);
      }
    }

    if (search && search.trim().length > 0) {
      const q = search.trim();
      whereBase.AND = [
        {
          OR: [
            { particular: { contains: q, mode: 'insensitive' } },
            { recipientName: { contains: q, mode: 'insensitive' } },
            { remarks: { contains: q, mode: 'insensitive' } },
            { code: { contains: q, mode: 'insensitive' } },
            { location: { contains: q, mode: 'insensitive' } },
            { categoryKey: { contains: q, mode: 'insensitive' } },
            { paidByEmployee: { name: { contains: q, mode: 'insensitive' } } },
            { project: { name: { contains: q, mode: 'insensitive' } } },
            { periodicBill: { name: { contains: q, mode: 'insensitive' } } },
          ],
        },
      ];
    }

    const where: Prisma.ExpenseRecordWhereInput = status
      ? { ...whereBase, status: status as any }
      : whereBase;

    const [total, items, statusCounts, sumAgg] = await Promise.all([
      this.prisma.expenseRecord.count({ where }),
      this.prisma.expenseRecord.findMany({
        where,
        include: {
          paidByEmployee: {
            select: { id: true, employeeNumber: true, name: true, role: true },
          },
          recipientEmployee: {
            select: { id: true, employeeNumber: true, name: true, role: true },
          },
          project: {
            select: { id: true, projectId: true, name: true, status: true },
          },
          periodicBill: {
            select: { id: true, billNumber: true, name: true, categoryKey: true },
          },
          markedBy: {
            select: { id: true, displayName: true, loginCode: true },
          },
          approvedBy: {
            select: { id: true, displayName: true, loginCode: true },
          },
        },
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.expenseRecord.groupBy({
        by: ['status'],
        where: whereBase,
        _count: { id: true },
        _sum: { amount: true },
      }),
      this.prisma.expenseRecord.aggregate({
        where,
        _sum: { amount: true, transactionCharge: true, latePenalty: true },
      }),
    ]);

    const metrics = {
      totalCount: total,
      totalAmount: Number(sumAgg._sum.amount ?? 0),
      totalTransactionCharges: Number(sumAgg._sum.transactionCharge ?? 0),
      totalLatePenalties: Number(sumAgg._sum.latePenalty ?? 0),
      statusBreakdown: statusCounts.reduce<Record<string, { count: number; sum: number }>>(
        (acc, row) => {
          acc[row.status] = {
            count: row._count.id,
            sum: Number(row._sum.amount ?? 0),
          };
          return acc;
        },
        {},
      ),
    };

    return {
      items: items.map((item) => ({
        ...item,
        amount: Number(item.amount),
        transactionCharge: Number(item.transactionCharge),
        latePenalty: Number(item.latePenalty),
      })),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      metrics,
    };
  }

  async getBalances(user?: AuthContextUser, onlyMine = false) {
    const hasCompanyWideBalances =
      user?.permissions?.includes('expenses.read') ||
      user?.permissions?.includes('expenses.admin') ||
      user?.permissions?.includes('expenses.manage_funds') ||
      user?.loginCode === 'RCX00000';

    const mustScopeToSelf = (onlyMine || !hasCompanyWideBalances) && Boolean(user?.employeeId);

    // 1. Fetch active employees (strictly scoped if requested or non-admin)
    const employees = await this.prisma.employee.findMany({
      where: {
        deletedAt: null,
        ...(mustScopeToSelf && user?.employeeId ? { id: user.employeeId } : {}),
      },
      select: {
        id: true,
        employeeNumber: true,
        name: true,
        role: true,
        status: true,
        personalEmail: true,
        officialEmail: true,
      },
      orderBy: { employeeNumber: 'asc' },
    });

    // 2. Fetch opening balances
    const openingBalances = await this.prisma.employeeOpeningBalance.findMany({
      where: mustScopeToSelf && user?.employeeId ? { employeeId: user.employeeId } : {},
    });
    const openingMap = new Map<string, number>();
    for (const ob of openingBalances) {
      openingMap.set(ob.employeeId, Number(ob.openingBalance));
    }

    // 3. Fetch funds received (Credits / Inflows where employee is recipient, category is Fund Transfer / Fund Received, and not rejected)
    const fundsReceived = await this.prisma.expenseRecord.groupBy({
      by: ['recipientEmployeeId'],
      where: {
        deletedAt: null,
        recipientEmployeeId: mustScopeToSelf && user?.employeeId ? user.employeeId : { not: null },
        status: { not: 'REJECTED' },
        categoryKey: { in: ['Fund Transfer', 'Fund Received'] },
      },
      _sum: { amount: true },
    });
    const receivedMap = new Map<string, number>();
    for (const fr of fundsReceived) {
      if (fr.recipientEmployeeId) {
        receivedMap.set(fr.recipientEmployeeId, Number(fr._sum.amount ?? 0));
      }
    }

    // 4. Fetch funds spent (Participating expenses: SUBMITTED, RESUBMITTED, APPROVED)
    const fundsSpent = await this.prisma.expenseRecord.groupBy({
      by: ['paidByEmployeeId'],
      where: {
        deletedAt: null,
        paidByEmployeeId: mustScopeToSelf && user?.employeeId ? user.employeeId : { not: null },
        status: { in: ['SUBMITTED', 'RESUBMITTED', 'APPROVED'] },
      },
      _sum: { amount: true, latePenalty: true },
    });
    const spentMap = new Map<string, number>();
    const penaltyMap = new Map<string, number>();
    for (const fs of fundsSpent) {
      if (fs.paidByEmployeeId) {
        spentMap.set(fs.paidByEmployeeId, Number(fs._sum.amount ?? 0));
        penaltyMap.set(fs.paidByEmployeeId, Number(fs._sum.latePenalty ?? 0));
      }
    }

    // 5. Fetch fund penalty deducted from salary (PayrollRecord)
    const payrollFundPenalties = await this.prisma.payrollRecord.groupBy({
      by: ['employeeId'],
      where: {
        employeeId: mustScopeToSelf && user?.employeeId ? user.employeeId : { in: employees.map((e) => e.id) },
      },
      _sum: { fundPenalty: true },
    });
    const penaltyPaidMap = new Map<string, number>();
    for (const p of payrollFundPenalties) {
      if (p.employeeId) {
        penaltyPaidMap.set(p.employeeId, Number(p._sum.fundPenalty ?? 0));
      }
    }

    let companyTotalSpent = 0;
    let companyTotalReceived = 0;
    let companyTotalPenalty = 0;
    let companyTotalPenaltyPaid = 0;

    if (!mustScopeToSelf) {
      // Master company totals (RCX00000)
      const companySpentAgg = await this.prisma.expenseRecord.aggregate({
        where: {
          deletedAt: null,
          paidByCompany: true,
          status: { in: ['SUBMITTED', 'RESUBMITTED', 'APPROVED'] },
        },
        _sum: { amount: true },
      });
      const companyReceivedAgg = await this.prisma.expenseRecord.aggregate({
        where: {
          deletedAt: null,
          paidByCompany: false,
          recipientName: { contains: 'RCX Light', mode: 'insensitive' },
          status: { not: 'REJECTED' },
        },
        _sum: { amount: true },
      });
      const companyPenaltyAgg = await this.prisma.expenseRecord.aggregate({
        where: {
          deletedAt: null,
          status: { in: ['SUBMITTED', 'RESUBMITTED', 'APPROVED'] },
        },
        _sum: { latePenalty: true },
      });
      const companyPayrollAgg = await this.prisma.payrollRecord.aggregate({
        _sum: { fundPenalty: true },
      });

      companyTotalSpent = Number(companySpentAgg._sum.amount ?? 0);
      companyTotalReceived = Number(companyReceivedAgg._sum.amount ?? 0);
      companyTotalPenalty = Number(companyPenaltyAgg._sum.latePenalty ?? 0);
      companyTotalPenaltyPaid = Number(companyPayrollAgg._sum.fundPenalty ?? 0);
    }

    const employeeBalances = employees.map((emp) => {
      const opening = openingMap.get(emp.id) ?? 0;
      const received = receivedMap.get(emp.id) ?? 0;
      const spent = spentMap.get(emp.id) ?? 0;
      const penalty = penaltyMap.get(emp.id) ?? 0;
      const penaltyPaid = penaltyPaidMap.get(emp.id) ?? 0;
      const penaltyDue = Math.max(0, penalty - penaltyPaid);
      const balance = opening + received - spent;

      return {
        employee: {
          id: emp.id,
          employeeNumber: emp.employeeNumber,
          employeeCode: `RCX${String(emp.employeeNumber).padStart(5, '0')}`,
          name: emp.name,
          role: emp.role,
          status: emp.status,
          email: emp.officialEmail || emp.personalEmail,
        },
        openingBalance: opening,
        fundReceived: received,
        fundSpent: spent,
        penalty,
        penaltyPaid,
        penaltyDue,
        fundBalance: balance,
      };
    });

    return {
      company: {
        employeeCode: 'RCX00000',
        name: 'RCX Light Private Limited',
        fundSpent: companyTotalSpent,
        fundReceived: companyTotalReceived,
        fundBalance: companyTotalReceived - companyTotalSpent,
        penalty: companyTotalPenalty,
        penaltyPaid: companyTotalPenaltyPaid,
        penaltyDue: Math.max(0, companyTotalPenalty - companyTotalPenaltyPaid),
      },
      employees: employeeBalances,
    };
  }

  async getById(id: string, user?: AuthContextUser) {
    const item = await this.prisma.expenseRecord.findUnique({
      where: { id },
      include: {
        paidByEmployee: true,
        recipientEmployee: true,
        project: true,
        periodicBill: {
          select: { id: true, billNumber: true, name: true, categoryKey: true, vendorPayee: true },
        },
        markedBy: {
          select: { id: true, displayName: true, loginCode: true },
        },
        approvedBy: {
          select: { id: true, displayName: true, loginCode: true },
        },
        createdBy: {
          select: { id: true, displayName: true, loginCode: true },
        },
        logs: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!item) {
      throw new NotFoundException('Expense record not found.');
    }

    if (user) {
      const hasCompanyWideAccess =
        user.permissions.includes('expenses.read') ||
        user.permissions.includes('expenses.admin') ||
        user.permissions.includes('expenses.review') ||
        user.permissions.includes('expenses.approve') ||
        user.permissions.includes('expenses.manage_funds') ||
        user.loginCode === 'RCX00000';

      if (!hasCompanyWideAccess) {
        const isOwner =
          item.paidByEmployeeId === user.employeeId ||
          item.recipientEmployeeId === user.employeeId ||
          item.createdByAccountId === user.accountId;
        if (!isOwner) {
          throw new ForbiddenException('You do not have permission to view this expense record.');
        }
      }
    }

    return {
      ...item,
      amount: Number(item.amount),
      transactionCharge: Number(item.transactionCharge),
      latePenalty: Number(item.latePenalty),
    };
  }

  async getRecipientsDirectory() {
    const employees = await this.prisma.employee.findMany({
      where: {
        deletedAt: null,
      },
      select: {
        id: true,
        employeeNumber: true,
        name: true,
        role: true,
        status: true,
      },
      orderBy: { employeeNumber: 'asc' },
    });

    return employees.map((emp) => ({
      id: emp.id,
      employeeNumber: emp.employeeNumber,
      employeeCode: `RCX${String(emp.employeeNumber).padStart(5, '0')}`,
      name: emp.name,
      role: emp.role,
      status: emp.status,
    }));
  }

  async create(dto: CreateExpenseDto, user: AuthContextUser) {
    if (!dto.paymentMode?.trim()) {
      throw new BadRequestException('Payment mode is required.');
    }

    if (!dto.projectId && !dto.location?.trim()) {
      throw new BadRequestException('Location is required when project is not specified.');
    }

    // Generate a short 8-char code
    const shortCode = randomUUID().replace(/-/g, '').slice(0, 8);

    const hasCompanyDisburse =
      user.permissions.includes('expenses.admin') ||
      user.permissions.includes('expenses.manage_funds') ||
      user.loginCode === 'RCX00000';

    let paidByCompany = Boolean(dto.paidByCompany);
    let paidByEmployeeId = dto.paidByEmployeeId ?? null;

    if (!hasCompanyDisburse) {
      if (paidByCompany) {
        throw new ForbiddenException('You do not have permission to record company fund disbursements.');
      }
      if (paidByEmployeeId && paidByEmployeeId !== user.employeeId) {
        throw new ForbiddenException('You can only submit expenses for yourself.');
      }
      paidByEmployeeId = user.employeeId ?? null;
    } else if (!paidByCompany && !paidByEmployeeId) {
      if (user.employeeId) {
        paidByEmployeeId = user.employeeId;
      } else if (user.loginCode === 'RCX00000') {
        paidByCompany = true;
      }
    }

    let latePenalty = dto.latePenalty ?? 0;
    if (!paidByCompany && dto.latePenalty === undefined) {
      latePenalty = calculateSubmissionPenalty(new Date(dto.date), new Date());
    }

    const created = await this.prisma.expenseRecord.create({
      data: {
        code: shortCode,
        date: new Date(dto.date),
        paidByEmployeeId,
        paidByCompany,
        recipientEmployeeId: dto.recipientEmployeeId ?? null,
        recipientName: dto.recipientName ?? null,
        projectId: dto.projectId ?? null,
        periodicBillId: dto.periodicBillId ?? null,
        categoryKey: dto.categoryKey,
        particular: dto.particular.trim(),
        amount: dto.amount,
        transactionCharge: dto.transactionCharge ?? 0,
        paymentMode: dto.paymentMode ?? 'UPI',
        location: dto.location ?? null,
        productPhotoKey: dto.productPhotoKey ?? null,
        invoicePhotoKey: dto.invoicePhotoKey ?? null,
        paymentReceiptKey: dto.paymentReceiptKey ?? null,
        latePenalty,
        remarks: dto.remarks ?? null,
        status: 'SUBMITTED',
        createdFrom: dto.createdFrom ?? 'WEB',
        createdByAccountId: user.accountId,
      },
    });

    // Create log
    await this.prisma.expenseApprovalLog.create({
      data: {
        expenseId: created.id,
        action: 'SUBMITTED',
        actorAccountId: user.accountId,
        actorName: user.displayName || user.loginCode,
        reason: 'Initial submission',
      },
    });

    return this.getById(created.id);
  }

  async update(id: string, dto: UpdateExpenseDto, user: AuthContextUser) {
    const existing = await this.prisma.expenseRecord.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException('Expense record not found.');
    }

    const hasCompanyAdmin =
      user.permissions.includes('expenses.admin') ||
      user.loginCode === 'RCX00000';

    if (!hasCompanyAdmin) {
      const isOwner =
        existing.paidByEmployeeId === user.employeeId ||
        existing.createdByAccountId === user.accountId;

      if (!isOwner) {
        throw new ForbiddenException('You can only update your own expense records.');
      }

      if (existing.status === 'APPROVED') {
        throw new BadRequestException('Approved expenses cannot be modified.');
      }

      // 48 hours rule: non-admin employees can only edit expenses within 48h unless marked wrong
      const isWithin48h = (Date.now() - new Date(existing.createdAt).getTime()) <= 48 * 60 * 60 * 1000;
      if (!isWithin48h && existing.status !== 'MARKED') {
        throw new BadRequestException('Historical records older than 48 hours cannot be edited unless flagged for revision.');
      }

      if (dto.paidByEmployeeId && dto.paidByEmployeeId !== user.employeeId) {
        throw new ForbiddenException('You cannot reassign an expense to another employee.');
      }

      if (dto.paidByCompany) {
        throw new ForbiddenException('You cannot change company disbursement flag.');
      }
    }

    // If expense was previously MARKED, updating it transitions to RESUBMITTED
    const willResubmit = existing.status === 'MARKED';
    const nextStatus = willResubmit ? 'RESUBMITTED' : existing.status;

    let computedPenalty = dto.latePenalty !== undefined ? dto.latePenalty : Number(existing.latePenalty ?? 0);

    if (willResubmit && existing.markedAt) {
      // User is supposed to fix within 1 day else penalty will add up for extra days (25/day)
      const extraPenalty = calculateMarkedLatePenalty(new Date(existing.markedAt), new Date());
      computedPenalty += extraPenalty;
    } else if (dto.date && !existing.paidByCompany && dto.latePenalty === undefined) {
      // If date was updated on a non-company expense within 48h, recompute submission penalty
      computedPenalty = calculateSubmissionPenalty(new Date(dto.date), new Date(existing.createdAt));
    }

    if (dto.paymentMode !== undefined && !dto.paymentMode?.trim()) {
      throw new BadRequestException('Payment mode cannot be empty.');
    }

    const finalProjectId = dto.projectId !== undefined ? dto.projectId : existing.projectId;
    const finalLocation = dto.location !== undefined ? dto.location : existing.location;
    if (!finalProjectId && !finalLocation?.trim()) {
      throw new BadRequestException('Location is required when project is not specified.');
    }

    const updated = await this.prisma.expenseRecord.update({
      where: { id },
      data: {
        date: dto.date ? new Date(dto.date) : undefined,
        paidByEmployeeId: dto.paidByEmployeeId !== undefined ? (dto.paidByEmployeeId || null) : undefined,
        paidByCompany: dto.paidByCompany !== undefined ? dto.paidByCompany : undefined,
        recipientEmployeeId: dto.recipientEmployeeId !== undefined ? (dto.recipientEmployeeId || null) : undefined,
        recipientName: dto.recipientName !== undefined ? (dto.recipientName ? dto.recipientName.trim() : null) : undefined,
        projectId: dto.projectId !== undefined ? (dto.projectId || null) : undefined,
        periodicBillId: dto.periodicBillId !== undefined ? (dto.periodicBillId || null) : undefined,
        categoryKey: dto.categoryKey !== undefined ? dto.categoryKey : undefined,
        particular: dto.particular ? dto.particular.trim() : undefined,
        amount: dto.amount !== undefined ? dto.amount : undefined,
        transactionCharge: dto.transactionCharge !== undefined ? (dto.transactionCharge !== null ? dto.transactionCharge : 0) : undefined,
        paymentMode: dto.paymentMode !== undefined ? dto.paymentMode : undefined,
        location: dto.location !== undefined ? (dto.location ? dto.location.trim() : null) : undefined,
        productPhotoKey: dto.productPhotoKey !== undefined ? (dto.productPhotoKey || null) : undefined,
        invoicePhotoKey: dto.invoicePhotoKey !== undefined ? (dto.invoicePhotoKey || null) : undefined,
        paymentReceiptKey: dto.paymentReceiptKey !== undefined ? (dto.paymentReceiptKey || null) : undefined,
        latePenalty: computedPenalty,
        remarks: dto.remarks !== undefined ? (dto.remarks ? dto.remarks.trim() : null) : undefined,
        status: nextStatus,
        markingReason: willResubmit ? null : undefined, // clear marking reason on resubmission
      },
    });

    if (willResubmit) {
      await this.prisma.expenseApprovalLog.create({
        data: {
          expenseId: id,
          action: 'RESUBMITTED',
          actorAccountId: user.accountId,
          actorName: user.displayName || user.loginCode,
          reason: 'Corrected by employee and re-submitted for review',
        },
      });
    }

    return this.getById(updated.id);
  }

  async delete(id: string, user: AuthContextUser) {
    const existing = await this.prisma.expenseRecord.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException('Expense record not found.');
    }

    const hasCompanyAdmin =
      user.permissions.includes('expenses.admin') ||
      user.loginCode === 'RCX00000';

    if (!hasCompanyAdmin) {
      const isOwner =
        (Boolean(user.employeeId) && existing.paidByEmployeeId === user.employeeId) ||
        (Boolean(user.accountId) && existing.createdByAccountId === user.accountId);

      if (!isOwner) {
        throw new ForbiddenException('You can only delete your own expense records.');
      }

      // Core guard: regular employees can only delete recent records within 48h UNLESS marked wrong
      const createdAtTime = new Date(existing.createdAt || existing.date).getTime();
      const isWithin48Hours = Date.now() - createdAtTime <= 48 * 60 * 60 * 1000;
      const isMarkedWrong = existing.status === 'MARKED';

      if (!isWithin48Hours && !isMarkedWrong) {
        throw new BadRequestException(
          'Historical expense records older than 48 hours cannot be deleted unless marked wrong.',
        );
      }

      if (existing.status === 'APPROVED') {
        throw new BadRequestException('Approved expenses cannot be deleted.');
      }
    }

    await this.prisma.expenseRecord.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    await this.prisma.expenseApprovalLog.create({
      data: {
        expenseId: id,
        action: 'REJECTED',
        actorAccountId: user.accountId,
        actorName: user.displayName || user.loginCode,
        reason: existing.status === 'MARKED'
          ? `Marked wrong record deleted by user (${existing.markingReason || 'No reason specified'})`
          : 'Record deleted by user',
      },
    });

    return { success: true, id };
  }

  async review(id: string, dto: ReviewExpenseDto, user: AuthContextUser) {
    const existing = await this.prisma.expenseRecord.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Expense record not found.');
    }

    const { action, reason } = dto;
    const now = new Date();

    const updateData: Prisma.ExpenseRecordUpdateInput = {
      status: action,
    };

    if (action === ReviewAction.MARKED) {
      updateData.markingReason = reason ?? 'Flagged for revision';
      updateData.markedAt = now;
      updateData.markedBy = { connect: { id: user.accountId } };
      updateData.approvedAt = null;
      if (existing.approvedByAccountId) {
        updateData.approvedBy = { disconnect: true };
      }
    } else if (action === ReviewAction.APPROVED) {
      updateData.approvedAt = now;
      updateData.approvedBy = { connect: { id: user.accountId } };
      updateData.markingReason = null;
    } else if (action === ReviewAction.REJECTED) {
      updateData.markingReason = reason ?? 'Rejected';
    }

    const updated = await this.prisma.expenseRecord.update({
      where: { id },
      data: updateData,
    });

    await this.prisma.expenseApprovalLog.create({
      data: {
        expenseId: id,
        action,
        actorAccountId: user.accountId,
        actorName: user.displayName || user.loginCode,
        reason:
          reason ??
          (action === ReviewAction.APPROVED
            ? 'Approved'
            : existing.status === 'APPROVED'
              ? 'Marked wrong (revoked from approved)'
              : 'Marked'),
      },
    });

    return this.getById(updated.id);
  }

  async bulkReview(dto: BulkReviewDto, user: AuthContextUser) {
    const { ids, action, reason } = dto;
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      for (const id of ids) {
        const updateSingle: Prisma.ExpenseRecordUpdateInput = {
          status: action,
        };
        if (action === ReviewAction.MARKED) {
          updateSingle.markingReason = reason ?? 'Flagged for revision';
          updateSingle.markedAt = now;
          updateSingle.markedBy = { connect: { id: user.accountId } };
          updateSingle.approvedAt = null;
        } else if (action === ReviewAction.APPROVED) {
          updateSingle.approvedAt = now;
          updateSingle.approvedBy = { connect: { id: user.accountId } };
          updateSingle.markingReason = null;
        } else if (action === ReviewAction.REJECTED) {
          updateSingle.markingReason = reason ?? 'Rejected';
        }

        await tx.expenseRecord.update({
          where: { id },
          data: updateSingle,
        });
      }

      const logData = ids.map((id) => ({
        expenseId: id,
        action,
        actorAccountId: user.accountId,
        actorName: user.displayName || user.loginCode,
        reason: reason ?? (action === ReviewAction.APPROVED ? 'Bulk Approved' : 'Bulk Marked'),
      }));

      await tx.expenseApprovalLog.createMany({
        data: logData,
      });
    });

    return {
      success: true,
      affectedCount: ids.length,
      action,
    };
  }

  async saveReceiptFile(
    fileBuffer: Buffer,
    originalName: string,
    mimeType: string,
  ): Promise<{ storageKey: string; filename: string }> {
    if (fileBuffer.length > 15 * 1024 * 1024) {
      throw new BadRequestException('Receipt file size exceeds the 15 MB limit.');
    }
    const ext = extname(originalName) || '.jpg';
    const filename = `${randomUUID()}${ext}`;
    const storagePath = join(this.uploadDir, filename);

    await pipeline(Readable.from(fileBuffer), createWriteStream(storagePath));

    return {
      storageKey: `expenses/${filename}`,
      filename,
    };
  }

  getReceiptFilePath(storageKey: string): string {
    const cleanKey = basename(storageKey);
    const candidateDirs = [
      this.uploadDir,
      join(this.uploadDir, '..'),
      join(this.uploadDir, 'expenses'),
      '/var/data/rcxos/uploads/expenses',
      '/var/data/rcxos/uploads',
      'C:/RCXLight/RCXOS-data/uploads/expenses',
      'C:/RCXLight/RCXOS/uploads/expenses',
      resolve(process.cwd(), 'uploads', 'expenses'),
      resolve(process.cwd(), '..', 'web', 'uploads', 'expenses'),
      resolve(process.cwd(), '..', '..', 'uploads', 'expenses'),
      resolve(process.cwd(), '..', 'uploads', 'expenses'),
      resolve(process.cwd(), 'uploads'),
    ];

    for (const dir of candidateDirs) {
      const fullPath = join(dir, cleanKey);
      if (existsSync(fullPath)) {
        return fullPath;
      }
    }

    throw new NotFoundException('Receipt file not found.');
  }
  private parseGeminiJson(rawText: string): Record<string, any> {
    if (!rawText || typeof rawText !== "string") return {};

    // 1. Strip markdown code fences
    let cleaned = rawText.trim();
    if (cleaned.startsWith("```")) {
      cleaned = cleaned.replace(/^```[a-zA-Z0-9_-]*\r?\n?/, "");
    }
    if (cleaned.endsWith("```")) {
      cleaned = cleaned.replace(/\r?\n?```$/, "");
    }
    cleaned = cleaned.trim();

    // 2. Find outer curly braces
    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
      cleaned = cleaned.slice(firstBrace, lastBrace + 1);
    }

    // 3. First attempt: standard JSON.parse
    try {
      return JSON.parse(cleaned);
    } catch {
      // Second attempt: remove comments, trailing commas, and normalize single quotes
      try {
        const repaired = cleaned
          .replace(/,\s*([}\]])/g, "$1")
          .replace(/\/\/[^\r\n]*/g, "")
          .replace(/'([^'\\]*(?:\\.[^'\\]*)*)'/g, '"$1"');
        return JSON.parse(repaired);
      } catch {
        // Third attempt: Regex field extraction fallback (resilient to unescaped quotes or minor truncations)
        const result: Record<string, any> = {};

        const extractString = (key: string) => {
          const regex = new RegExp(`["']?${key}["']?\\s*:\\s*["']([^"'\\r\\n]*)["']`, "i");
          const match = cleaned.match(regex);
          return match ? match[1].trim() : null;
        };

        const extractNumber = (key: string) => {
          const regex = new RegExp(`["']?${key}["']?\\s*:\\s*([0-9]+(?:\\.[0-9]+)?)`, "i");
          const match = cleaned.match(regex);
          return match ? Number(match[1]) : null;
        };

        result.amount = extractNumber("amount");
        result.date = extractString("date");
        result.recipientName = extractString("recipientName");
        result.particular = extractString("particular");
        result.paymentMode = extractString("paymentMode");
        result.categoryKey = extractString("categoryKey");
        result.location = extractString("location");
        result.referenceCode = extractString("referenceCode");
        result.confidence = extractNumber("confidence") ?? 0.85;
        result.notes = extractString("notes") ?? undefined;

        return result;
      }
    }
  }

  async scanReceiptWithGemini(
    input:
      | { buffer: Buffer; mimeType: string }
      | Array<{ buffer: Buffer; mimeType: string }>,
    existingData?: Record<string, any> | null,
    actorAccountId?: string | null,
  ): Promise<{
    amount: number | null;
    date: string | null;
    recipientName: string | null;
    particular: string | null;
    paymentMode: string | null;
    categoryKey: string | null;
    location: string | null;
    referenceCode: string | null;
    confidence: number;
    notes?: string;
  }> {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey || apiKey === 'YOUR_API_KEY') {
      throw new BadRequestException('GEMINI_API_KEY is not configured or invalid in .env file.');
    }

    const images = Array.isArray(input) ? input : [input];
    const validImages = images
      .filter((img) => img && img.buffer && img.buffer.length > 0)
      .slice(0, 3); // Max 3 images per single multimodal request

    if (validImages.length === 0) {
      throw new BadRequestException('No valid image data provided for AI scanning.');
    }

    // 1. Load available expense categories from DB
    let categoryList = [
      'Material',
      'Wages',
      'Travel',
      'Food',
      'Fuel',
      'Rent',
      'Electricity',
      'Tools',
      'Office Expenses',
      'Repairs & Maintenance',
      'Temporary Loan',
      'Cash Conversion',
      'Miscellaneous',
    ];
    try {
      const dbCategories = await this.prisma.customFieldOption.findMany({
        where: { category: { in: ['EXPENSE_CATEGORY', 'CREDIT_CATEGORY'] } },
        select: { label: true },
      });
      if (dbCategories.length > 0) {
        categoryList = Array.from(new Set(dbCategories.map((c: any) => c.label)));
      }
    } catch {
      // ignore
    }

    // 2. Load configured locations & Indian states/UTs
    const defaultStates = [
      'Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar',
      'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa',
      'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka',
      'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya',
      'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim',
      'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'
    ];
    let locationList = [...defaultStates];
    try {
      const dbLocations = await this.prisma.customFieldOption.findMany({
        where: { category: 'EXPENSE_LOCATION' },
        select: { label: true },
      });
      if (dbLocations.length > 0) {
        locationList = Array.from(new Set([...dbLocations.map((l: any) => l.label), ...defaultStates]));
      }
    } catch {
      // ignore
    }

    // 3. Load top known previous payees/vendors
    let knownPayees: string[] = [];
    try {
      const recentExpenses = await this.prisma.expenseRecord.findMany({
        where: { deletedAt: null, recipientName: { not: null } },
        select: { recipientName: true },
        distinct: ['recipientName'],
        orderBy: { createdAt: 'desc' },
        take: 50,
      });
      knownPayees = recentExpenses
        .map((e) => e.recipientName?.trim())
        .filter((n): n is string => Boolean(n && n.length > 1));
    } catch {
      // ignore
    }

    // 4. Format existing form data if user had already entered values
    let existingContext = '';
    if (existingData && typeof existingData === 'object') {
      const cleanExisting: Record<string, any> = {};
      for (const [k, v] of Object.entries(existingData)) {
        if (v !== null && v !== undefined && String(v).trim() !== '') {
          cleanExisting[k] = v;
        }
      }
      if (Object.keys(cleanExisting).length > 0) {
        let sharedTextSnippet = '';
        if (cleanExisting.sharedText) {
          sharedTextSnippet = `\nPAYMENT APP TRANSACTION TEXT (shared from PhonePe/GPay/Paytm):\n"${cleanExisting.sharedText}"\nCross-reference this text with the image to determine the exact amount, payee/merchant, and 12-digit UTR reference number.\n`;
          delete cleanExisting.sharedText;
        }
        existingContext = '\nCURRENT FORM VALUES ALREADY ENTERED:\n' + JSON.stringify(cleanExisting, null, 2) + '\nIMPORTANT MERGE RULES:\n- Retain valid existing form values unless the new image(s) provide a more specific or accurate update.\n- For example, if a UPI payment screenshot confirms the exact transaction UTR referenceCode or exact payment mode, update those.\n- Do not overwrite valid existing data with null or generic placeholders.\n' + sharedTextSnippet;
      }
    }

    const prompt = `You are an expert OCR & financial transaction extraction assistant for an Indian business ERP system (RCXOS).
Analyze the provided image(s) or PDF document(s) of receipt(s), tax invoice(s), vendor bill, cash memo, POS slip, bank advice/statement, or UPI transaction screenshot (such as Google Pay, PhonePe, Paytm, BHIM, Cred, or bank app transfer).
If multiple files or shared text are provided, synthesize information across all of them (for example, combining line items/particulars and merchant name from a bill or PDF invoice with the exact transaction ID/mode from a UPI payment screenshot or share text).
${existingContext}
KNOWN SYSTEM CONTEXT:
- Available Categories: [${categoryList.join(', ')}]
- Configured Locations & Indian States: [${locationList.slice(0, 45).join(', ')}]
${knownPayees.length > 0 ? `- Known Previous Payees/Vendors: [${knownPayees.slice(0, 40).join(', ')}]` : ''}

Extract transaction data into strictly valid JSON with the following fields:
- "amount": number or null (The final transaction or invoice total amount in INR/Rupees as a clean number without currency symbols or commas. For example, 1450 or 450.50).
- "date": string or null (The date of transaction or bill in format "YYYY-MM-DD". If the year is omitted, assume 2026. If date cannot be determined, null).
- "recipientName": string or null (The vendor, merchant, shop name, or payee receiving the payment.
  IMPORTANT RULES FOR RECIPIENT NAME:
  1. Do NOT force or over-specify personal names for small, routine purchases. If the expense is for simple/daily items (such as snacks, food, tea, water, stationery, minor hardware, petrol/diesel, local transport) and there is no prominent registered business or company brand, simply use a clean, general label like "Shop", "Tea Stall", "Local Vendor", "Hardware Shop", "Petrol Pump", etc.
  2. If the vendor clearly corresponds to an established company, brand, or one of the known previous payees above (e.g. "Airtel", "Jio", "Indian Oil", "Amazon", "Uber"), use that exact recognizable name.
  3. Max 40 characters. Never output messy QR code strings, phone numbers, or arbitrary VPA handles as the name).
- "particular": string or null (A concise summary of the items purchased, services rendered, or transaction purpose. Max 100 chars).
- "paymentMode": string or null (One of: "UPI", "Cash", "IMPS", "NEFT", "Card", "Cheque". Default to "UPI" for PhonePe/GPay/Paytm screens. If cash memo/paper slip with no digital trace, use "Cash").
- "categoryKey": string or null (The best matching category from the available categories list above. If unsure, pick the most appropriate one or null).
- "location": string or null (The Indian State/UT or configured location where the expense took place if mentioned on the receipt/GSTIN/address, matched to the configured locations list. If not determinable, null).
- "referenceCode": string or null (Extract ONLY the exact transaction reference identifier, such as the 12-digit UPI UTR number, UPI transaction ID, bank reference, or invoice number. Strictly output ONLY the alphanumeric reference identifier itself, e.g. "430712345678" or "T261102123456". Do NOT include words like "UPI Ref", "Paid using", or bank names. Max 40 chars).
- "confidence": number (A score between 0.0 and 1.0 representing extraction confidence).
- "notes": string or null (Optional: ONLY a brief relevant reference number or note if needed, e.g. "Invoice #104". Strictly NO marketing boilerplate or conversational text).

Respond strictly with valid JSON conforming to this schema. Do not include markdown code fences or commentary.`;

    const contentsParts: any[] = [{ text: prompt }];
    for (const img of validImages) {
      const mimeType = img.mimeType === 'application/pdf'
        ? 'application/pdf'
        : (img.mimeType && img.mimeType.startsWith('image/'))
          ? img.mimeType
          : 'image/jpeg';
      contentsParts.push({
        inlineData: {
          mimeType,
          data: img.buffer.toString('base64'),
        },
      });
    }

    // Configurable overall and per-model timeouts from .env (with guaranteed minimum budgets)
    const envTimeoutSeconds = Number(process.env.GEMINI_TIMEOUT_SECONDS) ||
      (process.env.GEMINI_TIMEOUT_MS ? Math.round(Number(process.env.GEMINI_TIMEOUT_MS) / 1000) : null);
    const totalTimeoutSeconds = Math.max(20, envTimeoutSeconds || 20);
    const deadline = Date.now() + totalTimeoutSeconds * 1000;

    // Per-model attempt timeout (at least 9.5s so mobile photo vision processing never gets cut off prematurely)
    const envPerModelSeconds = Number(process.env.GEMINI_PER_MODEL_TIMEOUT_SECONDS) ||
      (process.env.GEMINI_PER_MODEL_TIMEOUT_MS ? Number(process.env.GEMINI_PER_MODEL_TIMEOUT_MS) / 1000 : null);
    const perModelTimeoutMs = Math.max(9500, envPerModelSeconds ? envPerModelSeconds * 1000 : 9500);

    // Minimum remaining budget to attempt the next candidate model
    const minRemainingMs = 2500;

    // Always prioritize ultra-responsive Lite models first (flash-lite-latest, 3.5-flash-lite).
    // Standard gemini-3.5-flash consistently hits HTTP 429 RATE_LIMIT on high traffic / free tiers,
    // so lite models MUST run first. Even if GEMINI_MODEL=gemini-3.5-flash is in old VPS .env,
    // we never let it execute first.
    const requestedModel = (process.env.GEMINI_MODEL || '').trim();
    const candidateModels = Array.from(
      new Set(
        [
          requestedModel.includes('lite') ? requestedModel : null,
          'gemini-flash-lite-latest',
          'gemini-3.5-flash-lite',
          'gemini-2.5-flash-lite',
          'gemini-3.1-flash-lite',
          'gemini-1.5-flash',
          'gemini-3.5-flash',
        ].filter(Boolean) as string[]
      )
    );

    let lastError: any = null;
    const startTime = Date.now();
    let attemptIndex = 0;

    for (const model of candidateModels) {
      attemptIndex++;
      const attemptStartTime = Date.now();
      const remainingMs = deadline - Date.now();
      if (remainingMs < minRemainingMs) {
        break; // Not enough time left for a quality OCR attempt within user's timeout budget
      }

      // Per-attempt timeout: up to perModelTimeoutMs (or remaining budget) so lite multimodal requests complete reliably
      const attemptTimeoutMs = Math.min(perModelTimeoutMs, remainingMs);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), attemptTimeoutMs);

      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
        const response = await fetch(url, {
          method: 'POST',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: contentsParts }],
            generationConfig: {
              temperature: 0.1,
              responseMimeType: 'application/json',
              maxOutputTokens: 2048,
            },
          }),
        });

        clearTimeout(timer);
        const durationMs = Date.now() - attemptStartTime;

        if (!response.ok) {
          const errText = await response.text();
          this.logger.warn(`[Gemini Scan] Model ${model} failed with status ${response.status}: ${errText.slice(0, 200)}`);
          lastError = new Error(`Gemini API error (${response.status}): ${errText.slice(0, 150)}`);

          let errorType = 'UNKNOWN_HTTP_ERROR';
          if (response.status === 503) errorType = 'HIGH_DEMAND_503';
          else if (response.status === 429) errorType = 'RATE_LIMIT_429';
          else if (response.status === 404) errorType = 'MODEL_NOT_FOUND_404';
          else if (response.status >= 500) errorType = 'SERVER_ERROR_5XX';

          void this.prisma.auditLog.create({
            data: {
              actorAccountId: actorAccountId || null,
              action: 'GEMINI_SCAN_FAILED',
              targetType: 'AI_SERVICE',
              outcome: 'FAILURE',
              summary: `Gemini ${model} failed with HTTP ${response.status} (${errorType})`,
              metadata: {
                model,
                status: response.status,
                errorType,
                durationMs,
                attempt: attemptIndex,
                details: errText.slice(0, 300),
              },
            },
          }).catch(() => {});

          // On 503 (Overloaded) / 429 / 404: try next candidate immediately
          continue;
        }

        const data: any = await response.json();
        const rawJsonText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!rawJsonText) {
          throw new Error('No candidate content returned from AI.');
        }

        const parsed = this.parseGeminiJson(rawJsonText);
        const totalDurationMs = Date.now() - startTime;

        void this.prisma.auditLog.create({
          data: {
            actorAccountId: actorAccountId || null,
            action: 'GEMINI_SCAN_SUCCEEDED',
            targetType: 'AI_SERVICE',
            outcome: 'SUCCESS',
            summary: `Receipt scanned & auto-filled using ${model} in ${durationMs}ms`,
            metadata: {
              model,
              attempt: attemptIndex,
              durationMs,
              totalDurationMs,
              extractedAmount: typeof parsed.amount === 'number' ? parsed.amount : (parsed.amount ? Number(parsed.amount) : null),
              extractedDate: parsed.date || null,
              extractedVendor: parsed.recipientName || null,
              extractedCategory: parsed.categoryKey || null,
            },
          },
        }).catch(() => {});

        return {
          amount: typeof parsed.amount === 'number' ? parsed.amount : (parsed.amount ? Number(parsed.amount) : null),
          date: typeof parsed.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date) ? parsed.date : null,
          recipientName: typeof parsed.recipientName === 'string' ? parsed.recipientName.trim().slice(0, 100) : null,
          particular: typeof parsed.particular === 'string' ? parsed.particular.trim().slice(0, 200) : null,
          paymentMode: typeof parsed.paymentMode === 'string' ? parsed.paymentMode.trim() : null,
          categoryKey: typeof parsed.categoryKey === 'string' ? parsed.categoryKey.trim() : null,
          location: typeof parsed.location === 'string' ? parsed.location.trim() : null,
          referenceCode: typeof parsed.referenceCode === 'string' ? parsed.referenceCode.trim().slice(0, 60) : null,
          confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0.85,
          notes: typeof parsed.notes === 'string' ? parsed.notes : undefined,
        };
      } catch (err: any) {
        clearTimeout(timer);
        const durationMs = Date.now() - attemptStartTime;
        this.logger.warn(`[Gemini Scan] Model ${model} attempt error: ${err?.message || err}`);
        lastError = err;

        const isTimeout = err?.name === 'AbortError' || err?.message?.includes('aborted');
        const isParse = err instanceof SyntaxError || err?.message?.includes('JSON');
        const errorType = isTimeout ? 'TIMEOUT' : isParse ? 'PARSE_ERROR' : 'CLIENT_OR_NETWORK_ERROR';

        void this.prisma.auditLog.create({
          data: {
            actorAccountId: actorAccountId || null,
            action: 'GEMINI_SCAN_FAILED',
            targetType: 'AI_SERVICE',
            outcome: 'FAILURE',
            summary: `Gemini ${model} failed: ${isTimeout ? 'Timed out after ' + attemptTimeoutMs + 'ms' : err?.message || String(err)}`,
            metadata: {
              model,
              errorType,
              durationMs,
              attempt: attemptIndex,
              error: err?.message || String(err),
            },
          },
        }).catch(() => {});
      }
    }

    const isAbort = lastError?.name === 'AbortError' || Date.now() >= deadline;
    const errMsg = isAbort
      ? `AI scan timed out after ${totalTimeoutSeconds}s`
      : (lastError instanceof Error ? lastError.message : 'AI service temporarily busy on Google Cloud. Please try again shortly.');

    void this.prisma.auditLog.create({
      data: {
        actorAccountId: actorAccountId || null,
        action: 'GEMINI_SCAN_REJECTED',
        targetType: 'AI_SERVICE',
        outcome: 'FAILURE',
        summary: `Gemini receipt scan rejected: ${errMsg}`,
        metadata: {
          candidatesAttempted: attemptIndex,
          totalDurationMs: Date.now() - startTime,
          error: errMsg,
          timedOut: isAbort,
        },
      },
    }).catch(() => {});

    throw new BadRequestException(errMsg);
  }
}
