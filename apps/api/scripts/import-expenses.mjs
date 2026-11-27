import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../dist/generated/prisma/client.js';

const envPath = fs.existsSync('apps/api/.env')
  ? path.resolve('apps/api/.env')
  : path.resolve('.env');
dotenv.config({ path: envPath });

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

function parseCSV(content) {
  const rows = [];
  let currentRow = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < content.length; i++) {
    const c = content[i];
    if (c === '"') {
      if (inQuotes && content[i + 1] === '"') {
        currentField += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (c === ',' && !inQuotes) {
      currentRow.push(currentField.trim());
      currentField = '';
    } else if ((c === '\r' || c === '\n') && !inQuotes) {
      if (c === '\r' && content[i + 1] === '\n') {
        i++;
      }
      currentRow.push(currentField.trim());
      currentField = '';
      if (currentRow.some((col) => col.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
    } else {
      currentField += c;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((col) => col.length > 0)) {
      rows.push(currentRow);
    }
  }

  return rows;
}

function parseDate(dateStr) {
  if (!dateStr) return null;
  const parts = dateStr.split(/[-/]/);
  if (parts.length === 3) {
    if (parts[0].length === 4) {
      return new Date(Date.UTC(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10)));
    } else {
      const day = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const year = parseInt(parts[2], 10);
      return new Date(Date.UTC(year, month, day));
    }
  }
  return null;
}

function parseMoney(val) {
  if (!val) return 0;
  const cleaned = val.replace(/[^0-9.-]/g, '');
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

async function run() {
  console.log('Connecting to database...');
  await prisma.$connect();

  let folderPath = path.resolve('New folder');
  if (!fs.existsSync(folderPath)) {
    folderPath = path.resolve('../../New folder');
  }
  if (!fs.existsSync(folderPath)) {
    folderPath = path.resolve('../New folder');
  }
  if (!fs.existsSync(folderPath)) {
    folderPath = path.resolve('New folder_2');
  }

  console.log('Reading from folder:', folderPath);

  // 1. Employee Map
  const employees = await prisma.employee.findMany();
  const empMap = new Map(); // employeeNumber -> id
  for (const emp of employees) {
    empMap.set(emp.employeeNumber, emp.id);
  }
  console.log(`Loaded ${employees.length} employees from database.`);

  // 2. Project Map
  const projects = await prisma.project.findMany();
  const projMap = new Map(); // projectId -> id
  for (const p of projects) {
    projMap.set(p.projectId, p.id);
  }
  console.log(`Loaded ${projects.length} projects from database.`);

  // 3. Opening Balances
  const balFile = path.join(folderPath, 'Expense Register - BalanceDashboard.csv');
  if (fs.existsSync(balFile)) {
    const balRaw = fs.readFileSync(balFile, 'utf8');
    const balRows = parseCSV(balRaw);
    let seededBalances = 0;

    for (const row of balRows) {
      const eid = parseInt(row[0]?.trim(), 10);
      const opening = parseMoney(row[10]?.trim());
      if (!isNaN(eid) && eid > 0 && opening !== 0) {
        const empId = empMap.get(eid);
        if (empId) {
          await prisma.employeeOpeningBalance.upsert({
            where: { employeeId: empId },
            create: { employeeId: empId, openingBalance: opening },
            update: { openingBalance: opening },
          });
          seededBalances++;
        }
      }
    }
    console.log(`Seeded ${seededBalances} opening balances.`);
  }

  // 4. Expenses
  const expFile = path.join(folderPath, 'Expense Register - ExpenseRecords.csv');
  const expRaw = fs.readFileSync(expFile, 'utf8');
  const expRows = parseCSV(expRaw);
  console.log(`Parsed ${expRows.length} rows from ExpenseRecords.csv.`);

  let insertedCount = 0;
  let skippedCount = 0;

  for (let i = 0; i < expRows.length; i++) {
    const row = expRows[i];
    const code = row[0]?.trim();
    const dateStr = row[1]?.trim();
    const paidByStr = row[2]?.trim();
    const projectStr = row[3]?.trim();
    const particular = row[4]?.trim();
    const category = row[5]?.trim();
    const amountVal = parseMoney(row[6]?.trim());
    const txCharge = parseMoney(row[7]?.trim());
    const mode = row[8]?.trim() || 'UPI';
    const paidToStr = row[9]?.trim();
    const location = row[10]?.trim();
    const prodPhoto = row[11]?.trim();
    const invoicePhoto = row[12]?.trim();
    const latePenalty = parseMoney(row[13]?.trim());
    const remarks = row[14]?.trim();
    const approvedStr = row[17]?.trim();
    const reason = row[18]?.trim();
    const markedAtStr = row[19]?.trim();
    const approvedAtStr = row[21]?.trim();

    if (!code || code === 'ID' || !particular || isNaN(amountVal)) {
      skippedCount++;
      continue;
    }

    const date = parseDate(dateStr) || new Date();

    // Paid by check
    let paidByCompany = false;
    let paidByEmployeeId = null;

    if (paidByStr.includes('RCX00000') || paidByStr.includes('RCX Light Private Limited')) {
      paidByCompany = true;
    } else {
      const match = paidByStr.match(/RCX(\d+)/i);
      if (match) {
        const empNum = parseInt(match[1], 10);
        paidByEmployeeId = empMap.get(empNum) || null;
      }
    }

    // Recipient check
    let recipientEmployeeId = null;
    if (paidToStr) {
      const match = paidToStr.match(/RCX(\d+)/i);
      if (match) {
        const empNum = parseInt(match[1], 10);
        recipientEmployeeId = empMap.get(empNum) || null;
      }
    }

    // Project check
    let projectId = null;
    if (projectStr) {
      const match = projectStr.match(/(PRJ-\d+-\d+)/);
      if (match) {
        projectId = projMap.get(match[1]) || null;
      }
    }

    // Status check
    let status = 'SUBMITTED';
    if (approvedStr?.toLowerCase() === 'yes') {
      status = 'APPROVED';
    } else if (reason || markedAtStr) {
      status = 'MARKED';
    } else if (approvedStr?.toLowerCase() === 'no') {
      status = 'REJECTED';
    }

    await prisma.expenseRecord.upsert({
      where: { code },
      create: {
        code,
        date,
        paidByEmployeeId,
        paidByCompany,
        recipientEmployeeId,
        recipientName: paidToStr || null,
        projectId,
        categoryKey: category || 'Other',
        particular,
        amount: amountVal,
        transactionCharge: txCharge,
        paymentMode: mode,
        location: location || null,
        productPhotoKey: prodPhoto || null,
        invoicePhotoKey: invoicePhoto || null,
        latePenalty,
        remarks: remarks || null,
        status: status,
        markingReason: reason || null,
        markedAt: markedAtStr ? parseDate(markedAtStr) : null,
        approvedAt: approvedAtStr ? parseDate(approvedAtStr) : null,
        createdFrom: 'IMPORT',
      },
      update: {
        amount: amountVal,
        status: status,
        markingReason: reason || null,
      },
    });

    insertedCount++;
    if (insertedCount % 500 === 0) {
      console.log(`Processed ${insertedCount} records...`);
    }
  }

  console.log(`Finished! Upserted: ${insertedCount}, Skipped: ${skippedCount}`);

  const totalInDb = await prisma.expenseRecord.count();
  console.log(`Total ExpenseRecords in database: ${totalInDb}`);

  await prisma.$disconnect();
}

run().catch((e) => {
  console.error('Import error:', e);
  process.exit(1);
});
