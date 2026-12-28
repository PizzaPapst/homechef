import { Injectable } from '@nestjs/common';
import { AppSettings, UnitSystem } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { DEFAULT_PANTRY_STAPLES } from '../prisma/seed-data';
import { UpdateSettingsDto } from './dto/update-settings.dto';

function normalizePantryStaples(input: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of input) {
    const trimmed = typeof raw === 'string' ? raw.trim() : '';
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async getSettings(): Promise<AppSettings> {
    return this.prisma.appSettings.upsert({
      where: { id: 1 },
      update: {},
      create: {
        id: 1,
        unitSystem: UnitSystem.METRIC,
        pantryStaples: [...DEFAULT_PANTRY_STAPLES],
      },
    });
  }

  async updateSettings(dto: UpdateSettingsDto): Promise<AppSettings> {
    const updateData: {
      unitSystem?: UnitSystem;
      pantryStaples?: string[];
    } = {};

    if (dto.unitSystem !== undefined) {
      updateData.unitSystem = dto.unitSystem;
    }

    if (dto.resetPantryStaples === true) {
      updateData.pantryStaples = [...DEFAULT_PANTRY_STAPLES];
    } else if (dto.pantryStaples !== undefined) {
      updateData.pantryStaples = normalizePantryStaples(dto.pantryStaples);
    }

    return this.prisma.appSettings.upsert({
      where: { id: 1 },
      update: updateData,
      create: {
        id: 1,
        unitSystem: updateData.unitSystem ?? UnitSystem.METRIC,
        pantryStaples:
          updateData.pantryStaples ?? [...DEFAULT_PANTRY_STAPLES],
      },
    });
  }
}
