import json,sys
for f in sys.argv[1:]:
    for l in open(f):
        r=json.loads(l); print(r['state'],r['way'],r['luck'],r['arm'],r.get('failed'),r.get('folk'),'lost',r.get('lost'),r.get('s'),r.get('a'),r.get('c'),r.get('acts'),r.get('brought'),'in',r.get('inside'),r.get('most'),r.get('hash'))
