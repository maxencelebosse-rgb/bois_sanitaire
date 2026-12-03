#!/usr/bin/env python3
"""Test de fumée / non-régression (Playwright + Chromium, sans réseau).

  python tests/smoke.py                       teste index.html et dist/bois_sanitaire.html
  python tests/smoke.py --reference V59.html  compare en plus le rendu à un fichier de référence

Vérifie : absence d'erreur console, ouverture des 7 onglets, effectifs des données,
rendu du graphe (réseau + chronologie) et, si fourni, identité du texte rendu avec la référence.
Le CDN d3 éventuel d'une référence est servi depuis vendor/d3.min.js (aucun accès réseau).
"""
import argparse, functools, http.server, json, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
VIEWS = ['intro', 'diag', 'sub', 'graph', 'search', 'ref', 'method']


def parse_expect(value):
    """Accepte 115/91/79, 115:91:79 ou 115,91,79."""
    if not value:
        return (115, 91, 79)
    parts = [p for p in value.replace(':', '/').replace(',', '/').split('/') if p]
    if len(parts) != 3:
        raise argparse.ArgumentTypeError('--expect attend: entités/barres/jalons, par exemple 115/91/79')
    try:
        expected = tuple(int(p) for p in parts)
    except ValueError:
        raise argparse.ArgumentTypeError('--expect doit contenir trois entiers')
    return expected


def validate_data(expect):
    d = json.loads((ROOT / 'data' / 'data.json').read_text(encoding='utf-8'))
    graph = json.loads((ROOT / 'data' / 'graph.json').read_text(encoding='utf-8'))
    errors = []

    entities = d.get('entities') or []
    bars = [b for rows in d.get('chap', {}).values() for row in rows for b in (row.get('bars') or [])]
    milestones = [m for rows in d.get('chap', {}).values() for row in rows for m in (row.get('milestones') or [])]
    actual = (len(entities), len(bars), len(milestones))
    if actual != expect:
        errors.append('effectifs inattendus: attendu %d/%d/%d, obtenu %d/%d/%d' % (
            expect[0], expect[1], expect[2], actual[0], actual[1], actual[2]))

    entity_by_id = {e.get('id'): e for e in entities if e.get('id')}
    for eid, entity in entity_by_id.items():
        for relation in entity.get('relations') or []:
            if relation not in entity_by_id:
                errors.append('relation inexistante dans D.entities: %s -> %s' % (eid, relation))

    graph_nodes = graph.get('nodes') or []
    node_by_id = {n.get('id'): n for n in graph_nodes if n.get('id')}
    if len(node_by_id) != len(graph_nodes):
        errors.append('Données graph: identifiants de nœud dupliqués')

    for row in [r for rows in d.get('chap', {}).values() for r in rows]:
        eid = row.get('entity')
        if not eid:
            if row.get('status') == 'À INSTRUIRE':
                if row.get('bars') or row.get('milestones'):
                    errors.append('squelette à instruire contenant une barre ou un jalon: %s' % row.get('label'))
            continue
        if eid not in node_by_id:
            errors.append('entité de chapitre absente de DATA.nodes: %s' % eid)
            continue
        node = node_by_id[eid]
        source_periods = [(b.get('s'), b.get('e')) for b in (row.get('bars') or [])]
        graph_periods = [(p.get('s'), p.get('e')) for p in (node.get('periods') or [])]
        if sorted(source_periods) != sorted(graph_periods):
            errors.append('périodes incohérentes entre D.chap et DATA.nodes: %s' % eid)
        source_milestones = [m.get('year') for m in (row.get('milestones') or [])]
        graph_milestones = [m.get('y') for m in (node.get('milestones') or [])]
        if sorted(source_milestones) != sorted(graph_milestones):
            errors.append('jalons incohérents entre D.chap et DATA.nodes: %s' % eid)

    for link in graph.get('links') or []:
        if not isinstance(link, (list, tuple)) or len(link) != 2:
            errors.append('relation graph invalide: %r' % (link,))
            continue
        source, target = link
        if source not in node_by_id:
            errors.append('relation graph avec source inexistante: %s' % source)
        if target not in node_by_id:
            errors.append('relation graph avec cible inexistante: %s' % target)

    required_skeletons = {
        'Résines phénol-formaldéhyde', 'MUF/MUPF', 'Isocyanates (pMDI)',
        'Colles vinyliques', 'Autres liants'
    }
    b1_labels = {r.get('label') for r in d.get('chap', {}).get('B1', [])}
    missing_skeletons = sorted(required_skeletons - b1_labels)
    for label in missing_skeletons:
        errors.append('squelette B1 manquant: %s' % label)
    if d.get('chap', {}).get('B3') != []:
        errors.append('chapitre B3 alternatif attendu vide')

    if d.get('produits_formules'):
        for product in d.get('produits_formules') or []:
            if product.get('type') != 'produit_formulé':
                errors.append('produit formulé sans type produit_formulé: %r' % product)
            for composition in product.get('composition') or []:
                eid = composition.get('entity_id')
                if eid not in entity_by_id:
                    errors.append('produit formulé avec composition inexistante: %s' % eid)

    if d.get('marqueurs'):
        for marker in d.get('marqueurs') or []:
            for eid in marker.get('candidates') or []:
                if eid not in entity_by_id:
                    errors.append('marqueur avec candidat inexistant: %s -> %s' % (marker.get('marqueur'), eid))

    for eid, entity in entity_by_id.items():
        danger = entity.get('danger')
        exposure = entity.get('exposition')
        if not isinstance(danger, dict):
            errors.append('danger invalide pour entité: %s' % eid)
        if not isinstance(exposure, dict):
            errors.append('exposition invalide pour entité: %s' % eid)

    print('DONNÉES D/graph: entités/barres/jalons %d/%d/%d (attendu %d/%d/%d); nœuds=%d, relations=%d' % (
        actual[0], actual[1], actual[2], expect[0], expect[1], expect[2],
        len(graph_nodes), len(graph.get('links') or [])))
    for error in errors:
        print('  COHÉRENCE ERREUR:', error)
    return errors


