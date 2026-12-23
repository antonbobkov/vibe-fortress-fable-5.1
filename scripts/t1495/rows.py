"""rows.py <F dir> <noA dir>: rows 2 and 3, paired by seed and shift, from the seeds' json files."""
import json,glob,sys,math,collections
def load(d):
    o={}
    for f in glob.glob(d+'/**/three-years-p*.json',recursive=True):
        r=json.load(open(f)); o[(r['result']['seed'],r['shift'])]=r['result']
    return o
F,A=load(sys.argv[1]),load(sys.argv[2])
ks=sorted(set(F)&set(A)); print('pairs',len(ks),'of',len(F),len(A))
moved=[k for k in ks if F[k]['dead']['byDay']!=A[k]['dead']['byDay']]
print('timelines moved',len(moved))
def pool(R,ks):
    c=collections.Counter()
    pos=collections.Counter()
    for k in ks:
        d=R[k]['dead']
        for x in ('dwarfDays','mood','reckoned','reckonedWithout','atCap','atCapWithout','jobs','wakes','wakeCame','visits'): c[x]+=d[x]
        for t,v in d['positive'].items(): pos[t]+=v
        c['deaths']+=R[k]['dwarfDeaths']; c['y3']+=R[k]['y3Pop']; c['ext']+=R[k]['extinctDay'] is not None
        c['anc']+=d['ancestorsFrom'] is not None
    return c,pos
for name,sel in [('all',ks)]+[(f'peril {p}',[k for k in ks if f'-p{p}-' in k[0]]) for p in (0,2,4)]:
    for lab,R in (('with',F),('without',A)):
        c,pos=pool(R,sel); n=c['dwarfDays']
        print(f"{name:8} {lab:8} days {n} mood {c['mood']/n:.2f} atCap {100*c['atCap']/n:.2f}% jobs/dwarf-year {112*c['jobs']/n:.1f} deaths {c['deaths']} y3 {c['y3']} ext {c['ext']} wakes {c['wakes']} came {c['wakeCame']} visits {c['visits']} ancestors in {c['anc']}")
        if name=='all': print('   top positive',[(t,round(v/n,2)) for t,v in pos.most_common(6)],'part A',{t:round(pos[t]/n,3) for t in ('ancestors_near','kept_the_wake','sat_with_the_dead','night_of_names','buried_friend')}); 
        if lab=='with': print(f"         in the same run, reckoned with {c['reckoned']/n:.3f} without {c['reckonedWithout']/n:.3f}; at cap {100*c['atCap']/n:.2f}% / {100*c['atCapWithout']/n:.2f}%")
def paired(g,sel):
    v=[g(F[k])-g(A[k]) for k in sel if F[k]['dead']['dwarfDays'] and A[k]['dead']['dwarfDays']]
    m=sum(v)/len(v); s=math.sqrt(sum((x-m)**2 for x in v)/(len(v)-1)/len(v)); return f'{m:+.3f} (se {s:.3f}, n {len(v)})'
for lab,sel in (('all',ks),('moved',moved)):
    if len(sel)<2: continue
    print(lab,'paired mood',paired(lambda r:r['dead']['mood']/r['dead']['dwarfDays'],sel),'| cap pts',paired(lambda r:100*r['dead']['atCap']/r['dead']['dwarfDays'],sel),'| jobs/dwarf-year',paired(lambda r:112*r['dead']['jobs']/r['dead']['dwarfDays'],sel))
