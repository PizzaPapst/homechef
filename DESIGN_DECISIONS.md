# Design Decisions – Rezeptbuch Frontend

Dieses Dokument hält alle bewussten UI/UX-Entscheidungen, verworfene Alternativen, Intentionen und technischen Leitplanken für das Frontend des Rezeptverwaltungs-Prototyps fest (ergänzend zu [`ANFORDERUNGEN.md`](./ANFORDERUNGEN.md) und [`ARCHITEKTUR.md`](./ARCHITEKTUR.md)).

**Figma-Arbeitsdatei:** [HomeChef / Rezeptbuch](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=0-1)

---

## 1. Übergreifende Design-Richtung & Foundations

### Richtung („Leinen-Kochbuch & warmes Küchenpapier“)
* **Charakter:** Ruhig, griffig, redaktionell-warm – pragmatisch statt verspielt (`K1`, `K6`).
* **Farbpalette (einheitliche warme Neutral-Skala statt kaltem `slate`):**
  * Flächen: `surface/backdrop` (`#EFECE4`), `surface/paper` (`#F7F4EE`), `surface/card` (`#FDFBF7`), `surface/raised` (`#EFE9DF`), `surface/success-soft` (`#EEF4F0`), `surface/danger-soft` (`#FAF0EE`).
  * Text & Icons: `text/primary` (`#1F1B16`), `text/secondary` (`#5E554A`), `text/muted` (`#756C60`).
  * Akzent (sparsam eingesetzt): Kräutergrün `action/primary/default` (`#2F5D46`, Hover `#254B38`) – hoher Kontrast (`7,6:1` auf `#FDFBF7`).
  * Ränder: ruhige Haarlinien (`border/hairline` = `#1F1B16` @ `8 %`, `border/control` = `#1F1B16` @ `14 %`).
* **Typografie:**
  * **`Newsreader`** (redaktionelle Serif, `400` / `500`, `0px` Tracking bei 28px) für Seitentitel, Rezeptnamen und Hauptsektionen – gibt der App Kochbuch-Charakter statt austauschbarer Standard-App-Optik.
  * **`Instrument Sans`** (`400` / `500`, kein `font-bold` 700, keine Uppercase-Tracking-Labels) für alle UI-Texte, Listen, Mengen (`tabular-nums`) und Buttons.
* **Raster, Radien & Icons:**
  * Strikte 4px-Spacing-Skala (`4`–`32px`), Mobile-First-Shell (`max-w-[430px]`, `K5`), Touch-Ziele mind. `44px` (`48px` für Primär-CTAs).
  * Verschachtelte Radien: Chips `6px`, Inputs `8px`, Controls `10px`, Segmented `12px`, Karten `14px`, Bottom-Sheets `20px`.
  * Einheitliches Icon-Set: `lucide-react` mit Strichstärke `1.5`, ohne dekorative Sparkles oder Emojis.
* **Figma-Tokens (angelegt & verknüpft):** Collections `Rezeptbuch / Primitives` (15), `Rezeptbuch / Color` (24 semantische Aliase), `Rezeptbuch / Layout` (17 Float-Tokens) sowie 18 Paint Styles, 11 Text Styles und 4 Effect Styles.

---

## 2. Startseite / Sammlung (`CollectionPage`)

**Anforderungsbezug:** `K1` (pragmatische, ruhige Optik), `K2` (zentrale Rezeptsammlung), `K5` (Mobile-First), `K8` (schnelle Titel- und Zutatensuche / Resteverwertung).  
**Abgrenzung (Out-of-Scope):** Keine Kategorien-, Ernährungsform- oder Zeitfilter (`A14`/`B16`), kein Wochenplan, kein Rezept des Tages.

### Figma-Screens (kompletter Flow)
1. **Startscreen (Standardansicht, A–Z):** [Figma `70:391`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=70-391&t=ncyhv25j3zvqbmCP-11)
2. **Sortieren Bottom-Sheet:** [Figma `126:82`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=126-82&t=ncyhv25j3zvqbmCP-11)
3. **„Was hast du da?“-Bottom-Sheet (visuelle Zutatensuche):** [Figma `115:1726`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=115-1726&t=ncyhv25j3zvqbmCP-11)
4. **Trefferliste (aktive Zutatensuche):** [Figma `142:1889`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=142-1889&t=ncyhv25j3zvqbmCP-11)

---

### Entscheidung 2.1: Alphabetische Standardsortierung + A–Z-Index-Leiste am rechten Rand
* **Was:** Die Rezeptsammlung ist standardmäßig alphabetisch (`A–Z`, deutsches `localeCompare`) sortiert. Ab **`>= 15` Rezepten** liegt am rechten Bildschirmrand eine schmale, ruhige `A–Z`-Leiste (`22px` breit) mit `32px` rechtem Grid-Abstand (`paddingRight: spacing/8`), sodass Karten und Buchstaben sich nicht berühren. Belegte Buchstaben sind in `text/secondary` hervorgehoben, der aktive Buchstabe trägt eine `18×18`-Pille in `action/primary/default`, leere Buchstaben sind abgedimmt (`35 %`). Die Leiste passt sich vertikal flexibel zwischen Toolbar und Bottom-Nav ein (`top-[172px]` bis `bottom-[76px]`), unterstützt echtes **Touch-Scrubbing** (Wischen mit ruhiger Floating-Buchstaben-Vorschau links neben der Leiste und automatischem Sprung zum nächstgelegenen belegten Buchstaben über leere Buchstaben hinweg) sowie **Scroll-Spy** beim regulären Scrollen.
* **Intention:** Bei kleineren Sammlungen (`< 15` Rezepte) bleibt die Sammlung ohne rechte Randleiste symmetrisch (`px-4`). Bei wachsenden Rezeptsammlungen (`>= 15` Rezepte) ermöglicht das bekannte Smartphone-Muster einen blitzschnellen Sprung per Tipp oder Wischgeste zum gewünschten Anfangsbuchstaben (z. B. *„O“* für *Ofengemüse*), ohne tippen zu müssen.
* **Verhalten bei Moduswechsel:** Die A–Z-Leiste wird **nur bei aktiver A–Z-Sortierung ohne aktive Suche und ab mindestens `15` Rezepten** eingeblendet. Bei `< 15` Rezepten, Sortierung nach Dauer/Zuletzt hinzugefügt oder aktiver Suche blendet sie sich aus und das Grid nutzt wieder die symmetrische `16px`-Breite.
* **Status:** `[x] Figma` · `[x] Frontend-Code`

---

### Entscheidung 2.2: Sortierung über ruhigen Ghost-Trigger (`⇅ A–Z ⌄`) → Bottom-Sheet
* **Was:** Zwischen Suchfeld und Rezeptkarten liegt eine ruhige Toolbar (`6 Rezepte` links, Ghost-Trigger `⇅ A–Z ⌄` rechts). Ein Tipp öffnet ein kompaktes Bottom-Sheet (`Sortieren nach`, [Figma `126:82`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=126-82&t=ncyhv25j3zvqbmCP-11)) mit drei Radio-Optionen:
  1. *Alphabetisch (A–Z)* – mit Alphabet-Leiste am rechten Rand
  2. *Dauer (schnellste zuerst)* – von kurz nach lang
  3. *Zuletzt hinzugefügt* – neueste Rezepte ganz oben
