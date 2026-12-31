"""NOT FOR MASTER: python3 read.py <dir of artifacts> [side]: what the probe found over all saves, in dwarf-hours."""
import json, glob, sys, collections
rows=[json.loads(l) for f in glob.glob(sys.argv[1]+'/**/dither.jsonl',recursive=True) for l in open(f)]
for side in ([sys.argv[2]] if len(sys.argv)>2 else sorted({r['side'] for r in rows})):
    R=[r for r in rows if r['side']==side]
    hours=sum(r['dwarfTicks'] for r in R)/50
    print(f"\n##### {side}: {len(R)} runs, {len({r['save'] for r in R})} saves, {hours:.0f} dwarf-hours, thrown {sum(r['failed'] for r in R)}, kept out {sum(r['kept'] for r in R)}")
    tot=collections.Counter()
    for r in R:
        for k,v in r['count'].items(): tot[k]+=v
    print(dict(tot.most_common(40)))
    for part in ('chains','loops','refused','groups'):
        G={}
        for r in R:
            for x in r.get(part,[]):
                k=x['k'] if part in('loops','refused') else x['kind']+' | '+x['reason']
                g=G.setdefault(k,[0,0,0,0,set(),[]]); g[0]+=x['ticks']; g[1]+=x.get('n',x.get('drops',x.get('runs',0))); g[2]+=x.get('quick',0); g[3]+=x.get('who',0); g[4].add(r['save']+' '+r['mode'])
                eg=x['eg'] if isinstance(x['eg'],list) else [x['eg']]
                if len(g[5])<4: g[5].append(r['save']+' '+r['mode']+': '+eg[0])
        print(f"\n=== {part}: hours, times, quick, who, runs")
        for k,g in sorted(G.items(),key=lambda x:-x[1][0])[:int(sys.argv[3]) if len(sys.argv)>3 else 45]:
            print(f"{g[0]/50:8.1f} {g[1]:6d} {g[2]:6d} {g[3]:5d} {len(g[4]):4d}  {k}\n{'':36}{' ;; '.join(g[5][:2])}")
    H=collections.Counter(); eg={}
    for r in R:
        for x in r['hauled']:
            k=(x['type'],' -> '.join(sorted({l.split('@')[0] for l in x['l']}))); H[k]+=x['n']; eg.setdefault(k,(r['save'],r['mode'],x))
    print('\n=== hauled')
    for k,n in H.most_common(30): print(n,k,json.dumps(eg[k])[:330])
