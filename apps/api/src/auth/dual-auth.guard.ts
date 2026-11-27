import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthenticatedRequest } from './auth-session.guard.js';
import { AuthSessionGuard } from './auth-session.guard.js';
import { ApiKeyService } from './api-key.service.js';
import {
  ALLOW_API_KEY_METADATA,
  type AllowApiKeyOptions,
} from './allow-api-key.decorator.js';

/**
 * Dual authentication guard that supports both:
 * 1. API key authentication (via 'x-api-key' / 'x-api-token' / 'Authorization: Bearer <key>')
 *    on endpoints explicitly annotated with `@AllowApiKey()`.
 *    Attributes the caller to the RCX00000 system account.
 * 2. Session cookie authentication (via 'rcxos_session') on standard user sessions.
 */
@Injectable()
export class DualAuthGuard implements CanActivate {
  constructor(
    private readonly apiKeyService: ApiKeyService,
    private readonly authSessionGuard: AuthSessionGuard,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const apiKey = this.apiKeyService.extractApiKey(request);

    if (apiKey) {
      const options = this.reflector.getAllAndOverride<AllowApiKeyOptions>(
        ALLOW_API_KEY_METADATA,
        [context.getHandler(), context.getClass()],
      );

      if (!options) {
        throw new ForbiddenException(
          'API key authentication is not permitted on this endpoint',
        );
      }

      const isValid = this.apiKeyService.validateApiKey(apiKey, options);
      if (!isValid) {
        throw new UnauthorizedException('Invalid API key');
      }

      request.authUser = await this.apiKeyService.getSystemUser();
      request.isApiKeyAuth = true;

      return true;
    }

    // Fall back to standard session cookie authentication
    return this.authSessionGuard.canActivate(context);
  }
}
