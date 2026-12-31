"""NOT FOR MASTER: python3 ambush.py <folder>...: dwarves lost to forced ambushes, each arm against the base, the same save, mode and rolls; the middle 95 of 100 of 10,000 draws of whole saves."""
import json, glob, random, sys, collections
rows = {}
for d in sys.argv[1:]:
    for f in glob.glob(d + '/**/ambush.jsonl', recursive=True):
        for l in open(f):
            r = json.loads(l); rows[(r['side'], r['save'], r['mode'], r['seed'])] = r
arms = sorted({k[0] for k in rows} - {'base'}, key=lambda a: (a != 'all', a)); mean = lambda v: sum(v) / max(1, len(v))
gets = {'lost': lambda r: r['lost'], 'civilians': lambda r: sum(1 for d in r['dead'] if not d[2]), 'soldiers': lambda r: sum(1 for d in r['dead'] if d[2]), 'sprung': lambda r: r['sprung']}
for mode in ('both', 'plain', 'alarm'):
    print('==', mode)
    for arm in arms:
        for what, get in gets.items():
            by = collections.defaultdict(list); A = []; B = []
            for (s, save, m, k), r in rows.items():
                if s != arm or (mode != 'both' and m != mode) or ('base', save, m, k) not in rows: continue
                a, b = get(rows[('base', save, m, k)]), get(r); by[save].append(b - a); A.append(a); B.append(b)
            keys = list(by); rng = random.Random(1); sums = {s: mean(v) for s, v in by.items()}
            draws = sorted(mean([sums[rng.choice(keys)] for _ in keys]) for _ in range(10000))
            same = sum(1 for v in by.values() for x in v if x == 0)
            print(f"{arm:8} {what:10} {mean(A):6.3f} {mean(B):6.3f}  {mean(list(sums.values())):+.3f} ({draws[250]:+.3f} to {draws[9750]:+.3f})  pairs {len(A)} same {same}")
