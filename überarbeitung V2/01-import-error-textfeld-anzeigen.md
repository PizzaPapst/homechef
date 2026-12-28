# 01 – URL-Textfeld bei Import-Fehler immer anzeigen (auch bei erkanntem Link)

**Screenshot:** [`01_error_textfeld.png`](./01_error_textfeld.png)  
**Betroffene Datei:** [`frontend/src/pages/ImportPage.jsx`](../frontend/src/pages/ImportPage.jsx) (Zeilen 428–490)  
**Status:** `[x] Erledigt`

---

## Problem
Wenn auf der Import-Seite ein kopierter Link aus der Zwischenablage (oder per Web Share Target) erkannt wurde (`detectedUrl` ist gesetzt) und der anschließende Import mit einer Fehlermeldung fehlschlägt (`error` ist gesetzt), bleibt der Link-Container im reinen **„Kopierter Link erkannt“**-Zustand ohne manuelles URL-Textfeld.

Dadurch können Nutzer:innen bei einem fehlgeschlagenen Import keinen anderen Link manuell eintippen oder einfügen, obwohl der Fehler-Banner sie ggf. genau dazu auffordert (und laut Figma-Error-Screen `153:73` im Fehlerfall das Textfeld als Fallback sichtbar sein soll).

---

## Lösung
* In [`ImportPage.jsx`](../frontend/src/pages/ImportPage.jsx) sicherstellen, dass im Fehlerfall (`Boolean(error)`) der Fallback mit Trenner (**„oder Link eingeben“**) und URL-Eingabefeld (`<form>`) **immer** gerendert wird – auch dann, wenn `detectedUrl` gesetzt ist.
* Konkret: Entweder im `detectedUrl`-Zweig bei gesetztem `error` den Trenner + das URL-Formular mit ausgeben (oder bei `error` direkt die Standard-Card **„Per Link“** inklusive Textfeld anzeigen, analog zum Figma-Screen `153:73`).
* Zusätzlich prüfen, ob das Eingabefeld auch nach einem Fehler beim Schließen des Error-Banners oder bei manuellem Eingabe-Fokus bedienbar bleibt, ohne den Nutzer wieder auszusperren.
