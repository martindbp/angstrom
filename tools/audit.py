#!/usr/bin/env python3
"""Look for broken geometry: loose parts, wires through walls, flickering surfaces.  tools/audit.py [owner-prefix]"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from probe import probe
r = probe(audit=True); a = r.get('audit')
if not a: sys.exit(r.get('error', 'failed')[:800])
want = sys.argv[1] if len(sys.argv) > 1 else ''; ids = sorted(i for i in {*a['loose'], *a['fights']} if i.startswith(want))
print(f"{a['parts']} parts checked in {a['ms']} ms\nowner            loose  flicker (m2)")
for i in ids: print(f"{i:16} {len(a['loose'].get(i, [])):5}  {a['fights'].get(i, {}).get('n', 0):4} ({a['fights'].get(i, {}).get('area', 0)})")
print('buried in another building:', sum(map(len, a['buried'].values()))); [print('  ', k, len(v), v[:3]) for k, v in a['buried'].items()]
print('pipes across openings:', len(a['crossed'])); [print('  ', c) for c in a['crossed'][:20]]
print('wires through buildings:', len(a['wires'])); [print('  ', w) for w in a['wires'][:12]]
if want:
    for i in ids: print(i, 'loose [kind, parts, x, y, s]:', a['loose'].get(i, [])[:14], '\n  flicker [a, b, x, y, s]:', a['fights'].get(i, {}).get('eg', []))
sys.exit(1 if a['wires'] or a['buried'] or a['crossed'] or ids else 0)
