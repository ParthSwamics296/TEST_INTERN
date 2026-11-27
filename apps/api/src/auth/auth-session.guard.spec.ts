import { UnauthorizedException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';

import { AuthSessionGuard } from './auth-session.guard.js';
import type { PrismaService } from '../prisma/prisma.service.js';

const SESSION_TOKEN = 'a'.repeat(64);
const SESSION_TOKEN_HASH = createHash('sha256')
  .update(SESSION_TOKEN)
  .digest('hex');

function createContext(token?: string) {
  const request: {
    cookies: Record<string, string>;
    authUser?: {
      accountId: string;
      loginCode: string;
      isSystemAccount: boolean;
      permissions: string[];
    };
  } = {
    cookies: token ? { rcxos_session: token } : {},
  };

  const context = {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;

  return { context, request };
}

function createSession(
  loginCode: string,
  roles: Array<{
    role: {
      name: string;
      permissions: Array<{ permission: { key: string } }>;
    };
  }> = [],
) {
  const isSystemAccount = loginCode === 'RCX00000';

  return {
    userAccount: {
      id: 'account-id',
      loginCode,
      displayName: 'Test Account',
      mustChangePassword: false,
      employee: isSystemAccount
        ? null
        : {
            id: 'employee-id',
            employeeNumber: 42,
            name: 'Test Employee',
            role: 'HR Executive',
            deletedAt: null,
            leavingDate: null,
          },
      roles,
    },
  };
}

describe('AuthSessionGuard security', () => {
  it('rejects requests without a valid session token', async () => {
    const prisma = {
      authSession: {
        findFirst: vi.fn(),
      },
      permission: {
        findMany: vi.fn(),
      },
    };

    const guard = new AuthSessionGuard(prisma as unknown as PrismaService);
    const { context } = createContext();

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    expect(prisma.authSession.findFirst).not.toHaveBeenCalled();
  });

  it('grants RCX00000 every permission returned by the database', async () => {
    const permissionKeys = [
      'account.manage',
      'employee.read',
      'future.permission',
      'role.manage',
    ];

    const prisma = {
      authSession: {
        findFirst: vi.fn().mockResolvedValue(createSession('RCX00000')),
      },
      permission: {
        findMany: vi
          .fn()
          .mockResolvedValue(permissionKeys.map((key) => ({ key }))),
      },
    };

    const guard = new AuthSessionGuard(prisma as unknown as PrismaService);
    const { context, request } = createContext(SESSION_TOKEN);

    await expect(guard.canActivate(context)).resolves.toBe(true);

    expect(prisma.authSession.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          tokenHash: SESSION_TOKEN_HASH,
          revokedAt: null,
        }),
      }),
    );

    expect(prisma.permission.findMany).toHaveBeenCalledWith({
      select: { key: true },
      orderBy: { key: 'asc' },
    });

    expect(request.authUser).toMatchObject({
      accountId: 'account-id',
      loginCode: 'RCX00000',
      isSystemAccount: true,
      permissions: permissionKeys,
    });
  });

  it('does not grant every database permission to an ordinary account', async () => {
    const prisma = {
      authSession: {
        findFirst: vi.fn().mockResolvedValue(
          createSession('RCX00042', [
            {
              role: {
                name: 'HR Executive',
                permissions: [
                  { permission: { key: 'employee.read' } },
                  { permission: { key: 'employee.update' } },
                  { permission: { key: 'employee.read' } },
                ],
              },
            },
          ]),
        ),
      },
      permission: {
        findMany: vi.fn(),
      },
    };

    const guard = new AuthSessionGuard(prisma as unknown as PrismaService);
    const { context, request } = createContext(SESSION_TOKEN);

    await expect(guard.canActivate(context)).resolves.toBe(true);

    expect(prisma.permission.findMany).not.toHaveBeenCalled();

    expect(request.authUser).toMatchObject({
      loginCode: 'RCX00042',
      isSystemAccount: false,
      permissions: ['employee.read', 'employee.update'],
    });
  });

  it('rejects an ordinary account with no employee record', async () => {
    const prisma = {
      authSession: {
        findFirst: vi.fn().mockResolvedValue({
          userAccount: {
            id: 'account-id',
            loginCode: 'RCX00042',
            displayName: 'Invalid Account',
            mustChangePassword: false,
            employee: null,
            roles: [],
          },
        }),
      },
      permission: {
        findMany: vi.fn(),
      },
    };

    const guard = new AuthSessionGuard(prisma as unknown as PrismaService);
    const { context } = createContext(SESSION_TOKEN);

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    expect(prisma.permission.findMany).not.toHaveBeenCalled();
  });
});
