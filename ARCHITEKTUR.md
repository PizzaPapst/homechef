# Architektur- und Konzeptionsspezifikation – Prototyp Rezeptverwaltung

Dieses Dokument ist der verbindliche Bauplan für die Umsetzung des Prototyps in `code/` (Phase 3 des HCD-Prozesses) und zugleich Grundlage für Kapitel 4 der Masterarbeit. Alle funktionalen und gestalterischen Entscheidungen leiten sich strikt aus [ANFORDERUNGEN.md](./ANFORDERUNGEN.md) (`K1`–`K14`) ab.

---

## 1. Tech-Stack & Deployment

| Bereich | Technologie | Begründung |
| :--- | :--- | :--- |
| **Frontend** | **React 19 (JavaScript, `.jsx`) + Vite + Tailwind CSS + `vite-plugin-pwa`** | Bewährter Stack, schnelle Entwicklung, vollwertige installierbare PWA (Manifest, Service Worker, `share_target`) für Smartphone-Tests. |
| **Icons** | `lucide-react` | Klare, pragmatische Strich-Icons, geringes Bundle-Gewicht. |
| **Routing** | `react-router-dom` | Saubere, bookmarkbare Routen für Sammlung, Import, Rezeptdetail, Kochmodus, Einkauf und Admin-Reset. |
| **Backend** | **NestJS (schlank neu aufgesetzt) + Prisma ORM + PostgreSQL 15** | Bewährte Server-Infrastruktur (analog zu `HomeChef`), aber ohne Altlasten (`MealPlan`, `DailyRecipe`, `Calories`, `Categories`). |
| **KI & Extraktion** | **OpenAI API (GPT-Modelle, z.\,B.\ `gpt-4o-mini` / `gpt-4o` via `openai`-SDK)** + selektiv übernommene Scraper-Logik (`cheerio`, `youtube-dl-exec`) aus `HomeChef` | Echte URL-, Social-Media- und Screenshot-Extraktion (Vision), automatische Einheitenkonvertierung beim Import sowie Ersatzzutaten-Vorschläge + zuverlässige Fallback-Beispiele. |
| **Deployment** | **Docker Compose** (`postgres:15`, `backend`, `frontend` via Nginx) kompatibel zum bestehenden `proxy-net` | Direkt auf dem eigenen Server unter eigener Domain hostbar (HTTPS für echte PWA-Installation & Wake-Lock API). |

---

## 2. Ordnerstruktur (`code/`)

```text
code/
├── ANFORDERUNGEN.md            # Verbindliche Anforderungen K1–K14 + Out-of-Scope
├── ARCHITEKTUR.md              # Dieses Dokument
├── docker-compose.yml          # Lokale Entwicklung & Server-Deployment
├── .env.example                # Umgebungsvariablen (DB, OPENAI_API_KEY, ADMIN_RESET_KEY)
├── frontend/                   # React (JS) + Vite + Tailwind + vite-plugin-pwa
│   ├── public/                 # PWA-Icons & Demo-Rezeptbilder
│   ├── src/
│   │   ├── api/                # Zentraler Fetch-Client zum Backend
│   │   ├── components/         # Wiederverwendbare UI-Bausteine (BottomNav, RecipeCard, ...)
│   │   ├── pages/              # Sammlung, Import, RezeptDetail, Einkauf, Einstellungen, AdminReset
│   │   └── utils/              # Portionsskalierung, Einkaufslisten-Textexport, Wake-Lock Hook
│   └── tests/e2e/              # Automatisierte Playwright-QA-Checks (390x844 Viewport)
└── backend/                    # Schlankes NestJS + Prisma Backend
    ├── prisma/
    │   ├── schema.prisma       # Minimalistisches Schema (nur K1–K14)
    │   └── seed.ts             # 6 realistische deutsche Alltagsrezepte + Reset-Logik
    └── src/
        ├── recipes/            # CRUD, Suche (Titel + Zutaten), Bearbeitung (K11)
        ├── notes/              # Separate Rezeptnotizen (K9 – AI-Only U3-Sonde)
        ├── import/             # URL-, Social-Media- & Screenshot-Import + Auto-Einheitenkonvertierung (K3, K4, K13)
        ├── substitutes/        # Kontextpassende Ersatzzutaten (K11 / HK4.5 – Human-Only Sonde)
        ├── shopping/           # Einkaufsliste inkl. Mengenaddition, Haushalts-Sync & Bring!-Export (K10, K12)
        ├── settings/           # Globale App-Einstellungen (Einheitensystem: metrisch vs. US, K13)
        └── admin/              # Geschützter 1-Klick-Reset auf Seed-Stand für Usability-Tests
```

