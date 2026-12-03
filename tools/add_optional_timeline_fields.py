#!/usr/bin/env python3
import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / 'data' / 'data.json'
GRAPH = ROOT / 'data' / 'graph.json'
CSV = ROOT / 'tools' / 'out' / 'bounds_to_qualify.csv'


def add_fields(obj):
    for rows in obj.get('chap', {}).values():
        for row in rows:
            for bar in row.get('bars') or []:
                bar.setdefault('start_certainty', None)
                bar.setdefault('kind', None)
            for milestone in row.get('milestones') or []:
                milestone.setdefault('kind', None)


def add_graph_fields(graph):
    for node in graph.get('nodes') or []:
        for period in node.get('periods') or []:
            period.setdefault('start_certainty', None)
            period.setdefault('kind', None)
        for milestone in node.get('milestones') or []:
            milestone.setdefault('kind', None)


def write_json(path, obj):
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')


def export_unqualified(data):
    CSV.parent.mkdir(parents=True, exist_ok=True)
    fieldnames = ['entity', 'kind', 'boundary', 'start', 'end_or_year', 'tooltip']
    rows = []
    for chapter, chapter_rows in data.get('chap', {}).items():
        for row in chapter_rows:
            eid = row.get('entity') or ''
            for bar in row.get('bars') or []:
                if not bar.get('kind'):
                    rows.append({
                        'entity': eid,
                        'kind': '',
                        'boundary': 'période',
                        'start': bar.get('s'),
                        'end_or_year': bar.get('e'),
                        'tooltip': bar.get('tooltip') or ''
                    })
            for milestone in row.get('milestones') or []:
                if not milestone.get('kind'):
                    rows.append({
                        'entity': eid,
                        'kind': '',
                        'boundary': 'jalon',
                        'start': milestone.get('year'),
                        'end_or_year': milestone.get('year'),
                        'tooltip': milestone.get('tooltip') or ''
                    })
    with CSV.open('w', encoding='utf-8', newline='') as fh:
        writer = csv.DictWriter(fh, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)
    print('CSV bornes à qualifier: %d lignes -> %s' % (len(rows), CSV.relative_to(ROOT)))


def main():
    data = json.loads(DATA.read_text(encoding='utf-8'))
    graph = json.loads(GRAPH.read_text(encoding='utf-8'))
    add_fields(data)
    add_graph_fields(graph)
    write_json(DATA, data)
    write_json(GRAPH, graph)
    export_unqualified(data)
    print('Champs optionnels ajoutés: start_certainty/kind = null')


if __name__ == '__main__':
    main()
