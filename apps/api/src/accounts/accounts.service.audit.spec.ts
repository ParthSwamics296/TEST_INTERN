import { describe, expect, it, vi } from 'vitest';

import { AccountsService } from './accounts.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';

describe('AccountsService transactional audit failures', () => {
  it('rejects role updates when the audit insert fails', async () => {
    const auditError = new Error('Audit insert failed');
    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([
        { id: 'account-id', loginCode: 'RCX00001' },
      ]),
      role: {
        findUnique: vi.fn(),
        findMany: vi.fn().mockResolvedValue([{ id: 'role-id', systemKey: null }]),
      },
      userRole: {
        deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
        createMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      userAccount: {
        findUniqueOrThrow: vi.fn().mockResolvedValue({
          id: 'account-id',
          employeeId: null,
          loginCode: 'RCX00001',
          displayName: 'Test User',
          isActive: true,
          mustChangePassword: false,
          createdAt: new Date('2026-01-01T00:00:00.000Z'),
          updatedAt: new Date('2026-01-01T00:00:00.000Z'),
          lastLoginAt: null,
          employee: null,
          roles: [],
        }),
      },
      auditLog: { create: vi.fn().mockRejectedValue(auditError) },
    };
    const prisma = {
      $transaction: vi.fn(async (callback: (transaction: typeof tx) => Promise<unknown>) => callback(tx)),
    };
    const service = new AccountsService(prisma as unknown as PrismaService);

    await expect(service.updateRoles('account-id', { roleIds: ['role-id'] }, 'actor-id'))
      .rejects.toThrow('Audit insert failed');

    expect(tx.$queryRaw).toHaveBeenCalledOnce();
    expect(tx.userRole.deleteMany).toHaveBeenCalledOnce();
    expect(tx.userRole.createMany).toHaveBeenCalledOnce();
    expect(tx.auditLog.create).toHaveBeenCalledOnce();
  });
});
