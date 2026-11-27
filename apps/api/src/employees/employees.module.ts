import { Module } from '@nestjs/common';
import { EmployeesController } from './employees.controller.js';
import { EmployeesService } from './employees.service.js';
import { EmployeeFilesModule } from '../employee-files/employee-files.module.js';
import { AuthModule } from '../auth/auth.module.js';

@Module({
  imports: [AuthModule, EmployeeFilesModule],
  controllers: [EmployeesController],
  providers: [EmployeesService],
})
export class EmployeesModule {}
