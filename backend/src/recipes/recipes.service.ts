import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, SourceType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { normalizeIngredientName } from '../common/ingredient-normalizer';
import { normalizeShoppingUnit } from '../common/shopping-aggregator';
import { normalizeSourceUrl } from '../common/url-normalizer';
import { CreateRecipeDto } from './dto/create-recipe.dto';
import { UpdateRecipeDto } from './dto/update-recipe.dto';

const RECIPE_INCLUDE = {
  ingredients: {
    orderBy: { orderIndex: 'asc' as const },
  },
  instructions: {
    orderBy: { stepNumber: 'asc' as const },
  },
  notes: {
    orderBy: { createdAt: 'desc' as const },
  },
};

const SHORT_TOKEN_MAX_LENGTH = 3;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

type SearchMatchMode = 'prefix' | 'exact-word' | 'substring';

function matchesSearchTerm(
  text: string | null | undefined,
  term: string,
  mode: SearchMatchMode,
): boolean {
  if (!text || !term) return false;
  if (mode === 'exact-word') {
    const pattern = new RegExp(
      `(?:^|[^\\p{L}\\p{N}])${escapeRegExp(term)}(?:$|[^\\p{L}\\p{N}])`,
      'iu',
    );
    return pattern.test(text);
  }
  if (mode === 'prefix') {
    const pattern = new RegExp(
      `(?:^|[^\\p{L}\\p{N}])${escapeRegExp(term)}`,
      'iu',
    );
    return pattern.test(text);
  }
  return text.toLowerCase().includes(term.toLowerCase());
}

@Injectable()
export class RecipesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(q?: string, ingredients: string[] = []) {
    const tokens = this.tokenizeSearchQuery(q);
    const ingredientTerms = this.normalizeIngredientFilterList(ingredients);
    const where = this.buildSearchWhere(tokens, ingredientTerms);
    const recipes = await this.prisma.recipe.findMany({
      where,
      include: RECIPE_INCLUDE,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });

    if (tokens.length === 0 && ingredientTerms.length === 0) {
      return recipes;
    }

