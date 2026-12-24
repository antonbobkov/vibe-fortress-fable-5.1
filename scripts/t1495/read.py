"""read.py halls|mere|cost|cadence ...: rows 4, 8 and 13, from downloaded artifacts."""
import json,glob,sys,re,math,collections
def one(d):
    f=glob.glob(d+'/**/three-years-p*.json',recursive=True); return json.load(open(f[0]))['result'] if f else None
def load(ds):
    o={}
    for d in ds:
        for f in glob.glob(d+'/**/three-years-p*.json',recursive=True):
            r=json.load(open(f)); o[(r['result']['seed'],r['shift'])]=r['result']
    return o
k=sys.argv[1]
if k=='halls':
    D=sys.argv[2]
    mean=lambda b,a,z:(lambda v:sum(v)/len(v) if v else float('nan'))([x for x in b[a:z] if x is not None and x>=0])
    for s in range(1,8):
        R={v:one(f'{D}/halls-{v}-p0-{s}') for v in ('bury','neglect','neglect-noB')}
        if not all(R.values()): print(s,'missing');continue
        b={v:R[v]['dead']['byDay'] for v in R}
        q=lambda v:[round(mean(b['bury'],a,a+28)-mean(b[v],a,a+28),1) for a in (121,149,177,205)]
        low=lambda v:sum(1 for d in range(125,233) if b['bury'][d]-b[v][d]>=4)
        d=R['neglect']['dead']
        print(f"p0-{s} mood year {mean(b['bury'],121,233):.1f} | bury minus neglect by season {q('neglect')} days>=4 {low('neglect')}/108 | without B {q('neglect-noB')} | lingered {len(d['lingered'])} laid {[(x['by'],x['days']) for x in d['laidToRest']]} habits {d['habits']} most nights {d['mostNights']} days {d['lingererDays']} | y3 {[R[v]['y3Pop'] for v in R]}")
elif k=='mere':
    D=sys.argv[2]
    for s in ('p2-1','p2-3','p2-4','p4-1','p4-3'):
        for sh in (0,50):
            for v in ('bury','never','off'):
                r=one(f'{D}/mere-{v}-{s}-s{sh}')
                if r is None: print(s,sh,v,'missing');continue
                m=r['dead']['mist']; print(f"{s} s{sh} {v:5} deaths {r['dwarfDeaths']} by drowned {r['dead']['killers'].get('drowned_dead',0)} y1 {r['y1Pop']} y3 {r['y3Pop']} ext {r['extinctDay']} mist {m}")
elif k=='cadence':
    for f in glob.glob(sys.argv[2]+'/cadence-*/run.log'):
        for l in open(f):
            m=re.search(r'\[cadence\] (.*)',l)
            if m: d=json.loads(m[1]); print(d['seed'],[y['rose'] for y in d['years']],'frozen',[y['frozen'] for y in d['years']],'no way',[y['noWay'] for y in d['years']])
elif k=='cost':  # cost <with dir,...> <without dir,...>
    F,A=load(sys.argv[2].split(',')),load(sys.argv[3].split(',')); ks=sorted(set(F)&set(A)); d=[F[x]['dwarfDeaths']-A[x]['dwarfDeaths'] for x in ks]
    n=len(ks); m=sum(d)/n; se=math.sqrt(sum((x-m)**2 for x in d)/(n-1)); W=sum(A[x]['dwarfDeaths'] for x in ks)
    print('pairs',n,'moved',sum(F[x]['dead']['byDay']!=A[x]['dead']['byDay'] for x in ks),'deaths',W,'->',W+sum(d),f'{100*sum(d)/W:+.1f}% (noise {100*se*math.sqrt(n)/W:.1f}%)','up/down',sum(x>0 for x in d),sum(x<0 for x in d))
    print('living y3',sum(A[x]['y3Pop'] for x in ks),'->',sum(F[x]['y3Pop'] for x in ks),'fell without',[x for x in ks if A[x]['extinctDay']],'fell with',[x for x in ks if F[x]['extinctDay']])
    print('raised',sum(F[x]['dead']['raised'] for x in ks),'dwarves',sum(F[x]['dead']['raisedDwarves'] for x in ks),'killed by risen',sum(F[x]['dead']['killers'].get('risen',0) for x in ks),'lingered',sum(len(F[x]['dead']['lingered']) for x in ks))
    y=lambda R:(sum(R[x]['dead']['mood'] for x in ks)/sum(R[x]['dead']['dwarfDays'] for x in ks)); print('mood',round(y(A),2),'->',round(y(F),2))
    print('largest',sorted(((abs(a),a,x) for a,x in zip(d,ks)),reverse=True)[:6])
