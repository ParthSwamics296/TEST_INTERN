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
import { RequirePermissions } from '../auth/permissions.decorator.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { ClientsService } from './clients.service.js';
import { ClientContactItemDto, CreateClientDto } from './dto/create-client.dto.js';
import { UpdateClientDto } from './dto/update-client.dto.js';
import { ClientQueryDto } from './dto/client-query.dto.js';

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

@Controller('clients')
@UseGuards(DualAuthGuard, MustChangePasswordGuard, PermissionsGuard)
export class ClientsController {
  constructor(private readonly clientsService: ClientsService) {}

  @Post()
  @RequirePermissions('clients.create')
  async create(@Body() dto: CreateClientDto, @Req() req: AuthenticatedRequest) {
    const actorAccountId = getActorAccountId(req);
    return this.clientsService.create(dto, actorAccountId);
  }

  @Get()
  @RequirePermissions('clients.read')
  async findAll(@Query() query: ClientQueryDto) {
    return this.clientsService.findAll(query);
  }

  @Get('autocomplete')
  @RequirePermissions('clients.read')
  async autocomplete(@Query('search') search?: string) {
    return this.clientsService.getAutocompleteList(search);
  }

  @Get('next-id')
  @RequirePermissions('clients.read')
  async getNextId(@Query('date') date?: string) {
    const nextId = await this.clientsService.generateNextClientId(date);
    return { nextId };
  }

  @Get(':id')
  @RequirePermissions('clients.read')
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.clientsService.findOne(id);
  }

  @Patch(':id')
  @RequirePermissions('clients.update')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateClientDto,
    @Req() req: AuthenticatedRequest,
  ) {
    const actorAccountId = getActorAccountId(req);
    return this.clientsService.update(id, dto, actorAccountId);
  }

  @Delete(':id')
  @RequirePermissions('clients.archive')
  async remove(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthenticatedRequest) {
    const actorAccountId = getActorAccountId(req);
    return this.clientsService.remove(id, actorAccountId);
  }

  @Post(':id/restore')
  @RequirePermissions('clients.archive')
  async restore(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthenticatedRequest) {
    const actorAccountId = getActorAccountId(req);
    return this.clientsService.restore(id, actorAccountId);
  }

  @Get(':id/contacts')
  @RequirePermissions('clients.read')
  async listContacts(@Param('id', ParseUUIDPipe) id: string) {
    const client = await this.clientsService.findOne(id);
    return client.contacts || [];
  }

  @Post(':id/contacts')
  @RequirePermissions('clients.update')
  async addContact(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ClientContactItemDto,
    @Req() req: AuthenticatedRequest,
  ) {
    const actorAccountId = getActorAccountId(req);
    return this.clientsService.addContact(id, dto, actorAccountId);
  }

  @Delete(':id/contacts/:contactId')
  @RequirePermissions('clients.update')
  async removeContact(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('contactId', ParseUUIDPipe) contactId: string,
  ) {
    return this.clientsService.removeContact(id, contactId);
  }
}
