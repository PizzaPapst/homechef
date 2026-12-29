import {
  BadGatewayException,
  Injectable,
  Logger,
  UnprocessableEntityException,
} from '@nestjs/common';
import { SourceType } from '@prisma/client';
import axios from 'axios';
import * as cheerio from 'cheerio';
import { parseIngredient } from 'parse-ingredient';
import { AiService, ParsedRecipeShape, isAbortError } from '../ai/ai.service';
import {
  cleanIngredientName,
  normalizeIngredientName,
} from '../common/ingredient-normalizer';
import {
  cleanRecipeDescription,
  cleanRecipeTitle,
  decodeHtmlEntities,
} from '../common/recipe-text-cleaner';
import { normalizeShoppingUnit } from '../common/shopping-aggregator';
import {
  ConvertibleIngredient,
  ConvertibleInstruction,
} from '../common/unit-converter';
import { SocialMediaService } from './social-media.service';

export interface ScrapedRecipeRaw {
  title: string;
  description: string | null;
  sourceType: SourceType;
  sourceUrl: string;
  imageUrl: string | null;
  servings: number;
  prepTimeMinutes: number | null;
  cookTimeMinutes: number | null;
  ingredients: ConvertibleIngredient[];
  instructions: ConvertibleInstruction[];
  usedApifyFallback?: boolean;
  forcePersistImage?: boolean;
}

const STAGE_A_BROWSER_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  Accept:
    'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'de-DE,de;q=0.9,en-US;q=0.8,en;q=0.7',
  'Upgrade-Insecure-Requests': '1',
  'Sec-Fetch-Dest': 'document',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-Site': 'none',
  'Sec-Fetch-User': '?1',
  'Cache-Control': 'max-age=0',
};

const HOTLINK_PROTECTED_HOSTS = [
  'netto-online.de',
  'edeka.de',
  'rewe.de',
  'rewe-static.de',
];

const ADDITIONAL_UOMS = {
  EL: { short: 'EL', plural: 'Esslöffel', alternates: ['El', 'el', 'Esslöffel'] },
  TL: { short: 'TL', plural: 'Teelöffel', alternates: ['Tl', 'tl', 'Teelöffel'] },
  g: { short: 'g', plural: 'Gramm', alternates: ['gr', 'Gramm'] },
  kg: { short: 'kg', plural: 'Kilogramm', alternates: ['kilo', 'Kilogramm'] },
  l: { short: 'l', plural: 'Liter', alternates: ['Liter'] },
  ml: { short: 'ml', plural: 'Milliliter', alternates: ['mL', 'Milliliter'] },
  Dose: {
    short: 'Dose',
    plural: 'Dosen',
    alternates: ['Dosen', 'Dose(n)', 'Dose/n', 'kl. Dose', 'kl. Dose/n'],
  },
  Stange: { short: 'Stange', plural: 'Stangen', alternates: ['Stangen'] },
  Becher: { short: 'Becher', plural: 'Becher', alternates: [] },
  Scheibe: { short: 'Scheibe', plural: 'Scheiben', alternates: ['Scheiben'] },
  Zweig: { short: 'Zweig', plural: 'Zweige', alternates: ['Zweige'] },
  Blatt: { short: 'Blatt', plural: 'Blätter', alternates: ['Blätter', 'Blaetter'] },
  Kopf: { short: 'Kopf', plural: 'Köpfe', alternates: ['Köpfe', 'Koepfe'] },
  Knolle: { short: 'Knolle', plural: 'Knollen', alternates: ['Knollen'] },
  Glas: { short: 'Glas', plural: 'Gläser', alternates: ['Gläser', 'Glaeser'] },
  Zehe: { short: 'Zehe', plural: 'Zehen', alternates: ['Zehen', 'Zehe(n)', 'Knoblauchzehe'] },
  Pck: {
    short: 'Pck.',
    plural: 'Packungen',
    alternates: ['Pck.', 'Packung', 'Packungen', 'Päckchen', 'Paeckchen'],
  },
  Prise: { short: 'Prise', plural: 'Prisen', alternates: ['Prisen'] },
  Msp: { short: 'Msp.', plural: 'Messerspitzen', alternates: ['Msp.'] },
  Bund: { short: 'Bund', plural: 'Bund', alternates: [] },
  Stück: { short: 'Stk.', plural: 'Stück', alternates: ['Stk', 'Stk.'] },
  cup: { short: 'cups', plural: 'cups', alternates: ['cups', 'Cup', 'Cups'] },
  tbsp: { short: 'tbsp', plural: 'tbsp', alternates: ['tablespoon', 'tablespoons'] },
  tsp: { short: 'tsp', plural: 'tsp', alternates: ['teaspoon', 'teaspoons'] },
  oz: { short: 'oz', plural: 'oz', alternates: ['ounce', 'ounces'] },
  lb: { short: 'lb', plural: 'lb', alternates: ['lbs', 'pound', 'pounds'] },
};

