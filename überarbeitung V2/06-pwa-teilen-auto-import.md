# 06 – Teilen-Menü (PWA Share Target): Link direkt automatisch importieren

**Betroffene Dateien:** [`frontend/src/pages/ImportPage.jsx`](../frontend/src/pages/ImportPage.jsx) (Zeilen 155–185), [`frontend/vite.config.js`](../frontend/vite.config.js) (Zeilen 35–43)  
**Status:** `[x] Erledigt`

---

## Problem
Das PWA-Manifest (`share_target` in `vite.config.js`) leitet geteilte Links bereits an `/import?url=...&text=...` weiter. In [`ImportPage.jsx`](../frontend/src/pages/ImportPage.jsx) wird der geteilte Link bisher aber nur in `detectedUrl` geschrieben – der Nutzer muss also noch einmal extra auf **„Kopierten Link importieren“** tippen, statt dass der Import sofort anläuft.

---

## Lösung
1. **Sofortiger Auto-Import bei geteiltem Link (`?url=` oder `?text=`):**
   * Sobald `ImportPage` mit einem gültigen Link in den Query-Parametern `url` oder `text` (auch gemischter Text wie `"Schau dir dieses Rezept an: https://..."`) geöffnet wird, startet `runImport(...)` **direkt automatisch** (Ladezustand wird sofort sichtbar, danach Sprung direkt auf die Rezeptdetailseite).
   * Vor dem Start (bzw. sofort nach Auslesen) die Query-Parameter über `navigate('/import', { replace: true })` bereinigen und per `useRef`-Guard absichern, damit React StrictMode oder ein Browser-Reload den Import nicht doppelt auslösen.
   * Schlägt der Auto-Import fehl, wird `detectedUrl` gesetzt bzw. der globale Fehler-Banner **mit offenem URL-Textfeld** (siehe Ticket 01) angezeigt, sodass der Nutzer direkt korrigieren oder per Screenshot weitermachen kann.
2. **Betriebs-Voraussetzungen dokumentieren (für Tests/Studie):**
   * **Android:** App muss über **HTTPS** installiert sein („App installieren“), damit Android sie im Teilen-Menü von Chefkoch, Instagram, TikTok & YouTube anzeigt.
   * **iOS (iPhone):** Safari unterstützt `share_target` nicht nativ – optionaler 2-Schritt-Apple-Kurzbefehl (*„URL öffnen“* → `https://<app-domain>/import?url=<Eingabe>` mit „Im Share Sheet anzeigen“), der denselben Auto-Import-Endpunkt nutzt.
