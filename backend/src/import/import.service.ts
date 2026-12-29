import {
  BadRequestException,
  ConflictException,
  Injectable,
  Optional,
  UnprocessableEntityException,
} from '@nestjs/common';
import { SourceType, UnitSystem } from '@prisma/client';
import { AiService } from '../ai/ai.service';
import { selectFallbackRecipeImage } from '../common/recipe-fallback-image';
import { normalizeShoppingUnit } from '../common/shopping-aggregator';
import { convertRecipeUnits } from '../common/unit-converter';
import { isShortlinkUrl, resolveShortlinkUrl } from '../common/url-normalizer';
import { RecipesService } from '../recipes/recipes.service';
import { SettingsService } from '../settings/settings.service';
import {
  DEMO_SCREENSHOT_AUFLAUF,
  DEMO_SOCIAL_LEMON_PASTA,
  DEMO_US_PANCAKES,
  DemoRecipeTemplate,
} from './demo-recipes';
import { ImageStorageService } from './image-storage.service';
import { ScraperService } from './scraper.service';

export interface ImportPreviewResponse {
  title: string;
  description: string | null;
  sourceType: SourceType;
  sourceUrl: string | null;
  imageUrl: string | null;
  servings: number;
  prepTimeMinutes: number | null;
  cookTimeMinutes: number | null;
  ingredients: Array<{
    name: string;
    normalizedName: string;
    amount: number | null;
    unit: string | null;
    stepNumber: number | null;
    orderIndex: number;
  }>;
  instructions: Array<{
    stepNumber: number;
    text: string;
  }>;
  detectedUnitSystem: 'METRIC' | 'IMPERIAL';
  appliedUnitSystem: 'METRIC' | 'IMPERIAL';
  convertedFromOriginal: boolean;
}

const MAX_SCREENSHOT_FILES = 8;

@Injectable()
export class ImportService {
  constructor(
    private readonly settingsService: SettingsService,
    private readonly scraperService: ScraperService,
    private readonly aiService: AiService,
    private readonly recipesService: RecipesService,
    @Optional() private readonly imageStorageService?: ImageStorageService,
  ) {}

