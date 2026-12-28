const NAMED_HTML_ENTITIES: Record<string, string> = {
  amp: '&',
  quot: '"',
  apos: "'",
  lt: '<',
  gt: '>',
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  sbquo: '‚',
  ldquo: '“',
  rdquo: '”',
  bdquo: '„',
  hellip: '…',
  auml: 'ä',
  Auml: 'Ä',
  ouml: 'ö',
  Ouml: 'Ö',
  uuml: 'ü',
  Uuml: 'Ü',
  szlig: 'ß',
  eacute: 'é',
  Eacute: 'É',
  egrave: 'è',
  Egrave: 'È',
  ecirc: 'ê',
  Ecirc: 'Ê',
  agrave: 'à',
  Agrave: 'À',
  ccedil: 'ç',
  Ccedil: 'Ç',
  ucirc: 'û',
  Ucirc: 'Û',
  deg: '°',
  frac12: '½',
  frac14: '¼',
  frac34: '¾',
  euro: '€',
};

const TITLE_SUFFIX_NOISE_PATTERNS: RegExp[] = [
  /\brezepte?\b/i,
  /\bgrundrezept\b/i,
  /\beinfach(?:e[rs]?)?\b/i,
  /\blecker(?:e[rs]?)?\b/i,
  /\bschnell(?:e[rs]?)?\b/i,
  /\boriginal(?:e[rs]?)?\b/i,
  /\bklassisch(?:e[rs]?)?\b/i,
  /\bgelingsicher\b/i,
  /\bwie\s+(?:beim|bei|im|von)\b/i,
  /\bbeste[rs]?\b/i,
  /\bklassiker\b/i,
  /\bfür\s+anfänger\b/i,
  /\bfuer\s+anfaenger\b/i,
  /\bkochanfänger\b/i,
  /\bkochanfaenger\b/i,
  /\bschrit[t]?-?für-?schritt\b/i,
  /\bstep[- ]by[- ]step\b/i,
  /\bmit\s+bild(?:ern)?\b/i,
  /\bmit\s+video\b/i,
  /\bselber\s+machen\b/i,
  /\bselbstgemacht\b/i,
  /^von\s+\S+/i,
  /^by\s+\S+/i,
  /\bchefkoch(?:\.de)?\b/i,
  /\bkochbar(?:\.de)?\b/i,
  /\beatsmarter(?:\.de)?\b/i,
  /\bgutekueche(?:\.[a-z]+)?\b/i,
  /\bguteküche(?:\.[a-z]+)?\b/i,
  /\blecker\.de\b/i,
  /\bspringlane\b/i,
  /\bkitchen\s+stories\b/i,
  /\bessen\s*(?:&|und)\s*trinken\b/i,
  /\ballrecipes\b/i,
  /\blove\s*(?:&|and)\s*lemons\b/i,
  /\bbbc\s+good\s+food\b/i,
  /\bthermomix\b/i,
  /\bcookidoo\b/i,
  /\beasy\b/i,
  /\bquick\b/i,
  /\bdelicious\b/i,
  /\bbest\s+ever\b/i,
];

const DESCRIPTION_FLUFF_PATTERNS: RegExp[] = [
  /\bchefkoch\b/i,
  /\bkochbar\b/i,
  /\beatsmarter\b/i,
  /\bgutekueche\b/i,
  /\bguteküche\b/i,
  /\blecker\.de\b/i,
  /\bklassiker\s+seit\b/i,
  /\bgelingsicher\b/i,
  /\bkochanfänger\b/i,
  /\bkochanfaenger\b/i,
  /\bfür\s+anfänger\b/i,
  /\bfuer\s+anfaenger\b/i,
  /\bkinderleicht\b/i,
  /\btipps\s+zum\s+vorbereiten\b/i,
  /\btipps\s+und\s+tricks\b/i,
  /\bjetzt\s+ausprobieren\b/i,
  /\bunbedingt\s+probieren\b/i,
  /\bgleich\s+ausprobieren\b/i,
  /\bhier\s+findest\s+du\b/i,
  /\bhier\s+zeige\s+ich\b/i,
  /\bin\s+diesem\s+(?:beitrag|rezept|video)\b/i,
  /\bmein\s+bestes\b/i,
  /\bunser\s+bestes\b/i,
  /\bdas\s+beste\s+rezept\b/i,
  /\blieblingsrezept\b/i,
  /\bfamilienrezept\b/i,
  /\bschmeckt\s+der\s+ganzen\s+familie\b/i,
  /\bguten\s+appetit\b/i,
  /\bviel\s+spaß\s+beim\b/i,
  /\bklicke?\s+hier\b/i,
  /\bmehr\s+rezepte\b/i,
  /\b(?:abonniere?|folge\s+mir|hinterlasse?\s+einen\s+kommentar|bewertung)\b/i,
  /^(?:einfach|schnell|lecker|unbedingt|perfekt)(?:\s*(?:,|und|&)\s*(?:einfach|schnell|lecker|köstlich|genial|perfekt))*\s*[!.]*$/i,
];

