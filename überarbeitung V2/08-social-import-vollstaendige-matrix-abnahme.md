# 08 – Master-Abnahme: Social-Media- & Web-Import vollständig gegen alle 16 Matrix-Szenarien absichern

**Referenz-Matrix & Test-URLs:** [`IMPORT_TEST_URLS.md`](../IMPORT_TEST_URLS.md) (Abschnitte 1–6)  
**Verknüpfte Tickets:** Fasst [`02-youtube-kommentare-und-import-testmatrix.md`](./02-youtube-kommentare-und-import-testmatrix.md) und [`03-instagram-cookies-und-apify-fallback.md`](./03-instagram-cookies-und-apify-fallback.md) zu einem verbindlichen Gesamtabnahme-Kriterium zusammen.  
**Betroffene Dateien:**
* [`backend/src/import/social-media.service.ts`](../backend/src/import/social-media.service.ts)
* [`backend/src/import/import.service.ts`](../backend/src/import/import.service.ts)
* [`backend/src/ai/ai.service.ts`](../backend/src/ai/ai.service.ts)
* [`backend/src/common/url-normalizer.ts`](../backend/src/common/url-normalizer.ts)
* [`backend/src/import/social-media.service.spec.ts`](../backend/src/import/social-media.service.spec.ts)
* Neues ausführbares Live-Test-Skript (z. B. `backend/scripts/verify-import-matrix.mjs`)

**Status:** `[x] Erledigt`

---

## Abnahmekriterium (Definition of Done)
Der Rezept-Import gilt **erst dann als korrekt und fertig**, wenn **alle 16 Matrix-Szenarien (`S01`–`S16`)** über YouTube, Instagram und TikTok sowie die Website-Szenarien (JSON-LD DE/EN, WAF-Blocker, Sammelartikel, Nicht-Rezept) sowohl:
1. in **deterministischen Unit-/Integrations-Tests** (CI-fähig, ohne externe Netzabhängigkeit), **als auch**
2. in einem **Live-Verifikationslauf** gegen die echten URLs aus [`IMPORT_TEST_URLS.md`](../IMPORT_TEST_URLS.md)

reproduzierbar das erwartete Ergebnis liefern (vollständiges deutsches Rezept mit korrekten Zutaten, Schritten, Bild & Einheiten **oder** erwarteter `422`/`409`/`502`-Fehler ohne Halluzinationen).

---

## Offene technische Bausteine aus der Matrix

### 1. YouTube-Provider stabil & schnell machen (`S01`, `S03`, `S04`, `S10`, `S11`)
Hybrid-Kaskade für YouTube implementieren (alle Provider optional per `.env`):
1. **YouTube Data API v3 (`YOUTUBE_API_KEY`, falls gesetzt):** ~300 ms, kostenlos (10.000 Units/Tag), kein Bot-Blocker → liefert komplette Beschreibung, Titel, Thumbnail, Dauer **und** Top-/Creator-Kommentare (`commentThreads.list`).
2. **`yt-dlp` (mit optionalem `YTDLP_COOKIES_FILE`):** liefert Untertitel, Video/Audio und optional Top-5-Kommentare (`--get-comments`).
3. **Apify YouTube-Fallback (`APIFY_API_TOKEN`, bereits vorhanden!):** greift automatisch, wenn weder YouTube API noch `yt-dlp` vollständige Daten/Untertitel/Kommentare geliefert haben (z. B. `streamers~youtube-scraper` / konfigurierbar per `APIFY_YOUTUBE_ACTOR`) → löst YouTube-Bot-Check & Kommentare sofort mit dem bestehenden Token.

### 2. Kommentare auslesen & Kontext bis Stage 5 durchreichen (`S03`, `S05` – aus Ticket 02)
* `payload.commentsText` einführen:
  * **Instagram (Apify):** kostenlos aus `firstComment` + Creator-/Top-Kommentaren in `latestComments[]`.
  * **YouTube:** Creator-/angepinnte Kommentare aus YouTube Data API v3 / `yt-dlp` / Apify.
