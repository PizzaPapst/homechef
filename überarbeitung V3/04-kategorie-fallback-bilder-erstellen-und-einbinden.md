# 04 – Illustrierte Kategorie-Fallback-Bilder erstellen & bei Screenshot-/Bild-Fehlern automatisch nutzen

**Betroffene Dateien & Ordner:**
* `frontend/public/images/fallbacks/` *(neu: illustrierte Kategorie-Demobilder im Stil der 6 bestehenden Rezeptbilder)*
* `backend/src/common/recipe-fallback-image.ts` *(neu: deterministischer Kategorie-Matcher anhand Titel, Beschreibung & Zutaten)*
* `frontend/src/utils/recipeFallbackImage.js` *(neu: clientseitiger Fallback-Matcher für `RecipeImage` bei `onError` / `imageUrl: null`)*
* [`backend/src/import/import.service.ts`](../backend/src/import/import.service.ts) (Zeilen 142–162 & 224–253)
* [`frontend/src/components/RecipeImage.jsx`](../frontend/src/components/RecipeImage.jsx) (Zeilen 1–38)
* [`backend/src/import/import.service.spec.ts`](../backend/src/import/import.service.spec.ts)

**Status:** `[x] Erledigt`

---

## Problem
* Beim **Screenshot-Import** gibt es naturgemäß kein herunterladbares Rezeptfoto (`imageUrl: null`).
* Auch bei einzelnen **Web- oder Social-Media-Importen** fehlt gelegentlich ein Bild – oder eine externe Bild-URL lädt später im Browser nicht mehr (`onError`, z. B. wegen abgelaufener CDN-Links oder Hotlink-Schutz).
* Aktuell zeigt [`RecipeImage.jsx`](../frontend/src/components/RecipeImage.jsx) in diesen Fällen nur eine leere Fläche (`bg-raised`) mit einem kleinen `Utensils`-Icon. Dadurch wirken die Rezeptkarten in der Sammlung und der Hero-Bereich der Detailseite unfertig und uneinheitlich gegenüber den 6 bestehenden illustrierten Rezeptbildern.

---

## Gewünschter Stil (angelehnt an die 6 bestehenden Bilder)
Referenzbilder in [`frontend/public/images/`](../frontend/public/images/): `tomaten-pasta.png`, `pfannkuchen.png`, `bauernpfanne.png`, `ofengemuese-feta.png`, `linsencurry.png`, `gemuese-nudelpfanne.png`.

* **Format:** `4:3` (passend zu `aspect-[4/3]` in Rezeptkarte & Detail-Hero), lokal unter `frontend/public/images/fallbacks/`.
* **Visuelle Sprache:** Minimalistische, freundliche Editorial-Draufsicht (Top-Down) auf einen zentrierten weißen Teller / eine Schale bzw. Backform mit weichem Schatten, harmonischem Pastell-Hintergrund (warmes Pergament, Salbei, Terrakotta, Ocker, warmes Sandbeige passend zu `#F7F4EE`) und der charakteristischen halbtransparenten diagonalen Akzentfläche unten rechts.

---

## Vorgeschlagene Kategorie-Liste (12 Kategorien + 1 Universal-Fallback)

