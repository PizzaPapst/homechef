# 12 – JSON-LD-Scraper: Komma-zu-Punkt-Bug in Zutatennamen & kleine Parsing-Korrekturen

**Screenshot-Referenz:** [`10_step_ingredient_picker.png`](./10_step_ingredient_picker.png) (`Hackfleisch. gemischtes`, `Tomaten. geschälte`, `Käse. geriebener`)  
**Betroffene Datei:** [`backend/src/import/scraper.service.ts`](../backend/src/import/scraper.service.ts) (Zeilen 120–143, 261, 311–313)  
**Status:** `[x] Erledigt`

---

## Probleme

### 1. Kommas im Zutatennamen werden zu Punkten (`Z. 261`)
* `ing.replace(',', '.')` ersetzt pauschal das erste Komma im gesamten Zutaten-String – eigentlich gedacht für deutsche Dezimalmengen (`0,5 l`), trifft aber bei ganzzahligen oder mengenlosen Zutaten das Komma **im Zutatennamen**:
  * `500 g Hackfleisch, gemischtes` → `Hackfleisch. gemischtes`
  * `Tomaten, geschälte (1 große Dose)` → `Tomaten. geschälte (1 große Dose)`
  * `Käse, geriebener` → `Käse. geriebener`
* **Lösung:** Nur Dezimal-Kommas zwischen Ziffern ersetzen: `ing.replace(/(\d),(\d)/g, '$1.$2')`.

### 2. Zeit-Doppelzählung bei `prepTime` + `totalTime` ohne `cookTime` (`Z. 311–313`)
* Aktuell: `cookMin = this.parseDuration(data.cookTime || data.totalTime)`.
* Wenn eine Rezeptseite `prepTime: PT15M` und `totalTime: PT40M` (aber kein `cookTime`) angibt, setzt der Scraper `prepTimeMinutes = 15` und `cookTimeMinutes = 40` → die App summiert dann `55 Min.` statt `40 Min.`.
* **Lösung:** Wenn `cookTime` fehlt, aber `totalTime` vorhanden ist: `cookMin = Math.max(0, totalMin - prepMin)`.

### 3. `enrichRecipeIngredients` darf lokalen `normalizedName` nicht überschreiben (`Z. 131–136`)
* Die optionale KI-Anreicherung überschreibt aktuell unseren deterministisch berechneten `normalizedName` – dadurch kann die KI z. B. `passierte Tomaten` wieder auf `tomate` zusammenwerfen, was unserer bewussten Produkt-Trennung (`DESIGN_DECISIONS.md` Abschnitt 7.3) widerspricht.
* **Lösung:** Aus `enrichRecipeIngredients` nur `stepNumber` (und ggf. Titel/Beschreibung aus Ticket `06`) übernehmen; `normalizedName` immer deterministisch über `normalizeIngredientName(ing.name)` berechnen.

---

## Tests
* Unit-Tests für `parseIngredient`-Vorverarbeitung mit `0,5 l Milch` (→ `0.5`, `l`, `Milch`) vs. `500 g Hackfleisch, gemischtes` (Komma bleibt erhalten) sowie `prepTime + totalTime` ohne `cookTime`.