* **Stage 1b („Kommentar“):** Direkt nach Stage 1 (Caption) und vor Audio/Keyframes auswerten.
* **Stage 2–5 Kontext:** `description` + `commentsText` + `subtitleText` + `transcriptText` gebündelt bis in **Stage 5 (Keyframe-Analyse)** übergeben (z. B. „Lazy Sushi“ `DbSIECEKAoo`).
* **Keyframe-Sampling verbessern (`S05`):** 6 Frames inkl. Start- & Endkarte (`[0.06, 0.22, 0.42, 0.62, 0.80, 0.94]`), damit eingeblendete Zutaten- oder Rezeptkarten am Anfang/Ende nicht verpasst werden.

### 3. Externen Rezept-Blog-Link in Social-Beschreibungen folgen (`S09`)
* Enthält eine YouTube-Beschreibung (oder Instagram-Caption) keinen vollständigen Rezepttext, aber einen externen Rezept-/Blog-Link (z. B. `emmikochteinfach.de/...`, `sallys-blog.de/...`, kein Social-/Affiliate-/Shop-Link), automatisch unseren bestehenden `ScraperService` (JSON-LD → HTML-Fallback) auf diese URL anwenden.
* Liefert das Blog-Rezept 1A-Daten (inkl. stabilem Bild & exakten Mengen) in ~1 Sekunde – ganz ohne Video-Download!

### 4. TikTok Photo-Slideshows (`S06`) & Instagram Einzelbild-Rezeptposts (`S07`) unterstützen
* **TikTok `/photo/`-Slideshows (z. B. `https://vm.tiktok.com/ZGdVByoxH/` → 23 Slides):**
  * Live-Befund: `yt-dlp` lehnt `/photo/`-URLs mit `Unsupported URL` ab und `tikwm.com` liefert `403`.
  * **Saubere, kostenlose Lösung:** Kurzlink (`vm.tiktok.com`) auflösen, `/photo/<id>` auf `/video/<id>` umschreiben und direkt aus dem öffentlichen HTML-JSON (`<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__">` → `webapp.video-detail.itemInfo.itemStruct.imagePost.images[]`) alle Slide-Bilder + Caption extrahieren!
  * `MAX_CAROUSEL_IMAGES` für lange Foto-Slideshows sinnvoll anheben (z. B. bis zu 24 Bilder mit Bild-Verkleinerung / `detail: 'low'` bei > 6 Slides, damit auch 20+ Slides komplett erfasst werden, statt nach Slide 5 abzuschneiden).
* **Instagram `/p/`-Einzelbild-Posts (`S07`):**
  * Bei Instagram `/p/`-Posts mit genau **1 Bild** (`imgList.length === 1`) und **keinem Video** (`!videoUrl`): Wenn die Caption kein vollständiges Rezept ergibt, dieses Bild trotzdem durch Stage 2 (`parseRecipeFromImages`) laufen lassen, damit Rezept-Infografiken/Karten zuverlässig erkannt werden.