    return recipes.filter(
      (recipe) =>
        this.matchesAllSearchTokens(recipe, tokens) &&
        this.matchesAllIngredientPills(recipe, ingredientTerms),
    );
  }

  async getDistinctIngredientNames(limit = 250): Promise<string[]> {
    const grouped = await this.prisma.ingredient.groupBy({
      by: ['name'],
      _count: { name: true },
      orderBy: [{ _count: { name: 'desc' } }, { name: 'asc' }],
      take: Math.max(limit * 2, limit),
    });

    const result: string[] = [];
    const seen = new Set<string>();
    for (const row of grouped) {
      const trimmed = typeof row.name === 'string' ? row.name.trim() : '';
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(trimmed);
      if (result.length >= limit) break;
    }
    return result;
  }

  async findDuplicateBySourceUrl(
    rawUrl: string,
  ): Promise<{ id: number; title: string } | null> {
    const normalizedTarget = normalizeSourceUrl(rawUrl);
    if (!normalizedTarget) return null;

    const candidates = await this.prisma.recipe.findMany({
      where: { sourceUrl: { not: null } },
      select: { id: true, title: true, sourceUrl: true },
      orderBy: { id: 'asc' },
    });

    for (const candidate of candidates) {
      if (
        candidate.sourceUrl &&
        normalizeSourceUrl(candidate.sourceUrl) === normalizedTarget
      ) {
        return { id: candidate.id, title: candidate.title };
      }
    }

    return null;
  }

  async findOne(id: number) {
    const recipe = await this.prisma.recipe.findUnique({
      where: { id },
      include: RECIPE_INCLUDE,
    });
    if (!recipe) {
      throw new NotFoundException(`Rezept mit ID ${id} wurde nicht gefunden.`);
    }
    return recipe;
  }

  async create(dto: CreateRecipeDto) {
    const ingredientsData = (dto.ingredients ?? []).map((ing, idx) => ({
      name: ing.name.trim(),
      normalizedName: (ing.normalizedName?.trim() || normalizeIngredientName(ing.name)).toLowerCase(),
      amount: ing.amount ?? null,
      unit: normalizeShoppingUnit(ing.unit),
      stepNumber: ing.stepNumber ?? null,
      orderIndex: ing.orderIndex ?? idx,
    }));

    const instructionsData = (dto.instructions ?? []).map((inst, idx) => ({
      stepNumber: inst.stepNumber ?? idx + 1,
      text: inst.text.trim(),
    }));

    return this.prisma.recipe.create({
      data: {
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        sourceType: dto.sourceType ?? SourceType.MANUAL,
        sourceUrl: dto.sourceUrl?.trim() || null,
        imageUrl: dto.imageUrl?.trim() || null,
        servings: dto.servings ?? 2,
        prepTimeMinutes: dto.prepTimeMinutes ?? null,
        cookTimeMinutes: dto.cookTimeMinutes ?? null,
        ingredients: {
          create: ingredientsData,
        },
        instructions: {
          create: instructionsData,
        },
      },
      include: RECIPE_INCLUDE,
    });
  }

  async update(id: number, dto: UpdateRecipeDto) {
    await this.findOne(id);

    return this.prisma.$transaction(async (tx) => {
      const updateData: Prisma.RecipeUpdateInput = {};

      if (dto.title !== undefined) updateData.title = dto.title.trim();
      if (dto.description !== undefined) updateData.description = dto.description?.trim() || null;
      if (dto.sourceType !== undefined) updateData.sourceType = dto.sourceType;
      if (dto.sourceUrl !== undefined) updateData.sourceUrl = dto.sourceUrl?.trim() || null;
      if (dto.imageUrl !== undefined) updateData.imageUrl = dto.imageUrl?.trim() || null;
      if (dto.servings !== undefined) updateData.servings = dto.servings;
      if (dto.prepTimeMinutes !== undefined) updateData.prepTimeMinutes = dto.prepTimeMinutes;
      if (dto.cookTimeMinutes !== undefined) updateData.cookTimeMinutes = dto.cookTimeMinutes;

      if (dto.ingredients !== undefined) {
        await tx.ingredient.deleteMany({ where: { recipeId: id } });
        if (dto.ingredients.length > 0) {
          await tx.ingredient.createMany({
            data: dto.ingredients.map((ing, idx) => ({
              recipeId: id,
              name: ing.name.trim(),
              normalizedName: (
                ing.normalizedName?.trim() || normalizeIngredientName(ing.name)
              ).toLowerCase(),
              amount: ing.amount ?? null,
              unit: normalizeShoppingUnit(ing.unit),
              stepNumber: ing.stepNumber ?? null,
              orderIndex: ing.orderIndex ?? idx,
            })),
          });
        }
      }

      if (dto.instructions !== undefined) {
        await tx.instruction.deleteMany({ where: { recipeId: id } });
        if (dto.instructions.length > 0) {
          await tx.instruction.createMany({
            data: dto.instructions.map((inst, idx) => ({
              recipeId: id,
              stepNumber: inst.stepNumber ?? idx + 1,
              text: inst.text.trim(),
            })),
          });
        }
      }

      return tx.recipe.update({
        where: { id },
        data: updateData,
        include: RECIPE_INCLUDE,
      });
    });
  }

  async remove(id: number) {
    await this.findOne(id);
    await this.prisma.recipe.delete({ where: { id } });
    return { deleted: true, id };
  }

  private tokenizeSearchQuery(q?: string): string[] {
    if (!q || !q.trim()) return [];

    const trimmed = q.trim();
    const rawTokens = trimmed.includes(',')
      ? trimmed.split(',')
      : trimmed.split(/\s+/);

    return rawTokens
      .map((t) => t.toLowerCase().trim())
      .filter((t) => t.length > 0);
  }

  private normalizeIngredientFilterList(ingredients?: string[]): string[] {
    if (!Array.isArray(ingredients) || ingredients.length === 0) return [];
    const result: string[] = [];
    const seen = new Set<string>();
    for (const raw of ingredients) {
      if (typeof raw !== 'string') continue;
      const trimmed = raw.trim();
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(trimmed);
    }
    return result;
  }

  private buildSearchWhere(
    tokens: string[],
    ingredientTerms: string[] = [],
  ): Prisma.RecipeWhereInput | undefined {
    if (tokens.length === 0 && ingredientTerms.length === 0) return undefined;

    const andConditions: Prisma.RecipeWhereInput[] = tokens.map((tokenLower) => {
      const normalizedToken = normalizeIngredientName(tokenLower);
      const ingredientOr: Prisma.IngredientWhereInput[] = [
        { name: { contains: tokenLower, mode: 'insensitive' as const } },
      ];

      if (normalizedToken.length > 0) {
        ingredientOr.push({
          normalizedName: { contains: normalizedToken, mode: 'insensitive' as const },
        });
      }

      return {
        OR: [
          { title: { contains: tokenLower, mode: 'insensitive' as const } },
          { description: { contains: tokenLower, mode: 'insensitive' as const } },
          {
            ingredients: {
              some: {
                OR: ingredientOr,
              },
            },
          },
        ],
      };
    });

    for (const rawTerm of ingredientTerms) {
      const termLower = rawTerm.toLowerCase().trim();
      const normalizedTerm = normalizeIngredientName(termLower);
      const ingredientOr: Prisma.IngredientWhereInput[] = [
        { name: { contains: termLower, mode: 'insensitive' as const } },
      ];

      if (normalizedTerm.length > 0) {
        ingredientOr.push({
          normalizedName: { contains: normalizedTerm, mode: 'insensitive' as const },
        });
        if (normalizedTerm !== termLower) {
          ingredientOr.push({
            name: { contains: normalizedTerm, mode: 'insensitive' as const },
          });
        }
      }

      andConditions.push({
        ingredients: {
          some: {
            OR: ingredientOr,
          },
        },
      });
    }

    return { AND: andConditions };
  }

  private matchesAllIngredientPills(
    recipe: {
      ingredients: Array<{ name: string; normalizedName: string }>;
    },
    ingredientTerms: string[],
  ): boolean {
    if (ingredientTerms.length === 0) return true;

    return ingredientTerms.every((rawTerm) => {
      const tokenLower = rawTerm.toLowerCase().trim();
      if (!tokenLower) return true;

      const normalizedToken = normalizeIngredientName(tokenLower);
      const searchTerms = Array.from(
        new Set([tokenLower, normalizedToken].filter((t) => t.length > 0)),
      );

      return recipe.ingredients.some((ing) => {
        const ingName = (ing?.name || '').toLowerCase().trim();
        const storedNorm = (ing?.normalizedName || '').toLowerCase().trim();
        const computedNorm = normalizeIngredientName(ing?.name || '')
          .toLowerCase()
          .trim();
        const targets = Array.from(
          new Set([ingName, storedNorm, computedNorm].filter(Boolean)),
        );

        return searchTerms.some((t) =>
          targets.some((target) => matchesSearchTerm(target, t, 'exact-word')),
        );
      });
    });
  }

  private matchesAllSearchTokens(
    recipe: {
      title: string;
      description: string | null;
      ingredients: Array<{ name: string; normalizedName: string }>;
    },
    tokens: string[],
  ): boolean {
    return tokens.every((tokenLower) => {
      const normalizedToken = normalizeIngredientName(tokenLower);
      const userMode: SearchMatchMode =
        tokenLower.length <= SHORT_TOKEN_MAX_LENGTH ||
        (normalizedToken.length > 0 &&
          normalizedToken.length <= SHORT_TOKEN_MAX_LENGTH)
          ? 'prefix'
          : 'substring';
      const normMode: SearchMatchMode =
        normalizedToken.length > 0 &&
        (normalizedToken.length <= SHORT_TOKEN_MAX_LENGTH ||
          normalizedToken.length < tokenLower.length)
          ? 'exact-word'
          : 'substring';

      if (matchesSearchTerm(recipe.title, tokenLower, userMode)) return true;
      if (matchesSearchTerm(recipe.description, tokenLower, userMode)) return true;

      return recipe.ingredients.some((ing) => {
        if (matchesSearchTerm(ing.name, tokenLower, userMode)) return true;
        if (
          normalizedToken.length > 0 &&
          matchesSearchTerm(ing.normalizedName, normalizedToken, normMode)
        ) {
          return true;
        }
        return false;
      });
    });
  }
}
