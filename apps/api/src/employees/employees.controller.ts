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

import { CreateEmployeeDto } from './dto/create-employee.dto.js';
import { UpdateEmployeeDto } from './dto/update-employee.dto.js';
import { ListEmployeesDto } from './dto/list-employees.dto.js';
import { EmployeesService } from './employees.service.js';

import { AuthSessionGuard } from '../auth/auth-session.guard.js';
import { MustChangePasswordGuard } from '../auth/must-change-password.guard.js';
import { PermissionsGuard } from '../auth/permissions.guard.js';
import { RequireAnyPermissions, RequirePermissions } from '../auth/permissions.decorator.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';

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

function canReadSensitive(request: AuthenticatedRequest): boolean {
  return request.authUser.permissions.includes('employee.sensitive.read');
}

@Controller('employees')
@UseGuards(AuthSessionGuard, MustChangePasswordGuard, PermissionsGuard)
export class EmployeesController {
  constructor(private readonly employeesService: EmployeesService) {}

  @Post()
  @RequirePermissions('employee.create')
  create(@Body() dto: CreateEmployeeDto, @Req() request: AuthenticatedRequest) {
    return this.employeesService.create(
      dto,
      canReadSensitive(request),
      getActorAccountId(request),
    );
  }

  @Get()
  @RequirePermissions('employee.read')
  findAll(
    @Query() query: ListEmployeesDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.employeesService.findAll(query, canReadSensitive(request));
  }

  @Get('deleted')
  @RequirePermissions('employee.read')
  findDeleted(
    @Query() query: ListEmployeesDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.employeesService.findDeleted(query, canReadSensitive(request));
  }

  @Get('autocomplete')
  @RequireAnyPermissions('employee.read', 'projects.read', 'projects.create', 'projects.update')
  autocomplete(@Query('search') search?: string) {
    return this.employeesService.getAutocompleteList(search);
  }

  @Get(':id')
  @RequirePermissions('employee.read')
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.employeesService.findOne(id, canReadSensitive(request));
  }

  @Patch(':id')
  @RequirePermissions('employee.update')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEmployeeDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.employeesService.update(
      id,
      dto,
      canReadSensitive(request),
      getActorAccountId(request),
    );
  }

  @Delete(':id')
  @RequirePermissions('employee.archive')
  softDelete(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.employeesService.softDelete(id, getActorAccountId(request));
  }

  @Post(':id/restore')
  @RequirePermissions('employee.restore')
  restore(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.employeesService.restore(
      id,
      canReadSensitive(request),
      getActorAccountId(request),
    );
  }
}
