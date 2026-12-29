const UNIT_ALIAS_MAP: Record<string, string> = {
  stk: 'Stk.',
  'stk.': 'Stk.',
  stück: 'Stk.',
  stueck: 'Stk.',
  stücke: 'Stk.',
  stuecke: 'Stk.',
  'st.': 'Stk.',
  el: 'EL',
  'el.': 'EL',
  esslöffel: 'EL',
  essloeffel: 'EL',
  tl: 'TL',
  'tl.': 'TL',
  teelöffel: 'TL',
  teeloeffel: 'TL',
  zehe: 'Zehe',
  zehen: 'Zehe',
  knoblauchzehe: 'Zehe',
  knoblauchzehen: 'Zehe',
  dose: 'Dose',
  dosen: 'Dose',
  'dose/n': 'Dose',
  'kl. dose': 'Dose',
  'kl. dose/n': 'Dose',
  'kl. dosen': 'Dose',
  'gr. dose': 'Dose',
  'gr. dose/n': 'Dose',
  'gr. dosen': 'Dose',
  zweig: 'Zweig',
  zweige: 'Zweig',
  'zweig/e': 'Zweig',
  blatt: 'Blatt',
  blätter: 'Blatt',
  blaetter: 'Blatt',
  'blatt/blätter': 'Blatt',
  'blatt/blaetter': 'Blatt',
  kopf: 'Kopf',
  köpfe: 'Kopf',
  koepfe: 'Kopf',
  knolle: 'Knolle',
  knollen: 'Knolle',
  glas: 'Glas',
  gläser: 'Glas',
  glaeser: 'Glas',
  'glas/gläser': 'Glas',
  'glas/glaeser': 'Glas',
  g: 'g',
  gr: 'g',
  gramm: 'g',
  kg: 'kg',
  kilogramm: 'kg',
  kilo: 'kg',
  ml: 'ml',
  milliliter: 'ml',
  l: 'l',
  liter: 'l',
  pck: 'Pck.',
  'pck.': 'Pck.',
  päckchen: 'Pck.',
  paeckchen: 'Pck.',
  packung: 'Pck.',
  packungen: 'Pck.',
  prise: 'Prise',
  prisen: 'Prise',
  bund: 'Bund',
  bünde: 'Bund',
  buende: 'Bund',
  scheibe: 'Scheibe',
  scheiben: 'Scheibe',
  becher: 'Becher',
  stange: 'Stange',
  stangen: 'Stange',
  msp: 'Msp.',
  'msp.': 'Msp.',
  cup: 'cups',
  cups: 'cups',
  tbsp: 'tbsp',
  tablespoon: 'tbsp',
  tablespoons: 'tbsp',
  tsp: 'tsp',
  teaspoon: 'tsp',
  teaspoons: 'tsp',
  oz: 'oz',
  ounce: 'oz',
  ounces: 'oz',
  'fl oz': 'fl oz',
  'fl. oz': 'fl oz',
  lb: 'lb',
  lbs: 'lb',
  pound: 'lb',
  pounds: 'lb',
};

export function normalizeShoppingUnit(unit?: string | null): string | null {
  if (!unit) return null;
  const trimmed = unit.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  const strippedLower = trimmed
    .replace(/(?:\/n|\(n\)|\(e\))$/i, '')
    .trim()
    .toLowerCase();
  return UNIT_ALIAS_MAP[lower] ?? UNIT_ALIAS_MAP[strippedLower] ?? trimmed;
}

function roundAmount(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function combineNullableAmounts(
  a: number | null | undefined,
  b: number | null | undefined,
): number | null {
  const hasA = a != null && Number.isFinite(a);
  const hasB = b != null && Number.isFinite(b);
  if (!hasA && !hasB) return null;
  if (hasA && !hasB) return roundAmount(a as number);
  if (!hasA && hasB) return roundAmount(b as number);
  return roundAmount((a as number) + (b as number));
}

export interface MergeAmountResult {
  compatible: boolean;
  amount: number | null;
  unit: string | null;
}

export function tryMergeAmounts(
  existingAmount: number | null | undefined,
  existingUnit: string | null | undefined,
  incomingAmount: number | null | undefined,
  incomingUnit: string | null | undefined,
): MergeAmountResult {
  const u1 = normalizeShoppingUnit(existingUnit);
  const u2 = normalizeShoppingUnit(incomingUnit);

  const key1 = (u1 ?? '').toLowerCase();
  const key2 = (u2 ?? '').toLowerCase();

  // Identical units (including both empty/null)
  if (key1 === key2) {
    return {
      compatible: true,
      amount: combineNullableAmounts(existingAmount, incomingAmount),
      unit: u1 ?? u2 ?? null,
    };
  }

  // g <-> kg
  if ((key1 === 'g' && key2 === 'kg') || (key1 === 'kg' && key2 === 'g')) {
    const a1 =
      existingAmount != null && Number.isFinite(existingAmount)
        ? key1 === 'kg'
          ? existingAmount * 1000
          : existingAmount
        : null;
    const a2 =
      incomingAmount != null && Number.isFinite(incomingAmount)
        ? key2 === 'kg'
          ? incomingAmount * 1000
          : incomingAmount
        : null;
    return {
      compatible: true,
      amount: combineNullableAmounts(a1, a2),
      unit: 'g',
    };
  }

  // ml <-> l
  if ((key1 === 'ml' && key2 === 'l') || (key1 === 'l' && key2 === 'ml')) {
    const a1 =
      existingAmount != null && Number.isFinite(existingAmount)
        ? key1 === 'l'
          ? existingAmount * 1000
          : existingAmount
        : null;
    const a2 =
      incomingAmount != null && Number.isFinite(incomingAmount)
        ? key2 === 'l'
          ? incomingAmount * 1000
          : incomingAmount
        : null;
    return {
      compatible: true,
      amount: combineNullableAmounts(a1, a2),
      unit: 'ml',
    };
  }

  return {
    compatible: false,
    amount: existingAmount ?? null,
    unit: u1,
  };
}
