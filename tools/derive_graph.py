#!/usr/bin/env python3
"""Compare data/graph.json with a graph derivable from data/data.json.

The script never invents dates or contents. If the derived JSON is not strictly
identical to graph.json, it writes tools/derive_graph_diff.md and exits 1.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / 'data' / 'data.json'
CURRENT = ROOT / 'data' / 'graph.json'
REPORT = ROOT / 'tools' / 'derive_graph_diff.md'


def read_json(path):
    return json.loads(path.read_text(encoding='utf-8'))


def compact(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(',', ':'), sort_keys=False)


def derive(data):
    entities = {e['id']: e for e in data['entities']}
    nodes = []

    # Chapitre rows are sufficient to derive substance nodes and their periods/jalons.
    for rows in data['chap'].values():
        for row in rows:
            eid = row.get('entity')
            if not eid:
                continue
            entity = entities[eid]
            block = data['plan'].get(eid)
            category = entity.get('category')
            periods = []
            for bar in row.get('bars', []):
                periods.append({
                    's': bar['s'],
                    'e': bar['e'],
                    'prov': bool(bar.get('color') == '#EEF0F2'),
                    'tip': bar.get('tooltip') or ''
                })
            milestones = []
            for milestone in row.get('milestones', []):
                milestones.append({
                    'y': milestone['year'],
                    'tip': milestone.get('tooltip') or ''
                })
            nodes.append({
                'id': eid,
                'kind': 'sub',
                'family': category,
                'famLabel': category,
                'block': block,
                'periods': periods,
                'milestones': milestones,
                'products': row.get('products') or '',
                'modes': [],
                'usages': [],
                'ref': None,
                'last': max((p['e'] for p in periods), default=max((m['y'] for m in milestones), default=None)),
                'future': False,
                'label': row.get('label') or entity.get('label'),
                'category': category,
                'level': entity.get('level'),
                'score': entity.get('score'),
                'na': entity.get('na')
            })

    # Synthetic classes are identifiable only as entities absent from chap rows.
    chapter_ids = {n['id'] for n in nodes}
    synthetic_ids = [eid for eid, entity in entities.items()
                     if eid not in chapter_ids and entity.get('relations')]
    for eid in synthetic_ids:
        entity = entities[eid]
        block = data['plan'].get(eid)
        category = entity.get('category')
        nodes.append({
            'id': eid,
            'kind': 'classe',
            'family': category,
            'famLabel': category,
            'block': block,
            'periods': [],
            'milestones': [],
            'products': '',
            'modes': [],
            'usages': [],
            'ref': None,
            'last': None,
            'future': False,
            'label': entity.get('label'),
            'category': category,
            'level': entity.get('level'),
            'score': entity.get('score'),
            'na': entity.get('na')
        })

    node_ids = {n['id'] for n in nodes}
    links = []
    for eid, entity in entities.items():
        if eid not in node_ids:
            continue
        for relation in entity.get('relations') or []:
            if relation in node_ids:
                pair = [eid, relation]
                if pair not in links:
                    links.append(pair)

    return {
        'nodes': nodes,
        'links': links,
        'groups': data['groups'],
        'meta': data['meta']
    }


def diff_paths(expected, actual, path='$'):
    diffs = []
    if type(expected) is not type(actual):
        diffs.append((path, 'types', expected, actual)); return diffs
    if isinstance(expected, dict):
        for key in sorted(set(expected) | set(actual)):
            child = f'{path}.{key}'
            if key not in expected:
                diffs.append((child, 'only in graph.json', None, actual[key]))
            elif key not in actual:
                diffs.append((child, 'missing in graph.json', expected[key], None))
            else:
                diffs.extend(diff_paths(expected[key], actual[key], child))
    elif isinstance(expected, list):
        if len(expected) != len(actual):
            diffs.append((path, 'length', len(expected), len(actual)))
        for i in range(min(len(expected), len(actual))):
            diffs.extend(diff_paths(expected[i], actual[i], f'{path}[{i}]'))
    elif expected != actual:
        diffs.append((path, 'value', expected, actual))
    return diffs


def main():
    data = read_json(SOURCE)
    current = read_json(CURRENT)
    derived = derive(data)

    if derived == current:
        print('graph.json strictement identique à la dérivation data/data.json')
        return 0

    diffs = diff_paths(derived, current)
    lines = ['# Écarts de dérivation graph.json', '',
             'Le script n’a écrit aucune donnée. Les écarts ci-dessous doivent être résolus avant remplacement de `data/graph.json`.', '',
             f'- Écarts champ par champ : {len(diffs)}', '']
    for path, kind, left, right in diffs[:500]:
        lines.append(f"- `{path}` — {kind}: dérivé=`{compact(left) if left is not None else 'null'}`; actuel=`{compact(right) if right is not None else 'null'}`")
    REPORT.write_text('\n'.join(lines) + '\n', encoding='utf-8')
    print(f'graph.json diverge: {len(diffs)} écarts; rapport écrit dans {REPORT.relative_to(ROOT)}')
    return 1


if __name__ == '__main__':
    sys.exit(main())