* **Intention:** Deckt die zwei häufigsten Alltagssituationen ab (*„Ich suche ein bestimmtes Gericht“* vs. *„Was geht heute schnell?“*), ohne einen unzulässigen „Zeitfilter“ (`A14`/`B16`) einzuführen.
* **Verworfene Alternativen:**
  * *2-fach Segmented Toggle (`[ A–Z | Dauer ]`):* Visuell präsenter Kasten direkt unter dem Suchfeld und nicht auf 3+ Optionen erweiterbar.
  * *Direkt-Umschalter ohne Sheet:* Nutzer sehen vor dem ersten Tippen nicht, auf welche Sortierung gewechselt wird.
* **Konsistenz:** Nutzt dasselbe Radio-Karten- und Bottom-Sheet-Muster wie `SettingsPage` und die Detail-Sheets.
* **Status:** `[x] Figma` · `[x] Frontend-Code`

---

### Entscheidung 2.3: Visuelle Zutatensuche über Kühlschrank-Icon (`Refrigerator`) → „Was hast du da?“-Sheet
* **Was:** Rechts direkt im Suchfeld sitzt das offizielle Lucide-Icon **`Refrigerator`** (`surface/raised`, `icon/accent`, `34×34px`, [Figma `70:391`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=70-391&t=ncyhv25j3zvqbmCP-11)). Ein Tipp öffnet das Bottom-Sheet **`Was hast du da?`** ([Figma `115:1726`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=115-1726&t=ncyhv25j3zvqbmCP-11)).
* **Skalierung für große Sammlungen (150+ Zutaten):**
  1. **Eigenes Suchfeld oben im Sheet (`Zutat suchen`):** Ermöglicht sofortiges Eingrenzen bei vielen Zutaten (`To` → *Tomaten* → antippen → Feld leert sich für die nächste Zutat).
  2. **Angeheftete Auswahl-Zeile (`Tomaten ×`, `Zwiebel ×`):** Gewählte Zutaten bleiben unter dem Sheet-Suchfeld immer sichtbar angepinnt, auch beim Filtern oder Scrollen.
  3. **Häufigkeits- & Kombinierbarkeits-Sortierung:** Oben stehen die noch mit der aktuellen Auswahl kombinierbaren Zutaten nach Häufigkeit sortiert (inkl. Trefferzahl, z. B. `Olivenöl 2`, `Knoblauch 2`). Zutaten mit `0` Treffern rutschen abgedimmt (`42 %`) nach unten, sodass man nicht in leere Suchergebnisse läuft. Standard-Basisgewürze (*Salz, Pfeffer, Wasser*) werden nach unten sortiert.
  4. **Live-CTA im Footer:** `Leeren` links + dynamischer Primär-Button **`2 Rezepte anzeigen`** rechts.
* **Intention:** Macht Resteverwertung (`K8`) vor dem offenen Kühlschrank ohne Komma-Tippen auf der Handy-Tastatur bedienbar, hält aber den normalen Startscreen komplett ruhig (keine permanente Chip-Leiste im Ruhezustand).
* **Verworfene Alternativen:**
  * *Dauerhafte Chip-Leiste direkt unter dem Suchfeld (Idee 1 allein):* Bei 100+ Zutaten unübersichtlich im horizontalen Scrollen und unruhiger im Grundzustand. Die aktive Chip-Darstellung wurde aber für die Trefferliste übernommen (Kombi aus Idee 1 + 2).
* **Status:** `[x] Figma` · `[x] Frontend-Code`

---

### Entscheidung 2.4: Trefferliste & freie Kombination mit Suchtext
* **Was:** Nach Bestätigung im Sheet (z. B. `Tomaten` + `Zwiebel`) zeigt die Trefferliste ([Figma `142:1889`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=142-1889&t=ncyhv25j3zvqbmCP-11)):
  * **Aktiver Kühlschrank-Badge im Suchfeld:** Wechselt auf `action/primary/default` mit Zähler (`2`). Das Text-Suchfeld daneben bleibt frei, sodass man jederzeit einen zusätzlichen Suchbegriff (z. B. *„Spaghetti“*) dazutippen kann.
  * **Aktive Auswahl-Zeile unter dem Suchfeld:** Entfernbare Chips (`Tomaten ×`, `Zwiebel ×` in `surface/success-soft`) + `Leeren` rechts.
  * **Treffer-Feedback auf den Rezeptkarten:** Zähler springt auf `2 Treffer`, die A–Z-Leiste blendet sich aus, und jede Trefferkarte zeigt unter der Zubereitungszeit ein dezentes Match-Badge (`✓ Tomaten, Zwiebel`).
* **Technische Umsetzung & Testkompatibilität:**
  * Im Frontend werden `searchText` und `selectedIngredients` getrennt gehalten und beim API-Aufruf kommagetrennt in `?q=` zusammengeführt (`[...selectedIngredients, searchText].filter(Boolean).join(', ')`).
  * Nutzt die bestehende serverseitige `AND`-Suche inkl. Plural- und Synonym-Normalisierung ([`recipes.service.ts`](./backend/src/recipes/recipes.service.ts), [`ingredient-normalizer.ts`](./backend/src/common/ingredient-normalizer.ts)) – keine Änderung an der bestehenden Such-API nötig.
  * Direktes Eintippen (z. B. `Tomaten, Zwiebel` in [`rezeptbuch.spec.mjs`](./frontend/tests/e2e/rezeptbuch.spec.mjs)) bleibt zu 100 % kompatibel.
* **Status:** `[x] Figma` · `[x] Frontend-Code`

---

## 3. Rezeptdetailseite (`RecipeDetailPage`)

**Anforderungsbezug:** `K6` (werbefreie, scrollarme Küchenansicht, Mengen direkt im Schritt), `K7` (kompakte Textdarstellung), `K9` (separates persönliches Notizfeld – *AI-Only U3-Sonde*), `K10` (Übernahme auf Einkaufsliste), `K11` / `HK4.5` (Rezept anpassen & Ersatzzutaten – *Human-Only U3-Sonde*), `K13` (Portionsskalierung), `K14` (Keep-on-Display).  
**Abgrenzung (Out-of-Scope):** Kein separater Kochmodus-Button, kein Einheiten-Umschalter auf der Detailseite (global in Einstellungen), kein „Rezept teilen“ (`A17`/`B19`), keine Schriftvergrößerung/Zoom (`A18`/`B13`).

### Figma-Screens (kompletter Flow)
1. **Rezeptdetail (Standardansicht):** [Figma `70:196`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=70-196&t=ncyhv25j3zvqbmCP-11)
2. **„Zutat fehlt?“-Bottom-Sheet (Ersatzzutat wählen):** [Figma `105:83`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=105-83&t=ncyhv25j3zvqbmCP-11)
3. **Rezeptdetail mit aktiver Session-Ersetzung (`Sahne` → `Kokosmilch`):** [Figma `90:1049`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=90-1049&t=ncyhv25j3zvqbmCP-11)

---