  async importFromUrl(
    rawUrl: string,
    requestedTargetSystem?: UnitSystem,
    signal?: AbortSignal,
  ): Promise<ImportPreviewResponse> {
    const url = rawUrl.trim();
    const lowerUrl = url.toLowerCase();

    if (
      !lowerUrl.startsWith('http://') &&
      !lowerUrl.startsWith('https://') &&
      !lowerUrl.startsWith('demo://')
    ) {
      throw new BadRequestException(
        'Ungültiges URL-Protokoll. Erlaubt sind http://, https:// oder demo://.',
      );
    }

    // Ticket 16: Frühe Duplikat-Prüfung VOR Demo-/Scrape-/KI-Aufrufen
    const duplicate = await this.recipesService.findDuplicateBySourceUrl(url);
    if (duplicate) {
      throw new ConflictException({
        statusCode: 409,
        message: `Dieses Rezept („${duplicate.title}“) ist bereits in deiner Sammlung.`,
        existingRecipeId: duplicate.id,
        existingRecipeTitle: duplicate.title,
      });
    }

    const targetSystem = await this.resolveTargetUnitSystem(requestedTargetSystem);

    // Demo-Vorlagen (zuverlässiges Test-Sicherheitsnetz)
    if (
      lowerUrl === 'demo://us-pancakes' ||
      lowerUrl === 'https://demo.rezeptbuch.local/american-chocolate-chip-pancakes'
    ) {
      return this.formatTemplatePreview(DEMO_US_PANCAKES, targetSystem);
    }

    if (
      lowerUrl === 'demo://social-lemon-pasta' ||
      lowerUrl === 'https://demo.rezeptbuch.local/one-pot-zitronen-pasta'
    ) {
      return this.formatTemplatePreview(DEMO_SOCIAL_LEMON_PASTA, targetSystem);
    }

    // S12: Kurzlink-Auflösung + Duplikat-Check auf kanonischer Ziel-URL
    let effectiveUrl = url;
    if (isShortlinkUrl(url)) {
      const resolvedUrl = await resolveShortlinkUrl(url, signal);
      if (resolvedUrl && resolvedUrl !== url) {
        effectiveUrl = resolvedUrl;
        const resolvedDuplicate =
          await this.recipesService.findDuplicateBySourceUrl(effectiveUrl);
        if (resolvedDuplicate) {
          throw new ConflictException({
            statusCode: 409,
            message: `Dieses Rezept („${resolvedDuplicate.title}“) ist bereits in deiner Sammlung.`,
            existingRecipeId: resolvedDuplicate.id,
            existingRecipeTitle: resolvedDuplicate.title,
          });
        }
      }
    }

    // Live-URL-Extraktion (niemals stillschweigend mocken!)
    const existingIngredients = await this.loadExistingIngredients();
    const scraped =
      existingIngredients.length > 0
        ? await this.scraperService.scrapeFromUrl(effectiveUrl, signal, {
            existingIngredients,
          })
        : await this.scraperService.scrapeFromUrl(effectiveUrl, signal);
    const converted = convertRecipeUnits(
      scraped.ingredients,
      scraped.instructions,
      targetSystem,
    );

    // Ticket 14 & 15: Finale Vollständigkeitsprüfung vor Rückgabe
    if (converted.ingredients.length < 1 || converted.instructions.length < 1) {
      throw new UnprocessableEntityException(
        'Auf dieser Seite wurde kein vollständiges Rezept gefunden. Handelt es sich um eine Übersichtsseite? Öffne bitte das konkrete Einzelrezept oder nutze den Screenshot-Import.',
      );
    }

    let persistedImageUrl: string | null = scraped.imageUrl;
    if (this.imageStorageService && scraped.imageUrl && scraped.imageUrl.trim()) {
      const shouldForcePersist =
        scraped.sourceType === SourceType.WEB &&
        Boolean(scraped.usedApifyFallback || scraped.forcePersistImage);

      persistedImageUrl = shouldForcePersist
        ? await this.imageStorageService.persistImageIfNeeded(
            scraped.imageUrl,
            scraped.sourceType,
            signal,
            {
              forcePersist: true,
              refererUrl: scraped.sourceUrl || effectiveUrl,
            },
          )
        : await this.imageStorageService.persistImageIfNeeded(
            scraped.imageUrl,
            scraped.sourceType,
            signal,
          );
    }

    const imageUrl =
      persistedImageUrl && persistedImageUrl.trim()
        ? persistedImageUrl
        : selectFallbackRecipeImage({
            title: scraped.title,
            description: scraped.description,
            ingredients: converted.ingredients,
          });

    return {
      title: scraped.title,
      description: scraped.description,
      sourceType: scraped.sourceType,
      sourceUrl: scraped.sourceUrl,
      imageUrl,
      servings: scraped.servings,
      prepTimeMinutes: scraped.prepTimeMinutes,
      cookTimeMinutes: scraped.cookTimeMinutes,
      ingredients: converted.ingredients.map((ing, idx) => ({
        name: ing.name,
        normalizedName: ing.normalizedName,
        amount: ing.amount,
        unit: normalizeShoppingUnit(ing.unit),
        stepNumber: ing.stepNumber ?? null,
        orderIndex: ing.orderIndex ?? idx,
      })),
      instructions: converted.instructions,
      detectedUnitSystem: converted.detectedUnitSystem,
      appliedUnitSystem: converted.appliedUnitSystem,
      convertedFromOriginal: converted.convertedFromOriginal,
    };
  }

