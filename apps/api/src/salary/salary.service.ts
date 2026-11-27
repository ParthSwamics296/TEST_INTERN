import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { Prisma, SalaryRecordType } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { UpsertSalaryProfileDto } from './dto/salary-profile.dto.js';
import {
  RecordSalaryUpdateDto,
  RecordTurnoverDto,
} from './dto/salary-event.dto.js';
import {
  BatchProcessPayrollDto,
  CalculatePayrollPreviewDto,
  ProcessPayrollDto,
} from './dto/payroll-run.dto.js';
import { RecordPaymentDto } from './dto/payment.dto.js';
import {
  PaymentListQueryDto,
  PayrollListQueryDto,
  SalaryDashboardQueryDto,
  StatementQueryDto,
} from './dto/salary-query.dto.js';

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

export function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export interface LedgerEntry {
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
}

@Injectable()
export class SalaryService {
  constructor(private readonly prisma: PrismaService) {}

  // ─── 1. DASHBOARD & KPIS ──────────────────────────────────────────

  async getDashboard(query: SalaryDashboardQueryDto) {
    const now = new Date();
    const year = query.year ? Number(query.year) : now.getFullYear();
    const month = query.month ? Number(query.month) : now.getMonth() + 1;

    const employeeWhere: Prisma.EmployeeWhereInput = {
      deletedAt: null,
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
      employeeWhere.OR = orList;
    }

    const employees = await this.prisma.employee.findMany({
      where: employeeWhere,
      include: {
        salaryProfile: true,
        payrollRecords: {
          where: { year, month },
        },
        salaryRecords: {
          where: {
            type: {
              in: [
                SalaryRecordType.HIRED,
                SalaryRecordType.SALARY_UPDATE,
                SalaryRecordType.TURNOVER,
              ],
            },
          },
          orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
        },
      },
      orderBy: { employeeNumber: 'asc' },
    });

    const startOfMonth = new Date(Date.UTC(year, month - 1, 1));
    const endOfMonth = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));

    // Get all salary disbursements in this month derived from ExpenseRecord
    const monthlyPayments = await this.prisma.expenseRecord.findMany({
      where: {
        categoryKey: { equals: 'Salary', mode: 'insensitive' },
        recipientEmployeeId: { not: null },
        deletedAt: null,
        status: { not: 'REJECTED' },
        date: {
          gte: startOfMonth,
          lte: endOfMonth,
        },
      },
      select: {
        recipientEmployeeId: true,
        amount: true,
      },
    });

    const monthlyPaymentsMap = new Map<string, number>();
    for (const p of monthlyPayments) {
      if (!p.recipientEmployeeId) continue;
      const current = monthlyPaymentsMap.get(p.recipientEmployeeId) || 0;
      monthlyPaymentsMap.set(p.recipientEmployeeId, round2(current + toNumber(p.amount)));
    }

    // Lifetime totals for due calculation
    const allPayrollSums = await this.prisma.payrollRecord.groupBy({
      by: ['employeeId'],
      _sum: { toPay: true },
    });
    const payrollSumsMap = new Map<string, number>(
      allPayrollSums.map((s) => [s.employeeId, toNumber(s._sum.toPay)]),
    );

    const allAdjustmentSums = await this.prisma.salaryRecord.groupBy({
      by: ['employeeId'],
      where: { type: SalaryRecordType.ADJUSTMENT },
      _sum: { amount: true },
    });
    const adjustmentSumsMap = new Map<string, number>(
      allAdjustmentSums.map((s) => [s.employeeId, toNumber(s._sum.amount)]),
    );

    // Lifetime disbursements derived directly from ExpenseRecord
    const allPaymentSums = await this.prisma.expenseRecord.groupBy({
      by: ['recipientEmployeeId'],
      where: {
        categoryKey: { equals: 'Salary', mode: 'insensitive' },
        recipientEmployeeId: { not: null },
        deletedAt: null,
        status: { not: 'REJECTED' },
      },
      _sum: { amount: true },
    });
    const paymentSumsMap = new Map<string, number>(
      allPaymentSums
        .filter((s) => s.recipientEmployeeId !== null)
        .map((s) => [s.recipientEmployeeId!, toNumber(s._sum.amount)]),
    );

    let totalMonthlyBaseSalary = 0;
    let payrollGeneratedThisMonth = 0;
    let disbursedThisMonth = 0;
    let totalOutstandingDue = 0;

    const rows = employees.map((emp) => {
      const profile = emp.salaryProfile;
      const baseSalary = profile ? toNumber(profile.baseMonthlySalary) : 0;
      const opening = profile ? toNumber(profile.openingBalance) : 0;

      // Compute effective base salary for this specific (year, month) using hire and turnover records
      const pastLifecycle = emp.salaryRecords.filter((r) => r.date <= endOfMonth);
      let periodBaseSalary = 0;
      let lastSalary = 0;
      let turnedOverDate: Date | null = null;

      if (pastLifecycle.length > 0) {
        for (const r of pastLifecycle) {
          if (r.type === SalaryRecordType.HIRED || r.type === SalaryRecordType.SALARY_UPDATE) {
            if (r.salary) {
              lastSalary = toNumber(r.salary);
            }
            turnedOverDate = null;
          } else if (r.type === SalaryRecordType.TURNOVER) {
            turnedOverDate = r.date;
          }
        }

        if (turnedOverDate && turnedOverDate < startOfMonth) {
          periodBaseSalary = 0;
        } else {
          periodBaseSalary = lastSalary;
        }
      } else if (emp.salaryRecords.length === 0 && profile && toNumber(profile.baseMonthlySalary) > 0) {
        const joining = emp.joiningDate ? new Date(emp.joiningDate) : null;
        const leaving = emp.leavingDate ? new Date(emp.leavingDate) : null;
        if (joining && joining > endOfMonth) {
          periodBaseSalary = 0;
        } else if (leaving && leaving < startOfMonth) {
          periodBaseSalary = 0;
        } else {
          periodBaseSalary = toNumber(profile.baseMonthlySalary);
        }
      }

      const payrollRec = emp.payrollRecords[0] || null;
      const payrollThisMonth = payrollRec ? toNumber(payrollRec.toPay) : 0;
      const isPayrollProcessed = !!payrollRec;
      const paidThisMonth = monthlyPaymentsMap.get(emp.id) || 0;

      const totalAccrued = round2(
        opening +
          (payrollSumsMap.get(emp.id) || 0) +
          (adjustmentSumsMap.get(emp.id) || 0),
      );
      const totalPaid = round2(paymentSumsMap.get(emp.id) || 0);
      const netDue = round2(totalAccrued - totalPaid);

      if (periodBaseSalary > 0) {
        totalMonthlyBaseSalary = round2(totalMonthlyBaseSalary + periodBaseSalary);
      }
      payrollGeneratedThisMonth = round2(payrollGeneratedThisMonth + payrollThisMonth);
      disbursedThisMonth = round2(disbursedThisMonth + paidThisMonth);
      totalOutstandingDue = round2(totalOutstandingDue + netDue);

      return {
        id: emp.id,
        employeeNumber: emp.employeeNumber,
        formattedId: `RCX${String(emp.employeeNumber).padStart(5, '0')}`,
        name: emp.name,
        role: emp.role || 'Unassigned',
        status: emp.status || 'Active',
        salaryDay: profile?.salaryDay ?? 1,
        baseMonthlySalary: baseSalary,
        periodBaseSalary,
        hasActiveSalaryInPeriod: periodBaseSalary > 0,
        missingPayrollInPeriod: periodBaseSalary > 0 && !isPayrollProcessed,
        openingBalance: opening,
        openingBalanceDate: profile?.openingBalanceDate ? profile.openingBalanceDate.toISOString().split('T')[0] : null,
        payrollStatus: isPayrollProcessed ? 'Found' : 'Missing',
        payrollRecordId: payrollRec?.id ?? null,
        payrollThisMonth,
        payrollDetails: payrollRec
          ? {
              fullDays: toNumber(payrollRec.fullDays),
              halfDays: toNumber(payrollRec.halfDays),
              offDays: toNumber(payrollRec.offDays),
              paidLeave: toNumber(payrollRec.paidLeave),
              paidDays: toNumber(payrollRec.paidDays),
              unpaidDays: toNumber(payrollRec.unpaidDays),
              dailyWage: toNumber(payrollRec.dailyWage),
              grossWages: toNumber(payrollRec.grossWages),
              overtime: toNumber(payrollRec.overtime),
              penalties: toNumber(payrollRec.penalties),
              extras: toNumber(payrollRec.extras),
              loanAdvanceDeduction: toNumber(payrollRec.loanAdvanceDeduction),
              fundPenalty: toNumber(payrollRec.fundPenalty),
              arrears: toNumber(payrollRec.arrears),
              toPay: toNumber(payrollRec.toPay),
            }
          : null,
        paidThisMonth,
        totalAccrued,
        totalPaid,
        netDue,
        bankName: profile?.bankName ?? emp.accountNumber ?? null,
        accountNumber: profile?.accountNumber ?? emp.accountNumber ?? null,
        ifscCode: profile?.ifscCode ?? emp.ifscCode ?? null,
      };
    });

    return {
      period: {
        year,
        month,
        totalDaysInMonth: getDaysInMonth(year, month),
      },
      kpis: {
        totalMonthlyBaseSalary,
        payrollGeneratedThisMonth,
        disbursedThisMonth,
        totalOutstandingDue,
      },
      employees: rows,
    };
  }

  // ─── 2. SALARY PROFILE ────────────────────────────────────────────

  async getProfile(employeeId: string) {
    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      include: {
        salaryProfile: true,
      },
    });

    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    return {
      employee: {
        id: employee.id,
        employeeNumber: employee.employeeNumber,
        name: employee.name,
        role: employee.role,
        status: employee.status,
      },
      profile: employee.salaryProfile
        ? {
            ...employee.salaryProfile,
            baseMonthlySalary: toNumber(employee.salaryProfile.baseMonthlySalary),
            openingBalance: toNumber(employee.salaryProfile.openingBalance),
            openingBalanceDate: employee.salaryProfile.openingBalanceDate
              ? employee.salaryProfile.openingBalanceDate.toISOString().split('T')[0]
              : null,
          }
        : null,
    };
  }

  async upsertProfile(dto: UpsertSalaryProfileDto, actorId?: string) {
    const employee = await this.prisma.employee.findUnique({
      where: { id: dto.employeeId },
      include: { salaryProfile: true },
    });

    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    const data: Prisma.EmployeeSalaryProfileCreateInput = {
      employee: { connect: { id: dto.employeeId } },
      baseMonthlySalary: dto.baseMonthlySalary,
      openingBalance: dto.openingBalance ?? 0,
      openingBalanceDate: dto.openingBalanceDate ? new Date(dto.openingBalanceDate) : null,
      salaryDay: dto.salaryDay ?? 1,
      paymentMethod: dto.paymentMethod ?? 'Bank Transfer',
      bankName: dto.bankName ?? null,
      ifscCode: dto.ifscCode ?? null,
      accountNumber: dto.accountNumber ?? null,
      uan: dto.uan ?? null,
      pfNumber: dto.pfNumber ?? null,
      esicNumber: dto.esicNumber ?? null,
      notes: dto.notes ?? null,
    };

    let profile;
    if (employee.salaryProfile) {
      profile = await this.prisma.employeeSalaryProfile.update({
        where: { id: employee.salaryProfile.id },
        data: {
          baseMonthlySalary: dto.baseMonthlySalary,
          ...(dto.openingBalance !== undefined && { openingBalance: dto.openingBalance }),
          ...(dto.openingBalanceDate !== undefined && {
            openingBalanceDate: dto.openingBalanceDate ? new Date(dto.openingBalanceDate) : null,
          }),
          ...(dto.salaryDay !== undefined && { salaryDay: dto.salaryDay }),
          ...(dto.paymentMethod && { paymentMethod: dto.paymentMethod }),
          ...(dto.bankName !== undefined && { bankName: dto.bankName }),
          ...(dto.ifscCode !== undefined && { ifscCode: dto.ifscCode }),
          ...(dto.accountNumber !== undefined && { accountNumber: dto.accountNumber }),
          ...(dto.uan !== undefined && { uan: dto.uan }),
          ...(dto.pfNumber !== undefined && { pfNumber: dto.pfNumber }),
          ...(dto.esicNumber !== undefined && { esicNumber: dto.esicNumber }),
          ...(dto.notes !== undefined && { notes: dto.notes }),
        },
      });
    } else {
      profile = await this.prisma.employeeSalaryProfile.create({
        data,
      });

      // Log initial record
      await this.prisma.salaryRecord.create({
        data: {
          salaryProfileId: profile.id,
          employeeId: dto.employeeId,
          date: new Date(),
          type: SalaryRecordType.HIRED,
          salary: dto.baseMonthlySalary,
          remarks: 'Initial salary profile created',
          createdByAccountId: actorId ?? null,
        },
      });
    }

    return {
      ...profile,
      baseMonthlySalary: toNumber(profile.baseMonthlySalary),
      openingBalance: toNumber(profile.openingBalance),
      openingBalanceDate: profile.openingBalanceDate
        ? profile.openingBalanceDate.toISOString().split('T')[0]
        : null,
    };
  }

  // ─── 3. SALARY EVENTS (SALARY UPDATE & TURNOVER) ───────────────────

  async recordSalaryUpdate(dto: RecordSalaryUpdateDto, actorId?: string) {
    const employee = await this.prisma.employee.findUnique({
      where: { id: dto.employeeId },
      include: { salaryProfile: true },
    });

    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    const profile =
      employee.salaryProfile ||
      (await this.prisma.employeeSalaryProfile.create({
        data: {
          employeeId: dto.employeeId,
          baseMonthlySalary: dto.newSalary ?? 0,
        },
      }));

    return this.prisma.$transaction(async (tx) => {
      const typeEnum =
        dto.type === 'SALARY_UPDATE'
          ? SalaryRecordType.SALARY_UPDATE
          : dto.type === 'HIRED'
            ? SalaryRecordType.HIRED
            : SalaryRecordType.ADJUSTMENT;

      const record = await tx.salaryRecord.create({
        data: {
          salaryProfileId: profile.id,
          employeeId: dto.employeeId,
          date: new Date(dto.date),
          type: typeEnum,
          salary: dto.newSalary ?? profile.baseMonthlySalary,
          amount: dto.amount ?? null,
          remarks: dto.remarks ?? null,
          createdByAccountId: actorId ?? null,
        },
      });

      if (dto.newSalary !== undefined && dto.type !== 'ADJUSTMENT') {
        await tx.employeeSalaryProfile.update({
          where: { id: profile.id },
          data: { baseMonthlySalary: dto.newSalary },
        });
      }

      return record;
    });
  }

  async recordTurnover(dto: RecordTurnoverDto, actorId?: string) {
    const employee = await this.prisma.employee.findUnique({
      where: { id: dto.employeeId },
      include: { salaryProfile: true },
    });

    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    const profile =
      employee.salaryProfile ||
      (await this.prisma.employeeSalaryProfile.create({
        data: {
          employeeId: dto.employeeId,
          baseMonthlySalary: 0,
        },
      }));

    return this.prisma.$transaction(async (tx) => {
      const record = await tx.salaryRecord.create({
        data: {
          salaryProfileId: profile.id,
          employeeId: dto.employeeId,
          date: new Date(dto.exitDate),
          type: SalaryRecordType.TURNOVER,
          remarks: dto.reason ?? 'Employee turnover recorded',
          createdByAccountId: actorId ?? null,
        },
      });

      await tx.employee.update({
        where: { id: dto.employeeId },
        data: {
          status: 'Not working',
          leavingDate: new Date(dto.exitDate),
        },
      });

      return record;
    });
  }

  // ─── 4. PAYROLL CALCULATION & PROCESSING ──────────────────────────

  computePayrollMath(
    baseSalary: number,
    input: {
      year: number;
      month: number;
      totalDaysInMonth?: number;
      fullDays: number;
      halfDays: number;
      offDays: number;
      paidLeave: number;
      overtime?: number;
      penalties?: number;
      extras?: number;
      loanAdvanceDeduction?: number;
      fundPenalty?: number;
      arrears?: number;
    },
  ) {
    const totalDaysInMonth =
      input.totalDaysInMonth && input.totalDaysInMonth > 0
        ? input.totalDaysInMonth
        : getDaysInMonth(input.year, input.month);

    const dailyWage = totalDaysInMonth > 0 ? round2(baseSalary / totalDaysInMonth) : 0;

    const fullDays = input.fullDays || 0;
    const halfDays = input.halfDays || 0;
    const offDays = input.offDays || 0;
    const paidLeave = input.paidLeave || 0;

    const paidDays = round2(fullDays + halfDays * 0.5 + offDays + paidLeave);
    const unpaidDays = Math.max(0, round2(totalDaysInMonth - paidDays));

    const grossWages =
      paidDays >= totalDaysInMonth
        ? baseSalary
        : round2(paidDays * dailyWage);
    const overtime = round2(input.overtime || 0);
    const penalties = round2(input.penalties || 0);
    const extras = round2(input.extras || 0);

    const grossEarnings = round2(grossWages + overtime + extras - penalties);
    const loanAdvance = round2(input.loanAdvanceDeduction || 0);
    const fundPenalty = round2(input.fundPenalty || 0);
    const arrears = round2(input.arrears || 0);

    const toPay = round2(grossEarnings - loanAdvance - fundPenalty + arrears);

    return {
      totalDaysInMonth,
      dailyWage,
      paidDays,
      unpaidDays,
      grossWages,
      overtime,
      penalties,
      extras,
      grossEarnings,
      loanAdvanceDeduction: loanAdvance,
      fundPenalty,
      arrears,
      toPay,
    };
  }

  async calculatePayrollPreview(dto: CalculatePayrollPreviewDto) {
    const employee = await this.prisma.employee.findUnique({
      where: { id: dto.employeeId },
      include: { salaryProfile: true },
    });

    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    const baseSalary = employee.salaryProfile
      ? toNumber(employee.salaryProfile.baseMonthlySalary)
      : 0;

    const math = this.computePayrollMath(baseSalary, dto);

    return {
      employee: {
        id: employee.id,
        employeeNumber: employee.employeeNumber,
        name: employee.name,
        baseMonthlySalary: baseSalary,
      },
      ...math,
    };
  }

  async processPayroll(dto: ProcessPayrollDto, actorId?: string) {
    const employee = await this.prisma.employee.findUnique({
      where: { id: dto.employeeId },
      include: { salaryProfile: true },
    });

    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    const profile =
      employee.salaryProfile ||
      (await this.prisma.employeeSalaryProfile.create({
        data: {
          employeeId: dto.employeeId,
          baseMonthlySalary: 0,
        },
      }));

    const baseSalary = toNumber(profile.baseMonthlySalary);
    const math = this.computePayrollMath(baseSalary, dto);

    const periodDate = new Date(
      Date.UTC(dto.year, dto.month - 1, math.totalDaysInMonth),
    );

    return this.prisma.$transaction(async (tx) => {
      // Upsert payroll record
      const payrollRecord = await tx.payrollRecord.upsert({
        where: {
          employeeId_year_month: {
            employeeId: dto.employeeId,
            year: dto.year,
            month: dto.month,
          },
        },
        update: {
          periodDate,
          totalDaysInMonth: math.totalDaysInMonth,
          fullDays: dto.fullDays,
          halfDays: dto.halfDays,
          offDays: dto.offDays,
          paidLeave: dto.paidLeave,
          paidDays: math.paidDays,
          unpaidDays: math.unpaidDays,
          dailyWage: math.dailyWage,
          grossWages: math.grossWages,
          overtime: math.overtime,
          penalties: math.penalties,
          extras: math.extras,
          grossEarnings: math.grossEarnings,
          loanAdvanceDeduction: math.loanAdvanceDeduction,
          fundPenalty: math.fundPenalty,
          arrears: math.arrears,
          toPay: math.toPay,
          paymentMethod: dto.paymentMethod ?? profile.paymentMethod,
          bankName: dto.bankName ?? profile.bankName,
          ifscCode: dto.ifscCode ?? profile.ifscCode,
          updatedAt: new Date(),
        },
        create: {
          salaryProfileId: profile.id,
          employeeId: dto.employeeId,
          periodDate,
          year: dto.year,
          month: dto.month,
          totalDaysInMonth: math.totalDaysInMonth,
          fullDays: dto.fullDays,
          halfDays: dto.halfDays,
          offDays: dto.offDays,
          paidLeave: dto.paidLeave,
          paidDays: math.paidDays,
          unpaidDays: math.unpaidDays,
          dailyWage: math.dailyWage,
          grossWages: math.grossWages,
          overtime: math.overtime,
          penalties: math.penalties,
          extras: math.extras,
          grossEarnings: math.grossEarnings,
          loanAdvanceDeduction: math.loanAdvanceDeduction,
          fundPenalty: math.fundPenalty,
          arrears: math.arrears,
          toPay: math.toPay,
          paymentMethod: dto.paymentMethod ?? profile.paymentMethod,
          bankName: dto.bankName ?? profile.bankName,
          ifscCode: dto.ifscCode ?? profile.ifscCode,
          createdByAccountId: actorId ?? null,
        },
      });

      // Upsert corresponding accrual in SalaryRecord
      await tx.salaryRecord.upsert({
        where: { payrollRecordId: payrollRecord.id },
        update: {
          salary: baseSalary,
          amount: math.toPay,
          date: periodDate,
          remarks: `Monthly Payroll for ${dto.month}/${dto.year}`,
        },
        create: {
          salaryProfileId: profile.id,
          employeeId: dto.employeeId,
          payrollRecordId: payrollRecord.id,
          date: periodDate,
          type: SalaryRecordType.PAYROLL,
          salary: baseSalary,
          amount: math.toPay,
          remarks: `Monthly Payroll for ${dto.month}/${dto.year}`,
          createdByAccountId: actorId ?? null,
        },
      });

      return {
        ...payrollRecord,
        dailyWage: toNumber(payrollRecord.dailyWage),
        grossWages: toNumber(payrollRecord.grossWages),
        grossEarnings: toNumber(payrollRecord.grossEarnings),
        toPay: toNumber(payrollRecord.toPay),
      };
    });
  }

  async batchProcessPayroll(dto: BatchProcessPayrollDto, actorId?: string) {
    const results = [];
    for (const item of dto.payrolls) {
      try {
        const record = await this.processPayroll(item, actorId);
        results.push({ success: true, employeeId: item.employeeId, record });
      } catch (err: any) {
        results.push({
          success: false,
          employeeId: item.employeeId,
          error: err.message || 'Failed to process payroll',
        });
      }
    }
    return results;
  }

  async getPayrollList(query: PayrollListQueryDto) {
    const where: Prisma.PayrollRecordWhereInput = {};
    if (query.year) where.year = Number(query.year);
    if (query.month) where.month = Number(query.month);
    if (query.employeeId) where.employeeId = query.employeeId;

    const list = await this.prisma.payrollRecord.findMany({
      where,
      include: {
        employee: {
          select: {
            id: true,
            employeeNumber: true,
            name: true,
            role: true,
          },
        },
        salaryRecord: {
          select: {
            salary: true,
          },
        },
        salaryProfile: {
          select: {
            baseMonthlySalary: true,
          },
        },
      },
      orderBy: [{ periodDate: 'desc' }, { employee: { employeeNumber: 'asc' } }],
    });

    return list.map((item) => {
      const baseMonthlySalary = item.salaryRecord?.salary
        ? toNumber(item.salaryRecord.salary)
        : item.salaryProfile?.baseMonthlySalary
          ? toNumber(item.salaryProfile.baseMonthlySalary)
          : Math.round(toNumber(item.dailyWage) * item.totalDaysInMonth);

      return {
        ...item,
        baseMonthlySalary,
        fullDays: toNumber(item.fullDays),
        halfDays: toNumber(item.halfDays),
        offDays: toNumber(item.offDays),
        paidLeave: toNumber(item.paidLeave),
        paidDays: toNumber(item.paidDays),
        unpaidDays: toNumber(item.unpaidDays),
        dailyWage: toNumber(item.dailyWage),
        grossWages: toNumber(item.grossWages),
        overtime: toNumber(item.overtime),
        penalties: toNumber(item.penalties),
        extras: toNumber(item.extras),
        grossEarnings: toNumber(item.grossEarnings),
        loanAdvanceDeduction: toNumber(item.loanAdvanceDeduction),
        fundPenalty: toNumber(item.fundPenalty),
        arrears: toNumber(item.arrears),
        toPay: toNumber(item.toPay),
      };
    });
  }

  async getPayrollById(id: string) {
    const record = await this.prisma.payrollRecord.findUnique({
      where: { id },
      include: {
        employee: {
          include: { salaryProfile: true },
        },
      },
    });

    if (!record) {
      throw new NotFoundException('Payroll record not found');
    }

    return {
      ...record,
      fullDays: toNumber(record.fullDays),
      halfDays: toNumber(record.halfDays),
      offDays: toNumber(record.offDays),
      paidLeave: toNumber(record.paidLeave),
      paidDays: toNumber(record.paidDays),
      unpaidDays: toNumber(record.unpaidDays),
      dailyWage: toNumber(record.dailyWage),
      grossWages: toNumber(record.grossWages),
      overtime: toNumber(record.overtime),
      penalties: toNumber(record.penalties),
      extras: toNumber(record.extras),
      grossEarnings: toNumber(record.grossEarnings),
      loanAdvanceDeduction: toNumber(record.loanAdvanceDeduction),
      fundPenalty: toNumber(record.fundPenalty),
      arrears: toNumber(record.arrears),
      toPay: toNumber(record.toPay),
    };
  }

  async deletePayroll(id: string, _actorId?: string) {
    const record = await this.prisma.payrollRecord.findUnique({
      where: { id },
    });

    if (!record) {
      throw new NotFoundException('Payroll record not found');
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.salaryRecord.deleteMany({
        where: { payrollRecordId: id },
      });
      return tx.payrollRecord.delete({
        where: { id },
      });
    });
  }

  // ─── 5. SALARY DISBURSEMENTS (DERIVED FROM EXPENSE RECORDS) ───────

  async recordPayment(dto: RecordPaymentDto, actorId?: string) {
    const employee = await this.prisma.employee.findUnique({
      where: { id: dto.employeeId },
      include: { salaryProfile: true },
    });

    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    const expense = await this.prisma.expenseRecord.create({
      data: {
        categoryKey: 'Salary',
        recipientEmployeeId: dto.employeeId,
        recipientName: employee.name,
        date: new Date(dto.paymentDate),
        amount: dto.amountPaid,
        paymentMode: dto.paymentMode || 'Bank Transfer',
        particular: dto.remarks || `Salary Disbursement for ${employee.name}`,
        remarks: dto.remarks ?? null,
        status: 'APPROVED',
        createdByAccountId: actorId ?? null,
      },
    });

    return {
      id: expense.id,
      employeeId: dto.employeeId,
      paymentDate: expense.date.toISOString().split('T')[0],
      amountPaid: toNumber(expense.amount),
      paymentMode: expense.paymentMode,
      referenceNumber: expense.code ?? null,
      remarks: expense.remarks,
    };
  }

  async getPaymentsList(query: PaymentListQueryDto) {
    const where: Prisma.ExpenseRecordWhereInput = {
      categoryKey: { equals: 'Salary', mode: 'insensitive' },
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
      remarks: exp.remarks ?? exp.particular ?? 'Salary Disbursement',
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

    return this.prisma.expenseRecord.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  // ─── 6. UNIFIED FINANCIAL STATEMENT & LEDGER ──────────────────────

  async getStatement(query: StatementQueryDto) {
    const employeeWhere: Prisma.EmployeeWhereInput = { deletedAt: null };
    if (query.employeeId) {
      employeeWhere.id = query.employeeId;
    }

    const employee = query.employeeId
      ? await this.prisma.employee.findUnique({
          where: { id: query.employeeId },
          include: { salaryProfile: true },
        })
      : null;

    if (query.employeeId && !employee) {
      throw new NotFoundException('Employee not found');
    }

    const salaryRecordWhere: Prisma.SalaryRecordWhereInput = {};
    const expenseWhere: Prisma.ExpenseRecordWhereInput = {
      categoryKey: { equals: 'Salary', mode: 'insensitive' },
      deletedAt: null,
      status: { not: 'REJECTED' },
    };

    if (query.employeeId) {
      salaryRecordWhere.employeeId = query.employeeId;
      expenseWhere.recipientEmployeeId = query.employeeId;
    }

    if (query.startDate || query.endDate) {
      salaryRecordWhere.date = {};
      expenseWhere.date = {};
      if (query.startDate) {
        salaryRecordWhere.date.gte = new Date(query.startDate);
        expenseWhere.date.gte = new Date(query.startDate);
      }
      if (query.endDate) {
        salaryRecordWhere.date.lte = new Date(query.endDate);
        expenseWhere.date.lte = new Date(query.endDate);
      }
    }

    const [salaryRecords, disbursements] = await Promise.all([
      this.prisma.salaryRecord.findMany({
        where: salaryRecordWhere,
        include: {
          employee: {
            select: {
              id: true,
              employeeNumber: true,
              name: true,
            },
          },
          payrollRecord: true,
        },
        orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
      }),
      this.prisma.expenseRecord.findMany({
        where: expenseWhere,
        include: {
          recipientEmployee: {
            select: {
              id: true,
              employeeNumber: true,
              name: true,
            },
          },
        },
        orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
      }),
    ]);

    const openingBalance = employee?.salaryProfile
      ? toNumber(employee.salaryProfile.openingBalance)
      : 0;
    const openingBalanceDate = employee?.salaryProfile?.openingBalanceDate
      ? employee.salaryProfile.openingBalanceDate.toISOString().split('T')[0]
      : '2026-04-01';

    const timeline: LedgerEntry[] = [];

    // Opening balance if non-zero
    if (employee && openingBalance !== 0) {
      timeline.push({
        id: 'opening-balance',
        date: openingBalanceDate,
        employeeId: employee.id,
        employeeName: employee.name,
        employeeNumber: String(employee.employeeNumber),
        type: 'OPENING_BALANCE',
        description: 'Opening Balance Offset',
        credit: openingBalance > 0 ? openingBalance : 0,
        debit: openingBalance < 0 ? Math.abs(openingBalance) : 0,
        balance: openingBalance,
        remarks: 'Historical pre-system balance',
      });
    }

    // Add lifecycle and payroll records
    for (const rec of salaryRecords) {
      const amt = toNumber(rec.amount);
      const isCredit =
        rec.type === SalaryRecordType.PAYROLL ||
        (rec.type === SalaryRecordType.ADJUSTMENT && amt >= 0);
      const isDebit = rec.type === SalaryRecordType.ADJUSTMENT && amt < 0;
      const salaryBase = rec.salary ? toNumber(rec.salary) : undefined;

      timeline.push({
        id: rec.id,
        date: rec.date.toISOString().split('T')[0],
        employeeId: rec.employeeId,
        employeeName: rec.employee.name,
        employeeNumber: String(rec.employee.employeeNumber),
        type: rec.type,
        description:
          rec.type === SalaryRecordType.PAYROLL
            ? `Monthly Payroll: ${rec.payrollRecord?.month}/${rec.payrollRecord?.year} (${toNumber(rec.payrollRecord?.paidDays || 0)} Paid Days)`
            : rec.type === SalaryRecordType.SALARY_UPDATE
              ? `Salary Revision (New Base: ₹${salaryBase?.toLocaleString('en-IN')})`
              : rec.type === SalaryRecordType.HIRED
                ? `Hired (Monthly Base: ₹${salaryBase?.toLocaleString('en-IN')})`
                : rec.type === SalaryRecordType.TURNOVER
                  ? 'Turnover / Separation'
                  : 'Compensation Adjustment',
        baseSalary: salaryBase,
        credit: isCredit ? amt : 0,
        debit: isDebit ? Math.abs(amt) : 0,
        balance: 0,
        remarks: rec.remarks,
      });
    }

    // Add disbursements derived from expense records
    for (const exp of disbursements) {
      const amt = toNumber(exp.amount);
      const empName = exp.recipientEmployee?.name || exp.recipientName || 'Employee';
      const empNum = exp.recipientEmployee ? String(exp.recipientEmployee.employeeNumber) : '';
      timeline.push({
        id: exp.id,
        date: exp.date.toISOString().split('T')[0],
        employeeId: exp.recipientEmployeeId || '',
        employeeName: empName,
        employeeNumber: empNum,
        type: 'DISBURSEMENT',
        description: `Salary Disbursement (${exp.paymentMode || 'UPI'})`,
        credit: 0,
        debit: amt,
        balance: 0,
        reference: exp.code || null,
        remarks: exp.remarks || exp.particular || null,
      });
    }

    // Sort chronologically
    timeline.sort((a, b) => {
      const d1 = new Date(a.date).getTime();
      const d2 = new Date(b.date).getTime();
      if (d1 !== d2) return d1 - d2;
      return a.credit - b.credit;
    });

    // Running balance
    let runningBalance = 0;
    for (const entry of timeline) {
      runningBalance = round2(runningBalance + entry.credit - entry.debit);
      entry.balance = runningBalance;
    }

    const totalCredits = round2(timeline.reduce((acc, t) => acc + t.credit, 0));
    const totalDebits = round2(timeline.reduce((acc, t) => acc + t.debit, 0));

    return {
      employee: employee
        ? {
            id: employee.id,
            employeeNumber: employee.employeeNumber,
            name: employee.name,
            role: employee.role,
            baseMonthlySalary: employee.salaryProfile
              ? toNumber(employee.salaryProfile.baseMonthlySalary)
              : 0,
            openingBalance,
            openingBalanceDate: employee.salaryProfile?.openingBalanceDate
              ? employee.salaryProfile.openingBalanceDate.toISOString().split('T')[0]
              : null,
          }
        : null,
      openingBalance,
      openingBalanceDate: employee?.salaryProfile?.openingBalanceDate
        ? employee.salaryProfile.openingBalanceDate.toISOString().split('T')[0]
        : null,
      summary: {
        totalCredits,
        totalDebits,
        netBalance: runningBalance,
      },
      entries: timeline,
    };
  }

  // ─── 7. UNIFIED EMPLOYEE TIMELINE ─────────────────────────────────

  async getTimeline(employeeId: string) {
    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      include: { salaryProfile: true },
    });

    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    const [salaryRecords, payrollRecords, expenseDisbursements] =
      await Promise.all([
        this.prisma.salaryRecord.findMany({
          where: { employeeId },
          include: {
            createdBy: { select: { displayName: true, loginCode: true } },
          },
          orderBy: { date: 'desc' },
        }),
        this.prisma.payrollRecord.findMany({
          where: { employeeId },
          include: {
            createdBy: { select: { displayName: true, loginCode: true } },
          },
          orderBy: [{ year: 'desc' }, { month: 'desc' }],
        }),
        this.prisma.expenseRecord.findMany({
          where: {
            categoryKey: { equals: 'Salary', mode: 'insensitive' },
            recipientEmployeeId: employeeId,
            deletedAt: null,
            status: { not: 'REJECTED' },
          },
          include: {
            createdBy: { select: { displayName: true, loginCode: true } },
          },
          orderBy: { date: 'desc' },
        }),
      ]);

    type TimelineItem = {
      id: string;
      date: string;
      timestamp: string;
      category: 'LIFECYCLE' | 'PAYROLL' | 'DISBURSEMENT' | 'PROFILE';
      type: string;
      title: string;
      description: string;
      amount?: number;
      actor: string;
    };

    const items: TimelineItem[] = [];

    // Profile updates
    if (employee.salaryProfile) {
      items.push({
        id: `profile-${employee.salaryProfile.id}`,
        date: employee.salaryProfile.updatedAt.toISOString().split('T')[0],
        timestamp: employee.salaryProfile.updatedAt.toISOString(),
        category: 'PROFILE',
        type: 'PROFILE_UPDATED',
        title: 'Salary Profile & Banking Configured',
        description: `Base: ₹${toNumber(employee.salaryProfile.baseMonthlySalary)} • Bank: ${employee.salaryProfile.bankName || 'N/A'} • A/C: ${employee.salaryProfile.accountNumber || 'N/A'} • Pay Day: ${employee.salaryProfile.salaryDay} of month`,
        actor: 'System',
      });
    }

    // Lifecycle events
    for (const rec of salaryRecords) {
      // If a payrollRecord already exists for this payroll, skip duplicate lifecycle entry
      if (rec.type === SalaryRecordType.PAYROLL) {
        continue;
      }

      items.push({
        id: `lifecycle-${rec.id}`,
        date: rec.date.toISOString().split('T')[0],
        timestamp: rec.createdAt.toISOString(),
        category: 'LIFECYCLE',
        type: rec.type,
        title:
          rec.type === SalaryRecordType.HIRED
            ? `Employee Hired (Base Salary: ₹${toNumber(rec.salary)})`
            : rec.type === SalaryRecordType.SALARY_UPDATE
              ? `Salary Revision (New Base: ₹${toNumber(rec.salary)})`
              : rec.type === SalaryRecordType.TURNOVER
                ? 'Turnover / Separation Recorded'
                : 'Compensation Adjustment',
        description: rec.remarks || `Recorded on ${rec.date.toISOString().split('T')[0]}`,
        amount: rec.salary ? toNumber(rec.salary) : rec.amount ? toNumber(rec.amount) : undefined,
        actor: rec.createdBy?.displayName || rec.createdBy?.loginCode || 'Admin',
      });
    }

    // Payroll generation events
    for (const pay of payrollRecords) {
      items.push({
        id: `payroll-${pay.id}`,
        date: pay.periodDate.toISOString().split('T')[0],
        timestamp: pay.updatedAt.toISOString(),
        category: 'PAYROLL',
        type: 'PAYROLL_RUN',
        title: `Payroll Processed: ${pay.month}/${pay.year}`,
        description: `${toNumber(pay.paidDays)} Paid Days (${toNumber(pay.fullDays)} full, ${toNumber(pay.offDays)} off) • Net: ₹${toNumber(pay.toPay)}`,
        amount: toNumber(pay.toPay),
        actor: pay.createdBy?.displayName || pay.createdBy?.loginCode || 'Payroll Admin',
      });
    }

    // Disbursement events
    for (const exp of expenseDisbursements) {
      items.push({
        id: `disbursement-${exp.id}`,
        date: exp.date.toISOString().split('T')[0],
        timestamp: exp.createdAt.toISOString(),
        category: 'DISBURSEMENT',
        type: 'DISBURSEMENT',
        title: `Salary Disbursement of ₹${toNumber(exp.amount)}`,
        description: `Mode: ${exp.paymentMode || 'UPI'} • Particular: ${exp.particular || 'Salary payment'} • Status: ${exp.status}`,
        amount: toNumber(exp.amount),
        actor: exp.createdBy?.displayName || exp.createdBy?.loginCode || 'Finance Admin',
      });
    }

    // Sort strictly from recent to oldest by event date (not grouped)
    items.sort((a, b) => {
      const d1 = new Date(b.date).getTime();
      const d2 = new Date(a.date).getTime();
      if (d1 !== d2) return d1 - d2;
      return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
    });

    return items;
  }

  // ─── 8. NATIVE COMPACT PDF GENERATION ─────────────────────────────

  async generatePayslipPdf(payrollId: string): Promise<{ buffer: Buffer; filename: string }> {
    const payroll = await this.prisma.payrollRecord.findUnique({
      where: { id: payrollId },
      include: {
        employee: {
          include: {
            salaryProfile: true,
          },
        },
      },
    });

    if (!payroll) {
      throw new NotFoundException('Payroll record not found');
    }

    const emp = payroll.employee;
    const profile = emp.salaryProfile;
    const baseSalary = profile ? toNumber(profile.baseMonthlySalary) : 0;
    const toPay = toNumber(payroll.toPay);
    const paidDays = toNumber(payroll.paidDays);
    const fullDays = toNumber(payroll.fullDays);
    const halfDays = toNumber(payroll.halfDays);
    const offDays = toNumber(payroll.offDays);
    const paidLeave = toNumber(payroll.paidLeave);
    const unpaidDays = toNumber(payroll.unpaidDays);
    const dailyWage = toNumber(payroll.dailyWage);
    const grossWages = toNumber(payroll.grossWages);
    const overtime = toNumber(payroll.overtime);
    const extras = toNumber(payroll.extras);
    const penalties = toNumber(payroll.penalties);
    const loanAdvance = toNumber(payroll.loanAdvanceDeduction);
    const fundPenalty = toNumber(payroll.fundPenalty);
    const arrears = toNumber(payroll.arrears);

    const monthName = new Date(payroll.year, payroll.month - 1, 1).toLocaleString('en-IN', {
      month: 'long',
    });
    const filename = `Payslip_${emp.name.replace(/[^a-zA-Z0-9]/g, '_')}_${monthName}_${payroll.year}.pdf`;

    return new Promise((resolvePromise, rejectPromise) => {
      try {
        const doc = new PDFDocument({
          size: 'A4',
          margins: { top: 28, bottom: 20, left: 36, right: 36 },
          info: {
            Title: `Salary Pay Slip - ${emp.name} - ${monthName} ${payroll.year}`,
            Author: 'RCX Light Pvt. Ltd.',
          },
        });

        const buffers: Buffer[] = [];
        doc.on('data', (c) => buffers.push(c));
        doc.on('end', () => resolvePromise({ buffer: Buffer.concat(buffers), filename }));
        doc.on('error', (err) => rejectPromise(err));

        const pageWidth = 595.28;
        const leftMargin = 36;
        const rightMargin = 36;
        const contentWidth = pageWidth - leftMargin - rightMargin; // 523.28

        let currentY = 28;

        // Header Box (Soft modern rounded card)
        doc.roundedRect(leftMargin, currentY, contentWidth, 52, 6).fill('#0f172a');
        doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(14).text('RCX LIGHT PVT. LTD.', leftMargin + 14, currentY + 11);
        doc.font('Helvetica').fontSize(8).fillColor('#94a3b8').text('CIN: U52190BR2021PTC052042 • GSTIN: 10AALCR0047E1ZY • PAN: AALCR0047E', leftMargin + 14, currentY + 29);

        doc.font('Helvetica-Bold').fontSize(11).fillColor('#ffffff').text('SALARY PAY SLIP', leftMargin, currentY + 11, { width: contentWidth - 14, align: 'right' });
        doc.font('Helvetica').fontSize(8).fillColor('#94a3b8').text(`Period: ${monthName} ${payroll.year}`, leftMargin, currentY + 29, { width: contentWidth - 14, align: 'right' });

        currentY += 60;

        // Employee Info Box (2 Columns with soft rounded card)
        const empBoxH = 68;
        doc.roundedRect(leftMargin, currentY, contentWidth, empBoxH, 6).fillAndStroke('#f8fafc', '#e2e8f0');

        const colMid = leftMargin + contentWidth / 2;

        doc.fillColor('#64748b').font('Helvetica').fontSize(7.5);
        doc.text('Employee Name:', leftMargin + 12, currentY + 8);
        doc.text('Employee Code:', leftMargin + 12, currentY + 22);
        doc.text('Designation / Role:', leftMargin + 12, currentY + 36);
        doc.text('Account Number:', leftMargin + 12, currentY + 50);

        doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(8);
        doc.text(emp.name, leftMargin + 90, currentY + 8);
        doc.text(`RCX${String(emp.employeeNumber).padStart(5, '0')}`, leftMargin + 90, currentY + 22);
        doc.text(emp.role || 'Staff Member', leftMargin + 90, currentY + 36);
        doc.text(profile?.accountNumber || '—', leftMargin + 90, currentY + 50);

        doc.fillColor('#64748b').font('Helvetica').fontSize(7.5);
        doc.text('Monthly Base Salary:', colMid + 12, currentY + 8);
        doc.text('Payment Mode:', colMid + 12, currentY + 22);
        doc.text('IFSC Code:', colMid + 12, currentY + 36);
        doc.text('Bank Name:', colMid + 12, currentY + 50);

        doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(8);
        doc.text(`Rs. ${baseSalary.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, colMid + 105, currentY + 8);
        doc.text(profile?.paymentMethod || 'Bank Transfer', colMid + 105, currentY + 22);
        doc.text(profile?.ifscCode || '—', colMid + 105, currentY + 36);
        doc.text(profile?.bankName || '—', colMid + 105, currentY + 50);

        currentY += 76;

        // Attendance Summary Bar (Soft modern pill, strictly 1 line, rate never wraps)
        doc.roundedRect(leftMargin, currentY, contentWidth, 24, 6).fill('#f1f5f9');

        let curX = leftMargin + 10;
        const dayMetrics = [
          { label: 'Days', val: payroll.totalDaysInMonth },
          { label: 'Full', val: fullDays },
          { label: 'Half', val: halfDays },
          { label: 'Off', val: offDays },
          { label: 'Leave', val: paidLeave },
          { label: 'Paid', val: paidDays },
          { label: 'LOP', val: unpaidDays },
        ];

        doc.fontSize(7.5);
        dayMetrics.forEach((m) => {
          doc.font('Helvetica').fillColor('#64748b').text(`${m.label}: `, curX, currentY + 7, { lineBreak: false });
          curX += doc.widthOfString(`${m.label}: `);
          doc.font('Helvetica-Bold').fillColor('#0f172a').text(`${m.val}`, curX, currentY + 7, { lineBreak: false });
          curX += doc.widthOfString(`${m.val}`) + 14;
        });

        const rateText = `Rate: Rs. ${dailyWage.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
        doc.font('Helvetica-Bold').fontSize(8).fillColor('#0f172a').text(
          rateText,
          leftMargin,
          currentY + 7,
          { width: contentWidth - 10, align: 'right', lineBreak: false }
        );

        currentY += 32;

        // Earnings & Deductions Table (Soft modern cards)
        const halfW = (contentWidth - 12) / 2;
        const rightColX = leftMargin + halfW + 12;

        doc.roundedRect(leftMargin, currentY, halfW, 22, 5).fill('#eff6ff');
        doc.fillColor('#1e40af').font('Helvetica-Bold').fontSize(8).text('EARNINGS', leftMargin + 10, currentY + 7);
        doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#3b82f6').text('AMOUNT (Rs.)', leftMargin, currentY + 7, { width: halfW - 10, align: 'right' });

        doc.roundedRect(rightColX, currentY, halfW, 22, 5).fill('#fef2f2');
        doc.fillColor('#991b1b').font('Helvetica-Bold').fontSize(8).text('DEDUCTIONS', rightColX + 10, currentY + 7);
        doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#ef4444').text('AMOUNT (Rs.)', rightColX, currentY + 7, { width: halfW - 10, align: 'right' });

        currentY += 24;

        const earningsRows = [
          ['Basic Earned Wages', grossWages],
          ['Overtime Allowance', overtime],
          ['Performance / Extras', extras],
          ['Arrears', arrears],
        ];

        const deductionRows = [
          ['Penalties / Deductions', penalties],
          ['Advance / Loan Repayment', loanAdvance],
          ['Fund Penalty Recovery', fundPenalty],
          ['Loss of Pay / Statutory', 0],
        ];

        const rowH = 19;
        for (let i = 0; i < 4; i++) {
          const rowY = currentY + i * rowH;
          if (i % 2 === 1) {
            doc.roundedRect(leftMargin, rowY, halfW, rowH, 3).fill('#f8fafc');
            doc.roundedRect(rightColX, rowY, halfW, rowH, 3).fill('#f8fafc');
          }

          const [eTitle, eAmt] = earningsRows[i];
          doc.fillColor('#334155').font('Helvetica').fontSize(8).text(eTitle as string, leftMargin + 10, rowY + 5);
          doc.fillColor('#0f172a').font('Helvetica-Bold').text(
            (eAmt as number) > 0 ? `Rs. ${(eAmt as number).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—',
            leftMargin,
            rowY + 5,
            { width: halfW - 10, align: 'right' }
          );

          const [dTitle, dAmt] = deductionRows[i];
          doc.fillColor('#334155').font('Helvetica').fontSize(8).text(dTitle as string, rightColX + 10, rowY + 5);
          doc.fillColor('#7f1d1d').font('Helvetica-Bold').text(
            (dAmt as number) > 0 ? `Rs. ${(dAmt as number).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—',
            rightColX,
            rowY + 5,
            { width: halfW - 10, align: 'right' }
          );
        }

        currentY += 4 * rowH + 2;

        const totalEarnings = round2(grossWages + overtime + extras + arrears);
        const totalDeductions = round2(penalties + loanAdvance + fundPenalty);

        // Totals Row (Soft Modern Pill Bars)
        doc.roundedRect(leftMargin, currentY, halfW, 22, 5).fill('#f1f5f9');
        doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(8).text('Total Gross Earnings', leftMargin + 10, currentY + 7);
        doc.text(`Rs. ${totalEarnings.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, leftMargin, currentY + 7, { width: halfW - 10, align: 'right' });

        doc.roundedRect(rightColX, currentY, halfW, 22, 5).fill('#fef2f2');
        doc.fillColor('#991b1b').font('Helvetica-Bold').fontSize(8).text('Total Deductions', rightColX + 10, currentY + 7);
        doc.text(`Rs. ${totalDeductions.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, rightColX, currentY + 7, { width: halfW - 10, align: 'right' });

        currentY += 30;

        // Net Salary Banner (Take Home Soft Modern Card)
        const netCardH = 48;
        doc.roundedRect(leftMargin, currentY, contentWidth, netCardH, 8).fillAndStroke('#f0fdf4', '#86efac');

        doc.fillColor('#15803d').font('Helvetica-Bold').fontSize(8.5).text('NET SALARY PAYABLE (TAKE HOME)', leftMargin + 14, currentY + 11);
        doc.font('Helvetica').fontSize(8).fillColor('#166534').text(`Amount in Words: ${numberToWordsINR(toPay)}`, leftMargin + 14, currentY + 27);

        doc.font('Helvetica-Bold').fontSize(16).fillColor('#14532d').text(
          `Rs. ${toPay.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
          leftMargin,
          currentY + 15,
          { width: contentWidth - 14, align: 'right' }
        );

        currentY += netCardH + 24;

        // Computer-generated notice (no signature blocks)
        doc.fillColor('#94a3b8').font('Helvetica-Oblique').fontSize(7.5).text(
          'This is a computer-generated salary slip and does not require a physical seal or signature when digitally issued.',
          leftMargin,
          Math.min(currentY, 792),
          { width: contentWidth, align: 'center' }
        );

        doc.end();
      } catch (e) {
        rejectPromise(e);
      }
    });
  }

  async generateStatementPdf(employeeId: string): Promise<{ buffer: Buffer; filename: string }> {
    const statement = await this.getStatement({ employeeId });
    if (!statement.employee) {
      throw new NotFoundException('Employee statement not found');
    }

    const emp = statement.employee;
    const filename = `Payroll_Statement_${emp.name.replace(/[^a-zA-Z0-9]/g, '_')}_RCX${String(emp.employeeNumber).padStart(5, '0')}.pdf`;

    return new Promise((resolvePromise, rejectPromise) => {
      try {
        const doc = new PDFDocument({
          size: 'A4',
          margins: { top: 28, bottom: 20, left: 32, right: 32 },
          info: {
            Title: `Payroll Statement - ${emp.name}`,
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

          doc.font('Helvetica-Bold').fontSize(10).fillColor('#ffffff').text('PAYROLL STATEMENT', leftMargin, currentY + 11, { width: contentWidth - 14, align: 'right' });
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
          ['Employee Name', emp.name],
          ['Employee Code', `RCX${String(emp.employeeNumber).padStart(5, '0')}`],
          ['Designation / Role', emp.role || 'Staff Member'],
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
          type: 78,
          base: 56,
          desc: 173,
          credit: 55,
          debit: 55,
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
          doc.text('Base (Rs.)', cx, currentY + 5, { width: colW.base - 4, align: 'right' });
          cx += colW.base;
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
            entry.type === 'PAYROLL' ? '#6b21a8' : entry.type === 'DISBURSEMENT' ? '#047857' : '#1e3a8a'
          );
          doc.text(entry.type === 'SALARY_UPDATE' ? 'REVISION' : entry.type, cx, currentY + 5, { width: colW.type });
          cx += colW.type;

          doc.font('Helvetica').fontSize(6.8).fillColor('#334155');
          doc.text(entry.baseSalary ? `Rs. ${entry.baseSalary.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—', cx, currentY + 5, { width: colW.base - 4, align: 'right' });
          cx += colW.base;

          let desc = entry.description;
          if (
            entry.remarks &&
            !desc.toLowerCase().includes(entry.remarks.toLowerCase()) &&
            !entry.remarks.toLowerCase().includes('monthly payroll')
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
          `Official payroll statement issued on ${new Date().toLocaleDateString('en-IN')}. Computer-generated record.`,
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

function numberToWordsINR(amount: number): string {
  const rounded = Math.round(amount);
  if (rounded <= 0) return 'Zero Rupees Only';

  const units = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen',
  ];
  const tens = [
    '', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety',
  ];

  function convertTwoDigits(n: number): string {
    if (n < 20) return units[n];
    const unit = n % 10;
    return tens[Math.floor(n / 10)] + (unit ? ' ' + units[unit] : '');
  }

  function convertThreeDigits(n: number): string {
    const hundred = Math.floor(n / 100);
    const rest = n % 100;
    let res = '';
    if (hundred > 0) res += units[hundred] + ' Hundred';
    if (rest > 0) res += (res ? ' ' : '') + convertTwoDigits(rest);
    return res;
  }

  let num = rounded;
  const crore = Math.floor(num / 10000000);
  num %= 10000000;
  const lakh = Math.floor(num / 100000);
  num %= 100000;
  const thousand = Math.floor(num / 1000);
  num %= 1000;
  const remainder = num;

  const parts: string[] = [];
  if (crore > 0) parts.push(convertThreeDigits(crore) + ' Crore');
  if (lakh > 0) parts.push(convertThreeDigits(lakh) + ' Lakh');
  if (thousand > 0) parts.push(convertThreeDigits(thousand) + ' Thousand');
  if (remainder > 0) parts.push(convertThreeDigits(remainder));

  return parts.join(' ') + ' Rupees Only';
}

