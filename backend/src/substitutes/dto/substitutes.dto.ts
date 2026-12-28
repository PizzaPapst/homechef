import { IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class SubstitutesDto {
  @IsString()
  @IsNotEmpty()
  ingredient!: string;

  @IsOptional()
  @IsString()
  recipeTitle?: string;

  @IsOptional()
  @IsIn(['sweet', 'savory'])
  dishContext?: 'sweet' | 'savory';
}
