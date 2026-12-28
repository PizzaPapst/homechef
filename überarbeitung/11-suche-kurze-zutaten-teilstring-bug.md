# 11 – Suche: Kurze normalisierte Zutaten (`ei` für `Eier`) matchen falsch mitten in Wörtern

**Betroffene Dateien:**
* [`backend/src/recipes/recipes.service.ts`](../backend/src/recipes/recipes.service.ts) (`buildSearchWhere`, Zeilen 142–185)
* [`frontend/src/utils/pantryMatcher.js`](../frontend/src/utils/pantryMatcher.js) (`recipeMatchesIngredientTerm`, Zeilen 291–316)

**Status:** `[x] Erledigt`

---

## Problem
Bei der Suche nach **`Eier`** (sowohl im Suchfeld als auch im „Was hast du da?“-Sheet) wird z. B. das Rezept **Lasagne** als Treffer angezeigt, obwohl es gar keine Eier enthält.

**Ursache:**
1. `normalizeIngredientName("Eier")` liefert **`"ei"`** (2 Buchstaben).
2. Backend (`recipes.service.ts`) und Frontend (`pantryMatcher.js`) suchen **`"ei"`** anschließend als ungefilterten **Teilstring (`contains` / `includes`)** in `title`, `description`, `ingredient.name` und `ingredient.normalizedName`.
3. Dadurch matchen völlig fremde Wörter wie **`Hackfl-ei-sch`**, **`Rotw-ei-n`**, **`W-ei-zenmehl`**, **`s-ei-t 2007`** oder **`-ei-nfach`**. Dasselbe Problem tritt bei weiteren kurzen Begriffen wie `Eis` (`Fl-eis-ch`, `R-eis`) oder `Öl`/`Oel` auf.

---

## Gewünschte Lösung

### 1. Backend-Suche ([`recipes.service.ts`](../backend/src/recipes/recipes.service.ts))
* **Trennung von Rohtoken (`tokenLower`) und normalisiertem Zutatentoken (`normalizedToken`):**
  * `normalizedToken` (z. B. `ei`) wird **ausschließlich gegen Zutaten (`ingredient.normalizedName`)** geprüft – **nicht** als `contains` in `title` oder `description`.
* **Kein Mitten-im-Wort-Matching bei kurzen Begriffen (`<= 3 Zeichen`):**
  * Für kurze `normalizedToken` (`<= 3 Zeichen`, z. B. `ei`, `oel`, `eis`): gegen `ingredient.normalizedName` nur als **exaktes Wort** matchen (z. B. `equals: "ei"` oder Wortgrenzen-Match auf Wort-Ebene: `equals`, `startsWith: "ei "`, `endsWith: " ei"`, `contains: " ei "`).
  * Für `tokenLower` (`<= 3 Zeichen`, z. B. direkte Eingabe `"Ei"`): analog nur an Wortgrenzen matchen, nicht im Wortinneren von `Hackfleisch` oder `Rotwein`.
  * Für längere Zutatenbegriffe (`> 3 Zeichen`, z. B. `tomate`, `zwiebel`, `curry`): bisherige Suche bleibt voll funktionsfähig (`tomate` findet weiterhin `passierte tomate`, `gehackte tomate` und `Cremige Tomaten-Pasta`).

### 2. Frontend „Was hast du da?“-Matching ([`pantryMatcher.js`](../frontend/src/utils/pantryMatcher.js))
* `recipeMatchesIngredientTerm(recipe, term)` prüft **ausschließlich die Zutatenliste** des Rezepts (nicht `title` oder `description`).
* Abgleich über **exakte Gleichheit** oder **Wortgrenzen** (`split(/\s+/)` / `\b`-Prüfung) auf `normalizedName` und `name`, sodass `Eier` (`ei`) nur echte Eier-Zutaten matcht und niemals `Hackfleisch`, `Rotwein` oder `Weizenmehl`.

### 3. Tests
* Unit-/E2E-Test: Suche nach `Eier` bzw. `Ei` darf ein Rezept mit `Hackfleisch`, `Rotwein`, `Weizenmehl` und `einfach` **nicht** treffen, Rezepte mit `2 Stk. Eier` / `Ei` jedoch weiterhin zuverlässig finden.
* Bestehende Such-Tests (`Curry`, `Tomaten, Zwiebel`, `Zwiebeln`) müssen weiterhin vollständig bestehen.
