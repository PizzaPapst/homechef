# Test-URLs & Plattform-Problem-Matrix für den Rezept-Import

Alle unten aufgeführten Website-, YouTube- und TikTok-URLs wurden live gegen die jeweiligen Endpunkte (`axios`/JSON-LD, `oEmbed`, `yt-dlp`) bzw. Instagram-URLs live über Apify verifiziert.

---

## 1. Deutsche Rezeptseiten mit JSON-LD (200 OK, live geprüft)

| Website | Gericht | Besonderheit zum Testen | URL |
| :--- | :--- | :--- | :--- |
| **Chefkoch.de** | Lasagne – wie beim Italiener (19 Zutaten) | Klammer-Plurale (`1 Zwiebel(n)`, `2 Knoblauchzehe(n)`), längere Zutatenliste | `https://www.chefkoch.de/rezepte/745721177147257/Lasagne.html` |
| **Chefkoch.de** | Spaghetti Bolognese (13 Zutaten) | `1 Zehe/n Knoblauch`, typische Alltags-Zutaten | `https://www.chefkoch.de/rezepte/393031127655461/Spaghetti-Bolognese.html` |
| **EAT SMARTER** | Spaghetti Bolognese Original (15 Zutaten) | Mehrfach-Leerzeichen in Mengenangaben (`50 g  Knollensellerie`) | `https://eatsmarter.de/rezepte/spaghetti-bolognese-original` |
| **GuteKueche.at** | Gefüllte Blätterteigtascherl (6 Zutaten) | Kompakt, österreichische Kürzel (`Pk`, `Stk`) | `https://www.gutekueche.at/gefuellte-blaetterteigtascherl-rezept-2872` |
| **GuteKueche.at** | Gebackene Reisknödel (15 Zutaten) | `EL`, `Stk`, viele Standardzutaten | `https://www.gutekueche.at/gebackene-reisknoedel-rezept-4422` |
| **Kochbar.de** | Gnocchi Auflauf (14 Zutaten) | Punkt-Einheiten (`800 gr. Gnocchi`) – guter Test für Normalisierung | `https://www.kochbar.de/rezept/451841/Gnocchi-Auflauf.html` |

---

## 2. Englische / US-Rezeptseiten mit JSON-LD (für `K13` Einheitenumrechnung)

| Website | Gericht | Besonderheit zum Testen | URL |
| :--- | :--- | :--- | :--- |
| **King Arthur Baking** | Simply Perfect Pancakes (8 Zutaten) | US-Brüche & Cups (`1 1/4 cups milk`) | `https://www.kingarthurbaking.com/recipes/simply-perfect-pancakes-recipe` |
| **King Arthur Baking** | Buttermilk Pancakes (9 Zutaten) | `2 cups`, `3 tablespoons` → Umrechnung nach Metrisch | `https://www.kingarthurbaking.com/recipes/buttermilk-pancakes-recipe` |
| **Love and Lemons** | Homemade Pasta (4 Zutaten) | Sehr kompakt, `2 cups all-purpose flour` + HTML-Entities (`&amp;`) | `https://www.loveandlemons.com/homemade-pasta-recipe/` |
| **BBC Good Food** | Easy Pancakes (6 Zutaten) | UK-Schreibweise ohne Leerzeichen (`100g plain flour`) | `https://www.bbcgoodfood.com/recipes/easy-pancakes` |

---

## 3. Weitere bekannte Seiten mit JSON-LD
* **Deutsch:** `chefkoch.de`, `eatsmarter.de`, `gutekueche.at`, `kochbar.de`, `emmikochteinfach.de`, `gaumenfreundin.de`, `biancazapatka.com`, `zuckerjagdwurst.com`, `eat.de`, `lecker.de`, `simply-yummy.de`, `edeka.de`, `netto-online.de`, `rewe.de` *(über Stufe B Apify-Fallback)*
* **Englisch:** `kingarthurbaking.com`, `bbcgoodfood.com`, `loveandlemons.com`, `seriouseats.com`, `simplyrecipes.com`, `recipetineats.com`

---

## 3a. Supermarkt-Rezeptseiten & Bot-Schutz-Verifikation (Ticket 03)