const NOISE_SELECTORS = [
  'script',
  'style',
  'noscript',
  'svg',
  'nav',
  'footer',
  'aside',
  'header',
  'iframe',
  '[role="navigation"]',
  '.comments',
  '#comments',
  '.cookie',
  '.sidebar',
].join(', ');

const TARGETED_RECIPE_SELECTORS = [
  '.wprm-recipe',
  '.tasty-recipes',
  '.recipe-card',
  '[itemtype*="Recipe"]',
  'article',
  'main',
];

@Injectable()
export class ScraperService {
  private readonly logger = new Logger(ScraperService.name);

  constructor(
    private readonly aiService: AiService,
    private readonly socialMediaService: SocialMediaService,
  ) {}

  isSocialMediaUrl(url: string): boolean {
    const lower = url.toLowerCase();
    return [
      'youtube.com',
      'youtu.be',
      'tiktok.com',
      'instagram.com',
      'instagr.am',
    ].some((host) => lower.includes(host));
  }

  async scrapeFromUrl(
    url: string,
    signal?: AbortSignal,
  ): Promise<ScrapedRecipeRaw> {
    if (signal?.aborted) {
      const err = new Error('Vorgang abgebrochen.');
      err.name = 'AbortError';
      throw err;
    }

    if (this.isSocialMediaUrl(url)) {
      return this.scrapeSocialMedia(url, signal);
    }

    return this.scrapeHtmlDocument(url, signal);
  }

  async scrapeWebPageOnly(
    blogUrl: string,
    signal?: AbortSignal,
  ): Promise<(ParsedRecipeShape & { imageUrl?: string | null }) | null> {
    if (signal?.aborted) {
      const err = new Error('Vorgang abgebrochen.');
      err.name = 'AbortError';
      throw err;
    }
    if (!blogUrl || this.isSocialMediaUrl(blogUrl)) {
      return null;
    }

    const raw = await this.scrapeHtmlDocument(blogUrl, signal);
    if (raw.ingredients.length < 1 || raw.instructions.length < 1) {
      return null;
    }

    return {
      isRecipe: true,
      title: raw.title,
      description: raw.description,
      imageUrl: raw.imageUrl,
      servings: raw.servings,
      prepTimeMinutes: raw.prepTimeMinutes,
      cookTimeMinutes: raw.cookTimeMinutes,
      ingredients: raw.ingredients.map((i) => ({
        name: i.name,
        normalizedName: i.normalizedName,
        amount: i.amount,
        unit: i.unit,
        stepNumber: i.stepNumber ?? null,
      })),
      instructions: raw.instructions,
    };
  }

  private getHeaderValue(
    headers: Record<string, any> | undefined,
    name: string,
  ): string {
    if (!headers || typeof headers !== 'object') return '';
    const target = name.toLowerCase();
    for (const [k, v] of Object.entries(headers)) {
      if (k.toLowerCase() === target && v != null) {
        return Array.isArray(v) ? String(v[0] ?? '') : String(v);
      }
    }
    return '';
  }

