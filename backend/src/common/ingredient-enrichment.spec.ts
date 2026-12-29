import {
  applyEnrichedIngredientItems,
  normalizeExistingIngredientVocabulary,
} from './ingredient-enrichment';
import {
  computeIngredientUpdates,
  parseCliArgs,
} from '../scripts/clean-existing-ingredients';

describe('ingredient-enrichment & clean-existing-ingredients (Ticket V4-07)', () => {
  it('deduplicates and caps existing ingredient vocabulary case-insensitively', () => {
    const vocab = normalizeExistingIngredientVocabulary(
      ['Spitzpaprika, rot', '  spitzpaprika, rot ', 'Mehl', '', 'Lauch', 'Lauch'],
      3,
    );
    expect(vocab).toEqual(['Spitzpaprika, rot', 'Mehl', 'Lauch']);
  });

  it('maps AI-cleaned items by index, applies unit & deterministic normalization, and aligns vocabulary', () => {
    const raw = [
      {
        id: 10,
        name: 'Stange REWE Regional Lauch',
        normalizedName: 'stange rewe regional lauch',
        amount: 1,
        unit: null,
        stepNumber: null,
        orderIndex: 0,
      },
      {
        id: 11,
        name: 'rote Spitzpaprika',
        normalizedName: 'rote spitzpaprika',
        amount: 2,
        unit: 'Stück',
        stepNumber: 1,
        orderIndex: 1,
      },
      {
        id: 12,
        name: 'kl. Dose/n Kidneybohnen (ca. 400 g)',
        normalizedName: 'kl dose n kidneybohnen',
        amount: 1,
        unit: null,
        stepNumber: null,
        orderIndex: 2,
      },
    ];

    const enriched = [
      { index: 0, name: 'Lauch', amount: 1, unit: 'Stangen', stepNumber: 1 },
      {
        index: 1,
        name: 'Spitzpaprika, rot',
        amount: 2,
        unit: 'Stk.',
        stepNumber: 2, // existing stepNumber (1) must be preserved
      },
      { index: 2, name: 'Kidneybohnen', amount: 400, unit: 'g', stepNumber: 2 },
    ];

    const { cleanedRows, diffs } = computeIngredientUpdates(raw, enriched);

    expect(cleanedRows.map((r) => ({
      name: r.name,
      normalizedName: r.normalizedName,
      amount: r.amount,
      unit: r.unit,
      stepNumber: r.stepNumber,
    }))).toEqual([
      { name: 'Lauch', normalizedName: 'lauch', amount: 1, unit: 'Stange', stepNumber: 1 },
      {
        name: 'Spitzpaprika, rot',
        normalizedName: 'spitzpaprika rot',
        amount: 2,
        unit: 'Stk.',
        stepNumber: 1,
      },
      { name: 'Kidneybohnen', normalizedName: 'kidneybohne', amount: 400, unit: 'g', stepNumber: 2 },
    ]);
    expect(diffs).toHaveLength(3);
  });

  it('falls back safely to deterministic cleaning when enrichedItems is empty', () => {
    const result = applyEnrichedIngredientItems(
      [
        {
          name: 'REWE Regional Kohlrabi',
          amount: 200,
          unit: 'gr',
          stepNumber: null,
          orderIndex: 0,
        },
      ],
      [],
    );

    expect(result[0]).toMatchObject({
      name: 'Kohlrabi',
      normalizedName: 'kohlrabi',
      amount: 200,
      unit: 'g',
      stepNumber: null,
    });
  });

  it('parses CLI flags safely (defaults to dry-run + AI enabled)', () => {
    expect(parseCliArgs([])).toEqual({
      apply: false,
      useAi: true,
      limit: null,
      recipeId: null,
    });
    expect(parseCliArgs(['--apply', '--no-ai', '--limit=10', '--recipe-id=42'])).toEqual({
      apply: true,
      useAi: false,
      limit: 10,
      recipeId: 42,
    });
  });
});
