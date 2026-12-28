# 01 – Suche, Zutaten-Filter und Sortierung beim Zurücknavigieren beibehalten

**Screenshots:** [`01_schritt1_suche_zutaten.jpg`](./01_schritt1_suche_zutaten.jpg), [`01_schritt2_rezeptdetail.jpg`](./01_schritt2_rezeptdetail.jpg), [`01_schritt3_nach_zurueck.jpg`](./01_schritt3_nach_zurueck.jpg)  
**Betroffene Dateien:**
* [`frontend/src/pages/CollectionPage.jsx`](../frontend/src/pages/CollectionPage.jsx) (Zeilen 80–83, 496–506)
* [`frontend/src/pages/RecipeDetailPage.jsx`](../frontend/src/pages/RecipeDetailPage.jsx) (Zeilen 640–645, 667–674, 710–715)
* [`frontend/src/pages/SettingsPage.jsx`](../frontend/src/pages/SettingsPage.jsx) (Zeile 44, optional konsistent)
* [`frontend/tests/e2e/rezeptbuch.spec.mjs`](../frontend/tests/e2e/rezeptbuch.spec.mjs)

**Status:** `[x] Erledigt`

---

## Problem
Wenn man in der Rezeptsammlung eine Suche oder Zutaten-Auswahl erstellt hat, ein Rezept öffnet und anschließend wieder zurückgeht, ist die gesamte Suche verschwunden:

1. **Schritt 1:** Zutaten auswählen (z. B. *Knoblauch*, *Pasta* → `2 Treffer`) und/oder einen Suchbegriff eingeben.
2. **Schritt 2:** Ein Rezept aus der Trefferliste öffnen (`/rezept/:id`).
3. **Schritt 3:** Auf den Zurück-Button (`←`) klicken.

**Ist-Zustand:** Es werden wieder alle Rezepte ungefiltert angezeigt (`6 Rezepte`), alle ausgewählten Zutaten und der Suchbegriff wurden verworfen. Gerade bei einer Suche mit vielen Zutaten ist das erneute Zusammenklicken extrem nervig.

**Ursache:**
* In [`CollectionPage.jsx`](../frontend/src/pages/CollectionPage.jsx) (Zeilen 80–82) liegen `query`, `selectedIngredients` und `sort` ausschließlich im lokalen `useState` und gehen beim Unmount der Seite verloren.
* In [`RecipeDetailPage.jsx`](../frontend/src/pages/RecipeDetailPage.jsx) (Zeilen 669 & 712) navigiert der Zurück-Button hart per `navigate('/')` auf die ungefilterte Startseite statt auf die vorherige Suchansicht.

---

## Lösung
* **Such-, Filter- und Sortierzustand in der URL persistieren (`useSearchParams`):**
  * In [`CollectionPage.jsx`](../frontend/src/pages/CollectionPage.jsx) `query` (z. B. `?q=...`), `selectedIngredients` (als wiederholte Parameter `?zutat=Knoblauch&zutat=Pasta`, damit auch Zutatennamen mit Komma sicher erhalten bleiben) und `sort` (`?sort=duration` / `?sort=recent`, Default `az` weglassen) über React Routers `useSearchParams` lesen und mit `{ replace: true }` aktualisieren (damit Tippen den Browser-Verlauf nicht mit Einzelschritten flutet).
* **Zurück-Navigation aus Rezeptdetailseite erhalten:**
  * Beim Klick auf eine Rezeptkarte in [`CollectionPage.jsx`](../frontend/src/pages/CollectionPage.jsx) den aktuellen Suchpfad über den Router-State mitgeben (`state={{ from: \`/${location.search}\` }}`).
  * In [`RecipeDetailPage.jsx`](../frontend/src/pages/RecipeDetailPage.jsx) beim Klick auf den Zurück-Button (`←` in Detail- und Fehleransicht) sowie nach dem Löschen eines Rezepts:
    * Wenn `location.state?.from` vorhanden ist, auf genau dieses Ziel navigieren (bei normalem Zurück bevorzugt `navigate(-1)` bzw. `navigate(from)`, nach dem Löschen `navigate(from, { replace: true })`), ansonsten Fallback `navigate('/')`.
    * Dadurch funktionieren sowohl der In-App-Zurück-Button als auch die Browser-/System-Zurück-Geste identisch – auch nachdem das Rezept zwischendurch bearbeitet und gespeichert wurde.
  * Analog für den Zurück-Link in [`SettingsPage.jsx`](../frontend/src/pages/SettingsPage.jsx) prüfen, ob beim Zurückkehren aus den Einstellungen eine aktive Suche ebenfalls erhalten bleiben soll.
* **Explizites Zurücksetzen bleibt unverändert intuitiv:**
  * Über **„Leeren“**, die `×`-Buttons an den Zutaten-Chips oder das `×` im Suchfeld lassen sich Filter und Suche wie gewohnt sofort entfernen.
* **E2E-Test ergänzen** in [`rezeptbuch.spec.mjs`](../frontend/tests/e2e/rezeptbuch.spec.mjs):
  * Zutaten über „Was hast du da?“ auswählen (und optional Textsuche/Sortierung setzen) → Rezeptkarte anklicken → auf „Zurück zur Sammlung“ klicken → prüfen, dass ausgewählte Zutaten-Chips, Trefferanzahl, Suchtext und Sortierung weiterhin bestehen bleiben.
