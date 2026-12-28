# 02 – Doppeltes „×“ im Suchfeld auf Desktop-Browsern

**Screenshot:** [`02_double_x.png`](./02_double_x.png)  
**Betroffene Dateien:**
* [`frontend/src/index.css`](../frontend/src/index.css)
* [`frontend/src/pages/CollectionPage.jsx`](../frontend/src/pages/CollectionPage.jsx) (Zeilen 332 & 637)

**Status:** `[x] Erledigt`

---

## Problem
In Desktop-Browsern (Chrome, Edge, Safari) erscheinen im Suchfeld auf der Startseite **zwei `×`-Icons nebeneinander**, sobald Text eingegeben wird:
1. Das **native blaue Browser-`×`** (`::-webkit-search-cancel-button`), das Chromium/WebKit automatisch für `<input type="search">` rendert.
2. Unser **eigenes Lucide-`×`** (`Suche zurücksetzen`, dünn und in warmem `text-ink-muted`).

*(Betrifft auch das zweite `<input type="search">` in „Was hast du da?“ → `Zutat suchen` in `CollectionPage.jsx` Zeile 637, wo sonst ebenfalls das blaue Standard-Browser-`×` auftaucht.)*

---

## Lösung
* `type="search"` **beibehalten** (wichtig für Semantik, mobile Tastatur-„Suchen“-Taste und bestehende Playwright-E2E-Tests `getByRole('searchbox')`).
* Das native Browser-Clear-Icon global in [`frontend/src/index.css`](../frontend/src/index.css) ausblenden:
  ```css
  input[type="search"]::-webkit-search-decoration,
  input[type="search"]::-webkit-search-cancel-button,
  input[type="search"]::-webkit-search-results-button,
  input[type="search"]::-webkit-search-results-decoration {
    -webkit-appearance: none;
    appearance: none;
    display: none;
  }
  ```
* Optional: Im Sheet-Suchfeld `Zutat suchen` (`CollectionPage.jsx` Z. 637) bei vorhandenem Text (`sheetSearch`) ebenfalls ein einheitliches, eigenes Lucide-`×` anzeigen, damit beide Suchfelder konsistent funktionieren.
