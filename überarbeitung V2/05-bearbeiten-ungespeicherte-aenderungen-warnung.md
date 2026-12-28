# 05 – Bearbeiten-Modus: Warnhinweis bei ungespeicherten Änderungen (Klick auf „X“ / „Abbrechen“)

**Betroffene Datei:** [`frontend/src/pages/RecipeDetailPage.jsx`](../frontend/src/pages/RecipeDetailPage.jsx) (Zeilen 82–88, 467–470, 649–656, 1038–1044, 1754–1795)  
**Status:** `[x] Erledigt`

---

## Problem
Im Bearbeiten-Modus eines Rezepts schließt ein Klick auf das **`X`** oben links (und auf **„Abbrechen“** unten) den Bearbeiten-Modus sofort (`setEditing(false)`), ohne zu prüfen, ob bereits Änderungen vorgenommen wurden. Versehentliche Klicks verwerfen damit alle Eingaben stillschweigend.

---

## Lösung
* **Dirty-State-Erkennung:** Beim Eintritt in den Bearbeiten-Modus (`startEditing`) einen initialen Snapshot des `editDraft` speichern (z. B. `initialEditSnapshot` als JSON-String) und über `hasUnsavedChanges` prüfen, ob sich der aktuelle `editDraft` davon unterscheidet.
* **Verhalten beim Klick auf `X` (Zeile 651) und „Abbrechen“ (Zeile 1040):**
  * **Keine Änderungen vorhanden:** Bearbeiten-Modus wie bisher direkt ohne Dialog schließen (`setEditing(false)`).
  * **Änderungen vorhanden (`hasUnsavedChanges === true`):** Kurzen Bestätigungs-Dialog (`discardConfirmOpen`) im exakt gleichen Design wie der bestehende **Löschen-Dialog** (Zeilen 1754–1795, `bg-card`, `font-editorial`, 2 Buttons) öffnen:
    * Titel: **„Änderungen verwerfen?“**
    * Text: *„Deine ungespeicherten Änderungen an diesem Rezept gehen verloren.“*
    * Aktionen: **„Weiter bearbeiten“** (schließt Dialog, bleibt im Bearbeiten-Modus) & **„Verwerfen“** (destruktiv/rot wie beim Löschen-Dialog, verlässt den Bearbeiten-Modus zurück zur Rezeptdetailseite).
* **Escape-Taste / Backdrop-Klick:** Schließt den Dialog (entspricht „Weiter bearbeiten“), verwirft keine Daten versehentlich.