def inspect(browser, path):
    ctx = browser.new_context()
    d3 = (ROOT / 'vendor' / 'd3.min.js').read_bytes()
    ctx.route('https://cdnjs.cloudflare.com/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=d3))
    errors = []
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append('pageerror: %s' % e))
    page.on('console', lambda m: errors.append('console.%s: %s' % (m.type, m.text)) if m.type == 'error' else None)
    page.on('requestfailed', lambda r: errors.append('requestfailed: %s' % r.url[:120]))
    page.goto(path if str(path).startswith('http') else Path(path).resolve().as_uri())
    out = {'views': {}, 'errors': errors}
    out['counts'] = page.evaluate("({entities:D.entities.length,units:D.units.length,"
                                  "bars:Object.values(D.chap).flat().reduce((n,r)=>n+(r.bars||[]).length,0),"
                                  "milestones:Object.values(D.chap).flat().reduce((n,r)=>n+(r.milestones||[]).length,0)})")
    for v in VIEWS:
        page.click('nav.tabs button[data-view="%s"]' % v)
        page.wait_for_timeout(300 if v != 'graph' else 1500)
        out['views'][v] = page.evaluate("document.getElementById('v-%s').innerText" % v)
    frame = next((f for f in page.frames if f != page.main_frame), None)
    if frame is not None:
        out['graph'] = {'circles': frame.evaluate("document.querySelectorAll('#net circle').length"),
                        'side': frame.evaluate("document.getElementById('side').innerText"),
                        'fallback': frame.evaluate("document.getElementById('stage').textContent.includes('n’a pas pu être chargée')")}
        frame.evaluate("document.getElementById('bTl').click()"); page.wait_for_timeout(700)
        out['graph']['timeline_nodes'] = frame.evaluate("document.querySelectorAll('#tl *').length")
    ctx.close()
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--reference')
    ap.add_argument('--expect', default='115/91/79', help='effectifs entités/barres/jalons')
    ap.add_argument('targets', nargs='*', default=['index.html', 'dist/bois_sanitaire.html'])
    ap.add_argument('--http', action='store_true', help='teste aussi index.html servi en HTTP local (sandbox intact)')
    a = ap.parse_args()
    try:
        expect = parse_expect(a.expect)
    except argparse.ArgumentTypeError as exc:
        ap.error(str(exc))
    data_errors = validate_data(expect)
    ok = not data_errors
    if a.http:
        class Q(http.server.SimpleHTTPRequestHandler):
            def log_message(self, *x, **k): pass
        h = functools.partial(Q, directory=str(ROOT))
        srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), h)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        a.targets.append('http://127.0.0.1:%d/index.html' % srv.server_address[1])
    with sync_playwright() as p:
        b = p.chromium.launch()
        ref = inspect(b, a.reference) if a.reference else None
        if ref:
            print('RÉFÉRENCE', a.reference, ref['counts'], 'graphe:', {k: v for k, v in ref.get('graph', {}).items() if k != 'side'}, 'erreurs:', len(ref['errors']))
        for t in a.targets:
            r = inspect(b, t if t.startswith('http') else ROOT / t)
            line = {'counts': r['counts'], 'graphe': {k: v for k, v in r.get('graph', {}).items() if k != 'side'}, 'erreurs': r['errors']}
            print('CIBLE', t, json.dumps(line, ensure_ascii=False))
            if r['errors'] or r.get('graph', {}).get('fallback') or not r.get('graph', {}).get('circles'):
                ok = False
            if ref:
                for v in VIEWS:
                    same = ref['views'][v] == r['views'][v]
                    print('  onglet %-7s texte identique à la référence : %s' % (v, same))
                    ok &= same
                same = ref['counts'] == r['counts']; print('  effectifs identiques :', same); ok &= same
                g1, g2 = ref.get('graph', {}), r.get('graph', {})
                for key in ('circles', 'timeline_nodes', 'side'):
                    same = g1.get(key) == g2.get(key); print('  graphe %-15s identique : %s' % (key, same)); ok &= same
        b.close()
    print('RÉSULTAT :', 'OK' if ok else 'ÉCHEC')
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