---

## 3. Datenmodell (Prisma / PostgreSQL)

Bewusst schlank gehalten – **ohne** `User/Login`, **ohne** `MealPlan`, **ohne** `Category`, **ohne** `DailyRecipe` und **ohne** `calories`:

- **`Recipe`**: `id`, `title`, `description?`, `sourceType` (`WEB` | `SOCIAL` | `SCREENSHOT` | `MANUAL`), `sourceUrl?`, `imageUrl?`, `servings` (`Int`, Standard `2` oder `4`), `prepTimeMinutes?`, `cookTimeMinutes?`, `createdAt`, `updatedAt`.
- **`Ingredient`**: `id`, `recipeId`, `name`, `normalizedName`, `amount` (`Float?`), `unit` (`String?`), `stepNumber` (`Int?` – optionale Zuordnung zum Arbeitsschritt für `K6`/`HK5.5`), `orderIndex`.
- **`Instruction`**: `id`, `recipeId`, `stepNumber`, `text` (kompakter Textschritt, inkl. Mengenreferenz für scrollarme Ansicht).
- **`RecipeNote`** *(eigene Entität für **`K9` – AI-Only U3-Sonde**)*: `id`, `recipeId`, `text`, `createdAt`, `updatedAt`. Bleibt strikt getrennt vom Rezepttext, sodass das Originalrezept unverändert bleibt.
- **`ShoppingItem`** *(für **`K10`** & **`K12`**)*: `id`, `name`, `normalizedName`, `amount` (`Float?`), `unit` (`String?`), `checked` (`Boolean`), `sourceRecipeTitles` (`String[]`), `updatedAt`.
- **`AppSettings`** *(Singleton für **`K13`**)*: `id`, `unitSystem` (`METRIC` | `IMPERIAL`, Standard `METRIC`). Steuert die automatische Einheitenkonvertierung beim Rezept-Import.

---

## 4. REST-API-Endpunkte (`/api/...`)

