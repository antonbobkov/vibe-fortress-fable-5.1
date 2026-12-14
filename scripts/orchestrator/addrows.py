import io, glob, sys
# usage: python addrows.py "<source text>" T-351 T-352 ...
src = sys.argv[1]
p = 'docs/backlog.md'
s = io.open(p, encoding='utf-8').read().rstrip('\n').split('\n')
have = {l.split('|')[1].strip() for l in s if l.startswith('| T-')}
k = max(i for i, l in enumerate(s) if l.startswith('| T-'))
rows = []
for tid in sys.argv[2:]:
    if tid in have:
        continue
    f = glob.glob('docs/work/%s-*.md' % tid)[0].replace('\\', '/')
    name = f.split('/')[-1]
    title = io.open(f, encoding='utf-8').readline().strip()
    title = title.split(' — ', 1)[1] if ' — ' in title else title.lstrip('# ')
    rows.append('| %s | [%s](work/%s) | %s | — | open |' % (tid, title, name, src))
s[k + 1:k + 1] = rows
io.open(p, 'w', encoding='utf-8', newline='\n').write('\n'.join(s) + '\n')
print('added', len(rows))
