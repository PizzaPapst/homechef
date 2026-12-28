import { SourceType } from '@prisma/client';
import { ConvertibleIngredient, ConvertibleInstruction } from '../common/unit-converter';

export interface DemoRecipeTemplate {
  title: string;
  description: string;
  sourceType: SourceType;
  sourceUrl: string | null;
  imageUrl: string;
  servings: number;
  prepTimeMinutes: number;
  cookTimeMinutes: number;
  ingredients: ConvertibleIngredient[];
  instructions: ConvertibleInstruction[];
}

export const DEMO_US_PANCAKES: DemoRecipeTemplate = {
  title: 'American Chocolate Chip Pancakes',
  description:
    'Fluffige amerikanische Pfannkuchen mit Schokodrops – importiert im US-Maßsystem und automatisch umgerechnet.',
  sourceType: SourceType.WEB,
  sourceUrl: 'demo://us-pancakes',
  imageUrl: '/images/pfannkuchen.png',
  servings: 2,
  prepTimeMinutes: 10,
  cookTimeMinutes: 12,
  ingredients: [
    { name: 'Mehl', normalizedName: 'mehl', amount: 1.5, unit: 'cups', stepNumber: 1, orderIndex: 0 },
    { name: 'Zucker', normalizedName: 'zucker', amount: 2, unit: 'tbsp', stepNumber: 1, orderIndex: 1 },
    { name: 'Backpulver', normalizedName: 'backpulver', amount: 1.5, unit: 'tsp', stepNumber: 1, orderIndex: 2 },
    { name: 'Milch', normalizedName: 'milch', amount: 1.25, unit: 'cups', stepNumber: 2, orderIndex: 3 },
    { name: 'Eier', normalizedName: 'ei', amount: 1, unit: 'Stk.', stepNumber: 2, orderIndex: 4 },
    { name: 'geschmolzene Butter', normalizedName: 'butter', amount: 2, unit: 'tbsp', stepNumber: 2, orderIndex: 5 },
    { name: 'Schokodrops', normalizedName: 'schokodrops', amount: 0.5, unit: 'cup', stepNumber: 3, orderIndex: 6 },
  ],
  instructions: [
    {
      stepNumber: 1,
      text: 'Mehl, Zucker und Backpulver in einer großen Schüssel trocken vermischen.',
    },
    {
      stepNumber: 2,
      text: 'Milch, Ei und geschmolzene Butter kurz unterrühren, bis ein leicht stückiger Teig entsteht.',
    },
    {
      stepNumber: 3,
      text: 'Schokodrops unterheben und die Pancakes auf einer 375 °F heißen Grillplatte oder Pfanne goldbraun backen.',
    },
  ],
};

export const DEMO_SOCIAL_LEMON_PASTA: DemoRecipeTemplate = {
  title: 'One-Pot Zitronen-Pasta',
  description:
    'Aus einem Kurzvideo extrahierte, cremige Feierabend-Pasta mit frischer Zitrone und Knoblauch.',
  sourceType: SourceType.SOCIAL,
  sourceUrl: 'demo://social-lemon-pasta',
  imageUrl: '/images/gemuese-nudelpfanne.png',
  servings: 2,
  prepTimeMinutes: 5,
  cookTimeMinutes: 12,
  ingredients: [
    { name: 'Olivenöl', normalizedName: 'olivenoel', amount: 2, unit: 'EL', stepNumber: 1, orderIndex: 0 },
    { name: 'Knoblauch', normalizedName: 'knoblauch', amount: 2, unit: 'Zehe', stepNumber: 1, orderIndex: 1 },
    { name: 'Spaghetti', normalizedName: 'nudel', amount: 250, unit: 'g', stepNumber: 2, orderIndex: 2 },
    { name: 'Gemüsebrühe', normalizedName: 'gemuesebruehe', amount: 500, unit: 'ml', stepNumber: 2, orderIndex: 3 },
    { name: 'Zitrone', normalizedName: 'zitrone', amount: 1, unit: 'Stk.', stepNumber: 3, orderIndex: 4 },
    { name: 'Sahne', normalizedName: 'sahne', amount: 150, unit: 'ml', stepNumber: 3, orderIndex: 5 },
    { name: 'Parmesan', normalizedName: 'parmesan', amount: 50, unit: 'g', stepNumber: 3, orderIndex: 6 },
  ],
  instructions: [
    {
      stepNumber: 1,
      text: 'Knoblauch fein hacken und in Olivenöl in einem weiten Topf kurz anbraten.',
    },
    {
      stepNumber: 2,
      text: 'Spaghetti und heiße Gemüsebrühe zugeben und unter gelegentlichem Rühren 10 Minuten köcheln lassen.',
    },
    {
      stepNumber: 3,
      text: 'Zitronenabrieb, Saft der Zitrone, Sahne und Parmesan unterheben, bis eine glänzende Soße entsteht.',
    },
  ],
};

export const DEMO_SCREENSHOT_AUFLAUF: DemoRecipeTemplate = {
  title: 'Kartoffel-Brokkoli-Auflauf',
  description:
    'Aus einem Rezept-Screenshot extrahierter Wohlfühl-Auflauf mit cremiger Soße und Käsekruste.',
  sourceType: SourceType.SCREENSHOT,
  sourceUrl: null,
  imageUrl: '/images/demo-screenshot-rezept.png',
  servings: 3,
  prepTimeMinutes: 15,
  cookTimeMinutes: 25,
  ingredients: [
    { name: 'Kartoffeln', normalizedName: 'kartoffel', amount: 500, unit: 'g', stepNumber: 1, orderIndex: 0 },
    { name: 'Brokkoli', normalizedName: 'brokkoli', amount: 350, unit: 'g', stepNumber: 1, orderIndex: 1 },
    { name: 'Sahne', normalizedName: 'sahne', amount: 200, unit: 'ml', stepNumber: 2, orderIndex: 2 },
    { name: 'Knoblauch', normalizedName: 'knoblauch', amount: 1, unit: 'Zehe', stepNumber: 2, orderIndex: 3 },
    { name: 'Geriebener Käse', normalizedName: 'kaese', amount: 150, unit: 'g', stepNumber: 3, orderIndex: 4 },
  ],
  instructions: [
    {
      stepNumber: 1,
      text: 'Backofen auf 200 °C vorheizen. Kartoffeln in dünne Scheiben schneiden und Brokkoli in Röschen teilen.',
    },
    {
      stepNumber: 2,
      text: 'Kartoffeln und Brokkoli in eine Auflaufform schichten. Sahne mit gepresstem Knoblauch, Salz und Pfeffer verrühren und darüber gießen.',
    },
    {
      stepNumber: 3,
      text: 'Mit geriebenem Käse bestreuen und im Ofen bei 200 °C etwa 25 Minuten goldbraun backen.',
    },
  ],
};