export function decodeHtmlEntities(text: string): string {
  if (!text) return '';

  const decodePass = (input: string): string =>
    input
      .replace(/&#(\d+);/g, (match, dec) => {
        const code = Number.parseInt(dec, 10);
        if (Number.isNaN(code) || code <= 0 || code > 0x10ffff) return match;
        return String.fromCodePoint(code);
      })
      .replace(/&#x([0-9a-f]+);/gi, (match, hex) => {
        const code = Number.parseInt(hex, 16);
        if (Number.isNaN(code) || code <= 0 || code > 0x10ffff) return match;
        return String.fromCodePoint(code);
      })
      .replace(/&([a-zA-Z0-9]+);/g, (match, name) => {
        if (Object.prototype.hasOwnProperty.call(NAMED_HTML_ENTITIES, name)) {
          return NAMED_HTML_ENTITIES[name];
        }
        return match;
      });

  // Run a second pass in case entities were double-encoded (e.g. &amp;quot;)
  const once = decodePass(text);
  const twice = decodePass(once);

  return twice
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isNoiseSuffix(suffix: string): boolean {
  const trimmed = suffix.trim();
  if (!trimmed) return true;
  return TITLE_SUFFIX_NOISE_PATTERNS.some((pattern) => pattern.test(trimmed));
}

export function cleanRecipeTitle(rawTitle: string): string {
  const decoded = decodeHtmlEntities(rawTitle);
  if (!decoded) return 'Importiertes Rezept';

  let title = decoded;

  // Iteratively strip trailing delimiter suffixes right-to-left when they contain SEO/portal/author noise
  let changed = true;
  while (changed) {
    changed = false;
    const match = title.match(/^(.*)\s+(?:-|–|—|\||::)\s+([^–—|]+)$/);
    if (match) {
      const prefix = match[1].trim();
      const suffix = match[2].trim();
      if (prefix && isNoiseSuffix(suffix)) {
        title = prefix;
        changed = true;
      }
    }
  }

  // Strip trailing parenthetical noise like "(einfach & schnell)" or "(Rezept)"
  title = title.replace(/\s+\(([^)]+)\)\s*$/g, (full, inner) => {
    return isNoiseSuffix(inner) ? '' : full;
  });

  // Strip leading/trailing redundant Rezept / Grundrezept / Original markers
  title = title
    .replace(/^(?:original(?:es|er)?\s+)?(?:grund)?rezept(?:\s+(?:für|fuer))?\s*[:\-–—]?\s+/i, '')
    .replace(/^original\s+(?=.+)/i, '')
    .replace(/\s*[:\-–—]?\s*(?:grund)?rezept$/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Re-run delimiter strip in case marker removal exposed a trailing noise suffix
  changed = true;
  while (changed) {
    changed = false;
    const match = title.match(/^(.*)\s+(?:-|–|—|\||::)\s+([^–—|]+)$/);
    if (match) {
      const prefix = match[1].trim();
      const suffix = match[2].trim();
      if (prefix && isNoiseSuffix(suffix)) {
        title = prefix;
        changed = true;
      }
    }
  }

  title = title.replace(/\s+/g, ' ').trim();
  return title || decoded;
}

function splitSentences(text: string): string[] {
  // Protect common German abbreviations (including multi-dot forms like "z. B.") from splitting
  const PLACEHOLDER = '\u0000';
  const protectedText = text.replace(
    /\b(z\.\s*B|u\.\s*a|d\.\s*h|v\.\s*a|o\.\s*ä|o\.\s*ae|s\.\s*o|u\.\s*s\.\s*w|usw|etc|ca|inkl|evt[l]?|mind|max|Nr|Min|Std|Sek|bzw)\./gi,
    (m) => m.replace(/\./g, PLACEHOLDER),
  );

  const parts = protectedText
    .split(/(?<=[.!?])\s+/)
    .map((part) => part.replace(/\u0000/g, '.').trim())
    .filter((part) => part.length > 0);

  return parts;
}

function capitalizeFirst(text: string): string {
  if (!text) return text;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function truncateAtWordBoundary(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  const slice = text.slice(0, maxLen - 1);
  const lastSpace = slice.lastIndexOf(' ');
  const base = lastSpace > maxLen * 0.5 ? slice.slice(0, lastSpace) : slice;
  return `${base.replace(/[,;:\-–—]+$/, '').trim()}…`;
}

export function cleanRecipeDescription(
  rawDesc: string | null | undefined,
): string | null {
  if (!rawDesc) return null;
  const decoded = decodeHtmlEntities(rawDesc);
  if (!decoded) return null;

  let text = decoded
    // Strip redundant leading intro such as "Original Lasagne Rezept: ..." or "Mein liebstes Pasta-Rezept: ..."
    .replace(
      /^(?:(?:mein(?:e)?|unser(?:e)?|das|dieses|original(?:es|er)?|einfache[rs]?|schnelle[rs]?|beste[rs]?|klassische[rs]?)\s+){0,3}(?:[^:]{1,60}?\s+)?(?:grund)?rezept(?:\s+(?:für|fuer)\s+[^:]{1,40})?\s*:\s*/i,
      '',
    )
    .replace(/^(?:rezeptbeschreibung|kurzbeschreibung|beschreibung)\s*:\s*/i, '')
    .trim();

  if (!text) return null;

  const sentences = splitSentences(text);
  const factualSentences = sentences.filter((sentence) => {
    const cleaned = sentence.trim();
    if (!cleaned || cleaned.length < 6) return false;
    return !DESCRIPTION_FLUFF_PATTERNS.some((pattern) => pattern.test(cleaned));
  });

  if (factualSentences.length === 0) return null;

  const MAX_DESC_LENGTH = 160;
  const first = capitalizeFirst(factualSentences[0]);

  if (first.length > MAX_DESC_LENGTH) {
    return truncateAtWordBoundary(first, MAX_DESC_LENGTH);
  }

  if (factualSentences.length >= 2) {
    const second = capitalizeFirst(factualSentences[1]);
    const combined = `${first} ${second}`;
    if (combined.length <= MAX_DESC_LENGTH) {
      return combined;
    }
  }

  return first;
}
