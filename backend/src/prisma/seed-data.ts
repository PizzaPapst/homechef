import { Prisma, PrismaClient, SourceType, UnitSystem } from '@prisma/client';

export interface SeedRecipeDef {
  title: string;
  description: string;
  sourceType: SourceType;
  sourceUrl: string | null;
  imageUrl: string;
  servings: number;
  prepTimeMinutes: number;
  cookTimeMinutes: number;
  ingredients: Array<{
    name: string;
    normalizedName: string;
    amount: number | null;
    unit: string | null;
    stepNumber: number;
    orderIndex: number;
  }>;
  instructions: Array<{
    stepNumber: number;
    text: string;
  }>;
}

export const SEED_RECIPES: SeedRecipeDef[] = [
  {
    title: 'Cremige Tomaten-Pasta',
    description: 'Schnelle Alltagspasta mit aromatischer Tomaten-Sahne-Soße.',
    sourceType: SourceType.MANUAL,
    sourceUrl: null,
    imageUrl: '/images/tomaten-pasta.png',
    servings: 2,
    prepTimeMinutes: 10,
    cookTimeMinutes: 10,
    ingredients: [
      { name: 'Pasta', normalizedName: 'nudel', amount: 250, unit: 'g', stepNumber: 1, orderIndex: 0 },
      { name: 'Zwiebel', normalizedName: 'zwiebel', amount: 1, unit: 'Stk.', stepNumber: 2, orderIndex: 1 },
      { name: 'Knoblauch', normalizedName: 'knoblauch', amount: 2, unit: 'Zehe', stepNumber: 2, orderIndex: 2 },
      { name: 'Olivenöl', normalizedName: 'olivenoel', amount: 1, unit: 'EL', stepNumber: 2, orderIndex: 3 },
      { name: 'Tomaten', normalizedName: 'tomate', amount: 400, unit: 'g', stepNumber: 3, orderIndex: 4 },
      { name: 'Sahne', normalizedName: 'sahne', amount: 150, unit: 'ml', stepNumber: 3, orderIndex: 5 },
    ],
    instructions: [
      { stepNumber: 1, text: 'Pasta in reichlich Salzwasser nach Packungsanweisung bissfest kochen.' },
      { stepNumber: 2, text: 'Zwiebel und Knoblauch fein würfeln und in Olivenöl 3 Minuten glasig dünsten.' },
      { stepNumber: 3, text: 'Tomaten und Sahne zugeben, 6 Minuten köcheln lassen, abschmecken und mit der Pasta vermengen.' },
    ],
  },
  {
    title: 'Rotes Linsencurry',
    description: 'Wärmendes, veganes Linsencurry mit Kokosmilch und Tomaten.',
    sourceType: SourceType.MANUAL,
    sourceUrl: null,
    imageUrl: '/images/linsencurry.png',
    servings: 4,
    prepTimeMinutes: 10,
    cookTimeMinutes: 15,
    ingredients: [
      { name: 'Zwiebel', normalizedName: 'zwiebel', amount: 2, unit: 'Stk.', stepNumber: 1, orderIndex: 0 },
      { name: 'Knoblauch', normalizedName: 'knoblauch', amount: 2, unit: 'Zehe', stepNumber: 1, orderIndex: 1 },
      { name: 'Olivenöl', normalizedName: 'olivenoel', amount: 1, unit: 'EL', stepNumber: 1, orderIndex: 2 },
      { name: 'Currypulver', normalizedName: 'currypulver', amount: 2, unit: 'TL', stepNumber: 1, orderIndex: 3 },
      { name: 'Rote Linsen', normalizedName: 'rote linse', amount: 250, unit: 'g', stepNumber: 2, orderIndex: 4 },
      { name: 'stückige Tomaten', normalizedName: 'gehackte tomate', amount: 400, unit: 'g', stepNumber: 2, orderIndex: 5 },
      { name: 'Kokosmilch', normalizedName: 'kokosmilch', amount: 400, unit: 'ml', stepNumber: 3, orderIndex: 6 },
    ],
    instructions: [
      { stepNumber: 1, text: 'Zwiebel und Knoblauch hacken, in Olivenöl anschwitzen und Currypulver kurz mitrösten.' },
      { stepNumber: 2, text: 'Rote Linsen abspülen, zusammen mit den stückigen Tomaten und 200 ml Wasser zugeben.' },
      { stepNumber: 3, text: 'Kokosmilch einrühren und das Curry bei mittlerer Hitze 12–15 Minuten sämig kochen.' },
    ],
  },
  {
    title: 'Fluffige Pfannkuchen',
    description: 'Klassische, lockere Pfannkuchen für ein schnelles süßes Frühstück oder Mittagessen.',
    sourceType: SourceType.MANUAL,
    sourceUrl: null,
    imageUrl: '/images/pfannkuchen.png',
    servings: 2,
    prepTimeMinutes: 5,
    cookTimeMinutes: 10,
    ingredients: [
      { name: 'Mehl', normalizedName: 'mehl', amount: 150, unit: 'g', stepNumber: 1, orderIndex: 0 },
      { name: 'Zucker', normalizedName: 'zucker', amount: 2, unit: 'EL', stepNumber: 1, orderIndex: 1 },
      { name: 'Backpulver', normalizedName: 'backpulver', amount: 1, unit: 'TL', stepNumber: 1, orderIndex: 2 },
      { name: 'Milch', normalizedName: 'milch', amount: 250, unit: 'ml', stepNumber: 2, orderIndex: 3 },
      { name: 'Eier', normalizedName: 'ei', amount: 2, unit: 'Stk.', stepNumber: 2, orderIndex: 4 },
      { name: 'Butter', normalizedName: 'butter', amount: 1, unit: 'EL', stepNumber: 3, orderIndex: 5 },
    ],
    instructions: [
      { stepNumber: 1, text: 'Mehl, Zucker und Backpulver in einer Schüssel vermischen.' },
      { stepNumber: 2, text: 'Milch und Eier unterrühren, bis ein glatter, dickflüssiger Teig entsteht.' },
      { stepNumber: 3, text: 'Butter in einer Pfanne schmelzen und den Teig portionsweise von beiden Seiten goldbraun ausbacken.' },
    ],
  },
  {
    title: 'Gemüse-Omelett / Bauernpfanne',
    description: 'Herzhafte Pfanne mit gebratenen Kartoffeln, Paprika und lockerem Ei.',
    sourceType: SourceType.MANUAL,
    sourceUrl: null,
    imageUrl: '/images/bauernpfanne.png',
    servings: 2,
    prepTimeMinutes: 10,
    cookTimeMinutes: 10,
    ingredients: [
      { name: 'Kartoffeln', normalizedName: 'kartoffel', amount: 300, unit: 'g', stepNumber: 1, orderIndex: 0 },
      { name: 'Olivenöl', normalizedName: 'olivenoel', amount: 1, unit: 'EL', stepNumber: 1, orderIndex: 1 },
      { name: 'Paprika', normalizedName: 'paprika', amount: 1, unit: 'Stk.', stepNumber: 2, orderIndex: 2 },
      { name: 'Zwiebel', normalizedName: 'zwiebel', amount: 1, unit: 'Stk.', stepNumber: 2, orderIndex: 3 },
      { name: 'Eier', normalizedName: 'ei', amount: 3, unit: 'Stk.', stepNumber: 3, orderIndex: 4 },
    ],
    instructions: [
      { stepNumber: 1, text: 'Kartoffeln in dünne Scheiben schneiden und in Olivenöl 6–8 Minuten goldbraun anbraten.' },
      { stepNumber: 2, text: 'Gewürfelte Paprika und Zwiebel dazugeben und 3 Minuten mitbraten.' },
      { stepNumber: 3, text: 'Eier verquirlen, salzen, über das Gemüse gießen und zugedeckt stocken lassen.' },
    ],
  },
  {
    title: 'Ofengemüse mit Feta',
    description: 'Unkompliziertes Blechgericht mit buntem Gemüse und würzigem Feta aus dem Ofen.',
    sourceType: SourceType.MANUAL,
    sourceUrl: null,
    imageUrl: '/images/ofengemuese-feta.png',
    servings: 4,
    prepTimeMinutes: 10,
    cookTimeMinutes: 25,
    ingredients: [
      { name: 'Kartoffeln', normalizedName: 'kartoffel', amount: 500, unit: 'g', stepNumber: 1, orderIndex: 0 },
      { name: 'Paprika', normalizedName: 'paprika', amount: 2, unit: 'Stk.', stepNumber: 1, orderIndex: 1 },
      { name: 'Zucchini', normalizedName: 'zucchini', amount: 2, unit: 'Stk.', stepNumber: 1, orderIndex: 2 },
      { name: 'Olivenöl', normalizedName: 'olivenoel', amount: 3, unit: 'EL', stepNumber: 2, orderIndex: 3 },
      { name: 'Feta', normalizedName: 'feta', amount: 200, unit: 'g', stepNumber: 3, orderIndex: 4 },
    ],
    instructions: [
      { stepNumber: 1, text: 'Backofen auf 200 °C Ober-/Unterhitze vorheizen. Kartoffeln, Paprika und Zucchini in mundgerechte Stücke schneiden.' },
      { stepNumber: 2, text: 'Gemüse auf einem Backblech mit Olivenöl, Salz und Pfeffer mischen.' },
      { stepNumber: 3, text: 'Feta grob darüber bröckeln und alles 25 Minuten bei 200 °C goldbraun backen.' },
    ],
  },
  {
    title: 'Schnelle Gemüse-Nudelpfanne',
    description: 'Feierabend-Nudelpfanne mit knackigem Gemüse und würziger Sojasoße.',
    sourceType: SourceType.MANUAL,
    sourceUrl: null,
    imageUrl: '/images/gemuese-nudelpfanne.png',
    servings: 2,
    prepTimeMinutes: 5,
    cookTimeMinutes: 10,
    ingredients: [
      { name: 'Nudeln', normalizedName: 'nudel', amount: 250, unit: 'g', stepNumber: 1, orderIndex: 0 },
      { name: 'Paprika', normalizedName: 'paprika', amount: 1, unit: 'Stk.', stepNumber: 2, orderIndex: 1 },
      { name: 'Zucchini', normalizedName: 'zucchini', amount: 1, unit: 'Stk.', stepNumber: 2, orderIndex: 2 },
      { name: 'Knoblauch', normalizedName: 'knoblauch', amount: 1, unit: 'Zehe', stepNumber: 2, orderIndex: 3 },
      { name: 'Olivenöl', normalizedName: 'olivenoel', amount: 1, unit: 'EL', stepNumber: 2, orderIndex: 4 },
      { name: 'Sojasoße', normalizedName: 'sojasosse', amount: 3, unit: 'EL', stepNumber: 3, orderIndex: 5 },
    ],
    instructions: [
      { stepNumber: 1, text: 'Nudeln in Salzwasser bissfest kochen und abgießen.' },
      { stepNumber: 2, text: 'Paprika und Zucchini in Streifen schneiden, Knoblauch hacken und alles im heißen Olivenöl 4 Minuten braten.' },
      { stepNumber: 3, text: 'Nudeln und Sojasoße in die Pfanne geben, kurz schwenken und heiß servieren.' },
    ],
  },
];

