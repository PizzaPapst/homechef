import * as fs from 'node:fs';
import {
  BadGatewayException,
  BadRequestException,
  HttpException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import OpenAI, { toFile } from 'openai';

export interface ParsedRecipeShape {
  isRecipe?: boolean;
  reason?: string;
  title: string;
  description: string | null;
  imageUrl?: string | null;
  servings: number;
  prepTimeMinutes: number | null;
  cookTimeMinutes: number | null;
  ingredients: Array<{
    name: string;
    normalizedName?: string;
    amount: number | null;
    unit: string | null;
    stepNumber: number | null;
  }>;
  instructions: Array<{
    stepNumber: number;
    text: string;
  }>;
}

export interface EnrichedImportedRecipe {
  title?: string;
  description?: string | null;
  items: Array<{
    index?: number;
    name: string;
    amount?: number | null;
    unit?: string | null;
    stepNumber: number | null;
  }>;
}

const INGREDIENT_CLEANING_RULES_PROMPT = [
  'Zutaten-Bereinigungsregeln (zwingend beachten):',
  '- Keine Marken-, Handels- oder Eigenmarken-Namen in name: REWE Regional, REWE Bio, REWE Beste Wahl, REWE Feine Welt, EDEKA Bio, Gut & Günstig, ja!, K-Classic etc. konsequent entfernen (z. B. "REWE Regional Kohlrabi" -> "Kohlrabi").',
  '- Menge & Einheit sauber von name trennen: Verpackungs- und Stück-Einheiten (Dose, Stange, Bund, Becher, Pck., Scheibe, Zweig, Zehe, Knolle, Kopf, Glas) gehören ausschließlich in amount + unit, NIEMALS in name (z. B. "1 Stange REWE Regional Lauch" -> amount: 1, unit: "Stange", name: "Lauch").',
  '- Steht im String eine exakte metrische Gewichts- oder Volumenangabe (z. B. "1 kl. Dose/n Kidneybohnen (ca. 400 g)" oder "1 kl. Dose/n Mais (ca. 330 g)"), bevorzuge diese als amount/unit (amount: 400, unit: "g", name: "Kidneybohnen"), sonst amount: 1, unit: "Dose" – niemals "kl. Dose/n" im Namen.',
  '- Natürliche, knappe Kochbuch-Namen auf Deutsch: verschachtelte Doppel-Klammern und Beispiel-Romane entfernen ("Gewürzmischung (mexikanische (z. B. Taco-Gewürz))" -> "Mexikanische Gewürzmischung" oder "Taco-Gewürz"), invertierte Adjektive glätten ("Gouda, geriebener" -> "Geriebener Gouda"; "Tomaten, stückige" -> "Stückige Tomaten"), reine Verwendungszusätze ("zum Arbeiten", "zum Bestäuben", "für die Form", "nach Geschmack") und irrelevante Sortenklammern wie "(vorwiegend festkochend)" weglassen.',
  '- Produktverändernde Begriffe UNBEDINGT erhalten: z. B. "stückige Tomaten", "passierte Tomaten", "geschälte Tomaten", "Kokosmilch", "Knoblauchpulver", "Paprikapulver", "Roggenmehl", "Dinkelmehl", "Vollkornmehl", "Vanillezucker", "Puderzucker" niemals auf generische Grundbegriffe verkürzen.',
].join(' ');

export interface SubstituteSuggestion {
  name: string;
  ratio: string;
  hint: string;
}

function createAbortError(message = 'Vorgang abgebrochen.'): Error {
  const err = new Error(message);
  err.name = 'AbortError';
  return err;
}

export function isAbortError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = 'name' in err ? String((err as { name?: unknown }).name) : '';
  const code = 'code' in err ? String((err as { code?: unknown }).code) : '';
  return (
    name === 'AbortError' ||
    name === 'APIUserAbortError' ||
    name === 'CanceledError' ||
    code === 'ERR_CANCELED'
  );
}

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  isConfigured(): boolean {
    return Boolean(
      process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY.trim().length > 0,
    );
  }

  getModel(): string {
    return process.env.OPENAI_MODEL?.trim() || 'gpt-4o-mini';
  }

  assertConfigured(): OpenAI {
    const apiKey = process.env.OPENAI_API_KEY?.trim();
    if (!apiKey) {
      throw new ServiceUnavailableException(
        'OpenAI API-Key (OPENAI_API_KEY) ist nicht konfiguriert. Für Live-Importe und dynamische KI-Vorschläge bitte einen gültigen API-Key hinterlegen.',
      );
    }
    return new OpenAI({ apiKey });
  }

  private throwIfAborted(signal?: AbortSignal): void {
    if (signal?.aborted) {
      throw createAbortError();
    }
  }

  private extractJsonObject<T>(rawContent: string | null | undefined): T {
    if (!rawContent) {
      throw new Error('Leere Antwort von OpenAI erhalten.');
    }
    const cleaned = rawContent
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    return JSON.parse(cleaned) as T;
  }

  private assertIsRecipe(parsed: ParsedRecipeShape): ParsedRecipeShape {
    if (parsed && parsed.isRecipe === false) {
      const reason =
        typeof parsed.reason === 'string' && parsed.reason.trim().length > 0
          ? ` (${parsed.reason.trim()})`
          : '';
      throw new UnprocessableEntityException(
        `Hier wurde kein Rezept erkannt. Bitte gib einen Link zu einem konkreten Rezept ein oder lade einen Rezept-Screenshot hoch.${reason}`,
      );
    }
    return parsed;
  }

  private handleOpenAiError(err: unknown, signal?: AbortSignal): never {
    if (signal?.aborted || isAbortError(err)) {
      throw isAbortError(err) ? (err as Error) : createAbortError();
    }

    if (err instanceof HttpException) {
      throw err;
    }

    const status =
      typeof err === 'object' && err !== null && 'status' in err
        ? Number((err as { status?: unknown }).status)
        : undefined;
    const message =
      err instanceof Error ? err.message : String(err ?? 'Unbekannter Fehler');

    if (status === 400) {
      this.logger.warn(`OpenAI 400 Bad Request: ${message}`);
      throw new BadRequestException(
        'Das Bild oder die Eingabe konnte von der KI nicht verarbeitet werden. Bitte prüfe das Format.',
      );
    }

    if (status === 401 || status === 403) {
      this.logger.warn(`OpenAI Auth-Fehler (${status}): ${message}`);
      throw new ServiceUnavailableException(
        'OpenAI API-Key ist ungültig oder nicht berechtigt.',
      );
    }

    this.logger.error(`OpenAI/KI-Fehler: ${message}`);
    throw new BadGatewayException(
      'KI-Verarbeitung fehlgeschlagen. Bitte versuche es später erneut.',
    );
  }

  async parseRecipeFromHtml(
    htmlText: string,
    signal?: AbortSignal,
  ): Promise<ParsedRecipeShape> {
    this.throwIfAborted(signal);
    const client = this.assertConfigured();
    const snippet = htmlText.slice(0, 18000);

    try {
      const requestOptions = signal ? { signal } : undefined;
      const response = await client.chat.completions.create(
        {
          model: this.getModel(),
          response_format: { type: 'json_object' },
          temperature: 0.2,
          messages: [
            {
              role: 'system',
              content: [
                'Du bist ein präziser Rezept-Extraktor.',
                'Prüfe ZUERST streng, ob der Inhalt tatsächlich ein konkretes Koch- oder Backrezept mit erkennbaren Zutaten und Zubereitungsschritten enthält.',
                'ERFINDE NIEMALS Zutaten, Mengen oder Zubereitungsschritte, die nicht wirklich in der Quelle stehen!',
                'Handelt es sich um kein konkretes Rezept (z. B. Wikipedia-/Nachrichtenartikel, Übersichts-/Listicle-Seite ohne vollständiges Einzelrezept, Werbung, sonstiger Text), antworte strikt mit: {"isRecipe": false, "reason": "Kurze Begründung auf Deutsch"}.',
                'Wenn es ein konkretes Rezept ist, antworte mit {"isRecipe": true, ...}:',
                '- title: Nur der kurze, präzise Name des Gerichts auf Deutsch – ohne "Rezept", Adjektiv-Ketten (wie "einfach & lecker", "wie beim Italiener"), Autoren- oder Portalnamen.',
                '- description: Maximal 1–2 sehr kurze, sachliche Sätze zu Charakter/Kernzutaten des Gerichts (oder null) – keine Blog-Einleitungen, Werbung, Kochanfänger-Hinweise oder Eigenlob.',
                '- Behalte Original-Maßeinheiten (z. B. cups, tbsp, oz, g, ml, EL, TL) unverändert bei, damit der Backend-Converter sie umrechnen kann.',
                INGREDIENT_CLEANING_RULES_PROMPT,
                '- Ordne jeder Zutat nach Möglichkeit eine passende stepNumber (1..n) zu.',
                'Antworte ausschließlich mit einem validen JSON-Objekt im Schema: {"isRecipe": true, "title": string, "description": string|null, "servings": number, "prepTimeMinutes": number|null, "cookTimeMinutes": number|null, "ingredients": [{"name": string, "normalizedName": string, "amount": number|null, "unit": string|null, "stepNumber": number|null}], "instructions": [{"stepNumber": number, "text": string}]}.',
              ].join(' '),
            },
            {
              role: 'user',
              content: `Extrahiere das Rezept aus diesem Seitentext:\n\n${snippet}`,
            },
          ],
        },
        requestOptions,
      );

      const parsed = this.extractJsonObject<ParsedRecipeShape>(
        response.choices[0]?.message?.content,
      );
      return this.assertIsRecipe(parsed);
    } catch (err) {
      this.handleOpenAiError(err, signal);
    }
  }

  async parseRecipeFromSocialMedia(
    title: string,
    description: string,
    signal?: AbortSignal,
    options?: { requireExplicitInstructions?: boolean },
  ): Promise<ParsedRecipeShape> {
    this.throwIfAborted(signal);
    const client = this.assertConfigured();

    const strictInstructionRule = options?.requireExplicitInstructions
      ? 'WICHTIG: Enthält der Text nur eine Zutatenliste und/oder allgemeine Teaser-Sätze (wie „die Zubereitung ist super einfach“) OHNE echte, konkrete Koch-/Zubereitungsschritte, erfinde NIEMALS fehlende Schritte – antworte dann strikt mit {"isRecipe": false, "reason": "Keine konkreten Zubereitungsschritte im Text"}.'
      : '';

    try {
      const requestOptions = signal ? { signal } : undefined;
      const response = await client.chat.completions.create(
        {
          model: this.getModel(),
          response_format: { type: 'json_object' },
          temperature: 0.2,
          messages: [
            {
              role: 'system',
              content: [
                'Du bist ein präziser Rezept-Extraktor für Social-Media-Beiträge (YouTube/TikTok/Instagram, inklusive Beschreibung, Kommentare, Untertitel oder Transkript).',
                'Prüfe ZUERST streng, ob der Inhalt tatsächlich genau EIN konkretes Koch- oder Backrezept mit erkennbaren Zutaten UND konkreten Zubereitungsschritten enthält.',
                'ERFINDE NIEMALS Zutaten, Mengen oder Zubereitungsschritte, die nicht wirklich im Text stehen!',
                'Ignoriere Werbeblöcke, Sponsoring, Rabattcodes, Affiliate-/Shop-Links, Kanal-Intros/Outros und Smalltalk vollständig.',
                'Werden mehrere verschiedene eigenständige Rezepte bzw. Gerichte vorgestellt (Sammelvideo wie „3 schnelle Pfannengerichte“), vermische diese NIEMALS zu einem Mischrezept – antworte dann strikt mit: {"isRecipe": false, "reason": "Mehrere verschiedene Rezepte in einem Beitrag (Sammelvideo)"}.',
                strictInstructionRule,
                'Handelt es sich um kein vollständiges Rezept (z. B. reiner Teaser, nur Zutatenliste ohne Anleitung, „Kommentiere REZEPT für DM“, Nicht-Kochvideo, allgemeine Story), antworte strikt mit: {"isRecipe": false, "reason": "Kurze Begründung auf Deutsch"}.',
                'Wenn es ein konkretes Rezept ist, erstelle ein strukturiertes Rezept als valides JSON auf Deutsch:',
                '- title: Nur der kurze, präzise Name des Gerichts – ohne "Rezept", Hashtags, Emojis, Adjektiv-Ketten, Autoren- oder Portalnamen.',
                '- description: Maximal 1–2 sehr kurze, sachliche Sätze zu Charakter/Kernzutaten (oder null) – keine Social-Floskeln oder Call-to-Actions.',
                '- Behalte Mengenangaben und Maßeinheiten präzise bei (inkl. US-Einheiten wie cups, tbsp, tsp, oz, °F) und ordne jeder Zutat eine stepNumber (1..n) zu.',
                INGREDIENT_CLEANING_RULES_PROMPT,
                'Schema: {"isRecipe": true, "title": string, "description": string|null, "servings": number, "prepTimeMinutes": number|null, "cookTimeMinutes": number|null, "ingredients": [{"name": string, "normalizedName": string, "amount": number|null, "unit": string|null, "stepNumber": number|null}], "instructions": [{"stepNumber": number, "text": string}]}.',
              ]
                .filter(Boolean)
                .join(' '),
            },
            {
              role: 'user',
              content: `Beitragstitel: ${title}\n\nInhalt:\n${description.slice(0, 36000)}`,
            },
          ],
        },
        requestOptions,
      );

      const parsed = this.extractJsonObject<ParsedRecipeShape>(
        response.choices[0]?.message?.content,
      );
      return this.assertIsRecipe(parsed);
    } catch (err) {
      this.handleOpenAiError(err, signal);
    }
  }

  async parseRecipeFromImages(
    images: Array<{ buffer: Buffer; mimeType: string }>,
    options?: {
      contextText?: string;
      signal?: AbortSignal;
      detail?: 'auto' | 'low' | 'high';
    },
  ): Promise<ParsedRecipeShape> {
    const signal = options?.signal;
    this.throwIfAborted(signal);

    if (!Array.isArray(images) || images.length === 0) {
      throw new BadRequestException('Mindestens ein Bild wird benötigt.');
    }

    const client = this.assertConfigured();

    const effectiveDetail =
      options?.detail ?? (images.length > 6 ? 'low' : undefined);

    const contextBlock = options?.contextText?.trim()
      ? `\n\nZusätzlicher Begleittext (falls hilfreich):\n${options.contextText.trim().slice(0, 12000)}`
      : '';

    const userContent: Array<
      | { type: 'text'; text: string }
      | {
          type: 'image_url';
          image_url: { url: string; detail?: 'auto' | 'low' | 'high' };
        }
    > = [
      {
        type: 'text',
        text:
          images.length > 1
            ? `Bitte extrahiere und kombiniere die ${images.length} zusammengehörigen Bilder zu genau einem vollständigen Rezept als JSON.${contextBlock}`
            : `Bitte extrahiere das vollständige Rezept aus diesem Bild als JSON.${contextBlock}`,
      },
      ...images.map((img) => ({
        type: 'image_url' as const,
        image_url: {
          url: `data:${img.mimeType || 'image/png'};base64,${img.buffer.toString('base64')}`,
          ...(effectiveDetail ? { detail: effectiveDetail } : {}),
        },
      })),
    ];

    try {
      const requestOptions = signal ? { signal } : undefined;
      const response = await client.chat.completions.create(
        {
          model: this.getModel(),
          response_format: { type: 'json_object' },
          temperature: 0.2,
          messages: [
            {
              role: 'system',
              content: [
                'Du bist ein präziser Rezept-Extraktor für Screenshots, Rezeptfotos, Carousel-Slides und Video-Keyframes.',
                'Prüfe ZUERST streng, ob auf den Bildern tatsächlich genau EIN konkretes Koch- oder Backrezept mit erkennbaren Zutaten und Zubereitungsschritten zu sehen ist.',
                'ERFINDE NIEMALS Zutaten, Mengen oder Zubereitungsschritte, die nicht wirklich lesbar/erkennbar sind!',
                'Ignoriere Werbeblöcke, Sponsoring, Rabattcodes, Affiliate-Links, Intros/Outros und Smalltalk vollständig.',
                'Werden mehrere verschiedene eigenständige Rezepte vorgestellt (Sammelvideo/Sammlung), vermische diese NIEMALS zu einem Mischrezept – antworte dann strikt mit: {"isRecipe": false, "reason": "Mehrere verschiedene Rezepte in einem Beitrag (Sammelvideo)"}.',
                'Zeigen die Bilder kein konkretes Rezept (z. B. Landschaftsfoto, reines Alltagsbild, Musikvideo ohne Rezepttext/Zutaten), antworte strikt mit: {"isRecipe": false, "reason": "Kurze Begründung auf Deutsch"}.',
                'Wenn ein Rezept erkennbar ist:',
                '- Führe mehrere zusammengehörige Screenshots/Fotos/Frames desselben Rezepts zu genau EINEM strukturierten Rezept auf Deutsch zusammen.',
                '- Dedupliziere überlappende Textzeilen an Bild-Übergängen (keine doppelten Zutaten oder Schritte).',
                '- Behalte die logische Reihenfolge der Zubereitungsschritte über alle Bilder hinweg bei.',
                '- title: Nur der kurze, präzise Name des Gerichts – ohne "Rezept", Adjektiv-Ketten, Autoren- oder Portalnamen.',
                '- description: Maximal 1–2 sehr kurze, sachliche Sätze zu Charakter/Kernzutaten (oder null) – keine Werbung oder Blog-Floskeln.',
                '- Behalte Original-Einheiten (auch cups/oz/°F) bei und ordne jeder Zutat nach Möglichkeit eine stepNumber (1..n) zu.',
                INGREDIENT_CLEANING_RULES_PROMPT,
                'Antworte ausschließlich mit einem validen JSON-Objekt im Schema: {"isRecipe": true, "title": string, "description": string|null, "servings": number, "prepTimeMinutes": number|null, "cookTimeMinutes": number|null, "ingredients": [{"name": string, "normalizedName": string, "amount": number|null, "unit": string|null, "stepNumber": number|null}], "instructions": [{"stepNumber": number, "text": string}]}.',
              ].join(' '),
            },
            {
              role: 'user',
              content: userContent,
            },
          ],
        },
        requestOptions,
      );

      const parsed = this.extractJsonObject<ParsedRecipeShape>(
        response.choices[0]?.message?.content,
      );
      return this.assertIsRecipe(parsed);
    } catch (err) {
      this.handleOpenAiError(err, signal);
    }
  }

  async parseRecipeFromImage(
    buffer: Buffer,
    mimeType: string,
    signal?: AbortSignal,
  ): Promise<ParsedRecipeShape> {
    return this.parseRecipeFromImages([{ buffer, mimeType }], { signal });
  }

  async enrichImportedRecipe(
    input: {
      title: string;
      description: string | null;
      ingredients: Array<{ name: string; amount: number | null; unit: string | null }>;
      instructions: Array<{ stepNumber: number; text: string }>;
    },
    signal?: AbortSignal,
  ): Promise<EnrichedImportedRecipe> {
    this.throwIfAborted(signal);
    const client = this.assertConfigured();

    try {
      const payload = {
        title: input.title,
        description: input.description,
        ingredients: input.ingredients.map((ing, index) => ({
          index,
          name: ing.name,
          amount: ing.amount,
          unit: ing.unit,
        })),
        instructions: input.instructions,
      };
      const requestOptions = signal ? { signal } : undefined;
      const response = await client.chat.completions.create(
        {
          model: this.getModel(),
          response_format: { type: 'json_object' },
          temperature: 0.1,
          messages: [
            {
              role: 'system',
              content: [
                'Optimiere importierte Rezept-Metadaten und bereinige jede Zutat kompakt in einem Durchgang:',
                '1. title: Kürze auf den reinen, präzisen Gerichtnamen ohne "Rezept", SEO-Zusätze ("einfach", "lecker", "wie beim Italiener"), Autoren- oder Portalnamen.',
                '2. description: Kürze auf maximal 1–2 sehr kurze, sachliche Sätze zum Gericht selbst (oder null, falls der Originaltext nur aus Werbung/SEO/Floskeln besteht).',
                '3. items: Gib für jede Eingabe-Zutat (per exakt beibehaltenem "index") bereinigt {index, name, amount, unit, stepNumber} zurück und ordne die passende stepNumber (1..n oder null) aus den Zubereitungsschritten zu.',
                INGREDIENT_CLEANING_RULES_PROMPT,
                'Antworte ausschließlich mit JSON: {"title": string, "description": string|null, "items": [{"index": number, "name": string, "amount": number|null, "unit": string|null, "stepNumber": number|null}]}.',
              ].join(' '),
            },
            {
              role: 'user',
              content: JSON.stringify(payload),
            },
          ],
        },
        requestOptions,
      );

      const parsed = this.extractJsonObject<{
        title?: string;
        description?: string | null;
        items?: Array<{
          index?: unknown;
          name?: unknown;
          amount?: unknown;
          unit?: unknown;
          stepNumber?: unknown;
        }>;
      }>(response.choices[0]?.message?.content);

      const items: EnrichedImportedRecipe['items'] = Array.isArray(parsed.items)
        ? parsed.items
            .filter(
              (item): item is Record<string, unknown> =>
                Boolean(item) &&
                typeof item === 'object' &&
                typeof item.name === 'string' &&
                item.name.trim().length > 0,
            )
            .map((item) => {
              const entry: EnrichedImportedRecipe['items'][number] = {
                name: (item.name as string).trim(),
                stepNumber:
                  typeof item.stepNumber === 'number' &&
                  Number.isInteger(item.stepNumber)
                    ? item.stepNumber
                    : null,
              };
              if (typeof item.index === 'number' && Number.isInteger(item.index)) {
                entry.index = item.index;
              }
              if (item.amount !== undefined) {
                entry.amount =
                  typeof item.amount === 'number' && Number.isFinite(item.amount)
                    ? item.amount
                    : null;
              }
              if (item.unit !== undefined) {
                entry.unit =
                  typeof item.unit === 'string' && item.unit.trim().length > 0
                    ? item.unit.trim()
                    : null;
              }
              return entry;
            })
        : [];

      return {
        title: typeof parsed.title === 'string' ? parsed.title : undefined,
        description:
          parsed.description === null || typeof parsed.description === 'string'
            ? parsed.description
            : undefined,
        items,
      };
    } catch (err) {
      this.handleOpenAiError(err, signal);
    }
  }

  async enrichRecipeIngredients(
    ingredients: Array<{ name: string; amount: number | null; unit: string | null }>,
    instructions: Array<{ stepNumber: number; text: string }>,
    signal?: AbortSignal,
  ): Promise<Array<{ name: string; normalizedName: string; stepNumber: number | null }>> {
    this.throwIfAborted(signal);
    const client = this.assertConfigured();

    try {
      const requestOptions = signal ? { signal } : undefined;
      const response = await client.chat.completions.create(
        {
          model: this.getModel(),
          response_format: { type: 'json_object' },
          temperature: 0.1,
          messages: [
            {
              role: 'system',
              content:
                'Ordne jeder Zutat die Grundzutat auf Deutsch (normalizedName, z. B. "tomate", "zwiebel", "ei") und die passende stepNumber aus den Zubereitungsschritten zu. Antworte mit JSON: {"items": [{"name": string, "normalizedName": string, "stepNumber": number|null}]}.',
            },
            {
              role: 'user',
              content: JSON.stringify({ ingredients, instructions }),
            },
          ],
        },
        requestOptions,
      );

      const parsed = this.extractJsonObject<{
        items?: Array<{ name: string; normalizedName: string; stepNumber: number | null }>;
      }>(response.choices[0]?.message?.content);

      return parsed.items ?? [];
    } catch (err) {
      this.handleOpenAiError(err, signal);
    }
  }

  async transcribeAudio(
    input: {
      filePath?: string;
      buffer?: Buffer;
      filename?: string;
      mimeType?: string;
    },
    signal?: AbortSignal,
  ): Promise<string> {
    this.throwIfAborted(signal);
    const client = this.assertConfigured();

    const makeFile = async () => {
      if (input.filePath) {
        return fs.createReadStream(input.filePath);
      }
      if (input.buffer) {
        return toFile(input.buffer, input.filename || 'audio.mp3', {
          type: input.mimeType || 'audio/mpeg',
        });
      }
      throw new BadRequestException('Keine Audiodatei für Transkription übergeben.');
    };

    const requestOptions = signal ? { signal } : undefined;
    const models = ['gpt-4o-mini-transcribe', 'whisper-1'] as const;

    for (let i = 0; i < models.length; i++) {
      const model = models[i];
      this.throwIfAborted(signal);
      try {
        const file = await makeFile();
        const result: any = await client.audio.transcriptions.create(
          {
            file,
            model,
          },
          requestOptions,
        );
        const text = typeof result === 'string' ? result : String(result?.text ?? '');
        return text.trim();
      } catch (err: unknown) {
        if (signal?.aborted || isAbortError(err)) {
          throw isAbortError(err) ? (err as Error) : createAbortError();
        }
        const status =
          typeof err === 'object' && err !== null && 'status' in err
            ? Number((err as { status?: unknown }).status)
            : undefined;
        // Auth errors must surface immediately as 503
        if (status === 401 || status === 403) {
          this.handleOpenAiError(err, signal);
        }
        const isLastModel = i === models.length - 1;
        if (!isLastModel && (status === 400 || status === 404 || status === 422 || status == null)) {
          this.logger.warn(
            `Transkription mit ${model} fehlgeschlagen, wechsle auf Fallback-Modell.`,
          );
          continue;
        }
        this.handleOpenAiError(err, signal);
      }
    }

    return '';
  }

  async getSubstitutes(
    ingredient: string,
    recipeTitle: string | undefined,
    dishContext: 'sweet' | 'savory',
  ): Promise<SubstituteSuggestion[]> {
    const client = this.assertConfigured();

    const contextLabel = dishContext === 'sweet' ? 'süßes Gericht' : 'herzhaftes Gericht';
    try {
      const response = await client.chat.completions.create({
        model: this.getModel(),
        response_format: { type: 'json_object' },
        temperature: 0.3,
        messages: [
          {
            role: 'system',
            content: [
              'Du bist ein alltagsnaher Küchenberater. Schlage 2 bis 3 praxisnahe Ersatzzutaten auf Deutsch vor, die exakt zum Gerichtskontext (süß vs. herzhaft) passen.',
              'WICHTIG für ratio: ratio muss kurz und kompakt sein (z. B. "1:1", "1:2", "60 g pro Ei", "0,5 TL pro TL", maximal ca. 25 Zeichen).',
              'Ausführliche Umrechnungs-, Misch- oder Anwendungshinweise gehören ausschließlich in hint, niemals in ratio.',
              'Antworte ausschließlich als JSON: {"substitutes": [{"name": string, "ratio": string, "hint": string}]}.',
            ].join(' '),
          },
          {
            role: 'user',
            content: `Zutat: "${ingredient}"\nGericht: "${recipeTitle || 'Allgemeines Rezept'}"\nKontext: ${contextLabel}`,
          },
        ],
      });

      const parsed = this.extractJsonObject<{ substitutes?: SubstituteSuggestion[] }>(
        response.choices[0]?.message?.content,
      );

      if (!parsed.substitutes || parsed.substitutes.length === 0) {
        this.logger.warn(`Leere Substitutes-Antwort für ${ingredient}`);
        return [];
      }
      return parsed.substitutes.slice(0, 3);
    } catch (err) {
      this.handleOpenAiError(err);
    }
  }
}
