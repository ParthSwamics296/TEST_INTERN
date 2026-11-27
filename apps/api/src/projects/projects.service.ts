import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ClientsService } from '../clients/clients.service.js';
import { ProjectFilesService } from './project-files.service.js';
import {
  CreateProjectDto,
  ProjectContactItemDto,
  ProjectMemberItemDto,
} from './dto/create-project.dto.js';
import { UpdateProjectDto } from './dto/update-project.dto.js';
import { ProjectQueryDto } from './dto/project-query.dto.js';

@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clientsService: ClientsService,
    private readonly projectFilesService: ProjectFilesService,
  ) {}

  async generateNextProjectId(dateInput?: Date | string | null): Promise<string> {
    const targetDate = dateInput ? new Date(dateInput) : new Date();
    const fullYear = isNaN(targetDate.getTime()) ? new Date().getFullYear() : targetDate.getFullYear();
    const yy = String(fullYear).slice(-2); // e.g. "20", "21", "26"
    const prefix = `PRJ-${yy}-`;

    const existingProjects = await this.prisma.project.findMany({
      where: {
        projectId: {
          startsWith: prefix,
        },
      },
      select: {
        projectId: true,
      },
    });

    let maxSn = 0;
    for (const p of existingProjects) {
      const rest = p.projectId.slice(prefix.length);
      const match = rest.match(/^(\d+)/);
      if (match) {
        const num = parseInt(match[1], 10);
        if (!isNaN(num) && num > maxSn) {
          maxSn = num;
        }
      }
    }

    return `PRJ-${yy}-${maxSn + 1}`;
  }

  async create(dto: CreateProjectDto, actorAccountId: string) {
    let projectId = dto.projectId?.trim();
    if (!projectId) {
      projectId = await this.generateNextProjectId(dto.startDate);
    } else {
      const existing = await this.prisma.project.findUnique({
        where: { projectId },
      });
      if (existing) {
        throw new ConflictException(`Project ID "${projectId}" is already in use.`);
      }
    }

    let clientId = dto.clientId;

    // Support inline new client creation if user typed new client info
    if (!clientId && dto.newClientName?.trim()) {
      const createdClient = await this.clientsService.create(
        {
          name: dto.newClientName.trim(),
          type: dto.newClientType || 'Individual',
          phone: dto.newClientPhone?.trim() || undefined,
          city: dto.newClientCity?.trim() || undefined,
          registeredDate: dto.startDate || new Date().toISOString(),
          status: 'Active',
        },
        actorAccountId,
      );
      clientId = createdClient.id;
    }

    const project = await this.prisma.$transaction(async (tx) => {
      const created = await tx.project.create({
        data: {
          projectId,
          name: dto.name.trim(),
          clientId: clientId || null,
          leadId: dto.leadId || null,
          category: dto.category || 'Wedding',
          startDate: dto.startDate ? new Date(dto.startDate) : null,
          endDate: dto.endDate ? new Date(dto.endDate) : null,
          daysCount: dto.daysCount ? String(dto.daysCount).trim() : null,
          location: dto.location ? dto.location.trim() : null,
          status: dto.status || 'Upcoming',
          saleValue: dto.saleValue ? new Prisma.Decimal(dto.saleValue) : new Prisma.Decimal(0),
          description: dto.description || null,
          notes: dto.notes || null,
          createdByAccountId: actorAccountId,
          updatedByAccountId: actorAccountId,
        },
      });

      // Contacts
      if (dto.contacts && dto.contacts.length > 0) {
        for (const c of dto.contacts) {
          let contactId = c.contactId;
          if (!contactId && c.name) {
            const newContact = await tx.contact.create({
              data: {
                name: c.name,
                phone: c.phone || null,
                phoneNormalized: c.phone ? c.phone.replace(/\D/g, '') : null,
                email: c.email || null,
                emailNormalized: c.email ? c.email.toLowerCase().trim() : null,
                createdByAccountId: actorAccountId,
              },
            });
            contactId = newContact.id;
          }

          if (contactId) {
            await tx.projectContact.create({
              data: {
                projectId: created.id,
                contactId,
                role: c.role || 'Site Contact',
                isPrimary: !!c.isPrimary,
              },
            });
          }
        }
      }

      // Crew / Members
      if (dto.members && dto.members.length > 0) {
        for (const m of dto.members) {
          if (m.employeeId) {
            await tx.projectMember.create({
              data: {
                projectId: created.id,
                employeeId: m.employeeId,
                role: m.role || 'Crew',
                notes: m.notes || null,
              },
            });
          }
        }
      }

      await tx.projectActivity.create({
        data: {
          projectId: created.id,
          type: 'PROJECT_CREATED',
          note: `Project created with status "${created.status}" and category "${created.category}"`,
          newStatus: created.status,
          createdByAccountId: actorAccountId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'PROJECT_CREATED',
          targetType: 'Project',
          targetId: created.id,
          outcome: 'SUCCESS',
          summary: `Created project "${created.name}" (${created.projectId})`,
          metadata: {
            projectId: created.projectId,
            name: created.name,
            clientId: created.clientId,
            category: created.category,
            status: created.status,
            saleValue: Number(created.saleValue),
          },
        },
      });

      return created;
    });

    // Zero-duplication: link files from lead if provided
    if (dto.linkLeadFileIds && dto.linkLeadFileIds.length > 0) {
      await this.projectFilesService.linkLeadFiles(
        project.id,
        dto.linkLeadFileIds,
        actorAccountId,
      );
    }

    return this.findOne(project.id);
  }

  async findAll(query: ProjectQueryDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(1000, Math.max(1, Number(query.limit) || 20));
    const skip = (page - 1) * limit;

    const whereBase: Prisma.ProjectWhereInput = {};

    if (query.category && query.category !== 'ALL') {
      whereBase.category = { equals: query.category, mode: 'insensitive' };
    }

    if (query.clientId) {
      whereBase.clientId = query.clientId;
    }

    if (query.location) {
      whereBase.location = { contains: query.location, mode: 'insensitive' };
    }

    if (query.startDateFrom || query.startDateTo) {
      whereBase.startDate = {};
      if (query.startDateFrom) {
        whereBase.startDate.gte = new Date(query.startDateFrom);
      }
      if (query.startDateTo) {
        whereBase.startDate.lte = new Date(query.startDateTo);
      }
    }

    if (query.minSaleValue !== undefined || query.maxSaleValue !== undefined) {
      whereBase.saleValue = {};
      if (query.minSaleValue !== undefined) {
        whereBase.saleValue.gte = query.minSaleValue;
      }
      if (query.maxSaleValue !== undefined) {
        whereBase.saleValue.lte = query.maxSaleValue;
      }
    }

    if (query.search?.trim()) {
      const term = query.search.trim();
      whereBase.OR = [
        { projectId: { contains: term, mode: 'insensitive' } },
        { name: { contains: term, mode: 'insensitive' } },
        { location: { contains: term, mode: 'insensitive' } },
        { client: { name: { contains: term, mode: 'insensitive' } } },
        { client: { clientId: { contains: term, mode: 'insensitive' } } },
        { category: { contains: term, mode: 'insensitive' } },
      ];
    }

    const where: Prisma.ProjectWhereInput = { ...whereBase };

    if (query.archivedOnly) {
      where.deletedAt = { not: null };
    } else if (!query.includeDeleted) {
      where.deletedAt = null;
    }

    if (query.status && query.status !== 'ALL') {
      where.status = { equals: query.status, mode: 'insensitive' };
    }

    let orderBy: Prisma.ProjectOrderByWithRelationInput = { createdAt: 'desc' };
    if (query.sortBy) {
      const order = query.sortOrder === 'asc' ? 'asc' : 'desc';
      orderBy = { [query.sortBy]: order };
    }

    const [
      items,
      total,
      upcomingCount,
      executingCount,
      activeCount,
      closedCount,
      abortedCount,
      archivedCount,
      totalSaleAgg,
    ] =
      await Promise.all([
        this.prisma.project.findMany({
          where,
          skip,
          take: limit,
          orderBy,
          include: {
            client: {
              select: {
                id: true,
                clientId: true,
                name: true,
                phone: true,
                city: true,
                type: true,
              },
            },
            lead: {
              select: {
                id: true,
                name: true,
                status: true,
              },
            },
            contacts: {
              where: { isPrimary: true },
              take: 1,
              include: {
                contact: true,
              },
            },
            _count: {
              select: {
                members: true,
                contacts: true,
                files: true,
              },
            },
          },
        }),
        this.prisma.project.count({ where }),
        this.prisma.project.count({ where: { ...whereBase, deletedAt: null, status: 'Upcoming' } }),
        this.prisma.project.count({ where: { ...whereBase, deletedAt: null, status: 'Executing' } }),
        this.prisma.project.count({ where: { ...whereBase, deletedAt: null, status: 'Active' } }),
        this.prisma.project.count({ where: { ...whereBase, deletedAt: null, status: 'Closed' } }),
        this.prisma.project.count({ where: { ...whereBase, deletedAt: null, status: 'Aborted' } }),
        this.prisma.project.count({ where: { ...whereBase, deletedAt: { not: null } } }),
        this.prisma.project.aggregate({
          where: { ...whereBase, deletedAt: null },
          _sum: { saleValue: true },
        }),
      ]);

    const totalAll = await this.prisma.project.count({ where: { ...whereBase, deletedAt: null } });

    const mappedItems = items.map((p) => ({
      ...p,
      saleValue: Number(p.saleValue),
    }));

    return {
      data: mappedItems,
      items: mappedItems,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
      counts: {
        all: totalAll,
        upcoming: upcomingCount,
        executing: executingCount,
        active: activeCount,
        closed: closedCount,
        aborted: abortedCount,
        inProgress: executingCount,
        completed: closedCount,
        archived: archivedCount,
        totalSaleValue: Number(totalSaleAgg._sum.saleValue || 0),
      },
    };
  }

  async findOne(id: string) {
    const project = await this.prisma.project.findUnique({
      where: { id },
      include: {
        client: {
          include: {
            contacts: {
              include: { contact: true },
            },
          },
        },
        lead: {
          select: {
            id: true,
            name: true,
            phone: true,
            status: true,
            city: true,
          },
        },
        contacts: {
          include: {
            contact: true,
          },
        },
        members: {
          include: {
            employee: {
              select: {
                id: true,
                employeeNumber: true,
                name: true,
                role: true,
                personalNumber: true,
                officialContact: true,
                status: true,
              },
            },
          },
        },
        files: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'desc' },
          include: {
            uploadedBy: {
              select: { id: true, displayName: true, loginCode: true },
            },
            leadFile: {
              select: { id: true, originalName: true, leadId: true },
            },
          },
        },
        activities: {
          orderBy: { occurredAt: 'desc' },
          take: 50,
          include: {
            createdBy: {
              select: { id: true, displayName: true, loginCode: true },
            },
          },
        },
        createdBy: {
          select: { id: true, displayName: true, loginCode: true },
        },
        updatedBy: {
          select: { id: true, displayName: true, loginCode: true },
        },
        _count: {
          select: {
            members: true,
            contacts: true,
            files: true,
          },
        },
      },
    });

    if (!project || project.deletedAt) {
      throw new NotFoundException('Project not found.');
    }

    return {
      ...project,
      saleValue: Number(project.saleValue),
      files: project.files.map((f) => ({
        ...f,
        sizeBytes: Number(f.sizeBytes),
      })),
    };
  }

  async update(id: string, dto: UpdateProjectDto, actorAccountId: string) {
    const project = await this.prisma.project.findUnique({ where: { id } });
    if (!project || project.deletedAt) {
      throw new NotFoundException('Project not found.');
    }

    if (dto.projectId && dto.projectId !== project.projectId) {
      const existing = await this.prisma.project.findUnique({
        where: { projectId: dto.projectId },
      });
      if (existing) {
        throw new ConflictException(`Project ID "${dto.projectId}" is already in use.`);
      }
    }

    await this.prisma.$transaction(async (tx) => {
      const statusChanged = dto.status && dto.status !== project.status;

      await tx.project.update({
        where: { id },
        data: {
          projectId: dto.projectId ? dto.projectId.trim() : undefined,
          name: dto.name ? dto.name.trim() : undefined,
          clientId: dto.clientId !== undefined ? dto.clientId : undefined,
          category: dto.category,
          startDate: dto.startDate ? new Date(dto.startDate) : (dto.startDate !== undefined ? null : undefined),
          endDate: dto.endDate ? new Date(dto.endDate) : (dto.endDate !== undefined ? null : undefined),
          daysCount: dto.daysCount !== undefined ? (dto.daysCount ? dto.daysCount.trim() : null) : undefined,
          location: dto.location !== undefined ? (dto.location ? dto.location.trim() : null) : undefined,
          status: dto.status,
          saleValue: dto.saleValue !== undefined ? new Prisma.Decimal(dto.saleValue || 0) : undefined,
          description: dto.description !== undefined ? (dto.description ? dto.description.trim() : null) : undefined,
          notes: dto.notes !== undefined ? (dto.notes ? dto.notes.trim() : null) : undefined,
          updatedByAccountId: actorAccountId,
        },
      });

      if (statusChanged) {
        await tx.projectActivity.create({
          data: {
            projectId: id,
            type: 'STATUS_CHANGED',
            note: `Status changed from "${project.status}" to "${dto.status}"`,
            previousStatus: project.status,
            newStatus: dto.status,
            createdByAccountId: actorAccountId,
          },
        });
      }

      if (dto.contacts) {
        await tx.projectContact.deleteMany({ where: { projectId: id } });
        for (const c of dto.contacts) {
          let contactId = c.contactId;
          if (!contactId && c.name) {
            const newContact = await tx.contact.create({
              data: {
                name: c.name,
                phone: c.phone || null,
                phoneNormalized: c.phone ? c.phone.replace(/\D/g, '') : null,
                email: c.email || null,
                emailNormalized: c.email ? c.email.toLowerCase().trim() : null,
                createdByAccountId: actorAccountId,
              },
            });
            contactId = newContact.id;
          }

          if (contactId) {
            await tx.projectContact.create({
              data: {
                projectId: id,
                contactId,
                role: c.role || 'Site Contact',
                isPrimary: !!c.isPrimary,
              },
            });
          }
        }
      }

      if (dto.members) {
        await tx.projectMember.deleteMany({ where: { projectId: id } });
        for (const m of dto.members) {
          if (m.employeeId) {
            await tx.projectMember.create({
              data: {
                projectId: id,
                employeeId: m.employeeId,
                role: m.role || 'Crew',
                notes: m.notes || null,
              },
            });
          }
        }
      }

      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'PROJECT_UPDATED',
          targetType: 'Project',
          targetId: id,
          outcome: 'SUCCESS',
          summary: `Updated project "${dto.name || project.name}" (${dto.projectId || project.projectId})`,
          metadata: {
            changes: JSON.parse(JSON.stringify(dto)),
          },
        },
      });
    });

    if (dto.linkLeadFileIds && dto.linkLeadFileIds.length > 0) {
      await this.projectFilesService.linkLeadFiles(
        id,
        dto.linkLeadFileIds,
        actorAccountId,
      );
    }

    return this.findOne(id);
  }

  async remove(id: string, actorAccountId: string) {
    const project = await this.prisma.project.findUnique({ where: { id } });
    if (!project || project.deletedAt) {
      throw new NotFoundException('Project not found.');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.project.update({
        where: { id },
        data: {
          deletedAt: new Date(),
          updatedByAccountId: actorAccountId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'PROJECT_DELETED',
          targetType: 'Project',
          targetId: id,
          outcome: 'SUCCESS',
          summary: `Deleted project "${project.name}" (${project.projectId})`,
        },
      });
    });

    return { success: true, id };
  }

  async restore(id: string, actorAccountId: string) {
    const project = await this.prisma.project.findUnique({ where: { id } });
    if (!project || !project.deletedAt) {
      throw new NotFoundException('Archived project not found.');
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.project.update({
        where: { id },
        data: {
          deletedAt: null,
          updatedByAccountId: actorAccountId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'PROJECT_RESTORED',
          targetType: 'Project',
          targetId: id,
          outcome: 'SUCCESS',
          summary: `Restored project "${project.name}" (${project.projectId})`,
        },
      });

      return { success: true, id };
    });
  }

  async addContact(projectId: string, dto: ProjectContactItemDto, actorAccountId: string) {
    const project = await this.prisma.project.findUnique({ where: { id: projectId } });
    if (!project || project.deletedAt) {
      throw new NotFoundException('Project not found.');
    }

    let contactId = dto.contactId;
    if (!contactId && dto.name) {
      const created = await this.prisma.contact.create({
        data: {
          name: dto.name,
          phone: dto.phone || null,
          phoneNormalized: dto.phone ? dto.phone.replace(/\D/g, '') : null,
          email: dto.email || null,
          emailNormalized: dto.email ? dto.email.toLowerCase().trim() : null,
          createdByAccountId: actorAccountId,
        },
      });
      contactId = created.id;
    }

    if (!contactId) {
      throw new BadRequestException('Contact details or contactId required.');
    }

    if (dto.isPrimary) {
      await this.prisma.projectContact.updateMany({
        where: { projectId },
        data: { isPrimary: false },
      });
    }

    return this.prisma.projectContact.upsert({
      where: {
        projectId_contactId: {
          projectId,
          contactId,
        },
      },
      create: {
        projectId,
        contactId,
        role: dto.role || 'Site Contact',
        isPrimary: !!dto.isPrimary,
      },
      update: {
        role: dto.role || 'Site Contact',
        isPrimary: !!dto.isPrimary,
      },
      include: {
        contact: true,
      },
    });
  }

  async removeContact(projectId: string, contactId: string) {
    await this.prisma.projectContact.deleteMany({
      where: {
        projectId,
        contactId,
      },
    });
    return { success: true };
  }

  async addMember(projectId: string, dto: ProjectMemberItemDto, actorAccountId: string) {
    const project = await this.prisma.project.findUnique({ where: { id: projectId } });
    if (!project || project.deletedAt) {
      throw new NotFoundException('Project not found.');
    }

    const member = await this.prisma.projectMember.upsert({
      where: {
        projectId_employeeId: {
          projectId,
          employeeId: dto.employeeId,
        },
      },
      create: {
        projectId,
        employeeId: dto.employeeId,
        role: dto.role || 'Crew',
        notes: dto.notes || null,
      },
      update: {
        role: dto.role || 'Crew',
        notes: dto.notes || null,
      },
      include: {
        employee: true,
      },
    });

    await this.prisma.projectActivity.create({
      data: {
        projectId,
        type: 'MEMBER_ADDED',
        note: `Assigned member "${member.employee.name}" as ${member.role}`,
        createdByAccountId: actorAccountId,
      },
    });

    return member;
  }

  async removeMember(projectId: string, employeeId: string) {
    await this.prisma.projectMember.deleteMany({
      where: {
        projectId,
        employeeId,
      },
    });
    return { success: true };
  }

  /**
   * Convert a CRM Lead directly into a Project!
   * Automatically references all files from lead with ZERO extra storage duplication.
   */
  async convertLeadToProject(
    leadId: string,
    dto: Partial<CreateProjectDto>,
    actorAccountId: string,
  ) {
    const lead = await this.prisma.lead.findUnique({
      where: { id: leadId },
      include: {
        contacts: {
          include: { contact: true },
        },
        files: {
          where: { deletedAt: null },
        },
      },
    });

    if (!lead || lead.deletedAt) {
      throw new NotFoundException('Lead not found.');
    }

    // Determine or create Client
    let clientId = dto.clientId;
    if (!clientId) {
      // Find or create Client by lead name
      let client = await this.prisma.client.findFirst({
        where: {
          name: { equals: lead.name, mode: 'insensitive' },
          deletedAt: null,
        },
      });

      if (!client) {
        client = await this.clientsService.create(
          {
            name: lead.name,
            phone: lead.phone || undefined,
            email: lead.email || undefined,
            city: lead.city || undefined,
            address: lead.address || undefined,
            type: 'Individual',
            registeredDate: lead.createdAt.toISOString(),
            status: 'Active',
          },
          actorAccountId,
        );
      }
      clientId = client.id;
    }

    // Prepare contacts from lead if not explicitly passed
    const contactsToLink = dto.contacts && dto.contacts.length > 0
      ? dto.contacts
      : lead.contacts.map((c) => ({
          contactId: c.contactId,
          role: 'Client Contact',
          isPrimary: c.isPrimary,
        }));

    // Lead file IDs for zero-duplication linking
    const leadFileIds = lead.files.map((f) => f.id);

    const createdProject = await this.create(
      {
        projectId: dto.projectId,
        name: dto.name || lead.name,
        clientId,
        leadId,
        category: dto.category || (lead.eventType as string) || 'Wedding',
        startDate: dto.startDate || (lead.eventDate ? lead.eventDate.toISOString() : undefined),
        endDate: dto.endDate,
        daysCount: dto.daysCount || (lead.eventDurationDays ? String(lead.eventDurationDays) : undefined),
        location: dto.location || (lead.buildingLocation || lead.city || undefined),
        status: dto.status || 'Upcoming',
        saleValue: dto.saleValue !== undefined ? dto.saleValue : (Number(lead.budgetMax || lead.budgetMin) || 0),
        description: dto.description || lead.summaryNote || undefined,
        contacts: contactsToLink,
        linkLeadFileIds: leadFileIds,
      },
      actorAccountId,
    );

    // Update Lead status to WON
    await this.prisma.lead.update({
      where: { id: leadId },
      data: {
        status: 'WON',
        updatedByAccountId: actorAccountId,
      },
    });

    return createdProject;
  }
}
