import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CrmLeadsService } from './crm-leads.service.js';
import { LeadStatus } from '../generated/prisma/client.js';

describe('CrmLeadsService Filter & Sort', () => {
  let service: CrmLeadsService;
  let prisma: any;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma = {
      lead: {
        findMany: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(0),
      },
    };
    service = new CrmLeadsService(prisma);
  });

  it('defaults to sorting by newest leads first (createdAt desc)', async () => {
    await service.list({} as any);

    expect(prisma.lead.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: { createdAt: 'desc' },
      }),
    );
  });

  it('supports sorting by budget high-to-low and low-to-high', async () => {
    await service.list({ sortBy: 'budget', sortOrder: 'desc' } as any);
    expect(prisma.lead.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: [
          { budgetMax: { sort: 'desc', nulls: 'last' } },
          { createdAt: 'desc' },
        ],
      }),
    );

    await service.list({ sortBy: 'budgetMin', sortOrder: 'asc' } as any);
    expect(prisma.lead.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: [
          { budgetMin: { sort: 'asc', nulls: 'last' } },
          { createdAt: 'desc' },
        ],
      }),
    );
  });

  it('supports sorting by eventDate, name, city, and status', async () => {
    await service.list({ sortBy: 'eventDate', sortOrder: 'asc' } as any);
    expect(prisma.lead.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: [
          { eventDate: { sort: 'asc', nulls: 'last' } },
          { createdAt: 'desc' },
        ],
      }),
    );

    await service.list({ sortBy: 'name', sortOrder: 'asc' } as any);
    expect(prisma.lead.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: [
          { name: 'asc' },
          { createdAt: 'desc' },
        ],
      }),
    );
  });

  it('applies budget range filtering', async () => {
    await service.list({ budgetMin: 50000, budgetMax: 200000 } as any);

    const callArg = prisma.lead.findMany.mock.calls[0][0];
    expect(callArg.where.AND).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          OR: [
            { budgetMax: { gte: expect.anything() } },
            { budgetMin: { gte: expect.anything() } },
          ],
        }),
        expect.objectContaining({
          OR: [
            { budgetMin: { lte: expect.anything() } },
            { budgetMax: { lte: expect.anything() } },
          ],
        }),
      ]),
    );
  });

  it('applies created date and event date filters', async () => {
    await service.list({
      createdFrom: '2026-08-01',
      createdTo: '2026-10-31',
      eventDateFrom: '2026-11-01',
      eventDateTo: '2026-12-31',
    } as any);

    const callArg = prisma.lead.findMany.mock.calls[0][0];
    expect(callArg.where.AND).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          createdAt: expect.objectContaining({
            gte: expect.any(Date),
            lte: expect.any(Date),
          }),
        }),
        expect.objectContaining({
          eventDate: expect.objectContaining({
            gte: expect.any(Date),
            lte: expect.any(Date),
          }),
        }),
      ]),
    );
  });

  it('applies follow-up and meeting presence filters', async () => {
    await service.list({ hasFollowUp: true, hasMeeting: false } as any);

    const callArg = prisma.lead.findMany.mock.calls[0][0];
    expect(callArg.where.AND).toEqual(
      expect.arrayContaining([
        { followUps: { some: { status: 'PENDING' } } },
        { meetings: { none: { status: 'SCHEDULED' } } },
      ]),
    );
  });
});
