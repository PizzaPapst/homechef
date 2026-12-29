# 04 – „Was hast du da?“-BottomSheet: Feste Maximalhöhe ohne Springen bei der Zutatensuche

**Screenshot (Kontext):** [`Screenshot_20261228-130259.png`](./Screenshot_20261228-130259.png)  
**Betroffene Dateien:**
* [`frontend/src/components/BottomSheet.jsx`](../frontend/src/components/BottomSheet.jsx) (Zeilen 49, 82 – nutzt `panelClassName` aus Ticket 01)
* [`frontend/src/pages/CollectionPage.jsx`](../frontend/src/pages/CollectionPage.jsx) (Zeilen 859–972)
* [`frontend/tests/e2e/rezeptbuch.spec.mjs`](../frontend/tests/e2e/rezeptbuch.spec.mjs)

**Status:** `[x] Erledigt`

---

## Problem
Im großen **„Was hast du da?“**-BottomSheet schrumpft die Anzahl sichtbarer Zutaten-Pills beim Eintippen im Feld *„Zutat suchen“* stark (z. B. von 150 Pills auf 1–2 Treffer oder 0 Treffer). Da das Sheet aktuell nur `max-h-[85vh]` ohne feste Höhe besitzt, klappt es bei jedem Tastendruck drastisch zusammen und schnellt beim Löschen der Eingabe wieder nach oben – das Suchfeld wandert dabei buchstäblich unter dem Finger weg.

Zudem scrollt das *„Zutat suchen“*-Eingabefeld bei langen Zutatenlisten aktuell mit aus dem sichtbaren Bereich heraus (siehe [`Screenshot_20261228-130259.png`](./Screenshot_20261228-130259.png)).

---

## Lösung
* **Feste Maximalhöhe für das „Was hast du da?“-Sheet:**
  * Dem `BottomSheet` für *„Was hast du da?“* in [`CollectionPage.jsx`](../frontend/src/pages/CollectionPage.jsx) (Z. 859) über `panelClassName` eine feste Höhe auf Maximalhöhe geben (`h-[85dvh] max-h-[85dvh]`, mit `h-[85vh]`-Fallback für ältere Browser).
  * Durch `dvh` (*Dynamic Viewport Height*) passt sich das Sheet auf Smartphones sauber an die geöffnete Bildschirmtastatur an, bleibt aber beim Filtern/Suchen im Sheet **komplett stabil auf voller Höhe** ohne einen einzigen Pixel zu springen.
  * Kleinere Sheets (wie *„Sortieren nach“* mit nur 3 Radio-Optionen) bleiben davon unberührt und behalten ihre kompakte Inhalts-Höhe.
* **Suchfeld oben im Sheet fixiert (kein Wegscrollen):**
  * Den oberen Bereich mit dem *„Zutat suchen“*-Feld (und den ausgewählten Zutaten-Chips) oberhalb der scrollbaren „Kombinierbar“-Pills fixieren (z. B. `stickyHeader`-Prop am `BottomSheet` oder `flex-col h-full` mit eigenem `overflow-y-auto`-Container für die Kombinierbar-Liste), sodass das Suchfeld auch beim Scrollen durch viele Zutaten immer erreichbar bleibt.

---

## Verifikation
* E2E-Check in [`rezeptbuch.spec.mjs`](../frontend/tests/e2e/rezeptbuch.spec.mjs):
  * Höhe (`boundingBox().height`) des *„Was hast du da?“*-Dialogs vor Eingabe, während gefilterter Eingabe (z. B. `"Milch"`, 1 Treffer) und bei 0 Treffern (`"zzzzzz"`) vergleichen → muss identisch bleiben (Abweichung `<= 2 px`).
