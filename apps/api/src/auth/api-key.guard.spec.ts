import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiKeyService } from './api-key.service.js';
import { ApiKeyGuard } from './api-key.guard.js';
import { DualAuthGuard } from './dual-auth.guard.js';
import type { AuthSessionGuard } from './auth-session.guard.js';
import { ALLOW_API_KEY_METADATA } from './allow-api-key.decorator.js';

describe('API Key Authentication & Dual Auth', () => {
  const TEST_API_KEY = 'test_secret_api_key_12345';
  const SYSTEM_ACCOUNT_ID = '00000000-0000-0000-0000-000000000000';

  let apiKeyService: ApiKeyService;
  let prisma: any;
  let authSessionGuard: any;
  let reflector: Reflector;
  let apiKeyGuard: ApiKeyGuard;
  let dualAuthGuard: DualAuthGuard;

  const mockSystemUser = {
    id: SYSTEM_ACCOUNT_ID,
    loginCode: 'RCX00000',
    displayName: 'System Administrator',
    isActive: true,
    mustChangePassword: false,
    roles: [{ role: { name: 'SYSTEM_ADMIN' } }],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.API_KEY = TEST_API_KEY;

    prisma = {
      userAccount: {
        findUnique: vi.fn().mockResolvedValue(mockSystemUser),
      },
      permission: {
        findMany: vi.fn().mockResolvedValue([
          { key: 'leads.create' },
          { key: 'leads.read' },
        ]),
      },
    };

    apiKeyService = new ApiKeyService(prisma as any);
    reflector = new Reflector();

    authSessionGuard = {
      canActivate: vi.fn().mockResolvedValue(true),
    };

    apiKeyGuard = new ApiKeyGuard(apiKeyService, reflector);
    dualAuthGuard = new DualAuthGuard(
      apiKeyService,
      authSessionGuard as AuthSessionGuard,
      reflector,
    );
  });

  function createMockContext(headers: Record<string, string> = {}) {
    const request: any = {
      headers,
    };

    const context = {
      switchToHttp: () => ({
        getRequest: () => request,
      }),
      getHandler: () => ({}),
      getClass: () => ({}),
    } as unknown as ExecutionContext;

    return { context, request };
  }

  describe('ApiKeyService', () => {
    it('extracts API key from x-api-key header', () => {
      const { request } = createMockContext({ 'x-api-key': 'my-key' });
      expect(apiKeyService.extractApiKey(request)).toBe('my-key');
    });

    it('extracts API key from x-api-token header', () => {
      const { request } = createMockContext({ 'x-api-token': 'my-token' });
      expect(apiKeyService.extractApiKey(request)).toBe('my-token');
    });

    it('extracts API key from Authorization: Bearer header', () => {
      const { request } = createMockContext({
        authorization: 'Bearer my-bearer-key',
      });
      expect(apiKeyService.extractApiKey(request)).toBe('my-bearer-key');
    });

    it('returns null if no API key header is provided', () => {
      const { request } = createMockContext();
      expect(apiKeyService.extractApiKey(request)).toBeNull();
    });

    it('validates matching API key correctly', () => {
      expect(apiKeyService.validateApiKey(TEST_API_KEY)).toBe(true);
    });

    it('rejects mismatching API key', () => {
      expect(apiKeyService.validateApiKey('wrong_key')).toBe(false);
    });

    it('resolves RCX00000 system user and caches it', async () => {
      const user = await apiKeyService.getSystemUser();
      expect(user.accountId).toBe(SYSTEM_ACCOUNT_ID);
      expect(user.loginCode).toBe('RCX00000');
      expect(user.isSystemAccount).toBe(true);
      expect(user.mustChangePassword).toBe(false);
      expect(user.permissions).toContain('leads.create');
      expect(prisma.userAccount.findUnique).toHaveBeenCalledTimes(1);

      // Second call uses cache
      const cachedUser = await apiKeyService.getSystemUser();
      expect(cachedUser).toEqual(user);
      expect(prisma.userAccount.findUnique).toHaveBeenCalledTimes(1);
    });

    it('throws UnauthorizedException if RCX00000 is inactive', async () => {
      prisma.userAccount.findUnique.mockResolvedValueOnce({
        ...mockSystemUser,
        isActive: false,
      });
      await expect(apiKeyService.getSystemUser()).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('DualAuthGuard', () => {
    it('accepts valid API key when endpoint is annotated with @AllowApiKey()', async () => {
      vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue({});

      const { context, request } = createMockContext({
        'x-api-key': TEST_API_KEY,
      });

      const allowed = await dualAuthGuard.canActivate(context);
      expect(allowed).toBe(true);
      expect(request.isApiKeyAuth).toBe(true);
      expect(request.authUser.loginCode).toBe('RCX00000');
      expect(request.authUser.accountId).toBe(SYSTEM_ACCOUNT_ID);
      expect(authSessionGuard.canActivate).not.toHaveBeenCalled();
    });

    it('rejects API key with ForbiddenException if endpoint lacks @AllowApiKey()', async () => {
      vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);

      const { context } = createMockContext({
        'x-api-key': TEST_API_KEY,
      });

      await expect(dualAuthGuard.canActivate(context)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('rejects invalid API key with UnauthorizedException', async () => {
      vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue({});

      const { context } = createMockContext({
        'x-api-key': 'invalid_secret',
      });

      await expect(dualAuthGuard.canActivate(context)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('falls back to AuthSessionGuard when no API key is provided', async () => {
      const { context } = createMockContext();

      const allowed = await dualAuthGuard.canActivate(context);
      expect(allowed).toBe(true);
      expect(authSessionGuard.canActivate).toHaveBeenCalledWith(context);
    });
  });

  describe('ApiKeyGuard', () => {
    it('rejects when no API key is provided', async () => {
      const { context } = createMockContext();
      await expect(apiKeyGuard.canActivate(context)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('accepts valid API key and assigns RCX00000 context', async () => {
      const { context, request } = createMockContext({
        'x-api-key': TEST_API_KEY,
      });

      const allowed = await apiKeyGuard.canActivate(context);
      expect(allowed).toBe(true);
      expect(request.isApiKeyAuth).toBe(true);
      expect(request.authUser.accountId).toBe(SYSTEM_ACCOUNT_ID);
    });
  });
});
