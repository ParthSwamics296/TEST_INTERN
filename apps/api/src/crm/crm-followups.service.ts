import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  LeadActivityType,
  LeadFollowUpStatus,
  Prisma,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import {
  CreateFollowUpDto,
  ListFollowUpsDto,
  UpdateFollowUpDto,
} from './dto/lead-followup.dto.js';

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

function hasFullFollowUpAccess(user?: AuthenticatedUser): boolean {
  if (!user) return true;
  return (
    user.isSystemAccount ||
    user.roles?.includes('admin') ||
    user.loginCode === 'RCX00000' ||
    Boolean(user.permissions?.includes('leads.followups.manage')) ||
    Boolean(user.permissions?.includes('leads.manage'))
  );
}

@Injectable()
export class CrmFollowUpsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    leadId: string,
    dto: CreateFollowUpDto,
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

    if (!hasFullFollowUpAccess(actorUser)) {
      if (dto.assignedToAccountId && dto.assignedToAccountId !== actorAccountId) {
        throw new ForbiddenException('You can only schedule follow-ups for yourself.');
      }
      dto.assignedToAccountId = actorAccountId;
    }

    if (dto.assignedToAccountId) {
      const assignee = await this.prisma.userAccount.findUnique({
        where: { id: dto.assignedToAccountId },
        select: { id: true, isActive: true },
      });

      if (!assignee || !assignee.isActive) {
        throw new BadRequestException('Assigned account does not exist or is inactive.');
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const followUp = await tx.leadFollowUp.create({
        data: {
          leadId,
          assignedToAccountId: dto.assignedToAccountId ?? null,
          dueAt: dto.dueAt ? new Date(dto.dueAt) : null,
          status: dto.status ?? LeadFollowUpStatus.PENDING,
          note: dto.note ?? null,
          createdByAccountId: actorAccountId,
          updatedByAccountId: actorAccountId,
        },
        include: {
          assignedTo: {
            select: { id: true, loginCode: true, displayName: true },
          },
        },
      });

      await tx.leadActivity.create({
        data: {
          leadId,
          type: LeadActivityType.FOLLOW_UP_CREATED,
          note: dto.note
            ? `Follow-up created: "${dto.note}"`
            : 'Scheduled a follow-up task',
          metadata: {
            followUpId: followUp.id,
            dueAt: followUp.dueAt?.toISOString() ?? null,
            assignedToAccountId: followUp.assignedToAccountId,
          },
          createdByAccountId: actorAccountId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'LEAD_FOLLOWUP_CREATED',
          targetType: 'LeadFollowUp',
          targetId: followUp.id,
          outcome: 'SUCCESS',
          summary: `Created follow-up for lead "${lead.name}"`,
          metadata: {
            leadId,
            dueAt: followUp.dueAt?.toISOString() ?? null,
            assignedToAccountId: followUp.assignedToAccountId,
          },
        },
      });

      return followUp;
    });
  }

  async update(
    id: string,
    dto: UpdateFollowUpDto,
    actor: string | AuthenticatedUser,
  ) {
    const actorAccountId = typeof actor === 'string' ? actor : actor.accountId;
    const actorUser = typeof actor === 'string' ? undefined : actor;
    const isManager = isCrmManager(actorUser);

    const existing = await this.prisma.leadFollowUp.findUnique({
      where: { id },
      include: {
        lead: {
          select: { id: true, name: true },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException('Follow-up task not found.');
    }

    // Guard: Only assignee (or CRM manager) can complete a scheduled follow-up
    if (
      dto.status === LeadFollowUpStatus.COMPLETED &&
      existing.status !== LeadFollowUpStatus.COMPLETED
    ) {
      const isAssignee = existing.assignedToAccountId === actorAccountId;
      if (!isAssignee && !isManager && existing.assignedToAccountId !== null) {
        throw new ForbiddenException(
          'Only the assigned team member can complete this follow-up.',
        );
      }
    }

    // Guard: Only assignee, creator (or CRM manager) can cancel or reschedule
    const dateChanged =
      dto.dueAt !== undefined &&
      ((dto.dueAt === null && existing.dueAt !== null) ||
        (dto.dueAt !== null &&
          new Date(dto.dueAt).getTime() !== existing.dueAt?.getTime()));
    const isCancelling =
      dto.status === LeadFollowUpStatus.CANCELLED &&
      existing.status !== LeadFollowUpStatus.CANCELLED;

    if (isCancelling || dateChanged) {
      const isAssignee = existing.assignedToAccountId === actorAccountId;
      const isCreator = existing.createdByAccountId === actorAccountId;
      if (
        !isAssignee &&
        !isCreator &&
        !isManager &&
        (existing.assignedToAccountId !== null || existing.createdByAccountId !== null)
      ) {
        throw new ForbiddenException(
          'Only the assignee, creator, or a CRM manager can cancel or reschedule this follow-up.',
        );
      }
    }

    if (dto.assignedToAccountId) {
      const assignee = await this.prisma.userAccount.findUnique({
        where: { id: dto.assignedToAccountId },
        select: { id: true, isActive: true },
      });

      if (!assignee || !assignee.isActive) {
        throw new BadRequestException('Assigned account does not exist or is inactive.');
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const statusChanged =
        dto.status !== undefined && dto.status !== existing.status;
      const isNowCompleted =
        dto.status === LeadFollowUpStatus.COMPLETED &&
        existing.status !== LeadFollowUpStatus.COMPLETED;
      const isReopened =
        dto.status !== undefined &&
        dto.status !== LeadFollowUpStatus.COMPLETED &&
        existing.status === LeadFollowUpStatus.COMPLETED;

      const dateChanged =
        dto.dueAt !== undefined &&
        ((dto.dueAt === null && existing.dueAt !== null) ||
          (dto.dueAt !== null &&
            new Date(dto.dueAt).getTime() !== existing.dueAt?.getTime()));

      const updated = await tx.leadFollowUp.update({
        where: { id },
        data: {
          assignedToAccountId:
            dto.assignedToAccountId !== undefined
              ? dto.assignedToAccountId
              : existing.assignedToAccountId,
          dueAt:
            dto.dueAt !== undefined
              ? dto.dueAt
                ? new Date(dto.dueAt)
                : null
              : existing.dueAt,
          status: dto.status !== undefined ? dto.status : existing.status,
          note: dto.note !== undefined ? dto.note : existing.note,
          outcome: dto.outcome !== undefined ? dto.outcome : existing.outcome,
          completedAt: isNowCompleted
            ? new Date()
            : isReopened
              ? null
              : existing.completedAt,
          completedByAccountId: isNowCompleted
            ? actorAccountId
            : isReopened
              ? null
              : existing.completedByAccountId,
          updatedByAccountId: actorAccountId,
        },
        include: {
          assignedTo: {
            select: { id: true, loginCode: true, displayName: true },
          },
          completedBy: {
            select: { id: true, loginCode: true, displayName: true },
          },
        },
      });

      let activityType: LeadActivityType | null = null;
      let activityNote = '';

      if (statusChanged) {
        if (dto.status === LeadFollowUpStatus.COMPLETED) {
          activityType = LeadActivityType.FOLLOW_UP_COMPLETED;
          activityNote = dto.outcome
            ? `Follow-up completed: ${dto.outcome}`
            : 'Follow-up marked as completed';
        } else if (dto.status === LeadFollowUpStatus.CANCELLED) {
          activityType = LeadActivityType.FOLLOW_UP_CANCELLED;
          activityNote = 'Follow-up cancelled';
        }
      } else if (dateChanged) {
        activityType = LeadActivityType.FOLLOW_UP_RESCHEDULED;
        activityNote = updated.dueAt
          ? `Follow-up rescheduled to ${updated.dueAt.toISOString()}`
          : 'Follow-up due date cleared';
      }

      if (activityType) {
        await tx.leadActivity.create({
          data: {
            leadId: existing.leadId,
            type: activityType,
            note: activityNote,
            metadata: {
              followUpId: id,
              status: updated.status,
              outcome: updated.outcome,
            },
            createdByAccountId: actorAccountId,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'LEAD_FOLLOWUP_UPDATED',
          targetType: 'LeadFollowUp',
          targetId: id,
          outcome: 'SUCCESS',
          summary: `Updated follow-up for lead "${existing.lead.name}" (${updated.status})`,
          metadata: {
            leadId: existing.leadId,
            status: updated.status,
            previousStatus: existing.status,
          },
        },
      });

      return updated;
    });
  }

  async listForLead(leadId: string) {
    return this.prisma.leadFollowUp.findMany({
      where: { leadId },
      include: {
        assignedTo: {
          select: { id: true, loginCode: true, displayName: true },
        },
        completedBy: {
          select: { id: true, loginCode: true, displayName: true },
        },
      },
      orderBy: [{ status: 'asc' }, { dueAt: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async listAll(
    query: ListFollowUpsDto,
    actorAccountId?: string,
    actorUser?: AuthenticatedUser,
  ) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 25));
    const skip = (page - 1) * limit;

    const where: Prisma.LeadFollowUpWhereInput = {};

    if (query.leadId) {
      where.leadId = query.leadId;
    }

    if (query.status) {
      where.status = query.status;
    }

    if (!hasFullFollowUpAccess(actorUser)) {
      // Sub-level sales representative: only own assigned follow-ups
      where.assignedToAccountId = actorAccountId ?? null;
    } else {
      if (query.unassigned || query.assignedToAccountId === 'none' || query.assignedToAccountId === 'unassigned') {
        where.assignedToAccountId = null;
      } else if (query.assignedToAccountId === 'my') {
        where.assignedToAccountId = actorAccountId ?? null;
      } else if (query.assignedToAccountId) {
        where.assignedToAccountId = query.assignedToAccountId;
      }
    }

    const timeZone = query.tz?.trim() || 'Asia/Kolkata';
    const now = new Date();

    let startOfDay: Date;
    let endOfDay: Date;
    try {
      const dateParts = new Intl.DateTimeFormat('en-CA', { timeZone }).format(now).split('-');
      const isoMidnight = dateParts.join('-') + 'T00:00:00';
      const tzOffsetStr = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' })
        .format(now)
        .split(' ')
        .pop();
      const offset = tzOffsetStr ? tzOffsetStr.replace('GMT', '') : '+05:30';
      startOfDay = new Date(isoMidnight + (offset || 'Z'));
      endOfDay = new Date(startOfDay.getTime() + 24 * 60 * 60 * 1000 - 1);
    } catch {
      startOfDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0));
      endOfDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999));
    }

    if (query.overdue) {
      where.status = LeadFollowUpStatus.PENDING;
      where.dueAt = { lt: startOfDay };
    } else if (query.dueToday) {
      where.status = LeadFollowUpStatus.PENDING;
      where.dueAt = {
        gte: startOfDay,
        lte: endOfDay,
      };
    } else if (query.upcoming) {
      where.status = LeadFollowUpStatus.PENDING;
      where.dueAt = { gt: endOfDay };
    }

    // Due date range filtering
    if (query.dueFrom || query.dueTo) {
      const toDate = query.dueTo ? new Date(query.dueTo) : undefined;
      if (toDate && query.dueTo && query.dueTo.length <= 10) {
        toDate.setHours(23, 59, 59, 999);
      }
      where.dueAt = {
        ...(typeof where.dueAt === 'object' && where.dueAt !== null ? where.dueAt : {}),
        ...(query.dueFrom ? { gte: new Date(query.dueFrom) } : {}),
        ...(toDate ? { lte: toDate } : {}),
      };
    }

    // Created date range filtering
    if (query.createdFrom || query.createdTo) {
      const toDate = query.createdTo ? new Date(query.createdTo) : undefined;
      if (toDate && query.createdTo && query.createdTo.length <= 10) {
        toDate.setHours(23, 59, 59, 999);
      }
      where.createdAt = {
        ...(query.createdFrom ? { gte: new Date(query.createdFrom) } : {}),
        ...(toDate ? { lte: toDate } : {}),
      };
    }

    if (query.search && query.search.trim()) {
      const term = query.search.trim();
      where.OR = [
        { note: { contains: term, mode: 'insensitive' } },
        { outcome: { contains: term, mode: 'insensitive' } },
        { lead: { name: { contains: term, mode: 'insensitive' } } },
        { lead: { phone: { contains: term } } },
      ];
    }

    const sortOrder = query.sortOrder === 'desc' ? 'desc' : 'asc';
    let orderBy: Prisma.LeadFollowUpOrderByWithRelationInput | Prisma.LeadFollowUpOrderByWithRelationInput[];

    switch (query.sortBy) {
      case 'createdAt':
      case 'recent':
        orderBy = [{ createdAt: sortOrder }];
        break;
      case 'dueAt':
        orderBy = [{ dueAt: { sort: sortOrder, nulls: 'last' } }, { createdAt: 'desc' }];
        break;
      case 'leadName':
      case 'lead':
        orderBy = [{ lead: { name: sortOrder } }, { dueAt: { sort: 'asc', nulls: 'last' } }];
        break;
      case 'assignee':
        orderBy = [{ assignedTo: { displayName: { sort: sortOrder, nulls: 'last' } } }, { dueAt: { sort: 'asc', nulls: 'last' } }];
        break;
      case 'status':
        orderBy = [{ status: sortOrder }, { dueAt: { sort: 'asc', nulls: 'last' } }];
        break;
      case 'note':
        orderBy = [{ note: { sort: sortOrder, nulls: 'last' } }];
        break;
      default:
        orderBy = [{ status: 'asc' }, { dueAt: { sort: 'asc', nulls: 'last' } }, { createdAt: 'desc' }];
        break;
    }

    const [items, total] = await Promise.all([
      this.prisma.leadFollowUp.findMany({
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
          assignedTo: {
            select: { id: true, loginCode: true, displayName: true },
          },
          completedBy: {
            select: { id: true, loginCode: true, displayName: true },
          },
        },
        orderBy,
        skip,
        take: limit,
      }),
      this.prisma.leadFollowUp.count({ where }),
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
