import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';

import { AuthSessionGuard } from '../auth/auth-session.guard.js';
import { MustChangePasswordGuard } from '../auth/must-change-password.guard.js';
import { PermissionsGuard } from '../auth/permissions.guard.js';
import { RequireAnyPermissions, RequirePermissions } from '../auth/permissions.decorator.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';

import { CrmFollowUpsService } from './crm-followups.service.js';
import {
  ListFollowUpsDto,
  UpdateFollowUpDto,
} from './dto/lead-followup.dto.js';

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

@Controller('crm/follow-ups')
@UseGuards(AuthSessionGuard, MustChangePasswordGuard, PermissionsGuard)
export class CrmFollowUpsController {
  constructor(private readonly followUpsService: CrmFollowUpsService) {}

  @Get()
  @RequireAnyPermissions(
    'leads.read',
    'leads.read.own',
    'leads.followups.manage',
    'leads.followups.own',
  )
  listAll(
    @Query() query: ListFollowUpsDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.followUpsService.listAll(query, getActorAccountId(request), request.authUser);
  }

  @Patch(':id')
  @RequireAnyPermissions('leads.followups.manage', 'leads.followups.own')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFollowUpDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.followUpsService.update(id, dto, request.authUser);
  }
}
