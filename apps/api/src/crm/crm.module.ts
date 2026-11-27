import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';

import { CrmLeadsController } from './crm-leads.controller.js';
import { CrmSourcesController } from './crm-sources.controller.js';
import { CrmFollowUpsController } from './crm-followups.controller.js';
import { CrmMeetingsController } from './crm-meetings.controller.js';
import { CrmCustomOptionsController } from './crm-custom-options.controller.js';
import { CrmContactsController } from './crm-contacts.controller.js';

import { CrmLeadsService } from './crm-leads.service.js';
import { CrmSourcesService } from './crm-sources.service.js';
import { CrmContactsService } from './crm-contacts.service.js';
import { CrmManagementService } from './crm-management.service.js';
import { CrmFollowUpsService } from './crm-followups.service.js';
import { CrmMeetingsService } from './crm-meetings.service.js';
import { CrmFilesService } from './crm-files.service.js';
import { CrmActivitiesService } from './crm-activities.service.js';
import { CrmCustomOptionsService } from './crm-custom-options.service.js';
import { CrmBudgetaryService } from './crm-budgetary.service.js';

@Module({
  imports: [AuthModule],
  controllers: [
    CrmLeadsController,
    CrmSourcesController,
    CrmFollowUpsController,
    CrmMeetingsController,
    CrmCustomOptionsController,
    CrmContactsController,
  ],
  providers: [
    CrmLeadsService,
    CrmSourcesService,
    CrmContactsService,
    CrmManagementService,
    CrmFollowUpsService,
    CrmMeetingsService,
    CrmFilesService,
    CrmActivitiesService,
    CrmCustomOptionsService,
    CrmBudgetaryService,
  ],
  exports: [
    CrmLeadsService,
    CrmSourcesService,
    CrmContactsService,
    CrmManagementService,
    CrmFollowUpsService,
    CrmMeetingsService,
    CrmFilesService,
    CrmActivitiesService,
    CrmCustomOptionsService,
    CrmBudgetaryService,
  ],
})
export class CrmModule {}