| Methode & Pfad | Funktion | Anforderung |
| :--- | :--- | :---: |
| `GET /api/recipes?q=...` | Alle Rezepte oder kombinierte Suche nach **Titel** und **Zutaten** (komma-/leerzeichengetrennte Mehrfachzutaten für Resteverwertung). | `K2`, `K8` |
| `GET /api/recipes/:id` | Einzelrezept inkl. Zutaten, Schritten und separaten Notizen (`notes`). | `K2`, `K7`, `K9` |
| `POST /api/recipes` | Rezept speichern (nach Import-Vorschau oder manuellem Anlegen). | `K2`, `K3`, `K4` |
| `PATCH /api/recipes/:id` | Rezept dauerhaft anpassen (Titel, Portionen, Zeiten, Zutaten, Schritte). | `K11` |
| `DELETE /api/recipes/:id` | Rezept entfernen. | `K2` |
| `POST /api/recipes/:id/notes` / `PATCH` / `DELETE` | Persönliche Notizen am unveränderten Rezept anlegen, bearbeiten, löschen. | `K9` *(U3-Sonde)* |
| `POST /api/import/url` | Extraktion aus Web-URL oder Social-Media-Link (JSON-LD/Cheerio + OpenAI GPT) inkl. **automatischer Umrechnung fremder Maßeinheiten** ins global gewählte Einheitensystem + zuverlässige Demo-Vorlagen. | `K3`, `K4`, `K7`, `K13` |
| `POST /api/import/screenshot` | Bild-/Screenshot-Upload (`multipart/form-data`) → OpenAI-Vision-Extraktion inkl. automatischer Einheitenkonvertierung + strukturierte Text-Vorschau. | `K3`, `K4`, `K7`, `K13` |
| `POST /api/substitutes` | Kontextpassende Ersatzzutaten (`{ ingredient, recipeTitle, dishContext: "sweet" | "savory" }`) – sofortige kuratierte Basis-Antworten + OpenAI-GPT-Fallback für beliebige Zutaten. | `K11` *(U3-Sonde `HK4.5`)* |
| `GET /api/shopping` | Aktuelle synchronisierte Haushalts-Einkaufsliste abrufen. | `K10`, `K12` |
| `POST /api/shopping/from-recipe` | Ausgewählte Rezeptzutaten übernehmen und **gleiche Zutaten/Einheiten automatisch addieren** (z.\,B.\ `200 g` + `500 g` = `700 g`). | `K10` |
| `PATCH /api/shopping/:id` / `DELETE` | Artikel abhaken, Menge ändern oder abgewählte Artikel entfernen. | `K10`, `K12` |
| `GET /api/shopping/bring-export` | Liefert eine kompakte, Bring!-kompatible HTML/JSON-LD-Seite der offenen Einkaufslisten-Artikel für den direkten **„Zu Bring! hinzufügen“**-Deeplink. | `K10`, `K12` |
| `GET /api/settings` / `PATCH /api/settings` | Globales Einheitensystem (`METRIC` vs.\ `IMPERIAL`) lesen und speichern. | `K13` |
| `POST /api/admin/reset` | Setzt Datenbank (via Header `x-admin-key`) komplett auf den definierten 6-Rezepte-Seed-Zustand zurück. | Evaluation (Phase 4) |

---

## 5. Informationsarchitektur & Screens (`K1`–`K14`)

**Design-Leitlinie (`K1`, `K5`, `K6`):** Pragmatisch, ruhig, kontrastreich, werbefrei, daumenfreundliche Touch-Targets ($\ge 44\,\text{px}$), Mobile-First (`max-w-[430px]` zentriert auf Desktop, Vollbild als PWA auf Smartphone). Farb- und Typografie-Akzente können grob an der Figma-Vorlage ausgerichtet werden, ohne deren überzählige Elemente zu übernehmen.

**Globale Bottom-Navigation (3 Tabs) + dezentes Einstellungs-Icon im Header:**
1. **Sammlung** (`/`) – Startscreen (`K2`, `K8`)
   - Schlichter Header mit App-Titel und kleinem Zahnrad-Icon zu `/einstellungen`.
   - Prominente Suchleiste oben (Placeholder: *„Nach Gericht oder Zutaten suchen, z. B. Tomaten, Nudeln…“*).
   - Ruhiges 1- oder 2-spaltiges Rezeptkarten-Raster mit ansprechendem Foto, Titel und Zubereitungszeit (keine Kalorien, keine Filter-Chips!).
2. **Import (`+`)** (`/import`) – Schneller Multi-Quellen-Import (`K3`, `K4`, `K7`, `K13`)
   - 3 klare Register/Buttons: **Link (Web / Social Media)** | **Screenshot / Foto** | **Manuell**.
   - Schnelle Auswahl vorbereiteter Beispiel-Links/-Screenshots (inkl. eines US-Rezepts mit `cups`/`tbsp`, um die automatische Einheitenkonvertierung ins globale System live zu erleben).
   - Zeigt unmittelbar die bereinigte Text-Vorschau (Titel, Portionen, konvertierte Zutaten, Schritte) → 1-Klick **„In Sammlung speichern“**.
