import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { EmployeesService } from './employees.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';

describe('EmployeesService audit logging', () => {
  const employeeId = '11111111-1111-4111-8111-111111111111';
  const actorAccountId = '22222222-2222-4222-8222-222222222222';

  let service: EmployeesService;
  let prisma: any;

  function employee(overrides: Record<string, unknown> = {}) {
    return {
      id: employeeId,
      employeeNumber: 12,
      name: 'Test Employee',
      role: 'Engineer',
      deletedAt: null,
      ...overrides,
    };
  }

  beforeEach(() => {
    vi.clearAllMocks();

    prisma = {
      employee: {
        create: vi.fn().mockResolvedValue(employee()),
        findFirst: vi.fn(),
        update: vi.fn().mockResolvedValue(employee()),
        findMany: vi.fn(),
        count: vi.fn(),
      },
      auditLog: {
        create: vi.fn().mockResolvedValue({ id: 'audit-id' }),
      },
      employeeFile: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      $transaction: vi.fn(async (operation: any) => {
        if (typeof operation === 'function') {
          return operation(prisma);
        }

        return Promise.all(operation);
      }),
    };

    service = new EmployeesService(prisma as unknown as PrismaService);
  });

  it('creates an employee and records EMPLOYEE_CREATED', async () => {
    await service.create(
      { name: 'Test Employee' } as any,
      false,
      actorAccountId,
    );

    expect(prisma.employee.create).toHaveBeenCalled();

    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorAccountId,
        action: 'EMPLOYEE_CREATED',
        targetType: 'Employee',
        targetId: employeeId,
        outcome: 'SUCCESS',
        metadata: expect.objectContaining({
          employeeCode: 'RCX00012',
          changedFields: expect.arrayContaining(['name']),
        }),
      }),
    });
  });

  it('does not include sensitive field values in creation audit metadata', async () => {
    const secretAccountNumber = 'TEST-ACCOUNT-12345';

    await service.create(
      {
        name: 'Test Employee',
        accountNumber: secretAccountNumber,
      } as any,
      false,
      actorAccountId,
    );

    const createArgs = prisma.employee.create.mock.calls[0][0];
    expect(createArgs.data).not.toHaveProperty('accountNumber');

    const auditPayload = JSON.stringify(prisma.auditLog.create.mock.calls);
    expect(auditPayload).not.toContain(secretAccountNumber);
    expect(auditPayload).not.toContain('accountNumber');
  });

  it('updates an employee and records changed field names only', async () => {
    prisma.employee.findFirst.mockResolvedValue(
      employee({ employeeNumber: 12 }),
    );
    prisma.employee.update.mockResolvedValue(
      employee({ role: 'Senior Engineer' }),
    );

    await service.update(
      employeeId,
      { role: 'Senior Engineer' } as any,
      false,
      actorAccountId,
    );

    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorAccountId,
        action: 'EMPLOYEE_UPDATED',
        targetType: 'Employee',
        targetId: employeeId,
        outcome: 'SUCCESS',
        metadata: {
          employeeCode: 'RCX00012',
          changedFields: ['role'],
        },
      }),
    });

    const auditPayload = JSON.stringify(prisma.auditLog.create.mock.calls);
    expect(auditPayload).not.toContain('Senior Engineer');
  });

  it('does not void ID card when non-printed fields (such as accountNumber) are modified', async () => {
    prisma.employee.findFirst.mockResolvedValue(
      employee({
        employeeNumber: 12,
        name: 'Test Employee',
        role: 'Engineer',
        personalNumber: '9999999999',
        bloodGroup: 'B+',
        dateOfBirth: new Date('1995-01-01'),
        joiningDate: new Date('2020-01-01'),
      }),
    );
    prisma.employee.update.mockResolvedValue(
      employee({ accountNumber: '9876543210' }),
    );

    await service.update(
      employeeId,
      {
        name: 'Test Employee',
        role: 'Engineer',
        personalNumber: '9999999999',
        bloodGroup: 'B+',
        dateOfBirth: '1995-01-01',
        joiningDate: '2020-01-01',
        accountNumber: '9876543210',
      } as any,
      true,
      actorAccountId,
    );

    expect(prisma.employeeFile.updateMany).not.toHaveBeenCalled();
  });

  it('voids ID card when a printed field (such as role or name) is modified', async () => {
    prisma.employee.findFirst.mockResolvedValue(
      employee({
        employeeNumber: 12,
        name: 'Test Employee',
        role: 'Engineer',
        personalNumber: '9999999999',
        bloodGroup: 'B+',
      }),
    );
    prisma.employee.update.mockResolvedValue(
      employee({ role: 'Lead Architect' }),
    );

    await service.update(
      employeeId,
      {
        name: 'Test Employee',
        role: 'Lead Architect',
      } as any,
      false,
      actorAccountId,
    );

    expect(prisma.employeeFile.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          employeeId,
          category: 'ID_CARD',
          isCurrent: true,
        }),
      }),
    );
  });

  it('voids ID card when idExpiryDate is modified', async () => {
    prisma.employee.findFirst.mockResolvedValue(
      employee({
        employeeNumber: 12,
        name: 'Test Employee',
        role: 'Engineer',
        personalNumber: '9999999999',
        bloodGroup: 'B+',
        dateOfBirth: new Date('1995-01-01'),
        joiningDate: new Date('2020-01-01'),
        idExpiryDate: new Date('2025-01-01'),
      }),
    );
    prisma.employee.update.mockResolvedValue(
      employee({ idExpiryDate: new Date('2026-06-01') }),
    );

    await service.update(
      employeeId,
      {
        name: 'Test Employee',
        role: 'Engineer',
        personalNumber: '9999999999',
        bloodGroup: 'B+',
        dateOfBirth: '1995-01-01',
        joiningDate: '2020-01-01',
        idExpiryDate: '2026-06-01',
      } as any,
      true,
      actorAccountId,
    );

    expect(prisma.employeeFile.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          employeeId,
          category: 'ID_CARD',
          isCurrent: true,
        }),
      }),
    );
  });

  it('archives an employee and records EMPLOYEE_ARCHIVED', async () => {
    prisma.employee.findFirst.mockResolvedValue(employee());
    prisma.employee.update.mockResolvedValue(
      employee({ deletedAt: new Date() }),
    );

    await service.softDelete(employeeId, actorAccountId);

    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorAccountId,
        action: 'EMPLOYEE_ARCHIVED',
        targetType: 'Employee',
        targetId: employeeId,
        outcome: 'SUCCESS',
        metadata: {
          employeeCode: 'RCX00012',
        },
      }),
    });
  });

  it('restores an archived employee and records EMPLOYEE_RESTORED', async () => {
    prisma.employee.findFirst.mockResolvedValue(
      employee({ deletedAt: new Date() }),
    );
    prisma.employee.update.mockResolvedValue(employee());

    await service.restore(employeeId, false, actorAccountId);

    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorAccountId,
        action: 'EMPLOYEE_RESTORED',
        targetType: 'Employee',
        targetId: employeeId,
        outcome: 'SUCCESS',
        metadata: {
          employeeCode: 'RCX00012',
        },
      }),
    });
  });

  it('does not archive a nonexistent or already-archived employee', async () => {
    prisma.employee.findFirst.mockResolvedValue(null);

    await expect(
      service.softDelete(employeeId, actorAccountId),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(prisma.employee.update).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it('propagates audit failure during employee creation', async () => {
    prisma.auditLog.create.mockRejectedValue(
      new Error('Audit database unavailable'),
    );

    await expect(
      service.create({ name: 'Test Employee' } as any, false, actorAccountId),
    ).rejects.toThrow('Audit database unavailable');

    expect(prisma.$transaction).toHaveBeenCalled();
  });
});
