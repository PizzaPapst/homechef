# 07 – KI-Zutatenabgleich mit vorhandener Sammlung („Spitzpaprika, rot“ ↔ „rote Spitzpaprika“) & CLI-Migrationsskript für bestehende Rezepte

**Betroffene Dateien:**
* [`backend/src/common/ingredient-enrichment.ts`](../backend/src/common/ingredient-enrichment.ts) *(neu: gemeinsamer, getester Helper `applyEnrichedIngredientItems` für Live-Import & Migrationsskript)*
* [`backend/src/ai/ai.service.ts`](../backend/src/ai/ai.service.ts) (`buildExistingIngredientsPrompt`, `existingIngredients` in allen Extraktions-/Enrichment-Methoden, `cleanExistingRecipeIngredients`)
* [`backend/src/recipes/recipes.service.ts`](../backend/src/recipes/recipes.service.ts) (`getDistinctIngredientNames`)
* [`backend/src/import/import.service.ts`](../backend/src/import/import.service.ts)
* [`backend/src/import/scraper.service.ts`](../backend/src/import/scraper.service.ts)
* [`backend/src/import/social-media.service.ts`](../backend/src/import/social-media.service.ts)
* [`backend/src/scripts/clean-existing-ingredients.ts`](../backend/src/scripts/clean-existing-ingredients.ts) *(neu → baut nach `dist/scripts/clean-existing-ingredients.js`)*
* [`backend/src/common/ingredient-enrichment.spec.ts`](../backend/src/common/ingredient-enrichment.spec.ts), [`backend/src/ai/ai.service.spec.ts`](../backend/src/ai/ai.service.spec.ts), [`backend/src/recipes/recipes.service.spec.ts`](../backend/src/recipes/recipes.service.spec.ts)

**Status:** `[x] Erledigt`

---

## Problem
1. **Unterschiedliche Schreibweisen derselben Zutat über verschiedene Rezepte hinweg:**  
   Selbst nach Entfernung von Marken und Einheiten-Resten tauchen synonyme oder leicht umgestellte Schreibweisen parallel auf (z. B. `Spitzpaprika, rot` in Rezept A und `rote Spitzpaprika` in Rezept B, oder `Frühlingszwiebeln` und `Lauchzwiebeln`).
2. **Bereits importierte Rezepte auf bestehenden Instanzen (z. B. 54 Rezepte aus der alten Importmethode):**  
   Ticket 02 greift nur bei neu importierten Rezepten. Bestehende Rezepte in der Server-Datenbank enthalten noch alte Einträge wie `REWE Regional Kohlrabi` oder `kl. Dose/n Kidneybohnen (ca. 400 g)`.

---

## Lösung

### 1. KI-Abgleich gegen bereits vorhandene Zutaten der Sammlung (`existingIngredients`)
* In [`recipes.service.ts`](../backend/src/recipes/recipes.service.ts) `getDistinctIngredientNames(limit = 250)` ergänzen (häufigste Zutatennamen zuerst, dedupliziert).
* Beim Live-Import ([`import.service.ts`](../backend/src/import/import.service.ts) → [`scraper.service.ts`](../backend/src/import/scraper.service.ts) / [`social-media.service.ts`](../backend/src/import/social-media.service.ts) → [`ai.service.ts`](../backend/src/ai/ai.service.ts)) wird `existingIngredients` an die KI-Methoden übergeben.
* Neue Prompt-Regel in [`ai.service.ts`](../backend/src/ai/ai.service.ts):
  * Ist eine bereinigte Zutat inhaltlich **exakt dasselbe Produkt** wie eine bereits vorhandene Zutat in `existingIngredients` (z. B. `rote Spitzpaprika` ↔ `Spitzpaprika, rot`, `Tomaten, stückig` ↔ `stückige Tomaten`, `Frühlingszwiebeln` ↔ `Lauchzwiebeln`), übernimmt die KI **exakt die vorhandene Schreibweise**.
  * **Einheitliches Format `Zutat, Zusatz`:** Bei Eigenschaften/Farben/Sorten steht immer die Zutat vorne und der Zusatz kurz hinter dem Komma (`Paprika, rot`, `Paprika, gelb`, `Spitzpaprika, rot`, `Zwiebel, rot`, `Tomaten, stückig`, `Tomaten, passiert`, `Gouda, gerieben`). Mengen-/Bedarfs- und Verwendungszusätze (`nach Bedarf`, `nach Geschmack`, `etwas`, `zum Arbeiten`, `zum Bestäuben`, `für die Form`) werden komplett aus `name` entfernt (bei reinem `nach Bedarf` ist `amount: null, unit: null`).
  * Produktunterschiede werden strikt geschützt (`Kokosmilch ≠ Milch`, `Knoblauchpulver ≠ Knoblauch`, `Paprikapulver ≠ Paprika`, `Roggenmehl ≠ Mehl`, `Tomatenmark ≠ Tomaten`, `Puderzucker ≠ Zucker`, `Vanillezucker ≠ Zucker`, `Spitzpaprika ≠ Chili`, `Paprika, rot ≠ Paprika, gelb`).

### 2. Gemeinsamer Enrichment-Helper (`ingredient-enrichment.ts`)
* Extrahiert die index-basierte Zusammenführung & Sanity-Guards (`cleanIngredientName`, `normalizeShoppingUnit`, deterministisches `normalizeIngredientName`) in eine getestete, wiederverwendbare Funktion `applyEnrichedIngredientItems()`, die sowohl vom `ScraperService` beim Live-Import als auch vom Migrationsskript genutzt wird.

### 3. CLI-Migrationsskript für bestehende Datenbanken
* Neues Skript [`backend/src/scripts/clean-existing-ingredients.ts`](../backend/src/scripts/clean-existing-ingredients.ts) → kompiliert nach `dist/scripts/clean-existing-ingredients.js`.
* Aufruf auf dem Server im Backend-Container:
  * Vorschau (Standard, ändert nichts):  
    `docker compose exec backend node dist/scripts/clean-existing-ingredients.js --dry-run`
  * Anwenden:  
    `docker compose exec backend node dist/scripts/clean-existing-ingredients.js --apply`
  * Optionale Flags: `--limit=N`, `--recipe-id=ID`, `--no-ai` (nur deterministische Bereinigung).
* **Wachsender Vokabular-Pool:** Läuft sequenziell durch alle Rezepte und nimmt alle bereinigten Zutatennamen jedes Rezepts in den `existingIngredients`-Pool auf, sodass auch spätere Rezepte automatisch an frühere Schreibweisen (z. B. `Spitzpaprika, rot` ↔ `rote Spitzpaprika`) angeglichen werden.
* **Schonend & transaktional:** Aktualisiert pro Rezept in einer Transaktion ausschließlich `ingredient`-Felder (`name`, `normalizedName`, `amount`, `unit`, `stepNumber`). Titel, Beschreibung, Bilder, Notizen, Portionen, Zeiten, `sourceUrl` und IDs bleiben 100 % unverändert.
