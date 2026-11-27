import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';

import { randomBytes } from 'node:crypto';
import argon2 from 'argon2';

import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

import { CreateAccountDto } from './dto/create-account.dto.js';
import { UpdateAccountRolesDto } from './dto/update-account-roles.dto.js';
import { CreateRoleDto } from './dto/create-role.dto.js';
import { UpdateRoleDto } from './dto/update-role.dto.js';
import { UpdateRolePermissionsDto } from './dto/update-role-permissions.dto.js';

const SYSTEM_ADMIN_LOGIN = 'RCX00000';

const SYSTEM_ADMIN_KEY = 'SYSTEM_ADMIN';
const DEFAULT_ROLE_KEY = 'DEFAULT';

const RESERVED_ROLE_NAMES = new Set([
  'system administrator',
  'default — no permissions',
]);

const accountSelect = {
  id: true,
  employeeId: true,
  loginCode: true,
  displayName: true,
  isActive: true,
  mustChangePassword: true,
  createdAt: true,
  updatedAt: true,
  lastLoginAt: true,
  failedLoginAttempts: true,
  lockedUntil: true,
  employee: {
    select: {
      id: true,
      employeeNumber: true,
      name: true,
      role: true,
      officialEmail: true,
      deletedAt: true,
    },
  },
  roles: {
    select: {
      role: {
        select: {
          id: true,
          name: true,
          description: true,
        },
      },
    },
  },
} satisfies Prisma.UserAccountSelect;

function toAccount(
  account: Prisma.UserAccountGetPayload<{
    select: typeof accountSelect;
  }>,
) {
  const isLocked = Boolean(
    account.lockedUntil && new Date(account.lockedUntil) > new Date(),
  );

  return {
    ...account,
    isLocked,
    employeeCode: account.employee
      ? `RCX${String(account.employee.employeeNumber).padStart(5, '0')}`
      : null,
    roles: account.roles.map(({ role }) => role),
  };
}

