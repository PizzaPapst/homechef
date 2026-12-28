import {
  DEFAULT_FALLBACK_RECIPE_IMAGE,
  selectFallbackRecipeImage,
} from './recipe-fallback-image';

describe('selectFallbackRecipeImage', () => {
  it('ordnet alle 13 Kategorien deterministisch den richtigen Fallback-Bildern zu', () => {
    expect(selectFallbackRecipeImage({ title: 'Tomaten-Spaghetti' })).toBe(
      '/images/fallbacks/pasta.png',
    );
    expect(selectFallbackRecipeImage({ title: 'Cremiges Pilz-Risotto' })).toBe(
      '/images/fallbacks/reis.png',
    );
    expect(selectFallbackRecipeImage({ title: 'Kürbissuppe' })).toBe(
      '/images/fallbacks/suppe.png',
    );
    expect(selectFallbackRecipeImage({ title: 'Burrata-Tannenbaum' })).toBe(
      '/images/fallbacks/salat.png',
    );
    expect(selectFallbackRecipeImage({ title: 'Marzipankissen' })).toBe(
      '/images/fallbacks/backen.png',
    );
    expect(selectFallbackRecipeImage({ title: 'Klassisches Tiramisu' })).toBe(
      '/images/fallbacks/dessert.png',
    );
    expect(selectFallbackRecipeImage({ title: 'Fluffige Pfannkuchen' })).toBe(
      '/images/fallbacks/fruehstueck.png',
    );
    expect(selectFallbackRecipeImage({ title: 'Kartoffel-Brokkoli-Auflauf' })).toBe(
      '/images/fallbacks/ofen.png',
    );
    expect(selectFallbackRecipeImage({ title: 'Bunte Gemüsepfanne' })).toBe(
      '/images/fallbacks/pfanne.png',
    );
    expect(selectFallbackRecipeImage({ title: 'Weihnachtsente klassisch' })).toBe(
      '/images/fallbacks/fleisch.png',
    );
    expect(selectFallbackRecipeImage({ title: 'Gebratenes Lachsfilet' })).toBe(
      '/images/fallbacks/fisch.png',
    );
    expect(selectFallbackRecipeImage({ title: 'Hausgemachter Eistee' })).toBe(
      '/images/fallbacks/getraenk.png',
    );
    expect(selectFallbackRecipeImage({ title: 'Unbekanntes Spezialgericht' })).toBe(
      DEFAULT_FALLBACK_RECIPE_IMAGE,
    );
  });

  it('behandelt zusammengesetzte Begriffe und Wortgrenzen korrekt ohne Fehlmatches', () => {
    // Eistee darf nicht als Eis (dessert) matchen
    expect(selectFallbackRecipeImage({ title: 'Eistee mit Zitrone' })).toBe(
      '/images/fallbacks/getraenk.png',
    );
    // Linsensuppe -> suppe (nicht allgemeiner Linsen-Treffer)
    expect(selectFallbackRecipeImage({ title: 'Linsensuppe' })).toBe(
      '/images/fallbacks/suppe.png',
    );
    // Gemüse-Nudelpfanne -> pasta (höhere Präzedenz vor pfanne/gemuese)
    expect(selectFallbackRecipeImage({ title: 'Gemüse-Nudelpfanne' })).toBe(
      '/images/fallbacks/pasta.png',
    );
    // Ofengemüse -> ofen (höhere Präzedenz vor pfanne/gemuese)
    expect(selectFallbackRecipeImage({ title: 'Ofengemüse mit Feta' })).toBe(
      '/images/fallbacks/ofen.png',
    );
    // Flammkuchen & Miniflammkuchen -> ofen (dürfen nicht über *kuchen in backen landen)
    expect(selectFallbackRecipeImage({ title: 'Elsässer Flammkuchen' })).toBe(
      '/images/fallbacks/ofen.png',
    );
    expect(selectFallbackRecipeImage({ title: 'Miniflammkuchen' })).toBe(
      '/images/fallbacks/ofen.png',
    );
    // Rinderbraten mit Bratensaft -> fleisch (Bratensaft darf nicht als Getränk matchen)
    expect(selectFallbackRecipeImage({ title: 'Rinderbraten mit Bratensaft' })).toBe(
      '/images/fallbacks/fleisch.png',
    );
    // Eis-Komposita -> dessert
    expect(selectFallbackRecipeImage({ title: 'Schokoladeneis' })).toBe(
      '/images/fallbacks/dessert.png',
    );
    expect(selectFallbackRecipeImage({ title: 'Spaghettieis' })).toBe(
      '/images/fallbacks/dessert.png',
    );
    // "al dente" darf nicht auf "ente" (fleisch) matchen
    expect(selectFallbackRecipeImage({ title: 'Gemüse al dente' })).toBe(
      '/images/fallbacks/pfanne.png',
    );
    expect(selectFallbackRecipeImage({ title: 'Al dente gegart' })).toBe(
      '/images/fallbacks/allgemein.png',
    );
    // "Prise Salz" darf nicht auf "reis" matchen
    expect(selectFallbackRecipeImage({ title: 'Prise Salz' })).toBe(
      '/images/fallbacks/allgemein.png',
    );
    // "Erfrischend" darf nicht auf "fisch" matchen
    expect(selectFallbackRecipeImage({ title: 'Erfrischende Zitronen-Note' })).toBe(
      '/images/fallbacks/allgemein.png',
    );
    expect(selectFallbackRecipeImage({ title: 'Erfrischendes Wasser' })).toBe(
      '/images/fallbacks/allgemein.png',
    );
    // Weitere Komposita & False-Positive-Fallen
    expect(selectFallbackRecipeImage({ title: 'Kartoffelsuppe' })).toBe(
      '/images/fallbacks/suppe.png',
    );
    expect(selectFallbackRecipeImage({ title: 'Gulaschsuppe' })).toBe(
      '/images/fallbacks/suppe.png',
    );
    expect(selectFallbackRecipeImage({ title: 'Rinderbraten' })).toBe(
      '/images/fallbacks/fleisch.png',
    );
    expect(selectFallbackRecipeImage({ title: 'Käsekuchen' })).toBe(
      '/images/fallbacks/backen.png',
    );
    expect(selectFallbackRecipeImage({ title: 'Vanilleeis' })).toBe(
      '/images/fallbacks/dessert.png',
    );
    expect(selectFallbackRecipeImage({ title: 'Pasta al dente' })).toBe(
      '/images/fallbacks/pasta.png',
    );
    expect(selectFallbackRecipeImage({ title: 'Preiswertes Gericht' })).toBe(
      '/images/fallbacks/allgemein.png',
    );
    expect(selectFallbackRecipeImage({ title: 'Studentenfutter' })).toBe(
      '/images/fallbacks/allgemein.png',
    );
    expect(selectFallbackRecipeImage({ title: 'Enten?' })).toBe(
      '/images/fallbacks/fleisch.png',
    );
    expect(selectFallbackRecipeImage({ title: 'Zutaten?' })).toBe(
      '/images/fallbacks/allgemein.png',
    );
    expect(selectFallbackRecipeImage({ title: 'Speiseöl' })).toBe(
      '/images/fallbacks/allgemein.png',
    );
    expect(selectFallbackRecipeImage({ title: 'Bratöl' })).toBe(
      '/images/fallbacks/allgemein.png',
    );
    expect(selectFallbackRecipeImage({ title: 'Brokkoli' })).toBe(
      '/images/fallbacks/allgemein.png',
    );
  });

  it('normalisiert Umlaute und Diakritika korrekt', () => {
    expect(selectFallbackRecipeImage({ title: 'Crème Brûlée' })).toBe(
      '/images/fallbacks/dessert.png',
    );
    expect(selectFallbackRecipeImage({ title: 'Käsespätzle' })).toBe(
      '/images/fallbacks/pasta.png',
    );
    expect(selectFallbackRecipeImage({ title: 'Rührei mit Schnittlauch' })).toBe(
      '/images/fallbacks/fruehstueck.png',
    );
    // NFD-zerlegte Unicode-Umlaute
    expect(selectFallbackRecipeImage({ title: 'Ka\u0308sespa\u0308tzle' })).toBe(
      '/images/fallbacks/pasta.png',
    );
    expect(selectFallbackRecipeImage({ title: 'Ha\u0308hnchen' })).toBe(
      '/images/fallbacks/fleisch.png',
    );
    expect(selectFallbackRecipeImage({ title: 'Pla\u0308tzchen' })).toBe(
      '/images/fallbacks/backen.png',
    );
    expect(selectFallbackRecipeImage({ title: 'Ru\u0308hrei' })).toBe(
      '/images/fallbacks/fruehstueck.png',
    );
  });

  it('priorisiert Titel vor Beschreibung und Beschreibung vor Zutaten', () => {
    expect(
      selectFallbackRecipeImage({
        title: 'Kürbissuppe',
        description: 'Dazu passt frisches Brot und Steak',
        ingredients: ['Spaghetti', 'Lachs'],
      }),
    ).toBe('/images/fallbacks/suppe.png');

    expect(
      selectFallbackRecipeImage({
        title: 'Omas Geheimrezept',
        description: 'Ein herrlich cremiges Risotto für kalte Tage',
        ingredients: ['Hähnchenbrust'],
      }),
    ).toBe('/images/fallbacks/reis.png');

    expect(
      selectFallbackRecipeImage({
        title: 'Festtags-Spezial',
        description: 'Schnell zubereitet',
        ingredients: [{ name: '500 g Kabeljau' }, 'Zitrone'],
      }),
    ).toBe('/images/fallbacks/fisch.png');
  });

  it('gibt für leere, fehlende oder null-Eingaben den Standard-Fallback zurück', () => {
    expect(selectFallbackRecipeImage()).toBe('/images/fallbacks/allgemein.png');
    expect(selectFallbackRecipeImage(null)).toBe('/images/fallbacks/allgemein.png');
    expect(selectFallbackRecipeImage({ title: '   ', description: '', ingredients: [] })).toBe(
      '/images/fallbacks/allgemein.png',
    );
  });
});
