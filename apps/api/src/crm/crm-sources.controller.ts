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

import { AuthSessionGuard } from '../auth/auth-session.guard.js';
import { MustChangePasswordGuard } from '../auth/must-change-password.guard.js';
import { PermissionsGuard } from '../auth/permissions.guard.js';
import { RequirePermissions } from '../auth/permissions.decorator.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';

import { CrmSourcesService } from './crm-sources.service.js';
import {
  CreateLeadSourceDto,
  ListLeadSourcesDto,
  UpdateLeadSourceDto,
} from './dto/lead-source.dto.js';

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

@Controller('crm/sources')
@UseGuards(AuthSessionGuard, MustChangePasswordGuard, PermissionsGuard)
export class CrmSourcesController {
  constructor(private readonly sourcesService: CrmSourcesService) {}

  @Get()
  @RequirePermissions('leads.read')
  list(@Query() query: ListLeadSourcesDto) {
    return this.sourcesService.list(query);
  }

  @Post()
  @RequirePermissions('leads.sources.manage')
  create(
    @Body() dto: CreateLeadSourceDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.sourcesService.create(dto, getActorAccountId(request));
  }

  @Get(':id')
  @RequirePermissions('leads.read')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.sourcesService.findOne(id);
  }

  @Patch(':id')
  @RequirePermissions('leads.sources.manage')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLeadSourceDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.sourcesService.update(id, dto, getActorAccountId(request));
  }

  @Delete(':id')
  @RequirePermissions('leads.sources.manage')
  archive(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.sourcesService.archive(id, getActorAccountId(request));
  }

  @Post(':id/restore')
  @RequirePermissions('leads.sources.manage')
  restore(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.sourcesService.restore(id, getActorAccountId(request));
  }
}
