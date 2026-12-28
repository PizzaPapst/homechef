import { IsEnum, IsOptional, IsString } from 'class-validator';
import { UnitSystem } from '@prisma/client';

export class ImportScreenshotDto {
  @IsOptional()
  @IsString()
  demoKey?: string;

  @IsOptional()
  @IsEnum(UnitSystem)
  targetUnitSystem?: UnitSystem;
}
