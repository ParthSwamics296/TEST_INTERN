import {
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
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { DualAuthGuard } from '../auth/dual-auth.guard.js';
import { MustChangePasswordGuard } from '../auth/must-change-password.guard.js';
import { PermissionsGuard } from '../auth/permissions.guard.js';
import { RequireAnyPermissions } from '../auth/permissions.decorator.js';
import { AllowApiKey } from '../auth/allow-api-key.decorator.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { PeriodicBillsService } from './periodic-bills.service.js';
import { CreatePeriodicBillDto } from './dto/create-periodic-bill.dto.js';
import { UpdatePeriodicBillDto } from './dto/update-periodic-bill.dto.js';
import { CreateBillRecordDto } from './dto/create-bill-record.dto.js';
import { ListPeriodicBillsQueryDto } from './dto/list-periodic-bills-query.dto.js';
import { SaveCycleRecordDto, BatchSaveCycleRecordsDto } from './dto/cycle-record.dto.js';

type AuthenticatedRequest = Request & {
  authUser: AuthenticatedUser;
};

function getAuthUser(req: AuthenticatedRequest) {
  if (!req.authUser) {
    throw new UnauthorizedException('Authentication required.');
  }
  return {
    accountId: req.authUser.accountId,
    loginCode: req.authUser.loginCode,
    displayName: req.authUser.displayName ?? req.authUser.loginCode,
    employeeId: req.authUser.employeeId,
    roles: req.authUser.roles ?? [],
    permissions: req.authUser.permissions ?? [],
  };
}

@Controller('periodic-bills')
@UseGuards(DualAuthGuard, MustChangePasswordGuard, PermissionsGuard)
export class PeriodicBillsController {
  constructor(private readonly periodicBillsService: PeriodicBillsService) {}

  @Get()
  @AllowApiKey()
  @RequireAnyPermissions('expenses.read', 'periodic_bills.read', 'expenses.admin')
  list(@Query() query: ListPeriodicBillsQueryDto) {
    return this.periodicBillsService.list(query);
  }

  @Get('dashboard')
  @AllowApiKey()
  @RequireAnyPermissions('expenses.read', 'periodic_bills.read', 'expenses.admin')
  dashboard() {
    return this.periodicBillsService.dashboard();
  }

  @Get('burn')
  @AllowApiKey()
  @RequireAnyPermissions('expenses.read', 'periodic_bills.read', 'expenses.admin')
  burn() {
    return this.periodicBillsService.burn();
  }

  @Get('monthly-cycle')
  @AllowApiKey()
  @RequireAnyPermissions('expenses.read', 'periodic_bills.read', 'expenses.admin')
  monthlyCycle(
    @Query('month') month?: string,
    @Query('year') year?: string,
  ) {
    const now = new Date();
    const m = month ? parseInt(month, 10) : now.getMonth() + 1;
    const y = year ? parseInt(year, 10) : now.getFullYear();
    return this.periodicBillsService.monthlyCycle(m, y);
  }

  @Post('cycle-record')
  @RequireAnyPermissions('expenses.manage_funds', 'expenses.admin', 'periodic_bills.manage', 'expenses.approve', 'expenses.review', 'expenses.read')
  saveCycleRecord(
    @Body() dto: SaveCycleRecordDto,
    @Req() req: AuthenticatedRequest,
  ) {
    const user = getAuthUser(req);
    return this.periodicBillsService.saveCycleRecord(dto, user.loginCode);
  }

  @Post('batch-cycle-records')
  @RequireAnyPermissions('expenses.manage_funds', 'expenses.admin', 'periodic_bills.manage', 'expenses.approve', 'expenses.review', 'expenses.read')
  batchSaveCycleRecords(
    @Body() dto: BatchSaveCycleRecordsDto,
    @Req() req: AuthenticatedRequest,
  ) {
    const user = getAuthUser(req);
    return this.periodicBillsService.batchSaveCycleRecords(dto, user.loginCode);
  }

  @Get('lookup')
  @AllowApiKey()
  @RequireAnyPermissions('expenses.read', 'expenses.submit', 'periodic_bills.read')
  lookup() {
    return this.periodicBillsService.lookup();
  }

  @Get(':id')
  @RequireAnyPermissions('expenses.read', 'periodic_bills.read', 'expenses.admin')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.periodicBillsService.findOne(id);
  }

  @Post()
  @RequireAnyPermissions('expenses.manage_funds', 'expenses.admin', 'periodic_bills.manage', 'expenses.approve', 'expenses.review', 'expenses.read')
  create(@Body() dto: CreatePeriodicBillDto, @Req() req: AuthenticatedRequest) {
    const user = getAuthUser(req);
    return this.periodicBillsService.create(dto, user.accountId);
  }

  @Patch(':id')
  @RequireAnyPermissions('expenses.manage_funds', 'expenses.admin', 'periodic_bills.manage', 'expenses.approve', 'expenses.review', 'expenses.read')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePeriodicBillDto,
  ) {
    return this.periodicBillsService.update(id, dto);
  }

  @Post(':id/records')
  @RequireAnyPermissions('expenses.manage_funds', 'expenses.admin', 'periodic_bills.manage', 'expenses.approve', 'expenses.review', 'expenses.read')
  addRecord(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateBillRecordDto,
    @Req() req: AuthenticatedRequest,
  ) {
    const user = getAuthUser(req);
    return this.periodicBillsService.addRecord(id, dto, user.accountId, user.loginCode);
  }

  @Delete(':id/records/:recordId')
  @RequireAnyPermissions('expenses.admin', 'periodic_bills.manage')
  deleteRecord(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('recordId', ParseUUIDPipe) recordId: string,
  ) {
    return this.periodicBillsService.deleteRecord(id, recordId);
  }

  @Post('bulk-status')
  @RequireAnyPermissions('expenses.manage_funds', 'expenses.admin', 'periodic_bills.manage')
  bulkStatus(@Body() body: { ids: string[]; status: 'ACTIVE' | 'DISCONTINUED' }) {
    return this.periodicBillsService.bulkStatus(body.ids, body.status);
  }

  @Post('generate-cycle')
  @RequireAnyPermissions('expenses.manage_funds', 'expenses.admin', 'periodic_bills.manage')
  generateCycle(
    @Body() body: { billIds?: string[]; targetDate?: string },
    @Req() req: AuthenticatedRequest,
  ) {
    const user = getAuthUser(req);
    return this.periodicBillsService.generateCycle(body.billIds, body.targetDate, user.loginCode);
  }
}
