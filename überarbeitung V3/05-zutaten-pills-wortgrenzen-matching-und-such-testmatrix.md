# 05 – Zutaten-Pills: Wortgrenzen-Matching (`exact-word`) statt Teilstring + dauerhafte Such-Testmatrix

**Screenshot:** [`05_milch_kokosmilch_bug.png`](./05_milch_kokosmilch_bug.png)  
**Such-Testmatrix:** [`SEARCH_TEST_MATRIX.md`](../SEARCH_TEST_MATRIX.md)  
**Betroffene Dateien:**
* [`backend/src/recipes/recipes.controller.ts`](../backend/src/recipes/recipes.controller.ts)
* [`backend/src/recipes/recipes.service.ts`](../backend/src/recipes/recipes.service.ts)
* [`backend/src/recipes/recipes.service.spec.ts`](../backend/src/recipes/recipes.service.spec.ts)
* [`frontend/src/api/client.js`](../frontend/src/api/client.js)
* [`frontend/src/utils/pantryMatcher.js`](../frontend/src/utils/pantryMatcher.js)
* [`frontend/src/pages/CollectionPage.jsx`](../frontend/src/pages/CollectionPage.jsx)
* [`frontend/tests/e2e/rezeptbuch.spec.mjs`](../frontend/tests/e2e/rezeptbuch.spec.mjs)

**Status:** `[x] Erledigt`

---

## Problem
Wenn Nutzer:innen über *„Was hast du da?“* eine Zutaten-Pill auswählen (z. B. **`Milch`**), werden aktuell auch Rezepte gefunden, die nur ein zusammengesetztes Wort mit diesem Teilstring enthalten – z. B. **„Rotes Linsencurry“** wegen **`Kokosmilch`** (`2 Treffer` statt `1 Treffer`).

**Ursache:**
1. [`CollectionPage.jsx`](../frontend/src/pages/CollectionPage.jsx) fügt ausgewählte Zutaten-Pills (`selectedIngredients`) und die Freitextsuche (`query`) in einen einzigen `?q=`-Parameter zusammen.
2. Im Backend ([`recipes.service.ts`](../backend/src/recipes/recipes.service.ts)) und im Frontend-Sheet ([`pantryMatcher.js`](../frontend/src/utils/pantryMatcher.js)) wird ab 4 Zeichen ein Teilstring-Match (`.includes()`) genutzt – dadurch matcht `milch` in `kokosmilch`, `knoblauch` in `knoblauchpulver`, `paprika` in `paprikapulver`, `zucker` in `vanillezucker`, `butter` in `erdnussbutter` und `tomate` in `tomatenmark`.
3. Zudem werden Pills über `?q=` fälschlicherweise auch gegen Rezepttitel und Beschreibung statt ausschließlich gegen Zutaten gematcht.

---

## Lösung

### 1. Saubere Trennung: Freitext (`q`) vs. Zutaten-Pills (`ingredient`)
* **Backend (`GET /api/recipes`):**
  * Neuer optionaler, wiederholbarer Query-Parameter `ingredient` (z. B. `GET /api/recipes?q=Curry&ingredient=Zwiebel&ingredient=Knoblauch`), zusätzlich zum bestehenden `q`.
  * **Freitext (`q`):** Behält exakt das bisherige tolerante Verhalten (Präfix bei kurzen Begriffen `<= 3` Zeichen, Substring ab 4 Zeichen über Titel, Beschreibung & Zutaten; normalisierte Kurz-Tokens mit Wortgrenzen-Schutz).
  * **Zutaten-Pills (`ingredient`):**
    * Matchen **ausschließlich** gegen `recipe.ingredients` (nie gegen Titel/Beschreibung).
    * Nutzen striktes **Wortgrenzen-Matching (`exact-word`)** gegen `ing.name` und `ing.normalizedName` (Unicode-Wortgrenzen `(?:^|[^\p{L}\p{N}])TERM(?:$|[^\p{L}\p{N}])`).
    * Dadurch:
      * `Milch` → findet `Milch`, `frische Milch` – **nicht** `Kokosmilch`, `Buttermilch`, `Hafermilch` oder Beschreibungen wie *„milchfrei“*.
      * `Knoblauch` → findet `Knoblauch`, `Knoblauchzehen` – **nicht** `Knoblauchpulver`.
      * `Paprika` → findet `Paprika`, `rote Paprika` – **nicht** `Paprikapulver`.
      * `Zucker` → findet `Zucker`, `brauner Zucker` – **nicht** `Vanillezucker`, `Puderzucker`.
      * `Butter` → findet `Butter`, `weiche Butter` – **nicht** `Erdnussbutter`, `Kräuterbutter`.
      * `Tomaten` → findet `Tomaten`, `Kirschtomaten`, `stückige Tomaten` – **nicht** `Tomatenmark`.
      * `Pasta` → findet `Pasta`, `Nudeln` – **nicht** `Reisnudeln`.
    * Mehrere Pills werden als **UND-Verknüpfung** ausgewertet; Kombination aus `q` + `ingredient` ebenfalls per **UND**.

### 2. Frontend-Client, `pantryMatcher.js` & `CollectionPage.jsx` angleichen
* [`client.js`](../frontend/src/api/client.js): `fetchRecipes(query, { ingredients, signal })` übergibt `q` und wiederholte `ingredient`-Parameter getrennt (abwärtskompatibel zu `fetchRecipes(query, { signal })`).
* [`pantryMatcher.js`](../frontend/src/utils/pantryMatcher.js): `recipeMatchesIngredientTerm()` nutzt exakt dieselbe Unicode-Wortgrenzen-Logik (`exact-word`, kein `.includes()`-Fallback), sodass Trefferzahlen im *„Was hast du da?“*-Sheet und Backend-Trefferliste **100 % paritätisch** sind.
* [`CollectionPage.jsx`](../frontend/src/pages/CollectionPage.jsx): Sendet `query` und `selectedIngredients` getrennt an `fetchRecipes`.

### 3. Dauerhafte Such-Testmatrix & automatisierte Regressionstests
* [`SEARCH_TEST_MATRIX.md`](../SEARCH_TEST_MATRIX.md) (analog zu [`IMPORT_TEST_URLS.md`](../IMPORT_TEST_URLS.md)) anlegen, die alle Soll-Verhalten für Freitext, Zutaten-Pills, Komposita-Negativfälle, Kombinationen und Parität dokumentiert.
* In [`recipes.service.spec.ts`](../backend/src/recipes/recipes.service.spec.ts) die vollständige Such-Testmatrix als automatisierte Regressions-Suite verankern – inklusive direktem **Paritäts-Test** gegen [`pantryMatcher.js`](../frontend/src/utils/pantryMatcher.js), damit Frontend-Sheet und Backend-Suche niemals auseinanderlaufen können.
* In [`rezeptbuch.spec.mjs`](../frontend/tests/e2e/rezeptbuch.spec.mjs) E2E-Regression für `Milch` als Pill (`1 Treffer`: nur *Fluffige Pfannkuchen*, kein *Rotes Linsencurry*) vs. `Milch` als Freitext (`2 Treffer`) ergänzen.
