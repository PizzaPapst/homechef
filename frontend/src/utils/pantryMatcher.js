export const DEFAULT_PANTRY_STAPLES = [
  'Salz',
  'Pfeffer',
  'Olivenöl',
  'Wasser',
  'Zucker',
  'Butter',
];

export const COMMON_PANTRY_SUGGESTIONS = [
  'Salz',
  'Pfeffer',
  'Olivenöl',
  'Wasser',
  'Zucker',
  'Butter',
  'Mehl',
  'Knoblauch',
  'Knoblauchpulver',
  'Zwiebel',
  'Pflanzenöl',
  'Sonnenblumenöl',
  'Essig',
  'Balsamico',
  'Senf',
  'Gemüsebrühe',
  'Paprikapulver',
  'Currypulver',
  'Oregano',
  'Basilikum',
  'Thymian',
  'Rosmarin',
  'Zimt',
  'Backpulver',
  'Vanillezucker',
  'Speisestärke',
  'Sojasoße',
  'Tomatenmark',
  'Honig',
];

export const METRIC_UNIT_PRESETS = [
  'g',
  'kg',
  'ml',
  'l',
  'EL',
  'TL',
  'Stk.',
  'Zehe',
  'Prise',
  'Bund',
  'Dose',
  'Pck.',
  'Scheibe',
  'Becher',
  'Msp.',
];

export const IMPERIAL_UNIT_PRESETS = [
  'cups',
  'tbsp',
  'tsp',
  'oz',
  'fl oz',
  'lb',
  'Stk.',
  'Zehe',
  'Prise',
];

const LEADING_MODIFIERS = new Set([
  'frische',
  'frischer',
  'frisches',
  'frisch',
  'reife',
  'kleine',
  'kleiner',
  'große',
  'grosse',
  'mittlere',
  'mittelgroße',
  'mittelgrosse',
  'zerdrückte',
  'zerdrueckte',
  'geriebene',
  'geriebener',
  'feine',
  'grob',
  'grobe',
  'etwas',
  'natives',
  'native',
  'extra',
  'schwarzer',
  'schwarze',
  'gemahlener',
  'gemahlene',
  'brauner',
  'braune',
]);

const EXACT_ALIAS_MAP = {
  tomaten: 'tomate',
  tomate: 'tomate',
  kirschtomaten: 'tomate',
  cherrytomaten: 'tomate',
  'passierte tomaten': 'passierte tomate',
  'passierte tomate': 'passierte tomate',
  'gehackte tomaten': 'gehackte tomate',
  'gehackte tomate': 'gehackte tomate',
  'stückige tomaten': 'gehackte tomate',
  'stueckige tomaten': 'gehackte tomate',
  'stückige tomate': 'gehackte tomate',
  'stueckige tomate': 'gehackte tomate',
  dosentomaten: 'gehackte tomate',
  dosentomate: 'gehackte tomate',
  'geschälte tomaten': 'geschaelte tomate',
  'geschaelte tomaten': 'geschaelte tomate',
  'geschälte tomate': 'geschaelte tomate',
  'geschaelte tomate': 'geschaelte tomate',
  zwiebeln: 'zwiebel',
  zwiebel: 'zwiebel',
  speisezwiebeln: 'zwiebel',
  eier: 'ei',
  ei: 'ei',
  hühnereier: 'ei',
  huehnereier: 'ei',
  kartoffeln: 'kartoffel',
  kartoffel: 'kartoffel',
  nudeln: 'nudel',
  nudel: 'nudel',
  pasta: 'nudel',
  spaghetti: 'nudel',
  penne: 'nudel',
  tagliatelle: 'nudel',
  knoblauchzehen: 'knoblauch',
  knoblauchzehe: 'knoblauch',
  knoblauch: 'knoblauch',
  knoblauchpulver: 'knoblauchpulver',
  knoblauchgranulat: 'knoblauchgranulat',
  'rote linsen': 'rote linse',
  'rote linse': 'rote linse',
  linsen: 'linse',
  linse: 'linse',
  kokosmilch: 'kokosmilch',
  sahne: 'sahne',
  schlagsahne: 'sahne',
  kochcreme: 'sahne',
  mehl: 'mehl',
  weizenmehl: 'mehl',
  'all-purpose flour': 'mehl',
  flour: 'mehl',
  milch: 'milch',
  milk: 'milch',
  zucker: 'zucker',
  sugar: 'zucker',
  paprika: 'paprika',
  paprikaschote: 'paprika',
  paprikaschoten: 'paprika',
  paprikapulver: 'paprikapulver',
  zucchini: 'zucchini',
  zucchinis: 'zucchini',
  feta: 'feta',
  'feta-käse': 'feta',
  'feta-kaese': 'feta',
  olivenöl: 'olivenoel',
  olivenoel: 'olivenoel',
  'olive oil': 'olivenoel',
  sojasoße: 'sojasosse',
  sojasosse: 'sojasosse',
  sojasauce: 'sojasosse',
  'soy sauce': 'sojasosse',
  butter: 'butter',
  äpfel: 'apfel',
  aepfel: 'apfel',
  apfel: 'apfel',
  bananen: 'banane',
  banane: 'banane',
  zitronen: 'zitrone',
  zitrone: 'zitrone',
  karotten: 'karotte',
  karotte: 'karotte',
  möhren: 'karotte',
  moehren: 'karotte',
  möhre: 'karotte',
  moehre: 'karotte',
  brokkoli: 'brokkoli',
  broccoli: 'brokkoli',
  schokodrops: 'schokodrops',
  'chocolate chips': 'schokodrops',
  haferflocken: 'haferflocken',
  salz: 'salz',
  pfeffer: 'pfeffer',
  käse: 'kaese',
  kaese: 'kaese',
  parmesan: 'parmesan',
  gemüsebrühe: 'gemuesebruehe',
  gemuesebruehe: 'gemuesebruehe',
  wasser: 'wasser',
};

