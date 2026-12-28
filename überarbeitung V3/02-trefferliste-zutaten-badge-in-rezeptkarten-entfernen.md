# 02 – Trefferliste: Redundante Zutaten-Badges in Rezeptkarten entfernen (Figma 142:1889)

**Screenshot (Ist-Zustand):** [`01_schritt1_suche_zutaten.jpg`](./01_schritt1_suche_zutaten.jpg)  
**Figma-Referenz:** [HomeChef – Treffer (`142:1889`)](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=142-1889&t=ZDJqBZY5k0gwI1Lk-4)  
**Betroffene Dateien:**
* [`frontend/src/pages/CollectionPage.jsx`](../frontend/src/pages/CollectionPage.jsx) (Zeilen 489–534)
* [`frontend/tests/e2e/rezeptbuch.spec.mjs`](../frontend/tests/e2e/rezeptbuch.spec.mjs) (Zeile 274)

**Status:** `[x] Erledigt`

---

## Problem
In der gefilterten Trefferliste werden die ausgewählten Zutaten bereits als aktive Filter-Chips unterhalb der Suchleiste (z. B. `Knoblauch ×`, `Pasta ×`) sowie als Zähler im Kühlschrank-Button (`2`) angezeigt.

Zusätzlich rendert aktuell jede einzelne Rezeptkarte unten ein grünes Badge mit exakt denselben Zutaten (z. B. `✓ Knoblauch, Pasta`). Da die Trefferliste eine UND-Suche ist, enthält ohnehin jedes angezeigte Rezept alle gewählten Zutaten – die Wiederholung in jeder Karte ist redundant, bläht die Kartenhöhe unnötig auf und weicht vom Figma-Entwurf ab.

---

## Soll-Zustand laut Figma (`142:1889` – „Treffer“)
* Aktive Zutaten erscheinen **ausschließlich** oberhalb der Trefferliste als entfernbare Chips neben **„Leeren“** (plus Zähler-Badge im Kühlschrank-Button).
* Die Rezeptkarten in der Trefferliste sind exakt genauso reduziert aufgebaut wie in der ungefilterten Sammlung:
  1. Rezeptbild (`aspect-[4/3]`)
  2. Rezepttitel (`Newsreader Medium`, `16px`, max. 2 Zeilen)
  3. Gesamtdauer mit Uhr-Icon (z. B. `20 Min.`)
  * **Kein** Zutaten-Badge (`✓ …`) innerhalb der Rezeptkarte.

---

## Lösung
* In [`CollectionPage.jsx`](../frontend/src/pages/CollectionPage.jsx):
  * Die Berechnung von `matchedIngredients` (Zeilen 492–494) sowie den gesamten Badge-Block `{matchedIngredients.length > 0 && (...)}` (Zeilen 521–529) aus der Rezeptkarte entfernen.
  * Den Karten-Body (`p-3`, `gap-2`) sauber ohne den nun überflüssigen `space-y-2`-Wrapper strukturieren, passend zum Figma-Design (`142:1889`).
* In [`rezeptbuch.spec.mjs`](../frontend/tests/e2e/rezeptbuch.spec.mjs) (Zeile 274):
  * Die alte Assertion (`getByText('Tomaten, Zwiebel')` mit `toHaveCount(2)`) aktualisieren und stattdessen prüfen, dass die aktiven Filter-Chips oberhalb der Liste sichtbar sind, innerhalb von `section[aria-label="Rezeptsammlung"]` aber **keine** redundanten Zutaten-Badges in den Rezeptkarten gerendert werden.
