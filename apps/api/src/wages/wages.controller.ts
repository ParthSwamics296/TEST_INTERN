import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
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
import { RequireAnyPermissions } from '../auth/permissions.decorator.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';

import { WagesService } from './wages.service.js';
import { UpsertWageProfileDto } from './dto/wage-profile.dto.js';
import {
  BatchCreateDailyWagesDto,
  CheckConflictsDto,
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

@Controller('wages')
@UseGuards(AuthSessionGuard, MustChangePasswordGuard, PermissionsGuard)
export class WagesController {
  constructor(private readonly wagesService: WagesService) {}

  // ─── DASHBOARD ────────────────────────────────────────────────────

  @Get('dashboard')
  @RequireAnyPermissions('wages.read', 'salary.read', 'hrm.read')
  getDashboard(@Query() query: WagesDashboardQueryDto) {
    return this.wagesService.getDashboard(query);
  }

  // ─── WAGE PROFILES ────────────────────────────────────────────────

  @Get('profile/:employeeId')
  @RequireAnyPermissions('wages.read', 'salary.read', 'hrm.read')
  async getProfile(@Param('employeeId', ParseUUIDPipe) employeeId: string) {
    const profile = await this.wagesService.getProfile(employeeId);
    return profile ?? {};
  }

  @Post('profile')
  @RequireAnyPermissions('wages.create', 'salary.create', 'hrm.write')
  upsertProfile(
    @Body() dto: UpsertWageProfileDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.wagesService.upsertProfile(dto, getActorAccountId(request));
  }

  // ─── DAILY WAGES ──────────────────────────────────────────────────

  @Get('daily')
  @RequireAnyPermissions('wages.read', 'salary.read', 'hrm.read')
  getDailyWages(@Query() query: DailyWageListQueryDto) {
    return this.wagesService.getDailyWages(query);
  }

  @Post('daily')
  @RequireAnyPermissions('wages.create', 'salary.create', 'hrm.write')
  createDailyWage(
    @Body() dto: CreateDailyWageDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.wagesService.createDailyWage(dto, getActorAccountId(request));
  }

  @Post('daily/check-conflicts')
  @RequireAnyPermissions('wages.read', 'salary.read', 'hrm.read')
  checkConflicts(@Body() dto: CheckConflictsDto) {
    return this.wagesService.checkConflicts(dto.items || []);
  }

  @Post('daily/batch')
  @RequireAnyPermissions('wages.create', 'salary.create', 'hrm.write')
  batchCreateDailyWages(
    @Body() dto: BatchCreateDailyWagesDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.wagesService.batchCreateDailyWages(dto, getActorAccountId(request));
  }

  @Patch('daily/:id')
  @RequireAnyPermissions('wages.create', 'salary.create', 'hrm.write')
  updateDailyWage(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDailyWageDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.wagesService.updateDailyWage(id, dto, getActorAccountId(request));
  }

  @Delete('daily/:id')
  @RequireAnyPermissions('wages.delete', 'salary.delete', 'hrm.delete', 'wages.write', 'wages.create', 'salary.create', 'hrm.write')
  deleteDailyWage(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.wagesService.deleteDailyWage(id, getActorAccountId(request));
  }

  // ─── DISBURSEMENTS / PAYMENTS ─────────────────────────────────────

  @Get('payments')
  @RequireAnyPermissions('wages.read', 'salary.read', 'hrm.read')
  getPaymentsList(@Query() query: WagePaymentListQueryDto) {
    return this.wagesService.getPaymentsList(query);
  }

  @Post('payments')
  @RequireAnyPermissions('wages.payment.create', 'salary.payment.create', 'hrm.write')
  recordPayment(
    @Body() dto: RecordWagePaymentDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.wagesService.recordPayment(dto, getActorAccountId(request));
  }

  @Delete('payments/:id')
  @RequireAnyPermissions('wages.delete', 'salary.delete', 'hrm.delete', 'wages.payment.create', 'salary.payment.create', 'hrm.write')
  deletePayment(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.wagesService.deletePayment(id, getActorAccountId(request));
  }

  // ─── STATEMENT / LEDGER ───────────────────────────────────────────

  @Get('statement')
  @RequireAnyPermissions('wages.read', 'salary.read', 'hrm.read')
  getStatement(@Query() query: WageStatementQueryDto) {
    return this.wagesService.getStatement(query);
  }

  @Get('statement/pdf')
  @RequireAnyPermissions('wages.read', 'salary.read', 'hrm.read')
  async getStatementPdf(
    @Query('employeeId') employeeId: string,
    @Query('download') download: string | undefined,
    @Res() res: Response,
  ) {
    if (!employeeId) {
      throw new BadRequestException('employeeId is required');
    }
    const { buffer, filename } = await this.wagesService.generateStatementPdf(employeeId);
    const disposition = download ? 'attachment' : 'inline';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `${disposition}; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    );
    res.setHeader('Content-Length', buffer.length);
    res.end(buffer);
  }

  // ─── TIMELINE ─────────────────────────────────────────────────────

  @Get('timeline')
  @RequireAnyPermissions('wages.read', 'salary.read', 'hrm.read')
  getTimeline(@Query('employeeId', ParseUUIDPipe) employeeId: string) {
    return this.wagesService.getTimeline(employeeId);
  }
}
