#!/usr/bin/env python3
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / 'data' / 'data.json'
GRAPH = ROOT / 'data' / 'graph.json'


def main():
    data = json.loads(DATA.read_text(encoding='utf-8'))
    for entity in data.get('entities') or []:
        entity.setdefault('aliases', [])
        entity.setdefault('status', None)
    DATA.write_text(json.dumps(data, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')

    graph = json.loads(GRAPH.read_text(encoding='utf-8'))
    graph.setdefault('meta', {})
    GRAPH.write_text(json.dumps(graph, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print('aliases=[] et status=null ajoutés aux 115 entités')


if __name__ == '__main__':
    main()