Live verifiziert mit `ScraperService` (Stufe A: Browser-Navigationsheader mit `axios.get`, Stufe B: Apify-Fallback `macheta~universal-bypasser` über `APIFY_API_TOKEN`):

| Website | Gericht | Stufe / Status (live geprüft) | Extrahierte Daten & Bild-Verhalten | URL |
| :--- | :--- | :--- | :--- | :--- |
| **Netto Online** | Burrata-Tannenbaum | **Stufe A (`200 OK`)** direkt mit Browser-Headern (kein Apify nötig) | JSON-LD `Recipe` vollständig (8 Zutaten, 4 Schritte, 4 Portionen). **Bild-Hinweis:** `netto-online.de/...webp` liefert ohne Browser-`Sec-Fetch-Dest: image`-Header `403` (im Browser `referrerPolicy="no-referrer"` blockiert) → wird über `ImageStorageService` (`forcePersist: true`) lokal persistiert (`200 OK`, `image/webp`). | `https://www.netto-online.de/rezeptwelt/burrata-tannenbaum.chtm` |
| **EDEKA** | Marzipankissen | **Stufe A (`200 OK`)** direkt mit Browser-Headern (kein Apify nötig) | JSON-LD `Recipe` vollständig (10 Zutaten, 8 Schritte, 24 Portionen, `PT45M`/`PT135M`). **Bild-Hinweis:** Akamai blockiert direkten `no-referrer`-Browser-Abruf (`403`) → wird über `ImageStorageService` (`forcePersist: true`) lokal persistiert (`200 OK`). | `https://www.edeka.de/rezeptwelt/rezepte/marzipankissen/` |
| **REWE** | Weihnachtsente (klassisch) | **Stufe A `403`** (`cf-mitigated: challenge`, Cloudflare) → **Stufe B Apify (`macheta~universal-bypasser`)** | JSON-LD `Recipe` in `mainEntity` (15 Zutaten, vollständige Schritte, 4 Portionen). Bild (`c.rewe-static.de`) lädt frei (`200 OK`, 2048×1365). | `https://www.rewe.de/rezepte/weihnachtsente-klassisch/` |

> **Hinweise zum Apify-Account / -Plan (Stand Live-Prüfung):**
> * Der getestete Apify-Account läuft im **`FREE`-Plan** ($5 Free Credits/Monat). Auf dem `FREE`-Plan stehen die Apify-Proxy-Gruppen `RESIDENTIAL` und `UNBLOCKER` nicht zur Verfügung (`availableCount: 0`), sondern nur US-Datacenter-Proxies (`BUYPROXIES94952`).
> * Daher scheitern `apify~website-content-crawler` und `apify~rag-web-browser` an REWEs Cloudflare-Schutz mit `403` / Timeout, während der kostenlose Store-Actor **`macheta~universal-bypasser`** (Camoufox-Browser, Preismodell `FREE`) REWE im Live-Test in ~24 s erfolgreich inkl. vollständigem JSON-LD geladen hat.
> * Bei Kaltstarts kann `macheta~universal-bypasser` unter starkem Cloudflare-Turnstile gelegentlich am 45s-Timeout scheitern. Für dauerhaft maximale Stabilität empfiehlt sich optional ein Upgrade auf einen kostenpflichtigen Apify-Plan mit `RESIDENTIAL`-/`UNBLOCKER`-Proxies (dann z. B. mit `APIFY_WEB_ACTOR=apify~website-content-crawler`).

---

## 4. Website-Negativ-Tests (Bot-Blocker ohne Token, Paywall, Sammel-Artikel, Nicht-Rezept)

