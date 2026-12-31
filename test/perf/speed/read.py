# NOT FOR MASTER: python3 read.py <dir of the artifacts>: old against new, by save and mode.
import json, sys, glob, random, collections
root = sys.argv[1]; A, B = (sys.argv[2:4] + ['base', 'now'])[:2] if len(sys.argv) > 3 else ('base', 'now')
def rows(name):
    for f in glob.glob(f'{root}/**/{name}', recursive=True):
        for l in open(f): yield json.loads(l)
def best(rs, key): return [min(v) for v in zip(*[r[key] for r in rs])]
def q(l, f): s = sorted(l); return s[min(len(s) - 1, int(len(s) * f))]
mean = lambda l: sum(l) / len(l)
def ratio(a, b):
    r = [y / x for x, y in zip(a, b)]; bs = sorted(mean(random.choices(r, k=len(r))) for _ in range(2000)); return mean(r), min(r), max(r)
random.seed(1)
for name, keys in (('ticks.jsonl', ['ms']), ('page.jsonl', ['ticks', 'frames'])):
    by = collections.defaultdict(lambda: collections.defaultdict(list))
    for r in rows(name): by[(r['save'], r['mode'])][r['side']].append(r)
    for (save, mode), s in sorted(by.items()):
        if mode == 'season':
            for side in s:
                for r in s[side]: print(save, mode, side, r['frames'], r['ticks'], r['median'], r['longest'][:5])
            continue
        for key in keys:
            a, b = (sorted(s[x], key=lambda r: r['pass']) for x in (A, B))
            if not a or not b: print('missing', save, mode, {k: len(v) for k, v in s.items()}); continue
            m, lo, hi = ratio([mean(r[key]) for r in a], [mean(r[key]) for r in b])
            x, y = best(a, key), best(b, key)
            same = '' if 'hash' not in a[0] else ('same world' if a[0]['hash'] == b[0]['hash'] else 'other world')
            over = lambda l, t: sum(v > t for v in l)
            print(f"{save:24} {mode:14} {key:6} mean {mean(x):6.2f} -> {mean(y):6.2f} by pair {100*(m-1):+5.1f}% ({100*(lo-1):+.1f} to {100*(hi-1):+.1f}) | median {q(x,.5):5.1f} {q(y,.5):5.1f} | 99th {q(x,.99):5.1f} {q(y,.99):5.1f} | longest {max(x):5.1f} {max(y):5.1f} | over20 {over(x,20)} {over(y,20)} over30 {over(x,30)} {over(y,30)} | {same} {a[0].get('last')} {b[0].get('last')}")
            if key == 'ms':
                pa, pb = ({k: min(r['sum'].get(k, 0) for r in rs) for k in set().union(*[r['sum'] for r in rs])} for rs in (a, b))
                d = sorted(((pb.get(k, 0) - pa.get(k, 0), k) for k in set(pa) | set(pb)), key=lambda t: -abs(t[0]))[:5]
                print('      parts, ms a tick:', ', '.join(f'{k} {pa.get(k,0):.2f}->{pb.get(k,0):.2f}' for _, k in d), '| save', [round(min(r['saved'][0] for r in rs)) for rs in (a, b)])
                n = best(b, 'ms'); o = best(a, 'ms')
                bylong = {}
                for r in b:
                    for k, v, w in r['long']:
                        if v <= n[k] + 0.2: bylong[k] = w
                for k in sorted(range(len(n)), key=lambda k: -n[k])[:6]: print(f'         +{k}: {n[k]:.1f} (old {o[k]:.1f}) {bylong.get(k)}')
for f in sorted(glob.glob(f'{root}/**/screens-*.json', recursive=True)):
    pass
S = collections.defaultdict(lambda: collections.defaultdict(list))
for f in glob.glob(f'{root}/**/screens-*.json', recursive=True):
    side = f.split('screens-')[1].split('-')[0]; r = json.load(open(f)); save = r['save'].split('/')[-1][:-9]
    S[(save, '(none)')][side].append((r['plain'], 0, 0, 0))
    for c in r['results']:
        if 'error' in c: print(side, save, c['name'], c['error']); continue
        S[(save, c['name'])][side].append((c.get('running', 0), c['still'], c['worst'][1], c['keyMedian']))
for (save, case), s in sorted(S.items()):
    a, b = s[A], s[B]
    if a and b: print(f"{save:22} {case:20} running {min(x[0] for x in a):5.1f} -> {min(x[0] for x in b):5.1f} | still {min(x[1] for x in a):5.1f} {min(x[1] for x in b):5.1f} | longest key {min(x[2] for x in a):5.1f} {min(x[2] for x in b):5.1f} | {[round(x[0],1) for x in a]} {[round(x[0],1) for x in b]}")
