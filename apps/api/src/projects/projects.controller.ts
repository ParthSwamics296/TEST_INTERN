import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
  UnauthorizedException,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import { createReadStream } from 'node:fs';
import { DualAuthGuard } from '../auth/dual-auth.guard.js';
import { MustChangePasswordGuard } from '../auth/must-change-password.guard.js';
import { PermissionsGuard } from '../auth/permissions.guard.js';
import { RequireAnyPermissions, RequirePermissions } from '../auth/permissions.decorator.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { ProjectsService } from './projects.service.js';
import { ProjectFilesService } from './project-files.service.js';
import {
  CreateProjectDto,
  ProjectContactItemDto,
  ProjectMemberItemDto,
} from './dto/create-project.dto.js';
import { UpdateProjectDto } from './dto/update-project.dto.js';
import { ProjectQueryDto } from './dto/project-query.dto.js';
import type { UploadedFile as UploadFile } from '../employee-files/uploaded-file.type.js';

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

@Controller('projects')
@UseGuards(DualAuthGuard, MustChangePasswordGuard, PermissionsGuard)
export class ProjectsController {
  constructor(
    private readonly projectsService: ProjectsService,
    private readonly projectFilesService: ProjectFilesService,
  ) {}

  @Post()
  @RequirePermissions('projects.create')
  async create(@Body() dto: CreateProjectDto, @Req() req: AuthenticatedRequest) {
    const actorAccountId = getActorAccountId(req);
    return this.projectsService.create(dto, actorAccountId);
  }

  @Get()
  @RequireAnyPermissions(
    'projects.read',
    'apps.expenses.self',
    'expenses.self',
    'expenses.submit',
    'expenses.read',
    'apps.accounts.self',
    'company_accounts.read',
    'company_accounts.create',
    'company_accounts.manage',
    'company_accounts.admin',
  )
  async findAll(@Query() query: ProjectQueryDto) {
    return this.projectsService.findAll(query);
  }

  @Get('next-id')
  @RequirePermissions('projects.read')
  async getNextId(@Query('date') date?: string) {
    const nextId = await this.projectsService.generateNextProjectId(date);
    return { nextId };
  }

  @Get(':id')
  @RequirePermissions('projects.read')
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.projectsService.findOne(id);
  }

  @Patch(':id')
  @RequirePermissions('projects.update')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProjectDto,
    @Req() req: AuthenticatedRequest,
  ) {
    const actorAccountId = getActorAccountId(req);
    return this.projectsService.update(id, dto, actorAccountId);
  }

  @Delete(':id')
  @RequirePermissions('projects.archive')
  async remove(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthenticatedRequest) {
    const actorAccountId = getActorAccountId(req);
    return this.projectsService.remove(id, actorAccountId);
  }

  @Post(':id/restore')
  @RequirePermissions('projects.archive')
  async restore(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthenticatedRequest) {
    const actorAccountId = getActorAccountId(req);
    return this.projectsService.restore(id, actorAccountId);
  }

  // ── Contacts ──
  @Get(':id/contacts')
  @RequirePermissions('projects.read')
  async listContacts(@Param('id', ParseUUIDPipe) id: string) {
    const project = await this.projectsService.findOne(id);
    return project.contacts || [];
  }

  @Post(':id/contacts')
  @RequirePermissions('projects.update')
  async addContact(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ProjectContactItemDto,
    @Req() req: AuthenticatedRequest,
  ) {
    const actorAccountId = getActorAccountId(req);
    return this.projectsService.addContact(id, dto, actorAccountId);
  }

  @Delete(':id/contacts/:contactId')
  @RequirePermissions('projects.update')
  async removeContact(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('contactId', ParseUUIDPipe) contactId: string,
  ) {
    return this.projectsService.removeContact(id, contactId);
  }

  // ── Members / Crew ──
  @Post(':id/members')
  @RequirePermissions('projects.update')
  async addMember(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ProjectMemberItemDto,
    @Req() req: AuthenticatedRequest,
  ) {
    const actorAccountId = getActorAccountId(req);
    return this.projectsService.addMember(id, dto, actorAccountId);
  }

  @Delete(':id/members/:employeeId')
  @RequirePermissions('projects.update')
  async removeMember(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
  ) {
    return this.projectsService.removeMember(id, employeeId);
  }

  // ── Lead Conversion ──
  @Post('convert-lead/:leadId')
  @RequirePermissions('projects.create')
  async convertLead(
    @Param('leadId', ParseUUIDPipe) leadId: string,
    @Body() dto: Partial<CreateProjectDto>,
    @Req() req: AuthenticatedRequest,
  ) {
    const actorAccountId = getActorAccountId(req);
    return this.projectsService.convertLeadToProject(leadId, dto, actorAccountId);
  }

  // ── Project Files ──
  @Post(':id/files')
  @RequirePermissions('projects.files.upload')
  @UseInterceptors(FileInterceptor('file'))
  async uploadFile(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: UploadFile,
    @Body('category') category: string | undefined,
    @Req() req: AuthenticatedRequest,
  ) {
    if (!file) {
      throw new BadRequestException('A file is required for upload.');
    }
    const actorAccountId = getActorAccountId(req);
    return this.projectFilesService.uploadFile(id, file, category, actorAccountId);
  }

  @Post(':id/files/link-lead')
  @RequirePermissions('projects.files.upload')
  async linkLeadFiles(
    @Param('id', ParseUUIDPipe) id: string,
    @Body('leadFileIds') leadFileIds: string[],
    @Req() req: AuthenticatedRequest,
  ) {
    const actorAccountId = getActorAccountId(req);
    return this.projectFilesService.linkLeadFiles(id, leadFileIds, actorAccountId);
  }

  @Get(':id/files')
  @RequirePermissions('projects.files.read')
  async listFiles(@Param('id', ParseUUIDPipe) id: string) {
    return this.projectFilesService.listFiles(id);
  }

  @Get(':id/files/:fileId/download')
  @RequirePermissions('projects.files.read')
  async downloadFile(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const actorAccountId = getActorAccountId(req);
    const { file, absolutePath } = await this.projectFilesService.getFileForDownload(
      id,
      fileId,
      actorAccountId,
    );

    res.setHeader('Content-Type', file.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${safeFilename(file.originalName)}"`,
    );

    return new StreamableFile(createReadStream(absolutePath));
  }

  @Delete(':id/files/:fileId')
  @RequirePermissions('projects.files.archive')
  async removeFile(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
    @Query('removeFromLead') removeFromLead: string | undefined,
    @Req() req: AuthenticatedRequest,
  ) {
    const actorAccountId = getActorAccountId(req);
    const shouldRemoveFromLead = removeFromLead === 'true';
    return this.projectFilesService.removeFile(
      id,
      fileId,
      shouldRemoveFromLead,
      actorAccountId,
    );
  }
}