3. **Einkauf** (`/einkauf`) – Abhakbare Einkaufsliste, Haushalts-Sync & Export (`K10`, `K12`)
   - Gruppierte, summierte Zutatenliste mit großen Checkboxen und Herkunftshinweis (*„für 2 Rezepte“*).
   - Schlichter **Haushalts-Sync**-Hinweis („Gemeinsame Liste aktiv“ + Aktualisieren-Button / Polling alle 10 s).
   - **Export-Leiste für bestehende Alltags-Tools:**
     - **„Zu Bring! hinzufügen“**: Übergibt die offenen Einkaufsartikel per offiziellem Bring!-Import-Deeplink (über `/api/shopping/bring-export`).
     - **„Als Text kopieren / senden“**: Kopiert die formatierte Einkaufsliste (Plain-/Rich-Text) direkt in die Zwischenablage (bzw. öffnet auf Mobilgeräten das native Teilen-Sheet für Notizen/Messenger).
   - Manuelles Hinzufügen einzelner Artikel + „Abgehakte entfernen“.

**Detail- & Arbeits-Screens (kein separater Kochmodus nötig!):**
4. **Rezept-Detailansicht** (`/rezept/:id`) – Direkt küchentauglich (`K6`, `K7`, `K9`, `K10`, `K11`, `K13`, `K14`)
   - **Automatisches Keep-on-Display (`K14`):** Beim Öffnen der Rezept-Detailseite wird `navigator.wakeLock` automatisch aktiviert (kleiner, unaufdringlicher Status-Badge oben: *„Display bleibt an“*, optional antippbar zum Deaktivieren). Ein separater „Kochmodus“-Button entfällt bewusst zugunsten direkter Einfachheit.
   - Kompaktes Rezeptbild, Titel, Zeitangaben und **Portionsstepper (`-` / `+`)** (`K13`; kein manueller Einheiten-Umschalter am Rezept!).
   - Klare Aktionsleiste: **„Auf Einkaufsliste“** (kompaktes Auswahl-Sheet zum Abwählen vorhandener Grundvorräte, `K10`) und **„Bearbeiten“** (`K11`).
   - **Kompakte Gesamt-Zutatenliste** (mit dynamisch skalierten Mengen) zum schnellen Überblick – direkt an jeder Zutat (oder im Bearbeiten-Modus): dezenter Button **„Ersatz?“** für gerichtspezifische Ersatzzutaten (`K11` / `HK4.5` – **`Human-Only`-Sonde**).
   - **Anleitungsschritte mit zugehörigen Zutaten direkt über jedem Schritt (`K6`, `K7`):** Über jedem einzelnen Zubereitungsschritt werden kompakt die für genau diesen Schritt benötigten Zutaten samt aktuell skalierter Menge angezeigt, sodass beim Kochen kein Hin- und Herscrollen zur Zutatenliste nötig ist.
   - **Separater Bereich „Eigene Notizen“** (`K9` – **`AI-Only`-Sonde**): Klar visuell vom Rezept getrenntes Notizfeld für persönliche, kontextuelle Hinweise (*„z. B. Wenn Julia mitisst, Mais weglassen“*), ohne das Originalrezept zu verändern.
5. **Einstellungen** (`/einstellungen`) – Globale Präferenzen (`K13`)
   - Wahl des **globalen Einheitensystems**: **Metrisch (`g`, `ml`, `°C` – Standard)** vs. **US-Einheiten (`cups`, `oz`, `°F`)** mit kurzem Hinweis, dass importierte Rezepte automatisch in das gewählte System überführt werden.
6. **Admin-Reset-Seite** (`/admin`, nicht in der normalen Navigation verlinkt)
   - Einfaches Passwort-/Key-Feld + Button **„Testdaten auf Ausgangszustand zurücksetzen“** für den 1-Klick-Reset zwischen den 12 Usability-Tests.

---

## 6. Seed-Datensatz (6 realistische deutsche Alltagsrezepte)

