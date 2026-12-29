# 05 – Navigation: Rezeptdetailseite (und Unterseiten) immer ganz oben starten (`scrollTo(0, 0)`)

**Betroffene Dateien:**
* [`frontend/src/App.jsx`](../frontend/src/App.jsx) *(neue zentrale `<ScrollToTop />`-Komponente innerhalb von `<BrowserRouter>`)*
* [`frontend/src/pages/RecipeDetailPage.jsx`](../frontend/src/pages/RecipeDetailPage.jsx) *(Absicherung auch nach Laden des Rezepts / Wechsel der `:id`)*
* [`frontend/tests/e2e/rezeptbuch.spec.mjs`](../frontend/tests/e2e/rezeptbuch.spec.mjs)

**Status:** `[x] Erledigt`

---

## Problem
Da es sich um eine React-Router-SPA (`BrowserRouter`) ohne zentrales Scroll-Management handelt, behält der Browser bei Routenwechseln die vorherige `window.scrollY`-Position bei.

Wenn man in einer größeren Rezeptsammlung (z. B. 46 Rezepte) weit nach unten scrollt und dort eine Rezeptkarte antippt, öffnet sich `/rezept/:id` mitten in den Zubereitungsschritten oder ganz unten statt ganz oben beim Rezeptbild und Titel. Dasselbe gilt beim Sprung in Unterseiten (z. B. Einstellungen).

---

## Lösung
* Eine kleine, zentrale **`<ScrollToTop />`**-Komponente in [`App.jsx`](../frontend/src/App.jsx) (direkt unter `<BrowserRouter>`) einbinden, die per `useLayoutEffect` bei jedem Wechsel von `location.pathname` (nicht bei reinen `?q=`/`?zutat=`-Query-Änderungen auf derselben Seite!) sofort an den Seitenanfang springt:
  ```js
  window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  ```
* Wichtig: Reine Query-Parameter-Änderungen (`location.search` auf `/`) lösen **kein** ungewolltes Hochspringen aus – der Reset greift gezielt bei `location.pathname`-Wechseln (z. B. `/` → `/rezept/:id`, `/rezept/:id` → `/`, `/` → `/einstellungen` usw.).
* In [`RecipeDetailPage.jsx`](../frontend/src/pages/RecipeDetailPage.jsx) zusätzlich sicherstellen, dass beim Wechsel von `id` (und beim Übergang vom Lade-Skeleton zum geladenen Rezept) keine alte Scroll-Position hängen bleibt (`scrollY === 0`).

---

## Verifikation
* E2E-Test in [`rezeptbuch.spec.mjs`](../frontend/tests/e2e/rezeptbuch.spec.mjs):
  * In einer langen Rezeptliste (≥ 15 Rezepte) nach unten scrollen (`window.scrollY > 300`), ein weit unten liegendes Rezept anklicken → auf `/rezept/:id` prüfen, dass `window.scrollY === 0` und das Hero-Bild / der Zurück-Button oben im Viewport sichtbar sind.
