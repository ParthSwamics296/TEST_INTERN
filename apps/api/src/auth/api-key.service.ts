import { Injectable, UnauthorizedException } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthenticatedUser } from './auth.types.js';
import type { AllowApiKeyOptions } from './allow-api-key.decorator.js';

export const SYSTEM_ADMIN_LOGIN = 'RCX00000';

@Injectable()
export class ApiKeyService {
  private cachedSystemUser: AuthenticatedUser | null = null;
  private cacheExpiresAt: number = 0;
  private readonly CACHE_TTL_MS = 60_000; // 60 seconds TTL

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Extracts API key string from incoming request headers.
   * Supports 'x-api-key', 'x-api-token', or 'Authorization: Bearer <key>'.
   */
  extractApiKey(request: Request): string | null {
    const rawHeader =
      request.headers['x-api-key'] ?? request.headers['x-api-token'];

    if (rawHeader) {
      const key = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
      if (typeof key === 'string' && key.trim().length > 0) {
        return key.trim();
      }
    }

    const authHeader = request.headers.authorization;
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      if (token.length > 0) {
        return token;
      }
    }

    return null;
  }

  /**
   * Validates the provided API key against configured environment variables.
   * Checks endpoint-specific envVar (if requested), CRM_LEADS_API_KEY, and API_KEY.
   * Uses timingSafeEqual to avoid timing attacks.
   */
  validateApiKey(providedKey: string, options?: AllowApiKeyOptions): boolean {
    if (!providedKey || typeof providedKey !== 'string') {
      return false;
    }

    const validCandidates: string[] = [];

    if (options?.envVar && process.env[options.envVar]) {
      validCandidates.push(process.env[options.envVar]!);
    }

    if (process.env.CRM_LEADS_API_KEY) {
      validCandidates.push(process.env.CRM_LEADS_API_KEY);
    }

    if (process.env.API_KEY) {
      validCandidates.push(process.env.API_KEY);
    }

    if (validCandidates.length === 0) {
      return false;
    }

    // Split candidates in case of comma-separated list of keys
    const expectedKeys = validCandidates.flatMap((candidate) =>
      candidate
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean),
    );

    return expectedKeys.some((expected) =>
      this.constantTimeCompare(providedKey, expected),
    );
  }

  /**
   * Resolves the RCX00000 system user from the database and constructs an AuthenticatedUser representation.
   */
  async getSystemUser(): Promise<AuthenticatedUser> {
    const now = Date.now();
    if (this.cachedSystemUser && now < this.cacheExpiresAt) {
      return this.cachedSystemUser;
    }

    const systemAccount = await this.prisma.userAccount.findUnique({
      where: { loginCode: SYSTEM_ADMIN_LOGIN },
      select: {
        id: true,
        loginCode: true,
        displayName: true,
        isActive: true,
        mustChangePassword: true,
        roles: {
          select: {
            role: {
              select: {
                name: true,
              },
            },
          },
        },
      },
    });

    if (!systemAccount) {
      throw new UnauthorizedException(
        `System account ${SYSTEM_ADMIN_LOGIN} was not found in the database`,
      );
    }

    if (!systemAccount.isActive) {
      throw new UnauthorizedException(
        `System account ${SYSTEM_ADMIN_LOGIN} is deactivated`,
      );
    }

    const allPermissions = await this.prisma.permission.findMany({
      select: { key: true },
      orderBy: { key: 'asc' },
    });

    const user: AuthenticatedUser = {
      accountId: systemAccount.id,
      loginCode: systemAccount.loginCode,
      displayName: systemAccount.displayName ?? 'System Administrator',
      employeeId: null,
      employeeCode: null,
      employeeName: null,
      employeeRole: null,
      isSystemAccount: true,
      mustChangePassword: false,
      roles: systemAccount.roles.map(({ role }) => role.name),
      permissions: allPermissions.map(({ key }) => key),
    };

    this.cachedSystemUser = user;
    this.cacheExpiresAt = now + this.CACHE_TTL_MS;

    return user;
  }

  /**
   * Clears the system user cache (useful for testing or after permissions update).
   */
  clearCache(): void {
    this.cachedSystemUser = null;
    this.cacheExpiresAt = 0;
  }

  private constantTimeCompare(a: string, b: string): boolean {
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    if (bufA.length !== bufB.length) {
      return false;
    }
    return timingSafeEqual(bufA, bufB);
  }
}