export const DEFAULT_PANTRY_STAPLES = [
  'Salz',
  'Pfeffer',
  'Olivenöl',
  'Wasser',
  'Zucker',
  'Butter',
];

export async function seedDatabase(
  tx: Prisma.TransactionClient | PrismaClient,
): Promise<number> {
  await tx.appSettings.upsert({
    where: { id: 1 },
    update: {
      unitSystem: UnitSystem.METRIC,
      pantryStaples: [...DEFAULT_PANTRY_STAPLES],
    },
    create: {
      id: 1,
      unitSystem: UnitSystem.METRIC,
      pantryStaples: [...DEFAULT_PANTRY_STAPLES],
    },
  });

  const baseTime = new Date('2026-12-21T12:00:00.000Z').getTime();

  for (let idx = 0; idx < SEED_RECIPES.length; idx++) {
    const def = SEED_RECIPES[idx];
    // Staggered createdAt so #1 is newest and #6 is oldest under createdAt desc, id desc
    const createdAt = new Date(baseTime - idx * 60_000);

    await tx.recipe.create({
      data: {
        title: def.title,
        description: def.description,
        sourceType: def.sourceType,
        sourceUrl: def.sourceUrl,
        imageUrl: def.imageUrl,
        servings: def.servings,
        prepTimeMinutes: def.prepTimeMinutes,
        cookTimeMinutes: def.cookTimeMinutes,
        createdAt,
        updatedAt: createdAt,
        ingredients: {
          create: def.ingredients.map((ing) => ({
            name: ing.name,
            normalizedName: ing.normalizedName,
            amount: ing.amount,
            unit: ing.unit,
            stepNumber: ing.stepNumber,
            orderIndex: ing.orderIndex,
          })),
        },
        instructions: {
          create: def.instructions.map((inst) => ({
            stepNumber: inst.stepNumber,
            text: inst.text,
          })),
        },
      },
    });
  }

  return SEED_RECIPES.length;
}
