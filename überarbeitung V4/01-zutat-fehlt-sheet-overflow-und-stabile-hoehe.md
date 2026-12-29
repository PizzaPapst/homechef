# 01 – „Zutat fehlt?“-BottomSheet: Horizontales Überlaufen/Scrolling verhindern & Sheet-Höhe stabilisieren

**Screenshots:** [`Screenshot_20261228-125645.png`](./Screenshot_20261228-125645.png), [`Screenshot_20261228-125648.png`](./Screenshot_20261228-125648.png)  
**Betroffene Dateien:**
* [`frontend/src/components/BottomSheet.jsx`](../frontend/src/components/BottomSheet.jsx) (Zeilen 49, 82)
* [`frontend/src/pages/RecipeDetailPage.jsx`](../frontend/src/pages/RecipeDetailPage.jsx) (Zeilen 1476–1585)
* [`backend/src/ai/ai.service.ts`](../backend/src/ai/ai.service.ts) (Zeile 548 – `getSubstitutes` Prompt)
* [`frontend/tests/e2e/rezeptbuch.spec.mjs`](../frontend/tests/e2e/rezeptbuch.spec.mjs)

**Status:** `[x] Erledigt`

---

## Problem
1. **Horizontales Überlaufen & Wegscrollen im Sheet (siehe Screenshots `125645` & `125648`):**
   * Wenn die KI für eine Ersatzzutat ein langes `ratio` zurückgibt (z. B. *„1:2 (1 Teelöffel Backpulver = 0,5 Teelöffel Natron + 0,5 Teelöffel Essig oder Zitronensaft)“*), sprengt das `<span className="... shrink-0">{ratioLabel}</span>` in [`RecipeDetailPage.jsx`](../frontend/src/pages/RecipeDetailPage.jsx) (Z. 1567) die Kartenbreite rechts hinaus.
   * Weil der Scroll-Container in [`BottomSheet.jsx`](../frontend/src/components/BottomSheet.jsx) (Z. 82) nur `overflow-y-auto` (implizit `overflow-x: auto`) besitzt, lässt sich dadurch der **gesamte Sheet-Inhalt horizontal verschieben**, was auf dem Handy extrem nervig ist.
2. **Starkes Springen der Sheet-Höhe beim Zutat-Wechsel:**
   * Beim Wechsel zwischen Zutaten (`Mehl` → `Backpulver` → `Milch`) schrumpft der Ergebnisbereich während des Ladens auf einen winzigen Spinner (`py-6`) zusammen und springt danach mit den 3 Ersatz-Karten wieder mehrere hundert Pixel nach oben – und auch zwischen unterschiedlich langen Antworten ändert sich die gesamte Sheet-Höhe ständig.

---

## Lösung

### 1. Horizontales Überlaufen im Frontend & Backend doppelt absichern
* **[`BottomSheet.jsx`](../frontend/src/components/BottomSheet.jsx):**
  * Scroll-Container (Z. 82) auf `overflow-y-auto overflow-x-hidden` setzen, sodass kein BottomSheet jemals horizontal scrollen kann.
  * Mobile Viewport-Höhe sauber mit `max-h-[85dvh]` (Fallback `max-h-[85vh]`) und optionalem `panelClassName`-Prop unterstützen.
* **[`RecipeDetailPage.jsx`](../frontend/src/pages/RecipeDetailPage.jsx) (Z. 1554–1579):**
  * Ersatz-Karte mit `overflow-hidden min-w-0` versehen.
  * Kopfzeile der Karte auf `flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 min-w-0` umstellen:
    * `item.name`: `min-w-0 break-words`.
    * `ratioLabel`: kein überlaufendes `shrink-0` – stattdessen `max-w-full break-words leading-snug` (kurze Ratios wie `1:1 (1 TL)` stehen weiter sauber rechts neben dem Namen, längere Angaben brechen ordentlich innerhalb der Karte um).
* **[`ai.service.ts`](../backend/src/ai/ai.service.ts) (Z. 548):**
  * Im `getSubstitutes`-Prompt explizit vorgeben, dass `ratio` **kurz und kompakt** sein muss (z. B. `"1:1"`, `"1:2"`, `"60 g pro Ei"`, `"0,5 TL pro TL"`, max. ~25 Zeichen) und ausführliche Umrechnungs-/Anwendungshinweise in `hint` gehören.

### 2. Ruhige, fixierte Mindesthöhe gegen Höhen-Springen
* Dem **„Zutat fehlt?“**-Sheet über `panelClassName` eine feste Mindesthöhe (z. B. `min-h-[64dvh] max-h-[85dvh]`) bzw. dem Ergebnisbereich (`Ersatz für …`) eine stabile Mindesthöhe (z. B. `min-h-[290px]`) geben, sodass Header, Zutaten-Auswahl und der untere Button **„Ersatzzutat wählen“** beim Zutat-Wechsel ruhig an derselben Position bleiben und nur minimal nachgeben, wenn ausnahmsweise sehr lange Texte entstehen.
* Während `currentSubEntry?.loading` statt eines kleinen einzeiligen Spinners **3 kompakte Skeleton-Karten** (in Größe der normalen Ersatz-Karten) anzeigen – kein Zusammenklappen beim Nachladen.

### 3. Verifikation
* E2E-/UI-Check mit sehr langem `ratio`-String: `scrollWidth <= clientWidth` im Sheet-Scroll-Container und in der Ersatz-Karte (kein horizontales Scrollen), plus stabile Sheet-Höhe beim Zutat-Wechsel.
