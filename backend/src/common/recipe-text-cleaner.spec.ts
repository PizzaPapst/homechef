import {
  cleanRecipeDescription,
  cleanRecipeTitle,
  decodeHtmlEntities,
} from './recipe-text-cleaner';

describe('recipe-text-cleaner (Ticket 06)', () => {
  describe('decodeHtmlEntities', () => {
    it('decodes named, numeric and double-encoded HTML entities and collapses whitespace', () => {
      expect(decodeHtmlEntities('Love &amp; Lemons &quot;Lasagna&quot;')).toBe(
        'Love & Lemons "Lasagna"',
      );
      expect(decodeHtmlEntities('Oma&#39;s Apfelkuchen &ndash; lecker&nbsp;&amp;&nbsp;einfach')).toBe(
        "Oma's Apfelkuchen – lecker & einfach",
      );
      expect(decodeHtmlEntities('K&auml;sesp&auml;tzle mit R&ouml;stzwiebeln &#x26; Pfeffer')).toBe(
        'Käsespätzle mit Röstzwiebeln & Pfeffer',
      );
      expect(decodeHtmlEntities('Tomaten&amp;amp;Basilikum   Pasta')).toBe(
        'Tomaten&Basilikum Pasta',
      );
      expect(
        decodeHtmlEntities('Cr&egrave;me br&ucirc;l&eacute;e, Saut&eacute;, &Eacute;clair &amp; Salade Ni&ccedil;oise &agrave; la maison &ecirc;tre'),
      ).toBe('Crème brûlée, Sauté, Éclair & Salade Niçoise à la maison être');
    });
  });

  describe('cleanRecipeTitle', () => {
    it('strips SEO, portal and author suffixes right-to-left for real examples', () => {
      expect(cleanRecipeTitle('Lasagne Rezept - wie beim Italiener')).toBe('Lasagne');
      expect(cleanRecipeTitle('Spaghetti Bolognese – einfach und lecker')).toBe(
        'Spaghetti Bolognese',
      );
      expect(cleanRecipeTitle('Gnocchi Auflauf - einfach - von eufu99')).toBe(
        'Gnocchi Auflauf',
      );
      expect(cleanRecipeTitle('Cremige Tomatensuppe | Chefkoch.de')).toBe(
        'Cremige Tomatensuppe',
      );
      expect(cleanRecipeTitle('Pad Thai | Kochbar.de - schnell &amp; lecker')).toBe(
        'Pad Thai',
      );
    });

    it('strips leading and trailing redundant Rezept / Grundrezept / Original markers', () => {
      expect(cleanRecipeTitle('Lasagne Rezept')).toBe('Lasagne');
      expect(cleanRecipeTitle('Original Lasagne Rezept')).toBe('Lasagne');
      expect(cleanRecipeTitle('Grundrezept Pfannkuchen')).toBe('Pfannkuchen');
      expect(cleanRecipeTitle('Rezept: Shakshuka')).toBe('Shakshuka');
    });

    it('preserves hyphenated dish names and legitimate descriptors', () => {
      expect(cleanRecipeTitle('One-Pot Zitronen-Pasta')).toBe('One-Pot Zitronen-Pasta');
      expect(cleanRecipeTitle('Rotes Linsencurry - vegan mit Kokosmilch')).toBe(
        'Rotes Linsencurry - vegan mit Kokosmilch',
      );
    });

    it('guards against empty titles when only markers are passed', () => {
      expect(cleanRecipeTitle('Original Rezept')).toBe('Original Rezept');
      expect(cleanRecipeTitle('   ')).toBe('Importiertes Rezept');
    });
  });

  describe('cleanRecipeDescription', () => {
    it('removes redundant intro prefixes, fluff/SEO sentences and keeps concise factual description', () => {
      const chefkochDesc =
        'Original Lasagne Rezept: klassisch geschichtet mit Bolognese, cremiger Béchamel und Parmesan. Gelingsicher, auch für Kochanfänger mit Tipps zum Vorbereiten. Der Chefkoch-Klassiker seit 2007.';
      expect(cleanRecipeDescription(chefkochDesc)).toBe(
        'Klassisch geschichtet mit Bolognese, cremiger Béchamel und Parmesan.',
      );
    });

    it('keeps up to 2 short factual sentences when total length is compact', () => {
      const desc =
        'Würziges Linsencurry mit Kokosmilch. Perfekt als schnelles Feierabendgericht. Jetzt ausprobieren und bewerten!';
      expect(cleanRecipeDescription(desc)).toBe(
        'Würziges Linsencurry mit Kokosmilch. Perfekt als schnelles Feierabendgericht.',
      );
    });

    it('decodes HTML entities and returns null when only fluff remains', () => {
      expect(
        cleanRecipeDescription(
          'Der Chefkoch-Klassiker seit 2010! Gelingsicher für Kochanfänger &amp; jetzt ausprobieren.',
        ),
      ).toBeNull();
      expect(cleanRecipeDescription(null)).toBeNull();
      expect(cleanRecipeDescription('   ')).toBeNull();
    });

    it('truncates overly long single factual sentences cleanly at word boundary', () => {
      const longSentence =
        'Cremige Pasta mit langsam geschmorten Kirschtomaten, frischem Basilikum, geröstetem Knoblauch, extra nativem Olivenöl, cremigem Ricotta und frisch geriebenem Parmesan aus der Pfanne.';
      const cleaned = cleanRecipeDescription(longSentence);
      expect(cleaned).not.toBeNull();
      expect(cleaned!.length).toBeLessThanOrEqual(160);
      expect(cleaned!.endsWith('…')).toBe(true);
    });

    it('does not split inside German abbreviations with internal space like "z. B."', () => {
      expect(
        cleanRecipeDescription('Z. B. mit frischem Basilikum und Parmesan serviert.'),
      ).toBe('Z. B. mit frischem Basilikum und Parmesan serviert.');

      expect(
        cleanRecipeDescription(
          'Cremige Pasta mit frischem Gemüse, z. B. Zucchini und Paprika. Passt perfekt als schnelles Mittagessen.',
        ),
      ).toBe(
        'Cremige Pasta mit frischem Gemüse, z. B. Zucchini und Paprika. Passt perfekt als schnelles Mittagessen.',
      );

      expect(
        cleanRecipeDescription(
          'Passt u. a. zu Reis, d. h. auch ohne Brot lecker, v. a. mit Kräutern o. ä. (s. o., u. s. w.).',
        ),
      ).toBe(
        'Passt u. a. zu Reis, d. h. auch ohne Brot lecker, v. a. mit Kräutern o. ä. (s. o., u. s. w.).',
      );
    });
  });
});
