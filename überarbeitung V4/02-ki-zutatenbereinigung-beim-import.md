# 02 – KI-Zutatenbereinigung & saubere Mengentrennung direkt beim Import (Marken, Einheiten-Reste & Doppel-Klammern)

**Screenshot:** [`Screenshot_20261228-130259.png`](./Screenshot_20261228-130259.png)  
**Betroffene Dateien:**
* [`backend/src/ai/ai.service.ts`](../backend/src/ai/ai.service.ts) (`enrichImportedRecipe`, `parseRecipeFromHtml`, `parseRecipeFromSocialMedia`, `parseRecipeFromImages`)
* [`backend/src/import/scraper.service.ts`](../backend/src/import/scraper.service.ts) (`ADDITIONAL_UOMS`, `mapSchemaToRecipe`, Anwendung von `enrichImportedRecipe`)
* [`backend/src/common/ingredient-normalizer.ts`](../backend/src/common/ingredient-normalizer.ts) (`cleanIngredientName` – deterministische Marken-/Zusatz-Bereinigung als Fallback ohne KI)
* [`backend/src/common/shopping-aggregator.ts`](../backend/src/common/shopping-aggregator.ts) (`normalizeShoppingUnit` – z. B. `Dose`, `Stange`, `Becher`)
* [`backend/src/import/scraper.service.spec.ts`](../backend/src/import/scraper.service.spec.ts), [`backend/src/ai/ai.service.spec.ts`](../backend/src/ai/ai.service.spec.ts)

**Status:** `[x] Erledigt`

---

## Problem
Importierte Rezepte (insbesondere von Supermarkt-Portalen wie REWE, EDEKA, Netto oder Chefkoch) enthalten im JSON-LD oft unsaubere Zutaten-Strings mit Markennamen, Verpackungs-/Einheiten-Resten, umgedrehten Adjektiven oder verschachtelten Klammern – sichtbar im *„Was hast du da?“*-Sheet auf [`Screenshot_20261228-130259.png`](./Screenshot_20261228-130259.png):

* **Supermarkt-/Markennamen im Zutatennamen:**  
  `REWE Regional Kartoffeln (vorwiegend festkochend)`, `REWE Regional Kohlrabi`, `REWE Regional Möhren`, `Stange REWE Regional Lauch`
* **Einheiten/Verpackungen rutschen in den Zutatennamen statt in `amount`/`unit`:**  
  `kl. Dose/n Kidneybohnen (ca. 400 g)`, `kl. Dose/n Mais (ca. 330 g)`, `kl. Dose/n Tomaten, stückige (ca. 400 g)`, `Stange REWE Regional Lauch`
* **Holprige/redundante Bezeichnungen & Doppel-Klammern:**  
  `Gewürzmischung (mexikanische (z. B. Taco-Gewürz))`, `Gouda, geriebener`

**Folgen:**
1. Die Rezeptzutatenliste wirkt unaufgeräumt und werblich.
2. Im *„Was hast du da?“*-Sheet entstehen doppelte, unnatürliche Pills (z. B. `REWE Regional Kartoffeln …` neben `Kartoffeln`, `kl. Dose/n Tomaten, stückige (ca. 400 g)` neben `stückige Tomaten`).
3. Auf der Einkaufsliste werden identische Zutaten aus verschiedenen Rezepten nicht sauber zusammengeführt.

---

## Lösung (2-stufig, ohne zusätzlichen KI-API-Call)

### 1. KI-Zutatenbereinigung direkt im bestehenden `enrichImportedRecipe()`-Durchlauf
In [`scraper.service.ts`](../backend/src/import/scraper.service.ts) (Z. 487) läuft `aiService.enrichImportedRecipe()` ohnehin schon bei jedem JSON-LD-Import für Titel, Beschreibung und Schritt-Zuordnung. Dieser eine Call wird ohne Mehrkosten/Zusatzlatenz erweitert:

* **Erweitertes Output-Schema pro Zutat (indexbasiert `0..n-1`):**
  ```json
  {
    "title": "...",
    "description": "...",
    "items": [
      { "index": 0, "name": "Lauch", "amount": 1, "unit": "Stange", "stepNumber": 1 }
    ]
  }
  ```