### Entscheidung 3.1: `Bearbeiten`-Button im Rezept-Header + `Auf Einkaufsliste` in voller Breite
* **Was:** Der `Bearbeiten`-Button (`surface/card`, `border/control`, `radius/control`, `44px` Touch-Höhe, `Label/Default` 12px) sitzt rechts neben dem Rezepttitel im Header ([Figma `70:196`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=70-196&t=ncyhv25j3zvqbmCP-11)). Unter der Zutatenliste steht dadurch `Auf Einkaufsliste` eindeutig allein in voller Breite (`48px` Primär-CTA).
* **Intention:**
  * Vorher lagen `Auf Einkaufsliste` und `Bearbeiten` nebeneinander unter den Zutaten – dadurch wirkte `Bearbeiten`, als gehöre es nur zur Einkaufsliste oder den Zutaten.
  * Oben am Titel ist der Bezug auf das **gesamte Rezept** sofort klar, und die Konzeptgrenze zwischen *Originalrezept dauerhaft bearbeiten* (`K11`, oben), *Zutaten einkaufen* (`K10`, Mitte) und *persönliche Notiz* (`K9`, unten) ist eindeutig.
  * Das Hero-Bild oben bleibt ruhig (nur `Zurück` + `Display bleibt an`).
* **Verworfene Alternativen:**
  * *Reines Stift-Icon (wie Einstellungen):* Visuell leichter, wird aber in Usability-Tests (`U3`) häufiger übersehen als ein ausgeschriebenes Label.
  * *Rahmenloser Ghost-Button (`✎ Bearbeiten`):* Im direkten Figma-Vergleich als etwas zu unscheinbar für eine zentrale Kernfunktion (`K11`) verworfen – der echte sekundäre Button setzt sich sauberer ab.
  * *Ausblick falls später „Teilen“ dazukommt (nach v1):* Kompakte Aktionszeile `[ Bearbeiten ] [ Teilen ]` unter der Kurzbeschreibung (damit der Titel volle Breite behält) oder Share-Icon-Button / `•••`-Menü.
* **Status:** `[x] Figma` · `[x] Frontend-Code` ([`RecipeDetailPage.jsx`](./frontend/src/pages/RecipeDetailPage.jsx))

---

### Entscheidung 3.2: Redaktionelles `Aufwand`-Band & tabellarisch ausgerichtete Mengenspalte
* **Was:**
  * `Aufwand` (*Vorbereitung · Zubereitung · Gesamt*) liegt als ruhiges 3-Spalten-Band zwischen zwei feinen Haarlinien direkt auf dem warmen Papier (ohne extra Kasten) mit `tabular-nums` und Akzent auf `Gesamt`.
  * Der Portionsstepper (`-` / `+`) ist ein einheitliches segmentiertes Control (`44×44` je Taste) statt zweier getrennter Kreise.
  * In der Zutatenkarte stehen alle Mengen in einer festen, rechtsbündigen **`72px`-Spalte** (`tabular-nums`), sodass alle Zutatennamen exakt auf einer vertikalen Linie beginnen. Alle Zeilen teilen eine kompakte Höhe (`44–45px`).
* **Intention:** Maximale Lesbarkeit beim Kochen am Herd (`K6`) und eigenständiger Kochbuch-Satz statt generischer Listen-Optik.
* **Status:** `[x] Figma` · `[x] Frontend-Code` ([`RecipeDetailPage.jsx`](./frontend/src/pages/RecipeDetailPage.jsx))

---

### Entscheidung 3.3: Ersatzzutaten (`HK4.5`) – „Zutat fehlt?“-Footer → Bottom-Sheet → Session-Ersetzung
* **Was:**
  1. **Auslöser im normalen Kochmodus (nicht im Bearbeiten-Modus versteckt):** Die 6 wiederholten `Ersatz?`-Buttons in jeder Zutatenzeile wurden entfernt. Stattdessen schließt die Zutatenkarte unten bündig mit einer ruhigen Footer-Zeile ab: **`⇄ Zutat fehlt? Ersatz finden ›`** (`surface/paper`, `border/hairline`, `44px` Höhe, [Figma `70:196`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=70-196&t=ncyhv25j3zvqbmCP-11)).
  2. **Bottom-Sheet (`Zutat fehlt?`, [Figma `105:83`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=105-83&t=ncyhv25j3zvqbmCP-11)):** Oben alle Rezeptzutaten als antippbare Chips (z. B. `Sahne` aktiv), darunter kontextbezogene Ersatzvorschläge (süß vs. herzhaft) mit Mengenverhältnis und Kochhinweis. Gewählter Vorschlag ist in `surface/success-soft` + `border/accent` markiert; Bestätigung über Primär-CTA **`✓ Ersatzzutat wählen`**.
  3. **Aktive Session-Ersetzung in der Rezeptansicht ([Figma `90:1049`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=90-1049&t=ncyhv25j3zvqbmCP-11)):**
     * **Zutatenkarte:** Die Originalzutat (`150 ml Sahne`) wird durchgestrichen und in `text/muted` abgedimmt; direkt darunter erscheint in derselben `72px`-Ausrichtung die gewählte Ersatzzutat (`150 ml Kokosmilch`) in `text/accent` (Zeile wächst sauber mit). Das dauerhafte Originalrezept bleibt unverändert.
     * **Zubereitungsschritt (Option 1 – bewusst ohne KI-Textrewrite):** Der Schritt-Zutatenzettel wechselt automatisch auf einen weichen Ersatz-Chip (`⇄ 150 ml Kokosmilch` in `surface/success-soft`), der **Fließtext des Schritts bleibt unverändert**, und direkt unter dem Schritttext erscheint der passende Kochhinweis in einer ruhigen Box (*„Statt Sahne: Kokosmilch macht die Soße genauso cremig…“*).
* **Intention:**
  * Der echte Moment in der Küche ist spontanes Nachschlagen beim Kochen/Planen – nicht das dauerhafte Umschreiben des Rezepts.
  * Entfernt die unruhige 6-fache Wiederholung von `Ersatz?` und ersetzt sie durch die natürliche Frage *„Zutat fehlt?“*.
  * **Warum kein automatisches Umschreiben des Schritttexts:** Simples `replace()` zerstört im Deutschen Artikel/Kasus (*„die Apfelmus verquirlen“*), und eine zusätzliche KI-Anfrage würde Latenz, Kosten und Fehleranfälligkeit erzeugen.
* **Technische Hinweise:** Läuft komplett als lokaler Session-State (`activeSubstitutes`) gegen den bestehenden Endpunkt `POST /api/substitutes` ([`substitutes.service.ts`](./backend/src/substitutes/substitutes.service.ts)). Im Einkaufs-Sheet kann die aktive Ersatzzutat automatisch statt der Originalzutat übernommen werden. *(Hinweis E2E-Test: Selektor `Ersatz für ... anzeigen` in [`rezeptbuch.spec.mjs`](./frontend/tests/e2e/rezeptbuch.spec.mjs) muss bei Code-Übernahme auf den neuen Sheet-Flow angepasst werden.)*
* **Status:** `[x] Figma` · `[x] Frontend-Code`

---

### Entscheidung 3.4: Vereinfachte `Notizen`-Sektion (`K9` – AI-Only U3-Sonde)
* **Was:** Reduktion von 6 verschachtelten Ebenen (äußere Pergament-Box + Icon + Untertitel + Textarea mit Grabber + Button „Notiz speichern“ + separate Notiz-Kartenliste) auf **zwei klare Elemente** ([Figma `70:196`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=70-196&t=ncyhv25j3zvqbmCP-11)):
  1. Überschrift **`Notizen`** (`Heading/Section`, `Newsreader 22px`, im selben Rhythmus wie *Zutaten* und *Zubereitung*).
  2. Ein einzelnes, großzügiges **Auto-Grow-Textfeld** (`surface/card`, `border/control`, `radius/card`, `min-h: 112px`, kein Resize-Grabber, kein Speicher-Button).
