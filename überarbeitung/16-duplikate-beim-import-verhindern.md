# 16 – Duplikate beim Link-Import verhindern (wenn Quelle bereits gespeichert ist)

**Betroffene Dateien:**
* [`backend/src/import/import.service.ts`](../backend/src/import/import.service.ts)
* [`backend/src/recipes/recipes.service.ts`](../backend/src/recipes/recipes.service.ts)
* [`frontend/src/pages/ImportPage.jsx`](../frontend/src/pages/ImportPage.jsx)
* ggf. kleine Hilfsfunktion `normalizeSourceUrl()` (z. B. in `backend/src/common/url-normalizer.ts`)

**Status:** `[x] Erledigt`

---

## Problem
Importiert man denselben Rezept-Link ein zweites Mal (z. B. weil man vergessen hat, dass das Rezept schon in der Sammlung liegt, oder weil der Link noch in der Zwischenablage war), wird das Rezept erneut komplett gescraped/extrahiert und als **Duplikat** in der Datenbank gespeichert.

---

## Gewünschte Lösung

### 1. URL-Normalisierung (`normalizeSourceUrl`)
Damit leichte URL-Varianten zuverlässig als identische Quelle erkannt werden:
* Protokoll & Hostname kleinschreiben, optionales `www.` entfernen.
* Hash-Fragmente (`#...`) entfernen.
* Typische Tracking-/Share-Parameter entfernen (`utm_*`, `fbclid`, `igshid`, `igsh`, `si`, `ref`, `feature`, `share_id`), während funktionale ID-Parameter (wie `?v=...` bei YouTube) erhalten bleiben.
* Abschließenden Slash (`/`) entfernen.

### 2. Frühe Duplikat-Prüfung VOR Scraping & KI-Aufruf (`import.service.ts`)
* Direkt zu Beginn von `importFromUrl(rawUrl)` alle vorhandenen Rezepte mit `sourceUrl != null` gegen `normalizeSourceUrl(rawUrl)` prüfen (spart Wartezeit und OpenAI-Tokens!).
* **Wenn bereits vorhanden:**
  * Keinen erneuten Scrape/KI-Call starten und kein Duplikat anlegen.
  * Strukturierte **`409 Conflict`**-Antwort zurückgeben, inkl. `existingRecipeId` und `existingRecipeTitle`:
    ```json
    {
      "statusCode": 409,
      "message": "Dieses Rezept („Lasagne“) ist bereits in deiner Sammlung.",
      "existingRecipeId": 7,
      "existingRecipeTitle": "Lasagne"
    }
    ```
* *(Hinweis: Demo-URLs in automatisierten Tests werden weiterhin normal behandelt bzw. nach Admin-Reset gibt es ohnehin keine Duplikate.)*

### 3. Freundliches Feedback im Frontend (`ImportPage.jsx`)
* Bei `409 Conflict` zeigt die Import-Seite ein ruhiges Hinweis-Banner (statt eines technischen Fehlers):
  * Text: **„Dieses Rezept („Lasagne“) ist bereits in deiner Sammlung.“**
  * Direkter Link/Button im Banner: **`Zum Rezept öffnen →`** (navigiert direkt zu `/rezept/:existingRecipeId`).

### 4. Tests
* Unit-Test für `normalizeSourceUrl` (`www.` vs. ohne `www.`, Trailing Slash, `?utm_source=...` vs. YouTube `?v=abc`).
* API-/E2E-Test: Zweiter Import derselben URL liefert `409 Conflict`, legt kein zweites Rezept an und bietet den direkten Sprung zum bestehenden Rezept.
