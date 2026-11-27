import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../dist/generated/prisma/client.js';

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
    console.log('[Auto-Link] Connecting to database...');
    const employees = await prisma.employee.findMany({
      where: { deletedAt: null },
      select: { id: true, name: true, employeeNumber: true },
    });
    console.log(`[Auto-Link] Loaded ${employees.length} active employees.`);

    const periodicBills = await prisma.periodicBill.findMany({
      where: { deletedAt: null },
      select: { id: true, billNumber: true, name: true, vendorPayee: true, categoryKey: true },
    });
    console.log(`[Auto-Link] Loaded ${periodicBills.length} active periodic bills.`);

    const unlinkedDebits = await prisma.expenseRecord.findMany({
      where: {
        paidByCompany: true,
        OR: [
          { recipientEmployeeId: null },
          { periodicBillId: null },
        ],
      },
      orderBy: { date: 'asc' },
    });
    console.log(`[Auto-Link] Found ${unlinkedDebits.length} company debit records to evaluate.`);

    let linkedEmployees = 0;
    let linkedBills = 0;
    let unmatched = 0;

    const normalize = (str) => {
      return (str || '')
        .replace(/\b(salary|advance|payment|wages|rent|bill|monthly|payout|transfer|upi|imps|neft)\b/gi, '')
        .replace(/[^a-zA-Z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
    };

    for (const debit of unlinkedDebits) {
      const cat = (debit.categoryKey || '').trim().toLowerCase();
      const rawPart = (debit.particular || '').trim();
      const rawRecip = (debit.recipientName || '').trim();

      const isEmpCat =
        cat === 'salary' || cat === 'wages' || cat === 'fund transfer' || cat === 'staff expenses';
      const isPeriodicCat =
        cat === 'rent' ||
        cat === 'electricity' ||
        cat === 'internet' ||
        cat === 'internet & mobile recharge' ||
        cat === 'subscription' ||
        cat === 'maintenance' ||
        cat === 'periodic bills';

      let empUpdated = false;
      let billUpdated = false;

      if (isEmpCat && !debit.recipientEmployeeId) {
        let matchedEmp = null;

        if (rawRecip) {
          matchedEmp = employees.find((e) => e.name.trim().toLowerCase() === rawRecip.toLowerCase()) || null;
        }
        if (!matchedEmp && rawPart) {
          matchedEmp = employees.find((e) => e.name.trim().toLowerCase() === rawPart.toLowerCase()) || null;
        }

        // 3. Fallback: Tokenized / First-name / Substring matching
        if (!matchedEmp) {
          const normPart = normalize(rawPart);
          const normRecip = normalize(rawRecip);

          // Check if employee name starts with or has the exact token
          const candidates = employees.filter((emp) => {
            const empNameLower = emp.name.trim().toLowerCase();
            const normEmp = normalize(emp.name);
            const empTokens = empNameLower.split(/\s+/);

            // Exact normalized match
            if (normEmp && (normPart === normEmp || normRecip === normEmp)) return true;

            // Raw contains full employee name
            if (empNameLower.length >= 3 && (rawPart.toLowerCase().includes(empNameLower) || rawRecip.toLowerCase().includes(empNameLower))) return true;

            // Employee name contains normalized part as a distinct word (e.g., "Aphjal" in "Aphjal Ansari", "Sudhanshu" in "Sudhanshu Kumar")
            if (normPart.length >= 3 && empTokens.some((t) => t === normPart)) return true;
            if (normRecip.length >= 3 && empTokens.some((t) => t === normRecip)) return true;

            // Match by employee code or number
            const empNumStr = String(emp.employeeNumber ?? '');
            const empCodeStr = `rcx${empNumStr.padStart(5, '0')}`;
            if (
              empNumStr &&
              (rawPart.toLowerCase().includes(empCodeStr) ||
                rawRecip.toLowerCase().includes(empCodeStr) ||
                rawPart.toLowerCase().includes(empNumStr) ||
                rawRecip.toLowerCase().includes(empNumStr))
            ) {
              return true;
            }

            return false;
          });

          if (candidates.length === 1) {
            matchedEmp = candidates[0];
          } else if (candidates.length > 1) {
            console.warn(`[AMBIGUOUS] Multiple employees match "${rawPart || rawRecip}": ${candidates.map(c => c.name).join(', ')}. Leaving unlinked for manual review.`);
          }
        }

        if (matchedEmp) {
          await prisma.expenseRecord.update({
            where: { id: debit.id },
            data: {
              recipientEmployeeId: matchedEmp.id,
              recipientName: debit.recipientName || matchedEmp.name,
            },
          });
          linkedEmployees++;
          empUpdated = true;
          console.log(`[LINKED EMP] Debit ${debit.id.slice(0, 8)} (${debit.date.toISOString().slice(0, 10)}) "${debit.particular}" => ${matchedEmp.name} (${matchedEmp.employeeNumber || 'Emp'})`);
        }
      }

      if (isPeriodicCat && !debit.periodicBillId) {
        let matchedBill = null;

        for (const bill of periodicBills) {
          const billNameLower = bill.name.trim().toLowerCase();
          const vendorLower = (bill.vendorPayee || '').trim().toLowerCase();

          if (
            (billNameLower && (rawPart.toLowerCase().includes(billNameLower) || rawRecip.toLowerCase().includes(billNameLower))) ||
            (vendorLower && (rawPart.toLowerCase().includes(vendorLower) || rawRecip.toLowerCase().includes(vendorLower)))
          ) {
            matchedBill = bill;
            break;
          }
        }

        if (!matchedBill && cat === 'rent') {
          const rentBills = periodicBills.filter((b) => b.categoryKey.toLowerCase() === 'rent');
          if (rentBills.length === 1) {
            matchedBill = rentBills[0];
          }
        }

        if (matchedBill) {
          await prisma.expenseRecord.update({
            where: { id: debit.id },
            data: {
              periodicBillId: matchedBill.id,
              recipientName: debit.recipientName || matchedBill.vendorPayee || undefined,
            },
          });
          linkedBills++;
          billUpdated = true;
          console.log(`[LINKED BILL] Debit ${debit.id.slice(0, 8)} (${debit.date.toISOString().slice(0, 10)}) "${debit.particular}" => Bill #${matchedBill.billNumber} (${matchedBill.name})`);
        }
      }

      if (!empUpdated && !billUpdated) {
        unmatched++;
        console.log(`[UNMATCHED] Debit ${debit.id.slice(0, 8)} (${debit.date.toISOString().slice(0, 10)}) [${debit.categoryKey}] "${debit.particular}" ₹${debit.amount}`);
      }
    }

    console.log('\n==========================================');
    console.log(`[Summary] Total Evaluated: ${unlinkedDebits.length}`);
    console.log(`[Summary] Linked to Employees: ${linkedEmployees}`);
    console.log(`[Summary] Linked to Periodic Bills: ${linkedBills}`);
    console.log(`[Summary] Unmatched: ${unmatched}`);
    console.log('==========================================\n');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('[Error during linking]', err);
  process.exit(1);
});
