# row 4: the seed-shifts of the sweep <F dir> in which a dwarf lingered, again without part B
import json,glob,sys
r=[];seen=set()
for f in glob.glob(sys.argv[1]+'/seed*/**/three-years-p*.json',recursive=True):
    d=json.load(open(f));s=d['result']['seed'];sh=d['shift']
    if (s,sh) in seen or not d['result']['dead']['lingered']: continue
    seen.add((s,sh)); r.append(dict(name=f'noB-{s[12:]}-s{sh}',file='test/perf/three_years_seeds.test.ts',filter=f"'{s}'",env=f'THREE_YEARS_SHIFT={sh} THREE_YEARS_SEEDS_OUT=out DEAD_OFF=B'))
r.sort(key=lambda x:x['name']); print(json.dumps(r))
