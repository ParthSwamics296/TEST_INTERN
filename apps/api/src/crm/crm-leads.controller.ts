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
import { AllowApiKey } from '../auth/allow-api-key.decorator.js';
import { MustChangePasswordGuard } from '../auth/must-change-password.guard.js';
import { PermissionsGuard } from '../auth/permissions.guard.js';
import { RequireAnyPermissions, RequirePermissions } from '../auth/permissions.decorator.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';

import { CrmLeadsService } from './crm-leads.service.js';
import { CrmContactsService } from './crm-contacts.service.js';
import { CrmManagementService } from './crm-management.service.js';
import { CrmFollowUpsService } from './crm-followups.service.js';
import { CrmMeetingsService } from './crm-meetings.service.js';
import { CrmFilesService } from './crm-files.service.js';
import { CrmActivitiesService } from './crm-activities.service.js';
import { CrmBudgetaryService } from './crm-budgetary.service.js';

import { CreateLeadDto, ListLeadsDto, UpdateLeadDto } from './dto/lead.dto.js';
import {
  LinkLeadContactDto,
  UpdateLeadContactDto,
} from './dto/lead-contact.dto.js';
import { UpdateLeadManagementDto } from './dto/lead-management.dto.js';
import { CreateFollowUpDto } from './dto/lead-followup.dto.js';
import { CreateMeetingDto } from './dto/lead-meeting.dto.js';
import { CreateBudgetaryDto } from './dto/budgetary.dto.js';
import {
  CreateActivityNoteDto,
  ListActivitiesDto,
} from './dto/lead-activity.dto.js';
import type { UploadedFile as UploadFile } from '../employee-files/uploaded-file.type.js';

