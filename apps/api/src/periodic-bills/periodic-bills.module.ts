import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { PeriodicBillsService } from './periodic-bills.service.js';
import { PeriodicBillsController } from './periodic-bills.controller.js';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [PeriodicBillsController],
  providers: [PeriodicBillsService],
  exports: [PeriodicBillsService],
})
export class PeriodicBillsModule {}
