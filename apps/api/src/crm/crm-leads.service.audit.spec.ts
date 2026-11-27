import { BadRequestException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CrmLeadsService } from './crm-leads.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { LeadStatus } from '../generated/prisma/client.js';

describe('CrmLeadsService audit and transactions', () => {
  const leadId = '11111111-1111-4111-8111-111111111111';
  const contactId = '22222222-2222-4222-8222-222222222222';
  const actorAccountId = '33333333-3333-4333-8333-333333333333';

  let service: CrmLeadsService;
  let prisma: any;

  function mockLead(overrides: Record<string, unknown> = {}) {
    return {
      id: leadId,
      name: 'Acme Corporation',
      phone: '+919876543210',
      email: 'contact@acme.test',
      city: 'Mumbai',
      status: LeadStatus.NEW,
      deletedAt: null,
      ...overrides,
    };
  }

  beforeEach(() => {
    vi.clearAllMocks();

    prisma = {
      lead: {
        create: vi.fn().mockResolvedValue(mockLead()),
        findUnique: vi.fn().mockResolvedValue(mockLead()),
        update: vi.fn().mockResolvedValue(mockLead({ status: LeadStatus.CONTACTED })),
        findMany: vi.fn().mockResolvedValue([mockLead()]),
        count: vi.fn().mockResolvedValue(1),
      },
      contact: {
        create: vi.fn().mockResolvedValue({ id: contactId, name: 'Acme Corporation' }),
      },
      leadContact: {
        create: vi.fn().mockResolvedValue({ id: 'lc-id', leadId, contactId, isPrimary: true }),
      },
      leadManagement: {
        create: vi.fn().mockResolvedValue({ id: 'lm-id', leadId, assignedToAccountId: null }),
      },
      leadSubmission: {
        create: vi.fn().mockResolvedValue({ id: 'sub-id', leadId, provider: 'MANUAL' }),
      },
      leadActivity: {
        create: vi.fn().mockResolvedValue({ id: 'act-id', leadId }),
      },
      leadSource: {
        findUnique: vi.fn().mockResolvedValue({ id: 'source-1', deletedAt: null }),
      },
      userAccount: {
        findUnique: vi.fn().mockResolvedValue({ id: 'user-1', isActive: true }),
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

    service = new CrmLeadsService(prisma as unknown as PrismaService);
  });

  it('creates lead, primary contact, empty management, activity and audit log atomically', async () => {
    const result = await service.create(
      {
        name: 'Acme Corporation',
        phone: '+919876543210',
        email: 'contact@acme.test',
        city: 'Mumbai',
      },
      actorAccountId,
    );

    expect(prisma.$transaction).toHaveBeenCalled();
    expect(prisma.lead.create).toHaveBeenCalled();
    expect(prisma.contact.create).toHaveBeenCalled();
    expect(prisma.leadContact.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        leadId,
        contactId,
        isPrimary: true,
      }),
    });
    // Verifies assignment is empty by default
    expect(prisma.leadManagement.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        leadId,
        assignedToAccountId: null,
      }),
    });
    expect(prisma.leadActivity.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        leadId,
        type: 'LEAD_CREATED',
      }),
    });
    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorAccountId,
        action: 'LEAD_CREATED',
        targetType: 'Lead',
        targetId: leadId,
        outcome: 'SUCCESS',
      }),
    });
    expect(result.id).toBe(leadId);
  });

  it('preserves immutable original submission when provider or rawPayload is given', async () => {
    const rawPayload = { form_id: 'fb-123', field_name: 'Acme Web' };
    await service.create(
      {
        name: 'Acme Corporation',
        provider: 'FACEBOOK_ADS',
        externalLeadId: 'fb-lead-999',
        rawPayload,
      },
      actorAccountId,
    );

    expect(prisma.leadSubmission.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        leadId,
        provider: 'FACEBOOK_ADS',
        externalLeadId: 'fb-lead-999',
        rawPayload,
      }),
    });
  });

  it('records status transition activity and audit log on update', async () => {
    prisma.lead.findUnique.mockResolvedValue(mockLead({ status: LeadStatus.NEW }));
    prisma.lead.update.mockResolvedValue(mockLead({ status: LeadStatus.QUALIFIED }));

    await service.update(
      leadId,
      { status: LeadStatus.QUALIFIED },
      actorAccountId,
    );

    expect(prisma.leadActivity.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        leadId,
        type: 'STATUS_CHANGED',
        previousStatus: LeadStatus.NEW,
        newStatus: LeadStatus.QUALIFIED,
      }),
    });

    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorAccountId,
        action: 'LEAD_UPDATED',
        targetId: leadId,
        metadata: expect.objectContaining({
          previousStatus: LeadStatus.NEW,
          newStatus: LeadStatus.QUALIFIED,
        }),
      }),
    });
  });

  it('archives lead by setting deletedAt and creates LEAD_ARCHIVED audit log', async () => {
    prisma.lead.findUnique.mockResolvedValue(mockLead({ deletedAt: null }));
    prisma.lead.update.mockResolvedValue(mockLead({ deletedAt: new Date() }));

    await service.archive(leadId, actorAccountId);

    expect(prisma.lead.update).toHaveBeenCalledWith({
      where: { id: leadId },
      data: expect.objectContaining({
        deletedByAccountId: actorAccountId,
      }),
    });

    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorAccountId,
        action: 'LEAD_ARCHIVED',
        targetId: leadId,
      }),
    });
  });

  it('restores lead by clearing deletedAt and creates LEAD_RESTORED audit log', async () => {
    prisma.lead.findUnique.mockResolvedValue(mockLead({ deletedAt: new Date() }));
    prisma.lead.update.mockResolvedValue(mockLead({ deletedAt: null }));

    await service.restore(leadId, actorAccountId);

    expect(prisma.lead.update).toHaveBeenCalledWith({
      where: { id: leadId },
      data: expect.objectContaining({
        deletedAt: null,
        deletedByAccountId: null,
      }),
    });

    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorAccountId,
        action: 'LEAD_RESTORED',
        targetId: leadId,
      }),
    });
  });

  it('throws NotFoundException when trying to update non-existing or deleted lead', async () => {
    prisma.lead.findUnique.mockResolvedValue(null);

    await expect(
      service.update(leadId, { name: 'New Name' }, actorAccountId),
    ).rejects.toThrow(NotFoundException);
  });
});
