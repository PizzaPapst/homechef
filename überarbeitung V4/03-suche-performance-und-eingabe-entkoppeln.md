# 03 – Suche & „Was hast du da?“: Performance bei vielen Rezepten (46+) & verschluckte Buchstaben auf Mobilgeräten beheben

**Betroffene Dateien:**
* [`frontend/src/pages/CollectionPage.jsx`](../frontend/src/pages/CollectionPage.jsx) (Zeilen 94–265, 460–545, 560–650)
* [`frontend/src/utils/pantryMatcher.js`](../frontend/src/utils/pantryMatcher.js) (Zeilen 410–460)
* [`frontend/tests/e2e/rezeptbuch.spec.mjs`](../frontend/tests/e2e/rezeptbuch.spec.mjs)

**Status:** `[x] Erledigt`

---

## Problem
Mit wachsender Rezeptsammlung (getestet mit 46 Rezepten auf dem Handy) wird das Tippen in der Suche stark ruckelig und einzelne Buchstaben werden nicht erfasst.

**Analysierte Ursachen:**
1. **Synchrones `setSearchParams(..., { replace: true })` bei jedem Tastendruck ([`CollectionPage.jsx`](../frontend/src/pages/CollectionPage.jsx), Z. 94–130 & Such-`<input>`):**
   * `value={query}` liest direkt aus `useSearchParams()`. Jeder Tastendruck ruft `history.replaceState()` + ein komplettes Router-Update auf. Auf Android/iOS kollidiert das mit IME/Autokorrektur und Browser-Throttling → Buchstaben gehen verloren.
2. **Massive synchrone Neuberechnung des geschlossenen *„Was hast du da?“*-Sheets pro Tastendruck ([`CollectionPage.jsx`](../frontend/src/pages/CollectionPage.jsx), Z. 96–108 & 502–535):**
   * Bei jeder `searchParams`-Änderung entsteht ein neues `selectedIngredients`-Array.
   * Dadurch läuft `combinableIngredients` bei jedem einzelnen Buchstaben neu – selbst wenn `pantrySheetOpen === false` ist!
   * Bei 46 Rezepten (~250 einzigartige Zutaten × 46 Rezepte × ~10 Zutaten) werden pro Tastendruck **über 100.000×** `normalizeIngredientName()` + `new RegExp(...)` synchron auf dem Main-Thread ausgeführt.
   * Auch im geöffneten *„Was hast du da?“*-Sheet triggert jeder Buchstabe in `sheetSearch` die komplette Schnittmengen-Zählung neu, statt nur die bereits berechneten Zähler nach Text zu filtern.
3. **Unnötiges Grid-Re-Rendering & doppelter Initial-Fetch:**
   * Jeder Tastendruck rendert alle 46 Rezeptkarten + Bilder + BottomSheets synchron neu.
   * Beim Mount führen zwei `useEffect`s parallel `fetchRecipes('')` aus.

---

## Lösung

### 1. Lokaler Input-State + entprellter URL-/API-Sync (kein Buchstabenverlust)
* In [`CollectionPage.jsx`](../frontend/src/pages/CollectionPage.jsx) einen lokalen State `inputQuery` (`useState(urlQuery)`) direkt an das Such-`<input>` binden (`value={inputQuery}`, `onChange={(e) => setInputQuery(e.target.value)}`).
* Bei externen URL-Änderungen (z. B. Browser-Back oder Zurücknavigieren von Detailseite) `inputQuery` sauber mit `urlQuery` synchronisieren.
* URL-Parameter `?q=` (via `setSearchParams(..., { replace: true })`) und Backend-Suche erst **entprellt (`250–300 ms`)** aktualisieren – sowie **sofort** bei:
  * Klick auf `×` (*Suche zurücksetzen*),
  * Form-Submit (`Enter`),
  * Klick auf eine Rezeptkarte (damit auch eine gerade getippte Suche beim sofortigen Öffnen eines Rezepts in `state.from` / URL erhalten bleibt!).

### 2. Stabile Memoisierung & Lazy-/Vorberechnung für *„Was hast du da?“*
* `selectedIngredients` über einen stabilen String-Key (`searchParams.getAll('zutat').join('\u0000')`) memoisieren, damit sich die Referenz bei `?q=`- oder `?sort=`-Änderungen **nicht** ändert.
* `sheetMatchingRecipes` und `combinableIngredients` **nur berechnen, wenn `pantrySheetOpen === true`** (ansonsten sofort leer zurückgeben).
* Innerhalb des geöffneten Sheets die teure Treffer-Zählung (`ingredientCounts`, abhängig nur von `[pantrySheetOpen, allIngredientOptions, sheetMatchingRecipes, selectedIngredients]`) strikt von der billigen Textfilterung (`sheetSearch`) trennen!
* In [`pantryMatcher.js`](../frontend/src/utils/pantryMatcher.js) (und/oder als vorberechneter Index pro Rezept in `CollectionPage.jsx`):
  * RegExp-Pattern pro Such-Token cachen (z. B. kleine `Map`), statt `new RegExp(...)` hunderttausendfach neu zu erzeugen.
  * Normalisierte Zutaten-Strings pro Rezept einmal vorberechnen (statt `normalizeIngredientName()` in jeder inneren Schleife neu aufzurufen).

### 3. Flüssiges Karten-Rendering & kein Doppel-Fetch
* Rezeptkarten-Grid in eine mit `React.memo` gekapselte Unterkomponente (z. B. `RecipeGrid`) auslagern, sodass Tippen im Suchfeld das bestehende 46-Karten-Grid nicht bei jedem Tastendruck neu rendert, solange sich die Trefferliste nicht geändert hat.
* Den doppelten `fetchRecipes('')`-Aufruf beim Mount beseitigen (wenn ungefiltert gestartet wird, übernimmt der Haupt-Fetch direkt das Befüllen von `allRecipes`; nur wenn bereits mit aktiven Filtern/URL-Params gemountet wird, lädt ein separater Hintergrund-Fetch `allRecipes` für das *„Was hast du da?“*-Sheet).

---

## Verifikation
* Unit-/Performance-Check mit 50+ Rezepten: `recipeMatchesIngredientTerm` & Sheet-Zählung laufen in wenigen Millisekunden statt hunderten Millisekunden.
* E2E-Test in [`rezeptbuch.spec.mjs`](../frontend/tests/e2e/rezeptbuch.spec.mjs):
  * Schnelles Tippen eines Suchbegriffs (`pressSequentially` ohne künstliche Pause) verliert keinen einzigen Buchstaben; anschließendes Öffnen eines Rezepts und Zurücknavigieren behält den Suchbegriff weiterhin in der URL.
  * Bestehende Ticket-01- und Ticket-05-Such-/Filter-Tests laufen vollständig grün.
