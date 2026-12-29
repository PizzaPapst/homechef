import {
  cleanIngredientName,
  normalizeIngredientName,
} from './ingredient-normalizer';
import { normalizeShoppingUnit } from './shopping-aggregator';

export interface EnrichableIngredient {
  name: string;
  normalizedName?: string;
  amount: number | null;
  unit: string | null;
  stepNumber?: number | null;
  orderIndex?: number;
}

export interface EnrichedIngredientItem {
  index?: number;
  name: string;
  amount?: number | null;
  unit?: string | null;
  stepNumber?: number | null;
}

export function normalizeExistingIngredientVocabulary(
  names?: string[],
  limit = 250,
): string[] {
  if (!Array.isArray(names) || names.length === 0) return [];
  const result: string[] = [];
  const seen = new Set<string>();
  for (const raw of names) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
    if (result.length >= limit) break;
  }
  return result;
}

export function applyEnrichedIngredientItems<T extends EnrichableIngredient>(
  ingredients: T[],
  enrichedItems: EnrichedIngredientItem[],
): Array<T & { normalizedName: string; stepNumber: number | null }> {
  const hasExplicitIndices =
    Array.isArray(enrichedItems) &&
    enrichedItems.some(
      (e) => typeof e?.index === 'number' && Number.isInteger(e.index),
    );

  return ingredients.map((ing, idx) => {
    const match =
      Array.isArray(enrichedItems) && enrichedItems.length > 0
        ? hasExplicitIndices
          ? enrichedItems.find((e) => e.index === idx) ??
            enrichedItems.find(
              (e) =>
                typeof e.name === 'string' &&
                e.name.toLowerCase() === ing.name.toLowerCase(),
            )
          : enrichedItems.find(
              (e) =>
                typeof e.name === 'string' &&
                e.name.toLowerCase() === ing.name.toLowerCase(),
            ) ?? enrichedItems[idx]
        : undefined;

    const fallbackCleanName = cleanIngredientName(ing.name.trim()) || ing.name.trim();
    const cleanedName =
      typeof match?.name === 'string' && match.name.trim().length > 0
        ? cleanIngredientName(match.name.trim()) || match.name.trim()
        : fallbackCleanName;

    const nextAmount =
      typeof match?.amount === 'number' &&
      Number.isFinite(match.amount) &&
      match.amount > 0
        ? match.amount
        : match?.amount === null && ing.amount === null
          ? null
          : ing.amount;

    const normalizedFallbackUnit =
      typeof ing.unit === 'string' && ing.unit.trim().length > 0
        ? normalizeShoppingUnit(ing.unit) ?? ing.unit.trim()
        : null;

    const nextUnit =
      typeof match?.unit === 'string' && match.unit.trim().length > 0
        ? normalizeShoppingUnit(match.unit) ?? normalizedFallbackUnit
        : match?.unit === null && ing.amount === null && match?.amount === null
          ? null
          : normalizedFallbackUnit;

    const existingStep =
      typeof ing.stepNumber === 'number' &&
      Number.isInteger(ing.stepNumber) &&
      ing.stepNumber > 0
        ? ing.stepNumber
        : null;

    const nextStepNumber =
      existingStep ??
      (typeof match?.stepNumber === 'number' &&
      Number.isInteger(match.stepNumber) &&
      match.stepNumber > 0
        ? match.stepNumber
        : null);

    return {
      ...ing,
      name: cleanedName,
      amount: nextAmount,
      unit: nextUnit,
      // Ticket 12 §3: NEVER overwrite deterministic normalizedName from AI
      normalizedName: normalizeIngredientName(cleanedName),
      stepNumber: nextStepNumber,
    };
  });
}
