import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { SalaryController } from './salary.controller.js';
import { SalaryService } from './salary.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [SalaryController],
  providers: [SalaryService],
  exports: [SalaryService],
})
export class SalaryModule {}
