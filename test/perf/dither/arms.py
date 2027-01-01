"""NOT FOR MASTER: python3 arms.py <ambush|fights> <base> <folder>...: each arm against the base by the same save, mode and rolls, as ambush.py and fights.py draw them.
env MAP=old:new,... renames sides of the first folder (an arm played before on older code: its base is then its own)."""
import json, glob, random, sys, collections, os
kind, base, *dirs = sys.argv[1:]
mean = lambda v: sum(v) / max(1, len(v))
ren = dict(x.split(':') for x in os.environ.get('MAP', '').split(',') if x)
pairs = collections.defaultdict(list)  # arm -> (save, mode, a, b)
for k, d in enumerate(dirs):
    rows = {}
    for f in glob.glob(d + f'/**/{kind}.jsonl', recursive=True):
        for l in open(f):
            r = json.loads(l); rows[(r['side'], r['save'], r['mode'], r['seed'])] = r
    his = ren.get(base, base) if k == 0 else base
    for (s, save, m, seed), r in rows.items():
        if s != his and (his, save, m, seed) in rows: pairs[s].append((save, m, rows[(his, save, m, seed)], r))
gets = {'lost': lambda r: r['lost'], 'civilians': (lambda r: sum(1 for d in r['dead'] if not d[2])) if kind == 'ambush' else (lambda r: r['lost'] - r['soldiers']), 'soldiers': (lambda r: sum(1 for d in r['dead'] if d[2])) if kind == 'ambush' else (lambda r: r['soldiers'])}
for arm, all_ in pairs.items():
    for mode in ['both'] + sorted({m for _, m, _, _ in all_}):
        for what, get in gets.items():
            by = collections.defaultdict(list)
            for save, m, a, b in all_:
                if mode in ('both', m): by[save].append((get(a), get(b)))
            keys = list(by); d = {s: [b - a for a, b in v] for s, v in by.items()}; rng = random.Random(1); saves = []; both = []
            for _ in range(10000):
                pick = [rng.choice(keys) for _ in keys]; saves.append(mean([mean(d[s]) for s in pick]))
            for _ in range(2000): both.append(mean([mean(rng.choices(d[s], k=len(d[s]))) for s in (rng.choice(keys) for _ in keys)]))
            within = sorted(mean([mean(rng.choices(d[s], k=len(d[s]))) for s in keys]) for _ in range(2000)); saves.sort(); both.sort(); v = [x for x in by.values() for x in x]
            print(f"{arm:8} {mode:7} {what:10} {mean([a for a, _ in v]):6.3f} {mean([b for _, b in v]):6.3f}  {mean([mean(x) for x in d.values()]):+.3f} (saves {saves[250]:+.3f} to {saves[9750]:+.3f}; saves and rolls {both[50]:+.3f} to {both[1950]:+.3f}; rolls {within[50]:+.3f} to {within[1950]:+.3f})  pairs {len(v)} same {sum(1 for a, b in v if a == b)}")
