#!/usr/bin/env python3
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / 'data' / 'data.json'


def main():
    data = json.loads(DATA.read_text(encoding='utf-8'))

    data.setdefault('produits_formules', [])
    data.setdefault('marqueurs', [])
    data.setdefault('marqueurs_exemple', {
        'disabled': True,
        'label': 'EXEMPLE FICTIF – À SUPPRIMER',
        'marqueur': '',
        'nature': '',
        'method': '',
        'candidates': [],
        'source': ''
    })

    for entity in data.get('entities') or []:
        entity.setdefault('danger', {'classification': None, 'source': None})
        entity.setdefault('exposition', {'voies': [], 'milieu': None, 'source': None})

    DATA.write_text(json.dumps(data, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print('produits_formules=[]')
    print('marqueurs=[]')
    print('marqueurs_exemple désactivé')
    print('danger/exposition ajoutés à %d entités' % len(data.get('entities') or []))


if __name__ == '__main__':
    main()
