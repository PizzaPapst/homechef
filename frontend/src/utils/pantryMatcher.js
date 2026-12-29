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
  'tomaten passiert': 'passierte tomate',
  'tomaten passierte': 'passierte tomate',
  'tomate passiert': 'passierte tomate',
  'gehackte tomaten': 'gehackte tomate',
  'gehackte tomate': 'gehackte tomate',
  'tomaten gehackt': 'gehackte tomate',
  'tomaten gehackte': 'gehackte tomate',
  'stückige tomaten': 'gehackte tomate',
  'stueckige tomaten': 'gehackte tomate',
  'stückige tomate': 'gehackte tomate',
  'stueckige tomate': 'gehackte tomate',
  'tomaten stückig': 'gehackte tomate',
  'tomaten stueckig': 'gehackte tomate',
  'tomaten stückige': 'gehackte tomate',
  'tomaten stueckige': 'gehackte tomate',
  dosentomaten: 'gehackte tomate',
  dosentomate: 'gehackte tomate',
  'geschälte tomaten': 'geschaelte tomate',
  'geschaelte tomaten': 'geschaelte tomate',
  'geschälte tomate': 'geschaelte tomate',
  'geschaelte tomate': 'geschaelte tomate',
  'tomaten geschält': 'geschaelte tomate',
  'tomaten geschaelt': 'geschaelte tomate',
  'tomaten geschälte': 'geschaelte tomate',
  'tomaten geschaelte': 'geschaelte tomate',
  'getrocknete tomaten': 'getrocknete tomate',
  'tomaten getrocknet': 'getrocknete tomate',
  'tomaten getrocknete': 'getrocknete tomate',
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
  'linsen rot': 'rote linse',
  'linsen rote': 'rote linse',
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

const PRODUCT_CHANGING_TOMATO_SUFFIXES = new Set([
  'gehackt',
  'gehackte',
  'stückig',
  'stueckig',
  'stückige',
  'stueckige',
  'passiert',
  'passierte',
  'geschält',
  'geschaelt',
  'geschälte',
  'geschaelte',
  'getrocknet',
  'getrocknete',
]);

export function stripPreparationSuffixes(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const parts = raw
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  if (parts.length <= 1) {
    return raw.trim();
  }
  while (parts.length > 1) {
    const last = parts[parts.length - 1];
    const baseLower = parts.slice(0, -1).join(', ').toLowerCase().trim();
    const lastLower = last.toLowerCase().replace(/[.!?]/g, '').trim();
    if (
      (baseLower === 'tomate' || baseLower === 'tomaten') &&
      PRODUCT_CHANGING_TOMATO_SUFFIXES.has(lastLower)
    ) {
      break;
    }
    if (!isPreparationClause(last)) {
      break;
    }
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

const NORMALIZED_NAME_CACHE_LIMIT = 2000;
const EXACT_WORD_REGEX_CACHE_LIMIT = 1000;
const SEARCH_TERM_CACHE_LIMIT = 1000;

const normalizedNameCache = new Map();
const exactWordRegexCache = new Map();
const searchTermCache = new Map();
const recipeTargetsCache = new WeakMap();

function setBoundedCache(cache, key, value, maxSize) {
  if (cache.size >= maxSize) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) {
      cache.delete(oldestKey);
    }
  }
  cache.set(key, value);
}

export function normalizeIngredientName(raw) {
  if (!raw || typeof raw !== 'string') return '';

  const cached = normalizedNameCache.get(raw);
  if (cached !== undefined) {
    return cached;
  }

  const withoutPrep = stripPreparationSuffixes(raw);
  let cleaned = withoutPrep
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[,;:.!?]/g, ' ')
    .replace(/\btype?\s*\d{3,4}\b/gi, ' ')
    .replace(/\b(?:gr|größe|groesse)\s+(?:xs|s|m|l|xl)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) {
    setBoundedCache(normalizedNameCache, raw, '', NORMALIZED_NAME_CACHE_LIMIT);
    return '';
  }

  // Level 1a: Exact alias lookup before modifier stripping
  if (EXACT_ALIAS_MAP[cleaned]) {
    const result = EXACT_ALIAS_MAP[cleaned];
    setBoundedCache(normalizedNameCache, raw, result, NORMALIZED_NAME_CACHE_LIMIT);
    return result;
  }

  // Level 1b: Strip leading state/size/quality adjectives
  const tokens = cleaned.split(' ');
  while (tokens.length > 1 && LEADING_MODIFIERS.has(tokens[0])) {
    tokens.shift();
  }
  cleaned = tokens.join(' ').trim();

  if (EXACT_ALIAS_MAP[cleaned]) {
    const result = EXACT_ALIAS_MAP[cleaned];
    setBoundedCache(normalizedNameCache, raw, result, NORMALIZED_NAME_CACHE_LIMIT);
    return result;
  }

  // Level 3: Umlaut folding + re-check alias map + safe German plural stripping
  const folded = foldGermanUmlauts(cleaned);
  if (EXACT_ALIAS_MAP[folded]) {
    const result = EXACT_ALIAS_MAP[folded];
    setBoundedCache(normalizedNameCache, raw, result, NORMALIZED_NAME_CACHE_LIMIT);
    return result;
  }

  let result = folded;
  if (folded.endsWith('eln') && folded.length > 4) {
    result = folded.slice(0, -1);
  } else if (folded.endsWith('ten') && folded.length > 5) {
    result = folded.slice(0, -1);
  } else if (folded.endsWith('nen') && folded.length > 5) {
    result = folded.slice(0, -1);
  } else if (folded.endsWith('sen') && folded.length > 5) {
    result = folded.slice(0, -1);
  }

  setBoundedCache(normalizedNameCache, raw, result, NORMALIZED_NAME_CACHE_LIMIT);
  return result;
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

