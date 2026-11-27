import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { Prisma, WageRecordType } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { UpsertWageProfileDto } from './dto/wage-profile.dto.js';
import {
  BatchCreateDailyWagesDto,
  CheckConflictItemDto,
  CreateDailyWageDto,
  UpdateDailyWageDto,
} from './dto/daily-wage.dto.js';
import { RecordWagePaymentDto } from './dto/wage-payment.dto.js';
import {
  DailyWageListQueryDto,
  WagePaymentListQueryDto,
  WagesDashboardQueryDto,
  WageStatementQueryDto,
} from './dto/wage-query.dto.js';

export function toNumber(val: unknown): number {
  if (val === null || val === undefined) return 0;
  if (typeof val === 'number') return val;
  if (typeof val === 'object' && 'toNumber' in (val as Record<string, unknown>)) {
    return (val as { toNumber: () => number }).toNumber();
  }
  const parsed = Number(val);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function round2(num: number): number {
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

export interface WageLedgerEntry {
  id: string;
  date: string;
  employeeId: string;
  employeeName: string;
  employeeNumber: string;
  projectName?: string | null;
  type: string;
  description: string;
  hoursWorked?: number;
  credit: number; // Accrued earning
  debit: number;  // Disbursed payment
  balance: number; // Running balance
  reference?: string | null;
  remarks?: string | null;
}

@Injectable()
export class WagesService {
  constructor(private readonly prisma: PrismaService) {}

  // ─── 1. WAGE PROFILE MANAGEMENT ─────────────────────────────────

  async getProfile(employeeId: string) {
    const profile = await this.prisma.employeeWageProfile.findUnique({
      where: { employeeId },
      include: {
        employee: {
          select: {
            id: true,
            employeeNumber: true,
            name: true,
            role: true,
            jobType: true,
            status: true,
          },
        },
      },
    });

    if (!profile) return null;

    return {
      ...profile,
      hourlyRate: toNumber(profile.hourlyRate),
      standardDailyHours: toNumber(profile.standardDailyHours),
      overtimeHourlyRate: profile.overtimeHourlyRate ? toNumber(profile.overtimeHourlyRate) : null,
      openingBalance: toNumber(profile.openingBalance),
      openingBalanceDate: profile.openingBalanceDate
        ? profile.openingBalanceDate.toISOString().split('T')[0]
        : null,
    };
  }

  async getOrCreateProfile(employeeId: string) {
    let profile = await this.prisma.employeeWageProfile.findUnique({
      where: { employeeId },
    });

    if (!profile) {
      profile = await this.prisma.employeeWageProfile.create({
        data: {
          employeeId,
          hourlyRate: 0,
          standardDailyHours: 8,
          openingBalance: 0,
        },
      });
    }

    return profile;
  }

  async upsertProfile(dto: UpsertWageProfileDto, _actorId?: string) {
    const employee = await this.prisma.employee.findUnique({
      where: { id: dto.employeeId },
    });

    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    const data: Prisma.EmployeeWageProfileCreateInput = {
      employee: { connect: { id: dto.employeeId } },
      hourlyRate: dto.hourlyRate,
      standardDailyHours: dto.standardDailyHours ?? 8,
      overtimeHourlyRate: dto.overtimeHourlyRate ?? null,
      openingBalance: dto.openingBalance ?? 0,
      openingBalanceDate: dto.openingBalanceDate ? new Date(dto.openingBalanceDate) : null,
      paymentMethod: dto.paymentMethod || 'Bank Transfer',
      bankName: dto.bankName ?? null,
      ifscCode: dto.ifscCode ?? null,
      accountNumber: dto.accountNumber ?? null,
      notes: dto.notes ?? null,
    };

    const profile = await this.prisma.employeeWageProfile.upsert({
      where: { employeeId: dto.employeeId },
      create: data,
      update: {
        hourlyRate: dto.hourlyRate,
        standardDailyHours: dto.standardDailyHours ?? 8,
        overtimeHourlyRate: dto.overtimeHourlyRate ?? null,
        openingBalance: dto.openingBalance ?? 0,
        openingBalanceDate: dto.openingBalanceDate ? new Date(dto.openingBalanceDate) : null,
        paymentMethod: dto.paymentMethod || 'Bank Transfer',
        bankName: dto.bankName ?? null,
        ifscCode: dto.ifscCode ?? null,
        accountNumber: dto.accountNumber ?? null,
        notes: dto.notes ?? null,
      },
    });

    return {
      ...profile,
      hourlyRate: toNumber(profile.hourlyRate),
      standardDailyHours: toNumber(profile.standardDailyHours),
      overtimeHourlyRate: profile.overtimeHourlyRate ? toNumber(profile.overtimeHourlyRate) : null,
      openingBalance: toNumber(profile.openingBalance),
      openingBalanceDate: profile.openingBalanceDate
        ? profile.openingBalanceDate.toISOString().split('T')[0]
        : null,
    };
  }

  // ─── 2. DASHBOARD & KPIS ──────────────────────────────────────────

  async getDashboard(query: WagesDashboardQueryDto) {
    const now = new Date();
    const year = query.year ? Number(query.year) : now.getFullYear();
    const month = query.month ? Number(query.month) : now.getMonth() + 1;

    const startOfMonth = new Date(Date.UTC(year, month - 1, 1));
    const endOfMonth = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));

    const wageOrConditions: Prisma.EmployeeWhereInput[] = [
      { wageProfile: { isNot: null } },
      { dailyWageEntries: { some: {} } },
      { wageRecords: { some: {} } },
      { expensesReceived: { some: { categoryKey: { equals: 'Wages', mode: 'insensitive' } } } },
    ];

    const employeeWhere: Prisma.EmployeeWhereInput = {
      deletedAt: null,
      OR: wageOrConditions,
    };

    if (query.search?.trim()) {
      const q = query.search.trim();
      const num = Number(q);
      const orList: Prisma.EmployeeWhereInput[] = [
        { name: { contains: q, mode: 'insensitive' } },
        { role: { contains: q, mode: 'insensitive' } },
      ];
      if (!Number.isNaN(num)) {
        orList.push({ employeeNumber: num });
      }
      const cleaned = q.replace(/^RCX0*/i, '');
      const cleanedNum = Number(cleaned);
      if (!Number.isNaN(cleanedNum) && cleanedNum > 0) {
        orList.push({ employeeNumber: cleanedNum });
      }
      employeeWhere.AND = [{ OR: orList }];
    }

    // Fetch employees that have wage profiles or are technicians/site staff
    const employees = await this.prisma.employee.findMany({
      where: employeeWhere,
      include: {
        wageProfile: true,
        dailyWageEntries: {
          where: {
            date: {
              gte: startOfMonth,
              lte: endOfMonth,
            },
            ...(query.projectId ? { projectId: query.projectId } : {}),
          },
          include: {
            project: { select: { id: true, name: true, projectId: true } },
          },
        },
      },
      orderBy: { employeeNumber: 'asc' },
    });

    // Payout expenses for Wages
    const wageExpensesAll = await this.prisma.expenseRecord.findMany({
      where: {
        categoryKey: { equals: 'Wages', mode: 'insensitive' },
        deletedAt: null,
        status: { not: 'REJECTED' },
      },
      select: {
        id: true,
        recipientEmployeeId: true,
        amount: true,
        date: true,
      },
    });

    // All daily entries all-time for accurate running balance
    const allDailyEntries = await this.prisma.dailyWageEntry.findMany({
      select: {
        id: true,
        employeeId: true,
        grossWage: true,
        netWage: true,
        totalHours: true,
      },
    });

    const allTimeEarnedByEmp: Record<string, number> = {};
    const allTimeHoursByEmp: Record<string, number> = {};
    for (const d of allDailyEntries) {
      allTimeEarnedByEmp[d.employeeId] = (allTimeEarnedByEmp[d.employeeId] || 0) + toNumber(d.netWage);
      allTimeHoursByEmp[d.employeeId] = (allTimeHoursByEmp[d.employeeId] || 0) + toNumber(d.totalHours);
    }

    const allTimePaidByEmp: Record<string, number> = {};
    const monthPaidByEmp: Record<string, number> = {};
    for (const exp of wageExpensesAll) {
      if (!exp.recipientEmployeeId) continue;
      const amt = toNumber(exp.amount);
      allTimePaidByEmp[exp.recipientEmployeeId] = (allTimePaidByEmp[exp.recipientEmployeeId] || 0) + amt;
      const expDate = new Date(exp.date);
      if (expDate >= startOfMonth && expDate <= endOfMonth) {
        monthPaidByEmp[exp.recipientEmployeeId] = (monthPaidByEmp[exp.recipientEmployeeId] || 0) + amt;
      }
    }

    let totalMonthGrossWages = 0;
    let totalMonthNetWages = 0;
    let totalMonthHours = 0;
    let totalMonthPaid = 0;
    let totalOutstandingDue = 0;
    let activeTechnicians = 0;

    const list = employees
      .filter((emp) => {
        // Show if has wageProfile, has entries this month, or has non-zero balance
        const allEarned = allTimeEarnedByEmp[emp.id] || 0;
        const allPaid = allTimePaidByEmp[emp.id] || 0;
        const opening = emp.wageProfile ? toNumber(emp.wageProfile.openingBalance) : 0;
        const hasActivity = emp.wageProfile !== null || emp.dailyWageEntries.length > 0 || (allEarned + opening - allPaid) !== 0;
        return hasActivity;
      })
      .map((emp) => {
        const hourlyRate = emp.wageProfile ? toNumber(emp.wageProfile.hourlyRate) : 0;
        const standardDailyHours = emp.wageProfile ? toNumber(emp.wageProfile.standardDailyHours) : 8;
        const openingBalance = emp.wageProfile ? toNumber(emp.wageProfile.openingBalance) : 0;

        let monthGrossWage = 0;
        let monthNetWage = 0;
        let monthHours = 0;
        let monthDaysWorked = emp.dailyWageEntries.length;

        for (const entry of emp.dailyWageEntries) {
          monthGrossWage += toNumber(entry.grossWage);
          monthNetWage += toNumber(entry.netWage);
          monthHours += toNumber(entry.totalHours);
        }

        const monthPaid = monthPaidByEmp[emp.id] || 0;
        const allEarned = allTimeEarnedByEmp[emp.id] || 0;
        const allPaid = allTimePaidByEmp[emp.id] || 0;
        const allHours = allTimeHoursByEmp[emp.id] || 0;
        const netDue = round2(openingBalance + allEarned - allPaid);

        totalMonthGrossWages += monthGrossWage;
        totalMonthNetWages += monthNetWage;
        totalMonthHours += monthHours;
        totalMonthPaid += monthPaid;
        totalOutstandingDue += netDue;
        if (monthDaysWorked > 0 || emp.wageProfile) {
          activeTechnicians++;
        }

        return {
          employeeId: emp.id,
          employeeNumber: emp.employeeNumber,
          formattedId: `RCX${String(emp.employeeNumber).padStart(5, '0')}`,
          name: emp.name,
          role: emp.role,
          jobType: emp.jobType,
          status: emp.status || 'Working',
          hourlyRate,
          standardDailyHours,
          openingBalance,
          openingBalanceDate: emp.wageProfile?.openingBalanceDate
            ? emp.wageProfile.openingBalanceDate.toISOString().split('T')[0]
            : null,
          paymentMethod: emp.wageProfile?.paymentMethod || 'Bank Transfer',
          bankName: emp.wageProfile?.bankName ?? null,
          ifscCode: emp.wageProfile?.ifscCode ?? null,
          accountNumber: emp.wageProfile?.accountNumber ?? null,
          monthDaysWorked,
          monthHours: round2(monthHours),
          payrollThisMonth: round2(monthGrossWage),
          paidThisMonth: round2(monthPaid),
          netAmount: round2(openingBalance + allEarned),
          paidAmount: round2(allPaid),
          dueAmount: netDue,
          netWorkedAllTime: round2(allHours),
          monthGrossWage: round2(monthGrossWage),
          monthNetWage: round2(monthNetWage),
          totalEarnedAllTime: round2(allEarned),
          totalPaidAllTime: round2(allPaid),
          netDue,
        };
      });

    return {
      period: { year, month },
      kpis: {
        totalGrossWages: round2(totalMonthGrossWages),
        totalNetWages: round2(totalMonthNetWages),
        totalPaid: round2(totalMonthPaid),
        totalOutstandingDue: round2(totalOutstandingDue),
        totalHoursWorked: round2(totalMonthHours),
        activeTechniciansCount: activeTechnicians,
      },
      technicians: list,
    };
  }

  // ─── 3. DAILY WAGE ENTRIES ────────────────────────────────────────

  async getDailyWages(query: DailyWageListQueryDto) {
    const where: Prisma.DailyWageEntryWhereInput = {};

    if (query.employeeId) where.employeeId = query.employeeId;
    if (query.projectId) where.projectId = query.projectId;

    if (query.date) {
      where.date = new Date(query.date);
    } else if (query.startDate || query.endDate) {
      where.date = {};
      if (query.startDate) where.date.gte = new Date(query.startDate);
      if (query.endDate) where.date.lte = new Date(query.endDate);
    } else if (query.year && query.month) {
      const year = Number(query.year);
      const month = Number(query.month);
      where.date = {
        gte: new Date(Date.UTC(year, month - 1, 1)),
        lte: new Date(Date.UTC(year, month, 0, 23, 59, 59, 999)),
      };
    }

    if (query.search?.trim()) {
      const q = query.search.trim();
      const num = Number(q);
      const empOr: Prisma.EmployeeWhereInput[] = [
        { name: { contains: q, mode: 'insensitive' } },
        { role: { contains: q, mode: 'insensitive' } },
      ];
      if (!Number.isNaN(num)) empOr.push({ employeeNumber: num });
      const cleaned = q.replace(/^RCX0*/i, '');
      const cleanedNum = Number(cleaned);
      if (!Number.isNaN(cleanedNum) && cleanedNum > 0) empOr.push({ employeeNumber: cleanedNum });

      where.employee = { OR: empOr };
    }

    const entries = await this.prisma.dailyWageEntry.findMany({
      where,
      include: {
        employee: {
          select: {
            id: true,
            employeeNumber: true,
            name: true,
            role: true,
            jobType: true,
          },
        },
        project: {
          select: {
            id: true,
            projectId: true,
            name: true,
          },
        },
      },
      orderBy: [{ date: 'desc' }, { employee: { employeeNumber: 'asc' } }],
    });

    return entries.map((e) => ({
      ...e,
      date: e.date.toISOString().split('T')[0],
      hourlyRate: toNumber(e.hourlyRate),
      standardHours: toNumber(e.standardHours),
      overtimeHours: toNumber(e.overtimeHours),
      totalHours: toNumber(e.totalHours),
      standardWage: toNumber(e.standardWage),
      overtimePay: toNumber(e.overtimePay),
      offDayPay: toNumber(e.offDayPay),
      adjustment: toNumber(e.adjustment),
      penalties: toNumber(e.penalties),
      grossWage: toNumber(e.grossWage),
      advanceDeduction: toNumber(e.advanceDeduction),
      fundPenalty: toNumber(e.fundPenalty),
      netWage: toNumber(e.netWage),
      formattedId: `RCX${String(e.employee.employeeNumber).padStart(5, '0')}`,
    }));
  }

  async createDailyWage(dto: CreateDailyWageDto, actorId?: string) {
    const isUuid = (val?: string) => !!val && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val.trim());

    let employeeId: string | null = null;
    if (dto.employeeId && isUuid(dto.employeeId)) {
      const emp = await this.prisma.employee.findUnique({
        where: { id: dto.employeeId.trim() },
        select: { id: true },
      });
      if (emp) employeeId = emp.id;
    } else if (dto.employeeId && /^rcx\d+$/i.test(dto.employeeId.trim())) {
      const num = parseInt(dto.employeeId.trim().replace(/^rcx0*/i, ''), 10);
      if (!isNaN(num)) {
        const emp = await this.prisma.employee.findFirst({
          where: { employeeNumber: num },
          select: { id: true },
        });
        if (emp) employeeId = emp.id;
      }
    }

    if (!employeeId && dto.employeeNumber) {
      const emp = await this.prisma.employee.findFirst({
        where: { employeeNumber: Number(dto.employeeNumber) },
        select: { id: true },
      });
      if (emp) {
        employeeId = emp.id;
      }
    } else if (!employeeId && dto.employeeName) {
      const emp = await this.prisma.employee.findFirst({
        where: { name: { equals: dto.employeeName.trim(), mode: 'insensitive' } },
        select: { id: true },
      });
      if (emp) {
        employeeId = emp.id;
      }
    }

    if (!employeeId) {
      const empIdentifier = dto.employeeNumber
        ? `RCX${String(dto.employeeNumber).padStart(5, '0')}`
        : (dto.employeeName || 'Unknown');
      throw new BadRequestException(
        `Employee '${empIdentifier}' not found in Employee Register. Please create this employee in the Employee Register first before logging wages.`
      );
    }

    const profile = await this.getOrCreateProfile(employeeId);

    const hourlyRate = dto.hourlyRate !== undefined ? dto.hourlyRate : toNumber(profile.hourlyRate);
    const standardHours = dto.standardHours;
    const overtimeHours = dto.overtimeHours ?? 0;
    const totalHours = round2(standardHours + overtimeHours);

    const standardWage = round2(standardHours * hourlyRate);
    const otRate = profile.overtimeHourlyRate ? toNumber(profile.overtimeHourlyRate) : hourlyRate;
    const overtimePay = dto.overtimePay !== undefined ? dto.overtimePay : round2(overtimeHours * otRate);
    const offDayPay = dto.offDayPay ?? 0;
    const adjustment = dto.adjustment ?? 0;
    const penalties = dto.penalties ?? 0;

    const grossWage = round2(standardWage + overtimePay + offDayPay + adjustment - penalties);
    const advanceDeduction = dto.advanceDeduction ?? 0;
    const fundPenalty = dto.fundPenalty ?? 0;
    const netWage = round2(grossWage - advanceDeduction - fundPenalty);

    const entryDate = new Date(dto.date);
    const y = entryDate.getUTCFullYear();
    const m = entryDate.getUTCMonth();
    const d = entryDate.getUTCDate();
    const startOfDay = new Date(Date.UTC(y, m, d, 0, 0, 0, 0));
    const endOfDay = new Date(Date.UTC(y, m, d, 23, 59, 59, 999));

    // Resolve project to database UUID primary key
    let resolvedProjectId: string | null = null;
    if (dto.projectId && dto.projectId.trim() !== '') {
      const pStr = dto.projectId.trim();
      if (isUuid(pStr)) {
        const p = await this.prisma.project.findUnique({ where: { id: pStr }, select: { id: true } });
        resolvedProjectId = p?.id || null;
      } else {
        const p = await this.prisma.project.findFirst({
          where: {
            OR: [
              { projectId: { equals: pStr, mode: 'insensitive' } },
              { name: { equals: pStr, mode: 'insensitive' } },
            ],
          },
          select: { id: true },
        });
        resolvedProjectId = p?.id || null;
      }
    }

    // Check if an entry already exists for this employee on this date
    const existing = await this.prisma.dailyWageEntry.findFirst({
      where: {
        employeeId,
        date: { gte: startOfDay, lte: endOfDay },
      },
    });

    if (existing) {
      if (dto.allowUpdate) {
        const { employeeId: _e, employeeNumber: _n, ...updateData } = dto;
        return this.updateDailyWage(existing.id, { ...updateData, projectId: resolvedProjectId ?? undefined }, actorId);
      }
      throw new ConflictException(
        `Employee already has a daily wage record for ${dto.date}. Unique daily record is required. Confirm update to overwrite.`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const dailyEntry = await tx.dailyWageEntry.create({
        data: {
          wageProfileId: profile.id,
          employeeId,
          projectId: resolvedProjectId,
          date: entryDate,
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
          fundPenalty,
          netWage,
          remarks: dto.remarks ?? null,
          status: dto.status || 'APPROVED',
          createdByAccountId: actorId ?? null,
        },
      });

      // Also create corresponding WageRecord for unified ledger
      await tx.wageRecord.create({
        data: {
          wageProfileId: profile.id,
          employeeId,
          dailyWageEntryId: dailyEntry.id,
          projectId: resolvedProjectId,
          date: entryDate,
          type: WageRecordType.DAILY_WAGE,
          amount: netWage,
          amountPaid: 0,
          remarks: dto.remarks ?? `Daily Wage (${totalHours} hrs @ ₹${hourlyRate}/hr)`,
          createdByAccountId: actorId ?? null,
        },
      });

      return {
        ...dailyEntry,
        date: dailyEntry.date.toISOString().split('T')[0],
        hourlyRate: toNumber(dailyEntry.hourlyRate),
        standardHours: toNumber(dailyEntry.standardHours),
        overtimeHours: toNumber(dailyEntry.overtimeHours),
        totalHours: toNumber(dailyEntry.totalHours),
        standardWage: toNumber(dailyEntry.standardWage),
        overtimePay: toNumber(dailyEntry.overtimePay),
        offDayPay: toNumber(dailyEntry.offDayPay),
        adjustment: toNumber(dailyEntry.adjustment),
        penalties: toNumber(dailyEntry.penalties),
        grossWage: toNumber(dailyEntry.grossWage),
        advanceDeduction: toNumber(dailyEntry.advanceDeduction),
        fundPenalty: toNumber(dailyEntry.fundPenalty),
        netWage: toNumber(dailyEntry.netWage),
      };
    });
  }

  async batchCreateDailyWages(dto: BatchCreateDailyWagesDto, actorId?: string) {
    const results = [];
    for (const item of dto.entries) {
      try {
        const record = await this.createDailyWage(
          {
            employeeId: item.employeeId,
            date: dto.date,
            projectId: dto.projectId,
            hourlyRate: item.hourlyRate,
            standardHours: item.standardHours,
            overtimeHours: item.overtimeHours,
            adjustment: item.adjustment,
            penalties: item.penalties,
            advanceDeduction: item.advanceDeduction,
            fundPenalty: item.fundPenalty,
            remarks: item.remarks,
          },
          actorId,
        );
        results.push({ success: true, employeeId: item.employeeId, record });
      } catch (err: any) {
        results.push({
          success: false,
          employeeId: item.employeeId,
          error: err.message || 'Failed to record daily wage',
        });
      }
    }
    return results;
  }

  async updateDailyWage(id: string, dto: UpdateDailyWageDto, _actorId?: string) {
    const existing = await this.prisma.dailyWageEntry.findUnique({
      where: { id },
      include: { wageProfile: true },
    });

    if (!existing) {
      throw new NotFoundException('Daily wage entry not found');
    }

    const hourlyRate = dto.hourlyRate !== undefined ? dto.hourlyRate : toNumber(existing.hourlyRate);
    const standardHours = dto.standardHours !== undefined ? dto.standardHours : toNumber(existing.standardHours);
    const overtimeHours = dto.overtimeHours !== undefined ? dto.overtimeHours : toNumber(existing.overtimeHours);
    const totalHours = round2(standardHours + overtimeHours);

    const standardWage = round2(standardHours * hourlyRate);
    const otRate = existing.wageProfile.overtimeHourlyRate
      ? toNumber(existing.wageProfile.overtimeHourlyRate)
      : hourlyRate;
    const overtimePay = dto.overtimePay !== undefined
      ? dto.overtimePay
      : round2(overtimeHours * otRate);

    const offDayPay = dto.offDayPay !== undefined ? dto.offDayPay : toNumber(existing.offDayPay);
    const adjustment = dto.adjustment !== undefined ? dto.adjustment : toNumber(existing.adjustment);
    const penalties = dto.penalties !== undefined ? dto.penalties : toNumber(existing.penalties);

    const grossWage = round2(standardWage + overtimePay + offDayPay + adjustment - penalties);
    const advanceDeduction = dto.advanceDeduction !== undefined
      ? dto.advanceDeduction
      : toNumber(existing.advanceDeduction);
    const fundPenalty = dto.fundPenalty !== undefined
      ? dto.fundPenalty
      : toNumber(existing.fundPenalty);
    const netWage = round2(grossWage - advanceDeduction - fundPenalty);

    const entryDate = dto.date ? new Date(dto.date) : existing.date;

    // Resolve project to database UUID primary key
    let resolvedProjectId: string | null | undefined = undefined;
    if (dto.projectId !== undefined) {
      if (!dto.projectId || dto.projectId.trim() === '') {
        resolvedProjectId = null;
      } else {
        const pStr = dto.projectId.trim();
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(pStr);
        if (isUuid) {
          const p = await this.prisma.project.findUnique({ where: { id: pStr }, select: { id: true } });
          resolvedProjectId = p?.id || null;
        } else {
          const p = await this.prisma.project.findFirst({
            where: {
              OR: [
                { projectId: { equals: pStr, mode: 'insensitive' } },
                { name: { equals: pStr, mode: 'insensitive' } },
              ],
            },
            select: { id: true },
          });
          resolvedProjectId = p?.id || null;
        }
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.dailyWageEntry.update({
        where: { id },
        data: {
          date: entryDate,
          projectId: resolvedProjectId !== undefined ? resolvedProjectId : existing.projectId,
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
          fundPenalty,
          netWage,
          remarks: dto.remarks !== undefined ? dto.remarks : existing.remarks,
          status: dto.status || existing.status,
        },
      });

      // Update linked wage record
      await tx.wageRecord.upsert({
        where: { dailyWageEntryId: id },
        create: {
          wageProfileId: existing.wageProfileId,
          employeeId: existing.employeeId,
          dailyWageEntryId: id,
          projectId: updated.projectId,
          date: entryDate,
          type: WageRecordType.DAILY_WAGE,
          amount: netWage,
          amountPaid: 0,
          remarks: updated.remarks ?? `Daily Wage (${totalHours} hrs @ ₹${hourlyRate}/hr)`,
        },
        update: {
          date: entryDate,
          projectId: updated.projectId,
          amount: netWage,
          remarks: updated.remarks ?? `Daily Wage (${totalHours} hrs @ ₹${hourlyRate}/hr)`,
        },
      });

      return {
        ...updated,
        date: updated.date.toISOString().split('T')[0],
        hourlyRate: toNumber(updated.hourlyRate),
        standardHours: toNumber(updated.standardHours),
        overtimeHours: toNumber(updated.overtimeHours),
        totalHours: toNumber(updated.totalHours),
        standardWage: toNumber(updated.standardWage),
        overtimePay: toNumber(updated.overtimePay),
        offDayPay: toNumber(updated.offDayPay),
        adjustment: toNumber(updated.adjustment),
        penalties: toNumber(updated.penalties),
        grossWage: toNumber(updated.grossWage),
        advanceDeduction: toNumber(updated.advanceDeduction),
        fundPenalty: toNumber(updated.fundPenalty),
        netWage: toNumber(updated.netWage),
      };
    });
  }

  async deleteDailyWage(id: string, _actorId?: string) {
    const existing = await this.prisma.dailyWageEntry.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException('Daily wage entry not found');
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.wageRecord.deleteMany({
        where: { dailyWageEntryId: id },
      });
      return tx.dailyWageEntry.delete({
        where: { id },
      });
    });
  }

  // ─── 4. WAGE DISBURSEMENTS & EXPENSES ─────────────────────────────

  async recordPayment(dto: RecordWagePaymentDto, actorId?: string) {
    const employee = await this.prisma.employee.findUnique({
      where: { id: dto.employeeId },
      include: { wageProfile: true },
    });

    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    const profile = await this.getOrCreateProfile(dto.employeeId);
    const pDate = new Date(dto.paymentDate);

    return this.prisma.$transaction(async (tx) => {
      // 1. Expense Record in company general ledger under category 'Wages'
      const expense = await tx.expenseRecord.create({
        data: {
          categoryKey: 'Wages',
          recipientEmployeeId: dto.employeeId,
          recipientName: employee.name,
          date: pDate,
          amount: dto.amountPaid,
          paymentMode: dto.paymentMode || 'Bank Transfer',
          particular: dto.remarks || `Wage Disbursement for ${employee.name}`,
          remarks: dto.remarks ?? null,
          status: 'APPROVED',
          createdByAccountId: actorId ?? null,
        },
      });

      // 2. Wage Record in Wages ledger
      const wageRecord = await tx.wageRecord.create({
        data: {
          wageProfileId: profile.id,
          employeeId: dto.employeeId,
          projectId: dto.projectId ?? null,
          date: pDate,
          type: WageRecordType.PAYMENT,
          amount: 0,
          amountPaid: dto.amountPaid,
          paymentMethod: dto.paymentMode || 'Bank Transfer',
          referenceNumber: dto.referenceNumber ?? expense.code ?? null,
          remarks: dto.remarks ?? `Disbursement to ${employee.name}`,
          createdByAccountId: actorId ?? null,
        },
      });

      return {
        id: expense.id,
        wageRecordId: wageRecord.id,
        employeeId: dto.employeeId,
        paymentDate: expense.date.toISOString().split('T')[0],
        amountPaid: toNumber(expense.amount),
        paymentMode: expense.paymentMode,
        referenceNumber: dto.referenceNumber ?? expense.code ?? null,
        remarks: expense.remarks,
      };
    });
  }

  async getPaymentsList(query: WagePaymentListQueryDto) {
    const where: Prisma.ExpenseRecordWhereInput = {
      categoryKey: { equals: 'Wages', mode: 'insensitive' },
      deletedAt: null,
      status: { not: 'REJECTED' },
    };
    if (query.employeeId) where.recipientEmployeeId = query.employeeId;
    if (query.paymentMode) where.paymentMode = query.paymentMode;

    if (query.startDate || query.endDate) {
      where.date = {};
      if (query.startDate) where.date.gte = new Date(query.startDate);
      if (query.endDate) where.date.lte = new Date(query.endDate);
    }

    const expenses = await this.prisma.expenseRecord.findMany({
      where,
      include: {
        recipientEmployee: {
          select: {
            id: true,
            employeeNumber: true,
            name: true,
            role: true,
          },
        },
      },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    });

    return expenses.map((exp) => ({
      id: exp.id,
      employeeId: exp.recipientEmployeeId,
      paymentDate: exp.date.toISOString().split('T')[0],
      amountPaid: toNumber(exp.amount),
      paymentMode: exp.paymentMode || 'Bank Transfer',
      referenceNumber: exp.code ?? null,
      remarks: exp.remarks ?? exp.particular ?? 'Wage Disbursement',
      status: exp.status,
      employee: exp.recipientEmployee
        ? {
            id: exp.recipientEmployee.id,
            employeeNumber: exp.recipientEmployee.employeeNumber,
            name: exp.recipientEmployee.name,
            role: exp.recipientEmployee.role,
          }
        : null,
      formattedId: exp.recipientEmployee
        ? `RCX${String(exp.recipientEmployee.employeeNumber).padStart(5, '0')}`
        : '',
    }));
  }

  async deletePayment(id: string, _actorId?: string) {
    const expense = await this.prisma.expenseRecord.findUnique({
      where: { id },
    });

    if (!expense) {
      throw new NotFoundException('Disbursement record not found');
    }

    return this.prisma.$transaction(async (tx) => {
      // Soft-delete expense
      await tx.expenseRecord.update({
        where: { id },
        data: { deletedAt: new Date() },
      });

      // Also clean up any corresponding WageRecord of type PAYMENT for this employee on this date with this amount
      if (expense.recipientEmployeeId) {
        await tx.wageRecord.deleteMany({
          where: {
            employeeId: expense.recipientEmployeeId,
            type: WageRecordType.PAYMENT,
            amountPaid: expense.amount,
            date: expense.date,
          },
        });
      }

      return { success: true };
    });
  }

  // ─── 5. UNIFIED STATEMENT & RUNNING BALANCE LEDGER ───────────────

  async getStatement(query: WageStatementQueryDto) {
    const employee = query.employeeId
      ? await this.prisma.employee.findUnique({
          where: { id: query.employeeId },
          include: { wageProfile: true },
        })
      : null;

    if (query.employeeId && !employee) {
      throw new NotFoundException('Employee not found');
    }

    const wageRecordWhere: Prisma.WageRecordWhereInput = {
      type: WageRecordType.DAILY_WAGE,
    };
    if (query.employeeId) {
      wageRecordWhere.employeeId = query.employeeId;
    }

    if (query.startDate || query.endDate) {
      wageRecordWhere.date = {};
      if (query.startDate) wageRecordWhere.date.gte = new Date(query.startDate);
      if (query.endDate) wageRecordWhere.date.lte = new Date(query.endDate);
    }

    const records = await this.prisma.wageRecord.findMany({
      where: wageRecordWhere,
      include: {
        employee: {
          select: {
            id: true,
            employeeNumber: true,
            name: true,
          },
        },
        project: {
          select: {
            id: true,
            projectId: true,
            name: true,
          },
        },
        dailyWageEntry: {
          select: {
            totalHours: true,
            hourlyRate: true,
          },
        },
      },
      orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
    });

    // Payout disbursements derived from ExpenseRecord (Category: Wages)
    const expenseWhere: Prisma.ExpenseRecordWhereInput = {
      categoryKey: { equals: 'Wages', mode: 'insensitive' },
      deletedAt: null,
      status: { not: 'REJECTED' },
    };
    if (query.employeeId) {
      expenseWhere.recipientEmployeeId = query.employeeId;
    }
    if (query.startDate || query.endDate) {
      expenseWhere.date = {};
      if (query.startDate) expenseWhere.date.gte = new Date(query.startDate);
      if (query.endDate) expenseWhere.date.lte = new Date(query.endDate);
    }

    const wageExpenses = await this.prisma.expenseRecord.findMany({
      where: expenseWhere,
      include: {
        recipientEmployee: {
          select: {
            id: true,
            employeeNumber: true,
            name: true,
          },
        },
        project: {
          select: {
            id: true,
            projectId: true,
            name: true,
          },
        },
      },
      orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
    });

    const openingBalance = employee?.wageProfile ? toNumber(employee.wageProfile.openingBalance) : 0;
    const openingBalanceDate = employee?.wageProfile?.openingBalanceDate
      ? employee.wageProfile.openingBalanceDate.toISOString().split('T')[0]
      : (employee?.wageProfile?.createdAt ? employee.wageProfile.createdAt.toISOString().split('T')[0] : 'Historical');
    let runningBalance = openingBalance;

    const entries: WageLedgerEntry[] = [];

    if (openingBalance !== 0 && employee) {
      entries.push({
        id: `opening-${employee.id}`,
        date: openingBalanceDate,
        employeeId: employee.id,
        employeeName: employee.name,
        employeeNumber: `RCX${String(employee.employeeNumber).padStart(5, '0')}`,
        type: 'OPENING_BALANCE',
        description: 'Opening Balance Offset',
        credit: openingBalance > 0 ? openingBalance : 0,
        debit: openingBalance < 0 ? Math.abs(openingBalance) : 0,
        balance: runningBalance,
      });
    }

    // Merge wage records and expense disbursements chronologically
    type RawEntry = {
      sortTime: number;
      entry: WageLedgerEntry;
    };

    const rawList: RawEntry[] = [];

    for (const r of records) {
      const credit = toNumber(r.amount);
      const projectName = r.project ? `${r.project.projectId ? r.project.projectId + ' - ' : ''}${r.project.name}` : null;
      rawList.push({
        sortTime: new Date(r.date).getTime(),
        entry: {
          id: r.id,
          date: r.date.toISOString().split('T')[0],
          employeeId: r.employeeId,
          employeeName: r.employee.name,
          employeeNumber: `RCX${String(r.employee.employeeNumber).padStart(5, '0')}`,
          projectName,
          type: r.type,
          description: `Daily Wage Work (${toNumber(r.dailyWageEntry?.totalHours)} hrs @ ₹${toNumber(r.dailyWageEntry?.hourlyRate)}/hr)`,
          hoursWorked: r.dailyWageEntry ? toNumber(r.dailyWageEntry.totalHours) : undefined,
          credit,
          debit: 0,
          balance: 0,
          reference: r.referenceNumber,
          remarks: r.remarks,
        },
      });
    }

    for (const exp of wageExpenses) {
      const debit = toNumber(exp.amount);
      const emp = exp.recipientEmployee || employee;
      const projectName = exp.project ? `${exp.project.projectId ? exp.project.projectId + ' - ' : ''}${exp.project.name}` : null;
      rawList.push({
        sortTime: new Date(exp.date).getTime() + 1, // Sort payout after work on same date
        entry: {
          id: exp.id,
          date: exp.date.toISOString().split('T')[0],
          employeeId: exp.recipientEmployeeId || employee?.id || '',
          employeeName: emp?.name || exp.recipientName || 'Technician',
          employeeNumber: emp ? `RCX${String(emp.employeeNumber).padStart(5, '0')}` : '',
          projectName,
          type: 'PAYMENT',
          description: `Wage Disbursement (${exp.paymentMode || 'Bank Transfer'})`,
          credit: 0,
          debit,
          balance: 0,
          reference: exp.code,
          remarks: exp.remarks || exp.particular,
        },
      });
    }

    rawList.sort((a, b) => a.sortTime - b.sortTime);

    for (const item of rawList) {
      runningBalance = round2(runningBalance + item.entry.credit - item.entry.debit);
      item.entry.balance = runningBalance;
      entries.push(item.entry);
    }

    const totalCredits = round2(entries.reduce((acc, t) => acc + t.credit, 0));
    const totalDebits = round2(entries.reduce((acc, t) => acc + t.debit, 0));

    return {
      employee: employee
        ? {
            id: employee.id,
            employeeNumber: employee.employeeNumber,
            formattedId: `RCX${String(employee.employeeNumber).padStart(5, '0')}`,
            name: employee.name,
            role: employee.role,
            openingBalance,
            openingBalanceDate: employee.wageProfile?.openingBalanceDate
              ? employee.wageProfile.openingBalanceDate.toISOString().split('T')[0]
              : null,
            hourlyRate: employee.wageProfile ? toNumber(employee.wageProfile.hourlyRate) : 0,
            standardDailyHours: employee.wageProfile ? toNumber(employee.wageProfile.standardDailyHours) : 8,
          }
        : null,
      openingBalance,
      openingBalanceDate: employee?.wageProfile?.openingBalanceDate
        ? employee.wageProfile.openingBalanceDate.toISOString().split('T')[0]
        : null,
      closingBalance: runningBalance,
      summary: {
        totalCredits,
        totalDebits,
        netBalance: runningBalance,
      },
      entries,
    };
  }

  // ─── 6. EMPLOYEE TIMELINE ─────────────────────────────────────────

  async getTimeline(employeeId: string) {
    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      include: {
        wageProfile: true,
        dailyWageEntries: {
          include: {
            project: { select: { id: true, name: true, projectId: true } },
          },
          orderBy: { date: 'asc' },
        },
      },
    });

    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    const wageExpenses = await this.prisma.expenseRecord.findMany({
      where: {
        categoryKey: { equals: 'Wages', mode: 'insensitive' },
        recipientEmployeeId: employeeId,
        deletedAt: null,
        status: { not: 'REJECTED' },
      },
      orderBy: { date: 'asc' },
    });

    const timeline: any[] = [];

    // 1. Employee Onboarded
    if (employee.joiningDate || employee.createdAt) {
      timeline.push({
        id: `hired-${employee.id}`,
        date: employee.joiningDate
          ? employee.joiningDate.toISOString().split('T')[0]
          : employee.createdAt.toISOString().split('T')[0],
        type: 'HIRED',
        title: 'Joined Company',
        description: `Employee onboarded as ${employee.role || 'Staff Member'}`,
        badgeColor: 'emerald',
      });
    }

    // 2. Opening balance if non-zero
    const openingBalance = employee.wageProfile ? toNumber(employee.wageProfile.openingBalance) : 0;
    if (openingBalance !== 0) {
      timeline.push({
        id: `opening-${employee.id}`,
        date: employee.wageProfile?.openingBalanceDate
          ? employee.wageProfile.openingBalanceDate.toISOString().split('T')[0]
          : (employee.wageProfile?.createdAt ? employee.wageProfile.createdAt.toISOString().split('T')[0] : 'Historical'),
        type: 'OPENING_BALANCE',
        title: 'Opening Balance Offset',
        description: `Pre-system balance offset of ₹${openingBalance.toLocaleString('en-IN')}`,
        amount: openingBalance,
        badgeColor: 'amber',
      });
    }

    // 3. Wage Profile Initial Rate
    if (employee.wageProfile) {
      timeline.push({
        id: `profile-${employee.wageProfile.id}`,
        date: employee.wageProfile.createdAt.toISOString().split('T')[0],
        type: 'RATE_CONFIGURED',
        title: 'Wage Profile Configured',
        description: `Hourly Rate: ₹${toNumber(employee.wageProfile.hourlyRate)}/hr (${toNumber(employee.wageProfile.standardDailyHours)}h std/day)`,
        badgeColor: 'blue',
      });
    }

    // 4. Daily Wage Entries
    for (const d of employee.dailyWageEntries) {
      const proj = d.project ? `${d.project.projectId ? d.project.projectId + ' · ' : ''}${d.project.name}` : 'General Site';
      timeline.push({
        id: d.id,
        date: d.date.toISOString().split('T')[0],
        type: 'DAILY_WAGE',
        title: `Daily Work Log · ${proj}`,
        description: `${toNumber(d.totalHours)} hrs worked (${toNumber(d.standardHours)}h std + ${toNumber(d.overtimeHours)}h OT) @ ₹${toNumber(d.hourlyRate)}/hr`,
        amount: toNumber(d.netWage),
        grossAmount: toNumber(d.grossWage),
        badgeColor: 'purple',
      });
    }

    // 5. Disbursements
    for (const exp of wageExpenses) {
      timeline.push({
        id: exp.id,
        date: exp.date.toISOString().split('T')[0],
        type: 'DISBURSEMENT',
        title: `Wage Disbursement (${exp.paymentMode || 'Bank Transfer'})`,
        description: exp.remarks || exp.particular || 'Wage payment disbursed',
        amount: toNumber(exp.amount),
        referenceNumber: exp.code || null,
        badgeColor: 'emerald',
      });
    }

    // Sort chronologically desc
    timeline.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    return timeline;
  }

  async checkConflicts(items: CheckConflictItemDto[]) {
    if (!items || items.length === 0) return { conflicts: [] };

    // Resolve employeeIds if employeeNumber was provided
    const employeeNumbers = items
      .filter((i) => !i.employeeId && i.employeeNumber)
      .map((i) => Number(i.employeeNumber));
    const empByNum = new Map<number, string>();
    if (employeeNumbers.length > 0) {
      const emps = await this.prisma.employee.findMany({
        where: { employeeNumber: { in: employeeNumbers } },
        select: { id: true, employeeNumber: true },
      });
      emps.forEach((e) => empByNum.set(e.employeeNumber, e.id));
    }

    const conflicts: any[] = [];

    for (const item of items) {
      const employeeId =
        item.employeeId ||
        (item.employeeNumber ? empByNum.get(Number(item.employeeNumber)) : null);
      if (!employeeId || !item.date) continue;

      const dateObj = new Date(item.date);
      if (isNaN(dateObj.getTime())) continue;

      const y = dateObj.getUTCFullYear();
      const m = dateObj.getUTCMonth();
      const d = dateObj.getUTCDate();
      const startOfDay = new Date(Date.UTC(y, m, d, 0, 0, 0, 0));
      const endOfDay = new Date(Date.UTC(y, m, d, 23, 59, 59, 999));

      const existing = await this.prisma.dailyWageEntry.findFirst({
        where: {
          employeeId,
          date: {
            gte: startOfDay,
            lte: endOfDay,
          },
        },
        include: {
          employee: {
            select: { id: true, employeeNumber: true, name: true, role: true },
          },
          project: {
            select: { id: true, projectId: true, name: true },
          },
        },
      });

      if (existing) {
        conflicts.push({
          clientRefId: item.clientRefId,
          employeeId,
          employeeNumber: existing.employee.employeeNumber,
          date: item.date,
          existingEntry: {
            id: existing.id,
            date: existing.date.toISOString().split('T')[0],
            employeeId: existing.employeeId,
            employeeName: existing.employee.name,
            employeeNumber: existing.employee.employeeNumber,
            projectId: existing.projectId,
            projectCode: existing.project?.projectId ?? null,
            projectName: existing.project?.name ?? null,
            hourlyRate: toNumber(existing.hourlyRate),
            standardHours: toNumber(existing.standardHours),
            overtimeHours: toNumber(existing.overtimeHours),
            totalHours: toNumber(existing.totalHours),
            standardWage: toNumber(existing.standardWage),
            overtimePay: toNumber(existing.overtimePay),
            offDayPay: toNumber(existing.offDayPay),
            adjustment: toNumber(existing.adjustment),
            penalties: toNumber(existing.penalties),
            grossWage: toNumber(existing.grossWage),
            advanceDeduction: toNumber(existing.advanceDeduction),
            netWage: toNumber(existing.netWage),
            remarks: existing.remarks,
            status: existing.status,
            createdAt: existing.createdAt.toISOString(),
          },
        });
      }
    }

    return { conflicts };
  }

  // ─── 7. PDF STATEMENT EXPORT ────────────────────────────────────────

  async generateStatementPdf(employeeId: string): Promise<{ buffer: Buffer; filename: string }> {
    const statement = await this.getStatement({ employeeId });
    if (!statement.employee) {
      throw new NotFoundException('Employee statement not found');
    }

    const emp = statement.employee;
    const filename = `Wages_Statement_${emp.name.replace(/[^a-zA-Z0-9]/g, '_')}_${emp.formattedId}.pdf`;

    return new Promise((resolvePromise, rejectPromise) => {
      try {
        const doc = new PDFDocument({
          size: 'A4',
          margins: { top: 28, bottom: 20, left: 32, right: 32 },
          info: {
            Title: `Wages Statement - ${emp.name}`,
            Author: 'RCX Light Pvt. Ltd.',
          },
        });

        const buffers: Buffer[] = [];
        doc.on('data', (c) => buffers.push(c));
        doc.on('end', () => resolvePromise({ buffer: Buffer.concat(buffers), filename }));
        doc.on('error', (err) => rejectPromise(err));

        const pageWidth = 595.28;
        const pageHeight = 841.89;
        const leftMargin = 32;
        const rightMargin = 32;
        const contentWidth = pageWidth - leftMargin - rightMargin; // 531.28

        let currentY = 28;

        const drawHeader = () => {
          doc.roundedRect(leftMargin, currentY, contentWidth, 50, 6).fill('#0f172a');
          doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(13).text('RCX LIGHT PVT. LTD.', leftMargin + 14, currentY + 11);
          doc.font('Helvetica').fontSize(8).fillColor('#94a3b8').text('CIN: U52190BR2021PTC052042 • GSTIN: 10AALCR0047E1ZY • PAN: AALCR0047E', leftMargin + 14, currentY + 28);

          doc.font('Helvetica-Bold').fontSize(10).fillColor('#ffffff').text('WAGES STATEMENT', leftMargin, currentY + 11, { width: contentWidth - 14, align: 'right' });
          doc.font('Helvetica').fontSize(8).fillColor('#94a3b8').text(`Date: ${new Date().toLocaleDateString('en-IN')}`, leftMargin, currentY + 28, { width: contentWidth - 14, align: 'right' });
          currentY += 56;
        };

        drawHeader();

        // Employee Info Box (4 equal columns including Opening Balance)
        doc.roundedRect(leftMargin, currentY, contentWidth, 38, 6).fillAndStroke('#f8fafc', '#e2e8f0');

        const fourthW = contentWidth / 4;
        const openingBalanceText = statement.employee?.openingBalance
          ? `Rs. ${statement.employee.openingBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}${statement.employee.openingBalanceDate ? ` (${statement.employee.openingBalanceDate})` : ''}`
          : 'Rs. 0.00';
        const infoItems = [
          ['Technician / Employee', emp.name],
          ['Employee Code', emp.formattedId],
          ['Role / Hourly Rate', `${emp.role || 'Technician'} (Rs. ${emp.hourlyRate}/hr)`],
          ['Opening Balance', openingBalanceText],
        ];

        infoItems.forEach(([label, val], idx) => {
          const bx = leftMargin + idx * fourthW;
          doc.fillColor('#64748b').font('Helvetica').fontSize(7.5).text(label, bx + 10, currentY + 8);
          doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(8.5).text(val, bx + 10, currentY + 20, { width: fourthW - 12, ellipsis: true });
        });

        currentY += 46;

        // Metric Cards (Soft modern cards)
        const cardGap = 8;
        const metricCardW = (contentWidth - 2 * cardGap) / 3;
        const metricCards = [
          { title: 'TOTAL ACCRUALS / CREDITS', amt: statement.summary.totalCredits, bg: '#f5f3ff', border: '#ddd6fe', textCol: '#5b21b6' },
          { title: 'TOTAL DISBURSEMENTS / DEBITS', amt: statement.summary.totalDebits, bg: '#ecfdf5', border: '#a7f3d0', textCol: '#065f46' },
          { title: 'NET BALANCE DUE', amt: statement.summary.netBalance, bg: '#fffbeb', border: '#fde68a', textCol: '#92400e' },
        ];

        metricCards.forEach((c, idx) => {
          const mx = leftMargin + idx * (metricCardW + cardGap);
          doc.roundedRect(mx, currentY, metricCardW, 36, 6).fillAndStroke(c.bg, c.border);
          doc.fillColor(c.textCol).font('Helvetica-Bold').fontSize(7).text(c.title, mx + 10, currentY + 7);
          doc.fontSize(11).text(`Rs. ${c.amt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, mx + 10, currentY + 19);
        });

        currentY += 44;

        // Table Header
        const colW = {
          date: 58,
          type: 72,
          project: 103,
          desc: 130,
          credit: 56,
          debit: 56,
          balance: 56,
        };

        const drawTableHeader = () => {
          doc.roundedRect(leftMargin, currentY, contentWidth, 18, 4).fill('#f1f5f9');
          doc.fillColor('#334155').font('Helvetica-Bold').fontSize(7);
          let cx = leftMargin;
          doc.text('Date', cx + 6, currentY + 5, { width: colW.date - 6 });
          cx += colW.date;
          doc.text('Event Type', cx, currentY + 5, { width: colW.type });
          cx += colW.type;
          doc.text('Project / Site', cx, currentY + 5, { width: colW.project });
          cx += colW.project;
          doc.text('Description', cx + 6, currentY + 5, { width: colW.desc - 10 });
          cx += colW.desc;
          doc.text('Credit (+)', cx, currentY + 5, { width: colW.credit - 4, align: 'right' });
          cx += colW.credit;
          doc.text('Debit (-)', cx, currentY + 5, { width: colW.debit - 4, align: 'right' });
          cx += colW.debit;
          doc.text('Balance', cx, currentY + 5, { width: colW.balance - 4, align: 'right' });
          currentY += 18;
        };

        drawTableHeader();

        const rowHeight = 18;
        for (const entry of statement.entries) {
          if (currentY + rowHeight + 35 > pageHeight - 20) {
            doc.addPage();
            currentY = 28;
            drawHeader();
            drawTableHeader();
          }

          doc.rect(leftMargin, currentY, contentWidth, rowHeight).fill(
            statement.entries.indexOf(entry) % 2 === 1 ? '#f8fafc' : '#ffffff'
          );

          let cx = leftMargin;
          doc.fillColor('#0f172a').font('Helvetica').fontSize(6.8);
          doc.text(entry.date, cx + 6, currentY + 5, { width: colW.date - 6 });
          cx += colW.date;

          doc.font('Helvetica-Bold').fontSize(6.5).fillColor(
            entry.type === 'DAILY_WAGE' ? '#6b21a8' : entry.type === 'PAYMENT' ? '#047857' : '#b45309'
          );
          doc.text(entry.type === 'DAILY_WAGE' ? 'DAILY WAGE' : entry.type === 'PAYMENT' ? 'DISBURSEMENT' : entry.type, cx, currentY + 5, { width: colW.type });
          cx += colW.type;

          doc.font('Helvetica').fontSize(6.8).fillColor('#334155');
          doc.text(entry.projectName || '—', cx, currentY + 5, { width: colW.project, ellipsis: true });
          cx += colW.project;

          let desc = entry.description;
          if (
            entry.remarks &&
            !desc.toLowerCase().includes(entry.remarks.toLowerCase())
          ) {
            desc += ` (${entry.remarks})`;
          }
          doc.text(desc, cx + 6, currentY + 5, { width: colW.desc - 10, ellipsis: true });
          cx += colW.desc;

          doc.fillColor('#6b21a8').font('Helvetica-Bold');
          doc.text(entry.credit > 0 ? `Rs. ${entry.credit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—', cx, currentY + 5, { width: colW.credit - 4, align: 'right' });
          cx += colW.credit;

          doc.fillColor('#047857');
          doc.text(entry.debit > 0 ? `Rs. ${entry.debit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—', cx, currentY + 5, { width: colW.debit - 4, align: 'right' });
          cx += colW.debit;

          doc.fillColor('#0f172a');
          doc.text(`Rs. ${entry.balance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, cx, currentY + 5, { width: colW.balance - 4, align: 'right' });

          currentY += rowHeight;
        }

        currentY += 16;
        if (currentY > pageHeight - 30) {
          doc.addPage();
          currentY = 28;
        }

        doc.fillColor('#94a3b8').font('Helvetica-Oblique').fontSize(7).text(
          `Official daily wages statement issued on ${new Date().toLocaleDateString('en-IN')}. Computer-generated record.`,
          leftMargin,
          Math.min(currentY, pageHeight - 25),
          { width: contentWidth, align: 'center' }
        );

        doc.end();
      } catch (e) {
        rejectPromise(e);
      }
    });
  }
}

