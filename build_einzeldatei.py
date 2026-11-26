"""
Baut das komplette Spiel in EINE HTML-Datei (zum Verschicken / Offline-Spielen am PC).
Im VS-Code-Terminal im Projektordner:   python tools/build_einzeldatei.py
Ergebnis: dist/Schach_Benny_vs_Maxi.html  -> per Doppelklick im Browser öffnen.
Hinweis: Für das Handy und Online-Partien lieber die Web-App (GitHub Pages) nutzen.
"""
import os, re

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
html = open(os.path.join(root, 'index.html'), encoding='utf-8').read()

def inline_css(m):
    return '<style>\n' + open(os.path.join(root, m.group(1)), encoding='utf-8').read() + '\n</style>'

def inline_js(m):
    path = os.path.join(root, m.group(1))
    if not os.path.exists(path):
        return ''
    return '<script>\n' + open(path, encoding='utf-8').read().replace('</script', '<\\/script') + '\n</script>'

html = re.sub(r'<link rel="stylesheet" href="([^"]+)">', inline_css, html)
html = re.sub(r'<script src="([^"]+)"[^>]*></script>', inline_js, html)
html = re.sub(r'<link rel="(manifest|icon|apple-touch-icon)"[^>]*>\n?', '', html)
os.makedirs(os.path.join(root, 'dist'), exist_ok=True)
out = os.path.join(root, 'dist', 'Schach_Benny_vs_Maxi.html')
open(out, 'w', encoding='utf-8').write(html)
print(f'Fertig: {out}  ({os.path.getsize(out)/1e6:.2f} MB)')
