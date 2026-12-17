# Builds reports/designs/2026-12-17-world-map-size.html from out/t-owner-worldmap-shots/webp (not for master).
import base64, os, sys

root = sys.argv[1] if len(sys.argv) > 1 else '.'
W = os.path.join(root, 'out/t-owner-worldmap-shots/webp')


def img(name, alt, width=None):
    with open(os.path.join(W, name + '.webp'), 'rb') as f:
        data = base64.b64encode(f.read()).decode()
    style = f' style="width:{width}px"' if width else ''
    return f'<img src="data:image/webp;base64,{data}" alt="{alt}"{style}>'


OPTIONS = [
    ('now', 'Now: Interface size 1.5', '24 px cells, 80 columns, letters 24 px (the font at 3x)',
     'What the owner sees.', 'Big letters; the world map falls back to its 80-column layout and shows about 40% of the world.'),
    ('A', 'A: 16 px cells', '120 columns, letters 16 px (the font at 2x; this is Auto today)',
     'Crisp letters at a whole scale, a size that already exists.', 'Only a third smaller than now; the bars and buttons are still chunky.'),
    ('B', 'B: 14 px cells', '137 columns, letters 14 px (the font at 1.75x)',
     'About 40% smaller than now and still easy to read; more map beside every panel.', 'Not a whole scale, so letter strokes are slightly uneven close up; a new size level.'),
    ('C', 'C: 12 px cells', '160 columns, letters 12 px (the font at 1.5x)',
     'Half the size of now; the most map and the most columns.', 'Smallest to read; strokes uneven; long lines in wide panels.'),
    ('D', 'D: 12 px cells, crisp 8 px letters', '160 columns, letters 8 px (the font at 1x, centred in the cell)',
     'Sharp pixel letters, no scaling.', 'Letters tiny and widely spaced ("l e t t e r - s p a c e d"); hard to read in long text.'),
]

css = '''
body{background:#15151a;color:#ddd;font:15px/1.45 system-ui,sans-serif;margin:24px;max-width:1960px}
h1{font-size:24px}h2{font-size:20px;margin-top:40px;border-top:1px solid #444;padding-top:16px}
h3{font-size:16px;color:#bbb}img{display:block;max-width:100%;margin:6px 0 14px;image-rendering:pixelated;border:1px solid #333}
table{border-collapse:collapse;margin:10px 0}td,th{border:1px solid #444;padding:6px 10px;text-align:left;vertical-align:top}
.pro{color:#8c8}.con{color:#d88}.note{color:#aaa}code{color:#fc6}
'''

out = ['<!DOCTYPE html><html><head><meta charset="utf-8"><title>Interface size at 1920 x 1080</title>',
       f'<style>{css}</style></head><body>',
       '<h1>Interface and world map size at 1920 &times; 1080 (owner, 2026-12-17)</h1>',
       '<p>Every picture is the real game drawn at a maximised Chrome window on a 1920 &times; 1080 screen '
       '(1920 &times; 950 px of page; full size, 1 picture px = 1 screen px). Graphics mode, seed <code>deep-9646-1</code>, '
       'the fortress at Coldpool on day 1 with Build open, and the world map and New world screens. Each option is applied to '
       'every screen. The map art itself (trees, dwarves) is the same in all options; only the interface\'s cell size changes.</p>',
       '<h2>Why it is so big now</h2><ul>',
       '<li><b>The owner\'s Interface size is set to a fixed 1.5</b> (24 px cells), stored in the browser. With <code>Auto</code> '
       'a 1920 &times; 1080 screen gets 16 px cells (Auto takes the largest level of 1 or more that leaves 100 &times; 56 cells; 24 px needs a '
       '2400 &times; 1344 px window). A fixed level stays as long as the large-text grid of 52 &times; 26 cells fits, so 1.5 holds at 1920 &times; 1080. '
       'A fixed level is set in Settings &rsaquo; Interface size, or by <code>Ctrl+&uarr;</code> / <code>Ctrl</code>+wheel on the glyph-mode fortress.</li>',
       '<li><b>Not the Windows scale.</b> The cells are fitted in device pixels, so 100%, 125% and 150% give the same cell size on this screen '
       '(checked on the live site: 16 px with Auto at all three).</li>',
       '<li><b>Not T-1328.</b> At 24 px the grid is 80 &times; 38, below T-1328\'s 100 &times; 40 large layout, so the world map uses the old '
       '80-column layout: 43 columns of map and a 36-column panel.</li>',
       '<li><b>Text is the cell.</b> Every letter is the 8 px bitmap font drawn in a square cell. Whole scales give 8, 16 or 24 px letters; '
       '12 and 14 px letters need a scale of 1.5 or 1.75 (B, C), or the 8 px font inside a bigger cell (D).</li></ul>',
       '<h2>The options</h2><table><tr><th></th><th>Size</th><th>Pro</th><th>Con</th></tr>']
for key, title, size, pro, con in OPTIONS:
    out.append(f'<tr><td><b>{title}</b></td><td>{size}</td><td class="pro">{pro}</td><td class="con">{con}</td></tr>')
out.append('</table>')
out.append('<p>World map in A to D: the whole world fills the map\'s height (14 px a region in a maximised window, 16 px full screen), '
           'the site panel beside it up to 64 columns, the two centred. New world\'s preview shows the whole world the same way.</p>')
out.append('<p><b>Recommendation: B</b> (14 px). Much smaller than now, still easy to read, and the whole world on screen. '
           'C if the owner wants it smaller still. Whichever is picked, the build makes it the <code>Auto</code> size at 1920 &times; 1080 '
           'and resets a stored fixed Interface size to Auto once, so the owner\'s 1.5 does not keep the big text.</p>')

out.append('<h2>Text close up (bottom of the fortress screen, shown at 2x)</h2>')
for key, title, *_ in OPTIONS:
    out.append(f'<h3>{title}</h3>' + img(f'text-fort-{key}', f'{title} status lines'))
out.append('<h2>World map panel text (1x)</h2>')
for key, title, *_ in OPTIONS:
    out.append(f'<h3>{title}</h3>' + img(f'text-map-{key}', f'{title} site panel'))

for key, title, size, pro, con in OPTIONS:
    out.append(f'<h2>{title}</h2><p>{size}. <span class="pro">Pro: {pro}</span> <span class="con">Con: {con}</span></p>')
    out.append('<h3>Fortress, Build open</h3>' + img(f'fortBuild-{key}-1', f'{title} fortress'))
    out.append('<h3>World map</h3>' + img(f'map-{key}-1', f'{title} world map'))
    out.append('<h3>New world</h3>' + img(f'gen-{key}-1', f'{title} new world'))
    out.append('<h3>Main menu (middle of the screen)</h3>' + img(f'menu-{key}-1', f'{title} menu'))
    out.append('<h3>Fortress at Windows scale 125% (CSS 1536 &times; 740; the same cells in device px)</h3>' + img(f'fort-{key}-1.25', f'{title} fortress at 125%'))
    if key == 'B':
        out.append('<h3>World map at 125%</h3>' + img('map-B-1.25', 'B world map at 125%'))

out.append('<p class="note">Mock-up code: branch <code>t-owner-worldmap-mockups</code>, <code>test/mockups/t-owner-worldmap/</code> '
           '(source patches switched per picture; not for master).</p></body></html>')

dest = os.path.join(root, 'reports/designs/2026-12-17-world-map-size.html')
with open(dest, 'w', encoding='utf-8') as f:
    f.write('\n'.join(out))
print(dest, os.path.getsize(dest))