const PREPARATION_SUFFIX_PHRASES = new Set([
  'fein gehackt',
  'grob gehackt',
  'gehackt',
  'fein gewürfelt',
  'fein gewuerfelt',
  'grob gewürfelt',
  'grob gewuerfelt',
  'gewürfelt',
  'gewuerfelt',
  'dünn geschnitten',
  'duenn geschnitten',
  'geschnitten',
  'in scheiben',
  'in scheiben geschnitten',
  'in würfel',
  'in wuerfel',
  'in würfel geschnitten',
  'in wuerfel geschnitten',
  'in streifen',
  'in streifen geschnitten',
  'in stücke',
  'in stuecke',
  'in stücke geschnitten',
  'in stuecke geschnitten',
  'in ringe',
  'in ringe geschnitten',
  'frisch gerieben',
  'fein gerieben',
  'gerieben',
  'geschält',
  'geschaelt',
  'zerdrückt',
  'zerdrueckt',
  'gepresst',
  'halbiert',
  'geviertelt',
  'entkernt',
  'abgetropft',
  'gekocht',
  'vorgekocht',
  'weich',
  'flüssig',
  'fluessig',
  'geschmolzen',
  'kalt',
  'warm',
  'lauwarm',
  'zimmerwarm',
  'gekühlt',
  'gekuehlt',
  'nach bedarf',
  'nach geschmack',
  'zum garnieren',
  'zum braten',
  'zum backen',
  'zum bestreuen',
  'zum anbraten',
  'optional',
  'gemischt',
  'gemischtes',
  'gemischte',
  'frisch gemahlen',
  'gemahlen',
  'unbehandelt',
  'geröstet',
  'geroestet',
  'blanchiert',
  'püriert',
  'pueriert',
  'getrennt',
  'verquirlt',
  'gewaschen',
  'geputzt',
  'geraspelt',
  'gestiftelt',
  'aufgetaut',
  'abgekühlt',
  'abgekuehlt',
  'gesiebt',
  'gezupft',
  'gerupft',
  'zerbröselt',
  'zerbroeselt',
  'zerkleinert',
  'gehobelt',
  'entsteint',
  'abgespült',
  'abgespuelt',
  'passiert',
  'aufgeschlagen',
  'steif geschlagen',
  'geschlagen',
  'eiskalt',
  'handwarm',
  'heiß',
  'heiss',
  'ungesalzen',
  'gesalzen',
  'ungesüßt',
  'ungesuesst',
  'fettarm',
  'tiefgekühlt',
  'tiefgekuehlt',
  'tk',
  'bio',
  'frisch',
  'getrocknet',
  'ganz',
  'grob',
  'fein',
]);

const PREPARATION_CLAUSE_PREFIX_RE =
  /^(?:zum|zur|für|fuer|nach|in|aus|mit|ohne|oder|evtl|eventuell|optional|etwa|ca|z\s*b|alternativ|ggf|gegebenenfalls)\b/i;

function isPreparationClause(segment) {
  const cleaned = segment
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[.!?]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return false;
  if (
    PREPARATION_SUFFIX_PHRASES.has(cleaned) ||
    PREPARATION_CLAUSE_PREFIX_RE.test(cleaned) ||
    /^type?\s*\d{3,4}$/i.test(cleaned) ||
    /^(?:gr|größe|groesse)\s*(?:xs|s|m|l|xl)$/i.test(cleaned)
  ) {
    return true;
  }
  const subParts = cleaned
    .split(/\s+(?:und|&)\s+/i)
    .map((part) => part.trim())
    .filter(Boolean);
  return (
    subParts.length > 1 &&
    subParts.every((part) => PREPARATION_SUFFIX_PHRASES.has(part))
  );
}

