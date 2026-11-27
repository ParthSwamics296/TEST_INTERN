import { BadRequestException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CrmMeetingsService } from './crm-meetings.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import {
  LeadMeetingStatus,
  MeetingInvitationStatus,
} from '../generated/prisma/client.js';

describe('CrmMeetingsService scheduling and attendee constraints', () => {
  const leadId = '11111111-1111-4111-8111-111111111111';
  const meetingId = '22222222-2222-4222-8222-222222222222';
  const organizerAccountId = '33333333-3333-4333-8333-333333333333';
  const attendeeAccountId = '44444444-4444-4444-8444-444444444444';

  let service: CrmMeetingsService;
  let prisma: any;

  function mockMeeting(overrides: Record<string, unknown> = {}) {
    return {
      id: meetingId,
      leadId,
      title: 'Site Discussion & Quotation Review',
      startsAt: new Date('2026-10-15T10:00:00Z'),
      endsAt: new Date('2026-10-15T11:00:00Z'),
      status: LeadMeetingStatus.SCHEDULED,
      organizerAccountId,
      lead: { id: leadId, name: 'Apex Ltd' },
      attendees: [
        {
          id: 'att-1',
          meetingId,
          accountId: organizerAccountId,
          invitationStatus: MeetingInvitationStatus.ACCEPTED,
        },
      ],
      ...overrides,
    };
  }

  beforeEach(() => {
    vi.clearAllMocks();

    prisma = {
      lead: {
        findUnique: vi.fn().mockResolvedValue({ id: leadId, name: 'Apex Ltd', deletedAt: null }),
      },
      userAccount: {
        findUnique: vi.fn().mockResolvedValue({ id: attendeeAccountId, isActive: true }),
        findMany: vi.fn().mockResolvedValue([{ id: attendeeAccountId }]),
      },
      leadMeeting: {
        create: vi.fn().mockResolvedValue(mockMeeting()),
        findUnique: vi.fn().mockResolvedValue(mockMeeting()),
        update: vi.fn().mockResolvedValue(mockMeeting({ status: LeadMeetingStatus.CANCELLED })),
        findMany: vi.fn().mockResolvedValue([mockMeeting()]),
        count: vi.fn().mockResolvedValue(1),
      },
      leadMeetingAttendee: {
        create: vi.fn().mockResolvedValue({ id: 'att-2' }),
        findUnique: vi.fn().mockResolvedValue({ id: 'att-2', meetingId, accountId: attendeeAccountId }),
        update: vi.fn().mockResolvedValue({ id: 'att-2', invitationStatus: MeetingInvitationStatus.ACCEPTED }),
        delete: vi.fn().mockResolvedValue({ id: 'att-2' }),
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

    service = new CrmMeetingsService(prisma as unknown as PrismaService);
  });

  it('rejects meeting creation if endsAt is before or equal to startsAt', async () => {
    await expect(
      service.create(
        leadId,
        {
          title: 'Invalid Meeting',
          startsAt: '2026-10-15T12:00:00Z',
          endsAt: '2026-10-15T11:00:00Z',
          status: LeadMeetingStatus.SCHEDULED,
        },
        organizerAccountId,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('creates meeting with multiple attendees and deduplicates account IDs', async () => {
    await service.create(
      leadId,
      {
        title: 'Project Kickoff',
        startsAt: '2026-10-15T10:00:00Z',
        endsAt: '2026-10-15T11:00:00Z',
        status: LeadMeetingStatus.SCHEDULED,
        // Duplicate entry
        attendeeAccountIds: [attendeeAccountId, attendeeAccountId],
      },
      organizerAccountId,
    );

    expect(prisma.leadMeeting.create).toHaveBeenCalled();
    // Attendee call should only be called once for attendeeAccountId and once for organizer
    const attendeeCalls = prisma.leadMeetingAttendee.create.mock.calls;
    const insertedAccountIds = attendeeCalls.map((call: any) => call[0].data.accountId);

    expect(insertedAccountIds).toContain(attendeeAccountId);
    expect(insertedAccountIds).toContain(organizerAccountId);
    expect(insertedAccountIds.filter((id: string) => id === attendeeAccountId).length).toBe(1);
  });

  it('records MEETING_CANCELLED activity when meeting status is updated to CANCELLED', async () => {
    prisma.leadMeeting.findUnique.mockResolvedValue(
      mockMeeting({ status: LeadMeetingStatus.SCHEDULED }),
    );

    await service.update(
      meetingId,
      { status: LeadMeetingStatus.CANCELLED },
      organizerAccountId,
    );

    expect(prisma.leadActivity.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        leadId,
        type: 'MEETING_CANCELLED',
      }),
    });
  });

  it('allows attendees to respond to their meeting invitation', async () => {
    await service.respond(meetingId, attendeeAccountId, {
      status: MeetingInvitationStatus.ACCEPTED,
    });

    expect(prisma.leadMeetingAttendee.update).toHaveBeenCalledWith({
      where: {
        meetingId_accountId: {
          meetingId,
          accountId: attendeeAccountId,
        },
      },
      data: expect.objectContaining({
        invitationStatus: MeetingInvitationStatus.ACCEPTED,
        respondedAt: expect.any(Date),
      }),
    });
  });

  it('rejects completing a meeting by a user who is not organizer, attendee, or manager', async () => {
    const outsiderAccountId = '99999999-9999-4999-8999-999999999999';
    prisma.leadMeeting.findUnique.mockResolvedValue(
      mockMeeting({
        status: LeadMeetingStatus.SCHEDULED,
        organizerAccountId,
        attendees: [{ accountId: attendeeAccountId }],
      }),
    );

    await expect(
      service.update(
        meetingId,
        { status: LeadMeetingStatus.COMPLETED },
        outsiderAccountId,
      ),
    ).rejects.toThrow('Only the meeting organizer or an attendee can complete this meeting.');
  });

  it('allows completing a meeting by an attendee', async () => {
    prisma.leadMeeting.findUnique.mockResolvedValue(
      mockMeeting({
        status: LeadMeetingStatus.SCHEDULED,
        organizerAccountId,
        attendees: [{ accountId: attendeeAccountId }],
      }),
    );

    await expect(
      service.update(
        meetingId,
        { status: LeadMeetingStatus.COMPLETED },
        attendeeAccountId,
      ),
    ).resolves.toBeDefined();
  });

  it('rejects cancelling a meeting by an attendee (only organizer/creator/manager allowed)', async () => {
    prisma.leadMeeting.findUnique.mockResolvedValue(
      mockMeeting({
        status: LeadMeetingStatus.SCHEDULED,
        organizerAccountId,
        createdByAccountId: organizerAccountId,
        attendees: [{ accountId: attendeeAccountId }],
      }),
    );

    await expect(
      service.update(
        meetingId,
        { status: LeadMeetingStatus.CANCELLED },
        attendeeAccountId,
      ),
    ).rejects.toThrow('Only the meeting organizer, creator, or a CRM manager can cancel or reschedule this meeting.');
  });
});
