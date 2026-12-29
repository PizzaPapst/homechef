import {
  cleanIngredientName,
  isPantryStapleMatch,
  normalizeIngredientName,
  splitComboIngredient,
  stripPreparationSuffixes,
} from './ingredient-normalizer';

describe('ingredient-normalizer (K8)', () => {
  it('normalizes German plurals, synonyms and umlauts consistently', () => {
    expect(normalizeIngredientName('Zwiebeln')).toBe('zwiebel');
    expect(normalizeIngredientName('Tomaten')).toBe('tomate');
    expect(normalizeIngredientName('Eier')).toBe('ei');
    expect(normalizeIngredientName('Kartoffeln')).toBe('kartoffel');
    expect(normalizeIngredientName('Nudeln')).toBe('nudel');
    expect(normalizeIngredientName('Pasta')).toBe('nudel');
    expect(normalizeIngredientName('Rote Linsen')).toBe('rote linse');
    expect(normalizeIngredientName('Olivenöl')).toBe('olivenoel');
    expect(normalizeIngredientName('Sojasoße')).toBe('sojasosse');
    expect(normalizeIngredientName('Äpfel')).toBe('apfel');
    expect(normalizeIngredientName('Möhren')).toBe('karotte');
    expect(normalizeIngredientName('Frische Kirschtomaten')).toBe('tomate');
    expect(normalizeIngredientName('Brauner Zucker')).toBe('zucker');
    expect(normalizeIngredientName('Schwarzer Pfeffer')).toBe('pfeffer');
  });

  it('preserves product-changing modifiers (tomaten, paprika, knoblauch)', () => {
    expect(normalizeIngredientName('stückige Tomaten')).toBe('gehackte tomate');
    expect(normalizeIngredientName('Stückige Tomate')).toBe('gehackte tomate');
    expect(normalizeIngredientName('gehackte Tomaten')).toBe('gehackte tomate');
    expect(normalizeIngredientName('Dosentomaten')).toBe('gehackte tomate');
    expect(normalizeIngredientName('passierte Tomaten')).toBe('passierte tomate');
    expect(normalizeIngredientName('geschälte Tomaten')).toBe('geschaelte tomate');
    expect(normalizeIngredientName('Paprika')).toBe('paprika');
    expect(normalizeIngredientName('Paprikapulver')).toBe('paprikapulver');
    expect(normalizeIngredientName('Knoblauchzehen')).toBe('knoblauch');
    expect(normalizeIngredientName('Knoblauchpulver')).toBe('knoblauchpulver');
    expect(normalizeIngredientName('Knoblauchgranulat')).toBe('knoblauchgranulat');
  });

  it('splits combo ingredients and matches pantry staples accurately', () => {
    const defaultStaples = [
      'Salz',
      'Pfeffer',
      'Olivenöl',
      'Wasser',
      'Zucker',
      'Butter',
    ];

    expect(splitComboIngredient('Salz & Pfeffer')).toEqual(['Salz', 'Pfeffer']);
    expect(splitComboIngredient('Salz und Pfeffer')).toEqual(['Salz', 'Pfeffer']);

    expect(isPantryStapleMatch('Salz & Pfeffer', defaultStaples)).toBe(true);
    expect(isPantryStapleMatch('Salz und Pfeffer', defaultStaples)).toBe(true);
    expect(isPantryStapleMatch('Extra natives Olivenöl', defaultStaples)).toBe(true);
    expect(isPantryStapleMatch('Brauner Zucker', defaultStaples)).toBe(true);
    expect(isPantryStapleMatch('Zitronensaft & Salz', defaultStaples)).toBe(false);
    expect(isPantryStapleMatch('stückige Tomaten', defaultStaples)).toBe(false);
  });

  it('strips comma preparation suffixes while preserving real combos (Ticket 07)', () => {
    expect(stripPreparationSuffixes('Knoblauchzehen, fein gehackt')).toBe(
      'Knoblauchzehen',
    );
    expect(stripPreparationSuffixes('Zwiebel, gewürfelt')).toBe('Zwiebel');
    expect(stripPreparationSuffixes('Ingwer, frisch gerieben')).toBe('Ingwer');
    expect(stripPreparationSuffixes('Salz, Pfeffer')).toBe('Salz, Pfeffer');

    expect(normalizeIngredientName('Knoblauchzehen, fein gehackt')).toBe(
      'knoblauch',
    );
    expect(normalizeIngredientName('Ingwer, frisch gerieben')).toBe('ingwer');
    expect(
      splitComboIngredient('Knoblauchzehen, fein gehackt'),
    ).toEqual(['Knoblauchzehen']);
    expect(splitComboIngredient('Salz, Pfeffer')).toEqual(['Salz', 'Pfeffer']);

    expect(
      isPantryStapleMatch('Knoblauchzehen, fein gehackt', ['Knoblauch']),
    ).toBe(true);
    expect(isPantryStapleMatch('Knoblauchpulver', ['Knoblauch'])).toBe(false);
    expect(isPantryStapleMatch('Salz, Pfeffer', ['Salz', 'Pfeffer'])).toBe(
      true,
    );
    expect(isPantryStapleMatch('Salz, Pfeffer', ['Salz'])).toBe(false);
  });

  it('strips flour type numbers and egg sizes so Weizenmehl Typ 405 normalizes to mehl', () => {
    expect(stripPreparationSuffixes('Weizenmehl, Typ 405')).toBe('Weizenmehl');
    expect(stripPreparationSuffixes('Mehl, Typ 405')).toBe('Mehl');
    expect(stripPreparationSuffixes('Eier, Gr. M')).toBe('Eier');

    expect(normalizeIngredientName('Weizenmehl, Typ 405')).toBe('mehl');
    expect(normalizeIngredientName('Weizenmehl Type 550')).toBe('mehl');
    expect(normalizeIngredientName('Mehl, Typ 405')).toBe('mehl');
    expect(normalizeIngredientName('Mehl (Typ 405)')).toBe('mehl');
    expect(normalizeIngredientName('Roggenmehl, Typ 1150')).toBe('roggenmehl');
    expect(normalizeIngredientName('Dinkelmehl Type 630')).toBe('dinkelmehl');
    expect(normalizeIngredientName('Paniermehl')).toBe('paniermehl');
    expect(normalizeIngredientName('Eier, Gr. M')).toBe('ei');
    expect(normalizeIngredientName('Eier Größe L')).toBe('ei');
  });

  it('strips general purpose/usage comma suffixes like "zum Arbeiten", "zum Bestäuben", "für die Form" while keeping comma combos', () => {
    expect(stripPreparationSuffixes('Mehl, zum Arbeiten')).toBe('Mehl');
    expect(stripPreparationSuffixes('Puderzucker, zum Bestäuben')).toBe(
      'Puderzucker',
    );
    expect(stripPreparationSuffixes('Butter, für die Form')).toBe('Butter');
    expect(stripPreparationSuffixes('Mehl, gesiebt, zum Ausrollen')).toBe(
      'Mehl',
    );
    expect(stripPreparationSuffixes('Äpfel, ohne Schale')).toBe('Äpfel');
    expect(stripPreparationSuffixes('Zitrone, aus biologischem Anbau')).toBe(
      'Zitrone',
    );
    expect(stripPreparationSuffixes('Knoblauch, nach Belieben')).toBe(
      'Knoblauch',
    );
    expect(stripPreparationSuffixes('Sahne, steif geschlagen')).toBe('Sahne');

    expect(normalizeIngredientName('Mehl, zum Arbeiten')).toBe('mehl');
    expect(normalizeIngredientName('Puderzucker, zum Bestäuben')).toBe(
      'puderzucker',
    );
    expect(normalizeIngredientName('Butter, für die Form')).toBe('butter');

    // Real comma-separated combo ingredients remain intact
    expect(stripPreparationSuffixes('Salz, Pfeffer')).toBe('Salz, Pfeffer');
    expect(stripPreparationSuffixes('Zucker, Zimt')).toBe('Zucker, Zimt');
    expect(splitComboIngredient('Salz, Pfeffer')).toEqual(['Salz', 'Pfeffer']);
    expect(splitComboIngredient('Zucker, Zimt')).toEqual(['Zucker', 'Zimt']);
  });

  it('cleans supermarket brands, (e)/(n) artifacts and slash-plural packaging units during import (Ticket 02)', () => {
    expect(cleanIngredientName('1 Stange REWE Regional Lauch')).toBe(
      '1 Stange Lauch',
    );
    expect(
      cleanIngredientName('400 g REWE Regional Kartoffeln (vorwiegend festkochend)'),
    ).toBe('400 g Kartoffeln (vorwiegend festkochend)');
    expect(cleanIngredientName('REWE Bio Kohlrabi')).toBe('Kohlrabi');
    expect(cleanIngredientName('REWE Beste Wahl Schlagsahne')).toBe(
      'Schlagsahne',
    );
    expect(cleanIngredientName('REWE Feine Welt Olivenöl')).toBe('Olivenöl');
    expect(cleanIngredientName('EDEKA Bio Möhren')).toBe('Möhren');
    expect(cleanIngredientName('500 g Gut & Günstig Quark')).toBe('500 g Quark');
    expect(cleanIngredientName('250 g K-Classic Butter')).toBe('250 g Butter');
    expect(cleanIngredientName('1 Packung ja! Sahne')).toBe('1 Packung Sahne');
    expect(cleanIngredientName('1 Becher ja!, frisch')).toBe('1 Becher, frisch');
    expect(cleanIngredientName('Soja! Sauce')).toBe('Soja! Sauce');

    expect(cleanIngredientName('1 kl. Dose/n Kidneybohnen (ca. 400 g)')).toBe(
      '1 Dose Kidneybohnen (ca. 400 g)',
    );
    expect(cleanIngredientName('2 Stange/n Lauch')).toBe('2 Stange Lauch');
    expect(cleanIngredientName('3 Zweig/e Rosmarin')).toBe('3 Zweig Rosmarin');
    expect(cleanIngredientName('2 Blatt/Blätter Lorbeer')).toBe(
      '2 Blatt Lorbeer',
    );
    expect(cleanIngredientName('1 Glas/Gläser Pesto')).toBe('1 Glas Pesto');
    expect(cleanIngredientName('2 Stück(e) Zwiebeln')).toBe('2 Stück Zwiebeln');
    expect(cleanIngredientName('1 Dose(n) Mais')).toBe('1 Dose Mais');
  });

  it('supports "Zutat, Zusatz" canonical form while preserving product-changing tomato variants and stripping demand/usage clauses', () => {
    expect(stripPreparationSuffixes('Paprika, rot')).toBe('Paprika, rot');
    expect(stripPreparationSuffixes('Paprika, gelb')).toBe('Paprika, gelb');
    expect(stripPreparationSuffixes('Spitzpaprika, rot')).toBe('Spitzpaprika, rot');
    expect(stripPreparationSuffixes('Tomaten, stückig')).toBe('Tomaten, stückig');
    expect(stripPreparationSuffixes('Tomaten, passiert')).toBe('Tomaten, passiert');
    expect(stripPreparationSuffixes('Tomaten, gehackt')).toBe('Tomaten, gehackt');
    expect(stripPreparationSuffixes('Tomaten, geschält')).toBe('Tomaten, geschält');
    expect(stripPreparationSuffixes('Tomaten, getrocknet')).toBe('Tomaten, getrocknet');

    expect(normalizeIngredientName('Tomaten, stückig')).toBe('gehackte tomate');
    expect(normalizeIngredientName('Tomaten, gehackt')).toBe('gehackte tomate');
    expect(normalizeIngredientName('Tomaten, passiert')).toBe('passierte tomate');
    expect(normalizeIngredientName('Tomaten, geschält')).toBe('geschaelte tomate');
    expect(normalizeIngredientName('Tomaten, getrocknet')).toBe('getrocknete tomate');
    expect(normalizeIngredientName('Linsen, rot')).toBe('rote linse');
    expect(normalizeIngredientName('Paprika, rot')).toBe('paprika rot');
    expect(normalizeIngredientName('Gouda, gerieben')).toBe('gouda');

    expect(cleanIngredientName('Salz, nach Bedarf')).toBe('Salz');
    expect(cleanIngredientName('Pfeffer nach Geschmack')).toBe('Pfeffer');
    expect(cleanIngredientName('Mehl, zum Arbeiten')).toBe('Mehl');
    expect(cleanIngredientName('Puderzucker, zum Bestäuben')).toBe('Puderzucker');
    expect(cleanIngredientName('Butter, für die Form')).toBe('Butter');
    expect(cleanIngredientName('Paprika, rot')).toBe('Paprika, rot');
  });
});
