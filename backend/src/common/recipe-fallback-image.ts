export type FallbackRecipeIngredient = string | { name?: string | null } | null;

export interface FallbackRecipeImageInput {
  title?: string | null;
  description?: string | null;
  ingredients?: Array<FallbackRecipeIngredient> | null;
}

export const DEFAULT_FALLBACK_RECIPE_IMAGE = '/images/fallbacks/allgemein.png';

interface CategoryRule {
  category: string;
  patterns: RegExp[];
}

const CATEGORY_RULES: CategoryRule[] = [
  {
    category: 'getraenk',
    patterns: [
      /(?:^|[^a-z])[a-z]*smoothies?(?=$|[^a-z])/,
      /(?:^|[^a-z])(?:milk|eiweiss|protein|schoko|vanille|erdbeer|bananen|frucht)?shakes?(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*cocktails?(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*punsch(?=$|[^a-z])/,
      /(?:^|[^a-z])gluehwein(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*limonaden?(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*eistees?(?=$|[^a-z])/,
      /(?:^|[^a-z])(?:chai|matcha|pumpkin\s+spice|iced|karamell|vanille)?\s*latte(?:\s+macchiato)?(?=$|[^a-z])/,
      /(?:^|[^a-z])matcha(?=$|[^a-z])/,
      /(?:^|[^a-z])drinks?(?=$|[^a-z])/,
      /(?:^|[^a-z])(?:apfel|orangen|trauben|kirsch|ananas|multivitamin|tomaten|karotten|maracuja|johannisbeer|cranberry|grapefruit|birnen|pfirsich|mango|frucht|gemuese)?saft(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*bowle(?=$|[^a-z])/,
    ],
  },
  {
    category: 'suppe',
    patterns: [
      /[a-z]*suppen?(?=$|[^a-z])/,
      /[a-z]*eintoepfe?(?=$|[^a-z])/,
      /[a-z]*eintopf(?=$|[^a-z])/,
      /(?:^|[^a-z])chili(?:\s+(?:con|sin)\s+carne)?(?=$|[^a-z])/,
      /(?:^|[^a-z])ramen(?=$|[^a-z])/,
      /(?:^|[^a-z])pho(?=$|[^a-z])/,
      /(?:^|[^a-z])(?:gemuese|rinder|huehner|knochen|klare)?bruehe(?=$|[^a-z])/,
      /(?:^|[^a-z])minestrone(?=$|[^a-z])/,
    ],
  },
  {
    category: 'fruehstueck',
    patterns: [
      /(?:^|[^a-z])[a-z]*pfannkuchen(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*pancakes?(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*waffeln?(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*omeletts?(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*ruehrei(?:er)?(?=$|[^a-z])/,
      /(?:^|[^a-z])porridge(?=$|[^a-z])/,
      /(?:^|[^a-z])granola(?=$|[^a-z])/,
      /(?:^|[^a-z])french\s+toast(?=$|[^a-z])/,
      /(?:^|[^a-z])shakshuka(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*crepes?(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*fruehstueck[a-z]*(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*muesli[a-z]*(?=$|[^a-z])/,
    ],
  },
  {
    category: 'backen',
    patterns: [
      /(?:^|[^a-z])[a-z]*(?<!flamm)kuchen(?=$|[^a-z])/,
      /[a-z]*torten?(?=$|[^a-z])/,
      /[a-z]*plaetzchen(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*kekse?(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*cookies?(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*marzipan[a-z]*(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*muffins?(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*brownies?(?=$|[^a-z])/,
      /(?:^|[^a-z])(?:knoblauch|zwiebel|vollkorn|dinkel|bauern|fladen|toast|weiss|grau|misch|sauerteig|bananen|kuerbis|nuss|roggen|weizen|holzofen|krusten|ciabatta|baguette)?brot(?:e|chen)?(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*broetchen(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*hefezopf(?=$|[^a-z])/,
      /[a-z]*strudel(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*gebaeck(?=$|[^a-z])/,
      /(?:^|[^a-z])(?:zimt|nuss|mohn|hefe|apfel|pudding|quark|vanille|kardamom)?schnecken(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*stollen(?=$|[^a-z])/,
    ],
  },
  {
    category: 'dessert',
    patterns: [
      /(?:^|[^a-z])[a-z]*desserts?(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*tiramisu(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*mousse(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*pudding(?=$|[^a-z])/,
      /(?:^|[^a-z])(?:speise|vanille|schokoladen|schoko|spaghetti|erdbeer|frucht|sahne|joghurt|jogurt|stracciatella|pistazien|mango|zitronen|himbeer|kokos|nuss|haselnuss|karamell)?eis(?:creme|becher|torte|kugel|waffel)?(?=$|[^a-z])/,
      /(?:^|[^a-z])panna\s+cotta(?=$|[^a-z])/,
      /(?:^|[^a-z])creme\s+brulee(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*kompott(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*parfait(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*nachtisch(?=$|[^a-z])/,
    ],
  },
  {
    category: 'pasta',
    patterns: [
      /(?:^|[^a-z])[a-z]*pasta(?=$|[^a-z])/,
      /(?:^|[^a-z])spaghetti(?=$|[^a-z])/,
      /(?:^|[^a-z])penne(?=$|[^a-z])/,
      /(?:^|[^a-z])rigatoni(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*lasagne(?=$|[^a-z])/,
      /(?:^|[^a-z])tagliatelle(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*gnocchi(?=$|[^a-z])/,
      /(?:^|[^a-z])tortellini(?=$|[^a-z])/,
      /(?:^|[^a-z])ravioli(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*spaetzle(?=$|[^a-z])/,
      /(?:^|[^a-z])mac\s*(?:&|and|und|n)\s*cheese(?=$|[^a-z])/,
      /[a-z]*nudel(?:n|pfanne|gericht|auflauf|salat)?(?=$|[^a-z])/,
      /(?:^|[^a-z])makkaroni(?=$|[^a-z])/,
      /(?:^|[^a-z])fusilli(?=$|[^a-z])/,
      /(?:^|[^a-z])linguine(?=$|[^a-z])/,
    ],
  },
  {
    category: 'ofen',
    patterns: [
      /[a-z]*auflauf(?=$|[^a-z])/,
      /[a-z]*auflaeufe(?=$|[^a-z])/,
      /[a-z]*gratin(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*pizz(?:a|en)(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*flammkuchen(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*quiche(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*tarte(?=$|[^a-z])/,
      /(?:^|[^a-z])ofen[a-z]+(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*blechgericht[a-z]*(?=$|[^a-z])/,
      /(?:^|[^a-z])focaccia(?=$|[^a-z])/,
    ],
  },
  {
    category: 'salat',
    patterns: [
      /[a-z]*salate?(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*burrata[a-z]*(?=$|[^a-z])/,
      /(?:^|[^a-z])caprese(?=$|[^a-z])/,
      /(?:^|[^a-z])antipasti(?=$|[^a-z])/,
      /(?:^|[^a-z])bruschetta(?=$|[^a-z])/,
      /(?:^|[^a-z])carpaccio(?=$|[^a-z])/,
      /(?:^|[^a-z])coleslaw(?=$|[^a-z])/,
      /(?:^|[^a-z])taboule(?=$|[^a-z])/,
      /(?:^|[^a-z])mezze(?=$|[^a-z])/,
    ],
  },
  {
    category: 'reis',
    patterns: [
      /(?:^|[^a-z])(?:basmati|jasmin|natur|milch|risotto|wild|brat|gemuese|curry|vollkorn|kleb|sushi)?reis(?:gericht|pfanne|bowl|salat|knoedel)?(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*risotto(?=$|[^a-z])/,
      /[a-z]*curry(?=$|[^a-z])/,
      /(?:^|[^a-z])paella(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*bowls?(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*couscous(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*quinoa(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*bulgur(?=$|[^a-z])/,
      /(?:^|[^a-z])fried\s+rice(?=$|[^a-z])/,
      /(?:^|[^a-z])(?:linsen\s+|rote\s+linsen\s+|tadka\s+)?da[hl]l?(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*biryani(?=$|[^a-z])/,
    ],
  },
  {
    category: 'fisch',
    patterns: [
      /(?:^|[^a-z])(?:raeucher|wild|bio|ofen|brat)?lachs(?:filet|steak|pfanne)?(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*forellen?(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*kabeljau(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*garnelen(?=$|[^a-z])/,
      /(?:^|[^a-z])scampi(?=$|[^a-z])/,
      /(?:^|[^a-z])thunfisch[a-z]*(?=$|[^a-z])/,
      /(?:^|[^a-z])(?:lachs|thun|back|seelachs|kochlachs|suesswasser|salzwasser|meeres|weiss|brat)?fisch(?:e|filet|staebchen|pfanne|gericht)?(?=$|[^a-z])/,
      /(?:^|[^a-z])doraden?(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*sushi(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*muscheln(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*matjes(?=$|[^a-z])/,
      /(?:^|[^a-z])seelachs[a-z]*(?=$|[^a-z])/,
    ],
  },
  {
    category: 'fleisch',
    patterns: [
      /(?:^|[^a-z])(?:weihnachts|brat|knusper|wild)?enten?(?:braten|keule|brust)?(?=$|[^a-z])/,
      /(?:^|[^a-z])(?:weihnachts|martins|brat)?gans(?=$|[^a-z])/,
      /(?:^|[^a-z])gaense(?:braten|keule|brust)(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*haehnchen[a-z]*(?=$|[^a-z])/,
      /(?:^|[^a-z])(?:suppen|brat)?huhn(?=$|[^a-z])/,
      /(?:^|[^a-z])huehner[a-z]*(?=$|[^a-z])/,
      /(?:^|[^a-z])(?!anbraten|gebraten|verbraten|durchbraten|ausbraten|ueberbraten)[a-z]*braten(?=$|[^a-z])/,
      /[a-z]*schnitzel(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*steaks?(?=$|[^a-z])/,
      /[a-z]*gulasch(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*burger(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*frikadellen?(?=$|[^a-z])/,
      /[a-z]*rouladen?(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*hackfleisch[a-z]*(?=$|[^a-z])/,
      /(?:^|[^a-z])pute[a-z]*(?=$|[^a-z])/,
      /(?:^|[^a-z])schwein[a-z]*(?=$|[^a-z])/,
      /(?:^|[^a-z])(?:rindfleisch|rinder[a-z]+|rinds[a-z]+|rind)(?=$|[^a-z])/,
      /(?:^|[^a-z])lamm[a-z]*(?=$|[^a-z])/,
      /(?:^|[^a-z])(?:fruehstuecks|bauch|schinken)?speck(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*wuerst(?:chen|e)?(?=$|[^a-z])/,
    ],
  },
  {
    category: 'pfanne',
    patterns: [
      /[a-z]*pfannen?(?=$|[^a-z])/,
      /(?:^|[^a-z])wok[a-z]*(?=$|[^a-z])/,
      /(?:^|[^a-z])stir[\s-]*fry(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*bratkartoffeln(?=$|[^a-z])/,
      /(?:^|[^a-z])ratatouille(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*tofu[a-z]*(?=$|[^a-z])/,
      /(?:^|[^a-z])[a-z]*gemuese[a-z]*(?=$|[^a-z])/,
    ],
  },
];

function normalizeForMatch(text: string): string {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function matchCategory(rawText: string | null | undefined): string | null {
  if (!rawText || typeof rawText !== 'string') {
    return null;
  }
  const normalized = normalizeForMatch(rawText);
  if (!normalized) {
    return null;
  }

  for (const rule of CATEGORY_RULES) {
    if (rule.patterns.some((pattern) => pattern.test(normalized))) {
      return rule.category;
    }
  }

  return null;
}

export function selectFallbackRecipeImage(input?: FallbackRecipeImageInput | null): string {
  if (!input) {
    return DEFAULT_FALLBACK_RECIPE_IMAGE;
  }

  const fromTitle = matchCategory(input.title);
  if (fromTitle) {
    return `/images/fallbacks/${fromTitle}.png`;
  }

  const fromDescription = matchCategory(input.description);
  if (fromDescription) {
    return `/images/fallbacks/${fromDescription}.png`;
  }

  if (Array.isArray(input.ingredients) && input.ingredients.length > 0) {
    const joinedIngredients = input.ingredients
      .map((item) => (typeof item === 'string' ? item : item?.name ?? ''))
      .map((item) => item.trim())
      .filter(Boolean)
      .join(' ');

    const fromIngredients = matchCategory(joinedIngredients);
    if (fromIngredients) {
      return `/images/fallbacks/${fromIngredients}.png`;
    }
  }

  return DEFAULT_FALLBACK_RECIPE_IMAGE;
}
