# NOT FOR MASTER: python3 after.py <dir>...: the alarm's tick, the tick after it, the 300 that follow and the calm before, by save, mode and side (the quicker of the passes, and by pairs).
import json, sys, glob, collections
by = collections.defaultdict(lambda: collections.defaultdict(list))
for root in sys.argv[1:]:
    for f in glob.glob(f'{root}/**/ticks.jsonl', recursive=True):
        for l in open(f): r = json.loads(l); by[(r['save'], r['mode'])][r['side']].append(r)
mean = lambda l: sum(l) / len(l)
for key, s in sorted(by.items()):
    sides = list(s); print(*key, 'the same world' if len({r['hash'] for v in s.values() for r in v}) == 1 else 'OTHER WORLD')
    for name, f in (('alarm tick', lambda m: m[100]), ('tick after', lambda m: m[101]), ('next 300', lambda m: mean(m[102:402])), ('calm before', lambda m: mean(m[20:100]))):
        rows = {x: [f(r['ms']) for r in sorted(s[x], key=lambda r: r['pass'])] for x in sides}
        print(f'  {name:12}', ' | '.join(f"{x} {f([min(v) for v in zip(*[r['ms'] for r in s[x]])]):6.2f} ({min(rows[x]):.1f} to {max(rows[x]):.1f})" for x in sides),
              '' if len(sides) != 2 else '| by pair ' + ' '.join(f'{100 * (b / a - 1):+.0f}%' for a, b in zip(rows[sides[0]], rows[sides[1]])))
