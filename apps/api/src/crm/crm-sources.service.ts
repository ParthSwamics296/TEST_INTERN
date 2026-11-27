import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  CreateLeadSourceDto,
  ListLeadSourcesDto,
  UpdateLeadSourceDto,
} from './dto/lead-source.dto.js';

@Injectable()
export class CrmSourcesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateLeadSourceDto, actorAccountId: string) {
    const existing = await this.prisma.leadSource.findUnique({
      where: { code: dto.code },
    });

    if (existing) {
      throw new ConflictException(`Lead source code "${dto.code}" is already in use.`);
    }

    if (dto.externalId) {
      const existingExternal = await this.prisma.leadSource.findUnique({
        where: {
          platform_externalId: {
            platform: dto.platform,
            externalId: dto.externalId,
          },
        },
      });

      if (existingExternal) {
        throw new ConflictException(
          `Lead source with platform ${dto.platform} and external ID ${dto.externalId} already exists.`,
        );
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const created = await tx.leadSource.create({
        data: {
          code: dto.code,
          name: dto.name,
          type: dto.type,
          platform: dto.platform,
          externalId: dto.externalId,
          description: dto.description,
          status: dto.status,
          startsAt: dto.startsAt ? new Date(dto.startsAt) : undefined,
          endsAt: dto.endsAt ? new Date(dto.endsAt) : undefined,
          createdByAccountId: actorAccountId,
          updatedByAccountId: actorAccountId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'LEAD_SOURCE_CREATED',
          targetType: 'LeadSource',
          targetId: created.id,
          outcome: 'SUCCESS',
          summary: `Created lead source "${created.name}" (${created.code})`,
          metadata: { code: created.code, type: created.type, platform: created.platform },
        },
      });

      return created;
    });
  }

  async update(id: string, dto: UpdateLeadSourceDto, actorAccountId: string) {
    const source = await this.prisma.leadSource.findUnique({ where: { id } });

    if (!source || source.deletedAt !== null) {
      throw new NotFoundException('Lead source not found.');
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.leadSource.update({
        where: { id },
        data: {
          name: dto.name,
          type: dto.type,
          platform: dto.platform,
          externalId: dto.externalId !== undefined ? (dto.externalId ? dto.externalId.trim() : null) : undefined,
          description: dto.description !== undefined ? (dto.description ? dto.description.trim() : null) : undefined,
          status: dto.status,
          startsAt: dto.startsAt ? new Date(dto.startsAt) : (dto.startsAt !== undefined ? null : undefined),
          endsAt: dto.endsAt ? new Date(dto.endsAt) : (dto.endsAt !== undefined ? null : undefined),
          updatedByAccountId: actorAccountId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'LEAD_SOURCE_UPDATED',
          targetType: 'LeadSource',
          targetId: id,
          outcome: 'SUCCESS',
          summary: `Updated lead source "${updated.name}" (${updated.code})`,
          metadata: { status: updated.status },
        },
      });

      return updated;
    });
  }

  async list(query: ListLeadSourcesDto) {
    const { search, type, platform, status, archivedOnly, includeDeleted, page = 1, limit = 25 } = query;

    const whereBase: Prisma.LeadSourceWhereInput = {
      type,
      platform,
    };

    if (search) {
      whereBase.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { code: { contains: search, mode: 'insensitive' } },
      ];
    }

    const where: Prisma.LeadSourceWhereInput = { ...whereBase };

    if (archivedOnly || status === 'ARCHIVED') {
      where.deletedAt = { not: null };
    } else {
      if (status) {
        where.status = status;
      }
      if (!includeDeleted) {
        where.deletedAt = null;
      }
    }

    const [items, total, activeCount, pausedCount, archivedCount] = await this.prisma.$transaction([
      this.prisma.leadSource.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          _count: {
            select: { leads: true },
          },
        },
      }),
      this.prisma.leadSource.count({ where }),
      this.prisma.leadSource.count({ where: { ...whereBase, deletedAt: null, status: 'ACTIVE' } }),
      this.prisma.leadSource.count({ where: { ...whereBase, deletedAt: null, status: 'PAUSED' } }),
      this.prisma.leadSource.count({ where: { ...whereBase, deletedAt: { not: null } } }),
    ]);

    const mapped = items.map((item) => ({
      ...item,
      leadCount: item._count.leads,
    }));

    return {
      items: mapped,
      data: mapped,
      total,
      counts: {
        total: activeCount + pausedCount,
        active: activeCount,
        paused: pausedCount,
        archived: archivedCount,
      },
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async findOne(id: string) {
    const source = await this.prisma.leadSource.findUnique({
      where: { id },
      include: {
        _count: {
          select: { leads: true, submissions: true },
        },
      },
    });

    if (!source || source.deletedAt !== null) {
      throw new NotFoundException('Lead source not found.');
    }

    return {
      ...source,
      leadCount: source._count.leads,
      submissionCount: source._count.submissions,
    };
  }

  async archive(id: string, actorAccountId: string) {
    const source = await this.prisma.leadSource.findUnique({
      where: { id },
      include: {
        _count: { select: { leads: true } },
      },
    });

    if (!source || source.deletedAt !== null) {
      throw new NotFoundException('Lead source not found.');
    }

    return this.prisma.$transaction(async (tx) => {
      const archived = await tx.leadSource.update({
        where: { id },
        data: {
          status: 'ARCHIVED',
          deletedAt: new Date(),
          deletedByAccountId: actorAccountId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'LEAD_SOURCE_ARCHIVED',
          targetType: 'LeadSource',
          targetId: id,
          outcome: 'SUCCESS',
          summary: `Archived lead source "${source.name}" (${source.code})`,
          metadata: { associatedLeads: source._count.leads },
        },
      });

      return archived;
    });
  }

  async restore(id: string, actorAccountId: string) {
    const source = await this.prisma.leadSource.findUnique({
      where: { id },
    });

    if (!source || source.deletedAt === null) {
      throw new NotFoundException('Archived lead source not found.');
    }

    return this.prisma.$transaction(async (tx) => {
      const restored = await tx.leadSource.update({
        where: { id },
        data: {
          status: 'ACTIVE',
          deletedAt: null,
          deletedByAccountId: null,
          updatedByAccountId: actorAccountId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'LEAD_SOURCE_RESTORED',
          targetType: 'LeadSource',
          targetId: id,
          outcome: 'SUCCESS',
          summary: `Restored lead source "${source.name}" (${source.code})`,
        },
      });

      return restored;
    });
  }
}
