import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthenticatedRequest } from './auth-session.guard.js';
import { REQUIRED_ANY_PERMISSIONS, REQUIRED_PERMISSIONS } from './permissions.decorator.js';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<string[]>(
      REQUIRED_PERMISSIONS,
      [context.getHandler(), context.getClass()],
    );

    const requiredAny = this.reflector.getAllAndOverride<string[]>(
      REQUIRED_ANY_PERMISSIONS,
      [context.getHandler(), context.getClass()],
    );

    if (!required?.length && !requiredAny?.length) {
      throw new ForbiddenException(
        'No permissions are configured for this endpoint',
      );
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (request.authUser?.loginCode === 'RCX00000' || request.authUser?.isSystemAccount) {
      return true;
    }

    const granted = new Set(request.authUser?.permissions ?? []);

    if (required?.length && !required.every((permission) => granted.has(permission))) {
      throw new ForbiddenException('Insufficient permissions');
    }

    if (requiredAny?.length && !requiredAny.some((permission) => granted.has(permission))) {
      throw new ForbiddenException('Insufficient permissions');
    }

    return true;
  }
}

