#!/usr/bin/env python3
"""Rapport en lecture seule de complétude des entités.

Produit tools/out/completeness.csv et affiche un résumé dans la console.
Ne modifie ni ne déduit aucune donnée.
"""
import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / 'data' / 'data.json'
OUT_DIR = ROOT / 'tools' / 'out'
CSV_PATH = OUT_DIR / 'completeness.csv'


def is_empty(value):
    if value is None:
        return True
    if isinstance(value, str):
        return not value.strip()
    if isinstance(value, (list, dict, tuple)):
        return len(value) == 0
    return False


def main():
    data = json.loads(SOURCE.read_text(encoding='utf-8'))
    entities = data.get('entities') or []
    entity_ids = {e.get('id') for e in entities if e.get('id')}
    unit_ids = {u.get('id') for u in (data.get('units') or []) if u.get('id')}

    chapter_rows = {}
    for rows in (data.get('chap') or {}).values():
        for row in rows:
            eid = row.get('entity')
            if eid:
                chapter_rows.setdefault(eid, []).append(row)

    field_names = [
        'id', 'label', 'category', 'level', 'empty_fields', 'missing_sources',
        'orphan_unit_ids', 'invalid_relations', 'empty_href_links'
    ]
    report = []

    for entity in entities:
        eid = entity.get('id') or ''
        empty_fields = [
            key for key, value in entity.items()
            if key not in ('na', 'score', 'proof_reason', 'contexte_fourni')
            and is_empty(value)
        ]
        if is_empty(entity.get('level')):
            empty_fields.append('level')

        sources = entity.get('sources') or []
        missing_sources = 'yes' if not sources or all(is_empty(s.get('url') if isinstance(s, dict) else s) for s in sources) else 'no'

        orphan_unit_ids = sorted(set(entity.get('unit_ids') or []) - unit_ids)

        invalid_relations = sorted(set(entity.get('relations') or []) - entity_ids)

        empty_links = []
        for row in chapter_rows.get(eid, []):
            for key in ('link',):
                if key in row and is_empty(row[key]):
                    empty_links.append('chap.%s.link' % eid)
            for bar in row.get('bars') or []:
                if is_empty(bar.get('link')):
                    empty_links.append('chap.%s.bar.link' % eid)
            for milestone in row.get('milestones') or []:
                if is_empty(milestone.get('link')):
                    empty_links.append('chap.%s.milestone.link' % eid)
            for product in row.get('product_items') or []:
                if is_empty(product.get('link')):
                    empty_links.append('chap.%s.product.link' % eid)
                for anchor in product.get('anchors') or []:
                    if is_empty(anchor.get('href')):
                        empty_links.append('chap.%s.product_anchor.href' % eid)
            for anchor in row.get('label_anchors') or []:
                if is_empty(anchor.get('href')):
                    empty_links.append('chap.%s.label_anchor.href' % eid)

        report.append({
            'id': eid,
            'label': entity.get('label') or '',
            'category': entity.get('category') or '',
            'level': entity.get('level') or '',
            'empty_fields': '; '.join(sorted(set(empty_fields))),
            'missing_sources': missing_sources,
            'orphan_unit_ids': '; '.join(orphan_unit_ids),
            'invalid_relations': '; '.join(invalid_relations),
            'empty_href_links': '; '.join(sorted(set(empty_links)))
        })

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    with CSV_PATH.open('w', encoding='utf-8', newline='') as fh:
        writer = csv.DictWriter(fh, fieldnames=field_names)
        writer.writeheader()
        writer.writerows(report)

    skeleton_rows = []
    for chapter, rows in (data.get('chap') or {}).items():
        for row in rows:
            if row.get('status') == 'À INSTRUIRE':
                skeleton_rows.append({'chapter':chapter,'label':row.get('label') or '','status':row.get('status'),'bars':len(row.get('bars') or []),'milestones':len(row.get('milestones') or [])})
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    skeleton_csv = OUT_DIR / 'skeletons.csv'
    with skeleton_csv.open('w', encoding='utf-8', newline='') as fh:
        writer = csv.DictWriter(fh, fieldnames=['chapter','label','status','bars','milestones'])
        writer.writeheader()
        writer.writerows(skeleton_rows)

    incomplete = [row for row in report if row['empty_fields'] or row['missing_sources'] == 'yes'
                  or row['orphan_unit_ids'] or row['invalid_relations'] or row['empty_href_links']]
    print('Squelettes: %d lignes À INSTRUIRE; CSV tools/out/skeletons.csv' % len(skeleton_rows))
    print('Rapport de complétude: %d entités, %d lignes incomplètes' % (len(report), len(incomplete)))
    print('CSV: %s' % CSV_PATH.relative_to(ROOT))
    for row in incomplete:
        details = []
        if row['empty_fields']: details.append('champs vides=' + row['empty_fields'])
        if row['missing_sources'] == 'yes': details.append('sources manquantes')
        if row['orphan_unit_ids']: details.append('unit_ids orphelins=' + row['orphan_unit_ids'])
        if row['invalid_relations']: details.append('relations invalides=' + row['invalid_relations'])
        if row['empty_href_links']: details.append('liens vides=' + row['empty_href_links'])
        print('  %s | %s' % (row['id'], '; '.join(details)))


if __name__ == '__main__':
    main()
