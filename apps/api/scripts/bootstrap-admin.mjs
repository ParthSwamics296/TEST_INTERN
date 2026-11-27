
import 'dotenv/config';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import argon2 from 'argon2';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../dist/generated/prisma/client.js';

const LOGIN_CODE = 'RCX00000';
const DISPLAY_NAME = 'System Administrator';
const LOCK_KEY = 824_610_001;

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
];

function readHidden(prompt) {
  if (!stdin.isTTY || typeof stdin.setRawMode !== 'function') {
    throw new Error(
      'Run this script directly in an interactive terminal so passwords can be hidden.',
    );
  }

  return new Promise((resolve, reject) => {
    stdout.write(prompt);
    stdin.setEncoding('utf8');
    stdin.setRawMode(true);
    stdin.resume();

    let value = '';
    let settled = false;

    const cleanup = () => {
      stdin.removeListener('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write('\n');
    };

    const onData = (chunk) => {
      for (const char of chunk) {
        if (char === '\u0003') {
          settled = true;
          cleanup();
          reject(new Error('Cancelled.'));
          return;
        }

        if (char === '\r' || char === '\n') {
          settled = true;
          cleanup();
          resolve(value);
          return;
        }

        if (char === '\u0008' || char === '\u007f') {
          value = value.slice(0, -1);
          continue;
        }

        if (char >= ' ') {
          value += char;
        }
      }
    };

    stdin.on('data', onData);

    stdin.once('error', (error) => {
      if (!settled) {
        settled = true;
        cleanup();
        reject(error);
      }
    });
  });
}

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not configured.');
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({
      connectionString: process.env.DATABASE_URL,
    }),
  });

  try {
    // Fast refusal before asking for a password.
    const initialCount = await prisma.userAccount.count();

    if (initialCount !== 0) {
      throw new Error(
        `Bootstrap refused: ${initialCount} user account(s) already exist. ` +
          'This script cannot reset or replace accounts.',
      );
    }

    const confirmation = createInterface({
      input: stdin,
      output: stdout,
    });

    try {
      stdout.write(
        '\nThis will create a standalone administrator account.\n' +
          'Login ID: RCX00000\n' +
          'Employee link: none\n' +
          'Display name: System Administrator\n\n',
      );

      const answer = await confirmation.question(
        'Type CREATE-ADMIN to continue: ',
      );

      if (answer !== 'CREATE-ADMIN') {
        throw new Error('Cancelled. No changes were made.');
      }
    } finally {
      confirmation.close();
    }

    const password = await readHidden(
      'Choose an administrator password: ',
    );
    const repeatedPassword = await readHidden(
      'Repeat the password: ',
    );

    if (password !== repeatedPassword) {
      throw new Error('Passwords do not match.');
    }

    if (password.length < 12 || password.length > 128) {
      throw new Error(
        'Password must be between 12 and 128 characters.',
      );
    }

    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 65_536,
      timeCost: 3,
      parallelism: 4,
    });

    const account = await prisma.$transaction(async (tx) => {
      // Transaction-scoped lock: PostgreSQL releases it automatically
      // when this transaction commits or rolls back.
      await tx.$queryRaw`
        SELECT pg_advisory_xact_lock(${LOCK_KEY})::text
      `;

      // This is the authoritative check, performed while holding the lock.
      const accountCount = await tx.userAccount.count();

      if (accountCount !== 0) {
        throw new Error(
          `Bootstrap refused: ${accountCount} user account(s) already exist.`,
        );
      }

      const existingAdmin = await tx.userAccount.findUnique({
        where: { loginCode: LOGIN_CODE },
        select: { id: true },
      });

      if (existingAdmin) {
        throw new Error(
          'RCX00000 already exists. No changes were made.',
        );
      }

      const permissionRecords = [];

      for (const [key, description] of PERMISSIONS) {
        const permission = await tx.permission.upsert({
          where: { key },
          update: { description },
          create: { key, description },
          select: { id: true },
        });

        permissionRecords.push(permission);
      }

      const role = await tx.role.upsert({
        where: { name: 'Administrator' },
        update: {
          description: 'System-wide RCXOS administrator',
        },
        create: {
          name: 'Administrator',
          description: 'System-wide RCXOS administrator',
        },
        select: { id: true },
      });

      await tx.rolePermission.createMany({
        data: permissionRecords.map((permission) => ({
          roleId: role.id,
          permissionId: permission.id,
        })),
        skipDuplicates: true,
      });

      return tx.userAccount.create({
        data: {
          loginCode: LOGIN_CODE,
          displayName: DISPLAY_NAME,
          passwordHash,
          isActive: true,
          mustChangePassword: true,
          roles: {
            create: {
              roleId: role.id,
            },
          },
        },
        select: {
          id: true,
          loginCode: true,
        },
      });
    });

    // Only report success after the transaction has committed.
    stdout.write(
      `\nCreated ${account.loginCode} (${DISPLAY_NAME}).\n` +
        `Account ID: ${account.id}\n` +
        'No employee record was created or linked.\n' +
        'The initial password must be changed at first login.\n',
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error('\nAdministrator bootstrap failed:', error.message);
  process.exitCode = 1;
});
