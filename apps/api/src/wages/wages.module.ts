import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { WagesController } from './wages.controller.js';
import { WagesService } from './wages.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [WagesController],
  providers: [WagesService],
  exports: [WagesService],
})
export class WagesModule {}
