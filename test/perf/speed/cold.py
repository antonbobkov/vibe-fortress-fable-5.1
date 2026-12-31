# NOT FOR MASTER: the profiles of run-cold.sh, the mean of the passes, by function name.
import json, sys, collections, re
by = collections.defaultdict(list)
for l in open(sys.argv[1]): r = json.loads(l); by[(r['save'], r['side'])].append(r)
for save in sorted({k[0] for k in by}):
    sides = [k[1] for k in by if k[0] == save]
    print(save, {s: [round(r['ms'][0], 1) for r in by[(save, s)]] for s in sides})
    for what, n in (('self', 40), ('total', 80)):
        m = {s: collections.Counter() for s in sides}
        for s in sides:
            for r in by[(save, s)]:
                for k, v in r[what].items(): m[s][re.sub(r':\\d+$', '', k)] += v / len(by[(save, s)])
        print(' ', what.upper(), 'ms:', *sides)
        for k in sorted(set().union(*m.values()), key=lambda k: -max(m[s][k] for s in sides))[:n]: print('   ', *(f'{m[s][k]:6.2f}' for s in sides), k)
