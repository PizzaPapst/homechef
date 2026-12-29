import * as fs from 'node:fs';
import * as path from 'node:path';
import { PrismaClient } from '@prisma/client';
import { AiService } from '../ai/ai.service';
import {
  applyEnrichedIngredientItems,
  EnrichedIngredientItem,
  normalizeExistingIngredientVocabulary,
} from '../common/ingredient-enrichment';

export interface CleanCliOptions {
  apply: boolean;
  useAi: boolean;
  limit: number | null;
  recipeId: number | null;
}

export interface StoredIngredientRow {
  id: number;
  name: string;
  normalizedName: string;
  amount: number | null;
  unit: string | null;
  stepNumber: number | null;
  orderIndex: number;
}

export interface IngredientUpdateDiff {
  id: number;
  before: StoredIngredientRow;
  after: {
    name: string;
    normalizedName: string;
    amount: number | null;
    unit: string | null;
    stepNumber: number | null;
  };
}

export function parseCliArgs(argv: string[]): CleanCliOptions {
  const apply = argv.includes('--apply');
  const noAi = argv.includes('--no-ai');
  let limit: number | null = null;
  let recipeId: number | null = null;

  for (const arg of argv) {
    if (arg.startsWith('--limit=')) {
      const parsed = Number.parseInt(arg.slice('--limit='.length), 10);
      if (Number.isInteger(parsed) && parsed > 0) {
        limit = parsed;
      }
    } else if (arg.startsWith('--recipe-id=')) {
      const parsed = Number.parseInt(arg.slice('--recipe-id='.length), 10);
      if (Number.isInteger(parsed) && parsed > 0) {
        recipeId = parsed;
      }
    }
  }

  return {
    apply,
    useAi: !noAi,
    limit,
    recipeId,
  };
}

export function loadDotEnvIfPresent(): void {
  const candidates = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), '..', '.env'),
    path.resolve(__dirname, '../../.env'),
    path.resolve(__dirname, '../../../.env'),
  ];

  for (const envPath of candidates) {
    if (!fs.existsSync(envPath)) continue;
    try {
      const content = fs.readFileSync(envPath, 'utf8');
      for (const rawLine of content.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#')) continue;
        const eqIdx = line.indexOf('=');
        if (eqIdx <= 0) continue;
        const key = line.slice(0, eqIdx).trim();
        if (!key || process.env[key] !== undefined) continue;
        let val = line.slice(eqIdx + 1).trim();
        if (
          (val.startsWith('"') && val.endsWith('"')) ||
          (val.startsWith("'") && val.endsWith("'"))
        ) {
          val = val.slice(1, -1);
        }
        process.env[key] = val;
      }
    } catch {
      // Ignore unreadable env files
    }
  }
}

export function computeIngredientUpdates(
  originalRows: StoredIngredientRow[],
  enrichedItems: EnrichedIngredientItem[],
): {
  cleanedRows: Array<
    StoredIngredientRow & { normalizedName: string; stepNumber: number | null }
  >;
  diffs: IngredientUpdateDiff[];
} {
  const cleanedRows = applyEnrichedIngredientItems(originalRows, enrichedItems);
  const diffs: IngredientUpdateDiff[] = [];

  for (let i = 0; i < originalRows.length; i++) {
    const before = originalRows[i];
    const afterRow = cleanedRows[i];

    const changed =
      before.name !== afterRow.name ||
      before.normalizedName !== afterRow.normalizedName ||
      before.amount !== afterRow.amount ||
      (before.unit ?? null) !== (afterRow.unit ?? null) ||
      (before.stepNumber ?? null) !== (afterRow.stepNumber ?? null);

    if (changed) {
      diffs.push({
        id: before.id,
        before,
        after: {
          name: afterRow.name,
          normalizedName: afterRow.normalizedName,
          amount: afterRow.amount,
          unit: afterRow.unit ?? null,
          stepNumber: afterRow.stepNumber ?? null,
        },
      });
    }
  }

  return { cleanedRows, diffs };
}

function formatIngredientLabel(ing: {
  amount: number | null;
  unit: string | null;
  name: string;
}): string {
  const parts: string[] = [];
  if (ing.amount != null && Number.isFinite(ing.amount)) {
    parts.push(String(ing.amount));
  }
  if (ing.unit && ing.unit.trim()) {
    parts.push(ing.unit.trim());
  }
  parts.push(ing.name.trim());
  return parts.join(' ').trim();
}

