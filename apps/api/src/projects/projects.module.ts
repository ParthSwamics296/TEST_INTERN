import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { ClientsModule } from '../clients/clients.module.js';
import { ProjectsController } from './projects.controller.js';
import { ProjectsService } from './projects.service.js';
import { ProjectFilesService } from './project-files.service.js';

@Module({
  imports: [AuthModule, PrismaModule, ClientsModule],
  controllers: [ProjectsController],
  providers: [ProjectsService, ProjectFilesService],
  exports: [ProjectsService, ProjectFilesService],
})
export class ProjectsModule {}
