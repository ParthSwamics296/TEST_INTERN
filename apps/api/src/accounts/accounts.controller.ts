import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import { AccountsService } from './accounts.service.js';
import { CompanyAccountsService } from '../company-accounts/company-accounts.service.js';
import { Query } from '@nestjs/common';
import { CreateAccountDto } from './dto/create-account.dto.js';
import { UpdateAccountRolesDto } from './dto/update-account-roles.dto.js';
import { CreateRoleDto } from './dto/create-role.dto.js';
import { UpdateRoleDto } from './dto/update-role.dto.js';
import { UpdateRolePermissionsDto } from './dto/update-role-permissions.dto.js';

import {
  AuthSessionGuard,
  type AuthenticatedRequest,
} from '../auth/auth-session.guard.js';
import { MustChangePasswordGuard } from '../auth/must-change-password.guard.js';
import { PermissionsGuard } from '../auth/permissions.guard.js';
import { AuthOriginGuard } from '../auth/auth-origin.guard.js';
import { RequirePermissions } from '../auth/permissions.decorator.js';

@Controller('accounts')
@UseGuards(AuthSessionGuard, MustChangePasswordGuard, PermissionsGuard)
export class AccountsController {
  constructor(
    private readonly accountsService: AccountsService,
    private readonly companyAccountsService: CompanyAccountsService,
  ) {}

  private actorId(request: AuthenticatedRequest): string {
    const accountId = request.authUser?.accountId;

    if (!accountId) {
      throw new Error('Authenticated account is missing.');
    }

    return accountId;
  }

  @Get()
  @RequirePermissions('account.manage')
  listAccounts() {
    return this.accountsService.listAccounts();
  }

  @Get('roles')
  @RequirePermissions('account.manage')
  listRoles() {
    return this.accountsService.listRoles();
  }

  @Get('eligible-employees')
  @RequirePermissions('account.manage')
  listEligibleEmployees() {
    return this.accountsService.listEligibleEmployees();
  }

  @Post()
  @UseGuards(AuthOriginGuard)
  @RequirePermissions('account.manage', 'role.manage')
  createAccount(
    @Body() dto: CreateAccountDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.accountsService.createAccount(dto, this.actorId(request));
  }

  @Patch(':id/roles')
  @UseGuards(AuthOriginGuard)
  @RequirePermissions('account.manage', 'role.manage')
  updateRoles(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAccountRolesDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.accountsService.updateRoles(id, dto, this.actorId(request));
  }

  @Patch(':id/deactivate')
  @UseGuards(AuthOriginGuard)
  @RequirePermissions('account.manage')
  deactivateAccount(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.accountsService.deactivateAccount(id, this.actorId(request));
  }

  @Patch(':id/reactivate')
  @UseGuards(AuthOriginGuard)
  @RequirePermissions('account.manage')
  reactivateAccount(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.accountsService.reactivateAccount(id, this.actorId(request));
  }

  @Post(':id/reset-password')
  @UseGuards(AuthOriginGuard)
  @RequirePermissions('account.manage')
  resetPassword(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.accountsService.resetPassword(id, this.actorId(request));
  }

  @Post(':id/unlock')
  @UseGuards(AuthOriginGuard)
  @RequirePermissions('account.manage')
  unlockAccount(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.accountsService.unlockAccount(id, this.actorId(request));
  }

  @Post('roles')
  @UseGuards(AuthOriginGuard)
  @RequirePermissions('account.manage', 'role.manage')
  createRole(@Body() dto: CreateRoleDto, @Req() request: AuthenticatedRequest) {
    return this.accountsService.createRole(dto, this.actorId(request));
  }

  @Patch('roles/:id')
  @UseGuards(AuthOriginGuard)
  @RequirePermissions('account.manage', 'role.manage')
  updateRole(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRoleDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.accountsService.updateRole(id, dto, this.actorId(request));
  }

  @Patch('roles/:id/permissions')
  @UseGuards(AuthOriginGuard)
  @RequirePermissions('account.manage', 'role.manage')
  updateRolePermissions(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRolePermissionsDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.accountsService.updateRolePermissions(
      id,
      dto,
      this.actorId(request),
    );
  }

  @Delete('roles/:id')
  @UseGuards(AuthOriginGuard)
  @RequirePermissions('account.manage', 'role.manage')
  deleteRole(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.accountsService.deleteRole(id, this.actorId(request));
  }

  @Get('permissions')
  @RequirePermissions('account.manage', 'role.manage')
  listPermissions() {
    return this.accountsService.listPermissions();
  }
}
