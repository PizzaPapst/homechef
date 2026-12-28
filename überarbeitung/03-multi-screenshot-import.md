# 03 – Multi-Screenshot-Import (mehrere Bilder für ein Rezept)

**Betroffene Dateien:**
* [`frontend/src/pages/ImportPage.jsx`](../frontend/src/pages/ImportPage.jsx)
* [`frontend/src/api/client.js`](../frontend/src/api/client.js)
* [`backend/src/import/import.controller.ts`](../backend/src/import/import.controller.ts)
* [`backend/src/import/import.service.ts`](../backend/src/import/import.service.ts)
* [`backend/src/ai/ai.service.ts`](../backend/src/ai/ai.service.ts)
* ggf. Nginx-/Upload-Größenlimit (bei mehreren Handyfotos)

**Status:** `[x] Erledigt`

---

## Problem
Aktuell erlaubt der Screenshot-Import nur **ein einzelnes Bild** (`<input type="file">` ohne `multiple` im Frontend, `FileInterceptor('file')` im Backend, ein einzelnes `image_url`-Element im OpenAI-Vision-Call).  
Im Alltag erstrecken sich Rezepte auf Websites, Instagram-Carousels oder in Kochbüchern fast immer über **mehrere Screenshots/Fotos** (z. B. Bild 1 = Titel + Zutaten, Bild 2–3 = Zubereitungsschritte), die gemeinsam zu **einem** Rezept zusammengeführt werden müssen.

---

## Gewünschte Lösung

### 1. Frontend (`ImportPage.jsx` & `client.js`)
* `<input type="file" multiple accept="image/png,image/jpeg,image/webp,image/*" />` aktivieren, sodass in der Smartphone-Galerie direkt mehrere Bilder gleichzeitig markiert werden können (z. B. bis zu 8 Bilder).
* Dropzone-Text anpassen, damit die Mehrfachauswahl direkt erkennbar ist:
  * Titel: **„Screenshots oder Fotos auswählen“**
  * Untertitel: **„Ein oder mehrere Bilder · PNG, JPG oder WEBP“**
* Ladeanzeige (`importTargetLabel`):
  * Bei 1 Bild: Dateiname (wie bisher)
  * Bei mehreren Bildern: z. B. **`3 Screenshots werden ausgewertet`** bzw. **`3 Screenshots`**
* `importFromScreenshot({ files, file, demoKey, signal })` in [`client.js`](../frontend/src/api/client.js) sendet alle ausgewählten Dateien als `FormData` (`files`), bleibt aber zu `file` abwärtskompatibel.
* *(Optional sinnvoll für Performance & Upload-Limits):* Sehr große Handyfotos vor dem Upload clientseitig sanft skalieren (z. B. max. `1600px` Kantenlänge als JPEG/WEBP), damit 4–8 Screenshots schnell hochgeladen werden und nicht am Proxy-Limit scheitern.

### 2. Backend (`import.controller.ts` & `import.service.ts`)
* `FileInterceptor('file')` durch `FileFieldsInterceptor` ersetzen:
  ```ts
  FileFieldsInterceptor(
    [
      { name: 'files', maxCount: 8 },
      { name: 'file', maxCount: 1 },
    ],
    { limits: { fileSize: 10 * 1024 * 1024 } },
  )
  ```
  → **100 % abwärtskompatibel** zu bestehenden E2E-/API-Aufrufen mit `file`, und unterstützt gleichzeitig 1–8 Bilder über `files`.
* Alle übergebenen Dateien zu einem Array zusammenführen, prüfen dass mind. 1 Bild vorhanden ist und jede Datei `mimetype.startsWith('image/')` erfüllt.

### 3. KI-Extraktion (`ai.service.ts`)
* Neue Methode `parseRecipeFromImages(images: Array<{ buffer: Buffer; mimeType: string }>)` (bestehendes `parseRecipeFromImage` delegiert einfach an `parseRecipeFromImages([{ buffer, mimeType }])`).
* Alle Bilder gemeinsam als mehrere `{ type: 'image_url', image_url: { url: dataUrl } }`-Blöcke in **einem** OpenAI-Vision-Request senden.
* System-Prompt explizit auf Mehrfach-Screenshots ausrichten:
  * Mehrere zusammengehörige Screenshots/Fotos desselben Rezepts zu **genau einem** strukturierten Rezept zusammenführen.
  * Überlappende Textzeilen an Screenshot-Übergängen deduplizieren (keine doppelten Zutaten oder Schritte).
  * Logische Reihenfolge der Zubereitungsschritte über alle Bilder hinweg beibehalten.

### 4. Tests & Doku
* Unit-Test in `ai.service.spec.ts` für Multi-Image-Payloads (mehrere `image_url`-Einträge im Request).
* E2E-Test in [`rezeptbuch.spec.mjs`](../frontend/tests/e2e/rezeptbuch.spec.mjs) für Mehrfach-Upload (`setInputFiles([img1, img2])`).
* Ergänzung in [`DESIGN_DECISIONS.md`](../DESIGN_DECISIONS.md) (Abschnitt 5) aufnehmen.
