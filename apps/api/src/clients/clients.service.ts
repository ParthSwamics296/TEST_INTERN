import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ClientContactItemDto, CreateClientDto } from './dto/create-client.dto.js';
import { UpdateClientDto } from './dto/update-client.dto.js';
import { ClientQueryDto } from './dto/client-query.dto.js';
export function parseClientId(clientId: string | null | undefined): { year: number; serial: number; raw: string } {
  if (!clientId) return { year: -1, serial: -1, raw: '' };
  const trimmed = clientId.trim();
  const match2 = trimmed.match(/CLI[^\d]*(\d+)[^\d]+(\d+)/i);
  if (match2) {
    return {
      year: parseInt(match2[1], 10),
      serial: parseInt(match2[2], 10),
      raw: trimmed,
    };
  }
  const match1 = trimmed.match(/CLI[^\d]*(\d+)/i);
  if (match1) {
    return {
      year: 0,
      serial: parseInt(match1[1], 10),
      raw: trimmed,
    };
  }
  return { year: -1, serial: -1, raw: trimmed };
}

export function compareClientIdsDesc<T extends { clientId?: string | null }>(a: T, b: T): number {
  const pA = parseClientId(a.clientId);
  const pB = parseClientId(b.clientId);
  if (pA.year !== pB.year) return pB.year - pA.year;
  if (pA.serial !== pB.serial) return pB.serial - pA.serial;
  return (b.clientId || '').localeCompare(a.clientId || '');
}

@Injectable()
export class ClientsService {
  constructor(private readonly prisma: PrismaService) {}

  async generateNextClientId(dateInput?: Date | string | null): Promise<string> {
    const targetDate = dateInput ? new Date(dateInput) : new Date();
    const fullYear = isNaN(targetDate.getTime()) ? new Date().getFullYear() : targetDate.getFullYear();
    const yy = String(fullYear).slice(-2); // e.g. "20", "21", "26"
    const prefix = `CLI-${yy}-`;

    const existingClients = await this.prisma.client.findMany({
      where: {
        clientId: {
          startsWith: prefix,
        },
      },
      select: {
        clientId: true,
      },
    });

    let maxSn = 0;
    for (const c of existingClients) {
      // client.clientId could be "CLI-21-4" or "CLI-21-1 Hotel Mid Town"
      const rest = c.clientId.slice(prefix.length);
      const match = rest.match(/^(\d+)/);
      if (match) {
        const num = parseInt(match[1], 10);
        if (!isNaN(num) && num > maxSn) {
          maxSn = num;
        }
      }
    }

    return `CLI-${yy}-${maxSn + 1}`;
  }

