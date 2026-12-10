"""Merge researched major electives into config/course-research bundles.

Usage: python3 scripts/merge-electives.py research.json [...]
Each file maps programmeId -> {confidence: high|medium|low, entries: [{fromYear, electives: [{prefixes?, codes, exclude?, rule?, source?}], majorRules?, notes?}]}.
majorRules: {levels?: [{level, minUnits}], atLeast?: [{name, codes?, prefixes?, minUnits}], atMost?: [{name, codes?, prefixes?, maxUnits}]}.
Low confidence is skipped. A list applies from its fromYear onwards unless a later entry replaces it.
Run Prettier on config/course-research/*.json afterwards."""
import json, glob, copy, os, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'config', 'course-research') + '/'
files = {p: json.load(open(p)) for p in glob.glob(ROOT + '*.json')}
where = {b['programmeId']: (p, b) for p, d in files.items() for b in d}
report = []
for src in sys.argv[1:]:
    for pid, item in json.load(open(src)).items():
        if item.get('confidence') == 'low':
            report.append(f'skip low {pid}'); continue
        if pid not in where:
            report.append(f'NO BUNDLE {pid}'); continue
        p, b = where[pid]
        for e in sorted(item['entries'], key=lambda e: e['fromYear']):
            if 'electives' not in e:
                report.append(f'no electives key {pid} {e["fromYear"]}'); continue
            vs = b['versions']
            v = next((x for x in vs if x['fromYear'] == e['fromYear']), None)
            if v is None:
                base = max((x for x in vs if x['fromYear'] < e['fromYear']), key=lambda x: x['fromYear'], default=None)
                if base is None:
                    report.append(f'no base version {pid} {e["fromYear"]}'); continue
                v = copy.deepcopy(base); v['fromYear'] = e['fromYear']
                v['verifiedCohorts'] = [y for y in base.get('verifiedCohorts', []) if y >= e['fromYear']]
                vs.append(v); vs.sort(key=lambda x: x['fromYear'])
            els = []
            for el in e['electives']:
                out = {}
                if el.get('prefixes'): out['prefixes'] = el['prefixes']
                out['codes'] = el.get('codes') or []
                if el.get('exclude'): out['exclude'] = el['exclude']
                if el.get('rule'): out['rule'] = el['rule']
                if el.get('source'): out['source'] = el['source']
                els.append(out)
            # Later versions inherit this list unless research gives them their own.
            for x in vs:
                if x['fromYear'] >= e['fromYear']:
                    x['electives'] = els
                    if e.get('majorRules'): x['majorRules'] = e['majorRules']
                    else: x.pop('majorRules', None)
                    if e.get('notes'): x['notes'] = [n for n in x.get('notes', []) if n not in e['notes']] + e['notes']
            report.append(f'ok {item["confidence"]} {pid} {e["fromYear"]} lists={len(els)} codes={sum(len(x["codes"]) for x in els)}')
for p, d in files.items():
    open(p, 'w').write(json.dumps(d, indent=2, ensure_ascii=False) + '\n')
print('\n'.join(report))
