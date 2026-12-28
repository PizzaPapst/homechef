import { IsInt, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class RemoveRecipeShoppingDto {
  @IsOptional()
  @IsInt()
  recipeId?: number;

  @IsString()
  @IsNotEmpty()
  recipeTitle!: string;
}
