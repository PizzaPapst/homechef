# 10 – „+ Zutat“ im Bearbeiten-Modus als Bottom-Sheet statt Inline-Box

**Screenshot:** [`10_step_ingredient_picker.png`](./10_step_ingredient_picker.png)  
**Betroffene Datei:** [`frontend/src/pages/RecipeDetailPage.jsx`](../frontend/src/pages/RecipeDetailPage.jsx) (Zeilen 975–1005)  
**Komponenten-Basis:** [`frontend/src/components/BottomSheet.jsx`](../frontend/src/components/BottomSheet.jsx)  
**Status:** `[x] Erledigt`

---

## Problem
Aktuell öffnet der Klick auf **`+ Zutat`** unter einem Zubereitungsschritt eine Inline-Box direkt im Formular. Bei Rezepten mit 15–20 Zutaten (wie einer Lasagne) sprengt diese Box den gesamten Bearbeiten-Screen in der Höhe, verschiebt die nachfolgenden Schritte weit nach unten und wirkt unruhig.

---

## Gewünschte Lösung (Bottom-Sheet analog zu „Was hast du da?“)
* Klick auf **`+ Zutat`** bei Schritt `n` öffnet das bestehende `BottomSheet` (`title="Zutaten für Schritt n"`, optional 1-zeiliger gekürzter Schritt-Anfang als `subtitle`).
* **Aufbau im Sheet (2 klare Bereiche, alle Chips strikt einzeilig mit `truncate` nach Ticket `09`):**
  1. **Oben – Aktiv (diesem Schritt zugeordnet):**  
     Alle aktuell Schritt `n` zugewiesenen Zutaten als aktive grüne Chips (`bg-accent text-card` mit `×`). Ein Tipp wählt die Zutat ab (sie wandert nach unten).
  2. **Unten – Abgewählt / Verfügbar:**  
     Alle übrigen Rezeptzutaten als ruhige Standard-Chips (`bg-paper border border-hairline-strong`). Ein Tipp wählt die Zutat an (sie wandert sofort nach oben in den aktiven Bereich).  
     *(Hinweis: Ist eine Zutat aktuell noch einem anderen Schritt zugeordnet, kann sie optional ein dezentes kleines `Schr. 2`-Tag tragen und wird beim Antippen sauber auf Schritt `n` umgehängt.)*
* **Übernahme:**
  * Änderungen an den Chips wirken direkt auf den Bearbeitungszustand (`editDraft`) dieses Schritts.
  * Sowohl der Primär-Button im Sheet-Footer (**`Übernehmen`** / **`Speichern`**) als auch das Schließen des Sheets (`×` oder Backdrop-Klick) schließen das Sheet und behalten die gewählten Zuordnungen für diesen Schritt bei.
* Die bisherige Inline-Picker-Box unter dem Schritt entfällt vollständig.
