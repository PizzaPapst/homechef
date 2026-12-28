# 02 – Social-Media-Kommentare (YouTube & Instagram) auslesen, bis Stage 5 durchreichen & Import-Testmatrix aufbauen

**Test-URLs:**
* YouTube Short (Rezept im Kommentar): `https://www.youtube.com/shorts/6wPljCnk-O4`
* Instagram Reel („Lazy Sushi“ – Kommentare + Keyframes): `https://www.instagram.com/reel/DbSIECEKAoo/?jplx=bGd5M3J3YTVzbDd5`
* Vollständige Liste in [`IMPORT_TEST_URLS.md`](../IMPORT_TEST_URLS.md)

**Betroffene Dateien:** [`backend/src/import/social-media.service.ts`](../backend/src/import/social-media.service.ts), [`IMPORT_TEST_URLS.md`](../IMPORT_TEST_URLS.md), neue Import-Tests  
**Status:** `[x] Erledigt`

---

## Problem
Bei vielen YouTube Shorts (z. B. `https://www.youtube.com/shorts/6wPljCnk-O4`) und Instagram Reels (z. B. „Lazy Sushi“ `reel/DbSIECEKAoo`) steht das Rezept – oder wichtige Mengenangaben/Ergänzungen – nicht in der Videobeschreibung, sondern im **angepinnten Kommentar** bzw. einem Kommentar des Creators (oft mit Hinweis wie *„Rezept in den Kommentaren“* oder bei reinen Musik-Reels ohne gesprochene Erklärung).

Bei der Live-Analyse zeigen sich **drei Lücken**:
1. **Kommentare werden bisher gar nicht abgerufen:** `SocialMediaService` prüft aktuell nur Beschreibung (Stage 1), Carousel-Bilder (Stage 2), Untertitel (Stage 3), Audio-Transkription (Stage 4) und Keyframes (Stage 5) – jedoch keine angepinnten/Creator-Kommentare (weder auf YouTube noch aus Apifys Instagram-Response `firstComment`/`latestComments`).
2. **Kontext-Durchreichen bis Stage 5 unvollständig:** Stage 5 (Keyframe-Analyse) bekommt aktuell nur `payload.description` + `transcriptText`, aber weder `commentsText` noch `subtitleText`.
3. **YouTube blockt anonymes `yt-dlp`:** Beim Abruf ohne Cookies liefert `yt-dlp` auf `6wPljCnk-O4` den Fehler `Sign in to confirm you're not a bot`. Dadurch fällt `fetchYouTubePayload()` auf oEmbed + `og:description` zurück, wodurch weder Kommentare noch Untertitel oder Video/Audio für Stage 3–5 vorliegen.

---

## Lösungskonzept

### 1. Angepinnte & Creator-Kommentare in die Social-Pipeline aufnehmen (`payload.commentsText`)
* **Instagram (Apify – 0 Zusatzkosten, 0 ms Extra-Latenz):**
  * `apify/instagram-scraper` liefert im selben API-Call bereits `firstComment` und `latestComments[]` (inkl. `ownerUsername` & `text`) mit.
  * In `fetchInstagramViaApify()` daraus gezielt `firstComment` + Creator-Kommentare (`ownerUsername === item.ownerUsername`) sowie relevante Top-Kommentare (mit Rezept-Signalen, begrenzt auf z. B. max. 5 Kommentare) extrahieren und als `payload.commentsText` speichern.
* **YouTube – bevorzugter, stabilster Weg: offizielle YouTube Data API v3 (`YOUTUBE_API_KEY` optional in `.env`):**
  * Kostenloses Standard-Kontingent (10.000 Units/Tag; ein `videos.list` + `commentThreads.list`-Abruf kostet nur ~2 Units → mehrere tausend Imports/Tag, **kein** Bot-Blocker, extrem schnell ~300 ms).
  * Ruft die vollständige Videobeschreibung + Top-Kommentare ab (`order=relevance`, `maxResults=10`).
  * Priorisiert automatisch den Kommentar mit `authorChannelId === video.channelId` (Creator-Kommentar / angepinnter Kommentar) bzw. Kommentare mit Rezept-Signalen (`hasRecipeSignals`).
