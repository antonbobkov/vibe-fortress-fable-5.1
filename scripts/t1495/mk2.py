# rows 4 and 8: the halls, the mere, the mist cadence
import json,subprocess
r=[]
def seed(name,s,shift,env=''):
    r.append(dict(name=name,file='test/perf/three_years_seeds.test.ts',filter=f"'three-years-{s}'",env=f'THREE_YEARS_SHIFT={shift} THREE_YEARS_SEEDS_OUT=out {env}'.strip()))
for s in ('p2-1','p2-3','p2-4','p4-1','p4-3'):
    for sh in (0,50):
        for v,e in (('bury','DEAD_MERE=1'),('never',''),('off','DEAD_OFF=M')):
            seed(f'mere-{v}-{s}-s{sh}',s,sh,'MERE_MIDDLE=10 THREE_YEARS_TRAITS=black_mere '+e)
for k in range(1,8):
    for v,e in (('bury',''),('neglect','DEAD_NEGLECT=1'),('neglect-noB','DEAD_NEGLECT=1 DEAD_OFF=B')):
        seed(f'halls-{v}-p0-{k}',f'p0-{k}',0,('DEAD_KILL_DAY=120 '+e).strip())
for b in ('taiga','tundra','wetland','dark_forest'):
    r.append(dict(name=f'cadence-{b}',file='test/perf/tmp_mist_cadence.test.ts',filter='mist cadence',env=f'BIOME={b} SEEDS=5'))
print(json.dumps(r))
