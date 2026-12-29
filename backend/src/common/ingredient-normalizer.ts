const LEADING_MODIFIERS = [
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
];

const EXACT_ALIAS_MAP: Record<string, string> = {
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
  wasser: 'wasser',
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
  möhre: 'karotte',
  moehren: 'karotte',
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

function isPreparationClause(segment: string): boolean {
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

export function stripPreparationSuffixes(raw: string): string {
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

export function foldGermanUmlauts(text: string): string {
  return text
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss');
}

const USAGE_OR_DEMAND_SUFFIX_RE =
  /(?:,\s*|\s+)(?:nach\s+(?:bedarf|geschmack|belieben|wahl)|zum\s+(?:arbeiten|bestäuben|bestaeuben|bestreuen|ausrollen|einfetten|dekorieren|garnieren|braten|anbraten|backen|frittieren|wenden|panieren|servieren|abschmecken|verfeinern)|zur\s+(?:dekoration|garnitur|verfeinerung)|f(?:ü|ue)r\s+(?:die\s+form|das\s+blech|den\s+teig|die\s+arbeitsfl(?:ä|ae)che|die\s+pfanne|den\s+belag))\s*$/gi;

export function cleanIngredientName(raw: string): string {
  if (!raw) return '';
  let result = raw
    .replace(/\(([^)]*)\)/g, (match, inner) => {
      const lower = inner.toLowerCase().trim();
      if (lower === 'e' || lower === 'n' || lower === 's' || lower === 'en') {
        return '';
      }
      return match;
    })
    .replace(
      /\bREWE\s+(?:Regional|Bio|Beste\s+Wahl|Feine\s+Welt)\b/gi,
      ' ',
    )
    .replace(/\bREWE\b/gi, ' ')
    .replace(/\bEDEKA\s+Bio\b/gi, ' ')
    .replace(/\bEDEKA\b/gi, ' ')
    .replace(/\bGut\s*(?:&|und)\s*G(?:ü|ue)nstig\b/gi, ' ')
    .replace(/\bK-Classic\b/gi, ' ')
    .replace(/(?:^|\s)ja!(?=\s|,|;|$)/gi, ' ')
    .replace(/\b(?:kl\.?|gr\.?)\s+Dose(?:\/n|n)?\b/gi, 'Dose')
    .replace(/\b(Dose|Stange|Zehe|Scheibe|Knolle|Blume|Tasse)\/n\b/gi, '$1')
    .replace(/\b(Zweig)\/e\b/gi, '$1')
    .replace(/\b(Blatt)\/Bl(?:ä|ae)tter\b/gi, '$1')
    .replace(/\b(Glas)\/Gl(?:ä|ae)ser\b/gi, '$1')
    .replace(/\s+([,;])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

  let prev = '';
  while (result !== prev) {
    prev = result;
    result = result.replace(USAGE_OR_DEMAND_SUFFIX_RE, '').replace(/,\s*$/, '').trim();
  }
  return result;
}

export function normalizeIngredientName(rawName: string): string {
  if (!rawName) return '';

  const withoutPrep = stripPreparationSuffixes(rawName);
  let cleaned = withoutPrep
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[,;:.!?]/g, ' ')
    .replace(/\btype?\s*\d{3,4}\b/gi, ' ')
    .replace(/\b(?:gr|größe|groesse)\s+(?:xs|s|m|l|xl)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';

  // Level 1a: Exact alias match before modifier stripping
  if (EXACT_ALIAS_MAP[cleaned]) {
    return EXACT_ALIAS_MAP[cleaned];
  }

  // Strip leading state/size/quality adjectives unless full phrase was matched
  const tokens = cleaned.split(' ');
  while (tokens.length > 1 && LEADING_MODIFIERS.includes(tokens[0])) {
    tokens.shift();
  }
  cleaned = tokens.join(' ').trim();

  // Level 1b: Exact alias match after modifier stripping (before umlaut-folding/plural-stripping)
  if (EXACT_ALIAS_MAP[cleaned]) {
    return EXACT_ALIAS_MAP[cleaned];
  }

  // Level 3: Umlaut folding + re-check alias map + safe German plural stripping fallback
  const folded = foldGermanUmlauts(cleaned);
  if (EXACT_ALIAS_MAP[folded]) {
    return EXACT_ALIAS_MAP[folded];
  }

  if (folded.endsWith('eln') && folded.length > 4) {
    return folded.slice(0, -1); // e.g. Zwiebeln -> zwiebel
  }
  if (folded.endsWith('ten') && folded.length > 5) {
    return folded.slice(0, -1); // e.g. Tomaten -> tomate, Karotten -> karotte
  }
  if (folded.endsWith('nen') && folded.length > 5) {
    return folded.slice(0, -1); // e.g. Bananen -> banane, Zitronen -> zitrone
  }
  if (folded.endsWith('sen') && folded.length > 5) {
    return folded.slice(0, -1); // e.g. Linsen -> linse
  }

  return folded;
}

// Level 2: Combo splitting ("Salz & Pfeffer", "Salz und Pfeffer", "Salz, Pfeffer")
export function splitComboIngredient(rawName: string): string[] {
  if (!rawName) return [];
  const withoutPrep = stripPreparationSuffixes(rawName);
  return withoutPrep
    .split(/\s*(?:&|\bund\b|,)\s*/i)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

export function isPantryStapleMatch(
  rawName: string,
  pantryStaples: string[],
): boolean {
  if (!rawName || !Array.isArray(pantryStaples) || pantryStaples.length === 0) {
    return false;
  }

  const normalizedStaples = new Set(
    pantryStaples
      .map((s) => normalizeIngredientName(s))
      .filter((s) => s.length > 0),
  );
  if (normalizedStaples.size === 0) return false;

  const parts = splitComboIngredient(rawName);
  if (parts.length === 0) return false;

  return parts.every((part) => {
    const norm = normalizeIngredientName(part);
    return norm.length > 0 && normalizedStaples.has(norm);
  });
}