  private hasRecipeJsonLd(body: string): boolean {
    if (!body || typeof body !== 'string') return false;
    return /["']@type["']\s*:\s*(?:\[[^\]]*)?["']Recipe["']/i.test(body);
  }

  private isHotlinkProtectedImageHost(
    sourceUrl: string,
    imageUrl: string | null,
  ): boolean {
    const candidates = [sourceUrl, imageUrl].filter(
      (u): u is string => typeof u === 'string' && u.trim().length > 0,
    );
    for (const candidate of candidates) {
      try {
        const host = new URL(candidate).hostname.toLowerCase();
        if (
          HOTLINK_PROTECTED_HOSTS.some(
            (protectedHost) =>
              host === protectedHost || host.endsWith(`.${protectedHost}`),
          )
        ) {
          return true;
        }
      } catch {
        // ignore invalid URL
      }
    }
    return false;
  }

  shouldTriggerApifyWebFallback(
    status: number | undefined,
    headers: Record<string, any> | undefined,
    body: string,
  ): boolean {
    if (status === 401) {
      return false;
    }

    const cfMitigated = this.getHeaderValue(headers, 'cf-mitigated')
      .trim()
      .toLowerCase();
    const hasCfMitigated = cfMitigated === 'challenge' || cfMitigated.includes('challenge');

    const lowerBody = (body || '').toLowerCase();
    const hasChallengeMarker =
      hasCfMitigated ||
      lowerBody.includes('just a moment...') ||
      lowerBody.includes('just a moment…') ||
      lowerBody.includes('attention required! | cloudflare') ||
      lowerBody.includes('cf-browser-verification') ||
      lowerBody.includes('_cf_chl_opt') ||
      lowerBody.includes('challenge-platform') ||
      lowerBody.includes('verify you are human') ||
      lowerBody.includes('enable javascript and cookies to continue') ||
      (lowerBody.includes('access denied') &&
        (lowerBody.includes('akamai') || lowerBody.includes('reference #')));

    if (status === 403 || status === 429) {
      return true;
    }

    if (status === 503) {
      return hasChallengeMarker;
    }

    if (status === 200) {
      return hasChallengeMarker && !this.hasRecipeJsonLd(body);
    }

    return false;
  }

  private buildApifyWebInput(
    actorId: string,
    url: string,
  ): Record<string, any> {
    const lowerActor = actorId.toLowerCase();
    if (lowerActor.includes('universal-bypasser')) {
      return {
        url,
        method: 'GET',
      };
    }
    if (lowerActor.includes('rag-web-browser')) {
      return {
        query: url,
        outputFormats: ['html', 'markdown'],
      };
    }
    if (lowerActor.includes('cloudflare-bypass')) {
      return {
        start_urls: [{ url }],
      };
    }
    return {
      startUrls: [{ url }],
      maxCrawlPages: 1,
      maxCrawlDepth: 0,
      saveHtml: true,
      saveMarkdown: true,
      crawlerType: 'playwright:adaptive',
      proxyConfiguration: { useApifyProxy: true },
    };
  }

  async fetchHtmlViaApify(
    url: string,
    signal?: AbortSignal,
  ): Promise<{ html: string | null; fallbackText: string | null } | null> {
    const token = process.env.APIFY_API_TOKEN?.trim();
    if (!token) return null;

    if (signal?.aborted) {
      const err = new Error('Vorgang abgebrochen.');
      err.name = 'AbortError';
      throw err;
    }

    const actorId =
      process.env.APIFY_WEB_ACTOR?.trim() || 'macheta~universal-bypasser';
    const endpoint = `https://api.apify.com/v2/acts/${encodeURIComponent(actorId)}/run-sync-get-dataset-items?token=${encodeURIComponent(token)}&timeout=45`;

    this.logger.log(`Web Apify-Fallback (${actorId}) gestartet für ${url}`);

    const res = await axios.post<any[]>(
      endpoint,
      this.buildApifyWebInput(actorId, url),
      {
        headers: { 'Content-Type': 'application/json' },
        timeout: 52_000,
        signal,
      },
    );

    const items = Array.isArray(res.data) ? res.data : [];
    const item = items.find(
      (entry) => entry && typeof entry === 'object' && !entry.error,
    );
    if (!item) {
      return null;
    }

    const htmlCandidate = [
      item.html,
      item.body,
      item.pageHtml,
      item.content,
    ].find((v) => typeof v === 'string' && v.trim().length > 0);

    const textCandidate = [item.markdown, item.text].find(
      (v) => typeof v === 'string' && v.trim().length > 0,
    );

    const html = htmlCandidate ? htmlCandidate.trim() : null;
    const fallbackText = textCandidate ? textCandidate.trim() : null;

    if (!html && !fallbackText) {
      return null;
    }

    return { html, fallbackText };
  }

  private async scrapeHtmlDocument(
    url: string,
    signal?: AbortSignal,
  ): Promise<ScrapedRecipeRaw> {
    let html = '';
    let apifyFallbackText: string | null = null as string | null;
    let usedApifyFallback = false;

    const tryStageB = async (
      reasonMessage: string,
      status?: number,
    ): Promise<void> => {
      const hasToken = Boolean(process.env.APIFY_API_TOKEN?.trim());
      if (!hasToken) {
        throw new BadGatewayException(reasonMessage);
      }
      try {
        const apifyResult = await this.fetchHtmlViaApify(url, signal);
        if (!apifyResult) {
          throw new BadGatewayException(reasonMessage);
        }
        usedApifyFallback = true;
        html = apifyResult.html ?? '';
        apifyFallbackText = apifyResult.fallbackText;
      } catch (apifyErr: any) {
        if (signal?.aborted || isAbortError(apifyErr)) {
          throw apifyErr;
        }
        if (apifyErr instanceof BadGatewayException) {
          throw apifyErr;
        }
        this.logger.warn(
          `Apify Web-Fallback fehlgeschlagen (HTTP ${status ?? 'challenge'}): ${apifyErr?.message}`,
        );
        throw new BadGatewayException(reasonMessage);
      }
    };

    try {
      const response = await axios.get<string>(url, {
        headers: STAGE_A_BROWSER_HEADERS,
        timeout: 10_000,
        responseType: 'text',
        signal,
      });
      const status = typeof response.status === 'number' ? response.status : 200;
      const headers = (response.headers as Record<string, any>) ?? {};
      html = typeof response.data === 'string' ? response.data : String(response.data ?? '');

      if (this.shouldTriggerApifyWebFallback(status, headers, html)) {
        await tryStageB(
          'Die Zielseite hat den Abruf mit einer Bot-Prüfung blockiert. Bitte eine andere URL oder den Screenshot-Import nutzen.',
          status,
        );
      }
    } catch (error: any) {
      if (signal?.aborted || isAbortError(error) || error instanceof BadGatewayException) {
        throw error;
      }
      if (axios.isAxiosError(error) || Boolean(error?.isAxiosError)) {
        const status = error.response?.status;
        const headers = (error.response?.headers as Record<string, any>) ?? {};
        const errBody =
          typeof error.response?.data === 'string'
            ? error.response.data
            : String(error.response?.data ?? '');

        if (status === 401) {
          throw new BadGatewayException(
            'Die Zielseite hat den Abruf blockiert (HTTP 401). Bitte eine andere URL oder den Screenshot-Import nutzen.',
          );
        }

        if (this.shouldTriggerApifyWebFallback(status, headers, errBody)) {
          const blockedMsg =
            status === 403 || status === 429
              ? `Die Zielseite hat den Abruf blockiert (HTTP ${status}). Bitte eine andere URL oder den Screenshot-Import nutzen.`
              : 'Die Zielseite hat den Abruf mit einer Bot-Prüfung blockiert. Bitte eine andere URL oder den Screenshot-Import nutzen.';
          await tryStageB(blockedMsg, status);
        } else if (status === 403 || status === 429) {
          throw new BadGatewayException(
            `Die Zielseite hat den Abruf blockiert (HTTP ${status}). Bitte eine andere URL oder den Screenshot-Import nutzen.`,
          );
        } else if (status === 503) {
          throw new BadGatewayException(
            'Die Zielseite ist vorübergehend nicht erreichbar (HTTP 503). Bitte später erneut versuchen oder den Screenshot-Import nutzen.',
          );
        } else if (error.code === 'ECONNABORTED') {
          throw new BadGatewayException(
            'Zeitüberschreitung beim Laden der Rezept-URL.',
          );
        } else {
          throw new BadGatewayException(
            'Die Rezept-URL konnte nicht geladen werden. Bitte URL überprüfen.',
          );
        }
      } else {
        throw new BadGatewayException(
          'Die Rezept-URL konnte nicht geladen werden. Bitte URL überprüfen.',
        );
      }
    }

    const $ = html ? cheerio.load(html) : null;
    const jsonLdResult = $ ? this.extractJsonLdFromCheerio($) : null;

    if ($ && jsonLdResult && (jsonLdResult.recipe.name || jsonLdResult.recipe.headline)) {
      const { recipe: jsonLd, graphById } = jsonLdResult;
      if (!jsonLd.name) {
        jsonLd.name =
          jsonLd.headline ||
          $('title').text().split('|')[0].trim() ||
          'Importiertes Rezept';
      }

      const mapped = this.mapSchemaToRecipe(jsonLd, url, graphById, $);

      // Ticket 14 Quality Gate: require >= 1 ingredient AND >= 1 instruction
      if (mapped.ingredients.length >= 1 && mapped.instructions.length >= 1) {
        this.logger.log('JSON-LD Recipe gefunden – deterministisches Mapping.');

        if (this.aiService.isConfigured()) {
          try {
            const enriched = await this.aiService.enrichImportedRecipe(
              {
                title: mapped.title,
                description: mapped.description,
                ingredients: mapped.ingredients.map((i) => ({
                  name: i.name,
                  amount: i.amount,
                  unit: i.unit,
                })),
                instructions: mapped.instructions,
              },
              signal,
            );

            if (enriched.title && enriched.title.trim()) {
              mapped.title = cleanRecipeTitle(enriched.title);
            }
            if (enriched.description !== undefined) {
              mapped.description = cleanRecipeDescription(enriched.description);
            }
            if (enriched.items.length > 0) {
              const hasExplicitIndices = enriched.items.some(
                (e) => typeof e.index === 'number' && Number.isInteger(e.index),
              );
              mapped.ingredients = mapped.ingredients.map((ing, idx) => {
                const match = hasExplicitIndices
                  ? enriched.items.find((e) => e.index === idx) ??
                    enriched.items.find(
                      (e) => e.name.toLowerCase() === ing.name.toLowerCase(),
                    )
                  : enriched.items.find(
                      (e) => e.name.toLowerCase() === ing.name.toLowerCase(),
                    ) ?? enriched.items[idx];

                const cleanedName =
                  typeof match?.name === 'string' && match.name.trim().length > 0
                    ? cleanIngredientName(match.name.trim()) || match.name.trim()
                    : ing.name;

                const nextAmount =
                  typeof match?.amount === 'number' &&
                  Number.isFinite(match.amount) &&
                  match.amount > 0
                    ? match.amount
                    : match?.amount === null && ing.amount === null
                      ? null
                      : ing.amount;

                const nextUnit =
                  typeof match?.unit === 'string' && match.unit.trim().length > 0
                    ? normalizeShoppingUnit(match.unit) ?? ing.unit
                    : match?.unit === null &&
                        ing.amount === null &&
                        match?.amount === null
                      ? null
                      : ing.unit;

                const nextStepNumber =
                  ing.stepNumber ??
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
          } catch (err: any) {
            if (signal?.aborted || isAbortError(err)) {
              throw err;
            }
            this.logger.warn(`Optionale KI-Anreicherung übersprungen: ${err?.message}`);
          }
        }

        if (usedApifyFallback) {
          mapped.usedApifyFallback = true;
        }
        if (
          usedApifyFallback ||
          (mapped.imageUrl && this.isHotlinkProtectedImageHost(url, mapped.imageUrl))
        ) {
          mapped.forcePersistImage = true;
        }
        return mapped;
      }

      this.logger.warn(
        `JSON-LD Recipe unvollständig (${mapped.ingredients.length} Zutaten, ${mapped.instructions.length} Schritte) – wechsle in bereinigten HTML-Fallback.`,
      );
    }

    // HTML -> KI-Fallback (Ticket 14)
    const fallbackImage = $ ? this.extractFallbackMetaImage($, url) : null;
    const cleanedFromHtml = $ ? this.extractCleanedHtmlText($) : '';
    const cleanedText =
      cleanedFromHtml.length >= 100
        ? cleanedFromHtml
        : apifyFallbackText && apifyFallbackText.length >= 100
          ? apifyFallbackText.slice(0, 18000)
          : cleanedFromHtml;
    if (!cleanedText || cleanedText.length < 100) {
      throw new UnprocessableEntityException(
        'Auf dieser Seite wurde kein vollständiges Rezept gefunden. Handelt es sich um eine Übersichtsseite? Öffne bitte das konkrete Einzelrezept oder nutze den Screenshot-Import.',
      );
    }

    const aiParsed = await this.aiService.parseRecipeFromHtml(cleanedText, signal);
    const mappedAi = this.mapAiShapeToScraped(
      aiParsed,
      SourceType.WEB,
      url,
      fallbackImage,
    );
    if (usedApifyFallback) {
      mappedAi.usedApifyFallback = true;
    }
    if (
      usedApifyFallback ||
      (mappedAi.imageUrl && this.isHotlinkProtectedImageHost(url, mappedAi.imageUrl))
    ) {
      mappedAi.forcePersistImage = true;
    }
    return mappedAi;
  }

  private async scrapeSocialMedia(
    url: string,
    signal?: AbortSignal,
  ): Promise<ScrapedRecipeRaw> {
    // Prüfe OpenAI-Key explizit vorab -> 503 Service Unavailable falls nicht konfiguriert
    this.aiService.assertConfigured();

    const extraction = await this.socialMediaService.extractRecipe(url, signal, {
      fetchExternalRecipe: (blogUrl, sig) => this.scrapeWebPageOnly(blogUrl, sig),
    });
    return this.mapAiShapeToScraped(
      extraction.parsed,
      SourceType.SOCIAL,
      url,
      extraction.imageUrl,
    );
  }

  extractCleanedHtmlText($: cheerio.CheerioAPI): string {
    const $doc = cheerio.load($.html());
    $doc(NOISE_SELECTORS).remove();

    for (const selector of TARGETED_RECIPE_SELECTORS) {
      const containerText = decodeHtmlEntities(
        $doc(selector).text().replace(/\s+/g, ' ').trim(),
      );
      if (containerText.length >= 100) {
        return containerText.slice(0, 18000);
      }
    }

    const bodyText = decodeHtmlEntities(
      $doc('body').text().replace(/\s+/g, ' ').trim(),
    );
    return bodyText.slice(0, 18000);
  }

  mapAiShapeToScraped(
    shape: ParsedRecipeShape,
    sourceType: SourceType,
    sourceUrl: string,
    fallbackImageUrl: string | null = null,
  ): ScrapedRecipeRaw {
    const instructions: ConvertibleInstruction[] = (shape.instructions ?? [])
      .filter((inst) => inst?.text && inst.text.trim().length > 0)
      .map((inst, idx) => ({
        stepNumber: inst.stepNumber ?? idx + 1,
        text: inst.text.trim(),
      }));

    const ingredients: ConvertibleIngredient[] = (shape.ingredients ?? [])
      .filter((ing) => ing?.name && ing.name.trim().length > 0)
      .map((ing, idx) => {
        const rawName = ing.name.trim();
        const name = cleanIngredientName(rawName) || rawName;
        return {
          name,
          normalizedName: normalizeIngredientName(name),
          amount:
            ing.amount != null && Number.isFinite(Number(ing.amount))
              ? Number(ing.amount)
              : null,
          unit: normalizeShoppingUnit(ing.unit),
          stepNumber: ing.stepNumber ?? null,
          orderIndex: idx,
        };
      });

    return {
      title: cleanRecipeTitle(shape.title?.trim() || 'Importiertes Rezept'),
      description: cleanRecipeDescription(shape.description),
      sourceType,
      sourceUrl,
      imageUrl: shape.imageUrl?.trim() || fallbackImageUrl || null,
      servings: shape.servings && shape.servings > 0 ? Math.round(shape.servings) : 2,
      prepTimeMinutes:
        shape.prepTimeMinutes != null && Number.isFinite(Number(shape.prepTimeMinutes))
          ? Math.max(0, Math.round(Number(shape.prepTimeMinutes)))
          : null,
      cookTimeMinutes:
        shape.cookTimeMinutes != null && Number.isFinite(Number(shape.cookTimeMinutes))
          ? Math.max(0, Math.round(Number(shape.cookTimeMinutes)))
          : null,
      ingredients,
      instructions,
    };
  }

  extractJsonLdFromCheerio(
    $: cheerio.CheerioAPI,
  ): { recipe: any; graphById: Map<string, any> } | null {
    const parsedBlocks: any[] = [];
    const graphById = new Map<string, any>();

    const isStubReference = (val: any): boolean =>
      Boolean(
        val &&
          typeof val === 'object' &&
          !Array.isArray(val) &&
          typeof val['@id'] === 'string' &&
          !val.url &&
          !val.contentUrl,
      );

    const PROTECTED_RICH_KEYS = new Set([
      'url',
      'contentUrl',
      'image',
      'recipeIngredient',
      'recipeInstructions',
    ]);

    const indexNode = (node: any): void => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) {
        for (const item of node) indexNode(item);
        return;
      }
      if (typeof node['@id'] === 'string' && node['@id'].trim()) {
        const id = node['@id'].trim();
        const existing = graphById.get(id);
        if (!existing) {
          graphById.set(id, { ...node });
        } else {
          const merged: Record<string, any> = { ...existing };
          for (const [k, v] of Object.entries(node)) {
            if (v === undefined || v === null || v === '') continue;
            if (k === '@type' && existing['@type']) continue;
            const existingVal = merged[k];
            if (
              PROTECTED_RICH_KEYS.has(k) &&
              existingVal !== undefined &&
              existingVal !== null &&
              existingVal !== '' &&
              (!isStubReference(existingVal) || isStubReference(v))
            ) {
              continue;
            }
            merged[k] = v;
          }
          graphById.set(id, merged);
        }
      }
      for (const value of Object.values(node)) {
        if (value && typeof value === 'object') {
          indexNode(value);
        }
      }
    };

    // Pass 1: parse all JSON-LD script blocks & index every @id node
    $('script[type="application/ld+json"]').each((_, el) => {
      try {
        const raw = $(el).html() || '{}';
        const parsed = JSON.parse(raw);
        parsedBlocks.push(parsed);
        indexNode(parsed);
      } catch {
        // Ignore malformed JSON-LD blocks
      }
    });

    const isRecipeNode = (item: any): boolean => {
      if (!item || typeof item !== 'object') return false;
      const type = item['@type'];
      if (type === 'Recipe') return true;
      if (Array.isArray(type) && type.includes('Recipe')) return true;
      if (typeof type === 'string' && type.toLowerCase().includes('recipe')) {
        return true;
      }
      return false;
    };

    const findRecipe = (node: any): any | null => {
      if (!node || typeof node !== 'object') return null;
      if (Array.isArray(node)) {
        for (const item of node) {
          const hit = findRecipe(item);
          if (hit) return hit;
        }
        return null;
      }
      if (isRecipeNode(node)) return node;
      if (Array.isArray(node['@graph'])) {
        const hit = findRecipe(node['@graph']);
        if (hit) return hit;
      }
      if (node.mainEntity) {
        const hit = findRecipe(node.mainEntity);
        if (hit) return hit;
      }
      return null;
    };

    // Pass 2: find the Recipe node once all @graph/@id nodes are indexed
    for (const block of parsedBlocks) {
      const recipe = findRecipe(block);
      if (recipe) {
        return { recipe, graphById };
      }
    }

    return null;
  }

  private mapSchemaToRecipe(
    data: any,
    originalUrl: string,
    graphById: Map<string, any>,
    $?: cheerio.CheerioAPI,
  ): ScrapedRecipeRaw {
    const rawIngredients: any[] = Array.isArray(data.recipeIngredient)
      ? data.recipeIngredient
      : [];

    const ingredients: ConvertibleIngredient[] = rawIngredients
      .map((ing, idx): ConvertibleIngredient | null => {
        if (typeof ing === 'string') {
          // Ticket 12 §1: only replace decimal commas between digits (e.g. "0,5 l" -> "0.5 l"),
          // preserving commas in ingredient names like "500 g Hackfleisch, gemischtes".
          const withDecimalDots = ing.replace(/(\d),(\d)/g, '$1.$2');
          const cleaned = cleanIngredientName(decodeHtmlEntities(withDecimalDots))
            .replace(/\s+/g, ' ')
            .trim();
          if (!cleaned) return null;

          try {
            const parsed = parseIngredient(cleaned, {
              additionalUOMs: ADDITIONAL_UOMS as any,
            });
            if (parsed && parsed.length > 0) {
              const first = parsed[0];
              const rawParsedName = (first.description || cleaned).trim();
              const name = cleanIngredientName(rawParsedName) || rawParsedName;
              return {
                name,
                normalizedName: normalizeIngredientName(name),
                amount: first.quantity != null ? Number(first.quantity) : null,
                unit: normalizeShoppingUnit(first.unitOfMeasure),
                stepNumber: null,
                orderIndex: idx,
              };
            }
          } catch {
            // Fall through to raw string
          }

          return {
            name: cleaned,
            normalizedName: normalizeIngredientName(cleaned),
            amount: null,
            unit: null,
            stepNumber: null,
            orderIndex: idx,
          };
        }

        if (ing && typeof ing === 'object' && ing.name) {
          const decoded = decodeHtmlEntities(String(ing.name)).trim();
          const name = cleanIngredientName(decoded) || decoded;
          return {
            name,
            normalizedName: normalizeIngredientName(name),
            amount: ing.amount != null ? Number(ing.amount) : null,
            unit: normalizeShoppingUnit(ing.unit ? String(ing.unit) : null),
            stepNumber: null,
            orderIndex: idx,
          };
        }
        return null;
      })
      .filter((item): item is ConvertibleIngredient => item !== null);

    const rawInstructions = this.normalizeInstructions(data.recipeInstructions)
      .map((t) => decodeHtmlEntities(t.replace(/<[^>]*>?/gm, '')).trim())
      .filter((t) => t.length > 3);

    const instructions: ConvertibleInstruction[] = rawInstructions.map((text, idx) => ({
      stepNumber: idx + 1,
      text,
    }));

    // Ticket 12 §2: avoid double-counting prepTime + totalTime when cookTime is omitted
    const prepMin = this.parseDuration(data.prepTime);
    const explicitCookMin = this.parseDuration(data.cookTime);
    const totalMin = this.parseDuration(data.totalTime);
    const cookMin =
      explicitCookMin > 0
        ? explicitCookMin
        : totalMin > 0
          ? Math.max(0, totalMin - prepMin)
          : 0;

    const yieldVal = Array.isArray(data.recipeYield)
      ? data.recipeYield[0]
      : data.recipeYield;
    const servingsParsed = parseInt(String(yieldVal ?? ''), 10);

    const jsonLdImage = this.extractImageUrl(data.image, graphById, originalUrl);
    const fallbackMetaImage = $ ? this.extractFallbackMetaImage($, originalUrl) : null;

    return {
      title: cleanRecipeTitle(String(data.name || 'Importiertes Rezept')),
      description: cleanRecipeDescription(
        data.description != null ? String(data.description) : null,
      ),
      sourceType: SourceType.WEB,
      sourceUrl: originalUrl,
      imageUrl: jsonLdImage || fallbackMetaImage,
      servings: Number.isFinite(servingsParsed) && servingsParsed > 0 ? servingsParsed : 2,
      prepTimeMinutes: prepMin > 0 ? prepMin : null,
      cookTimeMinutes: cookMin > 0 ? cookMin : null,
      ingredients,
      instructions,
    };
  }

  private normalizeInstructions(data: any): string[] {
    if (!data) return [];
    if (Array.isArray(data)) {
      return data.reduce<string[]>(
        (acc, item) => acc.concat(this.normalizeInstructions(item)),
        [],
      );
    }
    if (typeof data === 'object') {
      if (data.itemListElement) return this.normalizeInstructions(data.itemListElement);
      if (data.text) return [String(data.text)];
      if (data.name && data['@type'] !== 'HowToSection') return [String(data.name)];
    }
    if (typeof data === 'string') return [data];
    return [];
  }

  private parseDuration(isoDuration: any): number {
    if (!isoDuration || typeof isoDuration !== 'string') return 0;
    const match = isoDuration.match(/P(?:.*?T)?(?:(\d+)H)?(?:(\d+)M)?/);
    if (!match) return 0;
    let minutes = 0;
    if (match[1]) minutes += parseInt(match[1], 10) * 60;
    if (match[2]) minutes += parseInt(match[2], 10);
    return minutes;
  }

  private resolveImageCandidateUrl(
    candidate: string,
    baseUrl?: string,
  ): string | null {
    const trimmed = candidate.trim();
    if (!trimmed) return null;
    if (!baseUrl) return trimmed;
    try {
      return new URL(trimmed, baseUrl).toString();
    } catch {
      return trimmed;
    }
  }

  private scoreImageCandidate(
    url: string,
    obj?: Record<string, any>,
  ): number {
    if (obj && typeof obj === 'object') {
      const w = Number(obj.width);
      const h = Number(obj.height);
      if (Number.isFinite(w) && w > 0) {
        return Number.isFinite(h) && h > 0 ? w * h : w * w;
      }
    }
    const cropMatch = url.match(/crop-(\d+)x(\d+)/i);
    if (cropMatch) {
      return Number(cropMatch[1]) * Number(cropMatch[2]);
    }
    const dimMatch = url.match(/[-_](\d{3,4})x(\d{3,4})(?:\.[a-z0-9]+|\?|$)/i);
    if (dimMatch) {
      return Number(dimMatch[1]) * Number(dimMatch[2]);
    }
    const wParamMatch = url.match(/[?&](?:w|width)=(\d{2,4})\b/i);
    if (wParamMatch) {
      const w = Number(wParamMatch[1]);
      return w * w;
    }
    return 0;
  }

  extractImageUrl(
    imageField: any,
    graphById: Map<string, any> = new Map(),
    baseUrl?: string,
    visitedIds: Set<string> = new Set(),
  ): string | null {
    if (!imageField) return null;

    if (typeof imageField === 'string') {
      return this.resolveImageCandidateUrl(imageField, baseUrl);
    }

    if (Array.isArray(imageField)) {
      let bestUrl: string | null = null;
      let bestScore = -1;

      for (const item of imageField) {
        const resolvedObj =
          item && typeof item === 'object' && typeof item['@id'] === 'string'
            ? graphById.get(item['@id'].trim()) ?? item
            : item;
        const url = this.extractImageUrl(
          item,
          graphById,
          baseUrl,
          new Set(visitedIds),
        );
        if (!url) continue;
        const score = this.scoreImageCandidate(
          url,
          typeof resolvedObj === 'object' ? resolvedObj : undefined,
        );
        if (bestUrl === null || score > bestScore) {
          bestUrl = url;
          bestScore = score;
        }
      }
      return bestUrl;
    }

    if (typeof imageField === 'object') {
      const directUrl = imageField.url ?? imageField.contentUrl;
      if (directUrl) {
        const resolved = this.extractImageUrl(
          directUrl,
          graphById,
          baseUrl,
          visitedIds,
        );
        if (resolved) return resolved;
      }

      if (typeof imageField['@id'] === 'string' && imageField['@id'].trim()) {
        const id = imageField['@id'].trim();
        if (!visitedIds.has(id)) {
          visitedIds.add(id);
          const node = graphById.get(id);
          if (node) {
            const nodeCandidate = node.url ?? node.contentUrl ?? node.image;
            if (nodeCandidate) {
              return this.extractImageUrl(
                nodeCandidate,
                graphById,
                baseUrl,
                visitedIds,
              );
            }
          }
        }
      }

      if (imageField.image) {
        return this.extractImageUrl(
          imageField.image,
          graphById,
          baseUrl,
          visitedIds,
        );
      }
    }

    return null;
  }

  extractFallbackMetaImage(
    $: cheerio.CheerioAPI,
    baseUrl?: string,
  ): string | null {
    const candidates = [
      $('meta[property="og:image"]').attr('content'),
      $('meta[name="twitter:image"]').attr('content') ||
        $('meta[name="twitter:image"]').attr('value'),
      $('link[rel="image_src"]').attr('href'),
    ];

    for (const candidate of candidates) {
      if (typeof candidate === 'string' && candidate.trim()) {
        return this.resolveImageCandidateUrl(candidate, baseUrl);
      }
    }
    return null;
  }
}
