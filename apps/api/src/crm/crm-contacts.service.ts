import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  CreateContactDto,
  LinkEntityDto,
  LinkLeadContactDto,
  ListContactsQueryDto,
  UnlinkEntityDto,
  UpdateContactDto,
  UpdateLeadContactDto,
} from './dto/lead-contact.dto.js';
import { LeadContactRole } from '../generated/prisma/client.js';

function normalizePhone(phone?: string | null): string | null {
  if (!phone) return null;
  return phone.replace(/[^0-9+]/g, '');
}

function normalizeEmail(email?: string | null): string | null {
  if (!email) return null;
  return email.trim().toLowerCase();
}

@Injectable()
export class CrmContactsService {
  constructor(private readonly prisma: PrismaService) {}

  async createContact(dto: CreateContactDto, actorAccountId: string) {
    return this.prisma.$transaction(async (tx) => {
      const contact = await tx.contact.create({
        data: {
          name: dto.name,
          phone: dto.phone,
          phoneNormalized: normalizePhone(dto.phone),
          email: dto.email,
          emailNormalized: normalizeEmail(dto.email),
          city: dto.city,
          state: dto.state,
          address: dto.address,
          createdByAccountId: actorAccountId,
          updatedByAccountId: actorAccountId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'CONTACT_CREATED',
          targetType: 'Contact',
          targetId: contact.id,
          outcome: 'SUCCESS',
          summary: `Created contact "${contact.name}"`,
        },
      });

      return contact;
    });
  }