* **Interaktion:** Klick direkt ins Feld → Text schreiben/ändern (Feld wächst automatisch mit) → beim Verlassen (`onBlur`) wird automatisch gespeichert; im unfokussierten Zustand zeigt das Feld einfach die gesamte persönliche Notiz ruhig an.
* **Intention:** Deutlich weniger visuelle Ebenen und Reibung für kurze Alltagshinweise (*„Wenn Julia mitisst, Mais weglassen“*), bei voller Beibehaltung der Trennung vom unveränderten Originalrezept (`K9`).
* **Technische Hinweise:** Kein Backend-Schema-Change nötig (bindet einfach an `recipe.notes[0]` über `createNote` / `updateNote` / `deleteNote`). *(Hinweis E2E-Test: In [`rezeptbuch.spec.mjs`](./frontend/tests/e2e/rezeptbuch.spec.mjs) Klick auf `Notiz speichern` durch `.blur()` ersetzen.)*
* **Status:** `[x] Figma` · `[x] Frontend-Code`

---

## 4. Rezept bearbeiten (`RecipeDetailPage` Edit-Modus)

**Anforderungsbezug:** `K11` (dauerhafte individuelle Rezeptanpassung von Titel, Zeiten, Zutaten und Schritten).

### Figma-Screen
* **Rezept bearbeiten:** [Figma `115:1231`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=115-1231&t=ncyhv25j3zvqbmCP-11)

---

### Entscheidung 4.1: 3-Spalten-Zutatenliste mit Spaltenköpfen statt kryptischer Schrittnummern-Spalte
* **Was:** Die bisherige 4. Spalte (`Schr.` / bloße Zahl `1`, `2`, `3` ganz rechts in jeder Zutatenzeile) wurde komplett entfernt. Die Zutaten-Karte nutzt jetzt 3 großzügige Spalten (`Menge` `72px` · `Einheit` `64px` · `Zutat` `FILL` · Löschen) mit einer ruhigen Spaltenkopfzeile (`Menge`, `Einheit`, `Zutat` in `Label/Caption`, `text/muted`) direkt darüber.
* **Intention:** Im ausgefüllten Zustand war eine nackte Zahl am Zeilenende ohne Spaltenbeschriftung unverständlich und engte das Zutatennamen-Feld auf `116px` ein. Durch den Wegfall hat der Zutatenname knapp 60 % mehr Platz.
* **Status:** `[x] Figma` · `[x] Frontend-Code`

---

### Entscheidung 4.2: Zutaten-Zuordnung per Chips direkt im jeweiligen Zubereitungsschritt
* **Was:** In der `Schritte`-Karte sind die einzelnen Schritte durch feine Haarlinien getrennt; jedes Schritt-Textfeld wächst vollbreit (`FILL`) mit dem Text mit. Direkt unter jedem Schritt-Textfeld (bündig eingerückt) liegen die zugeordneten Zutaten als entfernbare Chips (**`Pasta ×`**, **`Zwiebel ×`** … in `surface/raised`, `24px` hoch) plus ein gestrichelter **`+ Zutat`**-Chip (`text/accent`, `border/control`) zum Hinzufügen weiterer Zutaten aus der Liste oben.
* **Intention:**
  * **Natürlichere Reihenfolge:** Erst Zutaten oben erfassen, dann beim Schreiben/Prüfen jedes Schritts die benötigten Zutaten direkt dort zuweisen.
  * **Fehlervermeidung:** Keine ungültigen Schrittnummern mehr möglich; beim Löschen eines Schritts verwaist keine Nummer, und Zutaten ohne Schrittzuordnung (z. B. *Salz, Garnitur*) bleiben sauber erlaubt.
  * **Skalierbarkeit:** Nur zugewiesene Chips + ein `+ Zutat`-Trigger statt alle Zutaten unter jedem Schritt auszubreiten.
* **Technische Hinweise:**
  * Datenbankmodell ([`schema.prisma`](./backend/prisma/schema.prisma): `Ingredient.stepNumber: Int?`) und API müssen für v1 **nicht geändert werden**.
  * Beim Löschen von Schritt `k` im Frontend: alle Zutaten mit `stepNumber === k` auf `null` setzen und alle mit `stepNumber > k` auf `stepNumber - 1` dekrementieren.
  * Chips referenzieren Zutaten im `editDraft` über ihren Array-Index (nicht über den Namen), damit Umbenennen oben die Zuordnung erhält.
  * Durch den Wegfall von manuellem Import und separater Import-Vorschau (siehe Abschnitt 5) gibt es nur noch diesen einen Bearbeiten-Editor in der gesamten App (kein doppelter `RecipeDraftEditor` in [`ImportPage.jsx`](./frontend/src/pages/ImportPage.jsx)).
* **Status:** `[x] Figma` · `[x] Frontend-Code`

---

### Entscheidung 4.3: „Rezept löschen“ oben rechts & „×“ zum Abbrechen oben links im Bearbeiten-Modus
* **Was:** Im Bearbeiten-Modus ([Figma `115:1231`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=115-1231&t=mEyd9h21jsDQoulx-11)) wechselt der obere linke Button auf dem Rezeptbild vom `←`-Pfeil (*Zurück zur Sammlung*) zu einem **`×`** (*Bearbeiten abbrechen*, kehrt direkt zur Rezeptdetailseite zurück). Oben rechts – genau an der Position, an der im Kochmodus der `Display bleibt an`-Toggle liegt – sitzt der schwebende Button **`🗑 Löschen`** (`surface/card`, `radius/control`, `44px` Höhe, `Trash2`-Icon + Label in `text/danger`). Ein Tipp öffnet eine kurze Bestätigungsabfrage (*„Rezept dauerhaft löschen?“* · `Abbrechen` | `Löschen`), danach Weiterleitung zurück zur Sammlung (`/`).
* **Intention:**
  * Hält die normale Koch- und Detailansicht (`70:196`) zu 100 % frei von destruktiven Aktionen (kein versehentliches Löschen beim Kochen).
  * Lässt sowohl **`K14` (*Display bleibt an*)** als auch **`K11` (*Bearbeiten*)** im normalen Detailscreen direkt sichtbar für die `U3`-Evaluation, statt sie hinter einem `•••`-Menü zu verstecken.
  * Sofort erreichbar nach dem Tipp auf *Bearbeiten* (ohne ganz nach unten scrollen zu müssen), z. B. direkt nach einem ungewollten Import.
* **Verworfene Alternativen:**
  * *`•••`-Overflow-Menü statt „Display bleibt an“ auf dem Rezeptbild:* Hätte `K14` (*Display bleibt an*) und ggf. `K11` (*Bearbeiten*) unsichtbar gemacht und die Auffindbarkeit in der Evaluation verschlechtert.
* **Technische Hinweise:** Nutzt direkt den bereits vorhandenen Endpunkt `DELETE /api/recipes/:id` (`deleteRecipe(id)` in [`client.js`](./frontend/src/api/client.js)).
* **Status:** `[x] Figma` · `[x] Frontend-Code`

---