const EXOTIC_CASE_RE = /[\u00b5\u0130\u0131\u017f\u212a\u0370-\u03ff]/;
const WORD_TOKEN_ONLY_RE = /^[\p{L}\p{N}]+$/u;
const WORD_BOUNDARY_SPLIT_RE = /[^\p{L}\p{N}]+/u;

function matchesExactWord(target, token) {
  if (!target || !token) return false;
  const cacheKey = token.toLowerCase();
  if (target.length < cacheKey.length) return false;
  if (target === cacheKey) return true;
  if (
    !target.includes(cacheKey) &&
    !EXOTIC_CASE_RE.test(target) &&
    !EXOTIC_CASE_RE.test(cacheKey)
  ) {
    return false;
  }

  let pattern = exactWordRegexCache.get(cacheKey);
  if (!pattern) {
    pattern = new RegExp(
      `(?:^|[^\\p{L}\\p{N}])${escapeRegExp(cacheKey)}(?:$|[^\\p{L}\\p{N}])`,
      'iu',
    );
    setBoundedCache(
      exactWordRegexCache,
      cacheKey,
      pattern,
      EXACT_WORD_REGEX_CACHE_LIMIT,
    );
  }
  return pattern.test(target);
}

function getSearchTermsForTerm(tokenLower) {
  let searchTerms = searchTermCache.get(tokenLower);
  if (!searchTerms) {
    const normalizedToken = normalizeIngredientName(tokenLower);
    searchTerms = Array.from(
      new Set([tokenLower, normalizedToken].filter((t) => t.length > 0)),
    ).map((t) => ({
      value: t,
      isSingleWord: WORD_TOKEN_ONLY_RE.test(t) && !EXOTIC_CASE_RE.test(t),
    }));
    setBoundedCache(
      searchTermCache,
      tokenLower,
      searchTerms,
      SEARCH_TERM_CACHE_LIMIT,
    );
  }
  return searchTerms;
}

function getRecipeIngredientTargets(ingredients) {
  let entry = recipeTargetsCache.get(ingredients);
  if (!entry) {
    const targetsList = [];
    const exactTargetSet = new Set();
    const wordTokenSet = new Set();
    let hasExoticCase = false;

    for (const ing of ingredients) {
      const ingName = (ing?.name || '').toLowerCase().trim();
      const storedNorm = (ing?.normalizedName || '').toLowerCase().trim();
      const computedNorm = normalizeIngredientName(ing?.name || '')
        .toLowerCase()
        .trim();
      const targets = Array.from(
        new Set([ingName, storedNorm, computedNorm].filter(Boolean)),
      );
      targetsList.push(targets);
      for (const target of targets) {
        exactTargetSet.add(target);
        if (EXOTIC_CASE_RE.test(target)) {
          hasExoticCase = true;
        }
        const words = target.split(WORD_BOUNDARY_SPLIT_RE);
        for (const w of words) {
          if (w) wordTokenSet.add(w);
        }
      }
    }

    entry = { targetsList, exactTargetSet, wordTokenSet, hasExoticCase };
    recipeTargetsCache.set(ingredients, entry);
  }
  return entry;
}

export function recipeMatchesIngredientTerm(recipe, term) {
  if (!recipe || !term || typeof term !== 'string') return false;
  const tokenLower = term.toLowerCase().trim();
  if (!tokenLower) return false;

  const ingredients = Array.isArray(recipe.ingredients) ? recipe.ingredients : [];
  if (ingredients.length === 0) return false;

  const searchTerms = getSearchTermsForTerm(tokenLower);
  const { targetsList, exactTargetSet, wordTokenSet, hasExoticCase } =
    getRecipeIngredientTargets(ingredients);

  return searchTerms.some(({ value, isSingleWord }) => {
    if (exactTargetSet.has(value)) return true;
    if (!hasExoticCase && isSingleWord) {
      return wordTokenSet.has(value);
    }
    return targetsList.some((targets) =>
      targets.some((target) => matchesExactWord(target, value)),
    );
  });
}
