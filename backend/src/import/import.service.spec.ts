import {
  BadRequestException,
  ConflictException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { SourceType, UnitSystem } from '@prisma/client';
import { AiService } from '../ai/ai.service';
import * as urlNormalizer from '../common/url-normalizer';
import { RecipesService } from '../recipes/recipes.service';
import { SettingsService } from '../settings/settings.service';
import { ImageStorageService } from './image-storage.service';
import { ImportService } from './import.service';
import { ScraperService } from './scraper.service';

describe('ImportService (Tickets 03, 14, 15, 16)', () => {
  let service: ImportService;
  let settingsMock: { getSettings: jest.Mock };
  let scraperMock: {
    scrapeFromUrl: jest.Mock;
    mapAiShapeToScraped: jest.Mock;
  };
  let aiMock: { parseRecipeFromImages: jest.Mock };
  let recipesMock: { findDuplicateBySourceUrl: jest.Mock };

  beforeEach(() => {
    settingsMock = {
      getSettings: jest.fn().mockResolvedValue({ unitSystem: UnitSystem.METRIC }),
    };
    scraperMock = {
      scrapeFromUrl: jest.fn(),
      mapAiShapeToScraped: jest.fn(),
    };
    aiMock = {
      parseRecipeFromImages: jest.fn(),
    };
    recipesMock = {
      findDuplicateBySourceUrl: jest.fn().mockResolvedValue(null),
    };

    service = new ImportService(
      settingsMock as unknown as SettingsService,
      scraperMock as unknown as ScraperService,
      aiMock as unknown as AiService,
      recipesMock as unknown as RecipesService,
    );
  });

  describe('duplicate URL detection (Ticket 16)', () => {
    it('throws 409 Conflict with existingRecipeId & existingRecipeTitle BEFORE scraping or AI calls', async () => {
      recipesMock.findDuplicateBySourceUrl.mockResolvedValueOnce({
        id: 7,
        title: 'Lasagne',
      });

      let caught: any;
      try {
        await service.importFromUrl(
          'https://www.chefkoch.de/rezepte/123/Lasagne.html?utm_source=share',
        );
      } catch (err) {
        caught = err;
      }

      expect(caught).toBeInstanceOf(ConflictException);
      expect(caught.getResponse()).toEqual({
        statusCode: 409,
        message: 'Dieses Rezept („Lasagne“) ist bereits in deiner Sammlung.',
        existingRecipeId: 7,
        existingRecipeTitle: 'Lasagne',
      });
      expect(scraperMock.scrapeFromUrl).not.toHaveBeenCalled();
      expect(settingsMock.getSettings).not.toHaveBeenCalled();
    });

    it('checks duplicates even for demo URLs when already saved', async () => {
      recipesMock.findDuplicateBySourceUrl.mockResolvedValueOnce({
        id: 9,
        title: 'American Chocolate Chip Pancakes',
      });

      await expect(service.importFromUrl('demo://us-pancakes')).rejects.toBeInstanceOf(
        ConflictException,
      );
    });
  });

  describe('completeness gate (Tickets 14 & 15)', () => {
    it('throws 422 when scraped URL recipe has 0 ingredients or 0 instructions', async () => {
      scraperMock.scrapeFromUrl.mockResolvedValueOnce({
        title: 'Übersichtsseite',
        description: null,
        sourceType: SourceType.WEB,
        sourceUrl: 'https://example.com/listicle',
        imageUrl: null,
        servings: 2,
        prepTimeMinutes: null,
        cookTimeMinutes: null,
        ingredients: [],
        instructions: [{ stepNumber: 1, text: 'Irgendwas' }],
      });

      await expect(
        service.importFromUrl('https://example.com/listicle'),
      ).rejects.toBeInstanceOf(UnprocessableEntityException);
    });
  });

  describe('multi-screenshot import (Ticket 03)', () => {
    const makeFile = (name: string, mimetype = 'image/png') =>
      ({
        originalname: name,
        mimetype,
        buffer: Buffer.from(`bytes-${name}`),
      }) as Express.Multer.File;

    it('accepts multiple files (1..8), calls parseRecipeFromImages, and returns single preview', async () => {
      const parsedShape = {
        isRecipe: true,
        title: 'Ofengemüse',
        description: 'Buntes Gemüse vom Blech.',
        servings: 2,
        prepTimeMinutes: 10,
        cookTimeMinutes: 25,
        ingredients: [
          { name: 'Paprika', amount: 2, unit: 'Stk.', stepNumber: 1 },
        ],
        instructions: [{ stepNumber: 1, text: 'Gemüse im Ofen rösten.' }],
      };
      aiMock.parseRecipeFromImages.mockResolvedValueOnce(parsedShape);
      scraperMock.mapAiShapeToScraped.mockReturnValueOnce({
        title: 'Ofengemüse',
        description: 'Buntes Gemüse vom Blech.',
        sourceType: SourceType.SCREENSHOT,
        sourceUrl: '',
        imageUrl: null,
        servings: 2,
        prepTimeMinutes: 10,
        cookTimeMinutes: 25,
        ingredients: [
          {
            name: 'Paprika',
            normalizedName: 'paprika',
            amount: 2,
            unit: 'Stk.',
            stepNumber: 1,
            orderIndex: 0,
          },
        ],
        instructions: [{ stepNumber: 1, text: 'Gemüse im Ofen rösten.' }],
      });

      const res = await service.importFromScreenshot([
        makeFile('part1.png', 'image/png'),
        makeFile('part2.jpg', 'image/jpeg'),
      ]);

      expect(aiMock.parseRecipeFromImages).toHaveBeenCalledWith(
        [
          { buffer: Buffer.from('bytes-part1.png'), mimeType: 'image/png' },
          { buffer: Buffer.from('bytes-part2.jpg'), mimeType: 'image/jpeg' },
        ],
        { signal: undefined },
      );
      expect(res.title).toBe('Ofengemüse');
      expect(res.sourceType).toBe(SourceType.SCREENSHOT);
      expect(res.sourceUrl).toBeNull();
    });

    it('rejects > 8 files or non-image mimetypes with 400', async () => {
      const tooMany = Array.from({ length: 9 }, (_, i) => makeFile(`f${i}.png`));
      await expect(service.importFromScreenshot(tooMany)).rejects.toBeInstanceOf(
        BadRequestException,
      );

      await expect(
        service.importFromScreenshot([makeFile('doc.pdf', 'application/pdf')]),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('shortlink resolution, duplicate 409 & persistent images (S12, S15)', () => {
    it('resolves shortlink, throws 409 if resolved canonical URL is already saved, and passes effectiveUrl to scraper otherwise', async () => {
      const resolveSpy = jest
        .spyOn(urlNormalizer, 'resolveShortlinkUrl')
        .mockResolvedValue('https://www.tiktok.com/@chef/video/7532985862854921477');

      // Case 1: duplicate found on resolved URL -> 409 Conflict
      recipesMock.findDuplicateBySourceUrl
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: 42, title: 'Garlic Butter Spaghetti' });

      await expect(
        service.importFromUrl('https://vm.tiktok.com/ZGdVY4qcA/'),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(scraperMock.scrapeFromUrl).not.toHaveBeenCalled();

      // Case 2: not a duplicate -> passes resolved canonical URL to scraper & persists image
      recipesMock.findDuplicateBySourceUrl.mockResolvedValue(null);
      const imageStorageMock = {
        persistImageIfNeeded: jest
          .fn()
          .mockResolvedValue('/api/uploads/social-0123456789abcdef.jpg'),
      };
      const serviceWithStorage = new ImportService(
        settingsMock as unknown as SettingsService,
        scraperMock as unknown as ScraperService,
        aiMock as unknown as AiService,
        recipesMock as unknown as RecipesService,
        imageStorageMock as unknown as ImageStorageService,
      );

      scraperMock.scrapeFromUrl.mockResolvedValueOnce({
        title: 'Waffeln',
        description: 'Knusprige Waffeln.',
        sourceType: SourceType.SOCIAL,
        sourceUrl: 'https://www.tiktok.com/@chef/video/7532985862854921477',
        imageUrl: 'https://p16-sign-va.tiktokcdn.com/thumb.jpg?x-expires=999999',
        servings: 4,
        prepTimeMinutes: 10,
        cookTimeMinutes: 15,
        ingredients: [
          {
            name: 'Mehl',
            normalizedName: 'mehl',
            amount: 250,
            unit: 'g',
            stepNumber: 1,
            orderIndex: 0,
          },
        ],
        instructions: [{ stepNumber: 1, text: 'Teig backen.' }],
      });

      const res = await serviceWithStorage.importFromUrl(
        'https://vm.tiktok.com/ZGdVY4qcA/',
      );
      expect(scraperMock.scrapeFromUrl).toHaveBeenCalledWith(
        'https://www.tiktok.com/@chef/video/7532985862854921477',
        undefined,
      );
      expect(imageStorageMock.persistImageIfNeeded).toHaveBeenCalledWith(
        'https://p16-sign-va.tiktokcdn.com/thumb.jpg?x-expires=999999',
        SourceType.SOCIAL,
        undefined,
      );
      expect(res.imageUrl).toBe('/api/uploads/social-0123456789abcdef.jpg');
      expect(res.sourceUrl).toBe(
        'https://www.tiktok.com/@chef/video/7532985862854921477',
      );
      resolveSpy.mockRestore();
    });
  });

  describe('fallback images & forcePersist web image wiring (Tickets 03 & 04)', () => {
    const makeFile = (name: string, mimetype = 'image/png') =>
      ({
        originalname: name,
        mimetype,
        buffer: Buffer.from(`bytes-${name}`),
      }) as Express.Multer.File;

    it('assigns matching category fallback image in importFromScreenshot when Vision-AI returns imageUrl: null', async () => {
      aiMock.parseRecipeFromImages.mockResolvedValueOnce({
        isRecipe: true,
        title: 'Cremige Kürbissuppe',
        description: 'Wärmende Herbstsuppe.',
        servings: 4,
        prepTimeMinutes: 15,
        cookTimeMinutes: 25,
        ingredients: [
          { name: 'Hokkaido-Kürbis', amount: 800, unit: 'g', stepNumber: 1 },
        ],
        instructions: [{ stepNumber: 1, text: 'Kürbis weich kochen und pürieren.' }],
      });
      scraperMock.mapAiShapeToScraped.mockReturnValueOnce({
        title: 'Cremige Kürbissuppe',
        description: 'Wärmende Herbstsuppe.',
        sourceType: SourceType.SCREENSHOT,
        sourceUrl: '',
        imageUrl: null,
        servings: 4,
        prepTimeMinutes: 15,
        cookTimeMinutes: 25,
        ingredients: [
          {
            name: 'Hokkaido-Kürbis',
            normalizedName: 'hokkaido-kuerbis',
            amount: 800,
            unit: 'g',
            stepNumber: 1,
            orderIndex: 0,
          },
        ],
        instructions: [{ stepNumber: 1, text: 'Kürbis weich kochen und pürieren.' }],
      });

      const res = await service.importFromScreenshot([makeFile('suppe.png')]);

      expect(res.imageUrl).toBe('/images/fallbacks/suppe.png');
    });

    it('keeps demo screenshot image for demoKey "screenshot-auflauf"', async () => {
      const res = await service.importFromScreenshot(undefined, 'screenshot-auflauf');
      expect(res.imageUrl).toBe('/images/demo-screenshot-rezept.png');
    });

    it('assigns matching category fallback image in importFromUrl when scraped.imageUrl is null', async () => {
      const imageStorageMock = {
        persistImageIfNeeded: jest.fn(),
      };
      const serviceWithStorage = new ImportService(
        settingsMock as unknown as SettingsService,
        scraperMock as unknown as ScraperService,
        aiMock as unknown as AiService,
        recipesMock as unknown as RecipesService,
        imageStorageMock as unknown as ImageStorageService,
      );

      scraperMock.scrapeFromUrl.mockResolvedValueOnce({
        title: 'Kartoffel-Brokkoli-Auflauf',
        description: 'Herzhaft überbacken.',
        sourceType: SourceType.WEB,
        sourceUrl: 'https://example.com/auflauf',
        imageUrl: null,
        servings: 3,
        prepTimeMinutes: 15,
        cookTimeMinutes: 25,
        ingredients: [
          {
            name: 'Kartoffeln',
            normalizedName: 'kartoffel',
            amount: 500,
            unit: 'g',
            stepNumber: 1,
            orderIndex: 0,
          },
        ],
        instructions: [{ stepNumber: 1, text: 'Im Ofen überbacken.' }],
      });

      const res = await serviceWithStorage.importFromUrl('https://example.com/auflauf');

      expect(imageStorageMock.persistImageIfNeeded).not.toHaveBeenCalled();
      expect(res.imageUrl).toBe('/images/fallbacks/ofen.png');
    });

    it('preserves existing real imageUrl in importFromUrl and calls persistImageIfNeeded with 3 args for regular WEB without forcePersist flags', async () => {
      const imageStorageMock = {
        persistImageIfNeeded: jest
          .fn()
          .mockResolvedValue('https://example.com/images/real-pasta.jpg'),
      };
      const serviceWithStorage = new ImportService(
        settingsMock as unknown as SettingsService,
        scraperMock as unknown as ScraperService,
        aiMock as unknown as AiService,
        recipesMock as unknown as RecipesService,
        imageStorageMock as unknown as ImageStorageService,
      );

      scraperMock.scrapeFromUrl.mockResolvedValueOnce({
        title: 'Spaghetti Napoli',
        description: 'Klassische Pasta.',
        sourceType: SourceType.WEB,
        sourceUrl: 'https://example.com/pasta',
        imageUrl: 'https://example.com/images/real-pasta.jpg',
        servings: 2,
        prepTimeMinutes: 10,
        cookTimeMinutes: 15,
        ingredients: [
          {
            name: 'Spaghetti',
            normalizedName: 'spaghetti',
            amount: 250,
            unit: 'g',
            stepNumber: 1,
            orderIndex: 0,
          },
        ],
        instructions: [{ stepNumber: 1, text: 'Nudeln kochen.' }],
      });

      const res = await serviceWithStorage.importFromUrl('https://example.com/pasta');

      expect(imageStorageMock.persistImageIfNeeded).toHaveBeenCalledTimes(1);
      expect(imageStorageMock.persistImageIfNeeded).toHaveBeenCalledWith(
        'https://example.com/images/real-pasta.jpg',
        SourceType.WEB,
        undefined,
      );
      expect(res.imageUrl).toBe('https://example.com/images/real-pasta.jpg');
    });

    it('passes { forcePersist: true, refererUrl } as 4th arg for WEB when usedApifyFallback or forcePersistImage is true', async () => {
      const imageStorageMock = {
        persistImageIfNeeded: jest
          .fn()
          .mockResolvedValueOnce('/api/uploads/web-rewe123.jpg')
          .mockResolvedValueOnce('/api/uploads/web-netto456.jpg'),
      };
      const serviceWithStorage = new ImportService(
        settingsMock as unknown as SettingsService,
        scraperMock as unknown as ScraperService,
        aiMock as unknown as AiService,
        recipesMock as unknown as RecipesService,
        imageStorageMock as unknown as ImageStorageService,
      );

      scraperMock.scrapeFromUrl.mockResolvedValueOnce({
        title: 'Weihnachtsente klassisch',
        description: 'Festlicher Braten.',
        sourceType: SourceType.WEB,
        sourceUrl: 'https://www.rewe.de/rezepte/weihnachtsente-klassisch/',
        imageUrl: 'https://img.rewe-static.de/ente.jpg',
        servings: 4,
        prepTimeMinutes: 30,
        cookTimeMinutes: 120,
        ingredients: [
          {
            name: 'Ente',
            normalizedName: 'ente',
            amount: 1,
            unit: 'Stk.',
            stepNumber: 1,
            orderIndex: 0,
          },
        ],
        instructions: [{ stepNumber: 1, text: 'Ente im Ofen braten.' }],
        usedApifyFallback: true,
      });

      const resRewe = await serviceWithStorage.importFromUrl(
        'https://www.rewe.de/rezepte/weihnachtsente-klassisch/',
      );
      expect(imageStorageMock.persistImageIfNeeded).toHaveBeenNthCalledWith(
        1,
        'https://img.rewe-static.de/ente.jpg',
        SourceType.WEB,
        undefined,
        {
          forcePersist: true,
          refererUrl: 'https://www.rewe.de/rezepte/weihnachtsente-klassisch/',
        },
      );
      expect(resRewe.imageUrl).toBe('/api/uploads/web-rewe123.jpg');

      scraperMock.scrapeFromUrl.mockResolvedValueOnce({
        title: 'Burrata-Tannenbaum',
        description: 'Festlicher Salat.',
        sourceType: SourceType.WEB,
        sourceUrl: 'https://www.netto-online.de/rezeptwelt/burrata-tannenbaum.chtm',
        imageUrl: 'https://www.netto-online.de/media/burrata.jpg',
        servings: 4,
        prepTimeMinutes: 15,
        cookTimeMinutes: null,
        ingredients: [
          {
            name: 'Burrata',
            normalizedName: 'burrata',
            amount: 2,
            unit: 'Stk.',
            stepNumber: 1,
            orderIndex: 0,
          },
        ],
        instructions: [{ stepNumber: 1, text: 'Burrata anrichten.' }],
        forcePersistImage: true,
      });

      const resNetto = await serviceWithStorage.importFromUrl(
        'https://www.netto-online.de/rezeptwelt/burrata-tannenbaum.chtm',
      );
      expect(imageStorageMock.persistImageIfNeeded).toHaveBeenNthCalledWith(
        2,
        'https://www.netto-online.de/media/burrata.jpg',
        SourceType.WEB,
        undefined,
        {
          forcePersist: true,
          refererUrl: 'https://www.netto-online.de/rezeptwelt/burrata-tannenbaum.chtm',
        },
      );
      expect(resNetto.imageUrl).toBe('/api/uploads/web-netto456.jpg');
    });
  });
});
