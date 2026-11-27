import { Module } from '@nestjs/common';
import { EmployeeFilesController } from './employee-files.controller.js';
import { EmployeeFilesService } from './employee-files.service.js';
import { EmployeeIdCardService } from './employee-id-card.service.js';
import { AuthModule } from '../auth/auth.module.js';

@Module({
  imports: [AuthModule],
  controllers: [EmployeeFilesController],
  providers: [EmployeeFilesService, EmployeeIdCardService],
  exports: [EmployeeFilesService, EmployeeIdCardService],
})
export class EmployeeFilesModule {}
