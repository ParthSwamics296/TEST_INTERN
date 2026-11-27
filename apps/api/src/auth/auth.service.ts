import { Injectable, UnauthorizedException } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import argon2 from 'argon2';

import { PrismaService } from '../prisma/prisma.service.js';
import type { LoginDto } from './dto/login.dto.js';

export const DEFAULT_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days fallback
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;
const SYSTEM_ADMIN_LOGIN = 'RCX00000';

export function parseDurationToMs(
  val: string | undefined,
  fallbackMs: number = DEFAULT_SESSION_TTL_MS,
): number {
  if (!val || typeof val !== 'string') return fallbackMs;
  const trimmed = val.trim().toLowerCase();
  if (!trimmed) return fallbackMs;

  const match = trimmed.match(
    /^(\d+(?:\.\d+)?)\s*(d|day|days|h|hr|hrs|hour|hours|m|min|mins|minute|minutes|s|sec|secs|second|seconds|ms)?$/,
  );

  if (match) {
    const amount = parseFloat(match[1]);
    const unit = match[2] || 'h';
    switch (unit) {
      case 'd':
      case 'day':
      case 'days':
        return Math.round(amount * 24 * 60 * 60 * 1000);
      case 'h':
      case 'hr':
      case 'hrs':
      case 'hour':
      case 'hours':
        return Math.round(amount * 60 * 60 * 1000);
      case 'm':
      case 'min':
      case 'mins':
      case 'minute':
      case 'minutes':
        return Math.round(amount * 60 * 1000);
      case 's':
      case 'sec':
      case 'secs':
      case 'second':
      case 'seconds':
        return Math.round(amount * 1000);
      case 'ms':
        return Math.round(amount);
    }
  }

  const parsed = Number(trimmed);
  if (!Number.isNaN(parsed) && parsed > 0) {
    return parsed > 10000 ? Math.round(parsed) : Math.round(parsed * 60 * 60 * 1000);
  }

  return fallbackMs;
}

export function getSessionTtlMs(): number {
  const envVal =
    process.env.SESSION_TTL ??
    process.env.AUTH_SESSION_TTL ??
    (process.env.SESSION_TTL_DAYS ? `${process.env.SESSION_TTL_DAYS}d` : undefined) ??
    (process.env.SESSION_TTL_HOURS ? `${process.env.SESSION_TTL_HOURS}h` : undefined);

  return parseDurationToMs(envVal, DEFAULT_SESSION_TTL_MS);
}

