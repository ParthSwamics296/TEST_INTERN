import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../dist/generated/prisma/client.js';

const envPath = fs.existsSync('apps/api/.env')
  ? path.resolve('apps/api/.env')
  : fs.existsSync('.env')
    ? path.resolve('.env')
    : path.resolve('../.env');
dotenv.config({ path: envPath });

const PERMISSIONS = [
  ['employee.read', 'View employee records'],
  ['employee.create', 'Create employee records'],
  ['employee.update', 'Edit employee records'],
  ['employee.archive', 'Archive employee records'],
  ['employee.restore', 'Restore employee records'],
  ['employee.sensitive.read', 'View sensitive employee fields'],
  ['employee.files.read', 'View employee files'],
  ['employee.files.upload', 'Upload employee files'],
  ['employee.files.archive', 'Archive employee files'],
  ['account.manage', 'Provision and manage login accounts'],
  ['role.manage', 'Manage roles and permissions'],
  ['auth.sessions.revoke', 'Revoke user sessions'],
  ['audit.read', 'View security audit logs'],
  ['leads.read', 'View lead records and summaries'],
  ['leads.create', 'Create new leads and submit lead entries'],
  ['leads.update', 'Edit lead business information'],
  ['leads.archive', 'Archive lead records'],
  ['leads.restore', 'Restore archived lead records'],
  ['leads.assign', 'Assign or reassign leads to team members'],
  ['leads.manage', 'Update lead management settings and internal notes'],
  ['leads.files.read', 'Download and view lead files and documents'],
  ['leads.files.upload', 'Upload files, photos, and quotations to leads'],
  ['leads.files.archive', 'Archive lead files'],
  ['leads.activities.read', 'View chronological lead sales activity stream'],
  ['leads.sources.manage', 'Create, edit, and manage lead sources and campaigns'],
  ['leads.contacts.manage', 'Manage contacts and link contacts to leads'],
  ['leads.followups.manage', 'Create, reschedule, complete, and cancel follow-ups'],
  ['leads.meetings.manage', 'Schedule, update, and manage lead meetings and attendees'],
  ['custom_options.manage', 'Manage custom field choices, enums, and merge options'],
  ['projects.read', 'View project records, pipelines, and activity stream'],
  ['projects.create', 'Create new projects and convert leads to projects'],
  ['projects.update', 'Edit project details, status, dates, and assign crew'],
  ['projects.archive', 'Archive or delete project records'],
  ['projects.files.read', 'Download and view project files and documents'],
  ['projects.files.upload', 'Upload files, media, and link lead files to projects'],
  ['projects.files.archive', 'Archive or delete project files'],
  ['clients.read', 'View client records, directory, and contact info'],
  ['clients.create', 'Create new client accounts'],
  ['clients.update', 'Edit client profile, contact details, and settings'],
  ['clients.archive', 'Archive or delete client accounts'],
  ['apps.expenses.self', 'Self-Service: Access, submit, edit, and delete personal expense records and track personal balance'],
  ['expenses.self', 'Self-Service: Access, submit, edit, and delete personal expense records and track personal balance'],
  ['expenses.read', 'View all company expense records, receipts, and live imprest balances across all staff'],
  ['expenses.submit', 'Submit company expense claims and upload receipt vouchers'],
  ['expenses.review', 'Review, flag, and mark any employee expense claim with reasons'],
  ['expenses.approve', 'Formally approve verified expenses into company accounts'],
  ['expenses.manage_funds', 'Disburse company fund transfers and imprest cash to staff'],
  ['expenses.admin', 'Void/delete any expense record and configure company-wide penalty policies'],
  ['salary.read', 'View salary profiles, monthly payrolls, and disbursements'],
  ['salary.create', 'Create and update employee salary profiles and adjustments'],
  ['salary.payroll.process', 'Calculate and process monthly payroll runs'],
  ['salary.payment.create', 'Record salary disbursement payments and vouchers'],
  ['salary.delete', 'Delete or void payroll runs and salary payment records'],
  ['periodic_bills.read', 'View periodic bills, billing cycles, and derived payments'],
  ['periodic_bills.manage', 'Create, update, discontinue periodic bills and generate cycles'],
  ['apps.accounts.self', 'Self-Service: Access company account tracker app to view credits and debits'],
  ['company_accounts.read', 'View company account transactions, credits, and debits'],
  ['company_accounts.create', 'Record company account credits and debits'],
  ['company_accounts.manage', 'Edit and update company account transactions and audit logs'],
  ['company_accounts.admin', 'Delete/void transactions and configure company account balances'],
];

const connectionString = process.env.DATABASE_URL;
const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

console.log('Syncing permissions...');
const permissionRecords = [];
for (const [key, description] of PERMISSIONS) {
  const perm = await prisma.permission.upsert({
    where: { key },
    update: { description },
    create: { key, description },
    select: { id: true, key: true },
  });
  permissionRecords.push(perm);
}

console.log(`Synced ${permissionRecords.length} permissions.`);

const roles = await prisma.role.findMany({
  where: {
    OR: [
      { name: { contains: 'Admin', mode: 'insensitive' } },
      { name: { contains: 'Super', mode: 'insensitive' } },
    ]
  }
});

for (const role of roles) {
  console.log(`Granting all permissions to role: ${role.name}`);
  await prisma.rolePermission.createMany({
    data: permissionRecords.map((p) => ({
      roleId: role.id,
      permissionId: p.id,
    })),
    skipDuplicates: true,
  });
}

console.log('Permission sync complete.');
await prisma.$disconnect();
