import { BadRequestException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CrmFollowUpsService } from './crm-followups.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { LeadFollowUpStatus } from '../generated/prisma/client.js';

describe('CrmFollowUpsService workflow and transitions', () => {
  const leadId = '11111111-1111-4111-8111-111111111111';
  const followUpId = '22222222-2222-4222-8222-222222222222';
  const actorAccountId = '33333333-3333-4333-8333-333333333333';
  const assigneeAccountId = '44444444-4444-4444-8444-444444444444';

  let service: CrmFollowUpsService;
  let prisma: any;

  function mockFollowUp(overrides: Record<string, unknown> = {}) {
    return {
      id: followUpId,
      leadId,
      assignedToAccountId: null,
      dueAt: new Date(),
      status: LeadFollowUpStatus.PENDING,
      note: 'Call client to verify requirements',
      completedAt: null,
      completedByAccountId: null,
      createdByAccountId: actorAccountId,
      lead: { id: leadId, name: 'Lead Corp' },
      ...overrides,
    };
  }

  beforeEach(() => {
    vi.clearAllMocks();

    prisma = {
      lead: {
        findUnique: vi.fn().mockResolvedValue({ id: leadId, name: 'Lead Corp', deletedAt: null }),
      },
      userAccount: {
        findUnique: vi.fn().mockResolvedValue({ id: assigneeAccountId, isActive: true }),
      },
      leadFollowUp: {
        create: vi.fn().mockResolvedValue(mockFollowUp()),
        findUnique: vi.fn().mockResolvedValue(mockFollowUp()),
        update: vi.fn().mockResolvedValue(mockFollowUp({ status: LeadFollowUpStatus.COMPLETED })),
        findMany: vi.fn().mockResolvedValue([mockFollowUp()]),
        count: vi.fn().mockResolvedValue(1),
      },
      leadActivity: {
        create: vi.fn().mockResolvedValue({ id: 'act-id' }),
      },
      auditLog: {
        create: vi.fn().mockResolvedValue({ id: 'audit-id' }),
      },
      $transaction: vi.fn(async (operation: any) => {
        if (typeof operation === 'function') {
          return operation(prisma);
        }
        return Promise.all(operation);
      }),
    };

    service = new CrmFollowUpsService(prisma as unknown as PrismaService);
  });

  it('creates follow-up with optional empty assignee and empty due date', async () => {
    await service.create(
      leadId,
      {
        note: 'Initial call',
      },
      actorAccountId,
    );

    expect(prisma.leadFollowUp.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        leadId,
        assignedToAccountId: null,
        dueAt: null,
        status: LeadFollowUpStatus.PENDING,
        note: 'Initial call',
      }),
      include: expect.any(Object),
    });

    expect(prisma.leadActivity.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        leadId,
        type: 'FOLLOW_UP_CREATED',
      }),
    });
  });

  it('completing a follow-up sets completedAt and records FOLLOW_UP_COMPLETED activity', async () => {
    prisma.leadFollowUp.findUnique.mockResolvedValue(
      mockFollowUp({ status: LeadFollowUpStatus.PENDING }),
    );

    await service.update(
      followUpId,
      {
        status: LeadFollowUpStatus.COMPLETED,
        outcome: 'Client confirmed budget',
      },
      actorAccountId,
    );

    expect(prisma.leadFollowUp.update).toHaveBeenCalledWith({
      where: { id: followUpId },
      data: expect.objectContaining({
        status: LeadFollowUpStatus.COMPLETED,
        completedAt: expect.any(Date),
        completedByAccountId: actorAccountId,
      }),
      include: expect.any(Object),
    });

    expect(prisma.leadActivity.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        leadId,
        type: 'FOLLOW_UP_COMPLETED',
        note: expect.stringContaining('Client confirmed budget'),
      }),
    });
  });

  it('rescheduling follow-up records FOLLOW_UP_RESCHEDULED activity', async () => {
    const futureDate = new Date(Date.now() + 86400000);
    prisma.leadFollowUp.findUnique.mockResolvedValue(
      mockFollowUp({ dueAt: new Date(Date.now() - 3600000) }),
    );

    await service.update(
      followUpId,
      {
        dueAt: futureDate.toISOString(),
      },
      actorAccountId,
    );

    expect(prisma.leadActivity.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        leadId,
        type: 'FOLLOW_UP_RESCHEDULED',
      }),
    });
  });

  it('filters follow-ups by overdue, unassigned, and status', async () => {
    await service.listAll({
      overdue: true,
      unassigned: true,
      page: 1,
      limit: 10,
    });

    expect(prisma.leadFollowUp.findMany).toHaveBeenCalledWith({
      where: expect.objectContaining({
        status: LeadFollowUpStatus.PENDING,
        assignedToAccountId: null,
        dueAt: expect.objectContaining({ lt: expect.any(Date) }),
      }),
      include: expect.any(Object),
      orderBy: expect.any(Array),
      skip: 0,
      take: 10,
    });
  });

  it('filters follow-ups by assignedToAccountId and date ranges', async () => {
    const accountId = 'account-test-123';
    await service.listAll({
      assignedToAccountId: accountId,
      dueFrom: '2026-10-01',
      dueTo: '2026-10-31',
      page: 1,
      limit: 15,
    });

    expect(prisma.leadFollowUp.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          assignedToAccountId: accountId,
          dueAt: expect.objectContaining({
            gte: expect.any(Date),
            lte: expect.any(Date),
          }),
        }),
        skip: 0,
        take: 15,
      }),
    );
  });

  it('supports sorting by assignee, leadName, and recent', async () => {
    await service.listAll({
      sortBy: 'assignee',
      sortOrder: 'asc',
    });

    expect(prisma.leadFollowUp.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: [
          { assignedTo: { displayName: { sort: 'asc', nulls: 'last' } } },
          { dueAt: { sort: 'asc', nulls: 'last' } },
        ],
      }),
    );

    await service.listAll({
      sortBy: 'leadName',
      sortOrder: 'desc',
    });

    expect(prisma.leadFollowUp.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: [
          { lead: { name: 'desc' } },
          { dueAt: { sort: 'asc', nulls: 'last' } },
        ],
      }),
    );
  });

  it('rejects completion by a user who is not the assignee nor a manager', async () => {
    const otherUserAccountId = '99999999-9999-4999-8999-999999999999';
    prisma.leadFollowUp.findUnique.mockResolvedValue(
      mockFollowUp({
        status: LeadFollowUpStatus.PENDING,
        assignedToAccountId: assigneeAccountId,
        createdByAccountId: actorAccountId,
      }),
    );

    await expect(
      service.update(
        followUpId,
        { status: LeadFollowUpStatus.COMPLETED },
        otherUserAccountId,
      ),
    ).rejects.toThrow('Only the assigned team member can complete this follow-up.');
  });

  it('allows completion by the assigned user', async () => {
    prisma.leadFollowUp.findUnique.mockResolvedValue(
      mockFollowUp({
        status: LeadFollowUpStatus.PENDING,
        assignedToAccountId: assigneeAccountId,
      }),
    );

    await expect(
      service.update(
        followUpId,
        { status: LeadFollowUpStatus.COMPLETED },
        assigneeAccountId,
      ),
    ).resolves.toBeDefined();
  });

  it('allows completion by a CRM manager even if not assigned', async () => {
    prisma.leadFollowUp.findUnique.mockResolvedValue(
      mockFollowUp({
        status: LeadFollowUpStatus.PENDING,
        assignedToAccountId: assigneeAccountId,
      }),
    );

    const managerUser = {
      accountId: '88888888-8888-4888-8888-888888888888',
      loginCode: 'RCX00001',
      displayName: 'Manager',
      employeeId: null,
      employeeCode: null,
      employeeName: null,
      employeeRole: null,
      isSystemAccount: false,
      mustChangePassword: false,
      permissions: ['leads.manage'],
      roles: ['manager'],
    };

    await expect(
      service.update(
        followUpId,
        { status: LeadFollowUpStatus.COMPLETED },
        managerUser,
      ),
    ).resolves.toBeDefined();
  });
});
