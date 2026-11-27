import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthSessionGuard } from '../auth/auth-session.guard.js';
import { MustChangePasswordGuard } from '../auth/must-change-password.guard.js';
import { PermissionsGuard } from '../auth/permissions.guard.js';
import { RequirePermissions } from '../auth/permissions.decorator.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';

import { SalaryService } from './salary.service.js';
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

type AuthenticatedRequest = Request & {
  authUser: AuthenticatedUser;
};

function getActorAccountId(request: AuthenticatedRequest): string {
  const accountId = request.authUser?.accountId;
  if (!accountId) {
    throw new UnauthorizedException('Authenticated account not found');
  }
  return accountId;
}

@Controller('salary')
@UseGuards(AuthSessionGuard, MustChangePasswordGuard, PermissionsGuard)
export class SalaryController {
  constructor(private readonly salaryService: SalaryService) {}

  // ─── DASHBOARD ────────────────────────────────────────────────────

  @Get('dashboard')
  @RequirePermissions('salary.read')
  getDashboard(@Query() query: SalaryDashboardQueryDto) {
    return this.salaryService.getDashboard(query);
  }

  // ─── PROFILES & REVISIONS ─────────────────────────────────────────

  @Get('profile/:employeeId')
  @RequirePermissions('salary.read')
  getProfile(@Param('employeeId', ParseUUIDPipe) employeeId: string) {
    return this.salaryService.getProfile(employeeId);
  }

  @Post('profile')
  @RequirePermissions('salary.create')
  upsertProfile(
    @Body() dto: UpsertSalaryProfileDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.salaryService.upsertProfile(dto, getActorAccountId(request));
  }

  @Post('update')
  @RequirePermissions('salary.create')
  recordSalaryUpdate(
    @Body() dto: RecordSalaryUpdateDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.salaryService.recordSalaryUpdate(
      dto,
      getActorAccountId(request),
    );
  }

  @Post('turnover')
  @RequirePermissions('salary.create')
  recordTurnover(
    @Body() dto: RecordTurnoverDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.salaryService.recordTurnover(dto, getActorAccountId(request));
  }

  // ─── MONTHLY PAYROLL RUNS ─────────────────────────────────────────

  @Post('payroll/preview')
  @RequirePermissions('salary.payroll.process')
  calculatePreview(@Body() dto: CalculatePayrollPreviewDto) {
    return this.salaryService.calculatePayrollPreview(dto);
  }

  @Post('payroll/process')
  @RequirePermissions('salary.payroll.process')
  processPayroll(
    @Body() dto: ProcessPayrollDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.salaryService.processPayroll(dto, getActorAccountId(request));
  }

  @Post('payroll/batch')
  @RequirePermissions('salary.payroll.process')
  batchProcessPayroll(
    @Body() dto: BatchProcessPayrollDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.salaryService.batchProcessPayroll(
      dto,
      getActorAccountId(request),
    );
  }

  @Get('payroll')
  @RequirePermissions('salary.read')
  getPayrollList(@Query() query: PayrollListQueryDto) {
    return this.salaryService.getPayrollList(query);
  }

  @Get('payroll/:id')
  @RequirePermissions('salary.read')
  getPayrollById(@Param('id', ParseUUIDPipe) id: string) {
    return this.salaryService.getPayrollById(id);
  }

  @Delete('payroll/:id')
  @RequirePermissions('salary.delete')
  deletePayroll(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.salaryService.deletePayroll(id, getActorAccountId(request));
  }

  // ─── PAYMENTS & DISBURSEMENTS ─────────────────────────────────────

  @Post('payments')
  @RequirePermissions('salary.payment.create')
  recordPayment(
    @Body() dto: RecordPaymentDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.salaryService.recordPayment(dto, getActorAccountId(request));
  }

  @Get('payments')
  @RequirePermissions('salary.read')
  getPaymentsList(@Query() query: PaymentListQueryDto) {
    return this.salaryService.getPaymentsList(query);
  }

  @Delete('payments/:id')
  @RequirePermissions('salary.delete')
  deletePayment(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.salaryService.deletePayment(id, getActorAccountId(request));
  }

  // ─── UNIFIED STATEMENT (VIEWRECORDS) ──────────────────────────────

  @Get('statement')
  @RequirePermissions('salary.read')
  getStatement(@Query() query: StatementQueryDto) {
    return this.salaryService.getStatement(query);
  }

  // ─── TIMELINE ─────────────────────────────────────────────────────

  @Get('timeline')
  @RequirePermissions('salary.read')
  getTimeline(@Query('employeeId') employeeId: string) {
    if (!employeeId) {
      throw new BadRequestException('employeeId is required');
    }
    return this.salaryService.getTimeline(employeeId);
  }

  // ─── PDF EXPORTS ──────────────────────────────────────────────────

  @Get('payroll/:id/pdf')
  @RequirePermissions('salary.read')
  async getPayrollPdf(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('download') download: string | undefined,
    @Res() res: Response,
  ) {
    const { buffer, filename } = await this.salaryService.generatePayslipPdf(id);
    const disposition = download ? 'attachment' : 'inline';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `${disposition}; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    );
    res.setHeader('Content-Length', buffer.length);
    res.end(buffer);
  }

  @Get('statement/pdf')
  @RequirePermissions('salary.read')
  async getStatementPdf(
    @Query('employeeId') employeeId: string,
    @Query('download') download: string | undefined,
    @Res() res: Response,
  ) {
    if (!employeeId) {
      throw new BadRequestException('employeeId is required');
    }
    const { buffer, filename } = await this.salaryService.generateStatementPdf(employeeId);
    const disposition = download ? 'attachment' : 'inline';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `${disposition}; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    );
    res.setHeader('Content-Length', buffer.length);
    res.end(buffer);
  }
}