Jeder Test startet nach Reset mit denselben 6 alltagsnahen Rezepten (mit echten, lizenzfreien/lokalen Fotos, bewussten Überschneidungen für Resteverwertung `K8`, Mengenaddition `K10` und Ersatzzutaten `K11`):

1. **Cremige Tomaten-Pasta** (20 Min, 2 Portionen – *Tomaten, Zwiebel, Knoblauch, Pasta, Sahne*) → Resteverwertung & Mengenaddition.
2. **Rotes Linsencurry** (25 Min, 4 Portionen – *Rote Linsen, Zwiebel, Knoblauch, Kokosmilch, stückige Tomaten*) → Skalierung 4 $\rightarrow$ 1–2 Portionen (`K13`) & Mengenaddition mit Rezept 1 (`Zwiebel`, `Knoblauch`, `Tomaten`).
3. **Fluffige Pfannkuchen** (15 Min, 2 Portionen – *Mehl, Milch, 2 Eier, Zucker*) → **Süßes Gericht mit Ei** für die `HK4.5`-Ersatzzutaten-Sonde (Ei $\rightarrow$ Apfelmus/Banane).
4. **Gemüse-Omelett / Bauernpfanne** (20 Min, 2 Portionen – *Kartoffeln, Paprika, Zwiebel, 3 Eier*) → **Herzhaftes Gericht mit Ei** als direkter Kontrast für `HK4.5` (Ei-Ersatz herzhaft $\neq$ süß!).
5. **Ofengemüse mit Feta** (35 Min, 4 Portionen – *Paprika, Zucchini, Kartoffeln, Feta, Olivenöl*) → Resteverwertung & US-Einheiten-Testoption.
6. **Schnelle Gemüse-Nudelpfanne** (15 Min, 2 Portionen – *Nudeln, Paprika, Zucchini, Sojasoße*) → Schnelles Feierabendgericht & Resteverwertung.

**Vorbereitete Demo-Import-Beispiele (als zuverlässiges Test-Sicherheitsnetz im Import-Tab):**
- **US-Blog-URL (`American Chocolate Chip Pancakes` mit `cups` & `tbsp`):** Testet die automatische Umrechnung ins globale metrische System (`K13`) beim Import.
- **Social-Media-Reel-Beispiel (`One-Pot Zitronen-Pasta`):** Testet Video-zu-Text-Extraktion (`K3`, `K7`).
- **Screenshot-Beispiel (`Kartoffel-Brokkoli-Auflauf`):** Testet Bild-Extraktion (`K3`).

---

## 7. Harte Negativ-Leitplanken (Out-of-Scope – STRIKT VERBOTEN!)

Coding-Agenten dürfen **keines** der folgenden Elemente implementieren (wird vom QA-Agenten automatisiert geprüft!):
- ❌ **Keine** Filter-Leiste / Kategorien-Chips / Ernährungsfilter / Zeitfilter (`A14`/`B16`)
- ❌ **Kein** Wochenplan / Mehrtagsplaner / Kalender (`A15`/`B20`)
- ❌ **Kein** Audio-/Sprach-Import und keine Sprachsteuerung (`A16`)
- ❌ **Kein** Rezept-Teilen-Button (`A17`/`B19`)
- ❌ **Kein** Schriftgrößen- oder Zoom-Schalter (`A18`/`B13` – bewusster U3-Prüfpunkt!)
- ❌ **Kein** Supermarkt-Offline-Banner oder spezieller Offline-Indikator (`B14`)
- ❌ **Kein** Login / Account-Zwang, **keine** Kalorienanzeige, **kein** „Rezept des Tages“, **keine** Bewertungssterne / Community-Feeds (`K1`, `K6`)

---

## 8. Test- & QA-Abnahmekriterien (für den automatisierten QA-Agenten)