  async updateContact(id: string, dto: UpdateContactDto, actorAccountId: string) {
    const existing = await this.prisma.contact.findUnique({ where: { id } });
    if (!existing || existing.deletedAt !== null) {
      throw new NotFoundException('Contact not found.');
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.contact.update({
        where: { id },
        data: {
          name: dto.name,
          phone: dto.phone,
          phoneNormalized: dto.phone !== undefined ? normalizePhone(dto.phone) : undefined,
          email: dto.email,
          emailNormalized: dto.email !== undefined ? normalizeEmail(dto.email) : undefined,
          city: dto.city,
          state: dto.state,
          address: dto.address,
          updatedByAccountId: actorAccountId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'CONTACT_UPDATED',
          targetType: 'Contact',
          targetId: id,
          outcome: 'SUCCESS',
          summary: `Updated contact "${updated.name}"`,
        },
      });

      return updated;
    });
  }

  async listContacts(query?: ListContactsQueryDto) {
    const page = Math.max(1, Number(query?.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query?.limit) || 25));
    const skip = (page - 1) * limit;

    const whereBase: Prisma.ContactWhereInput = {
      deletedAt: null,
    };

    if (query?.search && query.search.trim()) {
      const term = query.search.trim();
      const normPhone = normalizePhone(term);
      whereBase.OR = [
        { name: { contains: term, mode: 'insensitive' } },
        { phone: { contains: term, mode: 'insensitive' } },
        ...(normPhone ? [{ phoneNormalized: { contains: normPhone } }] : []),
        { email: { contains: term, mode: 'insensitive' } },
        { city: { contains: term, mode: 'insensitive' } },
        { state: { contains: term, mode: 'insensitive' } },
      ];
    }

    const where: Prisma.ContactWhereInput = { ...whereBase };

    if (query?.filter === 'LEADS') {
      where.leads = { some: {} };
    } else if (query?.filter === 'PROJECTS') {
      where.projectContacts = { some: {} };
    } else if (query?.filter === 'CLIENTS') {
      where.clientContacts = { some: {} };
    } else if (query?.filter === 'UNLINKED') {
      where.leads = { none: {} };
      where.projectContacts = { none: {} };
      where.clientContacts = { none: {} };
    }

    const [items, total, countLeads, countProjects, countClients, countUnlinked] =
      await Promise.all([
        this.prisma.contact.findMany({
          where,
          skip,
          take: limit,
          orderBy: { name: 'asc' },
          include: {
            leads: {
              include: {
                lead: {
                  select: {
                    id: true,
                    name: true,
                    status: true,
                    city: true,
                  },
                },
              },
            },
            clientContacts: {
              include: {
                client: {
                  select: {
                    id: true,
                    clientId: true,
                    name: true,
                    status: true,
                    type: true,
                  },
                },
              },
            },
            projectContacts: {
              include: {
                project: {
                  select: {
                    id: true,
                    projectId: true,
                    name: true,
                    status: true,
                    category: true,
                  },
                },
              },
            },
          },
        }),
        this.prisma.contact.count({ where }),
        this.prisma.contact.count({ where: { ...whereBase, leads: { some: {} } } }),
        this.prisma.contact.count({ where: { ...whereBase, projectContacts: { some: {} } } }),
        this.prisma.contact.count({ where: { ...whereBase, clientContacts: { some: {} } } }),
        this.prisma.contact.count({
          where: {
            ...whereBase,
            leads: { none: {} },
            projectContacts: { none: {} },
            clientContacts: { none: {} },
          },
        }),
      ]);

    const totalAll = await this.prisma.contact.count({ where: whereBase });

    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
      counts: {
        all: totalAll,
        leads: countLeads,
        projects: countProjects,
        clients: countClients,
        unlinked: countUnlinked,
      },
    };
  }

  async searchAutocomplete(search?: string) {
    const where: Prisma.ContactWhereInput = {
      deletedAt: null,
    };

    if (search && search.trim()) {
      const term = search.trim();
      const normPhone = normalizePhone(term);
      where.OR = [
        { name: { contains: term, mode: 'insensitive' } },
        { phone: { contains: term, mode: 'insensitive' } },
        ...(normPhone ? [{ phoneNormalized: { contains: normPhone } }] : []),
        { email: { contains: term, mode: 'insensitive' } },
        { city: { contains: term, mode: 'insensitive' } },
      ];
    }

    return this.prisma.contact.findMany({
      where,
      orderBy: { name: 'asc' },
      take: 30,
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        city: true,
        state: true,
      },
    });
  }

  async getContact(id: string) {
    const contact = await this.prisma.contact.findUnique({
      where: { id },
      include: {
        leads: {
          include: {
            lead: {
              select: {
                id: true,
                name: true,
                status: true,
                city: true,
                eventType: true,
              },
            },
          },
        },
        clientContacts: {
          include: {
            client: {
              select: {
                id: true,
                clientId: true,
                name: true,
                status: true,
                type: true,
              },
            },
          },
        },
        projectContacts: {
          include: {
            project: {
              select: {
                id: true,
                projectId: true,
                name: true,
                status: true,
                category: true,
              },
            },
          },
        },
      },
    });

    if (!contact || contact.deletedAt !== null) {
      throw new NotFoundException('Contact not found.');
    }

    return contact;
  }

  async deleteContact(id: string, actorAccountId: string) {
    const contact = await this.prisma.contact.findUnique({
      where: { id },
    });

    if (!contact || contact.deletedAt !== null) {
      throw new NotFoundException('Contact not found.');
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.contact.update({
        where: { id },
        data: {
          deletedAt: new Date(),
          deletedByAccountId: actorAccountId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'CONTACT_DELETED',
          targetType: 'Contact',
          targetId: id,
          outcome: 'SUCCESS',
          summary: `Deleted contact "${contact.name}"`,
        },
      });

      return { success: true, id };
    });
  }

  async linkContactToEntity(contactId: string, dto: LinkEntityDto, actorAccountId: string) {
    const contact = await this.prisma.contact.findUnique({
      where: { id: contactId },
    });
    if (!contact || contact.deletedAt !== null) {
      throw new NotFoundException('Contact not found.');
    }

    return this.prisma.$transaction(async (tx) => {
      if (dto.entityType === 'LEAD') {
        const lead = await tx.lead.findUnique({
          where: { id: dto.entityId },
        });
        if (!lead || lead.deletedAt !== null) {
          throw new NotFoundException('Active lead not found.');
        }

        if (dto.isPrimary) {
          await tx.leadContact.updateMany({
            where: { leadId: dto.entityId, isPrimary: true },
            data: { isPrimary: false },
          });
        }

        const role =
          dto.role && Object.values(LeadContactRole).includes(dto.role as LeadContactRole)
            ? (dto.role as LeadContactRole)
            : LeadContactRole.OTHER;

        return tx.leadContact.upsert({
          where: {
            leadId_contactId: {
              leadId: dto.entityId,
              contactId,
            },
          },
          create: {
            leadId: dto.entityId,
            contactId,
            role,
            isPrimary: Boolean(dto.isPrimary),
            createdByAccountId: actorAccountId,
          },
          update: {
            role,
            isPrimary: Boolean(dto.isPrimary),
          },
          include: { contact: true },
        });
      }

      if (dto.entityType === 'PROJECT') {
        const project = await tx.project.findUnique({
          where: { id: dto.entityId },
        });
        if (!project || project.deletedAt !== null) {
          throw new NotFoundException('Active project not found.');
        }

        if (dto.isPrimary) {
          await tx.projectContact.updateMany({
            where: { projectId: dto.entityId, isPrimary: true },
            data: { isPrimary: false },
          });
        }

        return tx.projectContact.upsert({
          where: {
            projectId_contactId: {
              projectId: dto.entityId,
              contactId,
            },
          },
          create: {
            projectId: dto.entityId,
            contactId,
            role: dto.role || 'Site Contact',
            isPrimary: Boolean(dto.isPrimary),
          },
          update: {
            role: dto.role || 'Site Contact',
            isPrimary: Boolean(dto.isPrimary),
          },
          include: { contact: true },
        });
      }

      if (dto.entityType === 'CLIENT') {
        const client = await tx.client.findUnique({
          where: { id: dto.entityId },
        });
        if (!client || client.deletedAt !== null) {
          throw new NotFoundException('Active client not found.');
        }

        if (dto.isPrimary) {
          await tx.clientContact.updateMany({
            where: { clientId: dto.entityId, isPrimary: true },
            data: { isPrimary: false },
          });
        }

        return tx.clientContact.upsert({
          where: {
            clientId_contactId: {
              clientId: dto.entityId,
              contactId,
            },
          },
          create: {
            clientId: dto.entityId,
            contactId,
            role: dto.role || 'Client Contact',
            isPrimary: Boolean(dto.isPrimary),
          },
          update: {
            role: dto.role || 'Client Contact',
            isPrimary: Boolean(dto.isPrimary),
          },
          include: { contact: true },
        });
      }

      throw new BadRequestException('Invalid entity type.');
    });
  }

  async unlinkContactFromEntity(contactId: string, dto: UnlinkEntityDto, actorAccountId: string) {
    if (dto.entityType === 'LEAD') {
      await this.prisma.leadContact.deleteMany({
        where: {
          leadId: dto.entityId,
          contactId,
        },
      });
      return { success: true };
    }

    if (dto.entityType === 'PROJECT') {
      await this.prisma.projectContact.deleteMany({
        where: {
          projectId: dto.entityId,
          contactId,
        },
      });
      return { success: true };
    }

    if (dto.entityType === 'CLIENT') {
      await this.prisma.clientContact.deleteMany({
        where: {
          clientId: dto.entityId,
          contactId,
        },
      });
      return { success: true };
    }

    throw new BadRequestException('Invalid entity type.');
  }

  async listLeadContacts(leadId: string) {
    return this.prisma.leadContact.findMany({
      where: { leadId },
      include: {
        contact: true,
      },
      orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
    });
  }

  async linkContactToLead(
    leadId: string,
    dto: LinkLeadContactDto,
    actorAccountId: string,
  ) {
    const lead = await this.prisma.lead.findUnique({
      where: { id: leadId },
      select: { id: true, deletedAt: true },
    });

    if (!lead || lead.deletedAt !== null) {
      throw new NotFoundException('Active lead not found.');
    }

    return this.prisma.$transaction(async (tx) => {
      let contactId = dto.contactId;

      if (!contactId) {
        if (!dto.name) {
          throw new BadRequestException('Contact name or contactId must be provided.');
        }

        const newContact = await tx.contact.create({
          data: {
            name: dto.name,
            phone: dto.phone,
            phoneNormalized: normalizePhone(dto.phone),
            email: dto.email,
            emailNormalized: normalizeEmail(dto.email),
            createdByAccountId: actorAccountId,
            updatedByAccountId: actorAccountId,
          },
        });
        contactId = newContact.id;
      }

      const existingLink = await tx.leadContact.findUnique({
        where: {
          leadId_contactId: {
            leadId,
            contactId,
          },
        },
      });

      if (existingLink) {
        throw new ConflictException('Contact is already linked to this lead.');
      }

      if (dto.isPrimary) {
        await tx.leadContact.updateMany({
          where: { leadId, isPrimary: true },
          data: { isPrimary: false },
        });
      }

      const linked = await tx.leadContact.create({
        data: {
          leadId,
          contactId,
          role: dto.role,
          isPrimary: Boolean(dto.isPrimary),
          createdByAccountId: actorAccountId,
        },
        include: {
          contact: true,
        },
      });

      await tx.leadActivity.create({
        data: {
          leadId,
          type: 'CONTACT_ADDED',
          note: `Linked contact ${linked.contact?.name ?? 'Contact'} (${linked.role})${linked.isPrimary ? ' as primary contact' : ''}`,
          metadata: {
            contactId: linked.contactId,
            contactName: linked.contact?.name ?? null,
            role: linked.role,
            isPrimary: linked.isPrimary,
          },
          createdByAccountId: actorAccountId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'LEAD_CONTACT_LINKED',
          targetType: 'LeadContact',
          targetId: `${leadId}:${contactId}`,
          outcome: 'SUCCESS',
          summary: `Linked contact ${linked.contact.name} to lead`,
          metadata: { leadId, contactId, role: linked.role, isPrimary: linked.isPrimary },
        },
      });

      return linked;
    });
  }

  async updateLeadContact(
    leadId: string,
    contactId: string,
    dto: UpdateLeadContactDto,
    actorAccountId: string,
  ) {
    const existing = await this.prisma.leadContact.findUnique({
      where: { leadId_contactId: { leadId, contactId } },
      include: { contact: true },
    });

    if (!existing) {
      throw new NotFoundException('Lead contact association not found.');
    }

    return this.prisma.$transaction(async (tx) => {
      if (dto.isPrimary === true && !existing.isPrimary) {
        await tx.leadContact.updateMany({
          where: { leadId, isPrimary: true },
          data: { isPrimary: false },
        });
      }

      const updated = await tx.leadContact.update({
        where: { leadId_contactId: { leadId, contactId } },
        data: {
          role: dto.role,
          isPrimary: dto.isPrimary,
        },
        include: { contact: true },
      });

      await tx.leadActivity.create({
        data: {
          leadId,
          type: 'CONTACT_UPDATED',
          note: `Updated contact ${existing.contact.name} details (Role: ${updated.role}, Primary: ${updated.isPrimary})`,
          metadata: {
            contactId,
            role: updated.role,
            isPrimary: updated.isPrimary,
          },
          createdByAccountId: actorAccountId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'LEAD_CONTACT_UPDATED',
          targetType: 'LeadContact',
          targetId: `${leadId}:${contactId}`,
          outcome: 'SUCCESS',
          summary: `Updated lead contact role/priority for ${existing.contact.name}`,
        },
      });

      return updated;
    });
  }

  async unlinkContact(leadId: string, contactId: string, actorAccountId: string) {
    const existing = await this.prisma.leadContact.findUnique({
      where: { leadId_contactId: { leadId, contactId } },
      include: { contact: true },
    });

    if (!existing) {
      throw new NotFoundException('Lead contact association not found.');
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.leadContact.delete({
        where: { leadId_contactId: { leadId, contactId } },
      });

      await tx.leadActivity.create({
        data: {
          leadId,
          type: 'CONTACT_UPDATED',
          note: `Removed contact link for ${existing.contact.name}`,
          metadata: { contactId, contactName: existing.contact.name },
          createdByAccountId: actorAccountId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'LEAD_CONTACT_UNLINKED',
          targetType: 'LeadContact',
          targetId: `${leadId}:${contactId}`,
          outcome: 'SUCCESS',
          summary: `Unlinked contact ${existing.contact.name} from lead`,
        },
      });

      return { success: true };
    });
  }
}
