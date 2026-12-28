# 07 – Grundzutaten: Vorschlagsliste nach normalisiertem Namen deduplizieren & Komma-Zusätze normalisieren

**Screenshot:** (siehe Grundzutaten-Ansicht bei Eingabe `"Kn"`: `Knoblauchzehen, fein gehackt`, `Knoblauchzehe`, `Knoblauchpulver`, `Knoblauch`)  
**Betroffene Dateien:**
* [`frontend/src/pages/SettingsPantryPage.jsx`](../frontend/src/pages/SettingsPantryPage.jsx) (Zeilen 56–87)
* [`frontend/src/utils/pantryMatcher.js`](../frontend/src/utils/pantryMatcher.js) (Zeilen 186–260)
* [`backend/src/common/ingredient-normalizer.ts`](../backend/src/common/ingredient-normalizer.ts) (Zeilen 161–233)
* [`backend/src/common/ingredient-normalizer.spec.ts`](../backend/src/common/ingredient-normalizer.spec.ts)

**Status:** `[x] Erledigt`

---

## Problem
1. **Duplikate in der Grundzutaten-Kombobox:** In [`SettingsPantryPage.jsx`](../frontend/src/pages/SettingsPantryPage.jsx#L66-L85) wird die Vorschlagsliste bisher nach dem exakten Rohtext (`seen.has(lower)`) statt nach dem normalisierten Namen (`norm`) dedupliziert. Zudem stehen rohe Rezeptzutaten vor den sauberen Standardbegriffen. Dadurch erscheinen bei `"Kn"` gleichzeitig `Knoblauchzehen, fein gehackt`, `Knoblauchzehe` **und** `Knoblauch`, obwohl alle drei dasselbe normalisierte `"knoblauch"` sind (gewünscht sind nur `Knoblauch` und `Knoblauchpulver`).
2. **Nachgestellte Zubereitungszusätze nach Komma:** Bei Rezeptzutaten wie `"Knoblauchzehen, fein gehackt"` oder `"Zwiebel, gewürfelt"` splittet `splitComboIngredient()` am Komma `,` und behandelt `"fein gehackt"` als zweite eigenständige Zutat. Dadurch schlägt `isPantryStapleMatch("Knoblauchzehen, fein gehackt", ["Knoblauch"])` fehl, und die Zutat erscheint auch unsauber als eigener Vorschlag.

---

## Lösung
1. **Zubereitungszusätze nach Komma erkennen & strippen (Frontend `pantryMatcher.js` + Backend `ingredient-normalizer.ts` synchron):**
   * Eine saubere Liste typischer Zubereitungszusätze definieren (z. B. `fein gehackt`, `gehackt`, `grob gehackt`, `gewürfelt`, `fein gewürfelt`, `geschnitten`, `dünn geschnitten`, `in Scheiben`, `gerieben`, `frisch gerieben`, `geschält`, `zerdrückt`, `gepresst`, `halbiert`, `geviertelt`, `entkernt`, `abgetropft`, `gekocht`, `weich`, `kalt`, `zimmerwarm`, `nach Bedarf`, `zum Garnieren`, `optional`).
   * Vor dem Kombo-Split (und innerhalb von `normalizeIngredientName`): Wenn der Teil hinter einem Komma nur aus solchen Zubereitungshinweisen besteht, wird er **gestrippt** statt als zweite Zutat interpretiert (`"Knoblauchzehen, fein gehackt"` → `"knoblauch"`, `"Ingwer, frisch gerieben"` → `"ingwer"`).
   * Echte Kombo-Zutaten mit Komma (wie `"Salz, Pfeffer"` – beide Teile sind echte Zutaten) bleiben weiterhin als Kombo erhalten.
2. **Grundzutaten-Vorschläge nach `norm` deduplizieren (`SettingsPantryPage.jsx`):**
   * Saubere Standard-Vorschläge (`COMMON_PANTRY_SUGGESTIONS`) **vor** rohen Rezeptzutaten einsortieren bzw. pro normalisiertem Key (`norm`) genau **einen** kanonischen, sauberen Vorschlag behalten (ohne Komma-Zubereitungszusätze wie `, fein gehackt`, kürzeste saubere Form bevorzugt).
   * In `suggestions` über `seenNorms` deduplizieren → bei `"Kn"` erscheinen nur noch **`Knoblauch`** und **`Knoblauchpulver`**.
   * Auch bei der Prüfung auf bereits vorhandene Grundzutaten (`handleAddValue`) per normalisiertem Namen prüfen, damit man nicht versehentlich `Knoblauchzehe` hinzufügt, wenn `Knoblauch` schon gespeichert ist.
3. **Unit-Tests ergänzen:**
   * `normalizeIngredientName('Knoblauchzehen, fein gehackt') === 'knoblauch'`
   * `isPantryStapleMatch('Knoblauchzehen, fein gehackt', ['Knoblauch']) === true`
   * `isPantryStapleMatch('Knoblauchpulver', ['Knoblauch']) === false`
   * `isPantryStapleMatch('Salz, Pfeffer', ['Salz', 'Pfeffer']) === true` und `isPantryStapleMatch('Salz, Pfeffer', ['Salz']) === false`