type AuthenticatedRequest = Request & {
  authUser: AuthenticatedUser;
  isApiKeyAuth?: boolean;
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

@Controller('crm/leads')
@UseGuards(DualAuthGuard, MustChangePasswordGuard, PermissionsGuard)
export class CrmLeadsController {
  constructor(
    private readonly leadsService: CrmLeadsService,
    private readonly contactsService: CrmContactsService,
    private readonly managementService: CrmManagementService,
    private readonly followUpsService: CrmFollowUpsService,
    private readonly meetingsService: CrmMeetingsService,
    private readonly filesService: CrmFilesService,
    private readonly activitiesService: CrmActivitiesService,
    private readonly budgetaryService: CrmBudgetaryService,
  ) {}

  // 1. Leads Core CRUD
  @Get()
  @RequireAnyPermissions('leads.read', 'leads.read.own')
  list(@Query() query: ListLeadsDto, @Req() request: AuthenticatedRequest) {
    return this.leadsService.list(query, request.authUser);
  }

  @Get('assignees')
  @RequireAnyPermissions('leads.read', 'leads.read.own')
  listAssignees() {
    return this.leadsService.listAssignees();
  }


  @Post()
  @AllowApiKey()
  @RequirePermissions('leads.create')
  create(@Body() dto: CreateLeadDto, @Req() request: AuthenticatedRequest) {
    if (request.isApiKeyAuth && !dto.provider) {
      dto.provider = 'API_KEY';
      if (!dto.rawPayload) {
        dto.rawPayload = Object.assign({}, dto) as unknown as Record<
          string,
          unknown
        >;
      }
    }
    return this.leadsService.create(dto, getActorAccountId(request));
  }

  @Get(':id')
  @RequireAnyPermissions('leads.read', 'leads.read.own')
  findOne(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.leadsService.findOne(id, request.authUser);
  }

  @Patch(':id')
  @RequirePermissions('leads.update')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLeadDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.leadsService.update(id, dto, getActorAccountId(request));
  }

  @Delete(':id')
  @RequirePermissions('leads.archive')
  archive(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.leadsService.archive(id, getActorAccountId(request));
  }

  @Post(':id/restore')
  @RequirePermissions('leads.restore')
  restore(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.leadsService.restore(id, getActorAccountId(request));
  }

  // 2. Contacts sub-routes
  @Get(':id/contacts')
  @RequirePermissions('leads.read')
  listContacts(@Param('id', ParseUUIDPipe) id: string) {
    return this.contactsService.listLeadContacts(id);
  }

  @Post(':id/contacts')
  @RequirePermissions('leads.contacts.manage')
  linkContact(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LinkLeadContactDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.contactsService.linkContactToLead(
      id,
      dto,
      getActorAccountId(request),
    );
  }

  @Patch(':id/contacts/:contactId')
  @RequirePermissions('leads.contacts.manage')
  updateLeadContact(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('contactId', ParseUUIDPipe) contactId: string,
    @Body() dto: UpdateLeadContactDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.contactsService.updateLeadContact(
      id,
      contactId,
      dto,
      getActorAccountId(request),
    );
  }

  @Delete(':id/contacts/:contactId')
  @RequirePermissions('leads.contacts.manage')
  unlinkLeadContact(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('contactId', ParseUUIDPipe) contactId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.contactsService.unlinkContact(
      id,
      contactId,
      getActorAccountId(request),
    );
  }

  // 3. Management / Assignment sub-routes
  @Get(':id/management')
  @RequireAnyPermissions('leads.read', 'leads.read.own')
  getManagement(@Param('id', ParseUUIDPipe) id: string) {
    return this.managementService.getManagement(id);
  }

  @Patch(':id/management')
  @RequireAnyPermissions('leads.assign', 'leads.claim')
  updateManagement(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLeadManagementDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.managementService.updateManagement(
      id,
      dto,
      getActorAccountId(request),
      request.authUser,
    );
  }

  // 4. Follow-ups sub-routes
  @Get(':id/follow-ups')
  @RequireAnyPermissions('leads.read', 'leads.read.own')
  listFollowUps(@Param('id', ParseUUIDPipe) id: string) {
    return this.followUpsService.listForLead(id);
  }

  @Post(':id/follow-ups')
  @RequireAnyPermissions('leads.followups.manage', 'leads.followups.own')
  createFollowUp(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateFollowUpDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.followUpsService.create(id, dto, getActorAccountId(request), request.authUser);
  }

  // 5. Meetings sub-routes
  @Get(':id/meetings')
  @RequireAnyPermissions('leads.read', 'leads.read.own')
  listMeetings(@Param('id', ParseUUIDPipe) id: string) {
    return this.meetingsService.listForLead(id);
  }

  @Post(':id/meetings')
  @RequireAnyPermissions('leads.meetings.manage', 'leads.meetings.own')
  createMeeting(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateMeetingDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.meetingsService.create(id, dto, getActorAccountId(request), request.authUser);
  }

  // 6. Files sub-routes
  @Get(':id/files')
  @RequirePermissions('leads.files.read')
  listFiles(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('includeArchived') includeArchived?: string,
  ) {
    return this.filesService.listFiles(id, includeArchived === 'true');
  }

  @Post(':id/files')
  @RequirePermissions('leads.files.upload')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 25 * 1024 * 1024, files: 1 },
    }),
  )
  uploadFile(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: UploadFile | undefined,
    @Body('category') category: string | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    if (!file) {
      throw new BadRequestException('A file is required for upload.');
    }
    return this.filesService.uploadFile(
      id,
      file,
      category || 'DOCUMENT',
      getActorAccountId(request),
    );
  }

  @Get(':id/files/:fileId/download')
  @RequirePermissions('leads.files.read')
  async downloadFile(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
    @Query('inline') inline: string | undefined,
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { file, absolutePath } = await this.filesService.getFileForDownload(
      id,
      fileId,
      getActorAccountId(request),
    );

    const isInline = inline === 'true' || inline === '1';
    const dispositionType = isInline ? 'inline' : 'attachment';

    response.set({
      'Content-Type': file.mimeType,
      'Content-Disposition': `${dispositionType}; filename="${safeFilename(file.originalName)}"`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    });

    return new StreamableFile(createReadStream(absolutePath));
  }

  @Delete(':id/files/:fileId')
  @RequirePermissions('leads.files.archive')
  archiveFile(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.filesService.archiveFile(
      id,
      fileId,
      getActorAccountId(request),
    );
  }

  // 7. Activities sub-routes
  @Get(':id/activities')
  @RequirePermissions('leads.activities.read')
  listActivities(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ListActivitiesDto,
  ) {
    return this.activitiesService.listActivities(id, query);
  }

  @Post(':id/activities/notes')
  @RequirePermissions('leads.update')
  createNote(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateActivityNoteDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.activitiesService.createNote(
      id,
      dto,
      getActorAccountId(request),
    );
  }

  // 8. Budgetary builder sub-routes
  @Get(':id/budgetary/next-id')
  @RequirePermissions('leads.read')
  async getNextBudgetaryId(@Param('id', ParseUUIDPipe) _id: string) {
    const nextId = await this.budgetaryService.getNextBudgetaryId();
    return { nextId };
  }

  @Get(':id/budgetaries')
  @RequirePermissions('leads.read')
  async listBudgetaries(@Param('id', ParseUUIDPipe) id: string) {
    const items = await this.budgetaryService.listBudgetaries(id);
    return { items };
  }

  @Get(':id/budgetary/last')
  @RequirePermissions('leads.read')
  async getLastBudgetary(@Param('id', ParseUUIDPipe) id: string) {
    const item = await this.budgetaryService.getLastBudgetary(id);
    return { item };
  }

  @Post(':id/budgetary')
  @RequirePermissions('leads.files.upload')
  async createBudgetary(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateBudgetaryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.budgetaryService.createAndAttachBudgetary(
      id,
      dto,
      getActorAccountId(request),
    );
  }
}
