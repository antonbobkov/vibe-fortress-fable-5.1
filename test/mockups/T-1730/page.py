#!/usr/bin/env python3
"""The mock-up page of T-1730: page.py <pictures dir> <out.html>, from draw.ts's pictures."""
import base64, io, sys
from PIL import Image

SHOTS, OUT = sys.argv[1], sys.argv[2]

def png(im):
    b = io.BytesIO(); im.convert('P', palette=Image.Palette.ADAPTIVE, colors=256).save(b, 'PNG', optimize=True)
    return 'data:image/png;base64,' + base64.b64encode(b.getvalue()).decode()

def pic(name, option, box):
    im = Image.open(f'{SHOTS}/{name}-{option}.png').convert('RGB')
    x0, y0, x1, y1 = box
    part = im.crop(box).resize(((x1 - x0) * 3, (y1 - y0) * 3), Image.NEAREST)
    alt = f'{name}, {option}'
    return (f'<img class="px" src="{png(im)}" width="{im.width}" height="{im.height}" alt="{alt}, at the size of play">'
            f'<img class="px" src="{png(part)}" width="{part.width}" height="{part.height}" alt="{alt}, a part three times as large">')

# point: name, title, picture, crop (px), lead, options (letter, what, for, against, pick)
POINTS = [
 ('1', 'Our own dead', 'dead', (270, 144, 446, 264),
  'Rurik Hawktongue and Ketil Forgeroot lie on the old battlefield a day after the ambush (<code>h1-su9-loss</code>). Every other corpse and every bone keeps the sign it has. A body in its coffin is not drawn, so the mark goes with the burial.', [
  ('now', 'A dark red <code>%</code>. Goods under a body make its ground grey, and then it is darker still.', '', '', False),
  ('1A', 'The dwarf\'s face, dark red.', 'It says at once that this was one of us.', 'A wounded dwarf is a light red face. At night, dimmed, the two are close to one another.', False),
  ('1B', 'A white <code>%</code> on red ground.', 'Seen first of everything on the picture, by day and by night. It stays a corpse, and nothing else that lies still has a red ground.', 'The flash of a blow is red too, though it lasts a moment and has a creature on it.', True),
  ('1C', 'A white face on red ground.', 'As clear as B, and one of us.', 'It looks like a dwarf who stands there and is being hit.', False),
 ]),
 ('2', 'Skulls', 'skulls', (266, 72, 466, 292),
  'The evening of autumn 15 in the second year: a squad stands in the storeroom, skulls lie at both ends of it (<code>h1-au15y2</code>). A giant\'s skull and knuckle change with the rest.', [
  ('now', 'The filled face <code>☻</code>, bone white.', '', '', False),
  ('2A', 'The same face, darker.', 'The smallest change. It no longer shines among the living.', 'It is a face still, and at night a grey one, like a child.', False),
  ('2B', '<code>Ω</code>, bone white.', 'It has the outline of a skull, and is no face.', 'A statue has the same sign. Statues stand in rooms and are in the colour of their stone; one of white marble beside a skull would look the same.', True),
  ('2C', '<code>°</code>, bone white.', 'Nothing else has the sign.', 'Small. A skull that has to be buried would be missed on the plain.', False),
  ('2D', '<code>ö</code>, bone white.', 'Two eyes over a round head, and as large as the other goods.', 'Close to <code>Ö</code>, which is a pot, and a nest in a tree.', False),
 ]),
 ('3', 'Who carries an artifact', 'hall', (312, 136, 488, 248),
  'The hearth hall of <code>big0</code> at night. The three bearers stand at (72,45), (74,45) and (73,46): in the enlarged part the two ends of the row under the three green faces, and one below and between them. A fourth is at the top right of the wide picture.', [
  ('now', 'The dark gold ground, brown on the brown of the hall.', '', '', False),
  ('3A', 'The ground of the place, the face in gold.', 'Quiet, and nothing is added to the floor.', 'A dwarf in need is a yellow face, and the two yellows are the same to the eye. Gold on the tan of the hall is weak.', False),
  ('3B', 'A black face on bright gold ground.', 'All four are found at a glance. A foe who carries an artifact has a gold ground already, with a red letter: gold ground would mean an artifact for both.', 'The face no longer says who is wounded, asleep or a soldier. Look and Units still do.', True),
  ('3C', 'A gold face on black.', 'It stands out of the hall.', 'On any black floor it is a dwarf in need, as in A.', False),
  ('3D', 'The dwarf\'s own colour on violet.', 'The only one that keeps the colours of the wounded, the sleeping and the soldiers.', 'Violet has nothing to do with gold, and it is the colour of a dwarf with an idea. Blue on violet is weak.', False),
 ]),
 ('4', 'The restless dead', 'undead', (290, 110, 506, 270),
  'Eight in the evening, autumn of the third year, run on from <code>h1-au3y3-home</code>. Two of the five are in the picture: one above the small pool, one right of the pond.', [
  ('now', 'A grey <code>Z</code> among grey bones.', '', '', False),
  ('4A', 'The pale white of the wights.', 'One colour for all who rise.', 'The bones are white as well. In a barrow that colour is alone; here it is not.', False),
  ('4B', 'The yellow green of a named one.', 'No bone has the colour.', 'It is the mark of the captain who rises, who would lose it. Among yellow flowers it is weak.', False),
  ('4C', 'The pale white on green ground.', 'The clearest shape of the four.', 'A ground of its own says something about a creature elsewhere; here it would only say look here.', False),
  ('4D', 'The red of every foe.', 'Red letter, foe: the rule the Legend gives, and it holds here. No bone is red.', 'The dead lose a colour of their own, and a raider and a dead man are told apart by the letter alone.', True),
 ]),
 ('5', 'The wood that shines', 'grove', (270, 104, 470, 294),
  'The lanternwoods of the second cavern (<code>h1-cav3</code>). An idea, not a fault. The light is for the eye: nothing else in the game changes.', [
  ('now', 'Gold trees on dark ground.', '', '', False),
  ('5A', 'What grows and lies within three tiles is lighter and warmer.', 'Soft, and no ground is added.', 'One has to know of it to see it.', False),
  ('5B', 'A warm ground that fades over three tiles.', 'A light in the dark, seen from the far side of the cavern.', 'It lies over magma too, as here at the edge, and tints it a little.', True),
  ('5C', 'A warm ground under the trees and the tiles next to them.', 'Small, and the same as a lamp lights.', 'Square patches rather than a light.', False),
 ]),
 ('6', 'Loads of clay and peat', 'load', (176, 84, 312, 184),
  'From T-1735, point 13: a load on the floor has the double wave of water and magma. The first store of the hall (<code>h1-sp1</code>).', [
  ('now', 'The double wave, in the colour of the earth.', '', '', False),
  ('6A', '<code>ð</code>, the sign of a bag.', 'A load is what somebody carries.', 'It says bag, and there are bags in the same store.', False),
  ('6B', '<code>:</code>, the sign of ash, salt and nitre.', 'Loose stuff has one sign.', 'Thin on a floor with a tint.', False),
  ('6C', '<code>∩</code>, a heap.', 'Clear at any size, and its colour tells clay from peat.', 'A beehive and a nest box have the sign, both buildings of a yard.', True),
 ]),
]

