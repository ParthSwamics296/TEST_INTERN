import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  LeadActivityType,
  LeadMeetingStatus,
  MeetingInvitationStatus,
  Prisma,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import {
  CreateMeetingDto,
  ListMeetingsDto,
  RespondMeetingDto,
  UpdateMeetingDto,
} from './dto/lead-meeting.dto.js';

function isCrmManager(user?: AuthenticatedUser): boolean {
  if (!user) return false;
  return (
    user.isSystemAccount ||
    user.roles?.includes('admin') ||
    user.loginCode === 'RCX00000' ||
    user.permissions?.includes('leads.manage') ||
    user.permissions?.includes('leads.assign')
  );
}

function hasFullMeetingAccess(user?: AuthenticatedUser): boolean {
  if (!user) return true;
  return (
    user.isSystemAccount ||
    user.roles?.includes('admin') ||
    user.loginCode === 'RCX00000' ||
    Boolean(user.permissions?.includes('leads.meetings.manage')) ||
    Boolean(user.permissions?.includes('leads.manage'))
  );
}

@Injectable()
export class CrmMeetingsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    leadId: string,
    dto: CreateMeetingDto,
    actorAccountId: string,
    actorUser?: AuthenticatedUser,
  ) {
    const lead = await this.prisma.lead.findUnique({
      where: { id: leadId },
      select: { id: true, name: true, deletedAt: true },
    });

    if (!lead || lead.deletedAt !== null) {
      throw new NotFoundException('Active lead not found.');
    }

    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);

    if (endsAt.getTime() <= startsAt.getTime()) {
      throw new BadRequestException('Meeting end time must be after the start time.');
    }

    const rawAttendees = dto.attendeeAccountIds ?? [];
    // Ensure unique account IDs
    const uniqueAttendees = Array.from(new Set(rawAttendees));

    if (uniqueAttendees.length > 0) {
      const validAccounts = await this.prisma.userAccount.findMany({
        where: {
          id: { in: uniqueAttendees },
          isActive: true,
        },
        select: { id: true },
      });

      if (validAccounts.length !== uniqueAttendees.length) {
        throw new BadRequestException('One or more attendee account IDs are invalid or inactive.');
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const meeting = await tx.leadMeeting.create({
        data: {
          leadId,
          title: dto.title,
          description: dto.description,
          startsAt,
          endsAt,
          location: dto.location,
          meetingUrl: dto.meetingUrl,
          status: dto.status ?? LeadMeetingStatus.SCHEDULED,
          organizerAccountId: actorAccountId,
          createdByAccountId: actorAccountId,
          updatedByAccountId: actorAccountId,
        },
      });

      // Prepare attendee list - include organizer by default
      const attendeesToInsert = new Set(uniqueAttendees);
      attendeesToInsert.add(actorAccountId);

      for (const accountId of attendeesToInsert) {
        const isOrganizer = accountId === actorAccountId;
        await tx.leadMeetingAttendee.create({
          data: {
            meetingId: meeting.id,
            accountId,
            invitationStatus: isOrganizer
              ? MeetingInvitationStatus.ACCEPTED
              : MeetingInvitationStatus.INVITED,
            respondedAt: isOrganizer ? new Date() : null,
            invitedByAccountId: actorAccountId,
          },
        });
      }

      await tx.leadActivity.create({
        data: {
          leadId,
          type: LeadActivityType.MEETING_CREATED,
          note: `Meeting scheduled: "${dto.title}" (${startsAt.toLocaleString()})`,
          metadata: {
            meetingId: meeting.id,
            startsAt: startsAt.toISOString(),
            endsAt: endsAt.toISOString(),
            attendeeCount: attendeesToInsert.size,
          },
          createdByAccountId: actorAccountId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'LEAD_MEETING_CREATED',
          targetType: 'LeadMeeting',
          targetId: meeting.id,
          outcome: 'SUCCESS',
          summary: `Scheduled meeting "${meeting.title}" for lead "${lead.name}"`,
          metadata: {
            leadId,
            startsAt: startsAt.toISOString(),
            endsAt: endsAt.toISOString(),
          },
        },
      });

      return tx.leadMeeting.findUnique({
        where: { id: meeting.id },
        include: {
          organizer: {
            select: { id: true, loginCode: true, displayName: true },
          },
          attendees: {
            include: {
              account: {
                select: { id: true, loginCode: true, displayName: true },
              },
            },
          },
        },
      });
    });
  }

  async update(
    id: string,
    dto: UpdateMeetingDto,
    actor: string | AuthenticatedUser,
  ) {
    const actorAccountId = typeof actor === 'string' ? actor : actor.accountId;
    const actorUser = typeof actor === 'string' ? undefined : actor;
    const isManager = isCrmManager(actorUser);

    const existing = await this.prisma.leadMeeting.findUnique({
      where: { id },
      include: {
        lead: {
          select: { id: true, name: true },
        },
        attendees: true,
      },
    });

    if (!existing) {
      throw new NotFoundException('Meeting not found.');
    }

    // Guard: Only meeting organizer or attendee (or CRM manager) can complete a scheduled meeting
    if (
      dto.status === LeadMeetingStatus.COMPLETED &&
      existing.status !== LeadMeetingStatus.COMPLETED
    ) {
      const isOrganizer = existing.organizerAccountId === actorAccountId;
      const isAttendee = existing.attendees?.some(
        (a) => a.accountId === actorAccountId,
      );
      if (!isOrganizer && !isAttendee && !isManager) {
        throw new ForbiddenException(
          'Only the meeting organizer or an attendee can complete this meeting.',
        );
      }
    }

    // Guard: Only meeting organizer, creator (or CRM manager) can cancel or reschedule
    const startsAtChanged =
      dto.startsAt !== undefined &&
      new Date(dto.startsAt).getTime() !== existing.startsAt.getTime();
    const endsAtChanged =
      dto.endsAt !== undefined &&
      new Date(dto.endsAt).getTime() !== existing.endsAt.getTime();
    const isRescheduling = startsAtChanged || endsAtChanged;
    const isCancelling =
      dto.status === LeadMeetingStatus.CANCELLED &&
      existing.status !== LeadMeetingStatus.CANCELLED;

    if (isCancelling || isRescheduling) {
      const isOrganizer = existing.organizerAccountId === actorAccountId;
      const isCreator = existing.createdByAccountId === actorAccountId;
      if (!isOrganizer && !isCreator && !isManager) {
        throw new ForbiddenException(
          'Only the meeting organizer, creator, or a CRM manager can cancel or reschedule this meeting.',
        );
      }
    }

    const startsAt = dto.startsAt ? new Date(dto.startsAt) : existing.startsAt;
    const endsAt = dto.endsAt ? new Date(dto.endsAt) : existing.endsAt;

    if (endsAt.getTime() <= startsAt.getTime()) {
      throw new BadRequestException('Meeting end time must be after start time.');
    }

    return this.prisma.$transaction(async (tx) => {
      const statusChanged =
        dto.status !== undefined && dto.status !== existing.status;

      const updated = await tx.leadMeeting.update({
        where: { id },
        data: {
          title: dto.title ?? existing.title,
          description:
            dto.description !== undefined ? dto.description : existing.description,
          startsAt,
          endsAt,
          location: dto.location !== undefined ? dto.location : existing.location,
          meetingUrl:
            dto.meetingUrl !== undefined ? dto.meetingUrl : existing.meetingUrl,
          status: dto.status ?? existing.status,
          updatedByAccountId: actorAccountId,
        },
        include: {
          organizer: {
            select: { id: true, loginCode: true, displayName: true },
          },
          attendees: {
            include: {
              account: {
                select: { id: true, loginCode: true, displayName: true },
              },
            },
          },
        },
      });

      if (dto.attendeeAccountIds) {
        const unique = Array.from(new Set(dto.attendeeAccountIds));
        const existingAccountIds = new Set(existing.attendees.map((a) => a.accountId));

        for (const accountId of unique) {
          if (!existingAccountIds.has(accountId)) {
            await tx.leadMeetingAttendee.create({
              data: {
                meetingId: id,
                accountId,
                invitationStatus: MeetingInvitationStatus.INVITED,
                invitedByAccountId: actorAccountId,
              },
            });
          }
        }
      }

      let activityType: LeadActivityType = LeadActivityType.MEETING_UPDATED;
      let activityNote = `Updated meeting "${updated.title}"`;

      if (statusChanged && dto.status === LeadMeetingStatus.CANCELLED) {
        activityType = LeadActivityType.MEETING_CANCELLED;
        activityNote = `Meeting cancelled: "${updated.title}"`;
      }

      await tx.leadActivity.create({
        data: {
          leadId: existing.leadId,
          type: activityType,
          note: activityNote,
          metadata: {
            meetingId: id,
            status: updated.status,
            startsAt: startsAt.toISOString(),
          },
          createdByAccountId: actorAccountId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'LEAD_MEETING_UPDATED',
          targetType: 'LeadMeeting',
          targetId: id,
          outcome: 'SUCCESS',
          summary: `Updated meeting "${updated.title}" for lead "${existing.lead.name}"`,
          metadata: {
            leadId: existing.leadId,
            status: updated.status,
          },
        },
      });

      return tx.leadMeeting.findUnique({
        where: { id },
        include: {
          organizer: {
            select: { id: true, loginCode: true, displayName: true },
          },
          attendees: {
            include: {
              account: {
                select: { id: true, loginCode: true, displayName: true },
              },
            },
          },
        },
      });
    });
  }

  async respond(
    meetingId: string,
    accountId: string,
    dto: RespondMeetingDto,
  ) {
    const attendee = await this.prisma.leadMeetingAttendee.findUnique({
      where: {
        meetingId_accountId: {
          meetingId,
          accountId,
        },
      },
    });

    if (!attendee) {
      throw new NotFoundException('Invitation not found for this account.');
    }

    return this.prisma.leadMeetingAttendee.update({
      where: {
        meetingId_accountId: {
          meetingId,
          accountId,
        },
      },
      data: {
        invitationStatus: dto.status,
        respondedAt: new Date(),
      },
    });
  }

  async addAttendee(
    meetingId: string,
    accountId: string,
    actorAccountId: string,
  ) {
    const meeting = await this.prisma.leadMeeting.findUnique({
      where: { id: meetingId },
    });

    if (!meeting) {
      throw new NotFoundException('Meeting not found.');
    }

    const account = await this.prisma.userAccount.findUnique({
      where: { id: accountId },
    });

    if (!account || !account.isActive) {
      throw new BadRequestException('Account not found or inactive.');
    }

    const existing = await this.prisma.leadMeetingAttendee.findUnique({
      where: {
        meetingId_accountId: {
          meetingId,
          accountId,
        },
      },
    });

    if (existing) {
      throw new ConflictException('Account is already an attendee of this meeting.');
    }

    return this.prisma.leadMeetingAttendee.create({
      data: {
        meetingId,
        accountId,
        invitationStatus: MeetingInvitationStatus.INVITED,
        invitedByAccountId: actorAccountId,
      },
      include: {
        account: {
          select: { id: true, loginCode: true, displayName: true },
        },
      },
    });
  }

  async removeAttendee(
    meetingId: string,
    accountId: string,
    actorAccountId: string,
  ) {
    const attendee = await this.prisma.leadMeetingAttendee.findUnique({
      where: {
        meetingId_accountId: {
          meetingId,
          accountId,
        },
      },
    });

    if (!attendee) {
      throw new NotFoundException('Attendee not found on this meeting.');
    }

    await this.prisma.leadMeetingAttendee.delete({
      where: {
        meetingId_accountId: {
          meetingId,
          accountId,
        },
      },
    });

    return { success: true };
  }

  async listForLead(leadId: string) {
    return this.prisma.leadMeeting.findMany({
      where: { leadId },
      include: {
        organizer: {
          select: { id: true, loginCode: true, displayName: true },
        },
        attendees: {
          include: {
            account: {
              select: { id: true, loginCode: true, displayName: true },
            },
          },
        },
      },
      orderBy: [{ startsAt: 'desc' }],
    });
  }

  async listAll(
    query: ListMeetingsDto,
    actorAccountId?: string,
    actorUser?: AuthenticatedUser,
  ) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 25));
    const skip = (page - 1) * limit;

    const where: Prisma.LeadMeetingWhereInput = {};

    if (query.leadId) {
      where.leadId = query.leadId;
    }

    if (query.status) {
      where.status = query.status;
    }

    if (query.organizerAccountId) {
      where.organizerAccountId = query.organizerAccountId;
    }

    if (query.attendeeAccountId) {
      where.attendees = {
        some: {
          accountId: query.attendeeAccountId,
        },
      };
    }

    const targetAccountId = !hasFullMeetingAccess(actorUser)
      ? actorAccountId
      : query.participantAccountId === 'my'
        ? actorAccountId
        : query.participantAccountId;

    if (targetAccountId) {
      const participantCondition = [
        { organizerAccountId: targetAccountId },
        {
          attendees: {
            some: {
              accountId: targetAccountId,
            },
          },
        },
      ];

      if (where.OR) {
        where.AND = [{ OR: where.OR }, { OR: participantCondition }];
        delete where.OR;
      } else {
        where.OR = participantCondition;
      }
    }

    if (query.from || query.to) {
      where.startsAt = {};
      if (query.from) {
        where.startsAt.gte = new Date(query.from);
      }
      if (query.to) {
        where.startsAt.lte = new Date(query.to);
      }
    }

    if (query.search && query.search.trim()) {
      const term = query.search.trim();
      where.OR = [
        { title: { contains: term, mode: 'insensitive' } },
        { location: { contains: term, mode: 'insensitive' } },
        { lead: { name: { contains: term, mode: 'insensitive' } } },
        { lead: { phone: { contains: term } } },
      ];
    }

    const sortOrder = query.sortOrder === 'asc' ? 'asc' : 'desc';
    let orderBy: Prisma.LeadMeetingOrderByWithRelationInput | Prisma.LeadMeetingOrderByWithRelationInput[];

    if (query.sortBy === 'createdAt' || query.sortBy === 'recent') {
      orderBy = [{ createdAt: 'desc' }];
    } else if (query.sortBy === 'title') {
      orderBy = [{ title: sortOrder }, { startsAt: 'desc' }];
    } else if (query.sortBy === 'status') {
      orderBy = [{ status: sortOrder }, { startsAt: 'desc' }];
    } else {
      // Default startsAt
      orderBy = [{ startsAt: sortOrder }];
    }

    const [items, total] = await Promise.all([
      this.prisma.leadMeeting.findMany({
        where,
        include: {
          lead: {
            select: {
              id: true,
              name: true,
              phone: true,
              email: true,
              city: true,
              status: true,
            },
          },
          organizer: {
            select: { id: true, loginCode: true, displayName: true },
          },
          attendees: {
            include: {
              account: {
                select: { id: true, loginCode: true, displayName: true },
              },
            },
          },
        },
        orderBy,
        skip,
        take: limit,
      }),
      this.prisma.leadMeeting.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }
}
