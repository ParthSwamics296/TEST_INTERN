import { describe, expect, it, vi, beforeEach } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { ExpensesService, AuthContextUser } from './expenses.service.js';

describe('ExpensesService Validations', () => {
  let service: ExpensesService;
  let mockPrisma: any;

  const mockUser: AuthContextUser = {
    accountId: 'acc-1',
    loginCode: 'RCX00001',
    displayName: 'Test User',
    employeeId: 'emp-1',
    roles: ['Employee'],
    permissions: ['apps.expenses.self', 'expenses.self', 'expenses.submit'],
  };

  beforeEach(() => {
    mockPrisma = {
      expenseRecord: {
        create: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      expenseApprovalLog: {
        create: vi.fn(),
      },
      employee: {
        findMany: vi.fn(),
      },
    };

    service = new ExpensesService(mockPrisma);
  });

  it('fails creation if paymentMode is empty', async () => {
    await expect(
      service.create(
        {
          date: '2026-10-18',
          particular: 'Lunch',
          amount: 250,
          categoryKey: 'Fooding',
          paymentMode: '',
          location: 'Patna',
        } as any,
        mockUser,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('fails creation if projectId is empty and location is not specified', async () => {
    await expect(
      service.create(
        {
          date: '2026-10-18',
          particular: 'Lunch',
          amount: 250,
          categoryKey: 'Fooding',
          paymentMode: 'UPI',
          location: '',
        } as any,
        mockUser,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('allows creation if projectId is provided even when location is empty', async () => {
    mockPrisma.expenseRecord.create.mockResolvedValue({ id: 'exp-1' });
    vi.spyOn(service, 'getById').mockResolvedValue({ id: 'exp-1' } as any);

    await expect(
      service.create(
        {
          date: '2026-10-18',
          particular: 'Cables',
          amount: 1500,
          categoryKey: 'Project Material',
          paymentMode: 'UPI',
          projectId: 'proj-123',
          location: '',
        } as any,
        mockUser,
      ),
    ).resolves.toBeDefined();
  });

  it('fetches recipients directory successfully', async () => {
    mockPrisma.employee.findMany.mockResolvedValue([
      {
        id: 'emp-1',
        employeeNumber: 1,
        name: 'First Employee',
        role: 'Manager',
        status: 'ACTIVE',
      },
      {
        id: 'emp-2',
        employeeNumber: 12,
        name: 'Second Employee',
        role: 'Technician',
        status: 'ACTIVE',
      },
    ]);

    const directory = await service.getRecipientsDirectory();
    expect(directory).toHaveLength(2);
    expect(directory[0].employeeCode).toBe('RCX00001');
    expect(directory[1].employeeCode).toBe('RCX00012');
  });
});
