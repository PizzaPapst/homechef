# 03 – Instagram (und YouTube): `YTDLP_COOKIES_FILE` (primär) + `APIFY_API_TOKEN` (Fallback)

**Test-URLs:** siehe [`IMPORT_TEST_URLS.md`](../IMPORT_TEST_URLS.md) Abschnitt 5  
**Betroffene Dateien:** [`backend/src/import/social-media.service.ts`](../backend/src/import/social-media.service.ts), [`backend/src/main.ts`](../backend/src/main.ts), [`.env.example`](../.env.example), [`docker-compose.yml`](../docker-compose.yml)  
**Status:** `[x] Erledigt`

---

## Problem
Instagram liefert bei unauthentifizierten Anfragen aktuell `HTTP 429 Too Many Requests` (sowohl auf `/embed/captioned/` als auch bei anonymem `yt-dlp`). Auch YouTube fordert bei manchen Shorts (`6wPljCnk-O4`) Cookies für `yt-dlp`.

---

## Gewünschte Architektur (2-stufig, optional per `.env`)

1. **Stufe A – `yt-dlp` mit Cookies (`YTDLP_COOKIES_FILE`)** *(zuerst testen)*
   * Wenn `YTDLP_COOKIES_FILE` in `.env` gesetzt ist und die Datei existiert, übergeben wir `--cookies <pfad>` an alle `yt-dlp`-Aufrufe (Metadaten **und** Medien-Download in Stage 4/5).
   * Hilft gleichzeitig für **Instagram** und **YouTube** (inkl. Video/Audio-Download).
   * Wichtig: Fehler oder fehlende Datei dürfen den Server nicht crashen – dann sauber weiter zu Stufe B.

2. **Stufe B – Apify Fallback (`APIFY_API_TOKEN`)** *(wenn `yt-dlp` blockiert oder fehlschlägt)*
   * Wenn bei Instagram sowohl Embed als auch `yt-dlp` (mit oder ohne Cookies) keinen verwertbaren Inhalt (`caption` / `videoUrl` / `carouselImageUrls`) liefern **und** `APIFY_API_TOKEN` gesetzt ist, rufen wir den offiziellen Apify Instagram-Scraper (`apify~instagram-scraper` bzw. konfigurierbar über `APIFY_INSTAGRAM_ACTOR`) auf.
   * Extrahiert Caption, Thumbnail, Carousel-Bilder und `videoUrl` und speist sie direkt in die bestehende 5-Stufen-Pipeline (inkl. Stage 4 Audio-Transkription & Stage 5 Keyframes) ein.

3. **Sicherheit & Konfiguration**
   * `YTDLP_COOKIES_FILE`, `APIFY_API_TOKEN` und (aus Ticket 02) `YOUTUBE_API_KEY` als optionale Einträge in [`.env.example`](../.env.example) dokumentieren.
   * Sicherstellen, dass `cookies.txt` niemals im Repository committet wird (`.gitignore`).
