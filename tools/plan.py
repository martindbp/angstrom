#!/usr/bin/env python3
"""Change the city plan safely.
  tools/plan.py widen north 3 ne   draft: make a street wider by moving one side, and report what follows
  tools/plan.py move ne 3 0        draft: move a block east/north by metres
  tools/plan.py apply | discard    accept the draft into data/plan.json, or drop it"""
import json, math, os, re, sys
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from probe import probe, HERE
PLAN, DRAFT = os.path.join(HERE, 'data/plan.json'), os.path.join(HERE, 'world/draft.json')
load = lambda p: json.load(open(p))

def outline(plan, i):
    b = plan['buildings'][i]; dx, ds = plan['zones'][i.split('.')[0]]['move']; return [(p[0] + dx, p[1] + ds) for p in b['pts'] + b['back']]
def overlap(a, b):  # convex test on both outlines; touching walls do not count
    for P in (a, b):
        for i in range(len(P)):
            nx, ny = P[i][1] - P[i - 1][1], P[i - 1][0] - P[i][0]; l = math.hypot(nx, ny)
            if l < 1e-6: continue
            A = [(x * nx + y * ny) / l for x, y in a]; B = [(x * nx + y * ny) / l for x, y in b]
            if min(max(A), max(B)) - max(min(A), min(B)) < 0.05: return False
    return True
def clashes(plan):
    k = [i for i in plan['buildings']]; return {(a, b) for n, a in enumerate(k) for b in k[n + 1:] if a.split('.')[0] != b.split('.')[0] and overlap(outline(plan, a), outline(plan, b))}
def widths(plan):
    out = {}
    for s in plan['streets']:
        ax = 0 if s['axis'] == 'x' else 1; m = [plan['zones'][z]['move'][ax] for z in s['across']]; out[s['id']] = s['walls'][1] + m[1] - s['walls'][0] - m[0]
    return out

def report(old, new):
    with ThreadPoolExecutor(2) as ex: a, b = ex.map(lambda q: probe(HERE, q, audit=True), ['', '/world/draft.json'])
    for r in (a, b):
        if 'error' in r: print('BUILD FAILED\n' + r['error'][:600]); return 1
    A, B, bad = a['owners'], b['owners'], []
    moved = lambda i: old['zones'][i.split('.')[0]]['move'] != new['zones'][i.split('.')[0]]['move']
    same = lambda i: A[i]['n'] == B[i]['n'] and abs(A[i]['q'] - B[i]['q']) <= max(2, abs(A[i]['q']) * 2e-6)
    lost = sorted(set(A) - set(B)); both = [i for i in A if i in B]
    follow = [i for i in both if moved(i) and same(i)]; adapted = [i for i in both if not same(i)]; still = [i for i in both if not moved(i) and same(i)]
    print(f'follow    {len(follow)}  moved as they were\nadapted   {len(adapted)}  {", ".join(adapted)}\nuntouched {len(still)}\nhomeless  {len(lost)}  {", ".join(lost)}')
    sa = {s['id']: s['at'] for s in a['signs']}; sm = [s for s in b['signs'] if s['at'] != sa.get(s['id'])]; print(f'signs     {len(sm)} of {len(sa)} moved with their walls')
    wa, wb = widths(old), widths(new)
    for i in wa:
        if abs(wa[i] - wb[i]) > 0.01: print(f'street    {i}: {wa[i]:.1f} -> {wb[i]:.1f} m')
        if wb[i] < 4: bad.append(f'street {i} is only {wb[i]:.1f} m wide')
    for x, y in sorted(clashes(new) - clashes(old)): bad.append(f'{x} runs into {y}')
    for i in adapted:
        if new['buildings'].get(i, {}).get('locked'): bad.append(f'{i} is locked but would change shape')
    w0, w1 = a['walk'], b['walk']; print(f'walk      {w1["runs"]} runs, reach {w0["box"]} -> {w1["box"]}')
    if w1['bad'] or b.get('stuck'): bad.append(f'walking robot stuck at {b.get("stuck")}')
    if b['reach']['missing']: bad.append('cannot be reached on foot: ' + ', '.join(b['reach']['missing']))
    for k in ('loose', 'buried'):
        x, y = [sum(map(len, r['audit'][k].values())) for r in (a, b)]
        if y > x: bad.append(f'{y - x} more parts {k}: ' + ', '.join(i for i in b['audit'][k] if len(b['audit'][k][i]) > len(a['audit'][k].get(i, []))))
    if len(b['audit']['wires']) > len(a['audit']['wires']): bad.append('wires through buildings: ' + str(b['audit']['wires']))
    if any(abs(p) > 130 for p in w1['box']): bad.append('walking robot escaped the map')
    d = os.path.join(HERE, 'world/references')
    for n in (load(d + '/index.json') if os.path.exists(d + '/index.json') else []):
        r = load(f'{d}/{n}.json'); off = [i for i in r['shows'] if new['zones'][i.split('.')[0]]['move'] != new['zones'][r['anchor'].split('.')[0]]['move']]
        print(f'reference {n}: camera {"follows " + r["anchor"] if moved(r["anchor"]) else "stays"}; no longer lines up for {len(off)} of {len(r["shows"])}: {", ".join(off)}')
    print('CONFLICTS\n  ' + '\n  '.join(bad) if bad else 'no conflicts'); return len(bad)

def main(a):
    old = load(PLAN)
    if a[:1] == ['discard']: os.path.exists(DRAFT) and os.remove(DRAFT); return print('draft dropped')
    text = open(DRAFT if a[:1] == ['apply'] else PLAN).read()
    if a[:1] == ['apply']: open(PLAN, 'w').write(text); os.remove(DRAFT); return print('draft applied to data/plan.json')
    if a[:1] == ['widen']:
        st = next(s for s in old['streets'] if s['id'] == a[1]); z = a[3]; k = -1 if st['across'][0] == z else 1; assert z in st['across'], 'that block is not beside this street'
        d = [0, 0]; d[0 if st['axis'] == 'x' else 1] = k * float(a[2])
    elif a[:1] == ['move']: z, d = a[1], [float(a[2]), float(a[3])]
    else: return print(__doc__)
    m = [round(p + q, 3) for p, q in zip(old['zones'][z]['move'], d)]
    text, n = re.subn(r'("%s": \{"name": "[^"]*", "move": )\[[^\]]*\]' % re.escape(z), lambda q: q[1] + json.dumps(m), text); assert n == 1
    os.makedirs(os.path.dirname(DRAFT), exist_ok=True); open(DRAFT, 'w').write(text); print(f'DRY RUN   {z} moves {d[0]:+g} east, {d[1]:+g} north'); return report(old, json.loads(text))
if __name__ == '__main__': sys.exit(1 if main(sys.argv[1:]) else 0)
