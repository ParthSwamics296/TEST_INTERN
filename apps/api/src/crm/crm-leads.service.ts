import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  LeadActivityType,
  LeadContactRole,
  LeadStatus,
  Prisma,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { CreateLeadDto, ListLeadsDto, UpdateLeadDto } from './dto/lead.dto.js';

function hasFullLeadAccess(user?: AuthenticatedUser): boolean {
  if (!user) return true;
  return (
    user.isSystemAccount ||
    user.roles?.includes('admin') ||
    user.loginCode === 'RCX00000' ||
    Boolean(user.permissions?.includes('leads.read')) ||
    Boolean(user.permissions?.includes('leads.manage'))
  );
}

function normalizePhone(phone?: string | null): string | null {
  if (!phone) return null;
  return phone.replace(/[^0-9+]/g, '');
}

function normalizeEmail(email?: string | null): string | null {
  if (!email) return null;
  return email.trim().toLowerCase();
}

@Injectable()
export class CrmLeadsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateLeadDto, actorAccountId: string) {
    let sourceId = dto.sourceId ?? null;
    if (sourceId) {
      const source = await this.prisma.leadSource.findUnique({
        where: { id: sourceId },
        select: { id: true, deletedAt: true },
      });

      if (!source || source.deletedAt !== null) {
        throw new BadRequestException('Lead source not found or archived.');
      }
    } else if (dto.sourceName && dto.sourceName.trim()) {
      const sName = dto.sourceName.trim();
      let src = await this.prisma.leadSource.findFirst({
        where: { name: { equals: sName, mode: 'insensitive' }, deletedAt: null },
        select: { id: true },
      });
      if (!src) {
        const slug = sName.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').slice(0, 40);
        const code = `${slug}-${Date.now().toString(36)}`;
        src = await this.prisma.leadSource.create({
          data: {
            code,
            name: sName,
            type: 'INBOUND',
            platform: 'WEBSITE',
            status: 'ACTIVE',
            createdByAccountId: actorAccountId,
            updatedByAccountId: actorAccountId,
          },
          select: { id: true },
        });
      }
      sourceId = src.id;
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
      const lead = await tx.lead.create({
        data: {
          sourceId: dto.sourceId ?? null,
          status: dto.status ?? LeadStatus.NEW,
          name: dto.name,
          phone: dto.phone ?? null,
          email: dto.email ?? null,
          city: dto.city ?? null,
          state: dto.state ?? null,
          address: dto.address ?? null,
          eventType: dto.eventType ?? null,
          eventTiming: dto.eventTiming ?? null,
          eventDate: dto.eventDate ? new Date(dto.eventDate) : null,
          eventDurationDays: dto.eventDurationDays ?? null,
          budgetMin: dto.budgetMin ? new Prisma.Decimal(dto.budgetMin) : null,
          budgetMax: dto.budgetMax ? new Prisma.Decimal(dto.budgetMax) : null,
          buildingSize: dto.buildingSize ?? null,
          buildingLocation: dto.buildingLocation ?? null,
          area: dto.area ? new Prisma.Decimal(dto.area) : null,
          areaUnit: dto.areaUnit ?? null,
          summaryNote: dto.summaryNote ?? null,
          installationType: dto.installationType ?? null,
          lightingTypes: dto.lightingTypes ?? [],
          createdByAccountId: actorAccountId,
          updatedByAccountId: actorAccountId,
        },
      });

      // 1. Create primary contact
      const contact = await tx.contact.create({
        data: {
          name: dto.name,
          phone: dto.phone ?? null,
          phoneNormalized: normalizePhone(dto.phone),
          email: dto.email ?? null,
          emailNormalized: normalizeEmail(dto.email),
          city: dto.city ?? null,
          state: dto.state ?? null,
          address: dto.address ?? null,
          createdByAccountId: actorAccountId,
          updatedByAccountId: actorAccountId,
        },
      });

      await tx.leadContact.create({
        data: {
          leadId: lead.id,
          contactId: contact.id,
          role: LeadContactRole.PRIMARY,
          isPrimary: true,
          createdByAccountId: actorAccountId,
        },
      });

      // 2. Initialize management record
      await tx.leadManagement.create({
        data: {
          leadId: lead.id,
          assignedToAccountId: dto.assignedToAccountId ?? null,
          createdByAccountId: actorAccountId,
          updatedByAccountId: actorAccountId,
        },
      });

      // 3. Preserve original submission if provided
      if (dto.provider || dto.rawPayload) {
        await tx.leadSubmission.create({
          data: {
            leadId: lead.id,
            sourceId: dto.sourceId ?? null,
            provider: dto.provider || 'MANUAL',
            externalLeadId: dto.externalLeadId ?? null,
            rawPayload: (dto.rawPayload as Prisma.InputJsonValue) || {
              name: dto.name,
              phone: dto.phone,
              email: dto.email,
              city: dto.city,
            },
            submittedName: dto.name,
            submittedPhone: dto.phone ?? null,
            submittedEmail: dto.email ?? null,
            receivedByAccountId: actorAccountId,
          },
        });
      }

      // 4. Record lead activity
      await tx.leadActivity.create({
        data: {
          leadId: lead.id,
          type: LeadActivityType.LEAD_CREATED,
          note: `Lead created with status ${lead.status}`,
          newStatus: lead.status,
          metadata: {
            sourceId: lead.sourceId,
            status: lead.status,
            city: lead.city,
            eventType: lead.eventType,
          },
          createdByAccountId: actorAccountId,
        },
      });

      // 5. Record system audit log
      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'LEAD_CREATED',
          targetType: 'Lead',
          targetId: lead.id,
          outcome: 'SUCCESS',
          summary: `Created lead "${lead.name}" (${lead.status})`,
          metadata: {
            leadId: lead.id,
            status: lead.status,
            sourceId: lead.sourceId,
          },
        },
      });

      return lead;
    });
  }

  async update(id: string, dto: UpdateLeadDto, actorAccountId: string) {
    const existing = await this.prisma.lead.findUnique({
      where: { id },
    });

    if (!existing || existing.deletedAt !== null) {
      throw new NotFoundException('Active lead not found.');
    }

    if (dto.sourceId) {
      const source = await this.prisma.leadSource.findUnique({
        where: { id: dto.sourceId },
        select: { id: true, deletedAt: true },
      });

      if (!source || source.deletedAt !== null) {
        throw new BadRequestException('Lead source not found or archived.');
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const statusChanged =
        dto.status !== undefined && dto.status !== existing.status;

      const updated = await tx.lead.update({
        where: { id },
        data: {
          sourceId: dto.sourceId !== undefined ? (dto.sourceId || null) : existing.sourceId,
          status: dto.status !== undefined ? dto.status : existing.status,
          name: dto.name !== undefined ? (dto.name ? dto.name.trim() : existing.name) : existing.name,
          phone: dto.phone !== undefined ? (dto.phone ? dto.phone.trim() : null) : existing.phone,
          email: dto.email !== undefined ? (dto.email ? dto.email.trim() : null) : existing.email,
          city: dto.city !== undefined ? (dto.city ? dto.city.trim() : null) : existing.city,
          state: dto.state !== undefined ? (dto.state ? dto.state.trim() : null) : existing.state,
          address: dto.address !== undefined ? (dto.address ? dto.address.trim() : null) : existing.address,
          eventType: dto.eventType !== undefined ? (dto.eventType ? dto.eventType.trim() : null) : existing.eventType,
          eventTiming: dto.eventTiming !== undefined ? (dto.eventTiming ? dto.eventTiming.trim() : null) : existing.eventTiming,
          eventDate:
            dto.eventDate !== undefined
              ? dto.eventDate
                ? new Date(dto.eventDate)
                : null
              : existing.eventDate,
          eventDurationDays:
            dto.eventDurationDays !== undefined
              ? dto.eventDurationDays
                ? Number(dto.eventDurationDays)
                : null
              : existing.eventDurationDays,
          budgetMin:
            dto.budgetMin !== undefined
              ? dto.budgetMin
                ? new Prisma.Decimal(dto.budgetMin)
                : null
              : existing.budgetMin,
          budgetMax:
            dto.budgetMax !== undefined
              ? dto.budgetMax
                ? new Prisma.Decimal(dto.budgetMax)
                : null
              : existing.budgetMax,
          buildingSize:
            dto.buildingSize !== undefined
              ? (dto.buildingSize ? dto.buildingSize.trim() : null)
              : existing.buildingSize,
          buildingLocation:
            dto.buildingLocation !== undefined
              ? (dto.buildingLocation ? dto.buildingLocation.trim() : null)
              : existing.buildingLocation,
          area:
            dto.area !== undefined
              ? dto.area
                ? new Prisma.Decimal(dto.area)
                : null
              : existing.area,
          areaUnit: dto.areaUnit !== undefined ? (dto.areaUnit ? dto.areaUnit.trim() : null) : existing.areaUnit,
          summaryNote:
            dto.summaryNote !== undefined ? (dto.summaryNote ? dto.summaryNote.trim() : null) : existing.summaryNote,
          installationType:
            dto.installationType !== undefined
              ? (dto.installationType ? dto.installationType.trim() : null)
              : existing.installationType,
          lightingTypes:
            dto.lightingTypes !== undefined
              ? dto.lightingTypes
              : existing.lightingTypes,
          profileSentAt:
            dto.profileSentAt !== undefined
              ? dto.profileSentAt
                ? new Date(dto.profileSentAt)
                : null
              : existing.profileSentAt,
          siteVisitAt:
            dto.siteVisitAt !== undefined
              ? dto.siteVisitAt
                ? new Date(dto.siteVisitAt)
                : null
              : existing.siteVisitAt,
          siteVisitByAccountId:
            dto.siteVisitByAccountId !== undefined
              ? (dto.siteVisitByAccountId || null)
              : existing.siteVisitByAccountId,
          updatedByAccountId: actorAccountId,
        },
      });

      if (statusChanged) {
        await tx.leadActivity.create({
          data: {
            leadId: id,
            type: LeadActivityType.STATUS_CHANGED,
            note: `Status changed from ${existing.status} to ${updated.status}`,
            previousStatus: existing.status,
            newStatus: updated.status,
            createdByAccountId: actorAccountId,
          },
        });
      } else {
        await tx.leadActivity.create({
          data: {
            leadId: id,
            type: LeadActivityType.DETAILS_UPDATED,
            note: 'Lead details updated',
            createdByAccountId: actorAccountId,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'LEAD_UPDATED',
          targetType: 'Lead',
          targetId: id,
          outcome: 'SUCCESS',
          summary: `Updated lead "${updated.name}" (${updated.status})`,
          metadata: {
            leadId: id,
            previousStatus: existing.status,
            newStatus: updated.status,
          },
        },
      });

      return updated;
    });
  }

  async archive(id: string, actorAccountId: string) {
    const existing = await this.prisma.lead.findUnique({
      where: { id },
    });

    if (!existing || existing.deletedAt !== null) {
      throw new NotFoundException('Active lead not found.');
    }

    return this.prisma.$transaction(async (tx) => {
      const archived = await tx.lead.update({
        where: { id },
        data: {
          deletedAt: new Date(),
          deletedByAccountId: actorAccountId,
        },
      });

      await tx.leadActivity.create({
        data: {
          leadId: id,
          type: LeadActivityType.OTHER,
          note: 'Lead was archived',
          createdByAccountId: actorAccountId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'LEAD_ARCHIVED',
          targetType: 'Lead',
          targetId: id,
          outcome: 'SUCCESS',
          summary: `Archived lead "${existing.name}"`,
          metadata: { leadId: id },
        },
      });

      return archived;
    });
  }

  async restore(id: string, actorAccountId: string) {
    const existing = await this.prisma.lead.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException('Lead not found.');
    }

    if (existing.deletedAt === null) {
      throw new BadRequestException('Lead is not archived.');
    }

    return this.prisma.$transaction(async (tx) => {
      const restored = await tx.lead.update({
        where: { id },
        data: {
          deletedAt: null,
          deletedByAccountId: null,
          updatedByAccountId: actorAccountId,
        },
      });

      await tx.leadActivity.create({
        data: {
          leadId: id,
          type: LeadActivityType.OTHER,
          note: 'Lead was restored from archive',
          createdByAccountId: actorAccountId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'LEAD_RESTORED',
          targetType: 'Lead',
          targetId: id,
          outcome: 'SUCCESS',
          summary: `Restored lead "${restored.name}"`,
          metadata: { leadId: id },
        },
      });

      return restored;
    });
  }

  async findOne(id: string, actorUser?: AuthenticatedUser) {
    const lead = await this.prisma.lead.findUnique({
      where: { id },
      include: {
        source: true,
        management: {
          include: {
            assignedTo: {
              select: { id: true, loginCode: true, displayName: true },
            },
          },
        },
        contacts: {
          include: {
            contact: true,
          },
          orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
        },
        submissions: {
          orderBy: { receivedAt: 'desc' },
        },
        activities: {
          include: {
            createdBy: {
              select: { id: true, loginCode: true, displayName: true },
            },
          },
          orderBy: { occurredAt: 'desc' },
          take: 20,
        },
        followUps: {
          include: {
            assignedTo: {
              select: { id: true, loginCode: true, displayName: true },
            },
          },
          orderBy: [{ status: 'asc' }, { dueAt: 'asc' }],
        },
        meetings: {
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
          orderBy: { startsAt: 'desc' },
        },
        files: {
          where: { deletedAt: null },
          include: {
            uploadedBy: {
              select: { id: true, loginCode: true, displayName: true },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!lead) {
      throw new NotFoundException('Lead not found.');
    }

    if (!hasFullLeadAccess(actorUser)) {
      const assignedTo = lead.management?.assignedToAccountId ?? null;
      if (assignedTo !== null && assignedTo !== actorUser?.accountId) {
        throw new ForbiddenException('You do not have access to view this lead.');
      }
    }

    // Format BigInt in files to number
    return {
      ...lead,
      files: lead.files.map((f) => ({
        ...f,
        sizeBytes: Number(f.sizeBytes),
      })),
    };
  }

  async list(query: ListLeadsDto, actorUser?: AuthenticatedUser) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 25));
    const skip = (page - 1) * limit;

    const andConditions: Prisma.LeadWhereInput[] = [];

    // Sub-level scoping: user can only see their own assigned leads + unassigned leads pool
    if (!hasFullLeadAccess(actorUser)) {
      const actorAccountId = actorUser?.accountId;
      andConditions.push({
        OR: [
          { management: { assignedToAccountId: actorAccountId } },
          { management: { assignedToAccountId: null } },
          { management: null },
        ],
      });
    }

    if (query.archivedOnly || (query.status as string) === 'ARCHIVED') {
      andConditions.push({ deletedAt: { not: null } });
    } else if (!query.includeDeleted) {
      andConditions.push({ deletedAt: null });
    }

    if (query.sourceId === 'none' || query.unassignedSource) {
      andConditions.push({ sourceId: null });
    } else if (query.sourceId && query.sourceId !== 'all') {
      andConditions.push({ sourceId: query.sourceId });
    }

    if (query.status && (query.status as string) !== 'ARCHIVED') {
      andConditions.push({ status: query.status });
    }

    if (query.city && query.city.trim()) {
      andConditions.push({ city: { contains: query.city.trim(), mode: 'insensitive' } });
    }

    if (query.state && query.state.trim()) {
      andConditions.push({ state: { contains: query.state.trim(), mode: 'insensitive' } });
    }

    if (query.eventType && query.eventType.trim()) {
      andConditions.push({ eventType: { contains: query.eventType.trim(), mode: 'insensitive' } });
    }

    if (query.installationType && query.installationType.trim()) {
      andConditions.push({ installationType: { equals: query.installationType.trim(), mode: 'insensitive' } });
    }

    if (query.unassigned) {
      andConditions.push({ management: { assignedToAccountId: null } });
    } else if (query.assignedToAccountId) {
      andConditions.push({ management: { assignedToAccountId: query.assignedToAccountId } });
    }

    // Budget range filtering
    if (query.budgetMin !== undefined && query.budgetMax !== undefined) {
      andConditions.push({
        OR: [
          { budgetMax: { gte: new Prisma.Decimal(query.budgetMin) } },
          { budgetMin: { gte: new Prisma.Decimal(query.budgetMin) } },
        ],
      });
      andConditions.push({
        OR: [
          { budgetMin: { lte: new Prisma.Decimal(query.budgetMax) } },
          { budgetMax: { lte: new Prisma.Decimal(query.budgetMax) } },
        ],
      });
    } else if (query.budgetMin !== undefined) {
      andConditions.push({
        OR: [
          { budgetMax: { gte: new Prisma.Decimal(query.budgetMin) } },
          { budgetMin: { gte: new Prisma.Decimal(query.budgetMin) } },
        ],
      });
    } else if (query.budgetMax !== undefined) {
      andConditions.push({
        OR: [
          { budgetMin: { lte: new Prisma.Decimal(query.budgetMax) } },
          { budgetMax: { lte: new Prisma.Decimal(query.budgetMax) } },
        ],
      });
    }

    // Created date range filtering (recent / history)
    if (query.createdFrom || query.createdTo) {
      const createdAtCond: Prisma.DateTimeFilter = {};
      if (query.createdFrom) {
        createdAtCond.gte = new Date(query.createdFrom);
      }
      if (query.createdTo) {
        const toDate = new Date(query.createdTo);
        if (query.createdTo.length <= 10) {
          toDate.setHours(23, 59, 59, 999);
        }
        createdAtCond.lte = toDate;
      }
      andConditions.push({ createdAt: createdAtCond });
    }

    // Event date range filtering
    if (query.eventDateFrom || query.eventDateTo) {
      const eventDateCond: Prisma.DateTimeNullableFilter = {};
      if (query.eventDateFrom) {
        eventDateCond.gte = new Date(query.eventDateFrom);
      }
      if (query.eventDateTo) {
        const toDate = new Date(query.eventDateTo);
        if (query.eventDateTo.length <= 10) {
          toDate.setHours(23, 59, 59, 999);
        }
        eventDateCond.lte = toDate;
      }
      andConditions.push({ eventDate: eventDateCond });
    }

    // Follow-up status filter
    if (query.hasFollowUp === true) {
      andConditions.push({ followUps: { some: { status: 'PENDING' } } });
    } else if (query.hasFollowUp === false) {
      andConditions.push({ followUps: { none: { status: 'PENDING' } } });
    }

    // Meeting status filter
    if (query.hasMeeting === true) {
      andConditions.push({ meetings: { some: { status: 'SCHEDULED' } } });
    } else if (query.hasMeeting === false) {
      andConditions.push({ meetings: { none: { status: 'SCHEDULED' } } });
    }

    // Text search
    if (query.search && query.search.trim()) {
      const term = query.search.trim();
      const phoneNorm = normalizePhone(term);
      andConditions.push({
        OR: [
          { name: { contains: term, mode: 'insensitive' } },
          { phone: { contains: term } },
          { email: { contains: term, mode: 'insensitive' } },
          { city: { contains: term, mode: 'insensitive' } },
          { state: { contains: term, mode: 'insensitive' } },
          { summaryNote: { contains: term, mode: 'insensitive' } },
          { eventType: { contains: term, mode: 'insensitive' } },
          {
            contacts: {
              some: {
                contact: {
                  OR: [
                    { name: { contains: term, mode: 'insensitive' } },
                    { phoneNormalized: { contains: phoneNorm || term } },
                    { emailNormalized: { contains: term.toLowerCase() } },
                  ],
                },
              },
            },
          },
        ],
      });
    }

    const where: Prisma.LeadWhereInput = andConditions.length > 0 ? { AND: andConditions } : {};

    // Sorting - default to createdAt: 'desc' (recent/newest leads on top)
    const sortField = query.sortBy || 'createdAt';
    const sortOrder = query.sortOrder === 'asc' ? 'asc' : 'desc';

    let orderBy: Prisma.LeadOrderByWithRelationInput | Prisma.LeadOrderByWithRelationInput[];

    switch (sortField) {
      case 'budget':
      case 'budgetMax':
        orderBy = [
          { budgetMax: { sort: sortOrder, nulls: 'last' } },
          { createdAt: 'desc' },
        ];
        break;
      case 'budgetMin':
        orderBy = [
          { budgetMin: { sort: sortOrder, nulls: 'last' } },
          { createdAt: 'desc' },
        ];
        break;
      case 'eventDate':
        orderBy = [
          { eventDate: { sort: sortOrder, nulls: 'last' } },
          { createdAt: 'desc' },
        ];
        break;
      case 'name':
        orderBy = [
          { name: sortOrder },
          { createdAt: 'desc' },
        ];
        break;
      case 'city':
        orderBy = [
          { city: { sort: sortOrder, nulls: 'last' } },
          { createdAt: 'desc' },
        ];
        break;
      case 'status':
        orderBy = [
          { status: sortOrder },
          { createdAt: 'desc' },
        ];
        break;
      case 'updatedAt':
        orderBy = [
          { updatedAt: sortOrder },
          { createdAt: 'desc' },
        ];
        break;
      case 'createdAt':
      default:
        // Default: newest leads on top (recent)
        orderBy = { createdAt: sortOrder };
        break;
    }

    const [items, total] = await Promise.all([
      this.prisma.lead.findMany({
        where,
        include: {
          source: {
            select: { id: true, name: true, code: true, type: true },
          },
          management: {
            include: {
              assignedTo: {
                select: { id: true, loginCode: true, displayName: true },
              },
            },
          },
          contacts: {
            where: { isPrimary: true },
            include: {
              contact: true,
            },
            take: 1,
          },
          _count: {
            select: {
              followUps: { where: { status: 'PENDING' } },
              meetings: { where: { status: 'SCHEDULED' } },
              files: { where: { deletedAt: null } },
            },
          },
        },
        orderBy,
        skip,
        take: limit,
      }),
      this.prisma.lead.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async listAssignees() {
    const accounts = await this.prisma.userAccount.findMany({
      where: { isActive: true },
      select: {
        id: true,
        loginCode: true,
        displayName: true,
      },
      orderBy: { loginCode: 'asc' },
    });

    return {
      items: accounts,
      data: accounts,
      total: accounts.length,
    };
  }
}

