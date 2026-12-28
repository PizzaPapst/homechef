import {
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { UnitSystem } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { DEFAULT_PANTRY_STAPLES, seedDatabase } from '../prisma/seed-data';

@Controller('admin')
export class AdminController {
  constructor(private readonly prisma: PrismaService) {}

  @Post('reset')
  @HttpCode(HttpStatus.OK)
  async resetDatabase(@Headers('x-admin-key') adminKey?: string) {
    const expectedKey =
      process.env.ADMIN_RESET_KEY?.trim() || 'eval-reset-2026';

    if (!adminKey || adminKey.trim() !== expectedKey) {
      throw new UnauthorizedException('Ungültiger Admin-Reset-Schlüssel.');
    }

    const recipesCount = await this.prisma.$transaction(async (tx) => {
      await tx.recipeNote.deleteMany();
      await tx.ingredient.deleteMany();
      await tx.instruction.deleteMany();
      await tx.recipe.deleteMany();
      await tx.shoppingItem.deleteMany();
      await tx.appSettings.upsert({
        where: { id: 1 },
        update: {
          unitSystem: UnitSystem.METRIC,
          pantryStaples: [...DEFAULT_PANTRY_STAPLES],
        },
        create: {
          id: 1,
          unitSystem: UnitSystem.METRIC,
          pantryStaples: [...DEFAULT_PANTRY_STAPLES],
        },
      });

      return seedDatabase(tx);
    });

    return {
      reset: true,
      recipesCount,
      unitSystem: UnitSystem.METRIC,
    };
  }
}
