import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { LeadActivityType, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  CreateActivityNoteDto,
  ListActivitiesDto,
} from './dto/lead-activity.dto.js';

@Injectable()
export class CrmActivitiesService {
  constructor(private readonly prisma: PrismaService) {}

  async createNote(
    leadId: string,
    dto: CreateActivityNoteDto,
    actorAccountId: string,
  ) {
    const lead = await this.prisma.lead.findUnique({
      where: { id: leadId },
      select: { id: true, name: true, deletedAt: true },
    });

    if (!lead || lead.deletedAt !== null) {
      throw new NotFoundException('Active lead not found.');
    }

    if (!dto.note || dto.note.trim().length === 0) {
      throw new BadRequestException('Note text cannot be empty.');
    }

    let actType: LeadActivityType = LeadActivityType.NOTE_ADDED;
    if (dto.type) {
      if (dto.type in LeadActivityType) {
        actType = dto.type as LeadActivityType;
      } else if (dto.type === 'PHONE_CALL') {
        actType = LeadActivityType.CALL_ATTEMPTED;
      } else if (dto.type === 'IN_PERSON_MEETING') {
        actType = LeadActivityType.MEETING_CREATED;
      } else {
        actType = LeadActivityType.NOTE_ADDED;
      }
    }

    const occurredAt = dto.occurredAt ? new Date(dto.occurredAt) : new Date();

    return this.prisma.$transaction(async (tx) => {
      const activity = await tx.leadActivity.create({
        data: {
          leadId,
          type: actType,
          note: dto.note.trim(),
          occurredAt: isNaN(occurredAt.getTime()) ? new Date() : occurredAt,
          metadata: dto.type ? { channel: dto.type } : undefined,
          createdByAccountId: actorAccountId,
        },
        include: {
          createdBy: {
            select: { id: true, loginCode: true, displayName: true },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'LEAD_NOTE_ADDED',
          targetType: 'Lead',
          targetId: leadId,
          outcome: 'SUCCESS',
          summary: `Added note to lead "${lead.name}"`,
          metadata: {
            leadId,
            activityId: activity.id,
          },
        },
      });

      return activity;
    });
  }

  async listActivities(leadId: string, query: ListActivitiesDto) {
    const lead = await this.prisma.lead.findUnique({
      where: { id: leadId },
      select: { id: true },
    });

    if (!lead) {
      throw new NotFoundException('Lead not found.');
    }

    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 25));
    const skip = (page - 1) * limit;

    const where: Prisma.LeadActivityWhereInput = {
      leadId,
      ...(query.type ? { type: query.type } : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.leadActivity.findMany({
        where,
        include: {
          createdBy: {
            select: { id: true, loginCode: true, displayName: true },
          },
        },
        orderBy: { occurredAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.leadActivity.count({ where }),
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
