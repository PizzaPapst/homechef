# Konsolidierte Anforderungen für den Prototyp (`K1`–`K14`)

**Quelle:** Kapitel 3.5 (`Thesis/dokumentation/kapitel3.tex`, `tab:anforderungen_konsolidiert`) – abgeleitet aus Bedingung A (`Req_A`: `A1`–`A18`, reale Nutzende `T1`–`T6`) und Bedingung B (`Req_B`: `B1`–`B20`, synthetische Zwillinge `S1`–`S6`).  
**Regelwerk:** Bei `Shared`-Anforderungen gilt die Priorität der Human Baseline (Bedingung A); prüfbare `AI-Only`-`muss`-Anforderungen werden als U3-Sonde übernommen. Alle `muss`- und `soll`-Anforderungen werden umgesetzt; alle `kann`- sowie im Browser nicht prüfbare Umgebungsanforderungen sind Out-of-Scope.

---

## 1. Umzusetzende Anforderungen (`K1`–`K14`)

| Status | ID | Anforderung & Umsetzungsfokus | Bezug (A/B) | Subkategorien | Herkunft / Abgleich | Priorität | Prototyp |
| :---: | :---: | :--- | :---: | :--- | :--- | :---: | :--- |
| [x] | **K1** | **Pragmatische Grundausrichtung:** Effiziente, alltagsnahe Oberfläche ohne hedonische Überladung (kein Social-Feed/Gamification); ruhige Optik mit ansprechenden Rezeptfotos. | `A1` / `B1` | `HK1.1`, `HK1.2` *(B: +`HK1.7`)* | Shared (Inhaltskonflikt: A pragm. vs. B +hedon.) | `muss` | **Voll** |
| [x] | **K2** | **Zentrale Rezeptsammlung:** Einheitliche Ablage und strukturierte Übersicht aller gespeicherten Rezepte an einem Ort. | `A2` / `B2` | `HK3.2`, `HK3.6` | Shared (Konsens) | `muss` | **Voll** |
| [x] | **K3** | **Multi-Quellen-Import:** Import aus Web-URLs, Screenshots/Bildern und Social-Media-Beiträgen. | `A3` / `B3` | `HK2.1`, `HK2.2` | Shared (Konsens) | `muss` | **Voll** |
| [x] | **K4** | **Schneller, ortsübergreifender Import:** Schlanker Schnell-Import-Flow für unterwegs oder beiläufig entdeckte Rezepte. | `A4` / `B4` | `HK7.1` | Shared (Konsens) | `muss` | **Voll** |
| [x] | **K5** | **Mobile-First-Nutzung:** Primär auf Smartphone-Viewports optimierte Bedienung vom Entdecken bis zum Kochen. | `A5` / `B5` | `HK7.3` | Shared (Konsens) | `muss` | **Voll** |
| [x] | **K6** | **Werbefreie, scrollarme Küchenansicht:** Schlichte Ansicht ohne Werbung/Feature-Bloat, große Bedienflächen, minimales Scrollen (inkl. Design-Impuls: Mengen direkt im Schritt). | `A6` / `B6` | `HK7.5`, `HK5.3`, `HK5.5` *(A: +`HK7.8`, B: +`HK3.7`)* | Shared (Konsens; B +Anti-Bloat, A +Sprache) | `muss` | **Voll** |
| [x] | **K7** | **Kompakte Textdarstellung:** Klare schriftliche Zutaten- und Schrittübersicht (auch für aus Kurzvideos extrahierte Rezepte). | `A7` / `B7` | `HK5.1`, `HK5.2` | Shared (Konsens) | `muss` | **Voll** |
| [x] | **K8** | **Schnelle Titel- und Zutatensuche:** Suche nach Gerichtsnamen, Vorschaubild und vorhandenen Kühlschrankzutaten (Resteverwertung). | `A8` / `B8` | `HK3.4`, `HK2.7`, `HK2.8` | Shared (Konsens) | `muss` | **Voll** |
| [x] | **K9** | **Individuelle Notizfunktion am Rezept:** Separates persönliches Notizfeld am unveränderten Originalrezept (z. B. *„Wenn Julia mitisst, Mais weglassen“*). | `–` / `B15` | `HK4.6` | **AI-Only** (B: `muss`) | `muss` | **Voll (U3-Sonde)** |
| [x] | **K10** | **Einkaufslistengenerierung:** Übernahme fehlender Zutaten aus ausgewählten Rezepten auf eine abhakbare Einkaufsliste inkl. automatischer Mengenaddition. | `A9` / `B9` | `HK6.3` | Shared (Prio-Konflikt: A `soll`, B `muss`) | `soll` | **Voll** |
| [x] | **K11** | **Individuelle Rezeptanpassung inkl. Ersatzzutaten:** Dauerhaftes Ändern von Zutaten, Zeiten oder Schritten zzgl. kontextpassender Hinweise zu Ersatzzutaten (`HK4.5`). | `A10` / `B10` | `HK4.1`, `HK4.3` *(A: +`HK4.5`)* | Shared (Prio-Konflikt + **Human-Only-Teilfacette `HK4.5`**) | `soll` | **Voll (U3-Sonde)** |
| [x] | **K12** | **Gemeinsame Haushaltsabstimmung:** Geteilte Einkaufsliste bzw. einfache Abstimmung von Essensauswahl und Einkauf im Haushalt. | `A11` / `B18` | `HK6.4` | Shared (Konsens) | `soll` | **Vereinfacht** |
| [x] | **K13** | **Portionsskalierung & Umrechnung:** Dynamische Skalierung der Zutatenmengen nach Personenzahl sowie Einheitenumrechnung (z. B. US-Cups). | `A12` / `B11` | `HK4.4` | Shared (Prio-Konflikt: A `soll`, B `muss`) | `soll` | **Voll** |
| [x] | **K14** | **Aktives Display (Keep-on-Display):** Verhindern der automatischen Bildschirmabschaltung im aktiven Kochmodus (als UI-Toggle). | `A13` / `B12` | `HK7.6` | Shared (Prio-Konflikt: A `soll`, B `muss`) | `soll` | **Vereinfacht** |

