import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
  UnauthorizedException,
  UploadedFile,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import type { Response } from 'express';
import { createReadStream } from 'node:fs';

import { EmployeeFilesService } from './employee-files.service.js';
import type { UploadedFile as UploadFile } from './uploaded-file.type.js';

import { AuthSessionGuard } from '../auth/auth-session.guard.js';
import { MustChangePasswordGuard } from '../auth/must-change-password.guard.js';
import { PermissionsGuard } from '../auth/permissions.guard.js';
import { RequirePermissions } from '../auth/permissions.decorator.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';

const MAX_PHOTO_SIZE = 5 * 1024 * 1024;
const MAX_DOCUMENT_SIZE = 15 * 1024 * 1024;

type AuthenticatedRequest = Request & {
  authUser: AuthenticatedUser;
};

function getActorAccountId(request: AuthenticatedRequest): string {
  const accountId = request.authUser?.accountId;

  if (!accountId) {
    throw new UnauthorizedException('Authenticated account not found');
  }

  return accountId;
}

function safeFilename(filename: string): string {
  return filename.replace(/["\\\r\n]/g, '_');
}

@Controller('employees/:employeeId/files')
@UseGuards(AuthSessionGuard, MustChangePasswordGuard, PermissionsGuard)
export class EmployeeFilesController {
  constructor(private readonly filesService: EmployeeFilesService) {}

  @Post('photo')
  @RequirePermissions('employee.files.upload')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_PHOTO_SIZE, files: 1 },
    }),
  )
  uploadPhoto(
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @UploadedFile() file: UploadFile | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    if (!file) {
      throw new BadRequestException('Upload a file using the "file" field');
    }

    return this.filesService.uploadPhoto(
      employeeId,
      file,
      getActorAccountId(request),
    );
  }

  @Post('documents')
  @RequirePermissions('employee.files.upload')
  @UseInterceptors(
    FilesInterceptor('files', 10, {
      limits: { fileSize: MAX_DOCUMENT_SIZE, files: 10 },
    }),
  )
  uploadDocuments(
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @UploadedFiles() files: UploadFile[] | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.filesService.uploadDocuments(
      employeeId,
      files ?? [],
      getActorAccountId(request),
    );
  }

  @Get()
  @RequirePermissions('employee.files.read')
  listFiles(
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.filesService.listFiles(employeeId, getActorAccountId(request));
  }

  @Get('archived')
  @RequirePermissions('employee.files.read')
  listArchivedFiles(
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.filesService.listArchivedFiles(
      employeeId,
      getActorAccountId(request),
    );
  }

  @Get('current-photo')
  @RequirePermissions('employee.files.read')
  async getCurrentPhoto(
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.filesService.getCurrentPhoto(
      employeeId,
      getActorAccountId(request),
    );

    response.set({
      'Content-Type': result.file.mimeType,
      'Content-Disposition': `inline; filename="${safeFilename(result.file.originalName)}"`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    });

    return new StreamableFile(createReadStream(result.absolutePath));
  }

  @Post('generate-id-card')
  @RequirePermissions('employee.files.upload')
  generateIdCard(
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.filesService.generateIdCard(
      employeeId,
      getActorAccountId(request),
    );
  }

  @Get('current-id-card')
  @RequirePermissions('employee.files.read')
  getCurrentIdCard(
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.filesService.getCurrentIdCard(
      employeeId,
      getActorAccountId(request),
    );
  }

  @Get('current-id-card/download')
  @RequirePermissions('employee.files.read')
  async downloadCurrentIdCard(
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Query('inline') inline: string | undefined,
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.filesService.getCurrentIdCard(
      employeeId,
      getActorAccountId(request),
    );

    if (!result.file || !result.absolutePath) {
      throw new NotFoundException('Current ID card not found');
    }

    const isInline = inline === 'true' || inline === '1';
    const dispositionType = isInline ? 'inline' : 'attachment';

    response.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `${dispositionType}; filename="${safeFilename(result.file.originalName)}"`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    });

    return new StreamableFile(createReadStream(result.absolutePath));
  }

  @Get('archived/:fileId')
  @RequirePermissions('employee.files.read')
  async downloadArchivedFile(
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
    @Query('inline') inline: string | undefined,
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const file = await this.filesService.getArchivedFile(
      employeeId,
      fileId,
      getActorAccountId(request),
    );

    const isInline = inline === 'true' || inline === '1';
    const dispositionType = isInline ? 'inline' : 'attachment';
    const mimeType =
      file.mimeType && file.mimeType !== 'application/octet-stream'
        ? file.mimeType
        : file.originalName.toLowerCase().endsWith('.pdf')
          ? 'application/pdf'
          : file.originalName.toLowerCase().match(/\.(jpe?g)$/)
            ? 'image/jpeg'
            : file.originalName.toLowerCase().endsWith('.png')
              ? 'image/png'
              : file.mimeType || 'application/octet-stream';

    response.set({
      'Content-Type': mimeType,
      'Content-Disposition': `${dispositionType}; filename="${safeFilename(file.originalName)}"`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    });

    return new StreamableFile(createReadStream(file.absolutePath));
  }

  @Get(':fileId')
  @RequirePermissions('employee.files.read')
  async downloadFile(
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
    @Query('inline') inline: string | undefined,
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const file = await this.filesService.getFile(
      employeeId,
      fileId,
      getActorAccountId(request),
    );

    const isInline = inline === 'true' || inline === '1';
    const dispositionType = isInline ? 'inline' : 'attachment';
    const mimeType =
      file.mimeType && file.mimeType !== 'application/octet-stream'
        ? file.mimeType
        : file.originalName.toLowerCase().endsWith('.pdf')
          ? 'application/pdf'
          : file.originalName.toLowerCase().match(/\.(jpe?g)$/)
            ? 'image/jpeg'
            : file.originalName.toLowerCase().endsWith('.png')
              ? 'image/png'
              : file.mimeType || 'application/octet-stream';

    response.set({
      'Content-Type': mimeType,
      'Content-Disposition': `${dispositionType}; filename="${safeFilename(file.originalName)}"`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    });

    return new StreamableFile(createReadStream(file.absolutePath));
  }

  @Delete(':fileId')
  @RequirePermissions('employee.files.archive')
  deleteFile(
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.filesService.deleteFile(
      employeeId,
      fileId,
      getActorAccountId(request),
    );
  }
}
