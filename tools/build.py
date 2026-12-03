#!/usr/bin/env python3
"""Outils de build du projet « Bois — traitements et adjuvants ».

Source de vérité : data/data.json (fiches, unités, zones d'ombre) et data/graph.json
(jeu de données dérivé pour la cartographie/frise).

  python tools/build.py data     régénère js/data.js et graph/graph-data.js depuis les JSON
  python tools/build.py bundle   produit dist/bois_sanitaire.html (fichier unique, hors ligne)
  python tools/build.py all      les deux
  python tools/build.py graph    vérifie que data/graph.json dérive strictement de data/data.json

Aucune donnée n'est modifiée : ces commandes ne font que reformater / assembler.
"""
import json, re, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GRAPH_CSP_BUNDLE = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:"


def read(p):
    return (ROOT / p).read_text(encoding='utf-8')


def write(p, t):
    path = ROOT / p
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(t, encoding='utf-8', newline='\n')


def compact(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(',', ':'))


def inline_safe(text):
    """Empêche un '</script' ou '<!--' dans le contenu de casser un bloc <script> inline."""
    return text.replace('</', '<\\/').replace('<!--', '<\\!--')


def build_data():
    D = json.loads(read('data/data.json'))
    G = json.loads(read('data/graph.json'))
    write('js/data.js', '/* GÉNÉRÉ par tools/build.py depuis data/data.json — ne pas éditer à la main */\nconst D = ' + compact(D) + ';\n')
    write('graph/graph-data.js', '/* GÉNÉRÉ par tools/build.py depuis data/graph.json — ne pas éditer à la main */\nconst DATA = ' + compact(G) + ';\n')
    print('js/data.js et graph/graph-data.js régénérés')


def build_graph():
    # --- document du graphe (srcdoc) : tout est inline, comme dans V59, d3 inclus (hors ligne)
    g = read('graph/graph.html')
    g = re.sub(r'content="default-src[^"]*"', 'content="' + GRAPH_CSP_BUNDLE + '"', g, count=1)
    g = g.replace('<link rel="stylesheet" href="graph.css">', '<style>\n' + read('graph/graph.css') + '</style>')
    for src in ('../vendor/d3.min.js', 'graph-data.js', 'graph.js'):
        base = 'graph/' + src if not src.startswith('..') else 'vendor/d3.min.js'
        g = g.replace('<script src="%s"></script>' % src, '<script>\n' + inline_safe(read(base)) + '\n</script>')
    # inline des tokens CSS
    assert '<script src=' not in g and '<link ' not in g, 'ressource externe restante dans le graphe'
    srcdoc = json.dumps(g, ensure_ascii=False).replace('<', '\\u003c').replace('\u2028', '\\u2028').replace('\u2029', '\\u2029')
    # --- page principale
    app = read('js/app.js')
    m = re.search(r"function loadGraph\(\)\{.*?graphFrame\.src='graph/graph\.html';\}", app, flags=re.S)
    old = m.group(0) if m else ''
    assert old in app, 'loadGraph introuvable dans js/app.js'
    app = app.replace(old, "function loadGraph(){if(!graphFrame.hasAttribute('srcdoc'))graphFrame.srcdoc=" + srcdoc + ";}")
    h = read('index.html')
    h = h.replace('<script src="js/data.js"></script>', '<script>\n' + inline_safe(read('js/data.js')) + '</script>')
    h = h.replace('<script src="js/app.js"></script>', '<script>\n' + inline_safe(app) + '</script>')
    h = h.replace('<link rel="stylesheet" href="css/tokens.css">', '<style>\n' + read('css/tokens.css') + '</style>')
    h = h.replace('<link rel="stylesheet" href="css/main.css">', '<style>\n' + read('css/main.css') + '</style>')
    assert '<script src=' not in h and '<link ' not in h
    write('dist/bois_sanitaire.html', h)
    print('dist/bois_sanitaire.html écrit (%d octets)' % len(h.encode('utf-8')))


def build_bundle():
    build_data()
    # --- document du graphe (srcdoc) : tout est inline, comme dans V59, d3 inclus (hors ligne)
    g = read('graph/graph.html')
    g = re.sub(r'content="default-src[^"]*"', 'content="' + GRAPH_CSP_BUNDLE + '"', g, count=1)
    g = g.replace('<link rel="stylesheet" href="graph.css">', '<style>\n' + read('graph/graph.css') + '</style>')
    for src in ('../vendor/d3.min.js', 'graph-data.js', 'graph.js'):
        base = 'graph/' + src if not src.startswith('..') else 'vendor/d3.min.js'
        g = g.replace('<script src="%s"></script>' % src, '<script>\n' + inline_safe(read(base)) + '\n</script>')
    g = g.replace('<link rel="stylesheet" href="../css/tokens.css">', '<style>\n' + read('css/tokens.css') + '</style>')
    assert '<script src=' not in g and '<link ' not in g, 'ressource externe restante dans le graphe'
    srcdoc = json.dumps(g, ensure_ascii=False).replace('<', '\\u003c').replace('\u2028', '\\u2028').replace('\u2029', '\\u2029')
    # --- page principale
    app = read('js/app.js')
    m = re.search(r"function loadGraph\(\)\{.*?graphFrame\.src='graph/graph\.html';\}", app, flags=re.S)
    old = m.group(0) if m else ''
    assert old in app, 'loadGraph introuvable dans js/app.js'
    app = app.replace(old, "function loadGraph(){if(!graphFrame.hasAttribute('srcdoc'))graphFrame.srcdoc=" + srcdoc + ";}")
    h = read('index.html')
    h = h.replace('<script src="js/data.js"></script>', '<script>\n' + inline_safe(read('js/data.js')) + '</script>')
    h = h.replace('<script src="js/app.js"></script>', '<script>\n' + inline_safe(app) + '</script>')
    h = h.replace('<link rel="stylesheet" href="css/tokens.css">', '<style>\n' + read('css/tokens.css') + '</style>')
    h = h.replace('<link rel="stylesheet" href="css/main.css">', '<style>\n' + read('css/main.css') + '</style>')
    assert '<script src=' not in h and '<link ' not in h
    write('dist/bois_sanitaire.html', h)
    print('dist/bois_sanitaire.html écrit (%d octets)' % len(h.encode('utf-8')))


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    if cmd == 'data':
        build_data()
    elif cmd == 'graph':
        sys.exit(subprocess.run([sys.executable, str(ROOT / 'tools' / 'derive_graph.py')], cwd=ROOT).returncode)
    elif cmd in ('bundle', 'all'):
        build_bundle()
    else:
        print(__doc__)
        sys.exit(1)
