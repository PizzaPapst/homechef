export type UnitSystemType = 'METRIC' | 'IMPERIAL';

export interface ConvertibleIngredient {
  name: string;
  normalizedName: string;
  amount: number | null;
  unit: string | null;
  stepNumber?: number | null;
  orderIndex?: number;
}

export interface ConvertibleInstruction {
  stepNumber: number;
  text: string;
}

export interface ConvertedRecipeResult {
  ingredients: ConvertibleIngredient[];
  instructions: ConvertibleInstruction[];
  detectedUnitSystem: UnitSystemType;
  appliedUnitSystem: UnitSystemType;
  convertedFromOriginal: boolean;
}

const IMPERIAL_UNITS = new Set([
  'cup',
  'cups',
  'tbsp',
  'tablespoon',
  'tablespoons',
  'tsp',
  'teaspoon',
  'teaspoons',
  'oz',
  'ounce',
  'ounces',
  'fl oz',
  'fl. oz',
  'fluid ounce',
  'fluid ounces',
  'lb',
  'lbs',
  'pound',
  'pounds',
]);

const METRIC_UNITS = new Set([
  'g',
  'gr',
  'gramm',
  'kg',
  'kilogramm',
  'ml',
  'milliliter',
  'l',
  'liter',
  'el',
  'esslöffel',
  'tl',
  'teelöffel',
]);

