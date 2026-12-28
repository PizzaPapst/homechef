import { PrismaClient, UnitSystem } from '@prisma/client';
import { seedDatabase } from '../src/prisma/seed-data';

const prisma = new PrismaClient();

async function main() {
  const existingCount = await prisma.recipe.count();
  await prisma.appSettings.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1, unitSystem: UnitSystem.METRIC },
  });

  if (existingCount === 0) {
    const count = await seedDatabase(prisma);
    console.log(`Seed erfolgreich: ${count} Rezepte angelegt.`);
  } else {
    console.log(`Datenbank enthält bereits ${existingCount} Rezepte – Seed übersprungen.`);
  }
}

main()
  .catch((err) => {
    console.error('Seed-Fehler:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
