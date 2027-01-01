"""NOT FOR MASTER: python3 read.py <folder>: each arm against another, the same save, way and rolls; the middle 95 of 100 of 10,000 draws of whole saves."""
import json, glob, random, sys, collections
rows = {}; failed = 0
for d in sys.argv[1:]:
    for f in glob.glob(d + '/**/probe-*.jsonl', recursive=True):
        for l in open(f):
            r = json.loads(l)
            if 'failed' in r and r['failed']: failed += 1; continue
            rows[(r['set'].split(':')[0], r['set'], r['state'], r['way'], r['luck'], r['arm'])] = r
print('rows', len(rows), 'failed', failed)
mean = lambda v: sum(v) / max(1, len(v))
def iv(by, what, seed=1):
    keys = list(by); rng = random.Random(seed)
    S = {k: (sum(v), len(v)) for k, v in by.items()}
    draws = []
    for _ in range(10000):
        t = n = 0
        for _ in keys:
            a, b = S[rng.choice(keys)]; t += a; n += b
        draws.append(t / n)
    draws.sort(); m = sum(a for a, _ in S.values()) / sum(b for _, b in S.values())
    return m, draws[250], draws[9749]
def heavy(r): return 1 if r['lost'] >= 10 or r['lost'] * 2 >= r['folk'] else 0
gets = {'lost': lambda r: r['lost'], 'soldiers': lambda r: r['s'], 'adults': lambda r: r['a'], 'children': lambda r: r['c'], 'heavy': heavy,
        'sold.bled': lambda r: sum(1 for d in r['dead'] if d[1] == 's' and d[2] == 'bled_out'), 'most in': lambda r: r['most'], 'foes past': lambda r: r.get('past', 0), 'got past': lambda r: 1 if r.get('past', 0) else 0, 'foes in': lambda r: 1 if r['inside'] >= 0 else 0, 'shut out': lambda r: r['shutOut']}
kinds = [('forced', None), ('states', None), ('forced', 'ambush'), ('forced', 'siege'), ('states', 'ambush'), ('states', 'raid'), ('states', 'siege')]
pairs = [('foe', 'base', 'gave'), ('both', 'carry', 'gave'), ('carry', 'base', 'carry'), ('both', 'foe', 'carry'), ('both', 'base', 'any')]
def hit(r, what):
    a = [x[1] for x in r['acts']]
    return ('gave' in a) if what == 'gave' else any(x in ('carried', 'walks') for x in a) if what == 'carry' else len(a) > 0
for st, kind in kinds:
    fights = [k[:5] for k in rows if k[5] == 'both' and k[0] == st and (kind is None or rows[k]['kind'] == kind)]
    if not fights: continue
    same = [k for k in fights if (*k, 'base') in rows and not rows[(*k, 'both')]['acts']]
    print(f"\n=== {st} {kind or 'all'}: {len(fights)} fights of {len({k[2] for k in fights})} saves; no act {sum(1 for k in fights if not rows[(*k,'both')]['acts'])}; checked same {sum(1 for k in same if rows[(*k,'base')]['hash']==rows[(*k,'both')]['hash'])}/{len(same)}; dead a fight {mean([rows[(*k,'base')]['lost'] if (*k,'base') in rows else rows[(*k,'both')]['lost'] for k in fights]):.2f}")
    for new, old, what in pairs:
        def side(k, arm): return rows.get((*k, arm)) or (rows[(*k, 'both')] if not rows[(*k, 'both')]['acts'] else None)
        use = [(k, side(k, old), side(k, new)) for k in fights]; use = [u for u in use if u[1] and u[2]]
        acted = [u for u in use if hit(u[2], what) or hit(u[1], what)] if what != 'any' else [u for u in use if hit(u[2], 'any')]
        print(f"-- {new} against {old}: {len(use)} fights, acted in {len(acted)}")
        for g, get in gets.items():
            by = collections.defaultdict(list)
            for k, a, b in use: by[k[2]].append(get(b) - get(a))
            m, lo, hi = iv(by, g); act = mean([get(b) - get(a) for _, a, b in acted])
            print(f"   {g:10} {m:+.3f} ({lo:+.3f} to {hi:+.3f})   where acted {act:+.2f} ({mean([get(a) for _, a, _ in acted]):.2f} -> {mean([get(b) for _, _, b in acted]):.2f})")
    br = [x for k in fights for x in rows[(*k, 'both')]['brought']]
    st_ = collections.Counter(a[1] for k in fights for a in rows[(*k, 'both')]['acts'])
    print('   brought', len(br), 'of them alive at the end', sum(b for _, b in br), dict(st_))
