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
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { CrmContactsService } from './crm-contacts.service.js';
import {
  CreateContactDto,
  LinkEntityDto,
  ListContactsQueryDto,
  UnlinkEntityDto,
  UpdateContactDto,
} from './dto/lead-contact.dto.js';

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

@Controller('crm/contacts')
@UseGuards(DualAuthGuard, MustChangePasswordGuard, PermissionsGuard)
export class CrmContactsController {
  constructor(private readonly contactsService: CrmContactsService) {}

  @Get()
  @RequireAnyPermissions(
    'leads.read',
    'leads.read.own',
    'clients.read',
    'projects.read',
    'leads.contacts.manage',
  )
  list(@Query() query: ListContactsQueryDto) {
    return this.contactsService.listContacts(query);
  }

  @Get('search')
  @RequireAnyPermissions(
    'leads.read',
    'leads.read.own',
    'clients.read',
    'projects.read',
    'leads.contacts.manage',
  )
  searchAutocomplete(@Query('search') search?: string) {
    return this.contactsService.searchAutocomplete(search);
  }

  @Get(':id')
  @RequireAnyPermissions(
    'leads.read',
    'leads.read.own',
    'clients.read',
    'projects.read',
    'leads.contacts.manage',
  )
  getOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.contactsService.getContact(id);
  }

  @Post()
  @RequireAnyPermissions(
    'leads.contacts.manage',
    'leads.create',
    'leads.update',
    'projects.update',
    'clients.update',
  )
  create(@Body() dto: CreateContactDto, @Req() req: AuthenticatedRequest) {
    const actorAccountId = getActorAccountId(req);
    return this.contactsService.createContact(dto, actorAccountId);
  }

  @Patch(':id')
  @RequireAnyPermissions(
    'leads.contacts.manage',
    'leads.update',
    'projects.update',
    'clients.update',
  )
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateContactDto,
    @Req() req: AuthenticatedRequest,
  ) {
    const actorAccountId = getActorAccountId(req);
    return this.contactsService.updateContact(id, dto, actorAccountId);
  }

  @Delete(':id')
  @RequireAnyPermissions(
    'leads.contacts.manage',
    'leads.archive',
    'projects.archive',
    'clients.archive',
  )
  delete(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthenticatedRequest) {
    const actorAccountId = getActorAccountId(req);
    return this.contactsService.deleteContact(id, actorAccountId);
  }

  @Post(':id/link')
  @RequireAnyPermissions(
    'leads.contacts.manage',
    'leads.update',
    'projects.update',
    'clients.update',
  )
  linkEntity(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LinkEntityDto,
    @Req() req: AuthenticatedRequest,
  ) {
    const actorAccountId = getActorAccountId(req);
    return this.contactsService.linkContactToEntity(id, dto, actorAccountId);
  }

  @Post(':id/unlink')
  @RequireAnyPermissions(
    'leads.contacts.manage',
    'leads.update',
    'projects.update',
    'clients.update',
  )
  unlinkEntity(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UnlinkEntityDto,
    @Req() req: AuthenticatedRequest,
  ) {
    const actorAccountId = getActorAccountId(req);
    return this.contactsService.unlinkContactFromEntity(id, dto, actorAccountId);
  }
}
