# 07 – Im Bearbeiten-Modus: Zurück-Pfeil durch „×“ ersetzen (zurück zur Rezeptdetailseite)

**Betroffene Datei:** [`frontend/src/pages/RecipeDetailPage.jsx`](../frontend/src/pages/RecipeDetailPage.jsx) (Zeilen 608–615)  
**Design-Doku:** [`DESIGN_DECISIONS.md`](../DESIGN_DECISIONS.md) (Abschnitt 4)  
**Status:** `[x] Erledigt`

---

## Problem
Im Bearbeiten-Modus eines Rezepts bleibt oben links auf dem Hero-Bild weiterhin der `←`-Pfeil (*„Zurück zur Sammlung“*) sichtbar. Tippt man darauf, verlässt man die Rezeptdetailseite komplett und landet zurück auf der Startseite (`/`), obwohl man intuitiv erwartet, lediglich den Bearbeiten-Modus zu verlassen.

---

## Gewünschte Lösung
* In [`RecipeDetailPage.jsx`](../frontend/src/pages/RecipeDetailPage.jsx) (Z. 608–615) den oberen linken Floating-Button abhängig von `editing` umschalten:
  * **Normalansicht (`!editing`):** `<ArrowLeft />`, `aria-label="Zurück zur Sammlung"`, `onClick={() => navigate('/')}` (unverändert).
  * **Bearbeiten-Modus (`editing`):** `<X />` (`w-[18px] h-[18px]`, `strokeWidth={1.5}`), `aria-label="Bearbeiten abbrechen"`, `onClick={() => setEditing(false)}` (verlässt den Bearbeiten-Modus und kehrt direkt zur Rezeptdetailseite zurück).
* *(Optional bei Umsetzung auch in Figma Frame `115:1231` und in `DESIGN_DECISIONS.md` Abschnitt 4 synchronisieren.)*
