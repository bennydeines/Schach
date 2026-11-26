"""
Stockfish in das Schachspiel einbetten (optional, für Großmeister-Niveau).

1. Von https://github.com/nmrugg/stockfish.js/releases die Dateien
      stockfish-XX-lite-single.js   und   stockfish-XX-lite-single.wasm
   herunterladen (XX = Versionsnummer).
2. Beide in den Ordner  engine/  legen.
3. Im VS-Code-Terminal (im Projektordner):   python tools/stockfish_einbetten.py
4. Es entsteht engine/stockfish_embedded.js -> Spiel neu laden (Web-App: neu hochladen).
   Oben rechts sollte dann "Engine: Stockfish ..." stehen. Sonst läuft weiter die Benny-Engine.

Lizenz: Stockfish ist GPL-3.0 – Lizenzdatei aus dem Release mit in den engine-Ordner legen.
"""
import base64, glob, json, os, re, sys

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
eng = os.path.join(root, 'engine')
js_files = [f for f in glob.glob(os.path.join(eng, 'stockfish*.js')) if not f.endswith('stockfish_embedded.js')]
js_files.sort(key=lambda f: (0 if 'lite-single' in f else 1 if 'single' in f else 2, f))
if not js_files:
    sys.exit('Keine stockfish*.js im Ordner engine/ gefunden. Siehe Anleitung oben in dieser Datei.')
js_path = js_files[0]
wasm_path = js_path[:-3] + '.wasm'
if not os.path.exists(wasm_path):
    sys.exit(f'Passende .wasm-Datei fehlt: {os.path.basename(wasm_path)}')
if os.path.getsize(wasm_path) > 20e6:
    print('Warnung: große Version erkannt. Empfohlen ist "lite-single" (~2 MB) – vor allem fürs Handy.')
js = open(js_path, encoding='utf-8').read()
wasm_b64 = base64.b64encode(open(wasm_path, 'rb').read()).decode('ascii')
m = re.search(r'stockfish-(\d+)', os.path.basename(js_path))
label = ('Stockfish ' + (m.group(1) if m else '') + (' Lite' if 'lite' in js_path else '')).strip()
out = os.path.join(eng, 'stockfish_embedded.js')
with open(out, 'w', encoding='utf-8') as f:
    f.write('/* Automatisch erzeugt von tools/stockfish_einbetten.py */\n')
    f.write('window.STOCKFISH_EMBED = {\n  label: ' + json.dumps(label) + ',\n  js: ' + json.dumps(js) + ',\n  wasm: "' + wasm_b64 + '"\n};\n')
print(f'Fertig: {out}  ({os.path.getsize(out)/1e6:.1f} MB) – eingebettet: {os.path.basename(js_path)}')