### Entscheidung 4.4: Einheit-Kombobox & zentrale Einheiten-Normalisierung bei Import und Bearbeiten
* **Was:**
  * **Kombobox im Feld „Einheit“ (`115:1231`):** Das Einheiten-Feld in der 3-Spalten-Zutatenliste wird als **Kombobox** umgesetzt – beim Fokussieren oder Tippen erscheinen die gängigen Standardeinheiten zur schnellen Auswahl, beliebiger Freitext bleibt aber jederzeit erlaubt (z. B. *„Kugel“*, *„Handvoll“*, *„Glas“*).
  * **Standard-Vorschlagsliste:**
    * Metrisch: `g`, `kg`, `ml`, `l`, `EL`, `TL`, `Stk.`, `Zehe`, `Prise`, `Bund`, `Dose`, `Pck.`, `Scheibe`, `Becher`, `Msp.`
    * US-Einheiten (`IMPERIAL`): `cups`, `tbsp`, `tsp`, `oz`, `fl oz`, `lb`, `Stk.`, `Zehe`, `Prise`
  * **Automatische Normalisierung bei Import & Speichern:** Bekannte Schreibweisen und Plurale werden serverseitig über eine zentrale Funktion vereinheitlicht (u. a. `Zehen` / `Knoblauchzehe` → `Zehe`, `Stück` / `Stücke` / `St.` → `Stk.`, `Gramm` / `gr` → `g`, `Kilogramm` → `kg`, `Milliliter` → `ml`, `Liter` → `l`, `Esslöffel` → `EL`, `Teelöffel` → `TL`, `Packung` / `Päckchen` → `Pck.`, `Prisen` → `Prise`, `Dosen` → `Dose`, `Scheiben` → `Scheibe`). Nicht mappbare Einheiten bleiben unverändert als Freitext erhalten.
* **Intention:** Sorgt für ein ruhiges, einheitliches Satzbild in der Mengenspalte (`72px`) und verhindert Fragmentierung auf der Einkaufsliste (z. B. *„2 Stücke“* + *„1 Stk.“* werden zuverlässig addiert statt getrennt gelistet).
* **Technische Hinweise:** Baut direkt auf der bereits vorhandenen `UNIT_ALIAS_MAP` / `normalizeShoppingUnit()` in [`shopping-aggregator.ts`](./backend/src/common/shopping-aggregator.ts) auf (erweitert um fehlende Plurale wie `stücke`, `päckchen`, `scheiben` und zusätzlich beim Rezept-Import & -Speichern in [`recipes.service.ts`](./backend/src/recipes/recipes.service.ts) angewendet).
* **Status:** `[x] Konzept` · `[x] Figma (Kombobox-Dropdown erst bei Fokus sichtbar)` · `[x] Frontend- & Backend-Code`

---

## 5. Rezept importieren (`ImportPage`)

**Anforderungsbezug:** `K2` (zentrale Rezeptsammlung), `K3` (einfacher Link-Import von Websites & Social Media), `K4` (Screenshot-/Foto-Import), `K5` (Mobile-First, inkl. PWA Web Share Target), `K12` (automatische Einheitenumrechnung beim Import).  
**Abgrenzung (Prototyp-Scope):** Keine manuelle Erfassung im Prototyp (in den Interviews nannte niemand das Abtippen eigener Rezepte als relevanten Anwendungsfall; für eine spätere Produktivversion denkbar, für den Prototyp bewusst gestrichen). Keine Demo-Vorlagen auf der Import-Seite (der Prototyp wird vorab mit ~20 echten Beispielrezepten befüllt; Testpersonen testen den Import mit selbst gewählten Rezeptlinks).

### Figma-Screens (kompletter Flow)
1. **Standard / kein Link erkannt (`Import unbekannt`):** [Figma `146:157`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=146-157&t=mEyd9h21jsDQoulx-11)
2. **Kopierter Link erkannt (`Import erkannt`):** [Figma `146:74`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=146-74&t=mEyd9h21jsDQoulx-11)
3. **Ladezustand (`Import · Wird importiert`):** [Figma `153:143`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=153-143&t=mEyd9h21jsDQoulx-11)
4. **Fehlerzustand (`Import · Fehler`):** [Figma `153:73`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=153-73&t=mEyd9h21jsDQoulx-11)

---

### Entscheidung 5.1: Tab-freie Einzelansicht ohne manuelles Erfassen und ohne Demo-Vorlagen (inkl. Multi-Screenshot-Import)
* **Was:** Die bisherige 3-fach-Tab-Leiste (*Link | Screenshot | Manuell*) und die Demo-Karten entfallen komplett. Beide verbleibenden Importwege (**`Per Link`** oben, **`Per Screenshot`** direkt darunter) liegen untereinander auf einer ruhigen Seite, ergänzt um einen kurzen Hinweis auf das Smartphone-Teilen-Menü (PWA Web Share Target). Unter **`Per Screenshot`** können **1 bis 8 Bilder gleichzeitig** ausgewählt werden (*„Screenshots oder Fotos auswählen · Ein oder mehrere Bilder · PNG, JPG oder WEBP“*); große Smartphone-Fotos (`> 1,5 MB` oder `> 1600 px`) werden optional clientseitig sanft verkleinert und gemeinsam in einem Vision-Aufruf zu **einem** Rezept zusammengeführt (inkl. Deduplizierung überlappender Zeilen an Screenshot-Übergängen).
* **Intention:** Bei nur zwei Importwegen spart der Verzicht auf Tabs einen unnötigen Klick, macht beide Optionen auf einen Blick sichtbar und sorgt für eine aufgeräumte, sofort verständliche Seite ohne Prototyp-Demo-Ballast.
* **Status:** `[x] Figma` · `[x] Frontend-Code`

---

### Entscheidung 5.2: 1-Tap-Button „Kopierten Link importieren →“ + flache Karte bei erkanntem Link
* **Was:**
  * **Alltagssprache statt Fachbegriff:** Bewusst **„Kopierten Link importieren →“** statt *„Aus Zwischenablage importieren“*, da nicht alle Nutzer:innen den Begriff „Zwischenablage“ intuitiv zuordnen. Ein Tipp liest den kopierten Link aus und **startet den Import direkt** (1 Tap statt erst einfügen, dann absenden).
  * **Zustand „Kopierter Link erkannt“ ([Figma `146:74`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=146-74&t=mEyd9h21jsDQoulx-11)):** Wenn ein gültiger Link erkannt wurde, zeigt die **flache Karte selbst** (ohne verschachtelte Innenbox) die grüne Serif-Überschrift **`Kopierter Link erkannt`**, direkt darunter (`4px` Abstand) die gekürzte URL-Vorschau (`chefkoch.de/rezepte/lasagne-bolognese`) und den grünen 1-Tap-CTA. Das manuelle URL-Textfeld bleibt in diesem Zustand ausgeblendet, sodass die Startansicht maximal aufgeräumt ist.
  * **Zustand „Standard / unbekannt“ ([Figma `146:157`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=146-157&t=mEyd9h21jsDQoulx-11)):** Wenn vorab kein Link erkannt werden kann (typischer PWA-/Browser-Standard vor expliziter Clipboard-Freigabe), zeigt die Karte **`Per Link`** den grünen CTA **`Kopierten Link importieren →`**, darunter die Abtrennung **`oder Link eingeben`** und ein kompaktes Backup-URL-Feld (`https://…`) mit integriertem `→`-Submit-Button.
* **Verworfene Alternativen:**
  * *Separates Banking-IBAN-Banner über der „Per Link“-Karte:* Führte zu zwei Zwischenablage-Buttons direkt übereinander (Redundanz, gleiche 1-Tap-Klickzahl) und kollidiert in Web-Apps/PWAs mit Browser-Berechtigungs-Popups beim automatischen Lesen auf Seitenaufruf.
  * *Verschachtelte hellgrüne Innenbox innerhalb der weißen „Per Link“-Karte:* Zu viele ineinander verschachtelte Rahmen/Boxen – die flache Karte mit farbiger Serif-Überschrift wirkt deutlich ruhiger und konsistenter mit dem restlichen Kochbuch-Design.
