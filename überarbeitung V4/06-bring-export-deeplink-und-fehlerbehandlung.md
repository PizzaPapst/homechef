# 06 – Bring!-Export: `HTTP 400` beheben (`source=web` + vollständiges Schema.org JSON-LD) & Fehlermeldung abfangen, wenn Bring! nicht installiert ist

**Screenshot:** [`06_bring_400_error.png`](./06_bring_400_error.png)  
**Betroffene Dateien:**
* [`frontend/src/pages/ShoppingPage.jsx`](../frontend/src/pages/ShoppingPage.jsx) (Zeilen 261–265, 421–435)
* [`frontend/src/utils/shoppingExport.js`](../frontend/src/utils/shoppingExport.js)
* [`backend/src/shopping/shopping.controller.ts`](../backend/src/shopping/shopping.controller.ts) (Zeilen 29–33)
* [`backend/src/shopping/shopping.service.ts`](../backend/src/shopping/shopping.service.ts) (Zeilen 383–434)
* [`frontend/tests/e2e/rezeptbuch.spec.mjs`](../frontend/tests/e2e/rezeptbuch.spec.mjs)

**Status:** `[x] Erledigt`

---

## Problem & Live-Analyse
1. **`HTTP 400 Bad Request` (`Whitelabel Error Page`) beim Klick auf „Zu Bring! hinzufügen“:**
   * In [`ShoppingPage.jsx`](../frontend/src/pages/ShoppingPage.jsx) (Z. 262) wird der Bring!-Deeplink aktuell ohne den **Pflichtparameter `source=web`** erzeugt:  
     `https://api.getbring.com/rest/bringrecipes/deeplink?url=...`
   * Live-Verifikation gegen `api.getbring.com`:
     * Ohne `&source=web` → **`HTTP 400 Bad Request`** (exakt die `Whitelabel Error Page` aus dem Screenshot).
     * Mit `&source=web` → **`HTTP 302`** → `https://getbring.onelink.me/...` (App-Handoff an Bring!).
2. **Fehlende Schema.org-Pflichtfelder im Bring-Export-HTML ([`shopping.service.ts`](../backend/src/shopping/shopping.service.ts), Z. 404–409):**
   * Der Bring!-Rezeptparser verlangt im JSON-LD zwingend **`author`** (und empfiehlt `image`, `recipeYield`, `recipeInstructions`). Aktuell fehlen `author`, `image` und `recipeInstructions` in `buildBringExportHtml()`, wodurch Bring! nach dem Redirect das Parsen ablehnen kann.
3. **Fehlende Fehlerbehandlung, wenn Bring! nicht auf dem Gerät installiert ist (oder Export nicht möglich ist):**
   * Aktuell ist *„Zu Bring! hinzufügen“* ein blinder `<a target="_blank">`-Link ohne Prüfung auf leere Liste, lokale/nicht-öffentliche Host-URLs oder fehlende Bring!-App.

---

## Lösung

### 1. Korrekter Bring!-Deeplink (`source=web` + Mengenparameter)
* In [`shoppingExport.js`](../frontend/src/utils/shoppingExport.js) einen sauberen Helper `buildBringDeeplink(exportUrl)` anlegen, der den vollständigen Bring!-Deeplink baut:
  ```text
  https://api.getbring.com/rest/bringrecipes/deeplink?url=<encodedExportUrl>&source=web&baseQuantity=1&requestedQuantity=1
  ```
* Zusätzlich einen Helper `isPubliclyReachableOrigin(origin)` ergänzen, der lokale/nicht-öffentliche Entwicklungsadressen (`localhost`, `127.0.0.1`, `192.168.*`, `10.*`, `172.16–31.*`, `*.local`) erkennt.

