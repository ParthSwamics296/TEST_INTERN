import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  NotFoundException,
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

import { AuthSessionGuard } from '../auth/auth-session.guard.js';
import { MustChangePasswordGuard } from '../auth/must-change-password.guard.js';
import { PermissionsGuard } from '../auth/permissions.guard.js';
import { RequireAnyPermissions } from '../auth/permissions.decorator.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';

import { CrmCustomOptionsService } from './crm-custom-options.service.js';
import {
  CreateCustomOptionDto,
  DeleteCustomOptionDto,
  ReorderCustomOptionsDto,
  UpdateCustomOptionDto,
} from './dto/custom-option.dto.js';

type AuthenticatedRequest = Request & {
  authUser: AuthenticatedUser;
};

export function getRequiredPermissionForCategory(category: string): string {
  const cat = (category || '').trim().toUpperCase();
  switch (cat) {
    case 'INSTALLATION_TYPE':
    case 'LIGHTING_FIXTURE_TYPE':
    case 'LEAD_STATUS':
    case 'EVENT_TYPE':
    case 'FOLLOW_UP_TYPE':
    case 'BUDGETARY_PIXEL_PITCH':
      return 'custom_options.crm.manage';

    case 'EMPLOYEE_STATUS':
    case 'EMPLOYEE_JOB_TYPE':
    case 'EMPLOYEE_ROLE':
    case 'EMPLOYEE_INSURANCE_STATUS':
    case 'EMPLOYEE_BLOOD_GROUP':
      return 'custom_options.hrm.manage';

    case 'PROJECT_STATUS':
    case 'PROJECT_CATEGORY':
    case 'CLIENT_TYPE':
    case 'CLIENT_STATUS':
    case 'PROJECT_CREW_ROLE':
      return 'custom_options.operations.manage';

    case 'EXPENSE_CATEGORY':
    case 'EXPENSE_PAYMENT_MODE':
    case 'EXPENSE_LOCATION':
      return 'custom_options.finance.manage';

    default:
      return 'custom_options.manage';
  }
}

function getActorAccountId(request: AuthenticatedRequest): string {
  const accountId = request.authUser?.accountId;
  if (!accountId) {
    throw new UnauthorizedException('Authenticated account not found');
  }
  return accountId;
}

@Controller('crm/custom-options')
@UseGuards(AuthSessionGuard, MustChangePasswordGuard)
export class CrmCustomOptionsController {
  constructor(private readonly customOptionsService: CrmCustomOptionsService) {}

  private assertCanManageCategory(authUser: AuthenticatedUser, category: string) {
    if (authUser?.loginCode === 'RCX00000' || authUser?.isSystemAccount) {
      return;
    }
    const permissions = new Set(authUser?.permissions ?? []);
    if (permissions.has('custom_options.manage')) {
      return;
    }
    const requiredPermission = getRequiredPermissionForCategory(category);
    if (!permissions.has(requiredPermission)) {
      throw new ForbiddenException(
        `Insufficient permissions: managing enums for category "${category}" requires "${requiredPermission}".`,
      );
    }
  }

  private async assertCanManageOption(authUser: AuthenticatedUser, optionId: string) {
    if (authUser?.loginCode === 'RCX00000' || authUser?.isSystemAccount) {
      return;
    }
    const permissions = new Set(authUser?.permissions ?? []);
    if (permissions.has('custom_options.manage')) {
      return;
    }
    const option = await this.customOptionsService.getOptionById(optionId);
    if (!option) {
      throw new NotFoundException('Custom option not found.');
    }
    this.assertCanManageCategory(authUser, option.category);
  }

  @Get()
  getOptions(
    @Query('category') category?: string,
    @Query('includeUsage') includeUsage?: string,
  ) {
    const withUsage = includeUsage === 'true' || includeUsage === '1';
    return this.customOptionsService.getOptions(category, withUsage);
  }

  @Post()
  @UseGuards(PermissionsGuard)
  @RequireAnyPermissions(
    'custom_options.manage',
    'custom_options.crm.manage',
    'custom_options.hrm.manage',
    'custom_options.operations.manage',
    'custom_options.finance.manage',
  )
  create(
    @Body() dto: CreateCustomOptionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    const actorAccountId = getActorAccountId(request);
    this.assertCanManageCategory(request.authUser, dto.category);
    return this.customOptionsService.create(dto, actorAccountId);
  }

  @Patch('reorder')
  @UseGuards(PermissionsGuard)
  @RequireAnyPermissions(
    'custom_options.manage',
    'custom_options.crm.manage',
    'custom_options.hrm.manage',
    'custom_options.operations.manage',
    'custom_options.finance.manage',
  )
  async reorder(
    @Body() dto: ReorderCustomOptionsDto,
    @Req() request: AuthenticatedRequest,
  ) {
    const actorAccountId = getActorAccountId(request);
    this.assertCanManageCategory(request.authUser, dto.category);
    return this.customOptionsService.reorder(dto.category, dto.orderedIds, actorAccountId);
  }

  @Patch(':id')
  @UseGuards(PermissionsGuard)
  @RequireAnyPermissions(
    'custom_options.manage',
    'custom_options.crm.manage',
    'custom_options.hrm.manage',
    'custom_options.operations.manage',
    'custom_options.finance.manage',
  )
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCustomOptionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    const actorAccountId = getActorAccountId(request);
    await this.assertCanManageOption(request.authUser, id);
    return this.customOptionsService.update(id, dto, actorAccountId);
  }

  @Delete(':id')
  @UseGuards(PermissionsGuard)
  @RequireAnyPermissions(
    'custom_options.manage',
    'custom_options.crm.manage',
    'custom_options.hrm.manage',
    'custom_options.operations.manage',
    'custom_options.finance.manage',
  )
  async delete(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('mergeIntoId') mergeIntoIdQuery: string | undefined,
    @Body() body: DeleteCustomOptionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    const actorAccountId = getActorAccountId(request);
    await this.assertCanManageOption(request.authUser, id);
    const mergeIntoId = body?.mergeIntoId || mergeIntoIdQuery;
    return this.customOptionsService.delete(id, mergeIntoId, actorAccountId);
  }
}