async function run(): Promise<void> {
  loadDotEnvIfPresent();
  const options = parseCliArgs(process.argv.slice(2));
  const prisma = new PrismaClient();
  const aiService = new AiService();

  const effectiveUseAi = options.useAi && aiService.isConfigured();
  if (options.useAi && !aiService.isConfigured()) {
    console.warn(
      '[WARN] OPENAI_API_KEY ist nicht gesetzt – fahre rein deterministisch (--no-ai) fort.',
    );
  }

  console.log(
    `=== Zutaten-Bereinigung (${options.apply ? 'APPLY' : 'DRY-RUN'}, KI: ${effectiveUseAi ? aiService.getModel() : 'aus'}) ===`,
  );

  try {
    const allRecipes = await prisma.recipe.findMany({
      include: {
        ingredients: { orderBy: { orderIndex: 'asc' } },
        instructions: { orderBy: { stepNumber: 'asc' } },
      },
      orderBy: { id: 'asc' },
    });

    const beforeDistinctNames = new Set<string>();
    for (const r of allRecipes) {
      for (const ing of r.ingredients) {
        if (ing.name.trim()) beforeDistinctNames.add(ing.name.trim().toLowerCase());
      }
    }

    let targetRecipes = allRecipes;
    if (options.recipeId !== null) {
      targetRecipes = allRecipes.filter((r) => r.id === options.recipeId);
    } else if (options.limit !== null) {
      targetRecipes = allRecipes.slice(0, options.limit);
    }

    if (targetRecipes.length === 0) {
      console.log('Keine passenden Rezepte gefunden.');
      return;
    }

    // Wachsender Vokabular-Pool für einheitliche Benennung (z. B. "Spitzpaprika, rot" <-> "rote Spitzpaprika")
    const canonicalVocabulary = new Map<string, string>();

    // Bei gezieltem Einzelrezept (--recipe-id) den Pool aus den übrigen Rezepten vorbefüllen
    if (options.recipeId !== null) {
      for (const r of allRecipes) {
        if (r.id === options.recipeId) continue;
        for (const ing of r.ingredients) {
          const trimmed = ing.name.trim();
          if (trimmed && !canonicalVocabulary.has(trimmed.toLowerCase())) {
            canonicalVocabulary.set(trimmed.toLowerCase(), trimmed);
          }
        }
      }
    }

    const afterDistinctNames = new Set<string>();
    let recipesChanged = 0;
    let ingredientsChanged = 0;
    let aiErrors = 0;

    for (let idx = 0; idx < targetRecipes.length; idx++) {
      const recipe = targetRecipes[idx];
      const progress = `[${idx + 1}/${targetRecipes.length}] Rezept #${recipe.id} „${recipe.title}“`;

      if (recipe.ingredients.length === 0) {
        console.log(`${progress}: keine Zutaten, übersprungen.`);
        continue;
      }

      let enrichedItems: EnrichedIngredientItem[] = [];
      if (effectiveUseAi) {
        try {
          const existingIngredients = normalizeExistingIngredientVocabulary(
            Array.from(canonicalVocabulary.values()),
            250,
          );
          enrichedItems = await aiService.cleanExistingRecipeIngredients({
            title: recipe.title,
            ingredients: recipe.ingredients.map((ing) => ({
              name: ing.name,
              amount: ing.amount,
              unit: ing.unit,
            })),
            instructions: recipe.instructions.map((inst) => ({
              stepNumber: inst.stepNumber,
              text: inst.text,
            })),
            existingIngredients,
          });
        } catch (err) {
          aiErrors += 1;
          console.warn(
            `${progress}: KI-Aufruf fehlgeschlagen (${err instanceof Error ? err.message : String(err)}) – nutze deterministischen Fallback.`,
          );
        }
      }

      const { cleanedRows, diffs } = computeIngredientUpdates(
        recipe.ingredients,
        enrichedItems,
      );

      for (const row of cleanedRows) {
        const trimmed = row.name.trim();
        if (trimmed) {
          afterDistinctNames.add(trimmed.toLowerCase());
          if (!canonicalVocabulary.has(trimmed.toLowerCase())) {
            canonicalVocabulary.set(trimmed.toLowerCase(), trimmed);
          }
        }
      }

      if (diffs.length === 0) {
        console.log(`${progress}: bereits sauber.`);
        continue;
      }

      recipesChanged += 1;
      ingredientsChanged += diffs.length;
      console.log(`${progress}: ${diffs.length} Zutat(en) angepasst:`);
      for (const diff of diffs) {
        const beforeStr = formatIngredientLabel(diff.before);
        const afterStr = formatIngredientLabel(diff.after);
        const normChange =
          diff.before.normalizedName !== diff.after.normalizedName
            ? ` [norm: "${diff.before.normalizedName}" -> "${diff.after.normalizedName}"]`
            : '';
        console.log(`  - "${beforeStr}" -> "${afterStr}"${normChange}`);
      }

      if (options.apply) {
        await prisma.$transaction(
          diffs.map((diff) =>
            prisma.ingredient.update({
              where: { id: diff.id },
              data: {
                name: diff.after.name,
                normalizedName: diff.after.normalizedName,
                amount: diff.after.amount,
                unit: diff.after.unit,
                stepNumber: diff.after.stepNumber,
              },
            }),
          ),
        );
      }
    }

    console.log('\n=== Zusammenfassung ===');
    console.log(`Modus:                 ${options.apply ? 'APPLY (gespeichert)' : 'DRY-RUN (keine Änderungen geschrieben)'}`);
    console.log(`Verarbeitete Rezepte:  ${targetRecipes.length}`);
    console.log(`Rezepte mit Änderung:  ${recipesChanged}`);
    console.log(`Geänderte Zutaten:     ${ingredientsChanged}`);
    if (options.recipeId === null && options.limit === null) {
      console.log(
        `Eindeutige Zutatennamen: ${beforeDistinctNames.size} -> ${afterDistinctNames.size}`,
      );
    }
    console.log(`KI-Fehler (Fallback):  ${aiErrors}`);
    if (!options.apply && ingredientsChanged > 0) {
      console.log(
        '\nHinweis: Zum Anwenden mit --apply ausführen:\n  docker compose exec backend node dist/scripts/clean-existing-ingredients.js --apply',
      );
    }
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  run().catch((err) => {
    console.error('[FATAL] Zutaten-Bereinigung fehlgeschlagen:', err);
    process.exitCode = 1;
  });
}