  async create(dto: CreateClientDto, actorAccountId: string) {
    let clientId = dto.clientId?.trim();
    if (!clientId) {
      clientId = await this.generateNextClientId(dto.registeredDate);
    } else {
      const existing = await this.prisma.client.findUnique({
        where: { clientId },
      });
      if (existing) {
        throw new ConflictException(`Client ID "${clientId}" is already in use.`);
      }
    }

    const client = await this.prisma.$transaction(async (tx) => {
      const created = await tx.client.create({
        data: {
          clientId,
          name: dto.name,
          registeredDate: dto.registeredDate ? new Date(dto.registeredDate) : new Date(),
          type: dto.type || 'Individual',
          phone: dto.phone || null,
          email: dto.email || null,
          gstNumber: dto.gstNumber || null,
          address: dto.address || null,
          city: dto.city || null,
          state: dto.state || null,
          status: dto.status || 'Active',
          notes: dto.notes || null,
          createdByAccountId: actorAccountId,
          updatedByAccountId: actorAccountId,
        },
      });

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
            await tx.clientContact.create({
              data: {
                clientId: created.id,
                contactId,
                role: c.role || 'Client Contact',
                isPrimary: !!c.isPrimary,
              },
            });
          }
        }
      }

      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'CLIENT_CREATED',
          targetType: 'Client',
          targetId: created.id,
          outcome: 'SUCCESS',
          summary: `Created client "${created.name}" (${created.clientId})`,
          metadata: {
            clientId: created.clientId,
            name: created.name,
            type: created.type,
            status: created.status,
          },
        },
      });

      return created;
    });

    return this.findOne(client.id);
  }

  async findAll(query: ClientQueryDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const skip = (page - 1) * limit;

    const whereBase: Prisma.ClientWhereInput = {};

    if (query.type && query.type !== 'ALL') {
      whereBase.type = { equals: query.type, mode: 'insensitive' };
    }

    if (query.city) {
      whereBase.city = { contains: query.city, mode: 'insensitive' };
    }

    if (query.registeredDateFrom || query.registeredDateTo) {
      whereBase.registeredDate = {};
      if (query.registeredDateFrom) {
        whereBase.registeredDate.gte = new Date(query.registeredDateFrom);
      }
      if (query.registeredDateTo) {
        whereBase.registeredDate.lte = new Date(query.registeredDateTo);
      }
    }

    if (query.search?.trim()) {
      const term = query.search.trim();
      whereBase.OR = [
        { clientId: { contains: term, mode: 'insensitive' } },
        { name: { contains: term, mode: 'insensitive' } },
        { phone: { contains: term, mode: 'insensitive' } },
        { email: { contains: term, mode: 'insensitive' } },
        { city: { contains: term, mode: 'insensitive' } },
        { address: { contains: term, mode: 'insensitive' } },
        { gstNumber: { contains: term, mode: 'insensitive' } },
      ];
    }

    const where: Prisma.ClientWhereInput = { ...whereBase };

    if (query.archivedOnly) {
      where.deletedAt = { not: null };
    } else if (!query.includeDeleted) {
      where.deletedAt = null;
    }

    if (query.status && query.status !== 'ALL') {
      where.status = { equals: query.status, mode: 'insensitive' };
    }

    let orderBy: Prisma.ClientOrderByWithRelationInput = { createdAt: 'desc' };
    if (query.sortBy) {
      const order = query.sortOrder === 'asc' ? 'asc' : 'desc';
      orderBy = { [query.sortBy]: order };
    }

    const [items, total, activeCount, inactiveCount, archivedCount, totalAll] = await Promise.all([
      this.prisma.client.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        include: {
          _count: {
            select: {
              projects: true,
              contacts: true,
              files: true,
            },
          },
          contacts: {
            where: { isPrimary: true },
            take: 1,
            include: {
              contact: true,
            },
          },
        },
      }),
      this.prisma.client.count({ where }),
      this.prisma.client.count({
        where: {
          ...whereBase,
          deletedAt: null,
          status: { equals: 'Active', mode: 'insensitive' },
        },
      }),
      this.prisma.client.count({
        where: {
          ...whereBase,
          deletedAt: null,
          status: { equals: 'Inactive', mode: 'insensitive' },
        },
      }),
      this.prisma.client.count({
        where: {
          ...whereBase,
          deletedAt: { not: null },
        },
      }),
      this.prisma.client.count({
        where: {
          ...whereBase,
          deletedAt: null,
        },
      }),
    ]);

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
        active: activeCount,
        inactive: inactiveCount,
        archived: archivedCount,
      },
    };
  }

  async findOne(id: string) {
    const client = await this.prisma.client.findUnique({
      where: { id },
      include: {
        contacts: {
          include: {
            contact: true,
          },
        },
        projects: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            projectId: true,
            name: true,
            status: true,
            category: true,
            saleValue: true,
            startDate: true,
            endDate: true,
            daysCount: true,
            location: true,
          },
        },
        files: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'desc' },
          include: {
            uploadedBy: {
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
            projects: true,
            contacts: true,
            files: true,
          },
        },
      },
    });

    if (!client || client.deletedAt) {
      throw new NotFoundException('Client not found.');
    }

    return client;
  }

  async update(id: string, dto: UpdateClientDto, actorAccountId: string) {
    const client = await this.prisma.client.findUnique({ where: { id } });
    if (!client || client.deletedAt) {
      throw new NotFoundException('Client not found.');
    }

    if (dto.clientId && dto.clientId !== client.clientId) {
      const existing = await this.prisma.client.findUnique({
        where: { clientId: dto.clientId },
      });
      if (existing) {
        throw new ConflictException(`Client ID "${dto.clientId}" is already in use.`);
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.client.update({
        where: { id },
        data: {
          clientId: dto.clientId ? dto.clientId.trim() : undefined,
          name: dto.name ? dto.name.trim() : undefined,
          registeredDate: dto.registeredDate ? new Date(dto.registeredDate) : (dto.registeredDate !== undefined ? null : undefined),
          type: dto.type,
          phone: dto.phone !== undefined ? (dto.phone ? dto.phone.trim() : null) : undefined,
          email: dto.email !== undefined ? (dto.email ? dto.email.trim() : null) : undefined,
          gstNumber: dto.gstNumber !== undefined ? (dto.gstNumber ? dto.gstNumber.trim() : null) : undefined,
          address: dto.address !== undefined ? (dto.address ? dto.address.trim() : null) : undefined,
          city: dto.city !== undefined ? (dto.city ? dto.city.trim() : null) : undefined,
          state: dto.state !== undefined ? (dto.state ? dto.state.trim() : null) : undefined,
          status: dto.status,
          notes: dto.notes !== undefined ? (dto.notes ? dto.notes.trim() : null) : undefined,
          updatedByAccountId: actorAccountId,
        },
      });

      if (dto.contacts) {
        await tx.clientContact.deleteMany({ where: { clientId: id } });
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
            await tx.clientContact.create({
              data: {
                clientId: id,
                contactId,
                role: c.role || 'Client Contact',
                isPrimary: !!c.isPrimary,
              },
            });
          }
        }
      }

      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'CLIENT_UPDATED',
          targetType: 'Client',
          targetId: id,
          outcome: 'SUCCESS',
          summary: `Updated client "${dto.name || client.name}" (${dto.clientId || client.clientId})`,
          metadata: {
            changes: JSON.parse(JSON.stringify(dto)),
          },
        },
      });
    });

    return this.findOne(id);
  }

  async remove(id: string, actorAccountId: string) {
    const client = await this.prisma.client.findUnique({ where: { id } });
    if (!client || client.deletedAt) {
      throw new NotFoundException('Client not found.');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.client.update({
        where: { id },
        data: {
          deletedAt: new Date(),
          updatedByAccountId: actorAccountId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'CLIENT_DELETED',
          targetType: 'Client',
          targetId: id,
          outcome: 'SUCCESS',
          summary: `Deleted client "${client.name}" (${client.clientId})`,
        },
      });
    });

    return { success: true, id };
  }

  async restore(id: string, actorAccountId: string) {
    const client = await this.prisma.client.findUnique({ where: { id } });
    if (!client || !client.deletedAt) {
      throw new NotFoundException('Archived client not found.');
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.client.update({
        where: { id },
        data: {
          deletedAt: null,
          updatedByAccountId: actorAccountId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'CLIENT_RESTORED',
          targetType: 'Client',
          targetId: id,
          outcome: 'SUCCESS',
          summary: `Restored client "${client.name}" (${client.clientId})`,
        },
      });

      return { success: true, id };
    });
  }

  async getAutocompleteList(search?: string) {
    const where: Prisma.ClientWhereInput = {
      deletedAt: null,
    };

    if (search?.trim()) {
      const term = search.trim();
      where.OR = [
        { clientId: { contains: term, mode: 'insensitive' } },
        { name: { contains: term, mode: 'insensitive' } },
        { phone: { contains: term, mode: 'insensitive' } },
        { city: { contains: term, mode: 'insensitive' } },
      ];
    }

    const clients = await this.prisma.client.findMany({
      where,
      take: search?.trim() ? 100 : 1000,
      select: {
        id: true,
        clientId: true,
        name: true,
        phone: true,
        email: true,
        city: true,
        status: true,
        type: true,
        contacts: {
          include: {
            contact: true,
          },
        },
      },
    });

    return clients.sort(compareClientIdsDesc);
  }

  async addContact(clientId: string, dto: ClientContactItemDto, actorAccountId: string) {
    const client = await this.prisma.client.findUnique({ where: { id: clientId } });
    if (!client || client.deletedAt) {
      throw new NotFoundException('Client not found.');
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
      await this.prisma.clientContact.updateMany({
        where: { clientId },
        data: { isPrimary: false },
      });
    }

    const clientContact = await this.prisma.clientContact.upsert({
      where: {
        clientId_contactId: {
          clientId,
          contactId,
        },
      },
      create: {
        clientId,
        contactId,
        role: dto.role || 'Client Contact',
        isPrimary: !!dto.isPrimary,
      },
      update: {
        role: dto.role || 'Client Contact',
        isPrimary: !!dto.isPrimary,
      },
      include: {
        contact: true,
      },
    });

    return clientContact;
  }

  async removeContact(clientId: string, contactId: string) {
    await this.prisma.clientContact.deleteMany({
      where: {
        clientId,
        contactId,
      },
    });
    return { success: true };
  }
}