| # | Dateiname (`fallbacks/…`) | Kategorie | Typische Gerichte / Trigger-Begriffe |
|---|---|---|---|
| 1 | `pasta.png` | **Nudelgericht / Pasta** | Pasta, Spaghetti, Penne, Rigatoni, Lasagne, Tagliatelle, Gnocchi, Tortellini, Ravioli, Spätzle, Mac & Cheese, Nudelpfanne |
| 2 | `reis.png` | **Reisgericht / Curry / Bowl** | Reis, Risotto, Curry, Paella, Bowl, Couscous, Quinoa, Bulgur, Fried Rice, Dal, Biryani |
| 3 | `suppe.png` | **Suppe & Eintopf** | Suppe, Eintopf, Chili, Ramen, Pho, Gulaschsuppe, Cremesuppe, Brühe, Minestrone, Linsensuppe |
| 4 | `salat.png` | **Salat & Kalte Vorspeise** | Salat, Burrata, Caprese, Antipasti, Bruschetta, Carpaccio, Coleslaw, Taboulé, Mezze |
| 5 | `backen.png` | **Backen, Kuchen & Gebäck** | Kuchen, Torte, Plätzchen, Kekse, Cookies, Marzipan, Muffins, Brownies, Brot, Brötchen, Hefezopf, Strudel, Gebäck, Zimtschnecken |
| 6 | `dessert.png` | **Dessert & Süßspeise** | Dessert, Tiramisu, Mousse, Pudding, Eis, Panna Cotta, Crème Brûlée, Kompott, Parfait, Nachtisch |
| 7 | `fruehstueck.png` | **Frühstück & Süße Pfanne** | Pfannkuchen, Pancakes, Waffeln, Omelett, Rührei, Porridge, Granola, French Toast, Shakshuka, Crêpes |
| 8 | `ofen.png` | **Auflauf, Pizza & Ofengericht** | Auflauf, Gratin, Pizza, Flammkuchen, Quiche, Tarte, Ofengemüse, Blechgericht, Focaccia |
| 9 | `pfanne.png` | **Pfannengericht & Gemüse** | Pfanne, Wok, Stir-Fry, Gemüsepfanne, Bratkartoffeln, Ratatouille, Tofu, Gemüse |
| 10 | `fleisch.png` | **Fleisch, Geflügel & Braten** | Ente, Weihnachtsente, Gans, Hähnchen, Huhn, Braten, Schnitzel, Steak, Gulasch, Burger, Frikadellen, Rouladen, Hackfleisch |
| 11 | `fisch.png` | **Fisch & Meeresfrüchte** | Lachs, Forelle, Kabeljau, Garnelen, Scampi, Thunfisch, Fisch, Dorade, Sushi, Muscheln |
| 12 | `getraenk.png` | **Getränk & Smoothie** | Smoothie, Shake, Cocktail, Punsch, Glühwein, Limonade, Eistee, Latte, Matcha, Drink |
| 13 | `allgemein.png` | **Allgemein (Standard-Fallback)** | Neutraler Editorial-Teller mit frischem Kräuterzweig – greift immer, wenn keine spezifische Kategorie eindeutig passt |

---

## Lösung & Integration

### 1. Bilder erstellen
* Alle 13 Kategorie-Bilder im einheitlichen Stil der bestehenden 6 Rezept-Illustrationen erzeugen (`4:3`, optimierte Dateigröße) und unter `frontend/public/images/fallbacks/<kategorie>.png` ablegen.
* Die bestehenden 6 Seed-Rezepte behalten ihre individuellen Bilder unverändert.

### 2. Automatische Zuordnung beim Import (Backend)
* Deterministischen Helper `selectFallbackRecipeImage({ title, description, ingredients })` erstellen, der anhand von Titel (höchste Priorität), Beschreibung und Hauptzutaten die passendste Kategorie ermittelt und `/images/fallbacks/<kategorie>.png` zurückgibt (Fallback: `/images/fallbacks/allgemein.png`).
* In [`import.service.ts`](../backend/src/import/import.service.ts):
  * **Screenshot-Import (`importFromScreenshot`):** Wenn `raw.imageUrl` leer/`null` ist, direkt das passende Kategorie-Fallback-Bild setzen (statt `null`).
  * **URL-Import (`importFromUrl`):** Wenn nach Scraping + `ImageStorageService` kein gültiges `persistedImageUrl` vorhanden ist, ebenfalls automatisch das passende Kategorie-Fallback-Bild setzen.
  * **Hinweis:** Hat ein importiertes Rezept bereits ein echtes Bild, wird dieses **niemals** überschrieben.

### 3. Robuster Client-Fallback bei defekten/fehlenden Bildern (`RecipeImage.jsx`)
* In [`RecipeImage.jsx`](../frontend/src/components/RecipeImage.jsx):
  * Wenn `!src` oder das Laden des externen Bildes mit `onError` fehlschlägt, automatisch einmalig auf das passende lokale Kategorie-Fallback-Bild (ermittelt über `alt` / Rezepttitel, sonst `/images/fallbacks/allgemein.png`) umschalten.
  * Erst wenn auch das lokale Fallback-Bild unerwartet fehlschlägt, greift als letztes Sicherheitsnetz weiterhin das bestehende `Utensils`-Icon.
  * Dadurch erhalten auch bereits gespeicherte Rezepte mit fehlendem oder später kaputtem externem Bild sofort ein stimmiges Bild.

### 4. Tests
* Unit-Tests für `selectFallbackRecipeImage`: prüfen typische Zuordnungen (z. B. *„Marzipankissen“* → `backen.png`, *„Weihnachtsente klassisch“* → `fleisch.png`, *„Burrata-Tannenbaum“* → `salat.png`, *„Kartoffel-Brokkoli-Auflauf“* → `ofen.png`, *„Kürbissuppe“* → `suppe.png`, unbekannter Titel → `allgemein.png`).
* Test in [`import.service.spec.ts`](../backend/src/import/import.service.spec.ts), dass `importFromScreenshot` und ein bildloser `importFromUrl` automatisch ein `/images/fallbacks/...`-Bild liefern, während echte Rezeptbilder erhalten bleiben.
