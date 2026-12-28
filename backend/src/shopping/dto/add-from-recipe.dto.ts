import {
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class ShoppingRecipeItemInputDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsOptional()
  @IsString()
  normalizedName?: string;

  @IsOptional()
  @IsNumber()
  amount?: number | null;

  @IsOptional()
  @IsString()
  unit?: string | null;

  @IsOptional()
  @IsBoolean()
  isSubstitute?: boolean;

  @IsOptional()
  @IsString()
  originalName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  note?: string | null;
}

export class AddFromRecipeDto {
  @IsOptional()
  @IsInt()
  recipeId?: number;

  @IsString()
  @IsNotEmpty()
  recipeTitle!: string;

  @IsOptional()
  @IsString()
  imageUrl?: string | null;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ShoppingRecipeItemInputDto)
  items!: ShoppingRecipeItemInputDto[];
}