Ein Build gilt erst als `PASS`, wenn folgende automatisierte Prüfungen grün sind:
1. **Build & Syntax:** `frontend`: `npm run build` fehlerfrei; `backend`: `npm run build` + Unit-Tests für Skalierung/Einheitenumrechnung (`K13`) und Mengenaddition (`K10`) grün.
2. **Playwright E2E im Mobile-Viewport (`390×844`):**
   - Sammlung lädt 6 Seed-Rezepte; Suche nach Titel (`Curry`) und nach Zutaten (`Tomaten, Zwiebel`) liefert korrekte Treffer (`K2`, `K8`).
   - Import-Flow (URL-Beispiel inkl. US-Cups-Konvertierung + Screenshot-Beispiel) extrahiert Text, rechnet Einheiten automatisch ins globale Einheitensystem um und speichert neues Rezept (`K3`, `K4`, `K7`, `K13`).
   - Rezept-Detail: Automatisches Keep-on-Display-Signal vorhanden (`K14`); Portionsskalierung ändert Zutaten & die über jedem Schritt angezeigten Zutatenmengen korrekt (`K6`, `K13`); kein separater Einheiten-Umschalter am Rezept und kein unnötiger Kochmodus-Button.
   - Rezept bearbeiten speichert Änderung dauerhaft; „Ersatz?“-Button zeigt kontextabhängigen Ersatz für Ei in süßem vs. herzhaftem Gericht (`K11`).
   - Separates Notizfeld speichert persönliche Notiz ohne den Original-Rezepttext zu verändern (`K9`).
   - Einkaufsliste: Zutaten aus 2 Rezepten werden korrekt addiert, lassen sich abhaken sowie über „Zu Bring! hinzufügen“ und „Als Text kopieren“ exportieren (`K10`, `K12`).
   - Einstellungen: Globales Einheitensystem (`Metrisch` vs. `US-Einheiten`) lässt sich umschalten und persistiert (`K13`).
   - **Negativ-Test:** Kein Element für Filter, Wochenplan, Rezept-Teilen, Schriftgröße/Zoom, Login oder Kalorien im DOM vorhanden.
   - **Accessibility-Check:** Alle interaktiven Bedienelemente sind echte `<button>`/`<a>`/`<input>` mit lesbarem Text oder `aria-label` (Voraussetzung für synthetische Browser-Agenten in Phase 4).

---

## 9. Visuelle & Interaktions-Orientierung (Figma-Referenz `HomeChef`)

Aus der bestehenden Figma-Vorlage werden gezielt die bewährten, pragmatischen Layout- und Interaktionsmuster übernommen (Farbpalette darf frisch, ruhig und pragmatisch gewählt werden):
- **Startscreen / Sammlung:** Zentrierte runde Such-Pill oben (`Rezepte durchsuchen`), darunter weiße Rezeptkarten mit runden Ecken und dominanten Rezeptfotos (2-spaltiges Grid bzw. hervorgehobene erste Karte) auf hellem, ruhigem Hintergrund.
- **Import-Vorschau:** Sticky Bottom-Bar mit direktem **`Bearbeiten` / `Speichern`**-Button-Paar nach der Extraktion für schnellen 1-Klick-Import (`K4`).
- **Rezeptdetail-Layout:** Randloses Hero-Foto mit rundem Zurück-Button (`←`), klar gegliederte Abschnitte mit feinen Trennlinien (**Aufwand** mit tabellarischer Zeitübersicht → **Zutaten** mit **`Für X Portionen`** und großen **`-` / `+`**-Buttons direkt rechts daneben + breitem Button **`Zur Einkaufsliste`** direkt unter der Zutatenliste → **Zubereitung** mit schrittbezogenen Zutaten direkt über jedem Schritt → **Eigene Notizen** [`K9`] → **Quelle**).
- **Bewusst NICHT aus Figma übernommen:** Keine `kcal`-Werte / kein Abschnitt `Nährwerte`, kein `Teilen`-Button neben `Bearbeiten`, kein Benutzerprofil-/Login-Icon (stattdessen Zahnrad-Icon für `/einstellungen`).