  async importFromScreenshot(
    filesInput: Express.Multer.File | Express.Multer.File[] | undefined,
    demoKey?: string,
    requestedTargetSystem?: UnitSystem,
    signal?: AbortSignal,
  ): Promise<ImportPreviewResponse> {
    const files = Array.isArray(filesInput)
      ? filesInput.filter((f): f is Express.Multer.File => Boolean(f))
      : filesInput
        ? [filesInput]
        : [];

    const targetSystem = await this.resolveTargetUnitSystem(requestedTargetSystem);

    if (demoKey?.trim() === 'screenshot-auflauf') {
      return this.formatTemplatePreview(DEMO_SCREENSHOT_AUFLAUF, targetSystem);
    }

    if (demoKey && files.length === 0) {
      throw new BadRequestException(`Unbekannter demoKey: "${demoKey}".`);
    }

    if (files.length === 0) {
      throw new BadRequestException(
        'Bitte mindestens ein Screenshot-Bild (PNG/JPG/WEBP) hochladen oder demoKey "screenshot-auflauf" angeben.',
      );
    }

    if (files.length > MAX_SCREENSHOT_FILES) {
      throw new BadRequestException(
        `Maximal ${MAX_SCREENSHOT_FILES} Screenshots gleichzeitig möglich.`,
      );
    }

    for (const file of files) {
      if (!file.mimetype || !file.mimetype.startsWith('image/')) {
        throw new BadRequestException(
          'Nur Bilddateien (PNG, JPG, WEBP) werden für den Screenshot-Import unterstützt.',
        );
      }
    }

    // Echte OpenAI Vision-Extraktion (1..8 Bilder -> ein Rezept; wirft 503 wenn OPENAI_API_KEY fehlt)
    const existingIngredients = await this.loadExistingIngredients();
    const parsed = await this.aiService.parseRecipeFromImages(
      files.map((file) => ({
        buffer: file.buffer,
        mimeType: file.mimetype,
      })),
      existingIngredients.length > 0
        ? { signal, existingIngredients }
        : { signal },
    );

    const raw = this.scraperService.mapAiShapeToScraped(
      parsed,
      SourceType.SCREENSHOT,
      '',
      null,
    );
    const converted = convertRecipeUnits(
      raw.ingredients,
      raw.instructions,
      targetSystem,
    );

    if (converted.ingredients.length < 1 || converted.instructions.length < 1) {
      throw new UnprocessableEntityException(
        'Auf den Screenshots konnte kein vollständiges Rezept erkannt werden. Bitte prüfe, ob Zutaten und Zubereitungsschritte erkennbar sind.',
      );
    }

    const imageUrl =
      raw.imageUrl && raw.imageUrl.trim()
        ? raw.imageUrl
        : selectFallbackRecipeImage({
            title: raw.title,
            description: raw.description,
            ingredients: converted.ingredients,
          });

    return {
      title: raw.title,
      description: raw.description,
      sourceType: SourceType.SCREENSHOT,
      sourceUrl: null,
      imageUrl,
      servings: raw.servings,
      prepTimeMinutes: raw.prepTimeMinutes,
      cookTimeMinutes: raw.cookTimeMinutes,
      ingredients: converted.ingredients.map((ing, idx) => ({
        name: ing.name,
        normalizedName: ing.normalizedName,
        amount: ing.amount,
        unit: normalizeShoppingUnit(ing.unit),
        stepNumber: ing.stepNumber ?? null,
        orderIndex: ing.orderIndex ?? idx,
      })),
      instructions: converted.instructions,
      detectedUnitSystem: converted.detectedUnitSystem,
      appliedUnitSystem: converted.appliedUnitSystem,
      convertedFromOriginal: converted.convertedFromOriginal,
    };
  }

  private async loadExistingIngredients(): Promise<string[]> {
    if (typeof this.recipesService?.getDistinctIngredientNames !== 'function') {
      return [];
    }
    try {
      const names = await this.recipesService.getDistinctIngredientNames(250);
      return Array.isArray(names) ? names : [];
    } catch {
      return [];
    }
  }

  private async resolveTargetUnitSystem(
    requested?: UnitSystem,
  ): Promise<'METRIC' | 'IMPERIAL'> {
    if (requested === UnitSystem.METRIC || requested === UnitSystem.IMPERIAL) {
      return requested;
    }
    const settings = await this.settingsService.getSettings();
    return settings.unitSystem;
  }

  private formatTemplatePreview(
    template: DemoRecipeTemplate,
    targetSystem: 'METRIC' | 'IMPERIAL',
  ): ImportPreviewResponse {
    const converted = convertRecipeUnits(
      template.ingredients,
      template.instructions,
      targetSystem,
    );

    const imageUrl =
      template.imageUrl && template.imageUrl.trim()
        ? template.imageUrl
        : selectFallbackRecipeImage({
            title: template.title,
            description: template.description,
            ingredients: converted.ingredients,
          });

    return {
      title: template.title,
      description: template.description,
      sourceType: template.sourceType,
      sourceUrl: template.sourceUrl,
      imageUrl,
      servings: template.servings,
      prepTimeMinutes: template.prepTimeMinutes,
      cookTimeMinutes: template.cookTimeMinutes,
      ingredients: converted.ingredients.map((ing, idx) => ({
        name: ing.name,
        normalizedName: ing.normalizedName,
        amount: ing.amount,
        unit: normalizeShoppingUnit(ing.unit),
        stepNumber: ing.stepNumber ?? null,
        orderIndex: ing.orderIndex ?? idx,
      })),
      instructions: converted.instructions,
      detectedUnitSystem: converted.detectedUnitSystem,
      appliedUnitSystem: converted.appliedUnitSystem,
      convertedFromOriginal: converted.convertedFromOriginal,
    };
  }
}