function roundTo(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function getCupToMetricRule(ingredientName: string, normalizedName: string): { factor: number; unit: 'g' | 'ml' } {
  const combined = `${ingredientName} ${normalizedName}`.toLowerCase();

  if (combined.includes('mehl') || combined.includes('flour')) {
    return { factor: 120, unit: 'g' };
  }
  if (combined.includes('zucker') || combined.includes('sugar')) {
    return { factor: 200, unit: 'g' };
  }
  if (
    combined.includes('schokodrops') ||
    combined.includes('chocolate chip') ||
    combined.includes('schokoladendrops') ||
    combined.includes('schoko')
  ) {
    return { factor: 170, unit: 'g' };
  }
  if (combined.includes('haferflocken') || combined.includes('oat')) {
    return { factor: 90, unit: 'g' };
  }
  if (combined.includes('butter')) {
    return { factor: 225, unit: 'g' };
  }
  if (
    combined.includes('käse') ||
    combined.includes('kaese') ||
    combined.includes('cheese') ||
    combined.includes('cheddar') ||
    combined.includes('parmesan') ||
    combined.includes('mozzarella')
  ) {
    return { factor: 110, unit: 'g' };
  }

  return { factor: 240, unit: 'ml' };
}

export function detectUnitSystem(
  ingredients: Array<{ unit?: string | null }>,
  instructions: Array<{ text: string }> = [],
): UnitSystemType {
  for (const ing of ingredients) {
    const u = (ing.unit ?? '').trim().toLowerCase();
    if (IMPERIAL_UNITS.has(u)) return 'IMPERIAL';
  }
  for (const inst of instructions) {
    if (/\d+\s*°?\s*F\b/i.test(inst.text)) return 'IMPERIAL';
  }
  for (const ing of ingredients) {
    const u = (ing.unit ?? '').trim().toLowerCase();
    if (METRIC_UNITS.has(u)) return 'METRIC';
  }
  for (const inst of instructions) {
    if (/\d+\s*°\s*C\b/i.test(inst.text)) return 'METRIC';
  }
  return 'METRIC';
}

export function convertIngredientUnit(
  ingredient: ConvertibleIngredient,
  targetSystem: UnitSystemType,
): ConvertibleIngredient {
  const unitRaw = ingredient.unit?.trim() ?? null;
  if (!unitRaw || ingredient.amount == null || !Number.isFinite(ingredient.amount)) {
    return { ...ingredient };
  }

  const u = unitRaw.toLowerCase();
  const amount = ingredient.amount;

  if (targetSystem === 'METRIC') {
    if (u === 'cup' || u === 'cups') {
      const rule = getCupToMetricRule(ingredient.name, ingredient.normalizedName);
      return {
        ...ingredient,
        amount: Math.round(amount * rule.factor),
        unit: rule.unit,
      };
    }
    if (u === 'tbsp' || u === 'tablespoon' || u === 'tablespoons') {
      return { ...ingredient, amount: roundTo(amount, 2), unit: 'EL' };
    }
    if (u === 'tsp' || u === 'teaspoon' || u === 'teaspoons') {
      return { ...ingredient, amount: roundTo(amount, 2), unit: 'TL' };
    }
    if (u === 'oz' || u === 'ounce' || u === 'ounces') {
      return { ...ingredient, amount: Math.round(amount * 28.35), unit: 'g' };
    }
    if (u === 'fl oz' || u === 'fl. oz' || u === 'fluid ounce' || u === 'fluid ounces') {
      return { ...ingredient, amount: Math.round(amount * 30), unit: 'ml' };
    }
    if (u === 'lb' || u === 'lbs' || u === 'pound' || u === 'pounds') {
      return { ...ingredient, amount: Math.round(amount * 454), unit: 'g' };
    }
    return { ...ingredient };
  }

  // targetSystem === 'IMPERIAL'
  if (u === 'g' || u === 'gr' || u === 'gramm') {
    if (amount >= 454) {
      return { ...ingredient, amount: roundTo(amount / 454, 1), unit: 'lb' };
    }
    return { ...ingredient, amount: roundTo(amount / 28.35, 1), unit: 'oz' };
  }
  if (u === 'kg' || u === 'kilogramm') {
    return { ...ingredient, amount: roundTo(amount * 2.205, 1), unit: 'lb' };
  }
  if (u === 'ml' || u === 'milliliter') {
    if (amount >= 60) {
      return { ...ingredient, amount: roundTo(amount / 240, 2), unit: 'cups' };
    }
    return { ...ingredient, amount: roundTo(amount / 15, 1), unit: 'tbsp' };
  }
  if (u === 'l' || u === 'liter') {
    return { ...ingredient, amount: roundTo((amount * 1000) / 240, 2), unit: 'cups' };
  }
  if (u === 'el' || u === 'esslöffel') {
    return { ...ingredient, amount: roundTo(amount, 2), unit: 'tbsp' };
  }
  if (u === 'tl' || u === 'teelöffel') {
    return { ...ingredient, amount: roundTo(amount, 2), unit: 'tsp' };
  }

  return { ...ingredient };
}

export function convertTemperatureInText(text: string, targetSystem: UnitSystemType): string {
  if (!text) return text;

  if (targetSystem === 'METRIC') {
    return text.replace(/(\d+(?:[.,]\d+)?)\s*°?\s*F\b/gi, (_, numStr: string) => {
      const f = parseFloat(numStr.replace(',', '.'));
      if (!Number.isFinite(f)) return `${numStr} °F`;
      const c = Math.round(((f - 32) * 5) / 9);
      return `${c} °C`;
    });
  }

  return text.replace(/(\d+(?:[.,]\d+)?)\s*°\s*C\b/gi, (_, numStr: string) => {
    const c = parseFloat(numStr.replace(',', '.'));
    if (!Number.isFinite(c)) return `${numStr} °C`;
    const f = Math.round((c * 9) / 5 + 32);
    return `${f} °F`;
  });
}

export function convertRecipeUnits(
  ingredients: ConvertibleIngredient[],
  instructions: ConvertibleInstruction[],
  targetSystem: UnitSystemType,
): ConvertedRecipeResult {
  const detectedUnitSystem = detectUnitSystem(ingredients, instructions);

  const convertedIngredients = ingredients.map((ing) =>
    convertIngredientUnit(ing, targetSystem),
  );
  const convertedInstructions = instructions.map((inst) => ({
    ...inst,
    text: convertTemperatureInText(inst.text, targetSystem),
  }));

  const anyChanged =
    detectedUnitSystem !== targetSystem ||
    convertedIngredients.some(
      (ci, idx) =>
        ci.unit !== ingredients[idx].unit || ci.amount !== ingredients[idx].amount,
    ) ||
    convertedInstructions.some(
      (inst, idx) => inst.text !== instructions[idx].text,
    );

  return {
    ingredients: convertedIngredients,
    instructions: convertedInstructions,
    detectedUnitSystem,
    appliedUnitSystem: targetSystem,
    convertedFromOriginal: anyChanged,
  };
}

export function scaleAmount(
  amount: number | null | undefined,
  baseServings: number,
  targetServings: number,
): number | null {
  if (amount == null || !Number.isFinite(amount)) return null;
  if (!Number.isFinite(baseServings) || baseServings <= 0) return roundTo(amount, 2);
  if (!Number.isFinite(targetServings) || targetServings <= 0) return roundTo(amount, 2);
  return roundTo(amount * (targetServings / baseServings), 2);
}
