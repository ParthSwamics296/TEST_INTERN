import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { UpdateLeadManagementDto } from './dto/lead-management.dto.js';

function canAssignAny(user?: AuthenticatedUser): boolean {
  if (!user) return true;
  return (
    user.isSystemAccount ||
    user.roles?.includes('admin') ||
    user.loginCode === 'RCX00000' ||
    Boolean(user.permissions?.includes('leads.assign')) ||
    Boolean(user.permissions?.includes('leads.manage'))
  );
}

@Injectable()
export class CrmManagementService {
  constructor(private readonly prisma: PrismaService) {}

  async getManagement(leadId: string) {
    const lead = await this.prisma.lead.findUnique({
      where: { id: leadId },
      select: { id: true, deletedAt: true },
    });

    if (!lead || lead.deletedAt !== null) {
      throw new NotFoundException('Active lead not found.');
    }

    const management = await this.prisma.leadManagement.findUnique({
      where: { leadId },
      include: {
        assignedTo: {
          select: {
            id: true,
            loginCode: true,
            displayName: true,
          },
        },
      },
    });

    return management;
  }

  async updateManagement(
    leadId: string,
    dto: UpdateLeadManagementDto,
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

    if (dto.assignedToAccountId) {
      const assignee = await this.prisma.userAccount.findUnique({
        where: { id: dto.assignedToAccountId },
        select: { id: true, isActive: true, displayName: true, loginCode: true },
      });

      if (!assignee || !assignee.isActive) {
        throw new BadRequestException('Assigned account does not exist or is inactive.');
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const currentManagement = await tx.leadManagement.findUnique({
        where: { leadId },
        include: {
          assignedTo: {
            select: { id: true, displayName: true, loginCode: true },
          },
        },
      });

      const oldAssigneeId = currentManagement?.assignedToAccountId ?? null;

      // Sub-level representative permission check:
      if (!canAssignAny(actorUser) && dto.assignedToAccountId !== undefined) {
        if (oldAssigneeId !== null && oldAssigneeId !== actorAccountId) {
          throw new ForbiddenException('This lead is already assigned to another team member.');
        }
        if (dto.assignedToAccountId !== null && dto.assignedToAccountId !== actorAccountId) {
          throw new ForbiddenException('You can only claim unassigned leads for yourself.');
        }
        if (dto.assignedToAccountId === null && oldAssigneeId !== actorAccountId) {
          throw new ForbiddenException('You cannot unassign other team members’ leads.');
        }
      }

      const newAssigneeId =
        dto.assignedToAccountId !== undefined
          ? dto.assignedToAccountId
          : oldAssigneeId;

      const assignmentChanged =
        dto.assignedToAccountId !== undefined && oldAssigneeId !== newAssigneeId;

      const updated = await tx.leadManagement.upsert({
        where: { leadId },
        create: {
          leadId,
          assignedToAccountId: newAssigneeId,
          managementNote: dto.managementNote ?? null,
          createdByAccountId: actorAccountId,
          updatedByAccountId: actorAccountId,
        },
        update: {
          assignedToAccountId: newAssigneeId,
          managementNote:
            dto.managementNote !== undefined
              ? dto.managementNote
              : currentManagement?.managementNote,
          updatedByAccountId: actorAccountId,
        },
        include: {
          assignedTo: {
            select: {
              id: true,
              loginCode: true,
              displayName: true,
            },
          },
        },
      });

      if (assignmentChanged) {
        await tx.leadActivity.create({
          data: {
            leadId,
            type: 'ASSIGNMENT_CHANGED',
            note: newAssigneeId
              ? `Lead assigned to ${updated.assignedTo?.displayName ?? updated.assignedTo?.loginCode ?? newAssigneeId}`
              : 'Lead assignment cleared',
            metadata: {
              previousAssigneeId: oldAssigneeId,
              newAssigneeId: newAssigneeId,
            },
            createdByAccountId: actorAccountId,
          },
        });

        await tx.auditLog.create({
          data: {
            actorAccountId,
            action: 'LEAD_ASSIGNMENT_CHANGED',
            targetType: 'Lead',
            targetId: leadId,
            outcome: 'SUCCESS',
            summary: newAssigneeId
              ? `Assigned lead "${lead.name}" to ${updated.assignedTo?.displayName ?? newAssigneeId}`
              : `Unassigned lead "${lead.name}"`,
            metadata: {
              previousAssigneeId: oldAssigneeId,
              newAssigneeId: newAssigneeId,
            },
          },
        });
      }

      if (dto.managementNote && dto.managementNote.trim().length > 0) {
        await tx.leadActivity.create({
          data: {
            leadId,
            type: 'NOTE_ADDED',
            note: `Management note: ${dto.managementNote}`,
            createdByAccountId: actorAccountId,
          },
        });
      }

      return updated;
    });
  }
}
