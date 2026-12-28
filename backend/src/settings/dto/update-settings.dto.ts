import { IsArray, IsBoolean, IsEnum, IsOptional, IsString } from 'class-validator';
import { UnitSystem } from '@prisma/client';

export class UpdateSettingsDto {
  @IsOptional()
  @IsEnum(UnitSystem)
  unitSystem?: UnitSystem;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  pantryStaples?: string[];

  @IsOptional()
  @IsBoolean()
  resetPantryStaples?: boolean;
}
