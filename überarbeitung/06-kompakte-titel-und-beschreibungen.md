# 06 – Kompakte Titel & Beschreibungen beim Import (kein SEO-/Blog-Ballast)

**Anforderungsbezug:** `K1` (pragmatische, werbefreie Optik), `K6` (scrollarme Küchenansicht), `K7` (kompakte Textdarstellung)  
**Betroffene Dateien:**
* [`backend/src/import/scraper.service.ts`](../backend/src/import/scraper.service.ts)
* [`backend/src/ai/ai.service.ts`](../backend/src/ai/ai.service.ts)
* ggf. neue Hilfsfunktion `backend/src/common/recipe-text-cleaner.ts` (+ Unit-Tests)

**Status:** `[x] Erledigt`

---

## Problem
Importierte Rezepte von Portalen wie Chefkoch, Kochbar oder Foodblogs übernehmen aktuell ungefiltert lange SEO-Titel und werbliche Beschreibungen aus dem `JSON-LD`:

* **Beispiel Titel (Ist):** `Lasagne Rezept - wie beim Italiener` · `Spaghetti Bolognese – einfach und lecker` · `Gnocchi Auflauf - einfach - von eufu99`
  * **Soll:** `Lasagne` · `Spaghetti Bolognese` · `Gnocchi Auflauf` (so kurz und präzise wie möglich – nur der eigentliche Gerichtname)
* **Beispiel Beschreibung (Ist):**  
  *„Original Lasagne Rezept: klassisch geschichtet mit Bolognese, cremiger Béchamel und Parmesan. Gelingsicher, auch für Kochanfänger mit Tipps zum Vorbereiten. Der Chefkoch-Klassiker seit 2007.“*
  * **Soll:**  
    *„Klassisch geschichtet mit Bolognese, cremiger Béchamel und Parmesan.“* (maximal 1–2 sehr kurze, sachliche Sätze zum Gericht selbst – ohne Werbe-/SEO-Floskeln, Autoren- oder Portal-Hinweise)

---

## Gewünschte Lösung (zweischichtig – ohne zusätzlichen API-Aufruf)

### 1. Deterministische Bereinigung (funktioniert immer, auch ohne `OPENAI_API_KEY`)
Neue, gut getestete Hilfsfunktionen (`cleanRecipeTitle`, `cleanRecipeDescription`):
* **HTML-Entities & Whitespace bereinigen:** z. B. `&amp;` → `&`, `&quot;` → `"`, mehrfache Leerzeichen zusammenfassen.
* **Titel kürzen (`cleanRecipeTitle`):**
  * Anhänge nach Trennern (` - `, ` – `, ` — `, ` | `) entfernen, wenn sie typische SEO-/Zusatzfloskeln oder Autorenangaben enthalten (*einfach, lecker, schnell, original, klassisch, wie beim Italiener, bestes, rezept, von …*).
  * Redundante Wörter wie `Rezept` / `Original` / `Grundrezept` am Anfang oder Ende bereinigen (z. B. `Lasagne Rezept` → `Lasagne`).
* **Beschreibung kürzen (`cleanRecipeDescription`):**
  * Redundante Einleitungen wie `Original … Rezept:` oder `Mein … Rezept:` am Satzanfang streichen und sauber großschreiben.
  * Sätze mit typischem Portal-/SEO-Ballast herausfiltern (*Chefkoch-Klassiker, gelingsicher, für Kochanfänger, Tipps zum Vorbereiten, jetzt ausprobieren, hier findest du, mein bestes Rezept …*).
  * Auf **maximal 1–2 kurze, sachliche Sätze** (Richtwert max. ~160 Zeichen) begrenzen; falls nach dem Filtern nichts Sinnvolles übrig bleibt, `null` speichern (lieber keine Beschreibung als leere Floskeln).

### 2. KI-Unterstützung ohne zusätzlichen Round-Trip (wenn `OPENAI_API_KEY` gesetzt ist)
* **Im JSON-LD-Pfad:** Den ohnehin ausgeführten `enrichRecipeIngredients`-Call in [`ai.service.ts`](../backend/src/ai/ai.service.ts) zu einem einzigen kompakten Call (`enrichImportedRecipe`) erweitern, der neben den `stepNumber`-Zuordnungen der Zutaten direkt einen bereinigten, kurzen `title` und eine knappe `description` (max. 1–2 sachliche Sätze, oder `null`) liefert.  
  *(Wichtig dabei: `normalizedName` der Zutaten weiterhin deterministisch lokal über `ingredient-normalizer.ts` berechnen und nicht von der KI überschreiben lassen!)*
* **In allen übrigen KI-Extraktions-Prompts** (`parseRecipeFromHtml`, `parseRecipeFromSocialMedia`, `parseRecipeFromImages`): Explizite Kürze-Vorgabe im System-Prompt ergänzen:
  * **Titel:** Nur der kurze, präzise Name des Gerichts – ohne „Rezept“, Adjektiv-Ketten (*einfach & lecker, wie beim Italiener*), Autoren- oder Portalnamen.
  * **Beschreibung:** Maximal 1–2 sehr kurze, sachliche Sätze zu Charakter/Kernzutaten des Gerichts; keine Blog-Einleitungen, Werbung, Kochanfänger-Hinweise oder Eigenlob.

---

## Tests
* Unit-Tests in `recipe-text-cleaner.spec.ts` mit konkreten Real-Beispielen (u. a. Chefkoch-Lasagne, Chefkoch-Bolognese, Kochbar-Gnocchi-Auflauf mit `- von eufu99`, Love-and-Lemons mit `&amp;`).