### 2. Vollständiges Bring!-kompatibles JSON-LD im Backend (`/api/shopping/bring-export`)
* In [`shopping.controller.ts`](../backend/src/shopping/shopping.controller.ts) & [`shopping.service.ts`](../backend/src/shopping/shopping.service.ts) (`buildBringExportHtml(req)`):
  * Alle von Bring! geforderten und empfohlenen Schema.org-`Recipe`-Felder ausliefern:
    * `@context`: `"https://schema.org"`
    * `@type`: `"Recipe"`
    * `name`: `"Rezeptbuch Einkaufsliste"` (bzw. bei genau 1 Rezept in der Liste optional der Rezepttitel)
    * `author`: `{ "@type": "Organization", "name": "Rezeptbuch" }` *(Pflichtfeld für Bring!-Parser!)*
    * `recipeYield`: `"1"`
    * `image`: absolute URL zum App-Icon bzw. Rezeptbild (über `x-forwarded-proto` / `host`)
    * `recipeIngredient`: alle offenen Artikel (sauber formatiert mit Menge + Einheit + Name)
    * `recipeInstructions`: `[{ "@type": "HowToStep", "text": "Zutaten laut Einkaufsliste einkaufen." }]`
  * Sicherstellen, dass `/api/shopping/bring-export` ohne Auth öffentlich abrufbar bleibt und valide UTF-8-HTML mit `<script type="application/ld+json">` ausliefert.

### 3. Fehlerfälle & fehlende Bring!-App im Frontend sauber abfangen
* Den *„Zu Bring! hinzufügen“*-Button in [`ShoppingPage.jsx`](../frontend/src/pages/ShoppingPage.jsx) über einen kontrollierten Click-Handler (statt blindem `<a target="_blank">`) abwickeln:
  1. **Leere Liste (`items.length === 0`):** Nicht navigieren, sondern klaren Hinweis anzeigen (*„Deine Einkaufsliste ist leer – füge zuerst Artikel hinzu.“*).
  2. **Lokale/nicht-öffentliche Adresse:** Klare Fehlermeldung anzeigen (*„Bring! kann lokale Adressen nicht abrufen. Nutze stattdessen ‚Als Text kopieren‘.“*) mit direkter Kopier-Aktion.
  3. **Bring! auf dem Gerät nicht gefunden / nicht installiert (sowie Desktop-Fallback):**
     * Da Browser/PWAs aus Datenschutzgründen nicht direkt abfragen dürfen, ob eine native App installiert ist, wird beim Start des Deeplinks ein **App-Handoff-Check** (`visibilitychange` / `pagehide` + Timeout ~2 s) genutzt:
     * Auf Mobilgeräten mit installierter Bring!-App öffnet der Deeplink direkt die Bring!-App (App geht in den Hintergrund → kein Fehler).
     * Bleibt die Seite im Vordergrund (z. B. Bring! nicht installiert, App-Handoff abgebrochen, Popup blockiert oder Desktop-Gerät), wird ein klarer, wegklickbarer Hinweis-/Fehler-Banner in der Einkaufsliste angezeigt:
       > *„Die Bring!-App wurde auf diesem Gerät nicht gefunden oder konnte nicht geöffnet werden. Installiere Bring! oder nutze ‚Als Text kopieren‘.“*  
       (inkl. direktem Button **„Als Text kopieren“**).

---

## Verifikation
* Backend Unit-Test für `buildBringExportHtml()`: prüft valides Schema.org-JSON-LD inkl. `author`, `name`, `recipeYield`, `image`, `recipeIngredient`, `recipeInstructions`.
* Frontend/E2E-Test in [`rezeptbuch.spec.mjs`](../frontend/tests/e2e/rezeptbuch.spec.mjs):
  * Prüft, dass der generierte Bring!-Deeplink `source=web`, `baseQuantity=1`, `requestedQuantity=1` und die kodierte `/api/shopping/bring-export`-URL enthält.
  * Prüft die klare Fehlermeldung bei leerer Liste / nicht gefundenem Bring! (bzw. lokaler URL) inklusive funktionierendem „Als Text kopieren“-Fallback.
* Live-Check auf dem Smartphone (öffentliche Server-URL mit installierter Bring!-App): Klick auf *„Zu Bring! hinzufügen“* öffnet direkt die Bring!-App mit den Artikeln statt `HTTP 400`.
