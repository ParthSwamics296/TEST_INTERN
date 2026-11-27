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

import { LeadActivityType, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { UploadedFile } from '../employee-files/uploaded-file.type.js';

const MAX_FILE_SIZE = 25 * 1024 * 1024; // 25 MB

const ALLOWED_MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'text/plain': 'txt',
  'text/csv': 'csv',
};

function formatLeadFile<T extends { sizeBytes: bigint }>(file: T) {
  return {
    ...file,
    sizeBytes: Number(file.sizeBytes),
  };
}

@Injectable()
export class CrmFilesService {
  private readonly storageRoot: string;

  constructor(private readonly prisma: PrismaService) {
    const configuredPath =
      process.env.LEAD_UPLOAD_DIR ||
      process.env.EMPLOYEE_UPLOAD_DIR ||
      (process.platform === 'win32'
        ? 'C:/RCXLight/RCXOS-data/uploads'
        : '/tmp/rcxos-uploads');

    this.storageRoot = resolve(configuredPath);

    if (!isAbsolute(this.storageRoot)) {
      throw new Error('Upload directory must be an absolute path');
    }
  }

  async uploadFile(
    leadId: string,
    file: UploadedFile,
    category: string = 'DOCUMENT',
    actorAccountId: string,
  ) {
    const lead = await this.prisma.lead.findUnique({
      where: { id: leadId },
      select: { id: true, name: true, deletedAt: true },
    });

    if (!lead || lead.deletedAt !== null) {
      throw new NotFoundException('Active lead not found.');
    }

    if (!file || !file.buffer) {
      throw new BadRequestException('A file buffer is required for upload.');
    }

    if (file.size > MAX_FILE_SIZE) {
      throw new BadRequestException('File exceeds the 25 MB limit.');
    }

    let detectedMime = file.mimetype;
    let extension = 'bin';

    const detected = await fileTypeFromBuffer(file.buffer);
    if (detected) {
      detectedMime = detected.mime;
      extension = ALLOWED_MIME_EXTENSIONS[detected.mime] || detected.ext;
    } else {
      // Fallback for plain text or csv
      if (file.mimetype === 'text/plain') {
        extension = 'txt';
        detectedMime = 'text/plain';
      } else if (file.mimetype === 'text/csv') {
        extension = 'csv';
        detectedMime = 'text/csv';
      } else {
        throw new BadRequestException('Unsupported or unrecognized file type.');
      }
    }

    const storageKey = ['leads', leadId, `${randomUUID()}.${extension}`].join('/');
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
        const created = await tx.leadFile.create({
          data: {
            leadId,
            category: category.toUpperCase(),
            storageKey,
            originalName: sanitizeFilename(file.originalname),
            mimeType: detectedMime,
            sizeBytes: BigInt(file.size),
            uploadedByAccountId: actorAccountId,
            updatedByAccountId: actorAccountId,
          },
          include: {
            uploadedBy: {
              select: { id: true, loginCode: true, displayName: true },
            },
          },
        });

        await tx.leadActivity.create({
          data: {
            leadId,
            type: LeadActivityType.FILE_UPLOADED,
            note: `Uploaded file "${created.originalName}" (${created.category})`,
            metadata: {
              fileId: created.id,
              originalName: created.originalName,
              mimeType: created.mimeType,
              sizeBytes: Number(created.sizeBytes),
              category: created.category,
            },
            createdByAccountId: actorAccountId,
          },
        });

        await tx.auditLog.create({
          data: {
            actorAccountId,
            action: 'LEAD_FILE_UPLOADED',
            targetType: 'LeadFile',
            targetId: created.id,
            outcome: 'SUCCESS',
            summary: `Uploaded file "${created.originalName}" for lead "${lead.name}"`,
            metadata: {
              leadId,
              originalName: created.originalName,
              sizeBytes: Number(created.sizeBytes),
              category: created.category,
            },
          },
        });

        return created;
      });

      return formatLeadFile(record);
    } catch (error) {
      await unlink(absolutePath).catch(() => undefined);
      throw error;
    }
  }

  async replaceFile(
    leadId: string,
    fileId: string,
    file: UploadedFile,
    actorAccountId: string,
  ) {
    const lead = await this.prisma.lead.findUnique({
      where: { id: leadId },
      select: { id: true, name: true, deletedAt: true },
    });

    if (!lead || lead.deletedAt !== null) {
      throw new NotFoundException('Active lead not found.');
    }

    if (!file || !file.buffer) {
      throw new BadRequestException('A file buffer is required for upload.');
    }

    if (file.size > MAX_FILE_SIZE) {
      throw new BadRequestException('File exceeds the 25 MB limit.');
    }

    const existingFile = await this.prisma.leadFile.findFirst({
      where: { id: fileId, leadId },
    });

    if (!existingFile) {
      throw new NotFoundException('Target file to replace not found.');
    }

    let detectedMime = file.mimetype;
    let extension = 'bin';

    const detected = await fileTypeFromBuffer(file.buffer);
    if (detected) {
      detectedMime = detected.mime;
      extension = ALLOWED_MIME_EXTENSIONS[detected.mime] || detected.ext;
    } else {
      if (file.mimetype === 'application/pdf') {
        extension = 'pdf';
        detectedMime = 'application/pdf';
      }
    }

    const storageKey = ['leads', leadId, `${randomUUID()}.${extension}`].join('/');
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
        const updated = await tx.leadFile.update({
          where: { id: fileId },
          data: {
            storageKey,
            originalName: sanitizeFilename(file.originalname),
            mimeType: detectedMime,
            sizeBytes: BigInt(file.size),
            updatedByAccountId: actorAccountId,
            deletedAt: null,
          },
          include: {
            uploadedBy: {
              select: { id: true, loginCode: true, displayName: true },
            },
          },
        });

        await tx.leadActivity.create({
          data: {
            leadId,
            type: LeadActivityType.FILE_UPLOADED,
            note: `Replaced file "${updated.originalName}" (${updated.category})`,
            metadata: {
              fileId: updated.id,
              originalName: updated.originalName,
              mimeType: updated.mimeType,
              sizeBytes: Number(updated.sizeBytes),
              category: updated.category,
              action: 'FILE_REPLACED',
            },
            createdByAccountId: actorAccountId,
          },
        });

        await tx.auditLog.create({
          data: {
            actorAccountId,
            action: 'LEAD_FILE_REPLACED',
            targetType: 'LeadFile',
            targetId: updated.id,
            outcome: 'SUCCESS',
            summary: `Replaced file "${updated.originalName}" for lead "${lead.name}"`,
            metadata: {
              leadId,
              originalName: updated.originalName,
              sizeBytes: Number(updated.sizeBytes),
              category: updated.category,
            },
          },
        });

        return updated;
      });

      // Cleanup old file from disk
      try {
        const oldPath = this.resolveStoragePath(existingFile.storageKey);
        await unlink(oldPath).catch(() => undefined);
      } catch {
        // ignore disk cleanup error
      }

      return formatLeadFile(record);
    } catch (error) {
      await unlink(absolutePath).catch(() => undefined);
      throw error;
    }
  }

  async listFiles(leadId: string, includeArchived = false) {
    const lead = await this.prisma.lead.findUnique({
      where: { id: leadId },
      select: { id: true },
    });

    if (!lead) {
      throw new NotFoundException('Lead not found.');
    }

    const where: Prisma.LeadFileWhereInput = {
      leadId,
      ...(includeArchived ? {} : { deletedAt: null }),
    };

    const files = await this.prisma.leadFile.findMany({
      where,
      include: {
        uploadedBy: {
          select: { id: true, loginCode: true, displayName: true },
        },
        archivedBy: {
          select: { id: true, loginCode: true, displayName: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return files.map(formatLeadFile);
  }

  async getFileForDownload(leadId: string, fileId: string, actorAccountId: string) {
    const lead = await this.prisma.lead.findUnique({
      where: { id: leadId },
      select: { id: true, name: true },
    });

    if (!lead) {
      throw new NotFoundException('Lead not found.');
    }

    const file = await this.prisma.leadFile.findFirst({
      where: {
        id: fileId,
        leadId,
      },
    });

    if (!file) {
      throw new NotFoundException('File not found for this lead.');
    }

    const absolutePath = this.resolveStoragePath(file.storageKey);

    await this.prisma.auditLog.create({
      data: {
        actorAccountId,
        action: 'LEAD_FILE_DOWNLOADED',
        targetType: 'LeadFile',
        targetId: file.id,
        outcome: 'SUCCESS',
        summary: `Downloaded file "${file.originalName}" for lead "${lead.name}"`,
        metadata: {
          leadId,
          originalName: file.originalName,
          category: file.category,
        },
      },
    });

    return {
      file: formatLeadFile(file),
      absolutePath,
    };
  }

  async archiveFile(leadId: string, fileId: string, actorAccountId: string) {
    const lead = await this.prisma.lead.findUnique({
      where: { id: leadId },
      select: { id: true, name: true },
    });

    if (!lead) {
      throw new NotFoundException('Lead not found.');
    }

    const file = await this.prisma.leadFile.findFirst({
      where: {
        id: fileId,
        leadId,
        deletedAt: null,
      },
    });

    if (!file) {
      throw new NotFoundException('Active file not found for this lead.');
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.leadFile.update({
        where: { id: fileId },
        data: {
          deletedAt: new Date(),
          deletedByAccountId: actorAccountId,
        },
      });

      await tx.leadActivity.create({
        data: {
          leadId,
          type: LeadActivityType.FILE_ARCHIVED,
          note: `Archived file "${file.originalName}"`,
          metadata: {
            fileId: file.id,
            originalName: file.originalName,
            category: file.category,
          },
          createdByAccountId: actorAccountId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'LEAD_FILE_ARCHIVED',
          targetType: 'LeadFile',
          targetId: file.id,
          outcome: 'SUCCESS',
          summary: `Archived file "${file.originalName}" for lead "${lead.name}"`,
          metadata: {
            leadId,
            originalName: file.originalName,
          },
        },
      });

      return formatLeadFile(updated);
    });
  }

  private resolveStoragePath(storageKey: string) {
    const target = resolve(this.storageRoot, ...storageKey.split('/'));
    const allowedPrefix = `${this.storageRoot}${sep}`;

    if (!target.startsWith(allowedPrefix)) {
      throw new BadRequestException('Invalid storage key.');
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
