# row 8 again: a burying hall that keeps three spare coffins while the mere is not quiet; ten seeds (p2-3 falls with and without the mere), four shifts
import json
r=[];H='MERE_MIDDLE=10 THREE_YEARS_TRAITS=black_mere '
have=('p2-1','p2-4','p4-1','p4-3')
for s in ('p2-1','p2-2','p2-4','p2-5','p2-6','p4-1','p4-2','p4-3','p4-4','p4-5'):
    for sh in (0,50,100,150):
        for v,e in (('bury3','DEAD_MERE=1 DEAD_SPARE=3'),('never',''),('off','DEAD_OFF=M')):
            if v!='bury3' and s in have and sh<100: continue
            r.append(dict(name=f'mere-{v}-{s}-s{sh}',file='test/perf/three_years_seeds.test.ts',filter=f"'three-years-{s}'",env=f'THREE_YEARS_SHIFT={sh} THREE_YEARS_SEEDS_OUT=out {H}{e}'.strip()))
print(json.dumps(r))
