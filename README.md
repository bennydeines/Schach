# Benny vs. Maxi – Schach (Web-App)

Schach im Browser mit Bots, Legenden, 2 Spielern, **Online-Fernschach per Link** und Analysezentrum.
Es braucht keinen Server und kein Konto. Wenn das Spiel einmal online liegt, läuft es auf PC, Android und iPhone.

---

## 1. Online stellen (einmalig, ca. 10 Minuten, kostenlos) – GitHub Pages
Am besten am **privaten PC** machen, nicht am Firmenrechner.

1. Auf <https://github.com> ein kostenloses Konto anlegen.
2. Oben rechts **+ → New repository**. Als Name z. B. `schach` eingeben, **Public** wählen, dann **Create repository**.
3. Auf der neuen Seite **„uploading an existing file“** anklicken. Den **Inhalt** dieses Ordners hineinziehen, also `index.html`, `sw.js`, `manifest.webmanifest` und die Ordner `css`, `js`, `engine` und `icons`. Danach **Commit changes**.
4. **Settings → Pages**. Unter „Branch“ **main** und **/(root)** wählen und **Save** klicken.
5. Nach 1–2 Minuten ist das Spiel erreichbar unter `https://DEIN-NAME.github.io/schach/`.

Diesen Link schickst du Maxi. Fertig.

### Aufs Handy als App
- **Android (Chrome):** Link öffnen und im Menü auf **„App installieren“** tippen. Alternativ unten im Startbildschirm des Spiels auf **Installieren** tippen.
- **iPhone (Safari):** Link öffnen, dann **Teilen → Zum Home-Bildschirm**.

Danach startet das Spiel wie eine normale App im Vollbild und funktioniert auch offline (außer dem Verschicken von Links).

### Updates
Geänderte Dateien wieder bei GitHub hochladen (gleiche Namen überschreiben). In `sw.js` die Zeile `const CACHE = 'bvm-v2'` hochzählen (`bvm-v3` …). Beim nächsten Öffnen holt sich jedes Gerät die neue Version, spätestens nach einem zweiten Neustart der App.

---

## 2. Online-Fernschach – so funktioniert's
1. **Online → + Neue Online-Partie**: Namen, Farbe und Zeit pro Zug wählen (1 Tag, 3 Tage, 1 Woche oder ohne Limit).
2. Ziehen, dann **✓ Zug senden** antippen und per **WhatsApp** (oder Kopieren/Teilen) verschicken.
3. Maxi tippt auf den Link. Beim ersten Mal fragt das Spiel „Wer bist du?“. Er zieht und schickt zurück.
4. Remis anbieten, Remis annehmen und Aufgeben laufen genauso über den Link.
5. Wer seine Zeit pro Zug überschreitet, verliert. Das prüfen beide Geräte selbst.

**Wichtig zu wissen**
- Der Link **enthält die ganze Partie**. Geht ein Gerät verloren, reicht der letzte Link, um weiterzuspielen.
- Es gibt **keine Push-Benachrichtigung**. Die WhatsApp-Nachricht ist die Benachrichtigung.
- **iPhone:** Links aus WhatsApp öffnen sich in Safari, nicht in der installierten App, denn Apple trennt deren Speicher. Das ist kein Problem: Weil der Link alles enthält, kann man einfach in Safari weiterspielen. In der App geht es auch über **Online → Link einfügen**.
- Nicht schummelsicher: Wer wollte, könnte Links manipulieren oder nebenbei eine Engine fragen. Unter Brüdern sollte das gehen.

---

## 3. Entwickeln (VS Code)
- Am schnellsten: `index.html` doppelklicken. Alles außer den Online-Links und der App-Installation funktioniert so.
- Mit Web-App-Funktionen testen: im VS-Code-Terminal im Projektordner `python -m http.server 8000` eingeben und dann <http://localhost:8000> öffnen.
- Mit `python tools/build_einzeldatei.py` entsteht eine Einzeldatei in `dist/`, die man auch offline am PC per Doppelklick spielen kann.

| Datei | Inhalt |
|---|---|
| `js/core.js` | Schachregeln, Zuggenerator, FEN/SAN (per Perft-Tests geprüft) |
| `js/engine.js` | Benny-Engine (Alpha-Beta, MultiPV, Elo-Abschwächung, Stile) |
| `js/engine-host.js` | Engines im Hintergrund (Web Worker), optional Stockfish |
| `js/openings.js` | Eröffnungsnamen, Buchzüge, Repertoire der Legenden |
| `js/comments.js` | **Bennys Sprüche**, einfach ergänzen |
| `js/board.js` | Brett, Figuren, Touch/Drag & Drop, Pfeile |
| `js/app.js` | Spielmodi, Uhr, Bots, Analyse, Editor, Speicher |
| `js/online.js` | Online-Fernschach per Link |
| `js/pwa.js`, `sw.js`, `manifest.webmanifest` | Web-App (Installieren, Offline) |

## 4. Stockfish (optional, für Großmeister-Niveau)
1. Von <https://github.com/nmrugg/stockfish.js/releases> die Dateien `stockfish-XX-lite-single.js` und `.wasm` holen und in den Ordner `engine/` legen.
2. `python tools/stockfish_einbetten.py` ausführen. Danach den Ordner `engine/` neu hochladen und den Cache in `sw.js` hochzählen.

Stockfish steht unter der GPL-3.0. Lege die Lizenzdatei dazu.

## Gut zu wissen
- Die Elo-Angaben der Bots sind **Schätzungen**.
- Gespeicherte Partien liegen nur im Browser des jeweiligen Geräts.
