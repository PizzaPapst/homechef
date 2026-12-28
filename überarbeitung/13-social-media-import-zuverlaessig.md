# 13 – [PRIORITÄT: HOCH] Zuverlässiger Social-Media-Import (TikTok, Instagram, YouTube)

**Anforderungsbezug:** `K3` (Multi-Quellen-Import inkl. Social-Media-Beiträgen), `K4` (schneller Import), `K7` (kompakte Textdarstellung auch für aus Kurzvideos extrahierte Rezepte)  
**Betroffene Dateien:**
* [`backend/src/import/social-media.service.ts`](../backend/src/import/social-media.service.ts)
* [`backend/src/import/scraper.service.ts`](../backend/src/import/scraper.service.ts)
* [`backend/src/ai/ai.service.ts`](../backend/src/ai/ai.service.ts)
* [`backend/Dockerfile`](../backend/Dockerfile) (ggf. `ffmpeg` + aktuelles `yt-dlp`)

**Status:** `[x] Erledigt`

---

## Problem
Aktuell liest [`social-media.service.ts`](../backend/src/import/social-media.service.ts) ausschließlich `title` + `description` per `yt-dlp` aus. In der Praxis reicht das für echte Nutzer:innen nicht aus:
1. **Instagram (Reels & Posts):** Anonyme `yt-dlp`-Aufrufe laufen fast immer in eine Login-Wall und schlagen mit `502` fehl.
2. **TikTok & YouTube Shorts:** Viele Creator schreiben nur 1–2 Zeilen in die Caption – die eigentlichen Zutaten und Schritte werden **im Video gesprochen** oder **als Text-Overlay / Carousel-Slides** eingeblendet.
3. **Veralteter Fehlertext (`Z. 42`):** Verweist noch auf die entfernten *„bereitgestellten Demo-Beispiele“* statt auf den Screenshot-Import.

Da Social Media für die Zielgruppe eine der wichtigsten Rezeptquellen ist, muss der Import von **TikTok, Instagram und YouTube** im Alltag zuverlässig funktionieren.

---

## Vorgeschlagene Lösungs-Architektur (stufenweise Kaskade – zur gemeinsamen Abstimmung)

### Stufe 1: Zuverlässige Quellen-Beschaffung pro Plattform
| Plattform | Empfohlener Abruf-Weg | Was geliefert wird |
| :--- | :--- | :--- |
| **YouTube / Shorts** | `yt-dlp` (aktuell) + **YouTube-Untertitel/Auto-Captions** (oder Supadata / YouTube Transcript API) | Titel, Beschreibung, Thumbnail, fertiges Transkript (< 1 Sek. ohne Video-Download!), ggf. Audio-Stream |
| **TikTok** | `yt-dlp` + **Apify** (`clockworks/tiktok-scraper` o. ä.) als stabiler Fallback/Primär-Provider | Caption, Thumbnail, Video-URL, ggf. Untertitel |
| **Instagram (Reels & Carousels)** | **Apify** (`apify/instagram-scraper` / `instagram-reel-scraper`) oder dedizierter Social-Extraction-API-Provider | Caption, Thumbnail, **Video-URL (Reel)** bzw. **alle Slide-Bilder (Carousel)** |

*(Umgebungsvariable z. B. `APIFY_API_TOKEN` optional konfigurierbar, sauber abgekapselt hinter einem Provider-Interface im Backend.)*

### Stufe 2: Intelligente Extraktions-Kaskade (schnell → tief)
Statt für jedes Video blind alles herunterzuladen, arbeitet das Backend stufenweise und stoppt, sobald ein vollständiges Rezept (Zutaten + Schritte) vorliegt:

1. **Fast-Path (Caption/Beschreibung):**  
   Enthält die Beschreibung bereits erkennbare Zutaten & Mengenangaben → direkt `gpt-4o-mini` (~2–3 Sek.).
2. **Carousel-Slides (Instagram-Bilderserien):**  
   Besteht der Beitrag aus mehreren Bildern → direkt an unsere Multi-Image-Vision-Pipeline (`parseRecipeFromImages`, Ticket [`03`](./03-multi-screenshot-import.md)).
3. **Untertitel / Transkript (YouTube / TikTok):**  
   Sind fertige Captions/Auto-Subtitles verfügbar → zusammen mit der Beschreibung an `gpt-4o-mini` (~2–3 Sek., kein Audio-Download nötig).
4. **Audio-Transkription (gesprochene Reels/TikToks/Shorts):**  
   Liefert die Caption/Subtitle kein vollständiges Rezept → Audio-Spur des Videos (über `ffmpeg` / `yt-dlp -x` bzw. Apify `videoUrl`, max. ~3 Min. Kurzvideo) via **OpenAI Audio Transcription (`gpt-4o-mini-transcribe` / Whisper API)** in Text umwandeln (~3–6 Sek., ca. `$0.003` pro 30-Sek.-Reel) und zusammen mit Caption an `gpt-4o-mini` übergeben.
5. **Keyframe-Analyse (Musik-Reels mit reinem Text-Overlay):**  
   Falls auch das Audio nur Musik enthält bzw. zu wenige Zutaten liefert → per `ffmpeg` 4–8 gleichmäßig verteilte Frames (oder Szenenwechsel-Frames) aus dem Video extrahieren und gemeinsam über **OpenAI Vision (`parseRecipeFromImages`)** auslesen.

### Stufe 3: Produkt- & Test-Leitplanken
* **Kein Out-of-Scope-Konflikt im UI (`rezeptbuch.spec.mjs`):** Die Audio-/Frame-Auswertung passiert **rein serverseitig** im Hintergrund beim regulären Social-Media-Link-Import (`K3`). Im Frontend erscheinen **keine** verbotenen UI-Begriffe wie *„Audio-Import“*, *„Sprachsteuerung“*, *„Mikrofon“* oder *„Whisper“*.
* **Lade-Feedback & Timeouts:** Großzügiges Frontend-/Backend-Timeout (z. B. `45–60s` für Audio-/Frame-Fallback), jederzeit abbrechbar via `Abbrechen` (`AbortController`).
* **Fehlertext bereinigen:** In `social-media.service.ts` Z. 42 *„…oder die bereitgestellten Demo-Beispiele nutzen“* ersetzen durch *„…oder das Rezept per Screenshot importieren“*.

---

## Offene Diskussionspunkte vor Umsetzung
1. **Provider-Wahl für Instagram/TikTok:** Ist ein **Apify-Account (`APIFY_API_TOKEN`)** (Free Tier $5/Monat reicht für hunderte Test-Imports!) für den Prototyp gewünscht, oder bevorzugen wir eine Alternative (z. B. Supadata / RapidAPI / eigenes `yt-dlp` + Cookies)?
2. **Umfang für v1:** Alle 5 Kaskaden-Stufen (Caption → Carousel → Subtitles → Audio-Transkription → Keyframes) direkt komplett bauen, oder zuerst Stufen 1–4 (inkl. Apify + Audio) und Keyframes direkt mit dazu?
3. **Docker-Image:** `ffmpeg` im [`backend/Dockerfile`](../backend/Dockerfile) ergänzen (erhöht das Image um ~60 MB, ermöglicht aber saubere Audio- & Keyframe-Extraktion direkt im Container).
