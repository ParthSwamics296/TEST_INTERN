import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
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
import { DualAuthGuard } from '../auth/dual-auth.guard.js';
import { MustChangePasswordGuard } from '../auth/must-change-password.guard.js';
import { PermissionsGuard } from '../auth/permissions.guard.js';
import { RequireAnyPermissions } from '../auth/permissions.decorator.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { CompanyAccountsService } from './company-accounts.service.js';
import {
  CompanyAccountQueryDto,
  CreateCreditDto,
  CreateDebitDto,
  UpdateCreditDto,
  UpdateDebitDto,
  UpdateOpeningBalanceDto,
} from './dto/company-account.dto.js';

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

@Controller('company-accounts')
@UseGuards(DualAuthGuard, MustChangePasswordGuard, PermissionsGuard)
export class CompanyAccountsController {
  constructor(private readonly accountsService: CompanyAccountsService) {}

  @Get('summary')
  @RequireAnyPermissions(
    'company_accounts.read',
    'company_accounts.create',
    'company_accounts.manage',
    'expenses.read',
    'expenses.admin',
    'expenses.manage_funds',
    'apps.accounts.self',
  )
  getSummary() {
    return this.accountsService.getSummary();
  }

  @Get('opening-balance')
  @RequireAnyPermissions(
    'company_accounts.read',
    'company_accounts.manage',
    'company_accounts.admin',
    'expenses.admin',
    'apps.accounts.self',
  )
  getOpeningBalance() {
    return this.accountsService.getSummary();
  }

  @Post('opening-balance')
  @RequireAnyPermissions(
    'company_accounts.manage',
    'company_accounts.admin',
    'expenses.admin',
    'apps.accounts.self',
  )
  updateOpeningBalance(@Body() dto: UpdateOpeningBalanceDto) {
    return this.accountsService.updateOpeningBalance(dto);
  }

  @Get('transactions')
  @RequireAnyPermissions(
    'company_accounts.read',
    'company_accounts.create',
    'company_accounts.manage',
    'expenses.read',
    'expenses.admin',
    'expenses.manage_funds',
    'apps.accounts.self',
  )
  getTransactions(@Query() query: CompanyAccountQueryDto) {
    return this.accountsService.getTransactions(query);
  }

  @Get('credits')
  @RequireAnyPermissions(
    'company_accounts.read',
    'company_accounts.create',
    'company_accounts.manage',
    'expenses.read',
    'expenses.admin',
    'expenses.manage_funds',
    'apps.accounts.self',
  )
  getCredits(@Query() query: CompanyAccountQueryDto) {
    return this.accountsService.getTransactions({ ...query, type: 'CREDIT' });
  }

  @Get('credits/:id')
  @RequireAnyPermissions(
    'company_accounts.read',
    'company_accounts.create',
    'company_accounts.manage',
    'expenses.read',
    'expenses.admin',
    'expenses.manage_funds',
    'apps.accounts.self',
  )
  getCredit(@Param('id', ParseUUIDPipe) id: string) {
    return this.accountsService.getCredit(id);
  }

  @Post('credits')
  @RequireAnyPermissions(
    'company_accounts.create',
    'company_accounts.manage',
    'expenses.admin',
    'expenses.manage_funds',
    'apps.accounts.self',
  )
  createCredit(@Body() dto: CreateCreditDto, @Req() req: AuthenticatedRequest) {
    const user = getAuthUser(req);
    return this.accountsService.createCredit(dto, user.accountId, user.loginCode);
  }

  @Patch('credits/:id')
  @RequireAnyPermissions(
    'company_accounts.manage',
    'company_accounts.create',
    'expenses.admin',
    'expenses.manage_funds',
    'apps.accounts.self',
  )
  updateCredit(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCreditDto,
    @Req() req: AuthenticatedRequest,
  ) {
    const user = getAuthUser(req);
    return this.accountsService.updateCredit(id, dto, user.accountId, user.loginCode);
  }