### 5. Sehr lange Videos (~20 Min., `S10`), Werbung/Sponsoring & Mehrere Rezepte (`S14`)
* **Sehr lange Videos (~15–25 Min., z. B. `https://www.youtube.com/watch?v=GkvIRuO9sRg&t=586s`):**
  * **Text-/Transkript-Limit anheben:** In [`ai.service.ts`](../backend/src/ai/ai.service.ts) das bisherige `description.slice(0, 14000)` auf mindestens **36.000 Zeichen** anheben, damit ein 20-Minuten-Untertitel-Transkript (~20.000–30.000 Zeichen) nicht mitten im Rezept abgeschnitten wird (`gpt-4o-mini` hat 128k Context).
  * **Werbung, Sponsoring & Affiliate-Links filtern:**
    * Im KI-Prompt explizit anweisen, **Sponsoring-Blöcke, Produktwerbung, Rabattcodes, Affiliate-Links, Intros/Outros und Smalltalk** komplett zu ignorieren und nur echte Zutaten & Zubereitungsschritte zu extrahieren.
    * Beim Blog-Link-Follow (`S09`) Shop-/Affiliate-/Social-Domains (`amazon.*`, `amzn.to`, `instagram.com`, `tiktok.com`, `facebook.com`, `paypal.*`, `patreon.com`, `linktr.ee` usw.) strikt ausschließen.
  * **Untertitel vor Audio priorisieren & Dauerlimit staffeln:** Wenn Beschreibung, Blog-Link, Kommentar oder Untertitel (Stage 1–3) das Rezept liefern, greift gar kein Video-Dauerlimit. Für den seltenen Fall, dass ein langes Video weder Beschreibung noch Untertitel hat, Audio-only-Extraktion sauber absichern (z. B. Mono `32k` bis 25 Min. bzw. klare Grenze für Keyframes, damit kein 20-Min.-Full-HD-Video geladen wird).
  * **Timestamp `&t=586s` strippen (`S12`):** In [`url-normalizer.ts`](../backend/src/common/url-normalizer.ts) bei YouTube auch `t`, `start`, `feature`, `list`, `index` entfernen, damit `watch?v=GkvIRuO9sRg&t=586s` und `watch?v=GkvIRuO9sRg` als identisches Video erkannt werden.
* **Sammelvideos („3 schnelle Pfannengerichte“, `S14`):** KI-Prompt explizit instruieren, mehrere eigenständige Gerichte **nicht** zu einem wirren Mischrezept zu vermengen (sauber als Sammelvideo mit `isRecipe: false` + hilfreicher Meldung ablehnen, analog zu Sammel-Artikeln wie `emmikochteinfach.de/kuechentipps/...`).

### 6. Kurzlink-Auflösung für Duplikaterkennung (`S12`)
* In [`url-normalizer.ts`](../backend/src/common/url-normalizer.ts) / [`import.service.ts`](../backend/src/import/import.service.ts):
  * `youtu.be/<ID>` ↔ `youtube.com/watch?v=<ID>` ↔ `youtube.com/shorts/<ID>` auf dieselbe kanonische URL normalisieren.
  * `instagram.com/reels/<CODE>` ↔ `instagram.com/reel/<CODE>` auf dieselbe kanonische URL normalisieren (Tracking-Params wie `?hvrq=`, `?igsh=`, `?si=` strippen).
  * Kurzlinks wie `vm.tiktok.com/...` über Redirect-Auflösung (HEAD/GET final URL) mit der kanonischen TikTok-Video-ID abgleichen.

### 7. Ablaufende Instagram-/TikTok-Vorschaubilder dauerhaft sichern (`S15`)
* Signierte Social-CDN-Bilder (`scontent-*.cdninstagram.com`, `fbcdn.net`, `tiktokcdn*.com` mit `x-expires` / `oe=`) laufen nach 1–3 Tagen ab.
* Beim Import von Social-Media-Bildern das Vorschaubild herunterladen, klein komprimieren/skalieren (z. B. max. `800px` JPEG/WebP) und persistent lokal im Backend (z. B. `/api/uploads/...` oder eigenes Upload-Volume) ablegen, sodass gespeicherte Rezepte dauerhaft ein funktionierendes Foto behalten.

### 8. Automatisierte Import-Testmatrix (`verify-import-matrix`)
* **Unit-/Mock-Tests (`npm test`):** Mindestens 1 gezielter Testfall pro Matrix-Code (`S01`–`S16`).
* **Live-Test-Runner:** Ein per `npm run test:import-matrix` ausführbares Skript, das die verifizierten URLs aus [`IMPORT_TEST_URLS.md`](../IMPORT_TEST_URLS.md) prüft und am Ende eine übersichtliche Bestanden/Fehlgeschlagen-Tabelle pro Szenario (`S01`–`S16`) ausgibt.
