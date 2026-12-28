import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient, UnitSystem } from '@prisma/client';
import { seedDatabase } from './seed-data';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit() {
    await this.$connect();
    await this.ensureInitialData();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  async ensureInitialData(): Promise<void> {
    try {
      await this.appSettings.upsert({
        where: { id: 1 },
        update: {},
        create: { id: 1, unitSystem: UnitSystem.METRIC },
      });

      const count = await this.recipe.count();
      if (count === 0) {
        const seeded = await seedDatabase(this);
        this.logger.log(`Startup-Seed ausgeführt: ${seeded} Rezepte angelegt.`);
      }
    } catch (error: any) {
      this.logger.warn(`Initial-Seed Prüfung übersprungen: ${error?.message}`);
    }
  }
}
