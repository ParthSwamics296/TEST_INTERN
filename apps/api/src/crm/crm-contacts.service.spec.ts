import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CrmContactsService } from './crm-contacts.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { LeadContactRole } from '../generated/prisma/client.js';

describe('CrmContactsService multi-contact and primary enforcement', () => {
  const leadId = '11111111-1111-4111-8111-111111111111';
  const contactId1 = '22222222-2222-4222-8222-222222222222';
  const contactId2 = '33333333-3333-4333-8333-333333333333';
  const actorAccountId = '44444444-4444-4444-8444-444444444444';

  let service: CrmContactsService;
  let prisma: any;

  beforeEach(() => {
    vi.clearAllMocks();

    prisma = {
      lead: {
        findUnique: vi.fn().mockResolvedValue({ id: leadId, deletedAt: null }),
      },
      contact: {
        create: vi.fn().mockResolvedValue({ id: contactId1, name: 'Alice Smith' }),
        findUnique: vi.fn().mockResolvedValue({ id: contactId1, name: 'Alice Smith' }),
        update: vi.fn().mockResolvedValue({ id: contactId1, name: 'Alice Smith' }),
        findMany: vi.fn().mockResolvedValue([]),
      },
      leadContact: {
        create: vi.fn().mockResolvedValue({ id: 'lc-1', leadId, contactId: contactId1, isPrimary: true, contact: { name: 'Alice Smith' } }),
        findUnique: vi.fn().mockResolvedValue(null),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        update: vi.fn().mockResolvedValue({ id: 'lc-1', leadId, contactId: contactId1, isPrimary: true }),
        delete: vi.fn().mockResolvedValue({ id: 'lc-1' }),
        findMany: vi.fn().mockResolvedValue([]),
      },
      leadActivity: {
        create: vi.fn().mockResolvedValue({ id: 'act-1' }),
      },
      auditLog: {
        create: vi.fn().mockResolvedValue({ id: 'audit-1' }),
      },
      $transaction: vi.fn(async (operation: any) => {
        if (typeof operation === 'function') {
          return operation(prisma);
        }
        return Promise.all(operation);
      }),
    };

    service = new CrmContactsService(prisma as unknown as PrismaService);
  });

  it('links a new contact to a lead as primary, unsetting any existing primary', async () => {
    await service.linkContactToLead(
      leadId,
      {
        contactId: contactId1,
        isPrimary: true,
        role: LeadContactRole.PRIMARY,
      },
      actorAccountId,
    );

    // Unsets other primary contacts first
    expect(prisma.leadContact.updateMany).toHaveBeenCalledWith({
      where: { leadId, isPrimary: true },
      data: { isPrimary: false },
    });

    expect(prisma.leadContact.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        leadId,
        contactId: contactId1,
        isPrimary: true,
      }),
      include: expect.any(Object),
    });

    expect(prisma.leadActivity.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        leadId,
        type: 'CONTACT_ADDED',
      }),
    });
  });

  it('prevents linking duplicate contact to the same lead', async () => {
    prisma.leadContact.findUnique.mockResolvedValue({
      id: 'existing-link',
      leadId,
      contactId: contactId1,
    });

    await expect(
      service.linkContactToLead(
        leadId,
        { contactId: contactId1 },
        actorAccountId,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('unlinks contact and creates activity and audit log', async () => {
    prisma.leadContact.findUnique.mockResolvedValue({
      id: 'existing-link',
      leadId,
      contactId: contactId1,
      contact: { name: 'Alice Smith' },
    });

    await service.unlinkContact(leadId, contactId1, actorAccountId);

    expect(prisma.leadContact.delete).toHaveBeenCalledWith({
      where: {
        leadId_contactId: {
          leadId,
          contactId: contactId1,
        },
      },
    });

    expect(prisma.leadActivity.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        leadId,
        type: 'CONTACT_UPDATED',
        note: expect.stringContaining('Alice Smith'),
      }),
    });

    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorAccountId,
        action: 'LEAD_CONTACT_UNLINKED',
        targetId: `${leadId}:${contactId1}`,
      }),
    });
  });
});