export function stripPreparationSuffixes(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const parts = raw
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  if (parts.length <= 1) {
    return raw.trim();
  }
  while (parts.length > 1 && isPreparationClause(parts[parts.length - 1])) {
    parts.pop();
  }
  return parts.join(', ');
}

function foldGermanUmlauts(value) {
  return value
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss');
}

export function normalizeIngredientName(raw) {
  if (!raw || typeof raw !== 'string') return '';

  const withoutPrep = stripPreparationSuffixes(raw);
  let cleaned = withoutPrep
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[,;:.!?]/g, ' ')
    .replace(/\btype?\s*\d{3,4}\b/gi, ' ')
    .replace(/\b(?:gr|größe|groesse)\s+(?:xs|s|m|l|xl)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';

  // Level 1a: Exact alias lookup before modifier stripping
  if (EXACT_ALIAS_MAP[cleaned]) {
    return EXACT_ALIAS_MAP[cleaned];
  }

  // Level 1b: Strip leading state/size/quality adjectives
  const tokens = cleaned.split(' ');
  while (tokens.length > 1 && LEADING_MODIFIERS.has(tokens[0])) {
    tokens.shift();
  }
  cleaned = tokens.join(' ').trim();

  if (EXACT_ALIAS_MAP[cleaned]) {
    return EXACT_ALIAS_MAP[cleaned];
  }

  // Level 3: Umlaut folding + re-check alias map + safe German plural stripping
  const folded = foldGermanUmlauts(cleaned);
  if (EXACT_ALIAS_MAP[folded]) {
    return EXACT_ALIAS_MAP[folded];
  }

  if (folded.endsWith('eln') && folded.length > 4) {
    return folded.slice(0, -1);
  }
  if (folded.endsWith('ten') && folded.length > 5) {
    return folded.slice(0, -1);
  }
  if (folded.endsWith('nen') && folded.length > 5) {
    return folded.slice(0, -1);
  }
  if (folded.endsWith('sen') && folded.length > 5) {
    return folded.slice(0, -1);
  }

  return folded;
}

export function splitComboIngredient(raw) {
  if (!raw || typeof raw !== 'string') return [];
  const withoutPrep = stripPreparationSuffixes(raw);
  return withoutPrep
    .split(/\s*(?:&|\bund\b|,)\s*/i)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

export function isPantryStapleMatch(raw, pantryStaples = DEFAULT_PANTRY_STAPLES) {
  const input = typeof raw === 'string' ? raw : raw?.name || '';
  const parts = splitComboIngredient(input);
  if (parts.length === 0 || !Array.isArray(pantryStaples) || pantryStaples.length === 0) {
    return false;
  }

  const stapleSet = new Set(
    pantryStaples.map((staple) => normalizeIngredientName(staple)).filter(Boolean),
  );

  if (stapleSet.size === 0) {
    return false;
  }

  return parts.every((part) => {
    const normalized = normalizeIngredientName(part);
    return Boolean(normalized) && stapleSet.has(normalized);
  });
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesExactWord(target, token) {
  if (!target || !token) return false;
  const pattern = new RegExp(
    `(?:^|[^\\p{L}\\p{N}])${escapeRegExp(token)}(?:$|[^\\p{L}\\p{N}])`,
    'iu',
  );
  return pattern.test(target);
}

export function recipeMatchesIngredientTerm(recipe, term) {
  if (!recipe || !term || typeof term !== 'string') return false;
  const tokenLower = term.toLowerCase().trim();
  if (!tokenLower) return false;

  const normalizedToken = normalizeIngredientName(tokenLower);
  const searchTerms = Array.from(
    new Set([tokenLower, normalizedToken].filter((t) => t.length > 0)),
  );

  const ingredients = Array.isArray(recipe.ingredients) ? recipe.ingredients : [];
  return ingredients.some((ing) => {
    const ingName = (ing?.name || '').toLowerCase().trim();
    const storedNorm = (ing?.normalizedName || '').toLowerCase().trim();
    const computedNorm = normalizeIngredientName(ing?.name || '')
      .toLowerCase()
      .trim();
    const targets = Array.from(
      new Set([ingName, storedNorm, computedNorm].filter(Boolean)),
    );
    return searchTerms.some((t) =>
      targets.some((target) => matchesExactWord(target, t)),
    );
  });
}
