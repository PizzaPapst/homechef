import * as fs from 'fs';
import * as path from 'path';
import * as vm from 'vm';
import * as ts from 'typescript';
import { RecipesService } from './recipes.service';
import { PrismaService } from '../prisma/prisma.service';
import { SEED_RECIPES } from '../prisma/seed-data';

function loadFrontendPantryMatcher(): {
  recipeMatchesIngredientTerm: (recipe: any, term: string) => boolean;
} {
  const filePath = path.resolve(
    __dirname,
    '../../../frontend/src/utils/pantryMatcher.js',
  );
  const source = fs.readFileSync(filePath, 'utf8');
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;

  const mod: { exports: Record<string, any> } = { exports: {} };
  const sandbox = { module: mod, exports: mod.exports };
  vm.runInNewContext(transpiled, sandbox, { filename: filePath });
  return mod.exports as {
    recipeMatchesIngredientTerm: (recipe: any, term: string) => boolean;
  };
}

describe('RecipesService (Tickets 11 & 16)', () => {
  const sampleRecipes = [
    {
      id: 1,
      title: 'Lasagne',
      description: 'Originalklassiker, einfach zubereitet seit 2007.',
      sourceUrl: 'https://www.chefkoch.de/rezepte/123/Lasagne.html',
      ingredients: [
        { name: 'Hackfleisch, gemischtes', normalizedName: 'hackfleisch' },
        { name: 'Rotwein', normalizedName: 'rotwein' },
        { name: 'Weizenmehl', normalizedName: 'mehl' },
        { name: 'stückige Tomaten', normalizedName: 'gehackte tomate' },
        { name: 'Olivenöl', normalizedName: 'olivenoel' },
      ],
      instructions: [],
      notes: [],
    },
    {
      id: 2,
      title: 'Fluffige Pfannkuchen',
      description: 'Lockere Pfannkuchen mit Milch.',
      sourceUrl: 'https://www.youtube.com/watch?v=abc123',
      ingredients: [
        { name: 'Mehl', normalizedName: 'mehl' },
        { name: 'Eier', normalizedName: 'ei' },
        { name: 'Milch', normalizedName: 'milch' },
      ],
      instructions: [],
      notes: [],
    },
    {
      id: 3,
      title: 'Rotes Linsencurry',
      description: 'Wärmendes Curry mit Kokosmilch.',
      sourceUrl: null,
      ingredients: [
        { name: 'Zwiebel', normalizedName: 'zwiebel' },
        { name: 'Currypulver', normalizedName: 'currypulver' },
        { name: 'stückige Tomaten', normalizedName: 'gehackte tomate' },
      ],
      instructions: [],
      notes: [],
    },
    {
      id: 4,
      title: 'Gemüse-Reispfanne',
      description: 'Schnelles Reisgericht mit weißem Fleisch.',
      sourceUrl: null,
      ingredients: [
        { name: 'Reis', normalizedName: 'reis' },
        { name: 'Hähnchenfleisch', normalizedName: 'haehnchenfleisch' },
        { name: 'Kaltgepresstes Öl', normalizedName: 'kaltgepresstes oel' },
      ],
      instructions: [],
      notes: [],
    },
    {
      id: 5,
      title: 'Vanille-Eis',
      description: 'Selbstgemachtes Eis.',
      sourceUrl: 'demo://vanille-eis',
      ingredients: [
        { name: 'Sahne', normalizedName: 'sahne' },
        { name: 'Eigelb', normalizedName: 'eigelb' },
      ],
      instructions: [],
      notes: [],
    },
  ];

  function createServiceWithMock() {
    const findMany = jest.fn();
    const prismaMock = {
      recipe: {
        findMany,
      },
    } as unknown as PrismaService;

    const service = new RecipesService(prismaMock);
    return { service, findMany };
  }

  describe('findAll search (Ticket 11)', () => {
    it('does not match Eier or Ei mid-word in Hackfleisch, Rotwein, Weizenmehl, seit or einfach', async () => {
      const { service, findMany } = createServiceWithMock();
      findMany.mockResolvedValue(sampleRecipes);

      const eierResults = await service.findAll('Eier');
      expect(eierResults.map((r) => r.id)).toEqual([2]);

      const eiResults = await service.findAll('Ei');
      expect(eiResults.map((r) => r.id)).toEqual([1, 2, 5]);

      // Verify Prisma where clause never sends normalizedToken "ei" into title/description
      const lastCallArgs = findMany.mock.calls[0][0];
      const titleDescJson = JSON.stringify(
        lastCallArgs.where.AND[0].OR.slice(0, 2),
      );
      expect(titleDescJson).not.toContain('"ei"');
      expect(titleDescJson).toContain('"eier"');
    });

    it('matches short tokens Eis and Öl only on word boundaries', async () => {
      const { service, findMany } = createServiceWithMock();
      findMany.mockResolvedValue(sampleRecipes);

      const eisResults = await service.findAll('Eis');
      expect(eisResults.map((r) => r.id)).toEqual([5]);

      const oelResults = await service.findAll('Öl');
      expect(oelResults.map((r) => r.id)).toEqual([4]);
    });

    it('matches short tokens <= 3 chars as word-start prefixes without mid-word false positives (Ticket 04)', async () => {
      const { service, findMany } = createServiceWithMock();
      const prefixRecipes = [
        {
          id: 10,
          title: 'Pfannkuchen',
          description: 'Klassisch süß.',
          sourceUrl: null,
          ingredients: [{ name: 'Mehl', normalizedName: 'mehl' }],
          instructions: [],
          notes: [],
        },
        {
          id: 11,
          title: 'Apfelkuchen',
          description: 'Mit frischem Apfel.',
          sourceUrl: null,
          ingredients: [{ name: 'Apfel', normalizedName: 'apfel' }],
          instructions: [],
          notes: [],
        },
        {
          id: 12,
          title: 'Omelette',
          description: 'Lockeres Frühstück.',
          sourceUrl: null,
          ingredients: [{ name: 'Eier', normalizedName: 'ei' }],
          instructions: [],
          notes: [],
        },
        {
          id: 13,
          title: 'Tomatensuppe',
          description: 'Cremig.',
          sourceUrl: null,
          ingredients: [{ name: 'Tomaten', normalizedName: 'tomate' }],
          instructions: [],
          notes: [],
        },
      ];
      findMany.mockResolvedValue(prefixRecipes);

      const pfResults = await service.findAll('Pf');
      expect(pfResults.map((r) => r.title)).toEqual(['Pfannkuchen']);

      const omResults = await service.findAll('Om');
      expect(omResults.map((r) => r.title)).toEqual(['Omelette']);
    });

    it('retains substring matching for longer tokens (> 3 chars) and comma-separated multi-tokens', async () => {
      const { service, findMany } = createServiceWithMock();
      findMany.mockResolvedValue(sampleRecipes);

      const curryResults = await service.findAll('Curry');
      expect(curryResults.map((r) => r.id)).toEqual([3]);

      const tomatoResults = await service.findAll('Tomaten');
      expect(tomatoResults.map((r) => r.id)).toEqual([1, 3]);

      const comboResults = await service.findAll('Tomaten, Zwiebel');
      expect(comboResults.map((r) => r.id)).toEqual([3]);

      const onionResults = await service.findAll('Zwiebeln');
      expect(onionResults.map((r) => r.id)).toEqual([3]);
    });

    it('does not match Eier mid-word in Feierabend (SEED_RECIPES) or Zweierlei', async () => {
      const { service, findMany } = createServiceWithMock();
      const seedAsDb = SEED_RECIPES.map((r, idx) => ({
        id: idx + 1,
        title: r.title,
        description: r.description,
        sourceUrl: r.sourceUrl,
        ingredients: r.ingredients,
        instructions: r.instructions,
        notes: [],
      }));
      findMany.mockResolvedValue(seedAsDb);

      const eierSeedResults = await service.findAll('Eier');
      expect(eierSeedResults.map((r) => r.title)).toEqual([
        'Fluffige Pfannkuchen',
        'Gemüse-Omelett / Bauernpfanne',
      ]);

      findMany.mockResolvedValue([
        ...seedAsDb,
        {
          id: 99,
          title: 'Zweierlei Schokoladenmousse',
          description: 'Feierabend-Dessert ohne Backen.',
          sourceUrl: null,
          ingredients: [{ name: 'Sahne', normalizedName: 'sahne' }],
          instructions: [],
          notes: [],
        },
      ]);
      const zweierleiCheck = await service.findAll('Eier');
      expect(zweierleiCheck.map((r) => r.title)).toEqual([
        'Fluffige Pfannkuchen',
        'Gemüse-Omelett / Bauernpfanne',
      ]);
    });

    it('returns all recipes unchanged when search query is empty or whitespace', async () => {
      const { service, findMany } = createServiceWithMock();
      findMany.mockResolvedValue(sampleRecipes);

      const results = await service.findAll('   ');
      expect(results).toHaveLength(sampleRecipes.length);
      expect(findMany.mock.calls[0][0].where).toBeUndefined();
    });
  });

  describe('Search Test Matrix: Ingredient pills (exact-word), combined search & frontend parity (Ticket V3-05)', () => {
    const matrixCorpus = [
      ...SEED_RECIPES.map((r, idx) => ({
        id: idx + 1,
        title: r.title,
        description: r.description,
        sourceUrl: r.sourceUrl,
        ingredients: r.ingredients,
        instructions: r.instructions,
        notes: [],
      })),
      {
        id: 101,
        title: 'Veganes Bananenbrot (milchfrei)',
        description: 'Komplett milchfrei gebacken mit Hafermilch und Vanillezucker.',
        sourceUrl: null,
        ingredients: [
          { name: 'Hafermilch', normalizedName: 'hafermilch' },
          { name: 'Vanillezucker', normalizedName: 'vanillezucker' },
          { name: 'Puderzucker', normalizedName: 'puderzucker' },
          { name: 'Erdnussbutter', normalizedName: 'erdnussbutter' },
        ],
        instructions: [],
        notes: [],
      },
      {
        id: 102,
        title: 'Buttermilch-Waffeln',
        description: 'Mit frischer Buttermilch und braunem Zucker.',
        sourceUrl: null,
        ingredients: [
          { name: 'Buttermilch', normalizedName: 'buttermilch' },
          { name: 'brauner Zucker', normalizedName: 'zucker' },
          { name: 'weiche Butter', normalizedName: 'butter' },
        ],
        instructions: [],
        notes: [],
      },
      {
        id: 103,
        title: 'Bolognese mit Dosentomaten',
        description: 'Mit gemischtem Hackfleisch, Dosentomaten und Knoblauchzehen.',
        sourceUrl: null,
        ingredients: [
          { name: 'Hackfleisch, gemischtes', normalizedName: 'hackfleisch' },
          { name: 'Dosentomaten', normalizedName: 'gehackte tomate' },
          { name: 'Knoblauchzehen', normalizedName: 'knoblauch' },
          { name: 'Spaghetti', normalizedName: 'nudel' },
          { name: 'rote Zwiebel', normalizedName: 'rote zwiebel' },
        ],
        instructions: [],
        notes: [],
      },
      {
        id: 104,
        title: 'Asia-Reisnudel-Wok',
        description: 'Schnell aus dem Wok mit Gewürzpulvern und Tomatenmark.',
        sourceUrl: null,
        ingredients: [
          { name: 'Reisnudeln', normalizedName: 'reisnudel' },
          { name: 'Knoblauchpulver', normalizedName: 'knoblauchpulver' },
          { name: 'Paprikapulver', normalizedName: 'paprikapulver' },
          { name: 'Tomatenmark', normalizedName: 'tomatenmark' },
          { name: 'Frühlingszwiebel', normalizedName: 'fruehlingszwiebel' },
          { name: 'Rinderhackfleisch', normalizedName: 'rinderhackfleisch' },
          { name: 'Kräuterbutter', normalizedName: 'kraeuterbutter' },
          { name: 'Kaltgepresstes Öl', normalizedName: 'kaltgepresstes oel' },
        ],
        instructions: [],
        notes: [],
      },
      {
        id: 105,
        title: 'Mediterraner Sommersalat',
        description: 'Mit Kirschtomaten, roter Paprika und frischer Milch-Vinaigrette.',
        sourceUrl: null,
        ingredients: [
          { name: 'Kirschtomaten', normalizedName: 'tomate' },
          { name: 'rote Paprika', normalizedName: 'rote paprika' },
          { name: 'frische Milch', normalizedName: 'milch' },
          { name: 'Eigelb', normalizedName: 'eigelb' },
        ],
        instructions: [],
        notes: [],
      },
    ];

    const pillMatrixCases: Array<{
      id: string;
      pills: string[];
      expectedIds: number[];
      forbiddenIds: number[];
    }> = [
      {
        id: 'P1: Milch excludes Kokosmilch, Hafermilch, Buttermilch & milchfrei description',
        pills: ['Milch'],
        expectedIds: [3, 105],
        forbiddenIds: [2, 101, 102],
      },
      {
        id: 'P2: Kokosmilch matches only Rotes Linsencurry, not Milch',
        pills: ['Kokosmilch'],
        expectedIds: [2],
        forbiddenIds: [3, 101, 102, 105],
      },
      {
        id: 'P3: Knoblauch matches Knoblauch & Knoblauchzehen, excludes Knoblauchpulver',
        pills: ['Knoblauch'],
        expectedIds: [1, 2, 6, 103],
        forbiddenIds: [104],
      },
      {
        id: 'P4: Paprika matches Paprika & rote Paprika, excludes Paprikapulver',
        pills: ['Paprika'],
        expectedIds: [4, 5, 6, 105],
        forbiddenIds: [104],
      },
      {
        id: 'P5: Zucker matches Zucker & brauner Zucker, excludes Vanillezucker & Puderzucker',
        pills: ['Zucker'],
        expectedIds: [3, 102],
        forbiddenIds: [101],
      },
      {
        id: 'P6: Butter matches Butter & weiche Butter, excludes Erdnussbutter & Kräuterbutter',
        pills: ['Butter'],
        expectedIds: [3, 102],
        forbiddenIds: [101, 104],
      },
      {
        id: 'P7: Tomaten matches Tomaten, Kirschtomaten & stückige/Dosentomaten, excludes Tomatenmark',
        pills: ['Tomaten'],
        expectedIds: [1, 2, 103, 105],
        forbiddenIds: [104],
      },
      {
        id: 'P8: stückige Tomaten matches stückige Tomaten & Dosentomaten, excludes fresh Tomaten & Tomatenmark',
        pills: ['stückige Tomaten'],
        expectedIds: [2, 103],
        forbiddenIds: [1, 104, 105],
      },
      {
        id: 'P9: Pasta matches Pasta, Nudeln & Spaghetti, excludes Reisnudeln',
        pills: ['Pasta'],
        expectedIds: [1, 6, 103],
        forbiddenIds: [104],
      },
      {
        id: 'P10: Eier matches Eier, excludes Eigelb & Hackfleisch',
        pills: ['Eier'],
        expectedIds: [3, 4],
        forbiddenIds: [103, 104, 105],
      },
      {
        id: 'P11: Zwiebel matches Zwiebel & rote Zwiebel, excludes Frühlingszwiebel',
        pills: ['Zwiebel'],
        expectedIds: [1, 2, 4, 103],
        forbiddenIds: [104],
      },
      {
        id: 'P12: Öl matches Kaltgepresstes Öl, excludes Olivenöl',
        pills: ['Öl'],
        expectedIds: [104],
        forbiddenIds: [1, 2, 4, 5, 6],
      },
      {
        id: 'P13: Hackfleisch, gemischtes (with comma) excludes Rinderhackfleisch',
        pills: ['Hackfleisch, gemischtes'],
        expectedIds: [103],
        forbiddenIds: [104],
      },
      {
        id: 'P14: Multi-pill Tomaten + Zwiebel (AND)',
        pills: ['Tomaten', 'Zwiebel'],
        expectedIds: [1, 2, 103],
        forbiddenIds: [4, 104, 105],
      },
      {
        id: 'P15: Multi-pill Knoblauch + Pasta (AND)',
        pills: ['Knoblauch', 'Pasta'],
        expectedIds: [1, 6, 103],
        forbiddenIds: [2, 104],
      },
    ];

    const frontendMatcher = loadFrontendPantryMatcher();

    it.each(pillMatrixCases)(
      '$id (backend exact-word + 100% frontend pantryMatcher parity)',
      async ({ pills, expectedIds, forbiddenIds }) => {
        const { service, findMany } = createServiceWithMock();
        findMany.mockResolvedValue(matrixCorpus);

        const backendResults = await service.findAll(undefined, pills);
        const backendIds = backendResults.map((r) => r.id).sort((a, b) => a - b);

        expect(backendIds).toEqual([...expectedIds].sort((a, b) => a - b));
        for (const forbiddenId of forbiddenIds) {
          expect(backendIds).not.toContain(forbiddenId);
        }

        // Verify Prisma where clause searches ONLY ingredients (never title/description)
        const whereJson = JSON.stringify(findMany.mock.calls[0][0].where);
        expect(whereJson).not.toContain('"title"');
        expect(whereJson).not.toContain('"description"');

        // Verify 100% parity with frontend/src/utils/pantryMatcher.js
        const frontendIds = matrixCorpus
          .filter((recipe) =>
            pills.every((term) =>
              frontendMatcher.recipeMatchesIngredientTerm(recipe, term),
            ),
          )
          .map((r) => r.id)
          .sort((a, b) => a - b);

        expect(frontendIds).toEqual(backendIds);
      },
    );

    it('keeps free-text search tolerant for compound words (F7: q="Milch" matches Pfannkuchen & Linsencurry)', async () => {
      const { service, findMany } = createServiceWithMock();
      const seedOnly = matrixCorpus.slice(0, SEED_RECIPES.length);
      findMany.mockResolvedValue(seedOnly);

      const freeTextResults = await service.findAll('Milch');
      expect(freeTextResults.map((r) => r.title)).toEqual([
        'Rotes Linsencurry',
        'Fluffige Pfannkuchen',
      ]);

      const pillResults = await service.findAll(undefined, ['Milch']);
      expect(pillResults.map((r) => r.title)).toEqual(['Fluffige Pfannkuchen']);
    });

    it('combines free-text q and ingredient pills with AND semantics (C1-C3)', async () => {
      const { service, findMany } = createServiceWithMock();
      const seedOnly = matrixCorpus.slice(0, SEED_RECIPES.length);
      findMany.mockResolvedValue(seedOnly);

      // C1: q="Curry" + pill="Zwiebel" -> Rotes Linsencurry
      const c1 = await service.findAll('Curry', ['Zwiebel']);
      expect(c1.map((r) => r.title)).toEqual(['Rotes Linsencurry']);

      // C2: q="Pf" + pill="Milch" -> Fluffige Pfannkuchen
      const c2 = await service.findAll('Pf', ['Milch']);
      expect(c2.map((r) => r.title)).toEqual(['Fluffige Pfannkuchen']);

      // C3: q="Linsen" + pill="Milch" -> 0 hits (Kokosmilch does NOT match Milch pill)
      const c3 = await service.findAll('Linsen', ['Milch']);
      expect(c3).toEqual([]);
    });

    it('matches Weizenmehl, Typ 405 and Mehl, Typ 405 under Mehl pill (even with legacy stored normalizedName) while excluding Roggenmehl & Paniermehl', async () => {
      const { service, findMany } = createServiceWithMock();
      const flourRecipes = [
        {
          id: 201,
          title: 'Pfannkuchen',
          description: null,
          sourceUrl: null,
          ingredients: [{ name: 'Mehl', normalizedName: 'mehl' }],
          instructions: [],
          notes: [],
        },
        {
          id: 202,
          title: 'Marzipankissen',
          description: null,
          sourceUrl: null,
          ingredients: [
            {
              name: 'Weizenmehl, Typ 405',
              normalizedName: 'weizenmehl typ 405', // legacy stored value before Typ-stripping
            },
          ],
          instructions: [],
          notes: [],
        },
        {
          id: 203,
          title: 'Roggenbrot',
          description: null,
          sourceUrl: null,
          ingredients: [
            { name: 'Roggenmehl, Typ 1150', normalizedName: 'roggenmehl' },
          ],
          instructions: [],
          notes: [],
        },
        {
          id: 204,
          title: 'Wiener Schnitzel',
          description: null,
          sourceUrl: null,
          ingredients: [{ name: 'Paniermehl', normalizedName: 'paniermehl' }],
          instructions: [],
          notes: [],
        },
      ];
      findMany.mockResolvedValue(flourRecipes);

      const backendIds = (await service.findAll(undefined, ['Mehl']))
        .map((r) => r.id)
        .sort((a, b) => a - b);
      expect(backendIds).toEqual([201, 202]);

      const frontendIds = flourRecipes
        .filter((r) => frontendMatcher.recipeMatchesIngredientTerm(r, 'Mehl'))
        .map((r) => r.id)
        .sort((a, b) => a - b);
      expect(frontendIds).toEqual([201, 202]);
    });
  });

  describe('findDuplicateBySourceUrl (Ticket 16)', () => {
    it('queries minimal fields and matches normalized URL variants', async () => {
      const { service, findMany } = createServiceWithMock();
      findMany.mockResolvedValue([
        {
          id: 1,
          title: 'Lasagne',
          sourceUrl: 'https://www.chefkoch.de/rezepte/123/Lasagne.html',
        },
        {
          id: 2,
          title: 'Fluffige Pfannkuchen',
          sourceUrl: 'https://www.youtube.com/watch?v=abc123',
        },
        {
          id: 5,
          title: 'Vanille-Eis',
          sourceUrl: 'demo://vanille-eis',
        },
      ]);

      const dup = await service.findDuplicateBySourceUrl(
        'httpS://chefkoch.de/rezepte/123/Lasagne.html/?utm_source=share#top',
      );
      expect(dup).toEqual({ id: 1, title: 'Lasagne' });
      expect(findMany).toHaveBeenCalledWith({
        where: { sourceUrl: { not: null } },
        select: { id: true, title: true, sourceUrl: true },
        orderBy: { id: 'asc' },
      });

      const ytDup = await service.findDuplicateBySourceUrl(
        'https://youtube.com/watch?si=track123&v=abc123&feature=share',
      );
      expect(ytDup).toEqual({ id: 2, title: 'Fluffige Pfannkuchen' });

      const ytDifferent = await service.findDuplicateBySourceUrl(
        'https://youtube.com/watch?v=other999',
      );
      expect(ytDifferent).toBeNull();

      const demoDup = await service.findDuplicateBySourceUrl('DEMO://vanille-eis/');
      expect(demoDup).toEqual({ id: 5, title: 'Vanille-Eis' });
    });

    it('returns null without querying DB when input URL is blank', async () => {
      const { service, findMany } = createServiceWithMock();
      const dup = await service.findDuplicateBySourceUrl('   ');
      expect(dup).toBeNull();
      expect(findMany).not.toHaveBeenCalled();
    });
  });

  describe('getDistinctIngredientNames (Ticket V4-07)', () => {
    it('returns frequency-ordered, case-insensitively deduplicated ingredient names', async () => {
      const groupBy = jest.fn().mockResolvedValue([
        { name: 'Spitzpaprika, rot', _count: { name: 5 } },
        { name: 'spitzpaprika, rot', _count: { name: 2 } },
        { name: 'Mehl', _count: { name: 4 } },
        { name: '   ', _count: { name: 1 } },
        { name: 'Lauch', _count: { name: 1 } },
      ]);
      const prismaMock = {
        recipe: { findMany: jest.fn() },
        ingredient: { groupBy },
      } as unknown as PrismaService;
      const service = new RecipesService(prismaMock);

      const names = await service.getDistinctIngredientNames(10);
      expect(names).toEqual(['Spitzpaprika, rot', 'Mehl', 'Lauch']);
      expect(groupBy).toHaveBeenCalledWith({
        by: ['name'],
        _count: { name: true },
        orderBy: [{ _count: { name: 'desc' } }, { name: 'asc' }],
        take: 20,
      });
    });
  });
});
