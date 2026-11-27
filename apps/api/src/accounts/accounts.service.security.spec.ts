import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

import { AccountsService } from './accounts.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';

describe('AccountsService system-account protection', () => {
  it('rejects changing RCX00000 role assignments', async () => {
    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([
        {
          id: 'system-id',
          loginCode: 'RCX00000',
        },
      ]),
      role: {
        findMany: vi.fn(),
        findUnique: vi.fn(),
      },
      userRole: {
        deleteMany: vi.fn(),
        createMany: vi.fn(),
      },
    };

    const prisma = {
      $transaction: vi.fn(
        async (callback: (transaction: typeof tx) => Promise<unknown>) =>
          callback(tx),
      ),
    };

    const service = new AccountsService(prisma as unknown as PrismaService);

    await expect(
      service.updateRoles(
        'system-id',
        {
          roleIds: ['other-role'],
        },
        'actor-id',
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(tx.$queryRaw).toHaveBeenCalledOnce();
    expect(tx.role.findMany).not.toHaveBeenCalled();
    expect(tx.role.findUnique).not.toHaveBeenCalled();
    expect(tx.userRole.deleteMany).not.toHaveBeenCalled();
    expect(tx.userRole.createMany).not.toHaveBeenCalled();
    expect(prisma.$transaction).toHaveBeenCalledOnce();
  });

  it('rejects deactivating RCX00000', async () => {
    const prisma = {
      userAccount: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'system-id',
          loginCode: 'RCX00000',
          isActive: true,
        }),
      },
      $transaction: vi.fn(),
    };

    const service = new AccountsService(prisma as unknown as PrismaService);

    await expect(
      service.deactivateAccount('system-id', 'another-account'),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects reactivating RCX00000 through the account API', async () => {
    const prisma = {
      userAccount: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'system-id',
          loginCode: 'RCX00000',
          isActive: true,
          employee: null,
        }),
        update: vi.fn(),
      },
    };

    const service = new AccountsService(prisma as unknown as PrismaService);

    await expect(
      service.reactivateAccount('system-id', 'actor-id'),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(prisma.userAccount.update).not.toHaveBeenCalled();
  });

  it('rejects modifying metadata for a role assigned to RCX00000', async () => {
    const tx = {
      role: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'admin-role',
          name: 'Administrator',
          description: null,
        }),
        update: vi.fn(),
      },
      userAccount: {
        findUnique: vi.fn().mockResolvedValue({
          roles: [{ roleId: 'admin-role' }],
        }),
      },
    };

    const prisma = {
      $transaction: vi.fn(
        async (callback: (transaction: typeof tx) => Promise<unknown>) =>
          callback(tx),
      ),
    };

    const service = new AccountsService(prisma as unknown as PrismaService);

    await expect(
      service.updateRole(
        'admin-role',
        {
          name: 'Renamed Administrator',
        },
        'actor-id',
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(tx.role.update).not.toHaveBeenCalled();
    expect(prisma.$transaction).toHaveBeenCalledOnce();
  });

  it('rejects modifying permissions for a role assigned to RCX00000', async () => {
    const tx = {
      role: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'admin-role',
          name: 'Administrator',
          permissions: [
            { permission: { key: 'account.manage' } },
            { permission: { key: 'role.manage' } },
          ],
        }),
      },
      userAccount: {
        findUnique: vi.fn().mockResolvedValue({
          roles: [{ roleId: 'admin-role' }],
        }),
      },
      permission: {
        findMany: vi.fn(),
      },
      rolePermission: {
        deleteMany: vi.fn(),
        createMany: vi.fn(),
      },
    };

    const prisma = {
      $transaction: vi.fn(
        async (callback: (transaction: typeof tx) => Promise<unknown>) =>
          callback(tx),
      ),
    };

    const service = new AccountsService(prisma as unknown as PrismaService);

    await expect(
      service.updateRolePermissions(
        'admin-role',
        {
          permissionKeys: ['employee.read'],
        },
        'actor-id',
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(tx.permission.findMany).not.toHaveBeenCalled();
    expect(tx.rolePermission.deleteMany).not.toHaveBeenCalled();
    expect(tx.rolePermission.createMany).not.toHaveBeenCalled();
  });
  it('rejects deleting the protected SYSTEM_ADMIN role', async () => {
    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([
        {
          id: 'system-role',
          name: 'System Administrator',
          systemKey: 'SYSTEM_ADMIN',
        },
      ]),
      userRole: {
        count: vi.fn(),
      },
      role: {
        delete: vi.fn(),
      },
      auditLog: {
        create: vi.fn(),
      },
    };

    const prisma = {
      $transaction: vi.fn(
        async (callback: (transaction: typeof tx) => Promise<unknown>) =>
          callback(tx),
      ),
    };

    const service = new AccountsService(prisma as unknown as PrismaService);

    await expect(
      service.deleteRole('system-role', 'actor-id'),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(tx.userRole.count).not.toHaveBeenCalled();
    expect(tx.role.delete).not.toHaveBeenCalled();
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

});
