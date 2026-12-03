#!/usr/bin/env python3
"""Ajoute les squelettes B1/B3 sans créer de données ni modifier les lignes existantes."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / 'data' / 'data.json'
GRAPH = ROOT / 'data' / 'graph.json'


def skeleton(label, chapter='B1'):
    return {
        'label': label,
        'label_anchors': [],
        'link': '',
        'tooltip': '',
        'product_items': [],
        'bars': [],
        'milestones': [],
        'entity': None,
        'chapter': chapter,
        'page': 'Adjuvants et autres formulations',
        'products': '',
        'status': 'À INSTRUIRE'
    }


def main():
    data = json.loads(DATA.read_text(encoding='utf-8'))
    labels = [
        'Résines phénol-formaldéhyde',
        'MUF/MUPF',
        'Isocyanates (pMDI)',
        'Colles vinyliques',
        'Autres liants'
    ]
    existing = {row.get('label') for row in data['chap'].get('B1', [])}
    for label in labels:
        if label not in existing:
            data['chap']['B1'].append(skeleton(label, 'B1'))

    data['chap']['B3'] = []
    data['chap_names']['B3'] = 'B3 · Bois modifié, conception constructive'
    data['groups']['B3'] = 'B3 · Alternatives non biocides'

    DATA.write_text(json.dumps(data, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')

    graph = json.loads(GRAPH.read_text(encoding='utf-8'))
    graph['groups']['B3'] = data['groups']['B3']
    GRAPH.write_text(json.dumps(graph, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')

    print('B1: 5 lignes À INSTRUIRE ajoutées si absentes')
    print('B3: chapitre alternatif créé et vide')


if __name__ == '__main__':
    main()
