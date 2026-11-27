#!/usr/bin/env node
/**
 * RCXOS Employee Data Import Tool
 * Imports employee records from Google Sheets (exported as CSV) directly into PostgreSQL via Prisma.
 *
 * Usage:
 *   node apps/api/scripts/import-employees.mjs <path-to-csv> [--images-dir <path>] [--dry-run]
 *
 * Example:
 *   node apps/api/scripts/import-employees.mjs ./employees.csv
 *   node apps/api/scripts/import-employees.mjs ./employees.csv --images-dir "./Employee Database_Images"
 */

import dotenv from 'dotenv';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, basename, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

// Load .env from apps/api/.env or current working directory
const __dirname = fileURLToPath(new URL('.', import.meta.url));
dotenv.config({ path: resolve(__dirname, '../.env') });
dotenv.config();
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../dist/generated/prisma/client.js';

// ── Helpers ──

function parseCSV(content) {
  const rows = [];
  let currentRow = [];
  let currentVal = '';
  let inQuotes = false;
  let i = 0;

  while (i < content.length) {
    const char = content[i];

    if (char === '"') {
      if (inQuotes && content[i + 1] === '"') {
        currentVal += '"';
        i += 2;
        continue;
      } else {
        inQuotes = !inQuotes;
        i++;
        continue;
      }
    }

    if (!inQuotes) {
      if (char === ',') {
        currentRow.push(currentVal.trim());
        currentVal = '';
        i++;
        continue;
      }
      if (char === '\r') {
        if (content[i + 1] === '\n') {
          i++;
        }
        currentRow.push(currentVal.trim());
        currentVal = '';
        if (currentRow.some((col) => col.length > 0)) {
          rows.push(currentRow);
        }
        currentRow = [];
        i++;
        continue;
      }
      if (char === '\n') {
        currentRow.push(currentVal.trim());
        currentVal = '';
        if (currentRow.some((col) => col.length > 0)) {
          rows.push(currentRow);
        }
        currentRow = [];
        i++;
        continue;
      }
    }

    currentVal += char;
    i++;
  }

  if (currentVal.length > 0 || currentRow.length > 0) {
    currentRow.push(currentVal.trim());
    if (currentRow.some((col) => col.length > 0)) {
      rows.push(currentRow);
    }
  }

  if (rows.length < 2) {
    throw new Error('CSV must contain a header row and at least one data row.');
  }

  const rawHeaders = rows[0];
  const headers = rawHeaders.map((h) =>
    h.toLowerCase().replace(/[^a-z0-9]/g, '')
  );

  const parsedRows = [];
  for (let r = 1; r < rows.length; r++) {
    const values = rows[r];
    const obj = {};
    headers.forEach((h, index) => {
      obj[h] = values[index] !== undefined ? values[index] : '';
    });
    parsedRows.push(obj);
  }

  return { headers, rows: parsedRows };
}

function parseDate(dateStr) {
  if (!dateStr || !dateStr.trim() || dateStr === '—' || dateStr === '-') return null;
  const cleaned = dateStr.trim();

  // Format: DD-MM-YYYY or DD/MM/YYYY
  const dmyMatch = cleaned.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, '0');
    const month = dmyMatch[2].padStart(2, '0');
    const year = dmyMatch[3];
    const iso = `${year}-${month}-${day}T00:00:00.000Z`;
    const d = new Date(iso);
    return isNaN(d.getTime()) ? null : d;
  }

  // Format: YYYY-MM-DD
  const ymdMatch = cleaned.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (ymdMatch) {
    const iso = `${ymdMatch[1]}-${ymdMatch[2].padStart(2, '0')}-${ymdMatch[3].padStart(2, '0')}T00:00:00.000Z`;
    const d = new Date(iso);
    return isNaN(d.getTime()) ? null : d;
  }

  const d = new Date(cleaned);
  return isNaN(d.getTime()) ? null : d;
}

function parseRating(ratingStr) {
  if (!ratingStr) return null;
  const str = String(ratingStr).trim();
  // Count solid stars ★
  const solidStars = (str.match(/★/g) || []).length;
  if (solidStars > 0) return Math.min(5, solidStars);

  // If number
  const num = parseInt(str, 10);
  if (!isNaN(num) && num >= 0 && num <= 5) return num;

  return null;
}

function parseEmployeeNumber(idStr, rowIndex) {
  if (!idStr) return rowIndex + 1;
  const match = String(idStr).match(/RCX(\d+)/i) || String(idStr).match(/(\d+)/);
  if (match) {
    return parseInt(match[1], 10);
  }
  return rowIndex + 1;
}

