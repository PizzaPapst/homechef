import {
  convertIngredientUnit,
  convertRecipeUnits,
  convertTemperatureInText,
  detectUnitSystem,
  scaleAmount,
} from './unit-converter';

describe('unit-converter (K13)', () => {
  describe('IMPERIAL -> METRIC', () => {
    it('converts dry cups with ingredient-specific density factors', () => {
      expect(
        convertIngredientUnit(
          { name: 'Mehl', normalizedName: 'mehl', amount: 1.5, unit: 'cups' },
          'METRIC',
        ),
      ).toMatchObject({ amount: 180, unit: 'g' });

      expect(
        convertIngredientUnit(
          { name: 'Zucker', normalizedName: 'zucker', amount: 0.5, unit: 'cup' },
          'METRIC',
        ),
      ).toMatchObject({ amount: 100, unit: 'g' });

      expect(
        convertIngredientUnit(
          {
            name: 'Schokodrops',
            normalizedName: 'schokodrops',
            amount: 0.5,
            unit: 'cup',
          },
          'METRIC',
        ),
      ).toMatchObject({ amount: 85, unit: 'g' });

      expect(
        convertIngredientUnit(
          { name: 'Butter', normalizedName: 'butter', amount: 1, unit: 'cup' },
          'METRIC',
        ),
      ).toMatchObject({ amount: 225, unit: 'g' });

      expect(
        convertIngredientUnit(
          { name: 'Käse', normalizedName: 'kaese', amount: 1, unit: 'cup' },
          'METRIC',
        ),
      ).toMatchObject({ amount: 110, unit: 'g' });
    });

    it('converts liquid cups to ml (240 ml per cup)', () => {
      expect(
        convertIngredientUnit(
          { name: 'Milch', normalizedName: 'milch', amount: 1.25, unit: 'cups' },
          'METRIC',
        ),
      ).toMatchObject({ amount: 300, unit: 'ml' });
    });

    it('converts tbsp -> EL and tsp -> TL with 1:1 factor', () => {
      expect(
        convertIngredientUnit(
          { name: 'Zucker', normalizedName: 'zucker', amount: 2, unit: 'tbsp' },
          'METRIC',
        ),
      ).toMatchObject({ amount: 2, unit: 'EL' });

      expect(
        convertIngredientUnit(
          {
            name: 'Backpulver',
            normalizedName: 'backpulver',
            amount: 1.5,
            unit: 'tsp',
          },
          'METRIC',
        ),
      ).toMatchObject({ amount: 1.5, unit: 'TL' });
    });

    it('converts oz, fl oz, and lb to g / ml', () => {
      expect(
        convertIngredientUnit(
          { name: 'Schokolade', normalizedName: 'schokolade', amount: 4, unit: 'oz' },
          'METRIC',
        ),
      ).toMatchObject({ amount: 113, unit: 'g' });

      expect(
        convertIngredientUnit(
          { name: 'Wasser', normalizedName: 'wasser', amount: 4, unit: 'fl oz' },
          'METRIC',
        ),
      ).toMatchObject({ amount: 120, unit: 'ml' });

      expect(
        convertIngredientUnit(
          { name: 'Kartoffeln', normalizedName: 'kartoffel', amount: 1, unit: 'lb' },
          'METRIC',
        ),
      ).toMatchObject({ amount: 454, unit: 'g' });
    });

    it('converts °F to °C in instruction texts', () => {
      expect(
        convertTemperatureInText('Backofen auf 375 °F vorheizen.', 'METRIC'),
      ).toBe('Backofen auf 191 °C vorheizen.');
      expect(
        convertTemperatureInText('Bake at 400F for 20 min.', 'METRIC'),
      ).toBe('Bake at 204 °C for 20 min.');
    });
  });

  describe('METRIC -> IMPERIAL', () => {
    it('converts g, kg, ml, l, EL, TL, and °C to US units', () => {
      expect(
        convertIngredientUnit(
          { name: 'Feta', normalizedName: 'feta', amount: 200, unit: 'g' },
          'IMPERIAL',
        ),
      ).toMatchObject({ amount: 7.1, unit: 'oz' });

      expect(
        convertIngredientUnit(
          { name: 'Kartoffeln', normalizedName: 'kartoffel', amount: 500, unit: 'g' },
          'IMPERIAL',
        ),
      ).toMatchObject({ amount: 1.1, unit: 'lb' });

      expect(
        convertIngredientUnit(
          { name: 'Mehl', normalizedName: 'mehl', amount: 1, unit: 'kg' },
          'IMPERIAL',
        ),
      ).toMatchObject({ amount: 2.2, unit: 'lb' });

      expect(
        convertIngredientUnit(
          { name: 'Milch', normalizedName: 'milch', amount: 240, unit: 'ml' },
          'IMPERIAL',
        ),
      ).toMatchObject({ amount: 1, unit: 'cups' });

      expect(
        convertIngredientUnit(
          { name: 'Zitronensaft', normalizedName: 'zitronensaft', amount: 30, unit: 'ml' },
          'IMPERIAL',
        ),
      ).toMatchObject({ amount: 2, unit: 'tbsp' });

      expect(
        convertIngredientUnit(
          { name: 'Olivenöl', normalizedName: 'olivenoel', amount: 3, unit: 'EL' },
          'IMPERIAL',
        ),
      ).toMatchObject({ amount: 3, unit: 'tbsp' });

      expect(
        convertIngredientUnit(
          { name: 'Currypulver', normalizedName: 'currypulver', amount: 2, unit: 'TL' },
          'IMPERIAL',
        ),
      ).toMatchObject({ amount: 2, unit: 'tsp' });

      expect(
        convertTemperatureInText('Alles 25 Minuten bei 200 °C backen.', 'IMPERIAL'),
      ).toBe('Alles 25 Minuten bei 392 °F backen.');
    });

    it('keeps neutral units untouched in both systems', () => {
      const egg = { name: 'Eier', normalizedName: 'ei', amount: 2, unit: 'Stk.' };
      expect(convertIngredientUnit(egg, 'METRIC')).toMatchObject({ amount: 2, unit: 'Stk.' });
      expect(convertIngredientUnit(egg, 'IMPERIAL')).toMatchObject({ amount: 2, unit: 'Stk.' });
    });
  });

  describe('convertRecipeUnits & detectUnitSystem', () => {
    it('detects IMPERIAL and converts full recipe to METRIC', () => {
      const ingredients = [
        { name: 'Mehl', normalizedName: 'mehl', amount: 1.5, unit: 'cups' },
        { name: 'Zucker', normalizedName: 'zucker', amount: 2, unit: 'tbsp' },
      ];
      const instructions = [{ stepNumber: 1, text: 'Bei 375 °F backen.' }];

      expect(detectUnitSystem(ingredients, instructions)).toBe('IMPERIAL');
      const res = convertRecipeUnits(ingredients, instructions, 'METRIC');
      expect(res.detectedUnitSystem).toBe('IMPERIAL');
      expect(res.appliedUnitSystem).toBe('METRIC');
      expect(res.convertedFromOriginal).toBe(true);
      expect(res.ingredients[0]).toMatchObject({ amount: 180, unit: 'g' });
      expect(res.ingredients[1]).toMatchObject({ amount: 2, unit: 'EL' });
      expect(res.instructions[0].text).toBe('Bei 191 °C backen.');
    });
  });

  describe('scaleAmount', () => {
    it('scales amounts cleanly and handles null', () => {
      expect(scaleAmount(400, 4, 2)).toBe(200);
      expect(scaleAmount(250, 2, 3)).toBe(375);
      expect(scaleAmount(1, 3, 2)).toBe(0.67);
      expect(scaleAmount(null, 2, 4)).toBeNull();
    });
  });
});