* **YouTube-Ergänzung via `yt-dlp` (wenn `YTDLP_COOKIES_FILE` konfiguriert ist):**
  * `yt-dlp --get-comments --extractor-args "youtube:comment_sort=top;max_comments=5,all,0,0"` liefert `comments[]` inkl. `is_pinned` und `author_is_uploader`.
  * Nur abrufen, wenn die Videobeschreibung selbst kein vollständiges Rezept enthält (sonst unnötige Latenz).
* **Einordnung in die Kaskade & Durchreichen in alle Folgestufen:**
  * **Stage 1b („Creator-/Top-Kommentar“):** Direkt nach Stage 1 (Caption/Beschreibung) und **vor** Stage 4 (Audio) / Stage 5 (Keyframes). Kombiniert Videotitel + Beschreibung + `commentsText`. Falls auch der Kommentar nur Zutaten enthält (ohne Schritte), greift `hasExplicitInstructionSignals` und geht weiter zu Untertitel/Audio/Keyframes.
  * **Stage 2 (Carousel), Stage 3 (Untertitel), Stage 4 (Audio) & Stage 5 (Keyframes):** Alle späteren Stages erhalten den kombinierten Begleittext (`description` + `commentsText` + `subtitleText` + ggf. `transcriptText`) als `contextText`, sodass z. B. bei Musik-Reels wie „Lazy Sushi“ die Kommentare direkt zusammen mit den 5 Video-Keyframes ausgewertet werden.

### 2. Optionaler Auth-/API-Support für Social-Media-Plattformen
* Optionales `YTDLP_COOKIES_FILE` (für YouTube & Instagram) und/oder `YOUTUBE_API_KEY` (YouTube Data API v3) bzw. `APIFY_API_TOKEN` (Instagram) sauber über `.env` konfigurierbar machen, sodass ohne Konfiguration alles wie bisher funktioniert, mit Konfiguration aber zuverlässig durchläuft.

### 3. Strukturierte Import-Tests (alle Varianten abdecken)
Eine zentrale Testmatrix aufbauen (Unit-/Mock-Tests im CI + manuell ausführbares Live-Smoke-Test-Skript gegen echte URLs aus [`IMPORT_TEST_URLS.md`](../IMPORT_TEST_URLS.md)), die alle Import-Varianten systematisch abdeckt:
1. **JSON-LD Deutsch** (Chefkoch, EatSmarter, GuteKueche, Kochbar – inkl. Bild-Extraktion, kompakte Texte, Einheiten-Normalisierung)
2. **JSON-LD Englisch / US** (King Arthur, BBC Good Food – `K13` Umrechnung Cups/oz/°F → Metrisch)
3. **HTML-Fallback ohne vollständiges JSON-LD** (generische Rezeptseiten)
4. **Nicht-Rezept & Sammel-Artikel** (Wikipedia, Rezeptsammlungen → sauberer `422`-Fehler, kein Halluzinieren)
5. **WAF-/Bot-Blocker** (REWE, Allrecipes → sauberes Fehler-Banner ohne Absturz)
6. **Duplikaterkennung** (gleiche URL mit Tracking-Parametern → `409` mit Link zum bestehenden Rezept)
7. **TikTok – Zutaten in Caption, Schritte nur auf Tonspur** (`https://vm.tiktok.com/ZGdVY4qcA/` → Stage 4 Audio)
8. **YouTube Short – Rezept im angepinnten Kommentar** (`https://www.youtube.com/shorts/6wPljCnk-O4` → Stage 1b Kommentar)
9. **YouTube Short / Video – Untertitel / Audio** (Stage 3 / Stage 4)
10. **Instagram Reels** (Caption, Carousel, Audio, sowie saubere Fehlermeldung bei anonymem `429`)
11. **Multi-Screenshot-Import** (1–5 Bilder gleichzeitig)