@Injectable()
export class AccountsService implements OnModuleInit {
  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    await this.ensureSystemPermissions();
  }

  private async recordAudit(
    event: {
      actorAccountId: string;
      action: string;
      targetType: string;
      targetId: string;
      summary: string;
      metadata?: Record<string, unknown>;
    },
    client: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    const metadata = event.metadata
      ? this.sanitizeAuditMetadata(event.metadata)
      : undefined;

    await client.auditLog.create({
      data: {
        actorAccountId: event.actorAccountId,
        action: event.action,
        targetType: event.targetType,
        targetId: event.targetId,
        outcome: 'SUCCESS',
        summary: event.summary,
        ...(metadata ? { metadata } : {}),
      },
    });
  }

  private sanitizeAuditMetadata(
    input: Record<string, unknown>,
  ): Prisma.InputJsonObject {
    const blockedKey =
      /password|token|secret|cookie|authorization|aadhaar|accountnumber|ifsc|bank|phone|contact|address|email|document|credential|hash|otp/i;

    const result: Record<string, Prisma.InputJsonValue> = {};

    for (const [key, value] of Object.entries(input)) {
      if (blockedKey.test(key)) {
        continue;
      }

      if (
        typeof value === 'string' ||
        typeof value === 'boolean' ||
        (typeof value === 'number' && Number.isFinite(value))
      ) {
        result[key] = value;
      } else if (Array.isArray(value)) {
        const safeItems = value.filter(
          (item): item is string | number | boolean =>
            typeof item === 'string' ||
            typeof item === 'boolean' ||
            (typeof item === 'number' && Number.isFinite(item)),
        );

        result[key] = safeItems;
      }
    }

    return result;
  }

  async listAccounts() {
    const accounts = await this.prisma.userAccount.findMany({
      select: accountSelect,
      orderBy: { createdAt: 'desc' },
    });

    return accounts.map(toAccount);
  }

  async listRoles() {
    const roles = await this.prisma.role.findMany({
      select: {
        id: true,
        name: true,
        description: true,
        systemKey: true,
        permissions: {
          select: {
            permission: {
              select: { key: true },
            },
          },
        },
        _count: {
          select: { users: true },
        },
      },
      orderBy: { name: 'asc' },
    });

    return roles.map((role) => ({
      id: role.id,
      name: role.name,
      description: role.description,
      systemKey: role.systemKey,
      isProtected: role.systemKey !== null,
      assignedAccountCount: role._count.users,
      permissions: role.permissions.map(({ permission }) => permission.key),
      canEdit: role.systemKey === null,
      canDelete: role.systemKey === null && role._count.users === 0,
    }));
  }

  async createRole(dto: CreateRoleDto, actorAccountId: string) {
    const name = dto.name.trim();
    const permissionKeys = [...new Set(dto.permissionKeys ?? [])];

    if (RESERVED_ROLE_NAMES.has(name.toLowerCase())) {
      throw new ConflictException('This role name is reserved for system use.');
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const permissions = await tx.permission.findMany({
          where: { key: { in: permissionKeys } },
          select: { id: true, key: true },
        });

        if (permissions.length !== permissionKeys.length) {
          throw new NotFoundException('One or more permissions do not exist.');
        }

        const role = await tx.role.create({
          data: {
            name,
            description: dto.description?.trim() || null,
            systemKey: null,
            permissions: {
              create: permissions.map(({ id }) => ({
                permission: { connect: { id } },
              })),
            },
          },
          select: {
            id: true,
            name: true,
            description: true,
            systemKey: true,
            permissions: {
              select: {
                permission: { select: { key: true } },
              },
            },
          },
        });

        await tx.auditLog.create({
          data: {
            actorAccountId,
            action: 'ROLE_CREATED',
            targetType: 'Role',
            targetId: role.id,
            outcome: 'SUCCESS',
            summary: `Created role "${role.name}".`,
            metadata: this.sanitizeAuditMetadata({
              permissionKeys: role.permissions.map(
                ({ permission }) => permission.key,
              ),
            }),
          },
        });

        return {
          id: role.id,
          name: role.name,
          description: role.description,
          systemKey: role.systemKey,
          isProtected: false,
          permissions: role.permissions.map(({ permission }) => permission.key),
        };
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('A role with this name already exists.');
      }

      throw error;
    }
  }

  async updateRole(id: string, dto: UpdateRoleDto, actorAccountId: string) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const role = await tx.role.findUnique({
          where: { id },
          select: {
            id: true,
            name: true,
            description: true,
            systemKey: true,
          },
        });

        if (!role) {
          throw new NotFoundException('Role not found.');
        }

        if (role.systemKey !== null) {
          throw new ForbiddenException(
            'Protected system roles cannot be renamed or modified.',
          );
        }

        if (
          dto.name !== undefined &&
          RESERVED_ROLE_NAMES.has(dto.name.trim().toLowerCase())
        ) {
          throw new ConflictException(
            'This role name is reserved for system use.',
          );
        }

        const data: Prisma.RoleUpdateInput = {};

        if (dto.name !== undefined) {
          data.name = dto.name.trim();
        }

        if (dto.description !== undefined) {
          data.description = dto.description?.trim() || null;
        }

        const updatedRole = await tx.role.update({
          where: { id },
          data,
          select: {
            id: true,
            name: true,
            description: true,
            systemKey: true,
          },
        });

        await tx.auditLog.create({
          data: {
            actorAccountId,
            action: 'ROLE_UPDATED',
            targetType: 'Role',
            targetId: updatedRole.id,
            outcome: 'SUCCESS',
            summary: `Updated role "${updatedRole.name}".`,
            metadata: this.sanitizeAuditMetadata({
              changedName: dto.name !== undefined,
              changedDescription: dto.description !== undefined,
            }),
          },
        });

        return updatedRole;
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('A role with this name already exists.');
      }

      throw error;
    }
  }

  async updateRolePermissions(
    roleId: string,
    dto: UpdateRolePermissionsDto,
    actorAccountId: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const role = await tx.role.findUnique({
        where: { id: roleId },
        select: {
          id: true,
          name: true,
          systemKey: true,
        },
      });

      if (!role) {
        throw new NotFoundException('Role not found.');
      }

      if (role.systemKey !== null) {
        throw new ForbiddenException(
          'Permissions for protected system roles cannot be modified.',
        );
      }

      const permissionKeys = [...new Set(dto.permissionKeys)];

      const permissions = await tx.permission.findMany({
        where: { key: { in: permissionKeys } },
        select: { id: true, key: true },
      });

      if (permissions.length !== permissionKeys.length) {
        throw new NotFoundException('One or more permissions do not exist.');
      }

      await tx.rolePermission.deleteMany({
        where: { roleId },
      });

      if (permissions.length > 0) {
        await tx.rolePermission.createMany({
          data: permissions.map(({ id }) => ({
            roleId,
            permissionId: id,
          })),
        });
      }

      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'ROLE_PERMISSIONS_UPDATED',
          targetType: 'Role',
          targetId: roleId,
          outcome: 'SUCCESS',
          summary: `Updated permissions for role "${role.name}".`,
          metadata: this.sanitizeAuditMetadata({
            permissionKeys: permissions.map(({ key }) => key),
          }),
        },
      });

      return {
        success: true,
        roleId,
        permissionKeys: permissions.map(({ key }) => key),
      };
    });
  }

  private async ensureSystemPermissions() {
    const permissionsToEnsure = [
      {
        key: 'apps.expenses.self',
        description: 'Self-Service: Access, submit, edit, and delete personal expense records (paid by/paid to is self) and track personal balance',
      },
      {
        key: 'expenses.self',
        description: 'Self-Service: Access, submit, edit, and delete personal expense records (paid by/paid to is self) and track personal balance',
      },
      {
        key: 'expenses.read',
        description: 'View all company expense records, staff receipts, and live imprest balances across all staff',
      },
      {
        key: 'expenses.submit',
        description: 'Submit company expense claims and upload receipt vouchers',
      },
      {
        key: 'expenses.review',
        description: 'Review, flag, and mark any employee expense claim with reasons',
      },
      {
        key: 'expenses.approve',
        description: 'Formally approve verified expenses into company accounts',
      },
      {
        key: 'expenses.manage_funds',
        description: 'Disburse company fund transfers and imprest cash across all staff',
      },
      {
        key: 'expenses.admin',
        description: 'Void/delete any expense record and configure company-wide penalty policies',
      },
      {
        key: 'custom_options.manage',
        description: 'Manage all customizable enums across all sections (CRM, HRM, Operations, Finance)',
      },
      {
        key: 'custom_options.crm.manage',
        description: 'Manage CRM & Leads customizable dropdown enums',
      },
      {
        key: 'custom_options.hrm.manage',
        description: 'Manage HRM & Employee customizable dropdown enums',
      },
      {
        key: 'custom_options.operations.manage',
        description: 'Manage Operations (Projects & Clients) customizable dropdown enums',
      },
      {
        key: 'custom_options.finance.manage',
        description: 'Manage Finance & Expenses customizable dropdown enums',
      },
    ];

    for (const p of permissionsToEnsure) {
      await this.prisma.permission
        .upsert({
          where: { key: p.key },
          update: { description: p.description },
          create: { key: p.key, description: p.description },
        })
        .catch(() => {
          /* non-fatal */
        });
    }

    // Ensure protected Default (No Permissions) system role never has any permissions
    const defaultRoles = await this.prisma.role.findMany({
      where: {
        OR: [
          { systemKey: DEFAULT_ROLE_KEY },
          { name: { contains: 'Default', mode: 'insensitive' } },
        ],
      },
      select: { id: true },
    }).catch(() => []);

    if (defaultRoles.length > 0) {
      await this.prisma.rolePermission.deleteMany({
        where: { roleId: { in: defaultRoles.map((r) => r.id) } },
      }).catch(() => null);
    }
  }

  async listPermissions() {
    await this.ensureSystemPermissions();
    return this.prisma.permission.findMany({
      select: {
        id: true,
        key: true,
        description: true,
      },
      orderBy: { key: 'asc' },
    });
  }

  async listEligibleEmployees() {
    return this.prisma.employee
      .findMany({
        where: {
          deletedAt: null,
          leavingDate: null,
          userAccount: { is: null },
        },
        select: {
          id: true,
          employeeNumber: true,
          name: true,
          role: true,
          officialEmail: true,
        },
        orderBy: { employeeNumber: 'asc' },
      })
      .then((employees) =>
        employees.map((employee) => ({
          ...employee,
          employeeCode: `RCX${String(employee.employeeNumber).padStart(5, '0')}`,
        })),
      );
  }

  async createAccount(dto: CreateAccountDto, actorAccountId: string) {
    const employee = await this.prisma.employee.findUnique({
      where: { id: dto.employeeId },
      select: {
        id: true,
        employeeNumber: true,
        name: true,
        deletedAt: true,
        leavingDate: true,
      },
    });

    if (!employee) {
      throw new NotFoundException('Employee not found.');
    }

    if (employee.deletedAt !== null || employee.leavingDate !== null) {
      throw new ConflictException(
        'Cannot create an account for a deleted or departed employee.',
      );
    }

    const loginCode = `RCX${String(employee.employeeNumber).padStart(5, '0')}`;

    if (loginCode === SYSTEM_ADMIN_LOGIN) {
      throw new ConflictException('This login code is reserved.');
    }

    const requestedRoleIds = [...new Set(dto.roleIds)];

    const roles = await this.prisma.role.findMany({
      where: { id: { in: requestedRoleIds } },
      select: { id: true, systemKey: true },
    });

    if (roles.length !== requestedRoleIds.length) {
      throw new NotFoundException('One or more selected roles do not exist.');
    }

    if (roles.some(({ systemKey }) => systemKey !== null)) {
      throw new ForbiddenException(
        'Protected system roles cannot be assigned to employees.',
      );
    }

    let roleIds = requestedRoleIds;

    if (roleIds.length === 0) {
      const defaultRole = await this.prisma.role.findUnique({
        where: { systemKey: DEFAULT_ROLE_KEY },
        select: { id: true },
      });

      if (!defaultRole) {
        throw new ConflictException(
          'The protected Default — No Permissions role is missing.',
        );
      }

      roleIds = [defaultRole.id];
    }

    const temporaryPassword = randomBytes(18).toString('base64url');
    const passwordHash = await argon2.hash(temporaryPassword, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 4,
    });

    try {
      const account = await this.prisma.$transaction(async (tx) => {
        const createdAccount = await tx.userAccount.create({
          data: {
            employeeId: employee.id,
            loginCode,
            displayName: dto.displayName.trim() || employee.name,
            passwordHash,
            isActive: true,
            mustChangePassword: true,
            roles: {
              create: roleIds.map((roleId) => ({
                role: { connect: { id: roleId } },
              })),
            },
          },
          select: accountSelect,
        });

        await this.recordAudit(
          {
            actorAccountId,
            action: 'ACCOUNT_CREATED',
            targetType: 'UserAccount',
            targetId: createdAccount.id,
            summary: `Created account ${createdAccount.loginCode}.`,
            metadata: {
              roleIds: dto.roleIds,
              mustChangePassword: true,
            },
          },
          tx,
        );

        return createdAccount;
      });

      return {
        account: toAccount(account),
        temporaryPassword,
        message: 'Save the temporary password now. It will not be shown again.',
      };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'An account already exists for this employee or login code.',
        );
      }

      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      ) {
        throw new ConflictException(
          'A selected role changed while the account was being created. Refresh the roles and try again.',
        );
      }

      throw error;
    }
  }

  async updateRoles(
    id: string,
    dto: UpdateAccountRolesDto,
    actorAccountId: string,
  ) {
    const requestedRoleIds = [...new Set(dto.roleIds)];

    try {
      return await this.prisma.$transaction(async (tx) => {
        const accounts = await tx.$queryRaw<
          Array<{ id: string; loginCode: string }>
        >`
          SELECT "id", "loginCode"
          FROM "UserAccount"
          WHERE "id" = ${id}::uuid
          FOR UPDATE
        `;

        const account = accounts[0];

        if (!account) {
          throw new NotFoundException('Account not found.');
        }

        if (account.loginCode === SYSTEM_ADMIN_LOGIN) {
          throw new ForbiddenException(
            'The system administrator role assignments cannot be changed.',
          );
        }

        let roleIds = requestedRoleIds;

        if (roleIds.length === 0) {
          const defaultRole = await tx.role.findUnique({
            where: { systemKey: DEFAULT_ROLE_KEY },
            select: { id: true },
          });

          if (!defaultRole) {
            throw new ConflictException(
              'The protected Default — No Permissions role is missing.',
            );
          }

          roleIds = [defaultRole.id];
        }

        const selectedRoles = await tx.role.findMany({
          where: { id: { in: roleIds } },
          select: { id: true, systemKey: true },
        });

        if (selectedRoles.length !== roleIds.length) {
          throw new NotFoundException('One or more selected roles do not exist.');
        }

        if (selectedRoles.some(({ systemKey }) => systemKey !== null)) {
          throw new ForbiddenException(
            'Protected system roles cannot be assigned to employees.',
          );
        }

        await tx.userRole.deleteMany({
          where: { userAccountId: id },
        });

        await tx.userRole.createMany({
          data: roleIds.map((roleId) => ({
            userAccountId: id,
            roleId,
          })),
        });

        const updatedAccount = await tx.userAccount.findUniqueOrThrow({
          where: { id },
          select: accountSelect,
        });

        await this.recordAudit(
          {
            actorAccountId,
            action: 'ACCOUNT_ROLES_UPDATED',
            targetType: 'UserAccount',
            targetId: id,
            summary: `Updated role assignments for account ${account.loginCode}.`,
            metadata: { roleIds },
          },
          tx,
        );

        return toAccount(updatedAccount);
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      ) {
        throw new ConflictException(
          'A selected role changed while assignments were being saved. Refresh the roles and try again.',
        );
      }

      throw error;
    }
  }

  async deleteRole(id: string, actorAccountId: string) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const lockedRoles = await tx.$queryRaw<
          Array<{ id: string; name: string; systemKey: string | null }>
        >`
        SELECT "id", "name", "systemKey"
        FROM "Role"
        WHERE "id" = ${id}::uuid
        FOR UPDATE
      `;

        const role = lockedRoles[0];

        if (!role) {
          throw new NotFoundException('Role not found.');
        }

        if (role.systemKey !== null) {
          throw new ForbiddenException(
            'Protected system roles cannot be deleted.',
          );
        }

        const assignmentCount = await tx.userRole.count({
          where: { roleId: id },
        });

        if (assignmentCount > 0) {
          throw new ConflictException(
            'This role is assigned to accounts. Reassign those accounts before deleting it.',
          );
        }

        await tx.role.delete({
          where: { id },
        });

        await tx.auditLog.create({
          data: {
            actorAccountId,
            action: 'ROLE_DELETED',
            targetType: 'Role',
            targetId: id,
            outcome: 'SUCCESS',
            summary: `Deleted role "${role.name}".`,
          },
        });

        return {
          success: true,
          message: `Role "${role.name}" deleted.`,
        };
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      ) {
        throw new ConflictException(
          'This role is assigned to accounts and cannot be deleted.',
        );
      }

      throw error;
    }
  }

  async deactivateAccount(id: string, requestingAccountId: string) {
    const account = await this.prisma.userAccount.findUnique({
      where: { id },
      select: { id: true, loginCode: true, isActive: true },
    });

    if (!account) {
      throw new NotFoundException('Account not found.');
    }

    if (
      account.id === requestingAccountId ||
      account.loginCode === SYSTEM_ADMIN_LOGIN
    ) {
      throw new ForbiddenException(
        'You cannot deactivate your own account or the bootstrap administrator.',
      );
    }

    if (!account.isActive) {
      return { success: true, message: 'Account is already inactive.' };
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.userAccount.update({
        where: { id },
        data: { isActive: false },
      });

      await tx.authSession.updateMany({
        where: { userAccountId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await this.recordAudit(
        {
          actorAccountId: requestingAccountId,
          action: 'ACCOUNT_DEACTIVATED',
          targetType: 'UserAccount',
          targetId: id,
          summary: `Deactivated account ${account.loginCode}.`,
        },
        tx,
      );
    });

    return { success: true, message: 'Account deactivated.' };
  }

  async reactivateAccount(id: string, actorAccountId: string) {
    const account = await this.prisma.userAccount.findUnique({
      where: { id },
      select: {
        id: true,
        loginCode: true,
        isActive: true,
        employee: {
          select: {
            deletedAt: true,
            leavingDate: true,
          },
        },
      },
    });

    if (!account) {
      throw new NotFoundException('Account not found.');
    }

    if (account.loginCode === SYSTEM_ADMIN_LOGIN) {
      throw new ForbiddenException(
        'The bootstrap administrator cannot be reactivated here.',
      );
    }

    if (
      account.employee &&
      (account.employee.deletedAt !== null ||
        account.employee.leavingDate !== null)
    ) {
      throw new ConflictException(
        'Cannot reactivate an account belonging to a deleted or departed employee.',
      );
    }

    if (account.isActive) {
      return {
        success: true,
        message: 'Account is already active.',
      };
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.userAccount.update({
        where: { id },
        data: { isActive: true },
      });

      await this.recordAudit(
        {
          actorAccountId,
          action: 'ACCOUNT_REACTIVATED',
          targetType: 'UserAccount',
          targetId: id,
          summary: `Reactivated account ${account.loginCode}.`,
        },
        tx,
      );
    });

    return {
      success: true,
      message: 'Account reactivated successfully.',
    };
  }

  async resetPassword(id: string, actorAccountId: string) {
    const account = await this.prisma.userAccount.findUnique({
      where: { id },
      select: {
        id: true,
        loginCode: true,
        displayName: true,
        isActive: true,
      },
    });

    if (!account) {
      throw new NotFoundException('Account not found.');
    }

    if (account.loginCode === SYSTEM_ADMIN_LOGIN) {
      throw new ForbiddenException(
        'The system administrator password cannot be reset through this action.',
      );
    }

    if (!account.isActive) {
      throw new ConflictException('Cannot reset password for an inactive account.');
    }

    const temporaryPassword = randomBytes(18).toString('base64url');
    const passwordHash = await argon2.hash(temporaryPassword, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 4,
    });

    await this.prisma.$transaction(async (tx) => {
      await tx.userAccount.update({
        where: { id },
        data: {
          passwordHash,
          mustChangePassword: true,
        },
      });

      await tx.authSession.updateMany({
        where: { userAccountId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await this.recordAudit(
        {
          actorAccountId,
          action: 'ACCOUNT_PASSWORD_RESET',
          targetType: 'UserAccount',
          targetId: id,
          summary: `Reset password for account ${account.loginCode}.`,
          metadata: { mustChangePassword: true },
        },
        tx,
      );
    });

    return {
      success: true,
      loginCode: account.loginCode,
      displayName: account.displayName,
      temporaryPassword,
      message: 'Save the temporary password now. It will not be shown again.',
    };
  }

  async unlockAccount(id: string, actorAccountId: string) {
    const account = await this.prisma.userAccount.findUnique({
      where: { id },
      select: {
        id: true,
        loginCode: true,
        displayName: true,
        failedLoginAttempts: true,
        lockedUntil: true,
      },
    });

    if (!account) {
      throw new NotFoundException('Account not found.');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.userAccount.update({
        where: { id },
        data: {
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      });

      await this.recordAudit(
        {
          actorAccountId,
          action: 'ACCOUNT_UNLOCKED',
          targetType: 'UserAccount',
          targetId: id,
          summary: `Unlocked account ${account.loginCode}.`,
          metadata: {
            previousFailedAttempts: account.failedLoginAttempts,
            previousLockedUntil: account.lockedUntil,
          },
        },
        tx,
      );
    });

    return {
      success: true,
      message: `Account ${account.loginCode} unlocked successfully.`,
    };
  }
}
