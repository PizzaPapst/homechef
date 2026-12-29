import {
  normalizeShoppingUnit,
  tryMergeAmounts,
} from './shopping-aggregator';

describe('shopping-aggregator (K10)', () => {
  it('normalizes known German and English unit aliases and preserves custom units', () => {
    expect(normalizeShoppingUnit('Stück')).toBe('Stk.');
    expect(normalizeShoppingUnit('Stücke')).toBe('Stk.');
    expect(normalizeShoppingUnit('Stk')).toBe('Stk.');
    expect(normalizeShoppingUnit('Esslöffel')).toBe('EL');
    expect(normalizeShoppingUnit('el.')).toBe('EL');
    expect(normalizeShoppingUnit('Teelöffel')).toBe('TL');
    expect(normalizeShoppingUnit('tl.')).toBe('TL');
    expect(normalizeShoppingUnit('Zehen')).toBe('Zehe');
    expect(normalizeShoppingUnit('Dosen')).toBe('Dose');
    expect(normalizeShoppingUnit('Päckchen')).toBe('Pck.');
    expect(normalizeShoppingUnit('Scheiben')).toBe('Scheibe');
    expect(normalizeShoppingUnit('Becher')).toBe('Becher');
    expect(normalizeShoppingUnit('Stangen')).toBe('Stange');
    expect(normalizeShoppingUnit('Stange/n')).toBe('Stange');
    expect(normalizeShoppingUnit('kl. Dose/n')).toBe('Dose');
    expect(normalizeShoppingUnit('kl. Dose')).toBe('Dose');
    expect(normalizeShoppingUnit('gr. Dose/n')).toBe('Dose');
    expect(normalizeShoppingUnit('Dose(n)')).toBe('Dose');
    expect(normalizeShoppingUnit('Zweige')).toBe('Zweig');
    expect(normalizeShoppingUnit('Zweig/e')).toBe('Zweig');
    expect(normalizeShoppingUnit('Blätter')).toBe('Blatt');
    expect(normalizeShoppingUnit('Blatt/Blätter')).toBe('Blatt');
    expect(normalizeShoppingUnit('Blatt/Blaetter')).toBe('Blatt');
    expect(normalizeShoppingUnit('Gläser')).toBe('Glas');
    expect(normalizeShoppingUnit('Glas/Gläser')).toBe('Glas');
    expect(normalizeShoppingUnit('Glas/Glaeser')).toBe('Glas');
    expect(normalizeShoppingUnit('Köpfe')).toBe('Kopf');
    expect(normalizeShoppingUnit('Knollen')).toBe('Knolle');
    expect(normalizeShoppingUnit('Bünde')).toBe('Bund');
    expect(normalizeShoppingUnit('Kugel')).toBe('Kugel');
    expect(normalizeShoppingUnit('Handvoll')).toBe('Handvoll');
    expect(normalizeShoppingUnit('  ')).toBeNull();
  });

  it('adds identical units and alias-equivalent units', () => {
    expect(tryMergeAmounts(400, 'g', 400, 'g')).toEqual({
      compatible: true,
      amount: 800,
      unit: 'g',
    });

    expect(tryMergeAmounts(1, 'Stk.', 2, 'Stück')).toEqual({
      compatible: true,
      amount: 3,
      unit: 'Stk.',
    });

    expect(tryMergeAmounts(2, 'Zehe', 2, 'Zehen')).toEqual({
      compatible: true,
      amount: 4,
      unit: 'Zehe',
    });
  });

  it('converts and adds g <-> kg and ml <-> l', () => {
    expect(tryMergeAmounts(500, 'g', 1.5, 'kg')).toEqual({
      compatible: true,
      amount: 2000,
      unit: 'g',
    });

    expect(tryMergeAmounts(1, 'l', 250, 'ml')).toEqual({
      compatible: true,
      amount: 1250,
      unit: 'ml',
    });
  });

  it('keeps incompatible units separate', () => {
    const res = tryMergeAmounts(1, 'Dose', 400, 'g');
    expect(res.compatible).toBe(false);
  });

  it('handles nullable amounts cleanly when units match', () => {
    expect(tryMergeAmounts(null, null, null, null)).toEqual({
      compatible: true,
      amount: null,
      unit: null,
    });
    expect(tryMergeAmounts(null, 'g', 250, 'g')).toEqual({
      compatible: true,
      amount: 250,
      unit: 'g',
    });
  });
});