* **Technische Hinweise:** `navigator.clipboard.readText()` wird per Klick-Event (User Gesture) ausgelöst, sodass es in mobilen Browsern & PWAs zuverlässig funktioniert. Nur wenn die Berechtigung bereits erteilt ist (oder ein Link per Share-Target/Fokus übergeben wurde), greift die Vorschau-Ansicht (`146:74`).
* **Status:** `[x] Figma` · `[x] Frontend-Code`

---

### Entscheidung 5.3: Fokussierter Ladezustand in einer einzelnen Karte
* **Was:** Nach dem Start eines Imports (per Link oder Screenshot) blendet der Screen die übrigen Eingabekarten aus und zeigt **eine einzelne, ruhige Lade-Karte** auf oberster Ebene ([Figma `153:143`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=153-143&t=mEyd9h21jsDQoulx-11), `surface/success-soft`, `radius/card` `14px`): `Loader2`-Icon, **`Rezept wird importiert …`**, Ziel-URL bzw. Dateiname, ehrliche Statuszeile (*„Zutaten und Schritte werden erkannt“*) und ein klar klickbarer **`Abbrechen`**-Button.
* **Intention:** Keine verschachtelte Box-in-Box-Optik, voller Fokus auf den laufenden Extraktionsprozess und jederzeit ein sauberer Ausstieg, falls eine externe Website hängt.
* **Status:** `[x] Figma` · `[x] Frontend-Code`

---

### Entscheidung 5.4: Globales Fehler-Banner über unveränderten Standard-Karten
* **Was:** Schlägt ein Import fehl (Link nicht auslesbar, Screenshot nicht erkannt, kein gültiger Link in der Zwischenablage, Netzwerkfehler), erscheint ein **globales `role="alert"`-Banner** direkt unter dem Seiten-Header ([Figma `153:73`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=153-73&t=mEyd9h21jsDQoulx-11), `surface/danger-soft`, `radius/control`, `AlertCircle`-Icon, Titel **`Import fehlgeschlagen`**, kontextabhängiger Zweizeiler und `×` zum Schließen). Darunter werden unverändert die Standard-Karten aus `146:157` angezeigt (**`Per Link`** inkl. Backup-URL-Eingabefeld + **`Per Screenshot`** als unmittelbare Alternative).
* **Intention:**
  * Ein einheitliches, wiederverwendbares Fehlermuster für **alle** Importquellen (Link, Screenshot, Zwischenablage) – entspricht direkt dem bestehenden `role="alert"`-Banner in [`ImportPage.jsx`](./frontend/src/pages/ImportPage.jsx).
  * Keine fehler-spezifische Sonderkarte und keine verschachtelten Boxen.
  * Bei fehlgeschlagenem 1-Tap-Link-Import steht das Backup-Textfeld sowie „Per Screenshot“ sofort ohne Zusatzklick bereit.
* **Technische Hinweise:** *(Hinweis E2E-Test: Demo-Button-Klicks und Tab-Wechsel in [`rezeptbuch.spec.mjs`](./frontend/tests/e2e/rezeptbuch.spec.mjs) müssen bei Code-Übernahme auf den tabfreien Flow ohne Demo-Vorlagen angepasst werden.)*
* **Status:** `[x] Figma` · `[x] Frontend-Code`

---

### Entscheidung 5.5: Direktes Speichern ohne Vorschau und ohne extra Bestätigungs-Banner → Sprung auf Rezeptdetailseite
* **Was:** Nach erfolgreichem Import (per Link oder Screenshot) wird das extrahierte Rezept **direkt gespeichert** und die App springt unmittelbar auf die reguläre **Rezeptdetailseite** (`/rezept/:id`) – ohne separate Import-Vorschau, ohne Bestätigungsschritt (*„In Sammlung speichern“*) und ohne zusätzliches Erfolgs-/Rückgängig-Banner auf der Detailseite.
* **Korrektur & Löschen:** Das fertige Rezept ist sofort in voller Ansicht prüfbar; bei Bedarf kann es jederzeit direkt über den **`Bearbeiten`**-Button neben dem Rezepttitel angepasst oder dort gelöscht werden.
* **Intention:**
  * Maximal schlanker 1-Tap-Import (`K4`) ohne unnötige Zwischenschritte oder temporäre UI-Balken.
  * Verhindert die klassische Usability-Falle, dass Nutzende eine Vorschau für bereits gespeichert halten und das Rezept beim Verlassen verlieren.
  * Eliminiert doppelte UI-Pflege (kein paralleles Vorschau-Layout und kein doppelter `RecipeDraftEditor` mehr in [`ImportPage.jsx`](./frontend/src/pages/ImportPage.jsx)).
* **Verworfene Alternativen:**
  * *Zwischengeschaltete Import-Vorschau mit „In Sammlung speichern“ / „Verwerfen“:* Ein Pflichtschritt mehr, Risiko für versehentliches Nicht-Speichern, dupliziert die Detailseite.
  * *Temporäres „Rezept importiert · Rückgängig“-Banner auf der Detailseite:* Unnötige zusätzliche Ebene – die geladene Detailseite selbst ist bereits das klare Feedback, und Bearbeiten/Löschen ist ohnehin direkt erreichbar.
* **Technische Hinweise:** Nach `importFromUrl` bzw. `importFromScreenshot` ruft das Frontend unmittelbar `createRecipe(...)` auf (inkl. automatischer Einheitenumrechnung gemäß `K13`) und navigiert direkt auf `/rezept/:id`. *(Hinweis E2E-Test: In [`rezeptbuch.spec.mjs`](./frontend/tests/e2e/rezeptbuch.spec.mjs) entfällt der Zwischenklick auf „In Sammlung speichern“.)*
* **Status:** `[x] Konzept` · `[x] Figma (direkter Sprung auf 70:196)` · `[x] Frontend-Code`

---

## 6. Einkaufsliste (`ShoppingPage`)

**Anforderungsbezug:** `K1` (pragmatische, ruhige Optik), `K5` (Mobile-First), `K10` (Übernahme fehlender Zutaten aus Rezepten auf eine abhakbare Einkaufsliste inkl. automatischer Mengenaddition), `K12` (gemeinsame Haushaltsabstimmung – vereinfacht über Bring!- & Text-Export).

### Figma-Screens (kompletter Flow)
1. **Einkaufsliste (Kachelansicht):** [Figma `146:237`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=146-237&t=mEyd9h21jsDQoulx-11)
2. **Artikel-Details Bottom-Sheet (Long-Press):** [Figma `165:73`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=165-73&t=mEyd9h21jsDQoulx-11)

---

### Entscheidung 6.1: Verzicht auf „Gemeinsame Liste aktiv“-Balken & schlanke 1-Zeilen-Eingabe
* **Was:**
  * Der frühere Status-Balken *„Gemeinsame Liste aktiv / Aktualisieren“* wurde komplett gestrichen (Synchronisierung läuft ohnehin still per Polling im Hintergrund; kein Informations-Mehrwert auf der Oberfläche).
  * Das 2-zeilige 3-Felder-Formular (*Zutat + Menge + Einheit + Hinzufügen*) wurde durch **eine einzige schlanke Quick-Add-Zeile** ersetzt (`Artikel hinzufügen, z. B. Brot` + grünes `+`, `44px` Höhe, [Figma `146:237`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=146-237&t=mEyd9h21jsDQoulx-11)).
