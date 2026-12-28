# 04 – External-Link-Icon bei „Quelle“ auf der Rezeptdetailseite entfernen

**Screenshot:** [`04_remove_icon.png`](./04_remove_icon.png)  
**Betroffene Datei:** [`frontend/src/pages/RecipeDetailPage.jsx`](../frontend/src/pages/RecipeDetailPage.jsx) (Zeilen 9 & 1356–1365)  
**Status:** `[x] Erledigt`

---

## Problem
Im Bereich **„Quelle“** ganz unten auf der Rezeptdetailseite steht hinter der langen URL ein `<ExternalLink>`-Icon innerhalb eines `inline-flex items-center`-Links. Sobald die URL über mehrere Zeilen umbricht (z. B. `https://www.chefkoch.de/rezepte/.../Lasagn` / `e.html`), schwebt das Icon rechts mittig verloren neben dem Textblock.

---

## Lösung
* Das `<ExternalLink>`-Icon aus dem Quellen-Link in [`RecipeDetailPage.jsx`](../frontend/src/pages/RecipeDetailPage.jsx) (Zeile 1364) komplett entfernen (inkl. ungenutztem Import in Zeile 9, falls nicht anderweitig verwendet).
* Den Link einfach als normalen Inline-Textlink rendern (`className="inline text-sm text-accent underline break-all"`), sodass die URL sauber über die volle Breite fließt.
