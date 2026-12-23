# row 13: peril 4 without the bone-caller at shifts 0 to 350, and with it at 200 to 350 (0 to 150 come from a sweep of the same code)
import json
r=[]
for v,e,shifts in (('noE',' DEAD_OFF=E',range(0,400,50)),('withE','',range(200,400,50))):
    for k in range(1,7):
        for sh in shifts:
            r.append(dict(name=f'{v}-p4-{k}-s{sh}',file='test/perf/three_years_seeds.test.ts',filter=f"'three-years-p4-{k}'",env=f'THREE_YEARS_SHIFT={sh} THREE_YEARS_SEEDS_OUT=out{e}'))
print(json.dumps(r))
