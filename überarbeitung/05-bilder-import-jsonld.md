# 05 – Bilder werden bei Chefkoch (und `@graph`-JSON-LD-Seiten) nicht importiert

**Betroffene Dateien:**
* [`backend/src/import/scraper.service.ts`](../backend/src/import/scraper.service.ts) (Zeilen 112–144, 220–248, 319, 369–377)
* [`frontend/src/components/RecipeImage.jsx`](../frontend/src/components/RecipeImage.jsx)

**Status:** `[x] Erledigt`

---

## Ursache (live analysiert)
Beim Test gegen Chefkoch, EAT SMARTER, Kochbar, GuteKueche, King Arthur Baking, Love and Lemons und BBC Good Food zeigt sich die exakte Ursache:

* **Chefkoch.de** (und viele WordPress-/Yoast-SEO-Foodblogs) schreibt im JSON-LD-`Recipe`-Knoten **keine direkte Bild-URL**, sondern eine **`@id`-Referenz** in den `@graph`:
  ```json
  "image": {
    "@id": "https://www.chefkoch.de/rezepte/745721177147257/Lasagne.html#primaryimage"
  }
  ```
* `extractImageUrl()` in [`scraper.service.ts`](../backend/src/import/scraper.service.ts) (Z. 369–377) prüft bisher nur `typeof imageField === 'string'` und `typeof imageField.url === 'string'` – löst aber weder `@id`-Referenzen im JSON-LD-Graph noch `contentUrl` auf.
* Zusätzlich fehlt im JSON-LD-Pfad ein **Fallback auf `<meta property="og:image">`** (obwohl Chefkoch dort direkt `https://img.chefkoch-cdn.de/.../crop-960x540/lasagne.jpg` liefert).

### Vergleich live getesteter Seiten
| Website | JSON-LD `image`-Format | Aktuell extrahiert |
| :--- | :--- | :--- |
| **Chefkoch.de** | `{"@id": "...#primaryimage"}` (Graph-Referenz) | `null` (Bug!) |
| **EAT SMARTER** | direkter String | OK (`200`) |
| **Kochbar.de** | direkter String | OK (`200`) |
| **GuteKueche.at** | `Array<string>` | OK (`200`) |
| **King Arthur Baking** | `ImageObject` mit `.url` | OK (`200`) |
| **Love and Lemons** | `Array<string>` (mehrere Größen) | OK (`200`, aktuell kleinstes 500×500) |
| **BBC Good Food** | `Array<ImageObject>` mit `.url` | OK (`200`) |

---

## Gewünschte Lösung

### 1. JSON-LD `@graph` / `@id`-Auflösung & `contentUrl` ([`scraper.service.ts`](../backend/src/import/scraper.service.ts))
* Beim Parsen aller `<script type="application/ld+json">`-Blöcke sämtliche Knoten mit `@id` in einer Lookup-Map (`graphById: Map<string, any>`) sammeln.
* `extractImageUrl(imageField, graphById)` erweitern:
  1. `string` → direkte URL
  2. `Array` → gültige Einträge auflösen (bei mehreren `ImageObject`s mit `width` oder mehreren URLs bevorzugt eine große/hochwertige statt eines kleinen Thumbnails wählen)
  3. `object` mit `.url` oder `.contentUrl` → URL zurückgeben
  4. `object` mit `.@id` → Knoten in `graphById` nachschlagen und rekursiv `.url` / `.contentUrl` auslesen
  5. Relative URLs (z. B. `/images/...`) via `new URL(candidate, originalUrl).toString()` auflösen.

### 2. Meta-Tag-Fallback im JSON-LD-Pfad
* Falls `extractImageUrl(jsonLd.image, graphById)` weiterhin `null` liefert (oder `jsonLd.image` fehlt), automatisch auf folgende Meta-Tags zurückfallen:
  1. `<meta property="og:image">`
  2. `<meta name="twitter:image">`
  3. `<link rel="image_src">`

### 3. Hotlink-Schutz im Frontend abfedern ([`RecipeImage.jsx`](../frontend/src/components/RecipeImage.jsx))
* Am `<img>`-Tag `referrerPolicy="no-referrer"` setzen, damit Bilder von Foodblogs mit Referer-Check im Browser sauber geladen werden.

### 4. Tests
* Unit-Test für `extractImageUrl` mit allen gängigen Schema.org-Formaten: String, String-Array, `ImageObject` (`.url` & `.contentUrl`), `@id`-Referenz im `@graph` (Chefkoch/Yoast-Format) sowie `og:image`-Fallback.
