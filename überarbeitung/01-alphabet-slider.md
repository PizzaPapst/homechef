# 01 – Alphabetischer A–Z-Slider (Startseite)

**Betroffene Datei:** [`frontend/src/pages/CollectionPage.jsx`](../frontend/src/pages/CollectionPage.jsx)  
**Test-Referenz:** [`frontend/tests/e2e/rezeptbuch.spec.mjs`](../frontend/tests/e2e/rezeptbuch.spec.mjs)  
**Status:** `[x] Erledigt`

---

## Ist-Zustand
Die A–Z-Leiste am rechten Rand reagiert aktuell ausschließlich auf einzelne Klicks (`onClick`) auf kleine `18×18px`-Buttons, ist bereits ab 1 Rezept sichtbar, hat eine starre vertikale Position/Höhe (`top-[178px]`, ~`520px` hoch) und aktualisiert den aktiven Buchstaben beim normalen Scrollen nicht.

---

## Gewünschte Verbesserungen

### 1. Echtes Touch-Wischen / Scrubbing (Priorität: Hoch – Mobile-First)
* **Problem:** Auf dem Smartphone lassen sich `18×18px`-Buchstaben einzeln kaum treffen; beim Wischen über den rechten Rand scrollt aktuell die normale Seite statt durch das Alphabet zu springen.
* **Lösung:**
  * Auf dem `<nav>`-Container der A–Z-Leiste `touch-none` (`touch-action: none`) und `select-none` setzen.
  * Pointer-Events (`onPointerDown`, `onPointerMove`, `onPointerUp`, `onPointerCancel` inkl. `setPointerCapture`) auf dem Container nutzen.
  * Aus `clientY` relativ zu `navRef.current.getBoundingClientRect()` direkt den aktuellen Buchstaben-Index (`0..25`) berechnen.
  * Beim Ziehen direkt (`behavior: 'auto'`) zur passenden Rezeptkarte springen (bei einzelnem Klick weiterhin `behavior: 'smooth'`).
  * Während des Ziehens eine kleine, ruhige **Buchstaben-Vorschau (Floating-Bubble)** links neben der Leiste (auf Höhe des Fingers, im `Rezeptbuch`-Stil `bg-accent text-card`) einblenden, damit man genau sieht, bei welchem Buchstaben der Finger gerade ist.

### 2. Erst ab mindestens 15 Rezepten anzeigen
* **Problem:** Bei wenigen Rezepten (z. B. 6–14 Rezepte) ist die Sammlung bereits sehr übersichtlich; die Leiste nimmt rechts unnötig `16px` Platz weg.
* **Lösung:**
  * Schwellwert einführen: `const ALPHA_BAR_MIN_RECIPES = 15;`
  * `showAlphaBar = sort === 'az' && !isFiltered && !loading && sortedRecipes.length >= ALPHA_BAR_MIN_RECIPES;`
  * Unter 15 Rezepten nutzt das Rezept-Grid automatisch wieder die volle symmetrische Breite (`px-4`).
* **Hinweis für E2E-Tests & `DESIGN_DECISIONS.md`:**
  * Der Standard-Seed enthält aktuell 6 Rezepte – in [`rezeptbuch.spec.mjs`](../frontend/tests/e2e/rezeptbuch.spec.mjs) muss der A–Z-Leisten-Test entsprechend prüfen, dass die Leiste bei `< 15` Rezepten ausgeblendet ist und erst ab `>= 15` Rezepten erscheint (z. B. über gemockte/erweiterte Rezeptliste im Test oder nach Befüllen der ~20 Start-Rezepte).
  * In [`DESIGN_DECISIONS.md`](../DESIGN_DECISIONS.md) (Entscheidung 2.1) den Schwellwert `>= 15 Rezepte` ebenfalls ergänzen.

### 3. Scroll-Spy beim normalen Scrollen
* **Problem:** Beim regulären Scrollen durch die Sammlung bleibt die grüne Markierung (`activeLetter`) auf dem ersten bzw. zuletzt geklickten Buchstaben hängen.
* **Lösung:**
  * Per `IntersectionObserver` oder gedrosseltem `scroll`-Listener (`requestAnimationFrame`) laufend ermitteln, welche Rezeptkarte aktuell ganz oben im Viewport sichtbar ist, und `activeLetter` entsprechend aktualisieren.
  * Während eines aktiven Slider-Sprungs/Scrubbings den Scroll-Spy kurz pausieren, damit es kein Flackern gibt.

### 4. Dynamische vertikale Einpassung (kein Überlappen mit Bottom-Nav)
* **Problem:** `top-[178px]` plus 26 Buchstaben à `20px` (`520px`) endet bei `698px` – auf kleineren Handy-Displays (z. B. iPhone SE `667px` oder mobilem Browser mit Adressleiste) kollidiert die Leiste mit der `64px`-Bottom-Nav oder wird unten abgeschnitten.
* **Lösung:**
  * Den Container vertikal flexibel zwischen Such-/Toolbar-Bereich und Bottom-Nav einspannen (z. B. `top-[172px] bottom-[76px]` mit `flex-col justify-between` und `max-h-[520px]` / kompakter Buchstabenhöhe), sodass alle 26 Buchstaben auf jeder Displayhöhe vollständig sichtbar bleiben.

### 5. Sauberes Verhalten über unbelegten Buchstaben beim Wischen
* **Problem:** Nicht jeder Buchstabe `A–Z` hat ein Rezept. Beim Ziehen über leere Buchstaben darf die Navigation nicht „tot“ wirken.
* **Lösung:**
  * Beim Wischen über einen unbelegten Buchstaben auf den **nächstgelegenen belegten Buchstaben** (oder den letzten vorherigen belegten Buchstaben) springen, während die Buchstaben-Bubble klares Feedback gibt.
