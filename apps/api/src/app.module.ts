import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { AccountsModule } from './accounts/accounts.module.js';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuditModule } from './audit/audit.module.js';
import { AuthModule } from './auth/auth.module.js';
import { CrmModule } from './crm/crm.module.js';
import { ClientsModule } from './clients/clients.module.js';
import { ProjectsModule } from './projects/projects.module.js';
import { ExpensesModule } from './expenses/expenses.module.js';
import { EmployeesModule } from './employees/employees.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { SalaryModule } from './salary/salary.module.js';
import { WagesModule } from './wages/wages.module.js';
import { PeriodicBillsModule } from './periodic-bills/periodic-bills.module.js';
import { CompanyAccountsModule } from './company-accounts/company-accounts.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    PrismaModule,
    AuthModule,
    EmployeesModule,
    AccountsModule,
    AuditModule,
    CrmModule,
    ClientsModule,
    ProjectsModule,
    ExpensesModule,
    SalaryModule,
    WagesModule,
    PeriodicBillsModule,
    CompanyAccountsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