function cleanStatus(statusStr) {
  if (!statusStr) return 'Working';
  const s = statusStr.trim().toLowerCase();
  if (s.includes('not working') || s.includes('left') || s.includes('resigned')) return 'Not working';
  if (s.includes('part time')) return 'Part Time';
  if (s.includes('blacklist')) return 'Blacklisted';
  return 'Working';
}

function cleanInsurance(insStr) {
  if (!insStr) return null;
  const s = insStr.trim().toLowerCase();
  if (s.includes('active')) return 'Active';
  if (s.includes('no insurance') || s.includes('none') || s.includes('no')) return 'No Insurance';
  if (s.includes('inactive')) return 'Inactive';
  return insStr.trim();
}

// ── Main Import Runner ──

async function main() {
  const args = process.argv.slice(2);
  const csvArg = args.find((a) => !a.startsWith('--'));
  const isDryRun = args.includes('--dry-run');

  const imagesDirIdx = args.indexOf('--images-dir');
  const imagesDir = imagesDirIdx !== -1 ? args[imagesDirIdx + 1] : null;

  let csvPath = csvArg ? resolve(process.cwd(), csvArg) : null;
  if (!csvPath || !existsSync(csvPath)) {
    const defaultCandidates = [
      resolve(process.cwd(), 'employees.csv'),
      resolve(process.cwd(), 'employee.csv'),
    ];
    const found = defaultCandidates.find((c) => existsSync(c));
    if (found) {
      csvPath = found;
    } else {
      console.error(`Error: CSV file not found at: ${csvArg || 'employees.csv'}`);
      process.exit(1);
    }
  }

  console.log(`\n========================================`);
  console.log(`   RCXOS Employee Data Import Tool      `);
  console.log(`========================================`);
  console.log(`CSV File: ${csvPath}`);
  console.log(`Mode:     ${isDryRun ? 'DRY-RUN (Validation only)' : 'LIVE IMPORT (Writing to Database)'}`);
  if (imagesDir) console.log(`Photos:   ${resolve(process.cwd(), imagesDir)}`);

  const content = readFileSync(csvPath, 'utf8');
  const { headers, rows } = parseCSV(content);

  console.log(`Parsed ${rows.length} records. Header columns identified: ${headers.length}`);

  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL is not configured in .env');
    process.exit(1);
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({
      connectionString: process.env.DATABASE_URL,
    }),
  });

  let imported = 0;
  let updated = 0;
  let skipped = 0;
  const errors = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];

    // Find columns using fuzzy header names
    const getVal = (...keys) => {
      for (const k of keys) {
        const normalized = k.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (row[normalized] !== undefined && row[normalized] !== '') {
          return row[normalized].trim();
        }
      }
      return null;
    };

    const rawName = getVal('name', 'employeename');
    const employeeIdStr = getVal('employeeid', 'id', 'empcode');
    const employeeNumber = parseEmployeeNumber(employeeIdStr, i);
    const code = `RCX${String(employeeNumber).padStart(5, '0')}`;
    const name = rawName ? rawName.replace(/\s+/g, ' ').trim().slice(0, 150) : code;
    const roleRaw = getVal('role', 'designation', 'position');
    const role = roleRaw ? roleRaw.replace(/\s+/g, ' ').trim().slice(0, 100) : null;
    const personalNumber = getVal('personalnumber', 'phone', 'contactnumber', 'mobile');
    const currentAddress = getVal('currentaddress', 'address');
    const permanentAddress = getVal('permanentaddress', 'hometownaddress');
    const jobType = getVal('jobtype', 'employmenttype');
    const status = cleanStatus(getVal('status', 'employmentstatus'));
    const insuranceStatus = cleanInsurance(getVal('insurancestatus', 'insurance'));
    const employeeRating = parseRating(getVal('employeerating', 'rating', 'stars'));

    const accountNumber = getVal('accountnumber', 'bankaccount', 'accno');
    const ifscCode = getVal('ifcscode', 'ifscode', 'ifsccode', 'ifsc');
    const aadhaarNumber = getVal('aadharnumber', 'aadhaarnumber', 'aadhaar');

    const joiningDate = parseDate(getVal('joiningdate', 'doj'));
    const idExpiryDate = parseDate(getVal('idexpirydate', 'expirydate'));
    const dateOfBirth = parseDate(getVal('dateofbirth', 'dob', 'birthdate'));
    const bloodGroup = getVal('bloodgroup', 'blood');

    const personalEmail = getVal('personalemailid', 'personalemail', 'email');
    const officialEmail = getVal('officialemailid', 'officialemail', 'workemail');
    const officialContact = getVal('officialcontact', 'workcontact');
    const emergencyContact = getVal('emergencycontact', 'emergency');
    const leavingDate = parseDate(getVal('leavingdate', 'dateofleaving', 'resignationdate'));

    const inAppPhoto = getVal('inappphoto', 'photo');
    const photo = inAppPhoto ? { path: inAppPhoto } : undefined;

    const documentsLink = getVal('documents', 'document', 'drivefolder');
    const links = getVal('links');
    const documents = documentsLink ? { folderUrl: documentsLink, linkTitle: links || 'Documents' } : undefined;

    const data = {
      name,
      role: role || null,
      personalNumber: personalNumber ? String(personalNumber).slice(0, 30) : null,
      currentAddress: currentAddress || null,
      permanentAddress: permanentAddress || null,
      jobType: jobType ? jobType.slice(0, 50) : null,
      status: status || 'Working',
      insuranceStatus: insuranceStatus ? insuranceStatus.slice(0, 30) : null,
      employeeRating: employeeRating !== null ? employeeRating : null,
      accountNumber: accountNumber ? String(accountNumber).trim().slice(0, 50) : null,
      ifscCode: ifscCode ? String(ifscCode).replace(/\s+/g, '').slice(0, 11).toUpperCase() : null,
      aadhaarNumber: aadhaarNumber ? String(aadhaarNumber).replace(/\D/g, '').slice(0, 12) : null,
      joiningDate,
      idExpiryDate,
      dateOfBirth,
      bloodGroup: bloodGroup ? bloodGroup.replace(/\s+/g, '').toUpperCase().slice(0, 3) : null,
      personalEmail: personalEmail ? personalEmail.toLowerCase().slice(0, 254) : null,
      officialEmail: officialEmail ? officialEmail.toLowerCase().slice(0, 254) : null,
      officialContact: officialContact ? String(officialContact).slice(0, 30) : null,
      emergencyContact: emergencyContact ? String(emergencyContact).slice(0, 30) : null,
      leavingDate,
      ...(photo ? { photo } : {}),
      ...(documents ? { documents } : {}),
    };

    if (isDryRun) {
      console.log(`[DRY-RUN] Row ${i + 1}: ${code} - ${name} (${role || 'No Role'}) | Status: ${status}`);
      imported++;
      continue;
    }

    try {
      // Upsert by employeeNumber
      const existing = await prisma.employee.findUnique({
        where: { employeeNumber },
      });

      if (existing) {
        await prisma.employee.update({
          where: { employeeNumber },
          data: {
            ...data,
            updatedAt: new Date(),
          },
        });
        updated++;
        process.stdout.write(`Updated  [${code}] ${name}\n`);
      } else {
        await prisma.employee.create({
          data: {
            ...data,
            employeeNumber,
          },
        });
        imported++;
        process.stdout.write(`Inserted [${code}] ${name}\n`);
      }
    } catch (err) {
      errors.push({ row: i + 1, code, name, error: err.message });
      console.error(`Error importing row ${i + 1} (${code} ${name}):`, err.message);
    }
  }

  // Sync sequence in postgres so future autoincrement doesn't conflict
  if (!isDryRun) {
    try {
      await prisma.$executeRawUnsafe(`
        SELECT setval(
          pg_get_serial_sequence('"Employee"', 'employeeNumber'),
          COALESCE((SELECT MAX("employeeNumber") FROM "Employee"), 1)
        );
      `);
    } catch (e) {
      // Non-fatal if sequence differs
    }
  }

  console.log(`\n========================================`);
  console.log(`            IMPORT SUMMARY              `);
  console.log(`========================================`);
  console.log(`Total Rows in CSV: ${rows.length}`);
  console.log(`New Inserted:     ${imported}`);
  console.log(`Existing Updated: ${updated}`);
  console.log(`Skipped Rows:     ${skipped}`);
  console.log(`Errors:           ${errors.length}`);
  console.log(`========================================\n`);

  if (errors.length > 0) {
    console.log('Errors encountered:');
    errors.forEach((e) => console.log(`- Row ${e.row} [${e.code}]: ${e.error}`));
  }

  await prisma.$disconnect();
}

main().catch((err) => {
  console.error('Fatal error during import:', err);
  process.exit(1);
});
