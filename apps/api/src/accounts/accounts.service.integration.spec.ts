import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import argon2 from 'argon2';
import { createHash } from 'node:crypto';

import { AccountsService } from './accounts.service.js';
import { AuthService } from '../auth/auth.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

describe('AccountsService PostgreSQL audit rollback integration', () => {
  let prisma: PrismaService;
  let service: AccountsService;
  let authService: AuthService;

  let actorAccountId: string;
  let targetAccountId: string;
  let originalRoleId: string;
  let replacementRoleId: string;

  const createdAccountIds: string[] = [];
  const createdEmployeeIds: string[] = [];
  const createdRoleIds: string[] = [];
  const createdSessionIds: string[] = [];

  const failureTable = 'RcxosAccountAuditFailure';
  const functionName = 'rcxos_test_reject_account_audit';
  const triggerName = 'rcxos_test_reject_account_audit_trigger';

  const actions = [
    'ACCOUNT_CREATED',
    'ACCOUNT_ROLES_UPDATED',
    'ACCOUNT_DEACTIVATED',
    'ACCOUNT_REACTIVATED',
  ] as const;

  type AccountAuditAction = (typeof actions)[number];

  async function enableAuditFailure(action: AccountAuditAction): Promise<void> {
    await prisma.$executeRaw`
      INSERT INTO "RcxosAccountAuditFailure" ("actorAccountId", "action")
      VALUES (${actorAccountId}::uuid, ${action})
      ON CONFLICT ("actorAccountId", "action") DO NOTHING
    `;
  }

  async function disableAuditFailure(
    action: AccountAuditAction,
  ): Promise<void> {
    await prisma.$executeRaw`
      DELETE FROM "RcxosAccountAuditFailure"
      WHERE "actorAccountId" = ${actorAccountId}::uuid
        AND "action" = ${action}
    `;
  }

  async function createEmployee(name: string) {
    const employee = await prisma.employee.create({
      data: { name },
      select: { id: true },
    });

    createdEmployeeIds.push(employee.id);
    return employee;
  }

  async function createAccount(
    loginCode: string,
    employeeId: string | null = null,
    isActive = true,
  ) {
    const account = await prisma.userAccount.create({
      data: {
        loginCode,
        employeeId,
        displayName: `Integration ${loginCode}`,
        passwordHash: 'integration-test-hash-not-for-login',
        isActive,
        mustChangePassword: false,
      },
      select: { id: true },
    });

    createdAccountIds.push(account.id);
    return account;
  }

  beforeAll(async () => {
    const databaseUrl = process.env.DATABASE_URL;

    if (!databaseUrl) {
      throw new Error(
        'DATABASE_URL must target the dedicated rcxos_test database.',
      );
    }

    const parsedUrl = new URL(databaseUrl);
    const databaseName = decodeURIComponent(
      parsedUrl.pathname.replace(/^\/+/, ''),
    );

    if (databaseName !== 'rcxos_test') {
      throw new Error(
        'Refusing to run account integration tests: DATABASE_URL must target rcxos_test.',
      );
    }

    prisma = new PrismaService();
    await prisma.$connect();

    try {
      await prisma.$executeRawUnsafe(`
        CREATE TABLE "${failureTable}" (
          "actorAccountId" UUID NOT NULL,
          "action" VARCHAR(100) NOT NULL,
          PRIMARY KEY ("actorAccountId", "action")
        )
      `);

      await prisma.$executeRawUnsafe(`
        CREATE OR REPLACE FUNCTION "${functionName}"()
        RETURNS TRIGGER
        LANGUAGE plpgsql
        AS $$
        BEGIN
          IF NEW."actorAccountId" IS NOT NULL
            AND EXISTS (
              SELECT 1
              FROM "${failureTable}" AS failure
              WHERE failure."actorAccountId" = NEW."actorAccountId"
                AND failure."action" = NEW."action"
            )
          THEN
            RAISE EXCEPTION 'Intentional account integration-test audit failure';
          END IF;

          RETURN NEW;
        END;
        $$
      `);

      await prisma.$executeRawUnsafe(`
        CREATE TRIGGER "${triggerName}"
        BEFORE INSERT ON "AuditLog"
        FOR EACH ROW
        EXECUTE FUNCTION "${functionName}"()
      `);

      const actorEmployee = await createEmployee(
        `Account Audit Actor ${Date.now()}`,
      );

      const actor = await createAccount(
        `T${Date.now().toString().slice(-7)}`,
        actorEmployee.id,
      );

      actorAccountId = actor.id;

      const targetEmployee = await createEmployee(
        `Account Audit Target ${Date.now()}`,
      );

      const target = await createAccount(
        `T${(Date.now() + 1).toString().slice(-7)}`,
        targetEmployee.id,
      );

      targetAccountId = target.id;

      const originalRole = await prisma.role.create({
        data: {
          name: `Audit Original ${Date.now()}`,
          description: 'Account audit integration test',
        },
        select: { id: true },
      });

      createdRoleIds.push(originalRole.id);
      originalRoleId = originalRole.id;

      const replacementRole = await prisma.role.create({
        data: {
          name: `Audit Replacement ${Date.now()}`,
          description: 'Account audit integration test',
        },
        select: { id: true },
      });

      createdRoleIds.push(replacementRole.id);
      replacementRoleId = replacementRole.id;

      await prisma.userRole.create({
        data: {
          userAccountId: targetAccountId,
          roleId: originalRoleId,
        },
      });

      const session = await prisma.authSession.create({
        data: {
          userAccountId: targetAccountId,
          tokenHash: `a${Date.now().toString(16).padStart(63, '0')}`.slice(
            0,
            64,
          ),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
        select: { id: true },
      });

      createdSessionIds.push(session.id);

      service = new AccountsService(prisma);
      authService = new AuthService(prisma);
    } catch (error) {
      await prisma
        .$executeRawUnsafe(
          `DROP TRIGGER IF EXISTS "${triggerName}" ON "AuditLog"`,
        )
        .catch(() => undefined);

      await prisma
        .$executeRawUnsafe(`DROP FUNCTION IF EXISTS "${functionName}"()`)
        .catch(() => undefined);

      await prisma
        .$executeRawUnsafe(`DROP TABLE IF EXISTS "${failureTable}"`)
        .catch(() => undefined);

      throw error;
    }
  });

  beforeEach(async () => {
    for (const action of actions) {
      await disableAuditFailure(action);
    }

    await prisma.auditLog.deleteMany({
      where: {
        actorAccountId,
        action: { in: [...actions] },
      },
    });
  });

  afterAll(async () => {
    if (!prisma) return;

    try {
      await prisma
        .$executeRawUnsafe(
          `DROP TRIGGER IF EXISTS "${triggerName}" ON "AuditLog"`,
        )
        .catch(() => undefined);

      await prisma
        .$executeRawUnsafe(`DROP FUNCTION IF EXISTS "${functionName}"()`)
        .catch(() => undefined);

      await prisma
        .$executeRawUnsafe(`DROP TABLE IF EXISTS "${failureTable}"`)
        .catch(() => undefined);

      if (createdSessionIds.length) {
        await prisma.authSession.deleteMany({
          where: { id: { in: createdSessionIds } },
        });
      }

      if (createdAccountIds.length) {
        await prisma.authSession.deleteMany({
          where: { userAccountId: { in: createdAccountIds } },
        });

        await prisma.auditLog.deleteMany({
          where: { actorAccountId: { in: createdAccountIds } },
        });

        await prisma.auditLog.deleteMany({
          where: {
            targetId: { in: createdAccountIds },
            targetType: 'UserAccount',
          },
        });

        await prisma.userAccount.deleteMany({
          where: { id: { in: createdAccountIds } },
        });
      }

      if (createdEmployeeIds.length) {
        await prisma.employeeFile.deleteMany({
          where: { employeeId: { in: createdEmployeeIds } },
        });

        await prisma.employee.deleteMany({
          where: { id: { in: createdEmployeeIds } },
        });
      }

      if (createdRoleIds.length) {
        await prisma.userRole.deleteMany({
          where: { roleId: { in: createdRoleIds } },
        });

        await prisma.rolePermission.deleteMany({
          where: { roleId: { in: createdRoleIds } },
        });

        await prisma.role.deleteMany({
          where: { id: { in: createdRoleIds } },
        });
      }

      if (actorAccountId) {
        await prisma.auditLog.deleteMany({
          where: { actorAccountId },
        });
      }
    } finally {
      await prisma.$disconnect();
    }
  });

  it('rolls back role assignments when the audit insert fails', async () => {
    await enableAuditFailure('ACCOUNT_ROLES_UPDATED');

    try {
      await expect(
        service.updateRoles(
          targetAccountId,
          { roleIds: [replacementRoleId] },
          actorAccountId,
        ),
      ).rejects.toThrow('Intentional account integration-test audit failure');
    } finally {
      await disableAuditFailure('ACCOUNT_ROLES_UPDATED');
    }

    const assignments = await prisma.userRole.findMany({
      where: { userAccountId: targetAccountId },
      select: { roleId: true },
    });

    expect(assignments.map(({ roleId }) => roleId)).toEqual([originalRoleId]);

    const audit = await prisma.auditLog.findFirst({
      where: {
        actorAccountId,
        action: 'ACCOUNT_ROLES_UPDATED',
        targetId: targetAccountId,
      },
    });

    expect(audit).toBeNull();
  });

  it('serializes concurrent role deletion and account assignment safely', async () => {
    const [assignmentResult, deletionResult] = await Promise.allSettled([
      service.updateRoles(
        targetAccountId,
        { roleIds: [replacementRoleId] },
        actorAccountId,
      ),
      service.deleteRole(replacementRoleId, actorAccountId),
    ]);

    const role = await prisma.role.findUnique({
      where: { id: replacementRoleId },
      select: { id: true },
    });

    const assignments = await prisma.userRole.findMany({
      where: { userAccountId: targetAccountId },
      select: { roleId: true },
    });
    const assignedRoleIds = assignments.map(({ roleId }) => roleId);

    if (role) {
      // Assignment won the race; deletion must see the assignment and fail.
      expect(assignmentResult.status).toBe('fulfilled');
      expect(deletionResult.status).toBe('rejected');
      expect(assignedRoleIds).toEqual([replacementRoleId]);
    } else {
      // Deletion won the race; assignment must roll back to the prior role.
      expect(deletionResult.status).toBe('fulfilled');
      expect(assignmentResult.status).toBe('rejected');
      expect(assignedRoleIds).toEqual([originalRoleId]);
    }
  });

  it('rolls back account creation when the audit insert fails', async () => {
    const employee = await createEmployee(
      `Account Creation Rollback ${Date.now()}`,
    );

    await enableAuditFailure('ACCOUNT_CREATED');

    try {
      await expect(
        service.createAccount(
          {
            employeeId: employee.id,
            roleIds: [originalRoleId],
            displayName: 'Must Roll Back',
          },
          actorAccountId,
        ),
      ).rejects.toThrow('Intentional account integration-test audit failure');
    } finally {
      await disableAuditFailure('ACCOUNT_CREATED');
    }

    const storedAccount = await prisma.userAccount.findUnique({
      where: { employeeId: employee.id },
    });

    expect(storedAccount).toBeNull();
  });

  it('rolls back deactivation and session revocation when the audit insert fails', async () => {
    await enableAuditFailure('ACCOUNT_DEACTIVATED');

    try {
      await expect(
        service.deactivateAccount(targetAccountId, actorAccountId),
      ).rejects.toThrow('Intentional account integration-test audit failure');
    } finally {
      await disableAuditFailure('ACCOUNT_DEACTIVATED');
    }

    const account = await prisma.userAccount.findUnique({
      where: { id: targetAccountId },
      select: { isActive: true },
    });

    const sessions = await prisma.authSession.findMany({
      where: { userAccountId: targetAccountId },
      select: { revokedAt: true },
    });

    expect(account?.isActive).toBe(true);
    expect(sessions.length).toBeGreaterThan(0);
    expect(sessions.every((session) => session.revokedAt === null)).toBe(true);
  });

  it('rolls back reactivation when the audit insert fails', async () => {
    await prisma.userAccount.update({
      where: { id: targetAccountId },
      data: { isActive: false },
    });

    await enableAuditFailure('ACCOUNT_REACTIVATED');

    try {
      await expect(
        service.reactivateAccount(targetAccountId, actorAccountId),
      ).rejects.toThrow('Intentional account integration-test audit failure');
    } finally {
      await disableAuditFailure('ACCOUNT_REACTIVATED');
    }

    const account = await prisma.userAccount.findUnique({
      where: { id: targetAccountId },
      select: { isActive: true },
    });

    expect(account?.isActive).toBe(false);
  });

  it('leaves no usable session when login races with account deactivation', async () => {
    const employee = await createEmployee(
      `Login Deactivation Race ${Date.now()}`,
    );

    const loginCode = `R${Date.now().toString().slice(-7)}`;
    const password = 'Integration-Race-Password-2026!';
    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 4,
    });

    const account = await prisma.userAccount.create({
      data: {
        employeeId: employee.id,
        loginCode,
        displayName: 'Login Deactivation Race',
        passwordHash,
        isActive: true,
        mustChangePassword: false,
      },
      select: { id: true },
    });

    createdAccountIds.push(account.id);

    const results = await Promise.allSettled([
      authService.login({ loginCode, password }),
      service.deactivateAccount(account.id, actorAccountId),
    ]);

    expect(results[1].status).toBe('fulfilled');

    const storedAccount = await prisma.userAccount.findUnique({
      where: { id: account.id },
      select: { isActive: true },
    });

    expect(storedAccount?.isActive).toBe(false);

    const loginResult = results[0];

    if (loginResult.status === 'fulfilled') {
      const tokenHash = createHash('sha256')
        .update(loginResult.value.token)
        .digest('hex');

      const usableSession = await prisma.authSession.findFirst({
        where: {
          userAccountId: account.id,
          tokenHash,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
      });

      expect(usableSession).toBeNull();
    } else {
      expect(loginResult.reason).toBeDefined();
    }

    const activeSessions = await prisma.authSession.findMany({
      where: {
        userAccountId: account.id,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { id: true },
    });

    expect(activeSessions).toHaveLength(0);
  });
});
