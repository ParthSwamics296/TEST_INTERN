import {
  BadRequestException,
  Controller,
  Get,
  Query,
  UseGuards,
} from '@nestjs/common';

import { AuthSessionGuard } from '../auth/auth-session.guard.js';
import { MustChangePasswordGuard } from '../auth/must-change-password.guard.js';
import { PermissionsGuard } from '../auth/permissions.guard.js';
import { RequirePermissions } from '../auth/permissions.decorator.js';
import { AuditService } from './audit.service.js';
import { ListAuditLogsDto } from './dto/list-audit-logs.dto.js';

@Controller('audit')
@UseGuards(AuthSessionGuard, MustChangePasswordGuard, PermissionsGuard)
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get('stats')
  @RequirePermissions('audit.read')
  stats(@Query() query: ListAuditLogsDto) {
    if (
      query.from &&
      query.to &&
      new Date(query.from).getTime() > new Date(query.to).getTime()
    ) {
      throw new BadRequestException(
        'The from date must be before or equal to the to date.',
      );
    }

    return this.auditService.getStats(query);
  }

  @Get()
  @RequirePermissions('audit.read')
  list(@Query() query: ListAuditLogsDto) {
    if (
      query.from &&
      query.to &&
      new Date(query.from).getTime() > new Date(query.to).getTime()
    ) {
      throw new BadRequestException(
        'The from date must be before or equal to the to date.',
      );
    }

    return this.auditService.list(query);
  }
}
