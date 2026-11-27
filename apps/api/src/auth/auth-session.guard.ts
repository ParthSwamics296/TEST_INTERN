import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthenticatedUser } from './auth.types.js';

export type AuthenticatedRequest = Request & {
  authUser?: AuthenticatedUser;
  isApiKeyAuth?: boolean;
};

const SYSTEM_ADMIN_LOGIN = 'RCX00000';

@Injectable()
export class AuthSessionGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = request.cookies?.rcxos_session;

    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/i.test(token)) {
      throw new UnauthorizedException('Authentication required');
    }

    const tokenHash = createHash('sha256').update(token).digest('hex');

    const session = await this.prisma.authSession.findFirst({
      where: {
        tokenHash,
        revokedAt: null,
        expiresAt: { gt: new Date() },
        userAccount: {
          isActive: true,
        },
      },
      select: {
        userAccount: {
          select: {
            id: true,
            loginCode: true,
            displayName: true,
            mustChangePassword: true,
            employee: {
              select: {
                id: true,
                employeeNumber: true,
                name: true,
                role: true,
                deletedAt: true,
                leavingDate: true,
              },
            },
            roles: {
              select: {
                role: {
                  select: {
                    name: true,
                    permissions: {
                      select: {
                        permission: {
                          select: { key: true },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!session) {
      throw new UnauthorizedException('Session is invalid or expired');
    }

    const account = session.userAccount;
    const employee = account.employee;
    const isSystemAccount = account.loginCode === SYSTEM_ADMIN_LOGIN;

    if (
      (employee !== null &&
        (employee.deletedAt !== null || employee.leavingDate !== null)) ||
      (employee === null && !isSystemAccount)
    ) {
      throw new UnauthorizedException('Account is no longer valid');
    }

    const roleAssignments = account.roles;

    const permissions = isSystemAccount
      ? (
          await this.prisma.permission.findMany({
            select: { key: true },
            orderBy: { key: 'asc' },
          })
        ).map(({ key }) => key)
      : [
          ...new Set(
            roleAssignments.flatMap(({ role }) =>
              role.permissions.map(({ permission }) => permission.key),
            ),
          ),
        ];

    request.authUser = {
      accountId: account.id,
      loginCode: account.loginCode,
      displayName:
        account.displayName ?? employee?.name ?? 'System Administrator',
      employeeId: employee?.id ?? null,
      employeeCode: employee
        ? `RCX${String(employee.employeeNumber).padStart(5, '0')}`
        : null,
      employeeName: employee?.name ?? null,
      employeeRole: employee?.role ?? null,
      isSystemAccount,
      mustChangePassword: account.mustChangePassword,
      roles: roleAssignments.map(({ role }) => role.name),
      permissions,
    };

    return true;
  }
}
