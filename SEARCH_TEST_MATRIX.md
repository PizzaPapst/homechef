# Such-Testmatrix (Freitext, Zutaten-Pills & Frontend/Backend-Parität)

Verbindliche Regressions-Matrix für die Rezeptsuche in [`backend/src/recipes/recipes.service.ts`](./backend/src/recipes/recipes.service.ts) und [`frontend/src/utils/pantryMatcher.js`](./frontend/src/utils/pantryMatcher.js).  
Alle Fälle werden automatisiert über [`backend/src/recipes/recipes.service.spec.ts`](./backend/src/recipes/recipes.service.spec.ts) (inkl. Frontend-Paritätsprüfung) und [`frontend/tests/e2e/rezeptbuch.spec.mjs`](./frontend/tests/e2e/rezeptbuch.spec.mjs) abgesichert.

---

## 1. Freitextsuche (`?q=…`) – tolerant über Titel, Beschreibung & Zutaten

| ID | Eingabe (`q`) | Erwartete Treffer | Darf **nicht** matchen | Regel / Ticket |
|---|---|---|---|---|
| F1 | `Pf` | Pfannkuchen | Apfelkuchen | Kurzes Präfix (`<= 3` Zeichen) nur am Wortanfang (V2-04) |
| F2 | `Om` | Omelette | Tomatensuppe | Kurzes Präfix (`<= 3` Zeichen) nur am Wortanfang (V2-04) |
| F3 | `Ei` | Gerichte mit `Ei` / `Eier` / `Eigelb` / `einfach` (Wortanfang) | `Hackfleisch`, `Rotwein`, `Weizenmehl`, `seit`, `Feierabend` | Kein Teilstring mitten im Wort (V1-11, V2-04) |
| F4 | `Eier` | Gerichte mit `Ei` / `Eier` | `Hackfleisch`, `Rotwein`, `Feierabend`, `Zweierlei` | Verkürztes normalisiertes Token (`ei`) mit Wortgrenzen-Schutz (V1-11, V2-04) |
| F5 | `Eis` | Vanille-Eis | Reis / Reispfanne / Fleisch | Kurzes Wort nur am Wortanfang / Wortgrenze (V1-11) |
| F6 | `Öl` | Kaltgepresstes Öl | Olivenöl (mitten im Wort) | Kurzes Wort nur am Wortanfang (V1-11) |
| F7 | `Milch` | Pfannkuchen (`Milch`) **und** Rotes Linsencurry (`Kokosmilch`) | Gerichte ohne `milch` | Freitext ab 4 Zeichen bleibt tolerant (Substring erlaubt) |
| F8 | `Curry` | Rotes Linsencurry | — | Titel-/Zutaten-Substring ab 4 Zeichen |
| F9 | `Tomaten, Zwiebel` | Rezepte mit beiden Begriffen (UND) | Rezepte mit nur einem Begriff | Komma-getrennte Multi-Token-UND-Suche |
| F10 | `   ` (leer) | Alle Rezepte unverändert | — | Leere Suche filtert nicht |

---

## 2. Zutaten-Pills (`?ingredient=…` & *„Was hast du da?“*-Sheet) – striktes Wortgrenzen-Match (`exact-word`) nur auf Zutaten

| ID | Gewählte Pill(s) | Erwartete Treffer | Darf **nicht** matchen | Hintergrund |
|---|---|---|---|---|
| P1 | `Milch` | `Milch`, `frische Milch` (z. B. *Fluffige Pfannkuchen*) | `Kokosmilch` (*Rotes Linsencurry*), `Buttermilch`, `Hafermilch`, Text *„milchfrei“* | Kompositum & kein Titel-/Beschreibungs-Match (V3-05) |
| P2 | `Kokosmilch` | `Kokosmilch` (*Rotes Linsencurry*) | `Milch` (*Fluffige Pfannkuchen*) | Eigene normalisierte Zutat |
| P3 | `Knoblauch` | `Knoblauch`, `Knoblauchzehen` | `Knoblauchpulver`, `Knoblauchgranulat` | Kompositum-Schutz |
| P4 | `Paprika` | `Paprika`, `rote Paprika`, `Paprikaschote` | `Paprikapulver` | Mehrwort-Variante OK, Gewürzpulver ausgeschlossen |
| P5 | `Zucker` | `Zucker`, `brauner Zucker` | `Vanillezucker`, `Puderzucker` | Kompositum-Schutz |
| P6 | `Butter` | `Butter`, `weiche Butter` | `Erdnussbutter`, `Kräuterbutter` | Kompositum-Schutz |
| P7 | `Tomaten` | `Tomaten`, `Kirschtomaten`, `stückige Tomaten` | `Tomatenmark` | Mehrwort-Variante OK, Tomatenmark ausgeschlossen |
| P8 | `stückige Tomaten` | `stückige Tomaten`, `Dosentomaten` | Frische `Tomaten` ohne gehackte/stückige Form | Spezifische Mehrwort-Pill |
| P9 | `Pasta` | `Pasta`, `Nudeln`, `Spaghetti` | `Reisnudeln`, `Glasnudeln` | Synonym via `nudel`, Kompositum ausgeschlossen |
| P10 | `Eier` | `Eier`, `Ei` | `Eigelb`, `Hackfleisch`, `Rotwein` | Wortgrenzen-Schutz |
| P11 | `Zwiebel` | `Zwiebel`, `Zwiebeln`, `rote Zwiebel` | `Frühlingszwiebel` | Mehrwort-Variante OK, Kompositum ausgeschlossen |
| P12 | `Öl` | `Kaltgepresstes Öl` | `Olivenöl` | Kompositum-Schutz |
| P13 | `Hackfleisch, gemischtes` | `Hackfleisch, gemischtes` | `Rinderhackfleisch` | Komma im Zutatennamen bleibt intakt (eigener Query-Parameter pro Pill) |
| P14 | `Tomaten` + `Zwiebel` | *Cremige Tomaten-Pasta*, *Rotes Linsencurry* | Rezepte mit nur einer der beiden Zutaten | UND-Verknüpfung mehrerer Pills |
| P15 | `Knoblauch` + `Pasta` | *Cremige Tomaten-Pasta*, *Schnelle Gemüse-Nudelpfanne* | Rezepte ohne beide Zutaten | UND-Verknüpfung + Synonym (`Pasta` ↔ `Nudeln`) |

---

## 3. Kombination Freitext (`q`) + Zutaten-Pills (`ingredient`)

| ID | `q` | `ingredient` | Erwartetes Verhalten |
|---|---|---|---|
| C1 | `Curry` | `Zwiebel` | Nur *Rotes Linsencurry* (Titel/Freitext `Curry` **UND** Zutaten-Pill `Zwiebel`) |
| C2 | `Pf` | `Milch` | Nur *Fluffige Pfannkuchen* |
| C3 | `Linsen` | `Milch` | `0 Treffer` (`Milch`-Pill schließt *Rotes Linsencurry* mit `Kokosmilch` trotz Freitext `Linsen` aus) |

---

## 4. Frontend/Backend-Parität

Für **alle** Pill-Fälle `P1`–`P15` muss gelten:
* `pantryMatcher.js` (`recipeMatchesIngredientTerm` – Zähler & Vorschau im *„Was hast du da?“*-Sheet) und
* `recipes.service.ts` (`findAll(undefined, ingredients)` – API-Trefferliste)

liefern für denselben Rezept-Korpus **exakt dieselbe Menge an Treffer-IDs**.