export type LoginResult = {
  token: string;
  expiresAt: Date;
  user: {
    accountId: string;
    loginCode: string;
    displayName: string;
    employeeId: string | null;
    employeeCode: string | null;
    employeeName: string | null;
    employeeRole: string | null;
    isSystemAccount: boolean;
    roles: string[];
    permissions: string[];
    mustChangePassword: boolean;
  };
};

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  private async recordAudit(
    event: {
      actorAccountId?: string | null;
      action: string;
      targetType?: string | null;
      targetId?: string | null;
      outcome: 'SUCCESS' | 'FAILURE';
      summary: string;
      ipAddress?: string;
      userAgent?: string;
    },
    tx?: Parameters<Parameters<PrismaService['$transaction']>[0]>[0],
  ) {
    const data = {
      actorAccountId: event.actorAccountId ?? null,
      action: event.action,
      targetType: event.targetType ?? null,
      targetId: event.targetId ?? null,
      outcome: event.outcome,
      summary: event.summary,
      ipAddress: event.ipAddress?.slice(0, 45) ?? null,
      userAgent: event.userAgent?.slice(0, 500) ?? null,
    };

    if (tx) {
      await tx.auditLog.create({ data });
      return;
    }

    await this.prisma.auditLog.create({ data });
  }

  async login(
    dto: LoginDto,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<LoginResult> {
    const loginCode = dto.loginCode.trim().toUpperCase();

    const account = await this.prisma.userAccount.findUnique({
      where: { loginCode },
      select: {
        id: true,
        loginCode: true,
        displayName: true,
        passwordHash: true,
        isActive: true,
        mustChangePassword: true,
        failedLoginAttempts: true,
        lockedUntil: true,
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
                    permission: { select: { key: true } },
                  },
                },
              },
            },
          },
        },
      },
    });

    const employee = account?.employee;

    if (
      !account ||
      !account.isActive ||
      (employee != null &&
        (employee.deletedAt != null ||
          ('leavingDate' in employee && employee.leavingDate != null))) ||
      (employee == null && account.loginCode !== SYSTEM_ADMIN_LOGIN)
    ) {
      await this.recordAudit({
        action: 'LOGIN_FAILED',
        targetType: 'UserAccount',
        targetId: account?.id ?? null,
        outcome: 'FAILURE',
        summary: 'Login rejected because the account is unavailable.',
        ipAddress,
        userAgent,
      });

      throw new UnauthorizedException('Invalid login ID or password');
    }

    const now = new Date();

    if (account.lockedUntil && account.lockedUntil > now) {
      await this.recordAudit({
        actorAccountId: account.id,
        action: 'LOGIN_BLOCKED',
        targetType: 'UserAccount',
        targetId: account.id,
        outcome: 'FAILURE',
        summary: 'Login blocked because the account is temporarily locked.',
        ipAddress,
        userAgent,
      });

      throw new UnauthorizedException(
        'Account temporarily locked. Please try again later.',
      );
    }

    const passwordMatches = await argon2.verify(
      account.passwordHash,
      dto.password,
    );

    if (!passwordMatches) {
      await this.prisma.$transaction(async (tx) => {
        const updated = await tx.$queryRaw<
          Array<{ failedLoginAttempts: number }>
        >`
          UPDATE "UserAccount"
          SET
            "failedLoginAttempts" = "failedLoginAttempts" + 1,
            "lockedUntil" = CASE
              WHEN "failedLoginAttempts" + 1 >= ${MAX_FAILED_ATTEMPTS}
                THEN ${new Date(now.getTime() + LOCK_DURATION_MS)}
              ELSE "lockedUntil"
            END,
            "updatedAt" = NOW()
          WHERE "id" = ${account.id}::uuid
            AND "isActive" = TRUE
          RETURNING "failedLoginAttempts"
        `;

        if (updated.length === 0) {
          throw new UnauthorizedException('Invalid login ID or password');
        }

        const attempts = updated[0].failedLoginAttempts;
        const isLocked = attempts >= MAX_FAILED_ATTEMPTS;

        await tx.auditLog.create({
          data: {
            actorAccountId: account.id,
            action: isLocked ? 'LOGIN_LOCKED' : 'LOGIN_FAILED',
            targetType: 'UserAccount',
            targetId: account.id,
            outcome: 'FAILURE',
            summary: isLocked
              ? 'Account locked after reaching the failed login limit.'
              : 'Login rejected because the password was incorrect.',
            ipAddress: ipAddress?.slice(0, 45) ?? null,
            userAgent: userAgent?.slice(0, 500) ?? null,
            metadata: {
              failedAttempts: attempts,
              locked: isLocked,
            },
          },
        });
      });

      throw new UnauthorizedException('Invalid login ID or password');
    }

    const token = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const sessionTtlMs = getSessionTtlMs();
    const expiresAt = new Date(now.getTime() + sessionTtlMs);

    const isSystemAccount = account.loginCode === SYSTEM_ADMIN_LOGIN;

    const permissions = isSystemAccount
      ? (
          await this.prisma.permission.findMany({
            select: { key: true },
            orderBy: { key: 'asc' },
          })
        ).map(({ key }) => key)
      : [
          ...new Set(
            account.roles.flatMap(({ role }) =>
              role.permissions.map(({ permission }) => permission.key),
            ),
          ),
        ];

    await this.prisma.$transaction(async (tx) => {
      // This conditional write locks the account row before a session is
      // created. If deactivation or a password change won the race, the
      // update affects zero rows and the entire transaction is aborted.
      const accountUpdate = await tx.userAccount.updateMany({
        where: {
          id: account.id,
          isActive: true,
          passwordHash: account.passwordHash,
        },
        data: {
          failedLoginAttempts: 0,
          lockedUntil: null,
          lastLoginAt: now,
        },
      });

      if (accountUpdate.count !== 1) {
        throw new UnauthorizedException('Invalid login ID or password');
      }

      await tx.authSession.create({
        data: {
          userAccountId: account.id,
          tokenHash,
          expiresAt,
          ipAddress: ipAddress?.slice(0, 45),
          userAgent: userAgent?.slice(0, 500),
        },
      });

      await tx.auditLog.create({
        data: {
          actorAccountId: account.id,
          action: 'LOGIN_SUCCEEDED',
          targetType: 'UserAccount',
          targetId: account.id,
          outcome: 'SUCCESS',
          summary: 'User signed in successfully.',
          ipAddress: ipAddress?.slice(0, 45) ?? null,
          userAgent: userAgent?.slice(0, 500) ?? null,
        },
      });
    });

    const employeeCode = employee
      ? `RCX${String(employee.employeeNumber).padStart(5, '0')}`
      : null;

    return {
      token,
      expiresAt,
      user: {
        accountId: account.id,
        loginCode: account.loginCode,
        displayName:
          account.displayName ?? employee?.name ?? 'System Administrator',
        employeeId: employee?.id ?? null,
        employeeCode,
        employeeName: employee?.name ?? null,
        employeeRole: employee?.role ?? null,
        isSystemAccount: isSystemAccount || employee === null,
        roles: account.roles.map(({ role }) => role.name),
        permissions,
        mustChangePassword: account.mustChangePassword,
      },
    };
  }

  async logout(token: string | undefined): Promise<void> {
    if (!token || !/^[a-f0-9]{64}$/i.test(token)) {
      return;
    }

    const tokenHash = createHash('sha256').update(token).digest('hex');

    const session = await this.prisma.authSession.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        userAccountId: true,
        revokedAt: true,
      },
    });

    if (!session || session.revokedAt !== null) {
      return;
    }

    await this.prisma.$transaction(async (tx) => {
      const revoked = await tx.authSession.updateMany({
        where: {
          tokenHash,
          revokedAt: null,
        },
        data: {
          revokedAt: new Date(),
        },
      });

      if (revoked.count === 0) {
        return;
      }

      await tx.auditLog.create({
        data: {
          actorAccountId: session.userAccountId,
          action: 'LOGOUT',
          targetType: 'AuthSession',
          targetId: session.id,
          outcome: 'SUCCESS',
          summary: 'User signed out.',
        },
      });
    });
  }

  async changePassword(
    accountId: string,
    currentPassword: string,
    newPassword: string,
    currentToken: string | undefined,
  ): Promise<void> {
    const account = await this.prisma.userAccount.findUnique({
      where: { id: accountId },
      select: {
        id: true,
        passwordHash: true,
        isActive: true,
      },
    });

    if (!account || !account.isActive) {
      throw new UnauthorizedException('Account is not available');
    }

    const matches = await argon2.verify(account.passwordHash, currentPassword);

    if (!matches) {
      await this.recordAudit({
        actorAccountId: account.id,
        action: 'PASSWORD_CHANGE_FAILED',
        targetType: 'UserAccount',
        targetId: account.id,
        outcome: 'FAILURE',
        summary:
          'Password change rejected because the current password was incorrect.',
      });

      throw new UnauthorizedException('Current password is incorrect');
    }

    if (newPassword.length < 12 || newPassword.length > 128) {
      throw new UnauthorizedException(
        'New password must be between 12 and 128 characters',
      );
    }

    if (currentPassword === newPassword) {
      throw new UnauthorizedException(
        'New password must be different from the current password',
      );
    }

    const passwordHash = await argon2.hash(newPassword, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 4,
    });

    const currentTokenHash =
      currentToken && /^[a-f0-9]{64}$/i.test(currentToken)
        ? createHash('sha256').update(currentToken).digest('hex')
        : null;

    await this.prisma.$transaction(async (tx) => {
      const accountUpdate = await tx.userAccount.updateMany({
        where: {
          id: account.id,
          isActive: true,
          passwordHash: account.passwordHash,
        },
        data: {
          passwordHash,
          mustChangePassword: false,
          passwordChangedAt: new Date(),
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      });

      if (accountUpdate.count !== 1) {
        throw new UnauthorizedException(
          'Account changed during password update. Please sign in again.',
        );
      }

      const revokedSessions = await tx.authSession.updateMany({
        where: {
          userAccountId: account.id,
          revokedAt: null,
          ...(currentTokenHash ? { tokenHash: { not: currentTokenHash } } : {}),
        },
        data: { revokedAt: new Date() },
      });

      await tx.auditLog.create({
        data: {
          actorAccountId: account.id,
          action: 'PASSWORD_CHANGED',
          targetType: 'UserAccount',
          targetId: account.id,
          outcome: 'SUCCESS',
          summary: 'Account password changed successfully.',
          metadata: {
            otherSessionsRevoked: revokedSessions.count,
          },
        },
      });
    });
  }
}