CSS = '''
:root { --bg:#f6f3ee; --fg:#23201c; --muted:#6b645a; --rule:#ddd5c8; --panel:#fffdf9; --accent:#9a4a1c; --ok:#3f6b3a; --code:#ece5d9; color-scheme: light; }
@media (prefers-color-scheme: dark) { :root { --bg:#17150f; --fg:#ebe5da; --muted:#a69d8f; --rule:#3a352c; --panel:#1f1c16; --accent:#e08a52; --ok:#8cc083; --code:#2c2820; color-scheme: dark; } }
* { box-sizing: border-box; }
body { margin:0; background:var(--bg); color:var(--fg); font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif; }
main { max-width:1620px; margin:0 auto; padding:36px 24px 80px; }
h1,h2,.letter,th { font-family: ui-monospace,"Cascadia Mono",Menlo,Consolas,monospace; }
h1 { font-size:28px; margin:0 0 12px; } h2 { font-size:20px; margin:52px 0 8px; padding-top:14px; border-top:1px solid var(--rule); }
p { max-width:920px; margin:0 0 12px; } .muted { color:var(--muted); }
code { font-family: ui-monospace,Menlo,Consolas,monospace; font-size:.9em; background:var(--code); padding:1px 5px; border-radius:4px; }
.opts { display:grid; grid-template-columns:repeat(auto-fill,minmax(min(100%,762px),1fr)); gap:16px; align-items:start; }
.card { background:var(--panel); border:1px solid var(--rule); border-radius:8px; padding:12px; min-width:0; }
.card.pick { border:2px solid var(--ok); } .card p { margin:4px 0; font-size:15px; }
.letter { font-weight:700; font-size:16px; } .tag { background:var(--ok); color:var(--panel); font-size:12px; border-radius:4px; padding:1px 8px; margin-left:8px; }
img { display:block; max-width:100%; height:auto; image-rendering:pixelated; border-radius:4px; margin:8px 0 0; background:#000; }
.wrap { overflow-x:auto; } table { border-collapse:collapse; font-size:15px; background:var(--panel); } th,td { text-align:left; padding:7px 12px; border:1px solid var(--rule); vertical-align:top; }
a { color:var(--accent); }
'''

def card(name, box, o):
    letter, what, pro, con, pick = o
    head = 'Now' if letter == 'now' else letter
    tag = '<span class="tag">my suggestion</span>' if pick else ''
    say = f'<p><b>For:</b> {pro}</p><p><b>Against:</b> {con}</p>' if pro else ''
    return f'<div class="card{" pick" if pick else ""}" id="o{letter if letter != "now" else name + "-now"}"><div class="letter">{head}{tag}</div><p>{what}</p>{say}{pic(name, letter, box)}</div>'

rows = ''.join(f'<tr><td><a href="#p{n}">{n}. {t}</a></td><td>{", ".join(o[0] for o in opts if o[0] != "now")}</td><td><b>{next(o[0] for o in opts if o[4])}</b> {next(o[1] for o in opts if o[4])}</td></tr>' for n, t, _, _, _, opts in POINTS)
body = ''.join(f'<h2 id="p{n}">{n}. {t}</h2><p>{lead}</p><div class="opts">{"".join(card(name, box, o) for o in opts)}</div>' for n, t, name, box, lead, opts in POINTS)
html = f'''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Things that look alike on the ASCII map: mock-ups (Deepholm, 2026-12-26)</title><style>{CSS}</style></head><body><main>
<h1>Things that look alike on the ASCII map</h1>
<p>Mock-ups for T-1730, from play-test 50. Nothing here is in the game. Each picture is a frame of the game's own renderer from a real save, with one thing drawn otherwise. The upper picture of a card is as large as in play in a 1920 by 1080 window; the lower is a part of it, three times as large.</p>
<p>Name one letter for each point, such as "1B, 2B, 3B", or "now" to leave it.</p>
<div class="wrap"><table><tr><th>Point</th><th>Options</th><th>My suggestion</th></tr>{rows}</table></div>
{body}
</main></body></html>
'''
open(OUT, 'w').write(html); print(OUT, len(html) // 1024, 'KB')