| Website / Typ | Erwartetes Verhalten | URL |
| :--- | :--- | :--- |
| **Allrecipes** | HTTP `402` → globales Fehler-Banner (`502`, kein Apify-Trigger) | `https://www.allrecipes.com/recipe/21014/good-old-fashioned-pancakes/` |
| **Sally's Baking Addiction (ohne `APIFY_API_TOKEN`)** | HTTP `403` ohne gesetzten `APIFY_API_TOKEN` → globales Fehler-Banner & Screenshot-Hinweis | `https://sallysbakingaddiction.com/chewy-chocolate-chip-cookies/` |
| **Sammel-Artikel (kein Einzelrezept)** | Enthält mehrere Vorspeisen-Teaser → kein kaputtes Rezept importieren (`422`) | `https://emmikochteinfach.de/kuechentipps/weihnachten-vorspeisen/` |
| **Nicht-Rezept (Wikipedia)** | Kein Rezeptinhalt → sauberer `422`-Fehler („Kein Rezept erkannt“) | `https://de.wikipedia.org/wiki/Geschichte_der_Stadt_Bethlehem` |

---

## 5. Social-Media Plattform × Problem-Matrix (YouTube, Instagram, TikTok)

Alle 16 realen Problemfälle für Social-Media-Importe – die Pipeline gilt erst als vollständig abgenommen, wenn jeder Punkt reproduzierbar sauber funktioniert (siehe [`überarbeitung V2/08-social-import-vollstaendige-matrix-abnahme.md`](./überarbeitung%20V2/08-social-import-vollstaendige-matrix-abnahme.md)):

| # | Problem / Szenario | YouTube | Instagram | TikTok | Erwartete Stufe / Verhalten |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **S01** | **Komplettes Rezept in Caption / Beschreibung** | ✅ | ✅ | ✅ | Stage 1 (Caption) – direkt vollständig, kein Video-Download |
| **S02** | **Nur Zutaten in Caption, Schritte nur auf Tonspur** | ✅ | ✅ | ✅ | Stage 1 überspringen → Stage 4 (Audio + Caption kombinieren) |
| **S03** | **Rezept im angepinnten / Creator-Kommentar** | ✅ | ✅ | ⚪ | Stage 1b (Kommentar) bzw. Kontext-Durchreichen bis Stage 5 |
| **S04** | **Alles nur gesprochen (leere/kurze Caption)** | ✅ | ✅ | ✅ | Stage 3 (Untertitel) oder Stage 4 (Audio-Transkription) |
| **S05** | **Nur Musik + Text-Overlay / visuelles Kochen** | ⚪ | ✅ | ✅ | Stage 5 (Keyframes inkl. Start-/Endkarten + Kommentare) |
| **S06** | **Bild-Karussell / Foto-Slideshow (Multi-Slide)** | ❌ | ✅ (`/p/`) | ✅ (`/photo/`) | Stage 2 (Carousel Vision-OCR über alle Slides) |
| **S07** | **Einzelbild-Rezeptpost (Infografik / Rezeptkarte)** | ❌ | ✅ (`/p/` 1 Bild) | ⚪ | Stage 2 auch bei genau 1 Bild ohne Video ausführen |
| **S08** | **Englisches Rezept & US-Einheiten (`cups`, `tbsp`, `oz`, `°F`)** | ✅ | ✅ | ✅ | Deutsche Ausgabe + `K13`-Umrechnung auf Metrisch |
| **S09** | **Nur externer Blog-Link in Beschreibung** *(„Rezept auf meinem Blog: …“)* | ✅ | ⚪ | ❌ | Link erkennen & automatisch via `ScraperService` (JSON-LD) laden |
| **S10** | **Langes Kochvideo (> 5–15 Min.)** | ✅ | ❌ | ⚪ | Beschreibung / Blog-Link / Untertitel priorisieren (kein vorzeitiger Abbruch) |
| **S11** | **Plattform-Block / Bot-Check / Rate-Limit** | Bot-Check / Consent | Anonym `429` | `tikwm` / CDN `403` | Sauberer Provider-Fallback (YouTube API / `yt-dlp`+Cookies / Apify) |
| **S12** | **Kurzlinks, Tracking-Params & Redirect-Duplikate** | `youtu.be/`, `?si=` | `/reels/`, `?hvrq=` | `vm.tiktok.com/` | Auflösung auf kanonische ID + `409`-Duplikaterkennung |
| **S13** | **Nicht-Rezept & „Kommentiere REZEPT für DM“-Falle** | Nicht-Koch-Short | DM-Teaser | Nicht-Koch / Link-in-Bio | Strikt `422` („Kein vollständiges Rezept erkannt“), kein Halluzinieren |
| **S14** | **Mehrere Rezepte in einem Video** *(„3 schnelle Gerichte“)* | ✅ | ⚪ | ✅ | Saubere Behandlung (kein wirres Vermischen von 3 Rezepten) |
| **S15** | **Ablaufende CDN-Vorschaubilder** (`x-expires` / `oe=`) | Stabil | **Läuft ab!** | **Läuft ab!** | Vorschaubild beim Import dauerhaft lokal/persistent sichern |
| **S16** | **Privater / gelöschter / ungültiger Link** | 404 / privat | Privat / 404 | Gelöscht / 404 | Sauberer `502` mit Screenshot-Hinweis, kein Server-Crash |

