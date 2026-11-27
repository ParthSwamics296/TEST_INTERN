import { UnauthorizedException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import argon2 from 'argon2';

import {
  AuthService,
  parseDurationToMs,
  getSessionTtlMs,
  DEFAULT_SESSION_TTL_MS,
} from './auth.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';

vi.mock('argon2', () => ({
  default: {
    verify: vi.fn(),
    hash: vi.fn(),
  },
}));

describe('AuthService audit logging', () => {
  const accountId = '11111111-1111-4111-8111-111111111111';
  const sessionId = '22222222-2222-4222-8222-222222222222';
  const rawToken = 'a'.repeat(64);
  const passwordHash = 'existing-password-hash';

  let service: AuthService;
  let prisma: any;

  beforeEach(() => {
    vi.clearAllMocks();

    prisma = {
      userAccount: {
        findUnique: vi.fn(),
        update: vi.fn().mockResolvedValue({}),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      authSession: {
        create: vi.fn().mockResolvedValue({}),
        findUnique: vi.fn(),
        updateMany: vi.fn().mockResolvedValue({ count: 2 }),
      },
      auditLog: {
        create: vi.fn().mockResolvedValue({ id: 'audit-id' }),
      },
      $transaction: vi.fn(async (callback: any) => {
        if (typeof callback === 'function') {
          return callback(prisma);
        }

        return Promise.all(callback);
      }),
      $queryRaw: vi.fn(),
    };

    service = new AuthService(prisma as unknown as PrismaService);
  });

  function validAccount(overrides: Record<string, unknown> = {}) {
    return {
      id: accountId,
      loginCode: 'RCX00001',
      displayName: 'Test User',
      passwordHash,
      isActive: true,
      mustChangePassword: false,
      failedLoginAttempts: 0,
      lockedUntil: null,
      employee: {
        id: 'employee-id',
        employeeNumber: 1,
        name: 'Test User',
        role: 'Engineer',
        deletedAt: null,
        leavingDate: null,
      },
      roles: [
        {
          role: {
            name: 'Employee',
            permissions: [{ permission: { key: 'employee.read' } }],
          },
        },
      ],
      ...overrides,
    };
  }

  it('records successful login without storing the raw token or password', async () => {
    prisma.userAccount.findUnique.mockResolvedValue(validAccount());
    vi.mocked(argon2.verify).mockResolvedValue(true as never);

    const result = await service.login(
      { loginCode: 'rcx00001', password: 'correct-password' },
      '127.0.0.1',
      'Test Agent',
    );

    expect(result.token).toMatch(/^[a-f0-9]{64}$/);
    expect(prisma.$transaction).toHaveBeenCalled();
    expect(prisma.userAccount.updateMany).toHaveBeenCalledWith({
      where: {
        id: accountId,
        isActive: true,
        passwordHash,
      },
      data: expect.objectContaining({
        failedLoginAttempts: 0,
        lockedUntil: null,
      }),
    });
    expect(prisma.authSession.create).toHaveBeenCalled();
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          actorAccountId: accountId,
          action: 'LOGIN_SUCCEEDED',
          outcome: 'SUCCESS',
          ipAddress: '127.0.0.1',
          userAgent: 'Test Agent',
        }),
      }),
    );

    const auditPayload = JSON.stringify(prisma.auditLog.create.mock.calls);
    expect(auditPayload).not.toContain(result.token);
    expect(auditPayload).not.toContain('correct-password');
    expect(auditPayload).not.toContain(passwordHash);
  });

  it('records an unavailable-account login failure without an actor', async () => {
    prisma.userAccount.findUnique.mockResolvedValue(null);

    await expect(
      service.login({
        loginCode: 'UNKNOWN',
        password: 'wrong-password',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'LOGIN_FAILED',
          outcome: 'FAILURE',
          actorAccountId: null,
        }),
      }),
    );
  });

  it('records an incorrect password and increments failed attempts', async () => {
    prisma.userAccount.findUnique.mockResolvedValue(validAccount());
    vi.mocked(argon2.verify).mockResolvedValue(false as never);
    prisma.$queryRaw.mockResolvedValue([{ failedLoginAttempts: 1 }]);

    await expect(
      service.login({
        loginCode: 'RCX00001',
        password: 'wrong-password',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(prisma.$transaction).toHaveBeenCalled();
    expect(prisma.$queryRaw).toHaveBeenCalled();
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          actorAccountId: accountId,
          action: 'LOGIN_FAILED',
          outcome: 'FAILURE',
          metadata: {
            failedAttempts: 1,
            locked: false,
          },
        }),
      }),
    );
  });

  it('records a lockout on the fifth failed password attempt', async () => {
    prisma.userAccount.findUnique.mockResolvedValue(
      validAccount({ failedLoginAttempts: 4 }),
    );
    vi.mocked(argon2.verify).mockResolvedValue(false as never);
    prisma.$queryRaw.mockResolvedValue([{ failedLoginAttempts: 5 }]);

    await expect(
      service.login({
        loginCode: 'RCX00001',
        password: 'wrong-password',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          actorAccountId: accountId,
          action: 'LOGIN_LOCKED',
          outcome: 'FAILURE',
          metadata: {
            failedAttempts: 5,
            locked: true,
          },
        }),
      }),
    );
  });

  it('records a login attempt blocked by an existing lock', async () => {
    prisma.userAccount.findUnique.mockResolvedValue(
      validAccount({
        lockedUntil: new Date(Date.now() + 60_000),
      }),
    );

    await expect(
      service.login({
        loginCode: 'RCX00001',
        password: 'any-password',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(argon2.verify).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'LOGIN_BLOCKED',
          outcome: 'FAILURE',
        }),
      }),
    );
  });

  it('records logout without storing the raw session token', async () => {
    prisma.authSession.findUnique.mockResolvedValue({
      id: sessionId,
      userAccountId: accountId,
      revokedAt: null,
    });

    await service.logout(rawToken);

    expect(prisma.authSession.updateMany).toHaveBeenCalled();
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          actorAccountId: accountId,
          action: 'LOGOUT',
          targetType: 'AuthSession',
          targetId: sessionId,
          outcome: 'SUCCESS',
        }),
      }),
    );

    expect(JSON.stringify(prisma.auditLog.create.mock.calls)).not.toContain(
      rawToken,
    );
  });

  it('ignores malformed logout tokens without database operations', async () => {
    await service.logout('not-a-valid-token');

    expect(prisma.authSession.findUnique).not.toHaveBeenCalled();
    expect(prisma.authSession.updateMany).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it('does not record logout for an unknown or already-revoked session', async () => {
    prisma.authSession.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: sessionId,
        userAccountId: accountId,
        revokedAt: new Date(),
      });

    await service.logout(rawToken);
    await service.logout(rawToken);

    expect(prisma.authSession.updateMany).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it('records successful password change without exposing secrets', async () => {
    prisma.userAccount.findUnique.mockResolvedValue({
      id: accountId,
      passwordHash,
      isActive: true,
    });

    vi.mocked(argon2.verify).mockResolvedValue(true as never);
    vi.mocked(argon2.hash).mockResolvedValue('new-password-hash' as never);
    prisma.authSession.updateMany.mockResolvedValue({ count: 2 });

    await service.changePassword(
      accountId,
      'current-password',
      'a-new-secure-password',
      rawToken,
    );

    expect(prisma.userAccount.updateMany).toHaveBeenCalledWith({
      where: {
        id: accountId,
        isActive: true,
        passwordHash,
      },
      data: expect.objectContaining({
        passwordHash: 'new-password-hash',
        mustChangePassword: false,
      }),
    });

    expect(prisma.authSession.updateMany).toHaveBeenCalled();
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          actorAccountId: accountId,
          action: 'PASSWORD_CHANGED',
          outcome: 'SUCCESS',
          metadata: {
            otherSessionsRevoked: 2,
          },
        }),
      }),
    );

    const auditPayload = JSON.stringify(prisma.auditLog.create.mock.calls);
    expect(auditPayload).not.toContain('current-password');
    expect(auditPayload).not.toContain('a-new-secure-password');
    expect(auditPayload).not.toContain('new-password-hash');
    expect(auditPayload).not.toContain(rawToken);
  });

  it('records a failed password change when the current password is wrong', async () => {
    prisma.userAccount.findUnique.mockResolvedValue({
      id: accountId,
      passwordHash,
      isActive: true,
    });

    vi.mocked(argon2.verify).mockResolvedValue(false as never);

    await expect(
      service.changePassword(
        accountId,
        'incorrect-current-password',
        'a-new-secure-password',
        rawToken,
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          actorAccountId: accountId,
          action: 'PASSWORD_CHANGE_FAILED',
          outcome: 'FAILURE',
        }),
      }),
    );

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('propagates audit failure during login so the transaction cannot silently succeed', async () => {
    prisma.userAccount.findUnique.mockResolvedValue(validAccount());
    vi.mocked(argon2.verify).mockResolvedValue(true as never);
    prisma.auditLog.create.mockRejectedValue(
      new Error('Audit database unavailable'),
    );

    await expect(
      service.login({
        loginCode: 'RCX00001',
        password: 'correct-password',
      }),
    ).rejects.toThrow('Audit database unavailable');

    expect(prisma.$transaction).toHaveBeenCalled();
    expect(prisma.authSession.create).toHaveBeenCalled();
  });

  it('propagates audit failure during password change', async () => {
    prisma.userAccount.findUnique.mockResolvedValue({
      id: accountId,
      passwordHash,
      isActive: true,
    });

    vi.mocked(argon2.verify).mockResolvedValue(true as never);
    vi.mocked(argon2.hash).mockResolvedValue('new-password-hash' as never);
    prisma.auditLog.create.mockRejectedValue(
      new Error('Audit database unavailable'),
    );

    await expect(
      service.changePassword(
        accountId,
        'current-password',
        'a-new-secure-password',
        rawToken,
      ),
    ).rejects.toThrow('Audit database unavailable');

    expect(prisma.$transaction).toHaveBeenCalled();
    expect(prisma.userAccount.updateMany).toHaveBeenCalled();
    expect(prisma.authSession.updateMany).toHaveBeenCalled();
  });
});