* **Verbindliche Bereinigungsregeln im System-Prompt** (einheitlich in `enrichImportedRecipe`, `parseRecipeFromHtml`, `parseRecipeFromSocialMedia` und `parseRecipeFromImages`):
  1. **Keine Marken-, Handels- oder Eigenmarken-Namen:** `REWE Regional`, `REWE Bio`, `REWE Beste Wahl`, `EDEKA Bio`, `Gut & Günstig`, `ja!`, `K-Classic` etc. konsequent entfernen (`REWE Regional Kohlrabi` → `Kohlrabi`).
  2. **Menge & Einheit sauber vom Zutatennamen trennen:** Verpackungs-/Stück-Einheiten (`Dose`, `Stange`, `Bund`, `Becher`, `Pck.`, `Scheibe`, `Zweig`, `Zehe`, `Knolle`, `Kopf`, `Glas`) gehören ausschließlich in `amount` + `unit`, **niemals** in `name`.  
     * Beispiel: `1 kl. Dose/n Kidneybohnen (ca. 400 g)` → `amount: 1, unit: "Dose", name: "Kidneybohnen"` *(oder bei klarer Gewichtsangabe `400 g Kidneybohnen` – konsistent regeln: wenn eine exakte metrische Menge wie `400 g` oder `330 g` angegeben ist, bevorzugt diese als `amount`/`unit`, sonst `1 Dose` ohne `kl. Dose/n` im Namen)*.
     * Beispiel: `1 Stange REWE Regional Lauch` → `amount: 1, unit: "Stange", name: "Lauch"`.
     * Beispiel: `1 kl. Dose/n Tomaten, stückige (ca. 400 g)` → `amount: 400, unit: "g"` (bzw. `1 Dose`) + `name: "Stückige Tomaten"`.
  3. **Natürliche, knappe Kochbuch-Namen auf Deutsch:**
     * Keine verschachtelten Klammern oder Werbe-/Beispiel-Romane (`Gewürzmischung (mexikanische (z. B. Taco-Gewürz))` → `Mexikanische Gewürzmischung` oder `Taco-Gewürz`).
     * Invertierte Adjektive glätten (`Gouda, geriebener` → `Geriebener Gouda`, `Tomaten, stückige` → `Stückige Tomaten`).
     * Reine Verwendungszusätze wie `zum Arbeiten`, `zum Bestäuben`, `für die Form`, `nach Geschmack` oder irrelevante Sortenklammern wie `(vorwiegend festkochend)` im Zutatennamen vermeiden, sofern sie nicht das Produkt verändern (produktverändernde Begriffe wie `stückige Tomaten`, `Kokosmilch`, `Knoblauchpulver`, `Roggenmehl` bleiben dagegen **unbedingt** erhalten!).
* **Sicheres Zurück-Mapping in [`scraper.service.ts`](../backend/src/import/scraper.service.ts):**
  * Rückzuordnung über `item.index` (mit Fallback auf Name/Position), da sich `name` durch die Bereinigung ändert.
  * Sanity-Guards: Nur nicht-leere `name`-Strings übernehmen; `amount` nur übernehmen wenn endlich & `> 0` (oder explizit `null`, wenn vorher `null`); `unit` durch `normalizeShoppingUnit()` normalisieren.
  * `normalizedName` wird **immer deterministisch** per `normalizeIngredientName(cleanedName)` aus dem bereinigten Namen berechnet (Ticket 12 §3 bleibt voll erhalten).

### 2. Deterministische Härtung (als Basis & Fallback ohne OpenAI-Key)
* In [`scraper.service.ts`](../backend/src/import/scraper.service.ts) `ADDITIONAL_UOMS` um fehlende deutsche Standard-Einheiten ergänzen (`Stange`/`Stangen`, `kl. Dose`/`kl. Dose/n`/`Dose/n`, `Becher`, `Scheibe`/`Scheiben`, `Zweig`/`Zweige`, `Blatt`/`Blätter`, `Kopf`, `Knolle`, `Glas`/`Gläser`, `Päckchen`).
* In [`ingredient-normalizer.ts`](../backend/src/common/ingredient-normalizer.ts) `cleanIngredientName()` um das Entfernen typischer Supermarkt-Eigenmarken-Präfixe (`REWE Regional`, `REWE Bio`, `REWE Beste Wahl`, `REWE Feine Welt`, `EDEKA Bio`, `Gut & Günstig`, `ja!`, `K-Classic`) ergänzen.
* In [`shopping-aggregator.ts`](../backend/src/common/shopping-aggregator.ts) sicherstellen, dass `normalizeShoppingUnit()` neue Einheiten wie `Stange`, `Becher`, `Scheibe`, `Zweig`, `Dose` sauber kanonisiert (z. B. `kl. Dose/n` → `Dose`, `Stangen` → `Stange`).

### 3. Tests & Verifikation
* Unit-Tests in [`scraper.service.spec.ts`](../backend/src/import/scraper.service.spec.ts) & [`ai.service.spec.ts`](../backend/src/ai/ai.service.spec.ts):
  * Deterministisches Parsing von `1 Stange REWE Regional Lauch`, `1 kl. Dose/n Kidneybohnen (ca. 400 g)`, `400 g REWE Regional Kartoffeln (vorwiegend festkochend)` (auch ohne KI).
  * KI-Enrichment-Mapping per `index`: bereinigter `name`, extrahierte `amount`/`unit`, zugewiesene `stepNumber` und deterministisch neu berechneter `normalizedName` (z. B. `stückige Tomaten` → `gehackte tomate`, `Kartoffeln` → `kartoffel`).
  * Produktverändernde Begriffe (`Kokosmilch`, `Knoblauchpulver`, `Roggenmehl`, `stückige Tomaten`) werden nicht fälschlich zu generischen Begriffen plattgebügelt.
* Live-Abnahme mit einem REWE-Rezept (z. B. `weihnachtsente-klassisch` oder REWE-Gemüse-/Taco-Rezept): keine `REWE Regional …`- oder `kl. Dose/n …`-Pills mehr im *„Was hast du da?“*-Sheet.
