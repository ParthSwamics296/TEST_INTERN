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

function sanitizeFilename(originalName: string): string {
  const base = basename(originalName).trim();
  return base.replace(/[<>:"/\\|?*\x00-\x1F]/g, '_');
}

function formatProjectFile<T extends { sizeBytes: bigint }>(file: T) {
  return {
    ...file,
    sizeBytes: Number(file.sizeBytes),
  };
}

@Injectable()
export class ProjectFilesService {
  private readonly storageRoot: string;

  constructor(private readonly prisma: PrismaService) {
    const configuredPath =
      process.env.PROJECT_UPLOAD_DIR ||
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

  resolveStoragePath(storageKey: string): string {
    const normalizedKey = storageKey.replace(/\\/g, '/').replace(/^\/+/, '');
    const absolutePath = resolve(this.storageRoot, normalizedKey);

    const rootWithSep = this.storageRoot.endsWith(sep)
      ? this.storageRoot
      : `${this.storageRoot}${sep}`;

    if (!absolutePath.startsWith(rootWithSep) && absolutePath !== this.storageRoot) {
      throw new BadRequestException('Invalid file path.');
    }

    return absolutePath;
  }

  async uploadFile(
    projectId: string,
    file: UploadedFile,
    category: string = 'General',
    actorAccountId: string,
  ) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true, name: true, deletedAt: true },
    });

    if (!project || project.deletedAt !== null) {
      throw new NotFoundException('Active project not found.');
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

    const storageKey = ['projects', projectId, `${randomUUID()}.${extension}`].join('/');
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
        const created = await tx.projectFile.create({
          data: {
            projectId,
            category: category.trim(),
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

        await tx.projectActivity.create({
          data: {
            projectId,
            type: 'FILE_UPLOADED',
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
            action: 'PROJECT_FILE_UPLOADED',
            targetType: 'ProjectFile',
            targetId: created.id,
            outcome: 'SUCCESS',
            summary: `Uploaded file "${created.originalName}" for project "${project.name}"`,
            metadata: {
              projectId,
              originalName: created.originalName,
              sizeBytes: Number(created.sizeBytes),
              category: created.category,
            },
          },
        });

        return created;
      });

      return formatProjectFile(record);
    } catch (error) {
      await unlink(absolutePath).catch(() => undefined);
      throw error;
    }
  }

  /**
   * Link existing lead files to project with ZERO DUPLICATION.
   * Only metadata pointers and existing storage keys are stored!
   */
  async linkLeadFiles(
    projectId: string,
    leadFileIds: string[],
    actorAccountId: string,
  ) {
    if (!leadFileIds || leadFileIds.length === 0) return [];

    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true, name: true, deletedAt: true },
    });

    if (!project || project.deletedAt) {
      throw new NotFoundException('Project not found.');
    }

    const leadFiles = await this.prisma.leadFile.findMany({
      where: {
        id: { in: leadFileIds },
        deletedAt: null,
      },
    });

    const results = [];
    for (const lf of leadFiles) {
      // Check if already linked
      const existing = await this.prisma.projectFile.findFirst({
        where: {
          projectId,
          leadFileId: lf.id,
          deletedAt: null,
        },
      });

      if (!existing) {
        const created = await this.prisma.projectFile.create({
          data: {
            projectId,
            leadFileId: lf.id,
            category: lf.category || 'Lead Document',
            storageKey: lf.storageKey, // Reuses existing file on disk! Zero extra bytes!
            originalName: lf.originalName,
            mimeType: lf.mimeType,
            sizeBytes: lf.sizeBytes,
            uploadedByAccountId: actorAccountId,
            updatedByAccountId: actorAccountId,
          },
          include: {
            uploadedBy: {
              select: { id: true, loginCode: true, displayName: true },
            },
          },
        });
        results.push(formatProjectFile(created));
      } else {
        results.push(formatProjectFile(existing));
      }
    }

    return results;
  }

  async listFiles(projectId: string) {
    const files = await this.prisma.projectFile.findMany({
      where: {
        projectId,
        deletedAt: null,
      },
      include: {
        uploadedBy: {
          select: { id: true, loginCode: true, displayName: true },
        },
        leadFile: {
          select: {
            id: true,
            leadId: true,
            lead: {
              select: { id: true, name: true },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return files.map(formatProjectFile);
  }

  async getFileForDownload(projectId: string, fileId: string, actorAccountId: string) {
    const file = await this.prisma.projectFile.findFirst({
      where: {
        id: fileId,
        projectId,
        deletedAt: null,
      },
      include: {
        project: {
          select: { id: true, name: true },
        },
      },
    });

    if (!file) {
      throw new NotFoundException('Active file not found for this project.');
    }

    const absolutePath = this.resolveStoragePath(file.storageKey);

    await this.prisma.auditLog.create({
      data: {
        actorAccountId,
        action: 'PROJECT_FILE_DOWNLOADED',
        targetType: 'ProjectFile',
        targetId: file.id,
        outcome: 'SUCCESS',
        summary: `Downloaded file "${file.originalName}" for project "${file.project.name}"`,
        metadata: {
          projectId,
          originalName: file.originalName,
          category: file.category,
        },
      },
    });

    return {
      file: formatProjectFile(file),
      absolutePath,
    };
  }

  /**
   * Delete file from project.
   * If removeFromLead is true and file is linked to leadFile, also removes from lead!
   * If removeFromLead is false, file remains in lead.
   */
  async removeFile(
    projectId: string,
    fileId: string,
    removeFromLead: boolean,
    actorAccountId: string,
  ) {
    const file = await this.prisma.projectFile.findFirst({
      where: {
        id: fileId,
        projectId,
        deletedAt: null,
      },
      include: {
        project: {
          select: { id: true, name: true },
        },
      },
    });

    if (!file) {
      throw new NotFoundException('File not found for this project.');
    }

    await this.prisma.$transaction(async (tx) => {
      // Soft-delete from project
      await tx.projectFile.update({
        where: { id: fileId },
        data: {
          deletedAt: new Date(),
          deletedByAccountId: actorAccountId,
        },
      });

      let leadFileRemoved = false;
      if (removeFromLead && file.leadFileId) {
        await tx.leadFile.update({
          where: { id: file.leadFileId },
          data: {
            deletedAt: new Date(),
            deletedByAccountId: actorAccountId,
          },
        });
        leadFileRemoved = true;
      }

      await tx.projectActivity.create({
        data: {
          projectId,
          type: 'FILE_DELETED',
          note: `Removed file "${file.originalName}" from project${
            leadFileRemoved ? ' and originating lead' : ' (kept in lead)'
          }`,
          createdByAccountId: actorAccountId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'PROJECT_FILE_DELETED',
          targetType: 'ProjectFile',
          targetId: file.id,
          outcome: 'SUCCESS',
          summary: `Deleted file "${file.originalName}" from project "${file.project.name}" (Removed from lead: ${leadFileRemoved})`,
          metadata: {
            projectId,
            fileId,
            leadFileId: file.leadFileId,
            removedFromLead: leadFileRemoved,
          },
        },
      });
    });

    return {
      success: true,
      fileId,
      removedFromLead: removeFromLead && !!file.leadFileId,
    };
  }
}
