import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>();
  return {
    ...actual,
    createWriteStream: vi.fn(() => ({})),
  };
});

vi.mock('node:fs/promises', () => ({
  mkdir: vi.fn().mockResolvedValue(undefined),
  unlink: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('node:stream/promises', () => ({
  pipeline: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('file-type', () => ({
  fileTypeFromBuffer: vi.fn().mockResolvedValue({
    mime: 'application/pdf',
    ext: 'pdf',
  }),
}));

import { fileTypeFromBuffer } from 'file-type';
import { unlink } from 'node:fs/promises';

import { EmployeeFilesService } from './employee-files.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';

describe('EmployeeFilesService audit logging', () => {
  const employeeId = '11111111-1111-4111-8111-111111111111';
  const fileId = '22222222-2222-4222-8222-222222222222';
  const actorAccountId = '33333333-3333-4333-8333-333333333333';

  let service: EmployeeFilesService;
  let prisma: any;

  function file(overrides: Record<string, unknown> = {}) {
    return {
      id: fileId,
      employeeId,
      category: 'DOCUMENT',
      isCurrent: false,
      storageKey: `employees/${employeeId}/${fileId}.pdf`,
      originalName: 'test-document.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 128,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      deletedAt: null,
      ...overrides,
    };
  }

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.EMPLOYEE_UPLOAD_DIR = 'C:\\RCXOS\\test-uploads';

    prisma = {
      employee: {
        findFirst: vi.fn().mockResolvedValue({ id: employeeId }),
      },
      employeeFile: {
        findMany: vi.fn().mockResolvedValue([file()]),
        findFirst: vi.fn().mockResolvedValue(file()),
        create: vi.fn().mockResolvedValue(file()),
        update: vi.fn().mockResolvedValue(file()),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      auditLog: {
        create: vi.fn().mockResolvedValue({ id: 'audit-id' }),
      },
      $queryRaw: vi.fn().mockResolvedValue([{ id: employeeId }]),
      $transaction: vi.fn(async (operation: any) => {
        if (typeof operation === 'function') {
          return operation(prisma);
        }

        return Promise.all(operation);
      }),
    };

    service = new EmployeeFilesService(prisma as unknown as PrismaService);
  });

  it('records a successful document upload without logging its filename or contents', async () => {
    const buffer = Buffer.from('%PDF-test-document-content');

    vi.mocked(fileTypeFromBuffer).mockResolvedValue({
      mime: 'application/pdf',
      ext: 'pdf',
    });

    await service.uploadDocuments(
      employeeId,
      [
        {
          fieldname: 'files',
          originalname: 'confidential-document.pdf',
          encoding: '7bit',
          mimetype: 'application/pdf',
          size: buffer.length,
          buffer,
        },
      ],
      actorAccountId,
    );

    expect(prisma.employeeFile.create).toHaveBeenCalled();

    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorAccountId,
        action: 'EMPLOYEE_FILE_UPLOADED',
        targetType: 'EmployeeFile',
        outcome: 'SUCCESS',
        metadata: expect.objectContaining({
          employeeId,
          category: 'DOCUMENT',
          mimeType: 'application/pdf',
          sizeBytes: buffer.length,
        }),
      }),
    });

    const auditPayload = JSON.stringify(prisma.auditLog.create.mock.calls);
    expect(auditPayload).not.toContain('confidential-document.pdf');
    expect(auditPayload).not.toContain(buffer.toString());
    expect(auditPayload).not.toContain(`employees/${employeeId}/`);
  });

  it('does not record un-necessary audit logs for active file-list access', async () => {
    await service.listFiles(employeeId, actorAccountId);
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it('does not record un-necessary audit logs for archived file-list access', async () => {
    prisma.employeeFile.findMany.mockResolvedValue([
      file({ deletedAt: new Date() }),
    ]);

    await service.listArchivedFiles(employeeId, actorAccountId);
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it('records file access without logging the storage key or filename', async () => {
    await service.getFile(employeeId, fileId, actorAccountId);

    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorAccountId,
        action: 'EMPLOYEE_FILE_ACCESSED',
        targetType: 'EmployeeFile',
        targetId: fileId,
        outcome: 'SUCCESS',
        metadata: {
          employeeId,
          category: 'DOCUMENT',
          archived: false,
        },
      }),
    });

    const auditPayload = JSON.stringify(prisma.auditLog.create.mock.calls);
    expect(auditPayload).not.toContain(file().storageKey);
    expect(auditPayload).not.toContain(file().originalName);
  });

  it('records archived-file access', async () => {
    prisma.employeeFile.findFirst.mockResolvedValue(
      file({ deletedAt: new Date() }),
    );

    await service.getArchivedFile(employeeId, fileId, actorAccountId);

    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorAccountId,
        action: 'EMPLOYEE_FILE_ACCESSED',
        targetType: 'EmployeeFile',
        targetId: fileId,
        metadata: {
          employeeId,
          category: 'DOCUMENT',
          archived: true,
        },
      }),
    });
  });

  it('archives a file and records EMPLOYEE_FILE_ARCHIVED', async () => {
    await service.deleteFile(employeeId, fileId, actorAccountId);

    expect(prisma.employeeFile.update).toHaveBeenCalledWith({
      where: { id: fileId },
      data: expect.objectContaining({
        isCurrent: false,
        deletedAt: expect.any(Date),
      }),
    });

    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorAccountId,
        action: 'EMPLOYEE_FILE_ARCHIVED',
        targetType: 'EmployeeFile',
        targetId: fileId,
        outcome: 'SUCCESS',
        metadata: {
          employeeId,
          category: 'DOCUMENT',
        },
      }),
    });
  });

  it('does not archive a nonexistent file', async () => {
    prisma.employeeFile.findFirst.mockResolvedValue(null);

    await expect(
      service.deleteFile(employeeId, fileId, actorAccountId),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(prisma.employeeFile.update).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it('propagates audit failure during file archival', async () => {
    prisma.auditLog.create.mockRejectedValue(
      new Error('Audit database unavailable'),
    );

    await expect(
      service.deleteFile(employeeId, fileId, actorAccountId),
    ).rejects.toThrow('Audit database unavailable');

    expect(prisma.$transaction).toHaveBeenCalled();
  });

  it('removes a newly written file if the upload transaction fails', async () => {
    prisma.auditLog.create.mockRejectedValue(
      new Error('Audit database unavailable'),
    );

    const buffer = Buffer.from('%PDF-test-document-content');

    await expect(
      service.uploadDocuments(
        employeeId,
        [
          {
            fieldname: 'files',
            originalname: 'test.pdf',
            encoding: '7bit',
            mimetype: 'application/pdf',
            size: buffer.length,
            buffer,
          },
        ],
        actorAccountId,
      ),
    ).rejects.toThrow('Audit database unavailable');

    expect(unlink).toHaveBeenCalled();
  });

  it('rejects uploads when the employee does not exist', async () => {
    prisma.employee.findFirst.mockResolvedValue(null);

    await expect(
      service.uploadDocuments(
        employeeId,
        [
          {
            fieldname: 'files',
            originalname: 'test.pdf',
            encoding: '7bit',
            mimetype: 'application/pdf',
            size: 10,
            buffer: Buffer.from('%PDF-test'),
          },
        ],
        actorAccountId,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(prisma.employeeFile.create).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });
});
