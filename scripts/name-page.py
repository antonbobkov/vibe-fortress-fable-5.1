#!/usr/bin/env python3
"""Throwaway (T-1884): the owner's page from the pictures. name-page.py <pictures folder> <page.html> <shots folder>"""
import base64, glob, io, json, os, sys
from PIL import Image
src, page, shots = sys.argv[1:4]
os.makedirs(shots, exist_ok=True)
CROP = {'farm': (450, 150), 'rye': (390, 200), 'horde': (250, 260), 'amb': (220, 160)}
pics = {}
for scene, (x, y) in CROP.items():
    for way, pat in [('now', f'a/{scene}-*-today.png'), ('a', f'a/{scene}-*-card.png'), ('b', f'a/{scene}-*-signs.png'), ('c', f'a/{scene}-*-hover.png'), ('c2', f'h/{scene}-*-hover.png'), ('d', f'a/{scene}-*-small.png')]:
        im = Image.open(glob.glob(f'{src}/{pat}')[0]).convert('RGB').crop((x, y, x + 900, y + 500))
        im.save(f'{shots}/{scene}-{way}.png')
        b = io.BytesIO(); im.save(b, 'WEBP', quality=80, method=6)
        pics[f'{scene}-{way}'] = 'data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode()
html = open(os.path.join(os.path.dirname(__file__), 'name-page.html')).read().replace('/*PICS*/{}', json.dumps(pics))
open(page, 'w').write(html); print(len(html))