* **Intention:** Spart `64px` vertikale Fläche und entspricht dem realen Einkaufsverhalten – manuell trägt niemand starr Menge und Einheit getrennt ein.
* **Status:** `[x] Figma` · `[x] Frontend-Code`

---

### Entscheidung 6.2: „Enthaltene Rezepte“ als kleine Rezept-Fotokacheln mit `×` statt Textwiederholung pro Artikel
* **Was:** Die bisherige Wiederholung *„für Fluffige Pfannkuchen“* unter jeder einzelnen Zutat entfällt. Stattdessen erscheinen oben – nur wenn Rezepte auf der Liste liegen – **kompakte, rechteckige Rezept-Fotokacheln** (`164px` breit, horizontal scrollbar bei 3+ Rezepten) mit Rezeptfoto, Titel darunter und einem kreisrunden **`×`**-Button oben rechts im Bild ([Figma `146:237`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=146-237&t=mEyd9h21jsDQoulx-11)).
* **Interaktion:** Ein Tipp auf **`×`** entfernt die Zutaten genau dieses Rezepts wieder von der Einkaufsliste (bei geteilten Zutaten aus mehreren Rezepten wird entsprechend nur der Anteil dieses Rezepts abgezogen bzw. entfernt).
* **Intention:** Eine reine Text-Referenz pro Artikel hatte keinen Nutzen, solange man ein Rezept nicht gezielt wieder herausnehmen konnte. Die Mini-Fotokacheln zeigen sofort anschaulich, wofür eingekauft wird, und machen die Liste pro Rezept steuerbar.
* **Technische Hinweise:** Im Backend ([`shopping.service.ts`](./backend/src/shopping/shopping.service.ts)) wird neben `sourceRecipeTitles` ein leichtgewichtiges `sourceContributions`-JSON am `ShoppingItem` (oder eine Zuordnung pro `recipeId`) ergänzt, damit beim Entfernen eines Rezepts auch zusammengeführte Mengen sauber zurückgerechnet werden können.
* **Status:** `[x] Figma` · `[x] Frontend-Code`

---

### Entscheidung 6.3: 2-spaltiges Kachel-Grid (Bring!-Prinzip) – Produkt vor Bedarf, 1-Tap-Abhaken ohne Mülleimer
* **Was:**
  * **Keine Trennung zwischen „abgehakt“ und „gelöscht“:** Checkbox und Mülleimer-Icon entfallen komplett. Ein Artikel steht auf der Liste oder eben nicht – **1 Tap auf die gesamte Kachel** hakt ihn direkt ab und entfernt ihn sofort aus dem aktiven Grid.
  * **2-spaltiges Kachel-Grid (`72px` hoch, `surface/card`, `radius/segmented` `12px`):** Bietet auf `390px`-Smartphones große, einhändig treffbare Flächen ohne abgeschnittene deutsche Produktnamen (bewusst 2 statt 3 Spalten und typografisch ruhig statt 1.000 bunter Produkt-Icons).
  * **Produkt wichtiger als exakte Rezeptmenge:** Der Produktname steht prominent oben (**`Eier`**, **`Butter`**, **`Milch`**, **`Sauerteigbrot`**); der errechnete Rezeptbedarf steht sekundär darunter als ruhiger Hinweis (**`Benötigt: 2 Stk.`**, **`Benötigt: 1 EL`**, **`Benötigt: 250 ml`**). Bei manuell ergänzten Artikeln ohne Notiz bleibt die zweite Zeile einfach leer.
  * **„Kürzlich abgehakt“ (Undo / Wiederherstellen, max. 8 Einträge FIFO):** Abgehakte Kacheln landen kompakt darunter als gedimmte Chips (`+ Mehl`, `+ Backpulver` + `Leeren`), sodass versehentlich angetippte Artikel mit 1 Tap sofort wieder auf die Liste wandern. Begrenzt auf die **letzten 8 Einträge** (FIFO – neuester zuerst, der 9. fällt automatisch raus, max. 2–3 kompakte Zeilen). Bei `0` Einträgen oder nach Tipp auf `Leeren` blendet sich der gesamte Bereich komplett aus; wird ein Artikel neu hinzugefügt, entfällt sein Doppel automatisch aus *Kürzlich abgehakt*.
* **Intention:** Im Supermarkt kauft man Packungen, keine „1 EL Butter“ oder „2 Eier“ – entscheidend ist das Produkt, während die Rezeptmenge nur als Orientierung dient. Das Bring!-Kachelmodell macht das Abhaken mit einer Hand deutlich schneller als kleine Checkboxen + separate Lösch-Icons.
* **Status:** `[x] Figma` · `[x] Frontend-Code`

---

### Entscheidung 6.4: Artikel-Details per Long-Press → simples Notiz-Sheet mit Zeichenbegrenzung
* **Was:** Um die Kacheln visuell komplett ruhig und icon-frei zu halten, öffnet **Gedrückt halten (Long-Press)** auf einer Kachel ein kompaktes Bottom-Sheet ([Figma `165:73`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=165-73&t=mEyd9h21jsDQoulx-11)) mit genau einem simplen einzeiligen Feld:
  * Titel: Artikelname (z. B. **`Sauerteigbrot`**)
  * Feld **`Notiz`** mit **Zeichenbegrenzung (`max. 40 Zeichen`, Zähler z. B. `20 / 40`)**, z. B. *„2 Stück, geschnitten“*
  * Primär-Button **`Speichern`**
* **Zusammenspiel mit Rezept-Übernahme:** Automatisch aus Rezepten übernommene Artikel tragen in genau diesem Notizfeld standardmäßig den aggregierten Bedarf ein (z. B. **`Benötigt: 250 ml`**), der bei Bedarf jederzeit per Long-Press ergänzt oder überschrieben werden kann.
* **Verworfene Alternativen:**
  * *Sichtbares Stift-/Drei-Punkte-Icon in jeder Kachel:* Wurde zugunsten maximal ruhiger, sauberer Kacheln verworfen – Long-Press hält das Grid völlig aufgeräumt.
  * *Getrennte Zahlen-, Einheiten- und Schnellwahl-Felder im Sheet:* Bewusst simpel gehalten – eine kurze Freitext-Notiz deckt Mengen (*„2 Stück“*) und Produktwünsche (*„geschnitten“*, *„Bio“*) gleichzeitig ab.
* **Status:** `[x] Figma` · `[x] Frontend-Code`

---

### Entscheidung 6.5: Bring!- & Text-Export (`K12`) als ruhiger Abschluss
* **Was:** Unterhalb der Liste bleiben **`Zu Bring! hinzufügen ↗`** (Primär-CTA) und **`Als Text kopieren`** (Sekundär-CTA) für die Haushaltsabstimmung und Weitergabe in bestehende Einkaufs-Apps bestehen.
* **Status:** `[x] Figma` · `[x] Frontend-Code` ([`ShoppingPage.jsx`](./frontend/src/pages/ShoppingPage.jsx))

---

## 7. Einstellungen (`SettingsPage`) & Grundzutaten-Vorrat

