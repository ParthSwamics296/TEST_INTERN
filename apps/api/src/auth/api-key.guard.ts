import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthenticatedRequest } from './auth-session.guard.js';
import { ApiKeyService } from './api-key.service.js';
import {
  ALLOW_API_KEY_METADATA,
  type AllowApiKeyOptions,
} from './allow-api-key.decorator.js';

/**
 * Standalone guard for endpoints that authenticate exclusively via API key.
 */
@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(
    private readonly apiKeyService: ApiKeyService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const apiKey = this.apiKeyService.extractApiKey(request);

    if (!apiKey) {
      throw new UnauthorizedException('API key is required in x-api-key header or Authorization: Bearer');
    }

    const options = this.reflector.getAllAndOverride<AllowApiKeyOptions>(
      ALLOW_API_KEY_METADATA,
      [context.getHandler(), context.getClass()],
    );

    const isValid = this.apiKeyService.validateApiKey(apiKey, options);
    if (!isValid) {
      throw new UnauthorizedException('Invalid API key');
    }

    request.authUser = await this.apiKeyService.getSystemUser();
    request.isApiKeyAuth = true;

    return true;
  }
}
