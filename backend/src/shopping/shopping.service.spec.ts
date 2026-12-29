import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { ShoppingController } from './shopping.controller';
import {
  MANUAL_CONTRIBUTION_TITLE,
  ShoppingService,
} from './shopping.service';

function extractJsonLd(html: string): Record<string, any> {
  const match = html.match(
    /<script type="application\/ld\+json">([\s\S]*?)<\/script>/,
  );
  if (!match) {
    throw new Error('JSON-LD script tag not found in HTML');
  }
  return JSON.parse(match[1]);
}

describe('ShoppingService & ShoppingController — Bring! Export (Ticket 06)', () => {
  let service: ShoppingService;
  let controller: ShoppingController;
  let prismaMock: {
    shoppingItem: { findMany: jest.Mock };
    recipe: { findMany: jest.Mock };
  };

  beforeEach(() => {
    prismaMock = {
      shoppingItem: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      recipe: {
        findMany: jest.fn().mockResolvedValue([]),
      },
    };

    service = new ShoppingService(prismaMock as unknown as PrismaService);
    controller = new ShoppingController(service);
  });

  it('builds complete Schema.org Recipe JSON-LD with proxy origin and open items only', async () => {
    prismaMock.shoppingItem.findMany.mockResolvedValueOnce([
      {
        id: 1,
        name: 'Weizenmehl',
        normalizedName: 'mehl',
        amount: 250,
        unit: 'g',
        note: 'Benötigt: 250 g',
        noteIsCustom: false,
        checked: false,
        checkedAt: null,
        sourceRecipeTitles: ['Fluffige Pfannkuchen'],
        sourceContributions: [
          {
            recipeId: 2,
            recipeTitle: 'Fluffige Pfannkuchen',
            imageUrl: '/images/pfannkuchen.png',
            amount: 250,
            unit: 'g',
          },
        ],
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: 2,
        name: 'Eier',
        normalizedName: 'ei',
        amount: 3,
        unit: null,
        note: 'Benötigt: 3',
        noteIsCustom: false,
        checked: false,
        checkedAt: null,
        sourceRecipeTitles: ['Fluffige Pfannkuchen'],
        sourceContributions: [
          {
            recipeId: 2,
            recipeTitle: 'Fluffige Pfannkuchen',
            imageUrl: '/images/pfannkuchen.png',
            amount: 3,
            unit: null,
          },
        ],
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: 3,
        name: 'Milch',
        normalizedName: 'milch',
        amount: null,
        unit: null,
        note: null,
        noteIsCustom: false,
        checked: false,
        checkedAt: null,
        sourceRecipeTitles: [],
        sourceContributions: [
          {
            recipeId: null,
            recipeTitle: MANUAL_CONTRIBUTION_TITLE,
            imageUrl: null,
            amount: null,
            unit: null,
          },
        ],
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    const html = await controller.bringExport({
      headers: {
        'x-forwarded-proto': 'https, http',
        'x-forwarded-host': 'rezeptbuch.example.com, internal-proxy',
        host: 'backend:3000',
      },
      protocol: 'http',
    } as unknown as Request);

    expect(prismaMock.shoppingItem.findMany).toHaveBeenCalledWith({
      where: { checked: false },
      orderBy: [{ id: 'asc' }],
    });

    const jsonLd = extractJsonLd(html);
    expect(jsonLd).toEqual({
      '@context': 'https://schema.org',
      '@type': 'Recipe',
      name: 'Fluffige Pfannkuchen',
      author: {
        '@type': 'Organization',
        name: 'Rezeptbuch',
      },
      image: 'https://rezeptbuch.example.com/images/pfannkuchen.png',
      recipeYield: '1',
      recipeIngredient: ['250 g Weizenmehl', '3 Eier', 'Milch'],
      recipeInstructions: [
        {
          '@type': 'HowToStep',
          text: 'Zutaten laut Einkaufsliste einkaufen.',
        },
      ],
    });

    expect(html).toContain('<li>250 g Weizenmehl</li>');
    expect(html).toContain('<li>3 Eier</li>');
    expect(html).toContain('<li>Milch</li>');
  });

  it('uses default title and icon fallback when multiple recipes are in the open list', async () => {
    prismaMock.shoppingItem.findMany.mockResolvedValueOnce([
      {
        id: 1,
        name: 'Tomaten',
        normalizedName: 'tomate',
        amount: 400,
        unit: 'g',
        checked: false,
        sourceRecipeTitles: ['Tomaten-Pasta'],
        sourceContributions: [
          {
            recipeId: 1,
            recipeTitle: 'Tomaten-Pasta',
            imageUrl: '/images/tomaten-pasta.png',
            amount: 400,
            unit: 'g',
          },
        ],
      },
      {
        id: 2,
        name: 'Rote Linsen',
        normalizedName: 'rote linse',
        amount: 200,
        unit: 'g',
        checked: false,
        sourceRecipeTitles: ['Rotes Linsencurry'],
        sourceContributions: [
          {
            recipeId: 3,
            recipeTitle: 'Rotes Linsencurry',
            imageUrl: '/images/linsencurry.png',
            amount: 200,
            unit: 'g',
          },
        ],
      },
    ]);

    const html = await service.buildBringExportHtml({
      headers: {
        host: 'shop.example.org',
      },
      protocol: 'http',
    });

    const jsonLd = extractJsonLd(html);
    expect(jsonLd.name).toBe('Rezeptbuch Einkaufsliste');
    expect(jsonLd.image).toBe('http://shop.example.org/icons/icon-512.png');
    expect(jsonLd.author).toEqual({
      '@type': 'Organization',
      name: 'Rezeptbuch',
    });
    expect(jsonLd.recipeYield).toBe('1');
    expect(jsonLd.recipeIngredient).toEqual([
      '400 g Tomaten',
      '200 g Rote Linsen',
    ]);
    expect(jsonLd.recipeInstructions).toEqual([
      {
        '@type': 'HowToStep',
        text: 'Zutaten laut Einkaufsliste einkaufen.',
      },
    ]);
  });

  it('falls back to default origin and icon when request or single recipe image URL is missing/invalid', async () => {
    prismaMock.shoppingItem.findMany.mockResolvedValueOnce([
      {
        id: 10,
        name: 'Salz <script>alert(1)</script>',
        normalizedName: 'salz',
        amount: null,
        unit: null,
        checked: false,
        sourceRecipeTitles: ['Suppe & <Test>'],
        sourceContributions: [
          {
            recipeId: 10,
            recipeTitle: 'Suppe & <Test>',
            imageUrl: 'http://[invalid-url',
            amount: null,
            unit: null,
          },
        ],
      },
    ]);

    const html = await service.buildBringExportHtml();

    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('\\u003cscript>alert(1)\\u003c/script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('<title>Suppe &amp; &lt;Test&gt;</title>');

    const jsonLd = extractJsonLd(html);
    expect(jsonLd.name).toBe('Suppe & <Test>');
    expect(jsonLd.image).toBe('https://localhost:8080/icons/icon-512.png');
    expect(jsonLd.recipeIngredient).toEqual(['Salz <script>alert(1)</script>']);
  });

  it('renders empty-list placeholder HTML and empty recipeIngredient array when no open items exist', async () => {
    prismaMock.shoppingItem.findMany.mockResolvedValueOnce([]);

    const html = await service.buildBringExportHtml({
      headers: {
        'x-forwarded-proto': 'https',
        host: 'meinkochbuch.de',
      },
    });

    const jsonLd = extractJsonLd(html);
    expect(jsonLd.name).toBe('Rezeptbuch Einkaufsliste');
    expect(jsonLd.image).toBe('https://meinkochbuch.de/icons/icon-512.png');
    expect(jsonLd.recipeIngredient).toEqual([]);
    expect(html).toContain('<li>Keine offenen Artikel</li>');
  });
});
