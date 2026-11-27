import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../dist/generated/prisma/client.js';

const targetLoginCode = process.argv[2] || 'RCX00000';

async function main() {
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
  const prisma = new PrismaClient({ adapter });

  console.log(`Unlocking admin account [${targetLoginCode}]...`);
  const result = await prisma.$executeRawUnsafe(
    `UPDATE "UserAccount" 
     SET "failedLoginAttempts" = 0, "lockedUntil" = NULL 
     WHERE "loginCode" = '${targetLoginCode}';`
  );

  if (result > 0) {
    console.log(`SUCCESS: Account [${targetLoginCode}] is now unlocked and ready for login.`);
  } else {
    console.log(`NOTICE: No account found with login code "${targetLoginCode}".`);
  }

  await prisma.$disconnect();
}

main().catch((err) => {
  console.error('Error unlocking admin account:', err);
  process.exit(1);
});