describe('Session TTL configuration', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    delete process.env.SESSION_TTL;
    delete process.env.AUTH_SESSION_TTL;
    delete process.env.SESSION_TTL_DAYS;
    delete process.env.SESSION_TTL_HOURS;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('parses day strings correctly', () => {
    expect(parseDurationToMs('7d')).toBe(7 * 24 * 60 * 60 * 1000);
    expect(parseDurationToMs('30 days')).toBe(30 * 24 * 60 * 60 * 1000);
    expect(parseDurationToMs('1day')).toBe(24 * 60 * 60 * 1000);
  });

  it('parses hour strings correctly', () => {
    expect(parseDurationToMs('24h')).toBe(24 * 60 * 60 * 1000);
    expect(parseDurationToMs('12 hours')).toBe(12 * 60 * 60 * 1000);
    expect(parseDurationToMs('8hr')).toBe(8 * 60 * 60 * 1000);
  });

  it('parses minute and second strings correctly', () => {
    expect(parseDurationToMs('30m')).toBe(30 * 60 * 1000);
    expect(parseDurationToMs('3600s')).toBe(3600 * 1000);
  });

  it('falls back to default for undefined or empty input', () => {
    expect(parseDurationToMs(undefined)).toBe(DEFAULT_SESSION_TTL_MS);
    expect(parseDurationToMs('')).toBe(DEFAULT_SESSION_TTL_MS);
    expect(parseDurationToMs('   ')).toBe(DEFAULT_SESSION_TTL_MS);
  });

  it('reads SESSION_TTL from environment', () => {
    process.env.SESSION_TTL = '14d';
    expect(getSessionTtlMs()).toBe(14 * 24 * 60 * 60 * 1000);
  });

  it('reads SESSION_TTL_DAYS from environment', () => {
    process.env.SESSION_TTL_DAYS = '30';
    expect(getSessionTtlMs()).toBe(30 * 24 * 60 * 60 * 1000);
  });

  it('reads SESSION_TTL_HOURS from environment', () => {
    process.env.SESSION_TTL_HOURS = '48';
    expect(getSessionTtlMs()).toBe(48 * 60 * 60 * 1000);
  });

  it('defaults to 7 days if no environment variable is set', () => {
    expect(getSessionTtlMs()).toBe(7 * 24 * 60 * 60 * 1000);
  });
});
