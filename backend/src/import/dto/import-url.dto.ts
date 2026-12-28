import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { UnitSystem } from '@prisma/client';

export class ImportUrlDto {
  @IsString()
  @IsNotEmpty()
  url!: string;

  @IsOptional()
  @IsEnum(UnitSystem)
  targetUnitSystem?: UnitSystem;
}
