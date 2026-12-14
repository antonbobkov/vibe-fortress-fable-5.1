"""Replace T-NEW-<slug> references with numbered task ids, using the numbered task files on disk.

Usage: python fixnums.py <file>...  (run from the repo root)
Links (T-NEW-slug.md) become relative paths to the numbered file (work or archive);
bare T-NEW-slug mentions become T-<n>; links to T-9xx work files that are archived are repointed.
"""
import glob
import os
import re
import sys

tasks = {}
for p in glob.glob('docs/work/T-*-*.md') + glob.glob('docs/archive/tasks/T-*-*.md'):
    base = os.path.basename(p)[:-3]
    parts = base.split('-', 2)
    if len(parts) < 3 or not parts[1].isdigit():
        continue
    tasks[parts[2]] = (parts[1], p.replace(os.sep, '/'))
by_file = {os.path.basename(p): p for (_, p) in tasks.values()}

for f in sys.argv[1:]:
    t = open(f, encoding='utf-8').read()
    d = os.path.dirname(f)
    for slug in sorted(tasks, key=len, reverse=True):
        n, p = tasks[slug]
        rel = os.path.relpath(p, d).replace(os.sep, '/')
        t = re.sub(r'\(T-NEW-' + re.escape(slug) + r'\.md\)', '(' + rel + ')', t)
        t = re.sub(r'T-NEW-' + re.escape(slug) + r'(?![a-z0-9-])', 'T-' + n, t)
    t = re.sub(r'\[T-NEW\]\(([^)]*?T-(\d+)-)', r'[T-\2](\1', t)

    # Repoint relative links to task files that moved (work <-> archive).
    def repoint(m):
        target = m.group(1)
        name = os.path.basename(target)
        if name in by_file and not os.path.exists(os.path.join(d, target)):
            return '(' + os.path.relpath(by_file[name], d).replace(os.sep, '/') + ')'
        return m.group(0)
    t = re.sub(r'\(((?:\.\./)*(?:[a-z/]*/)?T-\d+-[a-z0-9-]+\.md)\)', repoint, t)
    open(f, 'w', encoding='utf-8', newline='\n').write(t)
    print('fixed', f)