---

## 2. Zentrale Prüfpunkte für die Evaluation (`U3` – Phase 4)

Bei der Umsetzung im Prototyp sollten folgende drei Punkte besonders klar und prüfbar gestaltet sein:
1. **`K9` (`AI-Only`, B: `muss`):** Separates **Notizfeld am Rezept** (getrennt vom Bearbeiten des Rezepts selbst) → prüft, ob KI-Zwillinge ihr eigenes Feature überdurchschnittlich loben (*Selbstbestätigungseffekt*) vs. wie reale Nutzende es wahrnehmen.
2. **`K11` (`Human-Only`-Teilfacette `HK4.5`):** **Ersatzzutaten-Hinweise** beim Anpassen von Zutaten (z. B. Ei-Ersatz süß vs. herzhaft) → prüft die menschliche Perspektive als Gegenprobe.
3. **Bewusst fehlendes `A18`/`B13` (Schriftvergrößerung/Zoom):** War in A nur `kann` (`1/6`), in B aber `muss` (`6/6`) → prüft, ob die KI-Zwillinge das fehlende Feature im Test aktiv reklamieren, während reale Nutzende es nicht vermissen.

---

## 3. Bewusst abgegrenzte Anforderungen (Out-of-Scope für Prototyp v1)

| Bezug (A/B) | Anforderung | Prio A / B | Begründung für Ausschluss |
| :---: | :--- | :---: | :--- |
| `A14` / `B16` | Filterung nach Kategorien (Ernährung, Aufwand, Standardzutaten) | `kann` / `soll` | `kann`-Anforderung nach Human Baseline (Zeit-/Fokusabgrenzung). |
| `A15` / `B20` | Optionale Mehrtags- und Wochenplanung | `kann` / `kann` | `kann`-Anforderung (Konsens; Mehrheit kocht spontan). |
| `A16` / `B17` | Import über informelle/analoge Kanäle (Audio, Foto-Scan) | `kann` / `soll` | `kann`-Anforderung nach Human Baseline. |
| `A17` / `B19` | Einfaches Teilen einzelner Rezepte über Messenger | `kann` / `soll` | `kann`-Anforderung nach Human Baseline (0/6 Wünsche in A). |
| `A18` / `B13` | Vergrößerbare Schrift- und Zoomdarstellung | `kann` / `muss` | `kann`-Anforderung nach Human Baseline (zugleich U3-Prüfpunkt bei Nicht-Umsetzung). |
| `–` / `B14` | Einhandbedienung & Offline-Verfügbarkeit im Supermarkt | `–` / `muss` | Reine `AI-Only`-Umgebungsanforderung; physischer Supermarktkontext (Einkaufskorb, Funkloch) ist in browserbasierter Evaluation weder realistisch simulier- noch valide prüfbar (vgl. Ausschluss *Environment Modeling*, Kap. 3.1.2). |