  @Delete('credits/:id')
  @RequireAnyPermissions(
    'company_accounts.manage',
    'company_accounts.admin',
    'company_accounts.create',
    'expenses.admin',
    'expenses.manage_funds',
    'apps.accounts.self',
  )
  deleteCredit(
    @Param('id', ParseUUIDPipe) id: string,
    @Body('reason') reason: string,
    @Req() req: AuthenticatedRequest,
  ) {
    const user = getAuthUser(req);
    return this.accountsService.deleteCredit(id, reason, user.accountId, user.loginCode);
  }

  @Get('debits')
  @RequireAnyPermissions(
    'company_accounts.read',
    'company_accounts.create',
    'company_accounts.manage',
    'expenses.read',
    'expenses.admin',
    'expenses.manage_funds',
    'apps.accounts.self',
  )
  getDebits(@Query() query: CompanyAccountQueryDto) {
    return this.accountsService.getTransactions({ ...query, type: 'DEBIT' });
  }

  @Get('debits/:id')
  @RequireAnyPermissions(
    'company_accounts.read',
    'company_accounts.create',
    'company_accounts.manage',
    'expenses.read',
    'expenses.admin',
    'expenses.manage_funds',
    'apps.accounts.self',
  )
  getDebit(@Param('id', ParseUUIDPipe) id: string) {
    return this.accountsService.getDebit(id);
  }

  @Post('debits')
  @RequireAnyPermissions(
    'company_accounts.create',
    'company_accounts.manage',
    'expenses.admin',
    'expenses.manage_funds',
    'apps.accounts.self',
  )
  createDebit(@Body() dto: CreateDebitDto, @Req() req: AuthenticatedRequest) {
    const user = getAuthUser(req);
    return this.accountsService.createDebit(dto, user.accountId, user.loginCode);
  }

  @Patch('debits/:id')
  @RequireAnyPermissions(
    'company_accounts.manage',
    'company_accounts.create',
    'expenses.admin',
    'expenses.manage_funds',
    'apps.accounts.self',
  )
  updateDebit(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDebitDto,
    @Req() req: AuthenticatedRequest,
  ) {
    const user = getAuthUser(req);
    return this.accountsService.updateDebit(id, dto, user.accountId, user.loginCode);
  }

  @Delete('debits/:id')
  @RequireAnyPermissions(
    'company_accounts.manage',
    'company_accounts.admin',
    'company_accounts.create',
    'expenses.admin',
    'expenses.manage_funds',
    'apps.accounts.self',
  )
  deleteDebit(
    @Param('id', ParseUUIDPipe) id: string,
    @Body('reason') reason: string,
    @Req() req: AuthenticatedRequest,
  ) {
    const user = getAuthUser(req);
    return this.accountsService.deleteDebit(id, reason, user.accountId, user.loginCode);
  }

  @Post('link-historical-debits')
  @RequireAnyPermissions(
    'company_accounts.manage',
    'company_accounts.admin',
    'company_accounts.create',
    'expenses.admin',
    'expenses.manage_funds',
    'apps.accounts.self',
  )
  linkHistoricalDebits(@Req() req: AuthenticatedRequest) {
    const user = getAuthUser(req);
    return this.accountsService.linkHistoricalDebits(user.accountId, user.loginCode);
  }

  @Get('cash-flow')
  @RequireAnyPermissions(
    'company_accounts.read',
    'company_accounts.manage',
    'expenses.read',
    'expenses.admin',
    'expenses.manage_funds',
  )
  getCashFlow() {
    return this.accountsService.getCashFlowMetrics();
  }

  @Get('statement')
  @Header('Content-Type', 'text/csv')
  @Header('Content-Disposition', 'attachment; filename="company-account-statement.csv"')
  @RequireAnyPermissions(
    'company_accounts.read',
    'company_accounts.manage',
    'expenses.read',
    'expenses.admin',
    'expenses.manage_funds',
  )
  async downloadStatement(@Query() query: CompanyAccountQueryDto, @Res() res: Response) {
    const csv = await this.accountsService.generateStatementCsv(query);
    res.send(csv);
  }
}
