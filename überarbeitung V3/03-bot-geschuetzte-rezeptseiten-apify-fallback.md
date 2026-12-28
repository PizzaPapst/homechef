# 03 – Bot-geschützte Rezeptseiten (REWE, EDEKA, Netto): Verbesserte Header + Apify-Web-Fallback

**Pflicht-Test-URLs (alle 3 müssen vollständig importierbar sein):**
* `https://www.rewe.de/rezepte/weihnachtsente-klassisch/`
* `https://www.edeka.de/rezeptwelt/rezepte/marzipankissen/`
* `https://www.netto-online.de/rezeptwelt/burrata-tannenbaum.chtm`

**Betroffene Dateien:**
* [`backend/src/import/scraper.service.ts`](../backend/src/import/scraper.service.ts) (Zeilen 154–278)
* [`backend/src/import/scraper.service.spec.ts`](../backend/src/import/scraper.service.spec.ts)
* [`backend/src/import/image-storage.service.ts`](../backend/src/import/image-storage.service.ts) (ggf. Hotlink-/WAF-Prüfung für Rezeptbilder)
* [`.env.example`](../.env.example), [`docker-compose.yml`](../docker-compose.yml) (Zeilen 31–36)
* [`IMPORT_TEST_URLS.md`](../IMPORT_TEST_URLS.md)

**Status:** `[x] Erledigt`

---

## Problem & Live-Analyse
Rezeptseiten großer Supermärkte und Portale blockieren den aktuellen direkten HTTP-Abruf (`axios.get` in [`scraper.service.ts`](../backend/src/import/scraper.service.ts), Zeilen 158–192), noch **bevor** das JSON-LD-Parsing oder der bereits vorhandene HTML→KI-Fallback überhaupt ausgeführt werden kann:

1. **`rewe.de` (`weihnachtsente-klassisch`)**: Antwortet direkt mit **`HTTP 403`** über **Cloudflare** (`server: cloudflare`, `cf-ray`).
2. **`edeka.de` (`marzipankissen`)**: Antwortet direkt mit **`HTTP 403 Access Denied`** über **Akamai** (`server: AkamaiGHost`).
3. **`netto-online.de` (`burrata-tannenbaum.chtm`)**: Antwortet auf den aktuellen `axios.get`-Request mit **`HTTP 403`**, weil `axios` standardmäßig `Accept: application/json, text/plain, */*` statt vollständiger Browser-HTML-Header sendet. Mit realistischen Browser-Headern (`Accept: text/html,application/xhtml+xml,...` über Node `fetch`) liefert Netto bereits `HTTP 200` inklusive vollständigem `application/ld+json` (`@type: "Recipe"`).

Hinweis zum HTML-Fallback: Ein bereinigter Quelltext→KI-Fallback existiert bereits aus Ticket 14 ([`extractCleanedHtmlText`](../backend/src/import/scraper.service.ts) + `aiService.parseRecipeFromHtml`). Er greift automatisch immer dann, wenn eine Seite kein oder unvollständiges JSON-LD enthält – vorausgesetzt, der HTML-Abruf wird vorher nicht durch eine Bot-Erkennung blockiert.

---

## Lösung (2-stufiger Web-Fetch-Fallback)

### 1. Stufe A – Direkter Abruf mit vollständigen Browser-Headern (schnell & kostenlos)
* In [`scraper.service.ts`](../backend/src/import/scraper.service.ts) den direkten HTML-Abruf um realistische Browser-Header ergänzen (`Accept: text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8`, `Accept-Language`, `Upgrade-Insecure-Requests`, `Sec-Fetch-Dest: document`, `Sec-Fetch-Mode: navigate`, `Sec-Fetch-Site: none`) bzw. auf nativen `fetch`/undici-Abruf prüfen, sodass einfache Header-Blocks wie **`netto-online.de`** sofort ohne Apify-Latenz und -Kosten funktionieren.
* Timeout für langsamere Rezeptseiten sinnvoll prüfen (z. B. `10000` ms).

