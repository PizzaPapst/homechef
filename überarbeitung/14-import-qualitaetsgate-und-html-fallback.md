# 14 – Import-Qualitäts-Gate & echter HTML-Fallback bei unvollständigem JSON-LD

**Beispiel-URL:** `https://emmikochteinfach.de/kuechentipps/weihnachten-vorspeisen/`  
**Betroffene Dateien:**
* [`backend/src/import/scraper.service.ts`](../backend/src/import/scraper.service.ts) (Zeilen 110–155)
* [`backend/src/ai/ai.service.ts`](../backend/src/ai/ai.service.ts) (`parseRecipeFromHtml`)
* [`backend/src/import/import.service.ts`](../backend/src/import/import.service.ts)

**Status:** `[x] Erledigt`

---

## Ursache (live analysiert)
Beim Abruf von `https://emmikochteinfach.de/kuechentipps/weihnachten-vorspeisen/` liefert WordPress/Yoast zwar ein `<script type="application/ld+json">` mit `@type: "Recipe"` und `name`, aber als **leeren Stub mit `0` Zutaten und `undefined` Schritten** (da es sich um eine Ideen-/Übersichtsseite handelt, kein konkretes Einzelrezept).

**Zwei Probleme im aktuellen Scraper ([`scraper.service.ts`](../backend/src/import/scraper.service.ts)):**
1. **Keine Vollständigkeitsprüfung beim JSON-LD (`Z. 112`):**  
   `if (jsonLd && (jsonLd.name || jsonLd.headline))` akzeptiert **jedes** JSON-LD mit Namen – selbst mit `0` Zutaten und `0` Schritten. Der Scraper fällt deshalb weder auf den HTML→KI-Fallback zurück noch lehnt er leere Nicht-Rezepte ab, sondern speichert ein komplett leeres „Rezept“.
2. **Schwacher HTML-Fallback (`Z. 146`):**  
   `$('body').text()` zieht ungefiltert Navigation, Cookie-Banner, Kommentare und Sidebar mit rein, wodurch der eigentliche Rezepttext bei längeren Blogs abgeschnitten oder verwässert wird.

---

## Gewünschte Lösung

### 1. Qualitäts-Gate für JSON-LD → automatischer Fallback auf HTML + KI
* Ein gemapptes JSON-LD-Rezept gilt nur als valide, wenn es **mindestens `1` Zutat UND `1` Zubereitungsschritt** enthält (`mapped.ingredients.length >= 1 && mapped.instructions.length >= 1`).
* Ist das JSON-LD unvollständig (z. B. 0 Zutaten oder 0 Schritte – häufig bei fehlerhaften Blog-Plugins oder Übersichtsseiten):
  → **Automatisch in den bereinigten HTML→KI-Fallback (`parseRecipeFromHtml`) wechseln**, statt ein kaputtes Rezept zurückzugeben!

### 2. Saubere HTML-Extraktion für den KI-Fallback (höhere Trefferqualität)
* Vor dem Text-Auslesen Störelemente per `cheerio` entfernen: `script, style, noscript, svg, nav, footer, aside, header, iframe, [role="navigation"], .comments, #comments, .cookie, .sidebar`.
* Bevorzugt gezielte Rezept-/Artikel-Container auslesen, falls vorhanden (`.wprm-recipe`, `.tasty-recipes`, `.recipe-card`, `[itemtype*="Recipe"]`, `<article>`, `<main>`), und erst danach auf `<body>` zurückfallen.
* Text-Limit für `gpt-4o-mini` sinnvoll erhöhen (z. B. bis ~18.000 Zeichen bereinigter Text), damit auch lange Foodblogs vollständig erfasst werden.

### 3. Kein Speichern leerer Nicht-Rezepte (Validierung am Ende der Pipeline)
* Im KI-Prompt explizit erlauben, `{"isRecipe": false}` zurückzugeben, falls die Seite gar kein konkretes Kochrezept enthält (z. B. eine Sammlungs-/Ideenseite wie *„Vorspeisen für Weihnachten“*).
* **Harte Validierung vor der Rückgabe in [`import.service.ts`](../backend/src/import/import.service.ts):**  
  Wenn am Ende der gesamten Pipeline **keine Zutaten oder keine Zubereitungsschritte** extrahiert werden konnten, **nicht** als leeres Rezept speichern, sondern eine klare `422` / `400`-Fehlermeldung für das globale Fehler-Banner werfen:
  > *„Auf dieser Seite wurde kein vollständiges Rezept gefunden. Handelt es sich um eine Übersichtsseite? Öffne bitte das konkrete Einzelrezept oder nutze den Screenshot-Import.“*

### 4. Tests
* Unit-Test mit leerem JSON-LD-`Recipe`-Stub (`0` Zutaten / `0` Schritte): muss automatisch den HTML-Fallback anstoßen bzw. ohne gültiges Rezept sauber eine Fehlermeldung werfen statt ein leeres Rezept zu speichern.
