import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { EmployeesService } from './employees.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

describe('EmployeesService PostgreSQL integration', () => {
  let prisma: PrismaService;
  let service: EmployeesService;
  let actorAccountId: string | undefined;

  const createdEmployeeIds: string[] = [];

  const failureTableName = 'RcxosIntegrationAuditFailure';
  const triggerFunctionName = 'rcxos_test_reject_employee_audit';
  const triggerName = 'rcxos_test_reject_employee_audit_trigger';

  type EmployeeAuditAction = 'EMPLOYEE_CREATED' | 'EMPLOYEE_UPDATED';

  async function enableAuditFailure(
    action: EmployeeAuditAction,
  ): Promise<void> {
    if (!actorAccountId) {
      throw new Error('Integration test actor was not initialized.');
    }

    await prisma.$executeRaw`
      INSERT INTO "RcxosIntegrationAuditFailure"
        ("actorAccountId", "action")
      VALUES
        (${actorAccountId}::uuid, ${action})
      ON CONFLICT ("actorAccountId", "action") DO NOTHING
    `;
  }

  async function disableAuditFailure(
    action: EmployeeAuditAction,
  ): Promise<void> {
    if (!actorAccountId) {
      return;
    }

    await prisma.$executeRaw`
      DELETE FROM "RcxosIntegrationAuditFailure"
      WHERE "actorAccountId" = ${actorAccountId}::uuid
        AND "action" = ${action}
    `;
  }

  beforeAll(async () => {
    const databaseUrl = process.env.DATABASE_URL;

    if (!databaseUrl) {
      throw new Error(
        'DATABASE_URL must target the dedicated rcxos_test database.',
      );
    }

    const parsedUrl = new URL(databaseUrl);
    const databaseName = parsedUrl.pathname.replace(/^\/+/, '');

    if (databaseName !== 'rcxos_test') {
      throw new Error(
        'Refusing to run integration tests: DATABASE_URL must target rcxos_test.',
      );
    }

    prisma = new PrismaService();
    await prisma.$connect();

    service = new EmployeesService(prisma);

    const actor = await prisma.userAccount.create({
      data: {
        loginCode: `T${Date.now().toString().slice(-7)}`,
        passwordHash: 'integration-test-hash-not-for-login',
        isActive: true,
        mustChangePassword: false,
      },
      select: { id: true },
    });

    actorAccountId = actor.id;

    await prisma.$executeRawUnsafe(`
      CREATE TABLE "${failureTableName}" (
        "actorAccountId" UUID NOT NULL,
        "action" VARCHAR(100) NOT NULL,
        PRIMARY KEY ("actorAccountId", "action")
      )
    `);

    await prisma.$executeRawUnsafe(`
      CREATE OR REPLACE FUNCTION "${triggerFunctionName}"()
      RETURNS TRIGGER
      LANGUAGE plpgsql
      AS $$
      BEGIN
        IF NEW."actorAccountId" IS NOT NULL
          AND EXISTS (
            SELECT 1
            FROM "${failureTableName}" AS failure
            WHERE failure."actorAccountId" = NEW."actorAccountId"
              AND failure."action" = NEW."action"
          )
        THEN
          RAISE EXCEPTION 'Intentional integration-test audit failure';
        END IF;

        RETURN NEW;
      END;
      $$
    `);

    await prisma.$executeRawUnsafe(`
      CREATE TRIGGER "${triggerName}"
      BEFORE INSERT ON "AuditLog"
      FOR EACH ROW
      EXECUTE FUNCTION "${triggerFunctionName}"()
    `);
  });

  beforeEach(async () => {
    if (!actorAccountId) {
      throw new Error('Integration test actor was not initialized.');
    }

    await prisma.$executeRaw`
      DELETE FROM "RcxosIntegrationAuditFailure"
      WHERE "actorAccountId" = ${actorAccountId}::uuid
    `;

    await prisma.auditLog.deleteMany({
      where: {
        actorAccountId,
        action: {
          in: [
            'EMPLOYEE_CREATED',
            'EMPLOYEE_UPDATED',
            'EMPLOYEE_ARCHIVED',
            'EMPLOYEE_RESTORED',
          ],
        },
      },
    });
  });

  afterAll(async () => {
    if (!prisma) {
      return;
    }

    try {
      await prisma.$executeRawUnsafe(
        `DROP TRIGGER IF EXISTS "${triggerName}" ON "AuditLog"`,
      );

      await prisma.$executeRawUnsafe(
        `DROP FUNCTION IF EXISTS "${triggerFunctionName}"()`,
      );

      await prisma.$executeRawUnsafe(
        `DROP TABLE IF EXISTS "${failureTableName}"`,
      );

      if (createdEmployeeIds.length > 0) {
        await prisma.employeeFile.deleteMany({
          where: {
            employeeId: { in: createdEmployeeIds },
          },
        });

        await prisma.employee.deleteMany({
          where: {
            id: { in: createdEmployeeIds },
          },
        });
      }

      if (actorAccountId) {
        await prisma.auditLog.deleteMany({
          where: { actorAccountId },
        });

        await prisma.userAccount.delete({
          where: { id: actorAccountId },
        });
      }
    } finally {
      await prisma.$disconnect();
    }
  });

  it('commits an employee and its audit record together', async () => {
    if (!actorAccountId) {
      throw new Error('Integration test actor was not initialized.');
    }

    const employee = await service.create(
      { name: `Integration Test ${Date.now()}` } as any,
      false,
      actorAccountId,
    );

    const employeeId = employee.id as string;
    createdEmployeeIds.push(employeeId);

    const storedEmployee = await prisma.employee.findUnique({
      where: { id: employeeId },
    });

    const audit = await prisma.auditLog.findFirst({
      where: {
        actorAccountId,
        action: 'EMPLOYEE_CREATED',
        targetId: employeeId,
      },
    });

    expect(storedEmployee).not.toBeNull();
    expect(audit).not.toBeNull();
    expect(audit?.outcome).toBe('SUCCESS');
  });

  it('rolls back employee creation when the service audit insert fails', async () => {
    if (!actorAccountId) {
      throw new Error('Integration test actor was not initialized.');
    }

    const name = `Rollback Service Create ${Date.now()}`;

    await enableAuditFailure('EMPLOYEE_CREATED');

    try {
      await expect(
        service.create({ name } as any, false, actorAccountId),
      ).rejects.toThrow('Intentional integration-test audit failure');
    } finally {
      await disableAuditFailure('EMPLOYEE_CREATED');
    }

    const storedEmployee = await prisma.employee.findFirst({
      where: { name },
    });

    const audit = await prisma.auditLog.findFirst({
      where: {
        actorAccountId,
        action: 'EMPLOYEE_CREATED',
      },
    });

    expect(storedEmployee).toBeNull();
    expect(audit).toBeNull();
  });

  it('rolls back employee updates when the service audit insert fails', async () => {
    if (!actorAccountId) {
      throw new Error('Integration test actor was not initialized.');
    }

    const employee = await service.create(
      { name: `Before Failed Service Update ${Date.now()}` } as any,
      false,
      actorAccountId,
    );

    const employeeId = employee.id as string;
    createdEmployeeIds.push(employeeId);

    const originalName = employee.name;

    await enableAuditFailure('EMPLOYEE_UPDATED');

    try {
      await expect(
        service.update(
          employeeId,
          { name: 'After Failed Service Update' } as any,
          false,
          actorAccountId,
        ),
      ).rejects.toThrow('Intentional integration-test audit failure');
    } finally {
      await disableAuditFailure('EMPLOYEE_UPDATED');
    }

    const storedEmployee = await prisma.employee.findUnique({
      where: { id: employeeId },
      select: { name: true },
    });

    const audit = await prisma.auditLog.findFirst({
      where: {
        actorAccountId,
        action: 'EMPLOYEE_UPDATED',
        targetId: employeeId,
      },
    });

    expect(storedEmployee?.name).toBe(originalName);
    expect(audit).toBeNull();
  });

  it('persists the employee update and audit record when both succeed', async () => {
    if (!actorAccountId) {
      throw new Error('Integration test actor was not initialized.');
    }

    const employee = await service.create(
      { name: `Before Successful Update ${Date.now()}` } as any,
      false,
      actorAccountId,
    );

    const employeeId = employee.id as string;
    createdEmployeeIds.push(employeeId);

    await service.update(
      employeeId,
      { name: 'After Successful Update' } as any,
      false,
      actorAccountId,
    );

    const storedEmployee = await prisma.employee.findUnique({
      where: { id: employeeId },
      select: { name: true },
    });

    const audit = await prisma.auditLog.findFirst({
      where: {
        actorAccountId,
        action: 'EMPLOYEE_UPDATED',
        targetId: employeeId,
      },
    });

    expect(storedEmployee?.name).toBe('After Successful Update');
    expect(audit).not.toBeNull();
    expect(audit?.outcome).toBe('SUCCESS');
  });
});
