import json,subprocess
full=lambda c:subprocess.run(['git','-C','/home/anton/code/vibe-games/vibe-fortress-fable-5.1','rev-parse',c],capture_output=True,text=True).stdout.strip()
r=[]
for c in '7689cb328 65e66b15a af59def85 fcd3fc99b d5ab59165'.split():
    r.append(dict(c=full(c),name=f'{c}-s150',env='TRACE_SHIFT=150 TRACE_END=190'))
for c in ('94606e392','d5ab59165'):
    for s in (25,75,125,175,200,250,300,350,400,450,500):
        r.append(dict(c=full(c),name=f'{c}-s{s}',env=f'TRACE_SHIFT={s} TRACE_END=190'))
r.append(dict(c=full('94606e392'),name='94606e392-s150',env='TRACE_SHIFT=150 TRACE_END=190'))
for x in r: x['filter']='trace siege'
print(json.dumps(r))
