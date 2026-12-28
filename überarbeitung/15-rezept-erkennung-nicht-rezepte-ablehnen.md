# 15 – Strenge Rezept-Erkennung: Nicht-Rezepte (z. B. Wikipedia) sauber ablehnen statt halluzinieren

**Beispiel-URL:** `https://de.wikipedia.org/wiki/Geschichte_der_Stadt_Bethlehem`  
**Verwandt mit:** [`14-import-qualitaetsgate-und-html-fallback.md`](./14-import-qualitaetsgate-und-html-fallback.md)  
**Betroffene Dateien:**
* [`backend/src/ai/ai.service.ts`](../backend/src/ai/ai.service.ts) (`parseRecipeFromHtml`, `parseRecipeFromSocialMedia`, `parseRecipeFromImages`)
* [`backend/src/import/import.service.ts`](../backend/src/import/import.service.ts)
* [`frontend/src/pages/ImportPage.jsx`](../frontend/src/pages/ImportPage.jsx)

**Status:** `[x] Erledigt`

---

## Problem
Importiert man eine offensichtliche Nicht-Rezept-Seite wie `https://de.wikipedia.org/wiki/Geschichte_der_Stadt_Bethlehem`, entsteht trotzdem ein gespeichertes Rezept.

**Ursache:**
Die System-Prompts in [`ai.service.ts`](../backend/src/ai/ai.service.ts) zwingen das Modell im JSON-Mode ausnahmslos zur Rückgabe eines Rezepts (*„Extrahiere aus dem Seiteninhalt genau ein Kochrezept als valides JSON“*) – es gibt **kein `isRecipe: false`-Ausstiegskriterium**. Dadurch halluziniert das LLM selbst aus einem Wikipedia-Artikel (oder einem beliebigen Foto / Nicht-Kochvideo) ein Schein-Rezept.

---

## Gewünschte Lösung

### 1. Explizite Rezept-Prüfung in allen KI-Extraktions-Prompts (`ai.service.ts`)
In **allen drei** Extraktionsmethoden (`parseRecipeFromHtml`, `parseRecipeFromSocialMedia`, `parseRecipeFromImages`) das Schema und die System-Anweisung erweitern:
* **Pflicht-Vorprüfung im Prompt:**
  * *„Prüfe ZUERST streng, ob der Inhalt tatsächlich ein konkretes Koch- oder Backrezept mit erkennbaren Zutaten und Zubereitungsschritten enthält.“*
  * *„ERFINDE NIEMALS Zutaten, Mengen oder Zubereitungsschritte, die nicht wirklich in der Quelle stehen!“*
  * *„Handelt es sich um kein Rezept (z. B. Wikipedia-/Nachrichtenartikel, Übersichtsseite, Nicht-Kochvideo, sonstiges Foto ohne Rezept), antworte strikt mit: `{"isRecipe": false, "reason": "Kurze Begründung auf Deutsch"}`.“*
* Nur wenn es wirklich ein Rezept ist: `{"isRecipe": true, ...bisheriges Schema...}`.

### 2. Harte serverseitige Ablehnung (`ai.service.ts` / `import.service.ts`)
* Wenn `isRecipe === false` → `UnprocessableEntityException` (`422`) bzw. `BadRequestException` (`400`) mit verständlicher Meldung für das globale Fehler-Banner auf der Import-Seite:
  > *„Hier wurde kein Rezept erkannt. Bitte gib einen Link zu einem konkreten Rezept ein oder lade einen Rezept-Screenshot hoch.“* (ggf. mit kurzer Begründung)
* Zusätzliche Plausibilitätsprüfung vor der Rückgabe in [`import.service.ts`](../backend/src/import/import.service.ts):
  * Mindestens `1` echte Zutat **und** mindestens `1` Zubereitungsschritt erforderlich – sonst ebenfalls Abbruch mit Fehler statt leerem/kaputtem Rezept.

### 3. Sicherheitsnetz im Frontend (`ImportPage.jsx`)
* Vor `createRecipe(payload)` prüfen, dass `payload.ingredients.length > 0 && payload.instructions.length > 0`; andernfalls nicht speichern und im globalen Fehler-Banner melden.

---

## Tests
* Unit-Test in `ai.service.spec.ts`: Wenn OpenAI `{"isRecipe": false, "reason": "Kein Kochrezept"}` liefert, wird sauber eine `400`/`422`-`HttpException` geworfen (kein `500`, kein leeres Rezept).
* Manueller Live-Test mit `https://de.wikipedia.org/wiki/Geschichte_der_Stadt_Bethlehem` → muss im Fehler-Banner sauber abgelehnt werden und darf **kein** Rezept in der Sammlung anlegen.
