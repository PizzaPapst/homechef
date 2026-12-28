# 09 – Lange Zutaten in Pills / Chips sauber einzeilig abschneiden (`truncate`)

**Screenshot:** [`09_pill_truncate.png`](./09_pill_truncate.png)  
**Betroffene Dateien (alle Zutaten-Pills einheitlich prüfen):**
* [`frontend/src/pages/RecipeDetailPage.jsx`](../frontend/src/pages/RecipeDetailPage.jsx) (Bearbeiten: In-Step-Chips Z. 960–972 & `+ Zutat`-Picker Z. 992–1002; Detail: Schritt-Zutaten-Chips & *Zutat fehlt?*-Sheet-Chips)
* [`frontend/src/pages/CollectionPage.jsx`](../frontend/src/pages/CollectionPage.jsx) (aktive Zutatenchips & *Was hast du da?*-Sheet-Chips)
* [`frontend/src/pages/ShoppingPage.jsx`](../frontend/src/pages/ShoppingPage.jsx) (*Kürzlich abgehakt*-Chips)
* [`frontend/src/pages/SettingsPantryPage.jsx`](../frontend/src/pages/SettingsPantryPage.jsx) (*Grundzutaten*-Chips)

**Status:** `[x] Erledigt`

---

## Problem
Lange Zutatennamen aus Importen (z. B. *„Rotwein (alternativ Brühe oder Balsamico, nach Bedarf etwas mehr)“*) brechen in den Pills/Chips zweizeilig um und sprengen die feste Pill-Höhe (`h-7` / `h-8`), sodass Text vertikal überläuft und das Layout unruhig wird.

---

## Gewünschte Lösung
* **Strikte Einzeiligkeit für alle Zutaten-Pills / Chips:**
  * Auf jedem Chip/Pill-Container: `max-w-full min-w-0` (sowie `overflow-hidden`).
  * Auf dem Text-`<span>` im Chip: **`truncate`** (`overflow: hidden; text-overflow: ellipsis; white-space: nowrap;`).
  * Auf Icons/Zählern im Chip (`<X />`, `<Plus />`, Mengen-/Trefferzahl): **`shrink-0`**, damit das `×` bzw. die Menge nie abgeschnitten wird.
  * Optional `title={fullLabel}` auf dem Chip, damit man am Desktop bei Hover trotzdem den vollen Text lesen kann.
* Bei Detail-Schritt-Chips (`250 g Pasta`): Menge (`shrink-0`) bleibt immer vollständig sichtbar, nur ein überlanger Zutatenname wird am Ende sauber mit `…` gekürzt.
