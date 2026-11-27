import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { AccountsController } from './accounts.controller.js';
import { AccountsService } from './accounts.service.js';
import { CompanyAccountsModule } from '../company-accounts/company-accounts.module.js';

@Module({
  imports: [PrismaModule, AuthModule, CompanyAccountsModule],
  controllers: [AccountsController],
  providers: [AccountsService],
})
export class AccountsModule {}
