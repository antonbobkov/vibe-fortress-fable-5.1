# rows 2 and 3: the sweep's 80 seed-shifts without part A
import json
r=[]
for s in 'p2-3 p4-6 p0-3 p4-5 p4-1 p0-7 p2-7 p2-4 p4-4 p0-6 p4-3 p2-6 p0-5 p2-1 p4-2 p0-4 p0-2 p0-1 p2-2 p2-5'.split():
    for sh in (0,50,100,150):
        r.append(dict(name=f'noA-{s}-s{sh}',file='test/perf/three_years_seeds.test.ts',filter=f"'three-years-{s}'",env=f'THREE_YEARS_SHIFT={sh} THREE_YEARS_SEEDS_OUT=out DEAD_OFF=A'))
print(json.dumps(r))
