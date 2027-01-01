import json,glob,sys
k=set()
for f in glob.glob(sys.argv[1]+'/**/probe-*.jsonl',recursive=True):
    for l in open(f):
        r=json.loads(l)
        if r['arm']=='both' and r.get('acts'): k.add(f"{r['set']}|{r['state']}|{r['way']}|{r['luck']}")
json.dump(sorted(k),open('test/perf/doors/only.json','w'),indent=0); print(len(k), {s:sum(1 for x in k if x.startswith(s)) for s in ('states','forced:ambush','forced:siege')})
