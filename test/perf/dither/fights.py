"""NOT FOR MASTER: python3 fights.py <folder>: the dwarves lost of each siege, before and after, and the difference with the middle 95 of 100 of 10,000 draws of whole sieges."""
import json, glob, random, sys, collections
rows = {}
for f in glob.glob(sys.argv[1] + '/**/fights.jsonl', recursive=True):
    for l in open(f):
        r = json.loads(l); rows[(r['save'], r['mode'], r['seed'], r['side'])] = r
groups = collections.defaultdict(list)
for (s, m, k, side), r in rows.items():
    if side == 'base' and (s, m, k, 'mend') in rows: groups[(s, m)].append((r, rows[(s, m, k, 'mend')]))
mean = lambda v: sum(v) / len(v)
def show(what, get, groups=groups):
    d = {g: [get(b) - get(a) for a, b in v] for g, v in groups.items()}
    by = collections.defaultdict(list)
    for (s, m), v in d.items(): by[s] += v
    keys = list(by); rng = random.Random(1); draws = []
    for _ in range(10000):
        t = []
        for s in (rng.choice(keys) for _ in keys): t.append(mean([rng.choice(by[s]) for _ in by[s]]))
        draws.append(mean(t))
    draws.sort(); a = [get(x) for v in groups.values() for x, _ in v]; b = [get(y) for v in groups.values() for _, y in v]
    print(f"{what:10} before {mean(a):6.2f} after {mean(b):6.2f} diff {mean([mean(v) for v in by.values()]):+.2f} ({draws[250]:+.2f} to {draws[9750]:+.2f}) pairs {len(a)}")
for w, g in (('lost', lambda r: r['lost']), ('killed', lambda r: r['dead'].get('killed', 0)), ('bled out', lambda r: r['dead'].get('bled_out', 0)), ('soldiers', lambda r: r['soldiers']), ('foes', lambda r: r['foes'])): show(w, g)
for g, v in sorted(groups.items()):
    a = [x['lost'] for x, _ in v]; b = [y['lost'] for _, y in v]; d = [q - p for p, q in zip(a, b)]; sd = (sum((x - mean(d)) ** 2 for x in d) / max(1, len(d) - 1) / len(d)) ** .5
    print(f"{g[0]:32} {g[1]:7} of {v[0][0]['start']:3} n {len(v):2} {mean(a):6.2f} {mean(b):6.2f} {mean(d):+6.2f} se {sd:.2f}")