**Anforderungsbezug:** `K1` (pragmatische, ruhige Oberfläche), `K5` (Mobile-First), `K10` (intelligente Einkaufslisten-Übernahme), `K13` (globales Einheitensystem mit automatischer Umrechnung beim Import).  
**Abgrenzung (Out-of-Scope):** Kein Login / Account / Passwort (`rezeptbuch.spec.mjs`-Guard); angedeutete Menüpunkte nutzen bewusst neutrale Bezeichnungen (`Profil`, `Haushalt`, `Hilfe & FAQ`, `Über Rezeptbuch`) statt *„Konto“* oder *„Account“*.

### Figma-Screens (kompletter Flow)
1. **Einstellungen (Übersicht, Yazio-Gruppenstil):** [Figma `146:436`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=146-436&t=mEyd9h21jsDQoulx-11)
2. **Unterseite „Einheiten“:** [Figma `169:73`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=169-73&t=mEyd9h21jsDQoulx-11)
3. **Unterseite „Grundzutaten“:** [Figma `169:129`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=169-129&t=mEyd9h21jsDQoulx-11)
4. **Zusammenspiel: „Auf die Einkaufsliste“-Sheet mit „Das hast du vermutlich“:** [Figma `170:73`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=170-73&t=mEyd9h21jsDQoulx-11)

---

### Entscheidung 7.1: Gruppierte Einstellungs-Übersicht nach Yazio-Vorbild mit eigenen Unterseiten
* **Was:** Statt alle Einstellungen direkt als Formular auf der Einstellungsseite auszubreiten, nutzt die Übersicht ([Figma `146:436`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=146-436&t=mEyd9h21jsDQoulx-11)) drei ruhige, gruppierte Karten mit Icon, Label, aktuellem Statuswert rechts (in `text/accent`) und Chevron `›`:
  1. **Allgemein (nur angedeutet, ohne Prototyp-Funktion):** `Profil`, `Haushalt`
  2. **Präferenzen (voll funktional):** **`Einheiten`** (`Metrisch ›`), **`Grundzutaten`** (`6 Zutaten ›`)
  3. **Sonstiges (nur angedeutet):** `Hilfe & FAQ`, `Über Rezeptbuch` (`v1.0 ›`)
* **Intention:** Vermittelt eine vertraute, skalierbare App-Struktur (bekannt aus Yazio & iOS-Einstellungen), trennt klar zwischen fokussierten Unterseiten (ohne Bottom-Nav auf den Unterseiten `169:73` & `169:129`) und vermeidet visuelle Überladung.
* **Status:** `[x] Figma` · `[x] Frontend-Code`

---

### Entscheidung 7.2: Unterseite „Einheiten“ (`K13`)
* **Was:** Eigene Unterseite ([Figma `169:73`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=169-73&t=mEyd9h21jsDQoulx-11)) mit kurzem Erklärungssatz (*„Neu importierte Rezepte werden automatisch in dein gewähltes Einheitensystem umgerechnet.“*) und zwei flachen Auswahlkarten ohne äußeren Rahmen: **`Metrisch`** (`Gramm (g), Milliliter (ml), EL/TL und °C`) und **`US-Einheiten`** (`Cups, Ounces (oz), tbsp/tsp und °F`). Sofortiges Speichern beim Antippen über den bestehenden Settings-Endpunkt.
* **Status:** `[x] Figma` · `[x] Frontend-Code` ([`SettingsUnitsPage.jsx`](./frontend/src/pages/SettingsUnitsPage.jsx))

---

### Entscheidung 7.3: Unterseite „Grundzutaten“ + Kombobox & „Das hast du vermutlich“ beim Einkauf (`K10`)
* **Was:**
  * **Grundzutaten-Verwaltung ([Figma `169:129`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=169-129&t=mEyd9h21jsDQoulx-11)):** 1-Zeilen-Kombobox oben (*„Grundzutat hinzufügen, z. B. Knoblauch“* + `+`), darunter eine ruhige Karte mit entfernbaren Chips der eigenen Vorrats-Grundzutaten (Standard: `Salz`, `Pfeffer`, `Olivenöl`, `Wasser`, `Zucker`, `Butter`) sowie *„Auf Standard zurücksetzen“*.
  * **Kombobox-Verhalten (nur beim Tippen sichtbar):** Schlägt beim Tippen passende Zutaten aus den gespeicherten Rezepten und gängigen Vorräten vor (verhindert Tippfehler), erlaubt aber jederzeit auch freien Text für noch nicht importierte Zutaten.
  * **Einkaufs-Übernahme-Sheet nach Bring!-Vorbild ([Figma `170:73`](https://www.figma.com/design/zPV6SZiNe5d2wDyTvjOUzQ/HomeChef?node-id=170-73&t=mEyd9h21jsDQoulx-11)):** Beim Klick auf *„Auf Einkaufsliste“* in der Rezeptdetailseite werden die Zutaten im 2-Spalten-Kachel-Stil in zwei Gruppen getrennt:
    1. **`Zutaten`** – alle regulären Zutaten vorausgewählt (`surface/success-soft` + `✓`).
    2. **`Das hast du vermutlich`** – alle Treffer aus den gespeicherten *Grundzutaten* standardmäßig abgewählt (`surface/raised`), aber mit 1 Tap trotzdem auswählbar, falls etwas ausgegangen ist.
* **Technische Matching- & Normalisierungs-Logik (3-stufig, deterministisch ohne KI):**
  1. **Normalisierter Treffer mit Produkt-Trennung:** Beide Seiten laufen über [`ingredient-normalizer.ts`](./backend/src/common/ingredient-normalizer.ts) (`normalizeIngredientName`). Wichtig: Nur **Zustands-/Größen-Adjektive** werden gestrichen (*frische, reife, kleine, große, mittlere, etwas, fein, grob, natives, extra, schwarzer, gemahlener, brauner* – z. B. *„2 EL Natives Olivenöl“* → `olivenoel`, *„frisch gemahlener schwarzer Pfeffer“* → `pfeffer`). **Produktverändernde Begriffe** bleiben dagegen als eigener `normalizedName` erhalten (z. B. *Tomaten / Kirschtomaten* → `tomate`, *Passierte Tomaten* → `passierte tomate`, *Gehackte / stückige / Dosentomaten* → `gehackte tomate`; ebenso `paprika` vs. `paprikapulver`, `knoblauch` vs. `knoblauchpulver`).  
     *Vorteil:* Die **Suche** (`contains: "tomate"`) findet weiterhin alle Tomaten-Varianten, während **Einkaufslisten-Addition** und **Grundzutaten-Matching** (`===`) frische Tomaten und Konserven sauber getrennt halten.
  2. **Kombi-Zeilen splitten (`&` / `und`):** Zeilen wie *„Salz & Pfeffer“* werden an `&` / `und` aufgetrennt – treffen alle Teilzutaten auf die Grundzutaten, landet die Zeile unter *„Das hast du vermutlich“*.
  3. **Umlaut- & Plural-Angleichung:** Konsistente Vereinheitlichung (`ö→oe`, `ä→ae`, `ü→ue`, `ß→ss`) sowie sicheres deutsches Plural-Stripping (`-eln`, `-ten`, `-nen`, `-sen`).
* **Intention:** Verhindert, dass bei jedem Rezept erneut *Salz, Pfeffer, Olivenöl* auf der Einkaufsliste landen, ohne Zutaten jemals komplett auszublenden oder schwer nachvollziehbar verschwinden zu lassen.
* **Status:** `[x] Figma` · `[x] Frontend-Code`
