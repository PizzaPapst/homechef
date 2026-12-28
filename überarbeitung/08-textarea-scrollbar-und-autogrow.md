# 08 – Scrollbars in Textareas entfernen & Auto-Grow-Verhalten bereinigen

**Screenshot:** [`08_textarea_scrollbar.png`](./08_textarea_scrollbar.png)  
**Betroffene Datei:** [`frontend/src/pages/RecipeDetailPage.jsx`](../frontend/src/pages/RecipeDetailPage.jsx) (Zeilen 45–49, 931–943 & 1335–1347)  
**Status:** `[x] Erledigt`

---

## Ursache der Scrollbars (technisch)
Die Funktion `autoResizeTextarea(el)` in [`RecipeDetailPage.jsx`](../frontend/src/pages/RecipeDetailPage.jsx) (Z. 45–49) setzt:
```js
el.style.height = 'auto';
el.style.height = `${el.scrollHeight}px`;
```
Dadurch entstehen auf Desktop-Browsern (besonders Windows) **immer** Scrollbars:
1. **`box-sizing: border-box` vs. `scrollHeight`:** `el.scrollHeight` misst nur die Innenhöhe (Content + Padding, **ohne** die `1px` Border oben und unten). Setzt man `height = scrollHeight`, zieht der Browser die `2px` Border ab – der Innenraum ist genau **2px zu klein**, was sofort eine Scrollbar auslöst.
2. **Kein `overflow-hidden`:** Auch bei Subpixel-Rundungen rendert Windows sofort eine permanente graue Scrollbar-Leiste, weil `overflow-hidden` an der `<textarea>` fehlt.
3. **Betrifft beide Stellen:** Die Schritt-Textareas im Bearbeiten-Modus (Z. 931–943) sowie die `Notizen`-Textarea in der Detailansicht (Z. 1335–1347).

---

## UX-Evaluation: Mitwachsen (Auto-Grow) vs. Feste Höhe mit Abschneiden

| Kriterium | **Option A (Empfohlen): Vollständig mitwachsen (`Auto-Grow`, ohne Scrollbar)** | **Option B: Feste Höhe (inaktiv abschneiden, aktiv scrollen / ans Ende springen)** |
| :--- | :--- | :--- |
| **Mobile-Bedienung (`K5`)** | Kein „Scroll-im-Scroll“ (Scroll-Trapping); die Seite scrollt immer flüssig durch. | Frustrierendes Scroll-Trapping beim Daumen-Scrollen auf Smartphones. |
| **Lesbarkeit & Kontrolle** | Der gesamte Schritttext ist jederzeit sofort lesbar (auch beim kurzen Querlesen nach dem Import). | Abgeschnittene Texte verbergen mögliche Importfehler am Ende des Schritts – man muss jedes Feld erst antippen. |
| **Bearbeitung mittendrin** | Direktes Antippen an der gewünschten Textstelle möglich. | Sprung ans Textende stört beim Korrigieren von Zahlen/Zutaten am Anfang oder in der Mitte. |
| **Konsistenz** | Einheitlich mit Entscheidung 3.4 (*Notizen*: automatisch mitwachsend, kein Grabber, unfokussiert alles sichtbar). | Widerspricht dem bestehenden Notizen-Muster. |

**Entscheidung:** **Option A – echtes, scrollbar-freies Auto-Grow** (vollständig mitwachsend, ohne innere Scrollbar und ohne Abschneiden).

---

## Gewünschte technische Lösung
1. In `autoResizeTextarea(el)` die Border-Höhe sauber mit einrechnen (oder zusätzlich `+ 2px` Puffer) und `height = '0px'` statt `'auto'` zum korrekten Schrumpfen nutzen:
   ```js
   function autoResizeTextarea(el) {
     if (!el) return;
     el.style.height = '0px';
     const borderY = el.offsetHeight - el.clientHeight;
     el.style.height = `${el.scrollHeight + borderY}px`;
   }
   ```
2. Auf allen Auto-Grow-Textareas (`Schritte` in Z. 942 und `Notizen` in Z. 1346) **`overflow-hidden`** (zusätzlich zu `resize-none`) setzen, damit auf Windows/Linux/macOS garantiert keine Scrollbar mehr erscheint.
3. Bei Fenster-/Viewport-Resize (`window.resize`) oder Initial-Mount (nach Font-Load) `autoResizeTextarea` sauber einmal nachführen, damit kein Text abgeschnitten wird.
