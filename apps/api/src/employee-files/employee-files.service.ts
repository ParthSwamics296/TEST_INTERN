import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, unlink } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import {
  basename,
  dirname,
  extname,
  isAbsolute,
  resolve,
  sep,
} from 'node:path';
import { Readable } from 'node:stream';
import { fileTypeFromBuffer } from 'file-type';

import { EmployeeFileCategory } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { UploadedFile } from './uploaded-file.type.js';
import { EmployeeIdCardService } from './employee-id-card.service.js';

const MAX_PHOTO_SIZE = 5 * 1024 * 1024;
const MAX_DOCUMENT_SIZE = 15 * 1024 * 1024;
const MAX_DOCUMENT_COUNT = 10;

const PHOTO_TYPES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
} as const;

const DOCUMENT_TYPES = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
} as const;

type AllowedMimeType = keyof typeof PHOTO_TYPES | keyof typeof DOCUMENT_TYPES;

@Injectable()
export class EmployeeFilesService {
  private readonly storageRoot: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly idCardService: EmployeeIdCardService,
  ) {
    const configuredPath = process.env.EMPLOYEE_UPLOAD_DIR;

    if (!configuredPath) {
      throw new Error('EMPLOYEE_UPLOAD_DIR is not configured');
    }

    this.storageRoot = resolve(configuredPath);

    if (!isAbsolute(this.storageRoot)) {
      throw new Error('Employee upload directory must be absolute');
    }
  }

  async uploadPhoto(
    employeeId: string,
    file: UploadedFile | undefined,
    actorAccountId: string,
  ) {
    if (!file) {
      throw new BadRequestException('A photo file is required');
    }

    return this.saveFile(
      employeeId,
      file,
      EmployeeFileCategory.PHOTO,
      actorAccountId,
    );
  }

  async uploadDocuments(
    employeeId: string,
    files: UploadedFile[],
    actorAccountId: string,
  ) {
    if (files.length === 0) {
      throw new BadRequestException('At least one document is required');
    }

    if (files.length > MAX_DOCUMENT_COUNT) {
      throw new BadRequestException(
        `A maximum of ${MAX_DOCUMENT_COUNT} documents can be uploaded at once`,
      );
    }

    const saved: Awaited<ReturnType<typeof this.saveFile>>[] = [];

    try {
      for (const file of files) {
        saved.push(
          await this.saveFile(
            employeeId,
            file,
            EmployeeFileCategory.DOCUMENT,
            actorAccountId,
          ),
        );
      }

      return saved;
    } catch (error) {
      await this.rollbackUploadedFiles(
        employeeId,
        saved.map((file) => file.id),
        actorAccountId,
      );

      throw error;
    }
  }

  async listFiles(employeeId: string, _actorAccountId?: string) {
    await this.ensureActiveEmployee(employeeId);

    return this.prisma.employeeFile.findMany({
      where: { employeeId, deletedAt: null },
      select: {
        id: true,
        employeeId: true,
        category: true,
        isCurrent: true,
        originalName: true,
        mimeType: true,
        sizeBytes: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async listArchivedFiles(employeeId: string, _actorAccountId?: string) {
    await this.ensureActiveEmployee(employeeId);

    return this.prisma.employeeFile.findMany({
      where: {
        employeeId,
        deletedAt: { not: null },
      },
      select: {
        id: true,
        employeeId: true,
        category: true,
        isCurrent: true,
        originalName: true,
        mimeType: true,
        sizeBytes: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getArchivedFile(
    employeeId: string,
    fileId: string,
    actorAccountId: string,
  ) {
    await this.ensureActiveEmployee(employeeId);

    const file = await this.prisma.$transaction(async (tx) => {
      const found = await tx.employeeFile.findFirst({
        where: {
          id: fileId,
          employeeId,
          deletedAt: { not: null },
        },
      });

      if (!found) {
        throw new NotFoundException('Archived employee file not found');
      }

      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'EMPLOYEE_FILE_ACCESSED',
          targetType: 'EmployeeFile',
          targetId: found.id,
          outcome: 'SUCCESS',
          summary: 'Archived employee file requested for download',
          metadata: {
            employeeId,
            category: found.category,
            archived: true,
          },
        },
      });

      return found;
    });

    return {
      ...file,
      absolutePath: this.resolveStoragePath(file.storageKey),
    };
  }

  async getCurrentPhoto(employeeId: string, actorAccountId: string) {
    await this.ensureActiveEmployee(employeeId);

    const file = await this.prisma.employeeFile.findFirst({
      where: {
        employeeId,
        category: EmployeeFileCategory.PHOTO,
        isCurrent: true,
        deletedAt: null,
      },
      select: {
        id: true,
        employeeId: true,
        category: true,
        isCurrent: true,
        storageKey: true,
        originalName: true,
        mimeType: true,
        sizeBytes: true,
        createdAt: true,
      },
    });

    if (!file) {
      throw new NotFoundException('Current employee photo not found');
    }

    return {
      file,
      absolutePath: this.resolveStoragePath(file.storageKey),
    };
  }

  async getCurrentIdCard(employeeId: string, actorAccountId: string) {
    await this.ensureActiveEmployee(employeeId);

    const activeCard = await this.prisma.employeeFile.findFirst({
      where: {
        employeeId,
        category: EmployeeFileCategory.ID_CARD,
        isCurrent: true,
        deletedAt: null,
      },
      select: {
        id: true,
        employeeId: true,
        category: true,
        isCurrent: true,
        storageKey: true,
        originalName: true,
        mimeType: true,
        sizeBytes: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (activeCard) {
      return {
        status: 'ACTIVE' as const,
        file: activeCard,
        absolutePath: this.resolveStoragePath(activeCard.storageKey),
      };
    }

    const lastCard = await this.prisma.employeeFile.findFirst({
      where: {
        employeeId,
        category: EmployeeFileCategory.ID_CARD,
      },
      select: {
        id: true,
        employeeId: true,
        category: true,
        isCurrent: true,
        storageKey: true,
        originalName: true,
        mimeType: true,
        sizeBytes: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (lastCard) {
      return {
        status: 'OUTDATED' as const,
        file: lastCard,
        absolutePath: this.resolveStoragePath(lastCard.storageKey),
      };
    }

    return {
      status: 'NONE' as const,
      file: null,
      absolutePath: null,
    };
  }

  async generateIdCard(employeeId: string, actorAccountId: string) {
    await this.ensureActiveEmployee(employeeId);

    const employee = await this.prisma.employee.findFirst({
      where: { id: employeeId, deletedAt: null },
      select: {
        id: true,
        employeeNumber: true,
        name: true,
        role: true,
        personalNumber: true,
        dateOfBirth: true,
        bloodGroup: true,
        joiningDate: true,
      },
    });

    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    const currentPhoto = await this.prisma.employeeFile.findFirst({
      where: {
        employeeId,
        category: EmployeeFileCategory.PHOTO,
        isCurrent: true,
        deletedAt: null,
      },
      select: { storageKey: true },
    });

    const photoAbsolutePath = currentPhoto
      ? this.resolveStoragePath(currentPhoto.storageKey)
      : null;

    const pdfBuffer = await this.idCardService.generatePdf({
      employeeNumber: employee.employeeNumber,
      name: employee.name,
      role: employee.role,
      personalNumber: employee.personalNumber,
      dateOfBirth: employee.dateOfBirth,
      bloodGroup: employee.bloodGroup,
      joiningDate: employee.joiningDate,
      photoAbsolutePath,
    });

    const code = `RCX${String(employee.employeeNumber).padStart(5, '0')}`;
    const storageKey = [
      'employees',
      employeeId,
      `${randomUUID()}.pdf`,
    ].join('/');

    const absolutePath = this.resolveStoragePath(storageKey);
    await mkdir(dirname(absolutePath), { recursive: true });

    await pipeline(
      Readable.from(pdfBuffer),
      createWriteStream(absolutePath, {
        flags: 'wx',
        mode: 0o600,
      }),
    );

    const file = await this.prisma.$transaction(async (tx) => {
      // Void previous active ID cards
      await tx.employeeFile.updateMany({
        where: {
          employeeId,
          category: EmployeeFileCategory.ID_CARD,
          isCurrent: true,
          deletedAt: null,
        },
        data: { isCurrent: false, deletedAt: new Date() },
      });

      const created = await tx.employeeFile.create({
        data: {
          employeeId,
          category: EmployeeFileCategory.ID_CARD,
          isCurrent: true,
          storageKey,
          originalName: `ID_Card_${code}.pdf`,
          mimeType: 'application/pdf',
          sizeBytes: pdfBuffer.length,
        },
        select: {
          id: true,
          employeeId: true,
          category: true,
          isCurrent: true,
          originalName: true,
          mimeType: true,
          sizeBytes: true,
          createdAt: true,
        },
      });

      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'EMPLOYEE_ID_CARD_GENERATED',
          targetType: 'EmployeeFile',
          targetId: created.id,
          outcome: 'SUCCESS',
          summary: `Official ID Card generated for ${code}`,
          metadata: {
            employeeId,
            employeeCode: code,
            category: EmployeeFileCategory.ID_CARD,
          },
        },
      });

      return created;
    });

    return file;
  }

  async getFile(employeeId: string, fileId: string, actorAccountId: string) {
    await this.ensureActiveEmployee(employeeId);

    const file = await this.prisma.$transaction(async (tx) => {
      const found = await tx.employeeFile.findFirst({
        where: {
          id: fileId,
          employeeId,
          deletedAt: null,
        },
      });

      if (!found) {
        throw new NotFoundException('Employee file not found');
      }

      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'EMPLOYEE_FILE_ACCESSED',
          targetType: 'EmployeeFile',
          targetId: found.id,
          outcome: 'SUCCESS',
          summary: 'Employee file requested for download',
          metadata: {
            employeeId,
            category: found.category,
            archived: false,
          },
        },
      });

      return found;
    });

    return {
      ...file,
      absolutePath: this.resolveStoragePath(file.storageKey),
    };
  }

  async deleteFile(employeeId: string, fileId: string, actorAccountId: string) {
    return this.prisma.$transaction(async (tx) => {
      const file = await tx.employeeFile.findFirst({
        where: {
          id: fileId,
          employeeId,
          deletedAt: null,
        },
        select: {
          id: true,
          category: true,
        },
      });

      if (!file) {
        throw new NotFoundException('Employee file not found');
      }

      await tx.employeeFile.update({
        where: { id: fileId },
        data: {
          deletedAt: new Date(),
          isCurrent: false,
        },
      });

      if (file.category === EmployeeFileCategory.PHOTO) {
        await tx.employeeFile.updateMany({
          where: {
            employeeId,
            category: EmployeeFileCategory.ID_CARD,
            isCurrent: true,
            deletedAt: null,
          },
          data: {
            isCurrent: false,
            deletedAt: new Date(),
          },
        });
      }

      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'EMPLOYEE_FILE_ARCHIVED',
          targetType: 'EmployeeFile',
          targetId: fileId,
          outcome: 'SUCCESS',
          summary: 'Employee file archived',
          metadata: {
            employeeId,
            category: file.category,
          },
        },
      });

      return {
        id: fileId,
        archived: true,
      };
    });
  }

  private async rollbackUploadedFiles(
    employeeId: string,
    fileIds: string[],
    actorAccountId: string,
  ) {
    if (fileIds.length === 0) {
      return;
    }

    const storageKeys = await this.prisma.$transaction(async (tx) => {
      const files = await tx.employeeFile.findMany({
        where: {
          id: { in: fileIds },
          employeeId,
        },
        select: {
          id: true,
          storageKey: true,
          category: true,
        },
      });

      for (const file of files) {
        await tx.auditLog.create({
          data: {
            actorAccountId,
            action: 'EMPLOYEE_FILE_UPLOAD_ROLLED_BACK',
            targetType: 'EmployeeFile',
            targetId: file.id,
            outcome: 'SUCCESS',
            summary: 'File removed as part of a failed multi-file upload',
            metadata: {
              employeeId,
              category: file.category,
            },
          },
        });
      }

      await tx.employeeFile.deleteMany({
        where: {
          id: { in: files.map((file) => file.id) },
          employeeId,
        },
      });

      return files.map((file) => file.storageKey);
    });

    await Promise.allSettled(
      storageKeys.map((storageKey) =>
        unlink(this.resolveStoragePath(storageKey)),
      ),
    );
  }

  private async saveFile(
    employeeId: string,
    file: UploadedFile,
    category: EmployeeFileCategory,
    actorAccountId: string,
  ) {
    await this.ensureActiveEmployee(employeeId);

    if (!file.buffer || file.size === 0) {
      throw new BadRequestException('The uploaded file is empty');
    }

    const maxSize =
      category === EmployeeFileCategory.PHOTO
        ? MAX_PHOTO_SIZE
        : MAX_DOCUMENT_SIZE;

    if (file.size > maxSize) {
      throw new BadRequestException(
        `File exceeds the ${Math.floor(maxSize / (1024 * 1024))} MB limit`,
      );
    }

    const detected = await fileTypeFromBuffer(file.buffer);

    if (!detected) {
      throw new BadRequestException('Unsupported or unrecognized file type');
    }

    const allowedTypes: Record<string, string> =
      category === EmployeeFileCategory.PHOTO ? PHOTO_TYPES : DOCUMENT_TYPES;

    const extension = allowedTypes[detected.mime as AllowedMimeType];

    if (!extension) {
      throw new BadRequestException(
        `File type ${detected.mime} is not allowed for ${category.toLowerCase()} uploads`,
      );
    }

    // The client filename and declared MIME type are never used for storage.
    const storageKey = [
      'employees',
      employeeId,
      `${randomUUID()}.${extension}`,
    ].join('/');

    const absolutePath = this.resolveStoragePath(storageKey);
    await mkdir(dirname(absolutePath), { recursive: true });

    try {
      await pipeline(
        Readable.from(file.buffer),
        createWriteStream(absolutePath, {
          flags: 'wx',
          mode: 0o600,
        }),
      );

      const record = await this.prisma.$transaction(async (tx) => {
        if (category === EmployeeFileCategory.PHOTO) {
          const employees = await tx.$queryRaw<Array<{ id: string }>>`
            SELECT "id"
            FROM "Employee"
            WHERE "id" = ${employeeId}::uuid
              AND "deletedAt" IS NULL
            FOR UPDATE
          `;

          if (employees.length === 0) {
            throw new NotFoundException('Active employee not found');
          }

          await tx.employeeFile.updateMany({
            where: {
              employeeId,
              category: EmployeeFileCategory.PHOTO,
              isCurrent: true,
              deletedAt: null,
            },
            data: { isCurrent: false },
          });

          // Void/archive active ID cards when photo is updated
          await tx.employeeFile.updateMany({
            where: {
              employeeId,
              category: EmployeeFileCategory.ID_CARD,
              isCurrent: true,
              deletedAt: null,
            },
            data: { isCurrent: false, deletedAt: new Date() },
          });
        }

        const created = await tx.employeeFile.create({
          data: {
            employeeId,
            category,
            isCurrent: category === EmployeeFileCategory.PHOTO,
            storageKey,
            originalName: sanitizeFilename(file.originalname),
            mimeType: detected.mime,
            sizeBytes: file.size,
          },
          select: {
            id: true,
            employeeId: true,
            category: true,
            isCurrent: true,
            originalName: true,
            mimeType: true,
            sizeBytes: true,
            createdAt: true,
          },
        });

        await tx.auditLog.create({
          data: {
            actorAccountId,
            action: 'EMPLOYEE_FILE_UPLOADED',
            targetType: 'EmployeeFile',
            targetId: created.id,
            outcome: 'SUCCESS',
            summary: 'Employee file uploaded',
            metadata: {
              employeeId,
              category,
              mimeType: detected.mime,
              sizeBytes: file.size,
            },
          },
        });

        return created;
      });

      return record;
    } catch (error) {
      await unlink(absolutePath).catch(() => undefined);
      throw error;
    }
  }

  private async ensureActiveEmployee(employeeId: string) {
    const employee = await this.prisma.employee.findFirst({
      where: { id: employeeId, deletedAt: null },
      select: { id: true },
    });

    if (!employee) {
      throw new NotFoundException('Active employee not found');
    }
  }

  private resolveStoragePath(storageKey: string) {
    const target = resolve(this.storageRoot, ...storageKey.split('/'));
    const allowedPrefix = `${this.storageRoot}${sep}`;

    if (!target.startsWith(allowedPrefix)) {
      throw new BadRequestException('Invalid storage key');
    }

    return target;
  }
}

function sanitizeFilename(filename: string) {
  const safeName = Array.from(basename(filename))
    .filter((character) => {
      const codePoint = character.charCodeAt(0);
      return codePoint > 0x1f && codePoint !== 0x7f;
    })
    .join('')
    .replace(/[<>:"/\\|?*]/g, '_')
    .trim()
    .slice(0, 255);

  return safeName || `upload${extname(filename)}`;
}