---

## 6. Live geprüfte Test-URLs pro Matrix-Punkt

### A. YouTube (Videos & Shorts – alle live `200 OK` über `oEmbed` geprüft)

| Matrix-# | Testfall | Titel / Creator | URL |
| :--- | :--- | :--- | :--- |
| **S01** | Komplettes Rezept in Beschreibung | Esslust – ONE POT LASAGNE | `https://www.youtube.com/watch?v=UaHkj07IsKY` |
| **S01 / S10** | Ausführliches Rezept-Video | Mecklenburger Kochbuben – Schnelle Pfannenlasagne | `https://www.youtube.com/watch?v=8l9RdtMuUkI` |
| **S03 / S11** | **Rezept im angepinnten Kommentar** + Bot-Check | Tini – Paprika Sahne Hähnchen *(„Rezept im Kommentar“)* | `https://www.youtube.com/shorts/6wPljCnk-O4` |
| **S04** | Short – Rezept gesprochen / Untertitel | Esslust – Ganz schnelle PFANNEN-SPAGHETTI | `https://www.youtube.com/shorts/AAymBDBnpDM` |
| **S08** | Englisch + US-Einheiten (`cups`, `tbsp`, `tsp`) | Debbie's Kitchen Corner – Fluffy Pancakes in 60s | `https://www.youtube.com/shorts/QzBr6ufsE2s` |
| **S09** | Externer Blog-Link in Beschreibung (JSON-LD-Blog!) | Emmi kocht einfach – Klassische Lasagne | `https://www.youtube.com/watch?v=0mdnCM2MpdQ` |
| **S09 / S10** | Externer Blog-Link + Langformat (> 10 Min.) | Sallys Welt – Lasagne nach Sallys Art | `https://www.youtube.com/watch?v=JEXkRj6rul4` |
| **S10** | Langformat-Grundrezept | Sallys Welt – Pfannkuchen Grundrezept | `https://www.youtube.com/watch?v=PlKzs77aCM0` |
| **S10 / S12** | **Sehr langes Video (~20 Min.) + Werbung/Affiliate-Links + `&t=586s`-Timestamp** | Westmünsterland BBQ – Zwiebelfleisch Rezept mit Gelinggarantie | `https://www.youtube.com/watch?v=GkvIRuO9sRg&t=586s` |
| **S12** | Kurzlink + Tracking-Param *(Duplikat zu `UaHkj07IsKY`!)* | Esslust – ONE POT LASAGNE (`youtu.be` + `?si=`) | `https://youtu.be/UaHkj07IsKY?si=testduplicate` |
| **S13** | Nicht-Rezept-Short *(muss `422` liefern!)* | Cat, You're Not Cooking Today! 😂 | `https://www.youtube.com/shorts/6NrVOt9X9_U` |
| **S14** | Mehrere Rezepte in einem Video *(3 Gerichte)* | CUISINI – 3 Schnelle Pfannengerichte in 15 Min. | `https://www.youtube.com/watch?v=D6fsFYW8WK4` |
| **S16** | Nicht existierendes Video *(muss `502` liefern!)* | Ungültige Video-ID | `https://www.youtube.com/watch?v=INVALID0000` |

### B. Instagram (Reels & Posts)

