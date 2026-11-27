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
import { RequireAnyPermissions, RequirePermissions } from '../auth/permissions.decorator.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';

import { CrmMeetingsService } from './crm-meetings.service.js';
import {
  ListMeetingsDto,
  RespondMeetingDto,
  UpdateMeetingDto,
} from './dto/lead-meeting.dto.js';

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

@Controller('crm/meetings')
@UseGuards(AuthSessionGuard, MustChangePasswordGuard, PermissionsGuard)
export class CrmMeetingsController {
  constructor(private readonly meetingsService: CrmMeetingsService) {}

  @Get()
  @RequireAnyPermissions(
    'leads.read',
    'leads.read.own',
    'leads.meetings.manage',
    'leads.meetings.own',
  )
  listAll(
    @Query() query: ListMeetingsDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.meetingsService.listAll(query, getActorAccountId(request), request.authUser);
  }

  @Patch(':id')
  @RequireAnyPermissions('leads.meetings.manage', 'leads.meetings.own')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMeetingDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.meetingsService.update(id, dto, request.authUser);
  }

  @Post(':id/respond')
  @RequireAnyPermissions(
    'leads.read',
    'leads.read.own',
    'leads.meetings.manage',
    'leads.meetings.own',
  )
  respond(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RespondMeetingDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.meetingsService.respond(id, getActorAccountId(request), dto);
  }

  @Post(':id/attendees')
  @RequirePermissions('leads.meetings.manage')
  addAttendee(
    @Param('id', ParseUUIDPipe) id: string,
    @Body('accountId', ParseUUIDPipe) accountId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.meetingsService.addAttendee(id, accountId, getActorAccountId(request));
  }

  @Delete(':id/attendees/:accountId')
  @RequirePermissions('leads.meetings.manage')
  removeAttendee(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('accountId', ParseUUIDPipe) accountId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.meetingsService.removeAttendee(id, accountId, getActorAccountId(request));
  }
}
