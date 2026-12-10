import { seed } from '../src/seed.js';
import { prisma } from '../src/lib/prisma.js';

seed()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