| Matrix-# | Testfall | Titel / Besonderheit | URL |
| :--- | :--- | :--- | :--- |
| **S01 / S08 / S11** | Komplettes englisches Rezept in Caption + US-Einheiten (`cups`/`tbsp`) + Tracking-Param | Crispy Rice Salad *(Apify Stage 1)* | `https://www.instagram.com/reel/DYAdRC1R4pS/?hvrq=NXAzbDRkZGluOXYz` |
| **S02 / S15** | Zutaten in Caption, Schritte nur auf Tonspur + ablaufende CDN-Bild-URL | Kichererbsensalat mit Avocado & Feta *(Stage 4 Audio)* | `https://www.instagram.com/reel/DZ4nnWhtD4R/?fqnt=OHowYnFiNzR4cDIz` |
| **S03 / S05 / S15** | **Endgegner:** Nur Musik + Text-Overlay/visuell + hilfreiche Kommentare | Lazy Sushi *(Stage 5 Keyframes + Kommentare)* | `https://www.instagram.com/reel/DbSIECEKAoo/?jplx=bGd5M3J3YTVzbDd5` |
| **S12** | Gleiches Reel ohne Query-Param / mit `/reels/` *(Duplikat zu `DYAdRC1R4pS`!)* | Crispy Rice Salad (URL-Variante) | `https://www.instagram.com/reels/DYAdRC1R4pS/` |
| **S16** | Nicht existierendes Reel *(muss `502` liefern!)* | Ungültiger Shortcode | `https://www.instagram.com/reel/INVALID_TEST_000/` |
| **S06** | *Offen – aus Insta-App ergänzen:* Multi-Slide Karussell (`/p/...`) | *(z. B. Rezept-Karussell mit Zutaten auf Slide 2 & Schritten auf Slide 3–5)* | `TODO: Link aus Instagram-App einfügen` |
| **S07** | *Offen – aus Insta-App ergänzen:* Einzelbild-Rezeptkarte (`/p/...`) | *(1 Bild mit Rezepttext als Infografik, leere Caption)* | `TODO: Link aus Instagram-App einfügen` |
| **S13** | *Offen – aus Insta-App ergänzen:* „Kommentiere REZEPT für DM“-Falle | *(Teaser-Reel ohne Rezept in Caption/Audio/Kommentar → muss `422` liefern)* | `TODO: Link aus Instagram-App einfügen` |

### C. TikTok (Videos & Photo-Slideshows – alle live per `yt-dlp` verifiziert)

| Matrix-# | Testfall | Titel / Besonderheit | URL |
| :--- | :--- | :--- | :--- |
| **S01 / S08** | Komplettes englisches Rezept in Caption + US-Einheiten (`tbsp`/`cup`/`oz`) | `@recipeincaption` – Garlic Butter Spaghetti | `https://www.tiktok.com/@recipeincaption/video/7532985862854921477` |
| **S02 / S11 / S12 / S15** | Zutaten in Caption, Schritte nur auf Tonspur + Kurzlink + CDN `403` + `x-expires`-Bild | Überbackene Hähnchen Soße auf Kartoffelpüree *(Stage 4 Audio)* | `https://vm.tiktok.com/ZGdVY4qcA/` |
| **S05 / S13** | 10s Musik-Video + reine Zutaten-Teaser-Caption („Full recipe link in bio“) | `@joandbart` – THE BEST ONION PASTA *(Grenzfall: Keyframes vs. Teaser)* | `https://www.tiktok.com/@joandbart/video/7540731233383304480` |
| **S13** | Nicht-Rezept-Video *(6s Katzenvideo → muss `422` liefern!)* | `#cat #funny` | `https://vm.tiktok.com/ZN8yGUCVo/` |
| **S16** | Gelöschtes / ungültiges TikTok *(muss `502` liefern!)* | Ungültige Video-ID | `https://www.tiktok.com/@invalid/video/0000000000000000000` |
| **S06 / S12 / S15** | **TikTok Photo-Slideshow (`/photo/`, 23 Slides!)** + Kurzlink (`vm.tiktok.com`) + `tikwm` `403` + `yt-dlp` Unsupported | `@recipeheaven` – Waffles Slideshow *(23 Bilder via `/video/`-Rehydration)* | `https://vm.tiktok.com/ZGdVByoxH/` |
