# 04 – Textsuche: Kurze Suchbegriffe (≤ 3 Zeichen) als Wortanfang/Präfix statt Exaktwort matchen

**Betroffene Dateien:** [`backend/src/recipes/recipes.service.ts`](../backend/src/recipes/recipes.service.ts) (Zeilen 20–39 & 245–274), [`backend/src/recipes/recipes.service.spec.ts`](../backend/src/recipes/recipes.service.spec.ts)  
**Status:** `[x] Erledigt`

---

## Problem
In [`recipes.service.ts`](../backend/src/recipes/recipes.service.ts) verlangt `matchesSearchTerm()` aktuell für alle Suchbegriffe mit `<= 3` Zeichen eine **beidseitige** Wortgrenze (`(?:^|[^\p{L}\p{N}])TERM(?:$|[^\p{L}\p{N}])`).

Dadurch liefern kurze Live-Sucheingaben während des Tippens keine Treffer mehr:
* `"Pf"` findet **Pfannkuchen** nicht (erst ab `"Pfan"`).
* `"Om"` findet **Omelette** nicht (erst ab `"Omel"`).
* `"Spa"` findet **Spaghetti** nicht (erst ab `"Spag"`).

---

## Lösung
Zwischen **Präfix-Suche (Wortanfang)** für die Nutzereingabe und **Exaktwort-Match** für verkürzte normalisierte Zutaten unterscheiden:

1. **Für kurze Suchbegriffe (`tokenLower.length <= 3`) gegen `title`, `description` und `ingredient.name`:**
   * Nur noch **Wortanfang-Match (Präfix)** verwenden: `(?:^|[^\p{L}\p{N}])TERM` (ohne abschließende Wortgrenze).
   * `"Pf"` → findet **Pf**annkuchen, **Pf**effer, aber nicht *A**pf**el*.
   * `"Om"` → findet **Om**elette, aber nicht *T**om**ate*.
   * `"Ei"` → findet **Ei**, **Ei**er, **Ei**gelb, aber nicht *Hackfl**ei**sch* oder *Rotw**ei**n*.
2. **Für normalisierte Zutaten (`normalizedToken`, z. B. `"Eier"` → `"ei"`):**
   * Wenn `normalizedToken` kürzer als `tokenLower` oder `<= 3` Zeichen lang ist, gegen `ing.normalizedName` weiterhin **beidseitige Wortgrenze** (`(?:^|...)TERM(?:$|...)`) erzwingen.
   * So findet `"Eier"` weiterhin `"1 Ei"`, aber garantiert nicht `"Hackfleisch"` oder `"Rotwein"` (Ticket-11-Schutz bleibt vollständig erhalten).
3. **Unit-Tests ergänzen** in [`recipes.service.spec.ts`](../backend/src/recipes/recipes.service.spec.ts):
   * `"Pf"` → findet `"Pfannkuchen"`, nicht `"Apfelkuchen"`.
   * `"Om"` → findet `"Omelette"`, nicht `"Tomatensuppe"`.
   * `"Eier"` → findet `"Pfannkuchen"` (mit `Ei`), weiterhin **nicht** `"Lasagne"` (mit `Hackfleisch` / `Rotwein`).