### 2. Stufe B – Apify-Web-Fallback bei Bot-Blockade (`APIFY_API_TOKEN`)
* Analog zum bestehenden Apify-Fallback für Instagram und YouTube in [`social-media.service.ts`](../backend/src/import/social-media.service.ts).
* **Wichtig (Trennung zu eigenen API-Fehlern):** Die folgenden Statuscodes betreffen **ausschließlich die externe HTTP-Antwort der fremden Rezept-Webseite** beim direkten Abruf im `ScraperService`. Unsere eigenen Backend-Statuscodes für das Frontend (`409` Duplikat vor dem Scrape, `422` Nicht-Rezept nach dem Parsen, `503` fehlender `OPENAI_API_KEY`) bleiben vollständig unberührt.
* Greift **nur dann**, wenn `APIFY_API_TOKEN` in `.env` gesetzt ist **und** Stufe A auf eine Bot-Blockade der Zielseite trifft:
  * **`HTTP 403`** (klassischer WAF-/Bot-Block, z. B. Cloudflare bei REWE, Akamai bei EDEKA),
  * **`HTTP 429`** (externes IP-Rate-Limit der Zielseite),
  * **`HTTP 503` oder `HTTP 200` nur bei erkannter Bot-Challenge-Seite** (z. B. `cf-mitigated`-Header, Cloudflare *„Just a moment…“* / *„Attention Required“* oder Akamai *„Access Denied“*).
  * **`HTTP 401` bewusst nicht über Apify abrufen** (Login-/Paywall-Schutz – Apify würde hier nur unnötig Zeit/Credits verbrauchen; bleibt bei direkter Fehlermeldung).
* Ruft einen konfigurierbaren Apify-Actor (`APIFY_WEB_ACTOR`, z. B. `apify~website-content-crawler` mit `saveHtml: true` und `crawlerType: "playwright:adaptive"` / `playwright:firefox` + Apify Proxy, oder `apify~playwright-scraper` / dedizierter Web-Unblocker-Actor) über den synchronen Apify-Endpoint (`run-sync-get-dataset-items`) auf.
  * Bei der Umsetzung direkt live gegen **REWE**, **EDEKA** und **Netto** prüfen, welcher Actor mit dem verfügbaren Apify-Plan alle 3 Seiten schnell, kostengünstig und vollständig (inkl. JSON-LD bzw. komplettem Rezept-DOM) lädt.
* **Nahtlose Einspeisung in die bestehende Extraktions-Pipeline:**
  1. Das von Apify zurückgegebene rohe **HTML** läuft zuerst durch den bestehenden **JSON-LD-Parser + Qualitäts-Gate** (`extractJsonLdFromCheerio` → `mapSchemaToRecipe` → `enrichImportedRecipe`).
  2. Enthält die Seite kein oder unvollständiges JSON-LD, greift automatisch der bestehende **HTML→KI-Fallback** (`extractCleanedHtmlText` → `parseRecipeFromHtml`) – bzw. falls ein Actor zusätzlich sauberes Markdown/Text zurückgibt, kann dieses als Fallback-Text für `parseRecipeFromHtml` genutzt werden.
* Wenn `APIFY_API_TOKEN` nicht gesetzt ist oder auch der Apify-Fallback fehlschlägt, bleibt die klare Fehlermeldung mit Hinweis auf den Screenshot-Import erhalten.

### 3. Bild-Verfügbarkeit prüfen
* Bei allen 3 Zielseiten prüfen, ob die extrahierten `imageUrl`-Links im Browser frei laden oder durch Hotlink-/Bot-Schutz blockiert werden; falls blockiert, Bild-Persistierung über [`ImageStorageService`](../backend/src/import/image-storage.service.ts) berücksichtigen.

### 4. Konfiguration & Verifikation
* `APIFY_WEB_ACTOR` als optionale Umgebungsvariable in [`.env.example`](../.env.example) und [`docker-compose.yml`](../docker-compose.yml) ergänzen.
* Unit-Tests in [`scraper.service.spec.ts`](../backend/src/import/scraper.service.spec.ts) ergänzen:
  * Direkter `403`-Block → automatischer Apify-Fallback → JSON-LD-Extraktion erfolgreich.
  * Direkter `403`-Block → Apify liefert HTML ohne JSON-LD → HTML→KI-Fallback erfolgreich.
  * Direkter `403`-Block ohne `APIFY_API_TOKEN` → saubere `BadGatewayException`.
* Live-Abnahme aller 3 URLs (**REWE Weihnachtsente**, **EDEKA Marzipankissen**, **Netto Burrata-Tannenbaum**) mit vollständigen Zutaten, Zubereitungsschritten, Portionen, Zeiten und Bild; URLs in [`IMPORT_TEST_URLS.md`](../IMPORT_TEST_URLS.md) dokumentieren.
