# T-1647, NOT FOR MASTER: python3 page.py <pictures> <out.html> <shots dir>; the head's style is read from an earlier page.
import base64, io, re, sys
from PIL import Image
D, OUT, SHOTS, STYLE = sys.argv[1:5]
def img(name, box=None, alt='', shot=None):
    i = Image.open(f'{D}/{name}.png').convert('RGB')
    if box: i = i.crop(box)
    if shot: i.save(f'{SHOTS}/{shot}.png')
    b = io.BytesIO(); i.save(b, 'WEBP', lossless=True, quality=100, method=6)
    return f'<img class="px" width="{i.width}" height="{i.height}" alt="{alt}" src="data:image/webp;base64,{base64.b64encode(b.getvalue()).decode()}">'
def card(letter, title, good, bad, pics, pick=False, more=''):
    return f'<div class="card{" pick" if pick else ""}"><div class="label">{letter} · {title}{"<span class=tag>my suggestion</span>" if pick else ""}</div><p class="what"><b>Good:</b> {good}</p><p class="what"><b>Bad:</b> {bad}</p>{more}{pics}</div>'
P = lambda n: (1410, 0, 1920, n)
G = lambda n: (1340, 0, 1920, n)
fig = lambda i, c: f'<figure>{i}<figcaption>{c}</figcaption></figure>'
row = lambda *f: '<div class="row">' + ''.join(f) + '</div>'
S = []
full = lambda i: f'<div class="full">{i}</div>'
S.append('''<h2><span class="num">1</span>The far map</h2><p>Opened from the panel. It shows the hall, the places it knows of, how many days each is away, and how far the dwarves can walk.</p>''')
S.append(card('B', 'Close up', 'The names and the days stand on the map itself, and the marks are big enough to tell apart.', 'It shows only the land round the hall, not the whole world.', img('map-B-graphics', (80, 0, 1920, 1080), 'The far map, close up', '1-far-map-B') + fig(img('map-B-glyphs', (80, 0, 1920, 1080), 'The same in ASCII mode'), 'The same in ASCII mode.'), True))
S.append(card('A', 'The world map as it is now', 'The least new: the same map as at the start of a game, the whole world in view.', 'The marks are tiny, there is no room for names, and most of the map is out of reach.', img('map-A-graphics', (0, 0, 1560, 1075), 'The world map as it is')))
S.append(card('C', 'Drawn by hand', 'The most charming, and it shows only the land the hall has heard of.', 'A look of its own to draw and keep up, it is harder to read the land, and ASCII mode cannot have it.', img('map-C-graphics', (80, 0, 1920, 1080), 'A map drawn on parchment')))
S.append('''<h2><span class="num">2</span>The panel "Our raids"</h2><p>The side panel in the hall: who is away, the places to go to, and the tales of past raids.</p>''')
S.append(card('B', 'One page', 'Everything at a glance: who is away on top, a line for each place, the last tales below.', 'It is full. With many places it has to scroll, and old tales need a page of their own.', row(fig(img('panel-B-graphics', P(600), 'One page', '2-panel-B'), 'Graphical mode.'), fig(img('panel-B-glyphs', G(620), 'One page in ASCII mode'), 'ASCII mode.')), True))
S.append(card('A', 'Three tabs', 'Room for more about every place, and it grows well.', 'You see one part at a time: from the places you cannot see who is away.', row(fig(img('panel-A1-graphics', P(605), 'Places'), 'Places.'), fig(img('panel-A2-graphics', P(370), 'Away'), 'Away.'), fig(img('panel-A3-graphics', P(270), 'Tales'), 'Tales.'))))
S.append(card('C', 'By what the hall lacks', 'It answers "what is this raid for" before anything else.', 'A place that holds nothing we lack sinks to the bottom, and one place can stand under several headings.', img('panel-C-graphics', P(560), 'By what the hall lacks')))
S.append('''<h2><span class="num">3</span>The send screen</h2><p>Who goes, sneak or storm, what to take first, when to turn back. The game then tries the fight out twelve times and shows how it went, and what is lost if nobody comes home.</p>''')
S.append(card('B', 'One wide window', 'All of it in view at once, read from left to right, with every dwarf and his gear. The worst case has its own red box.', 'It covers the hall, and it is a lot to look at the first time.', img('send-B-graphics', (68, 232, 1852, 846), 'One wide window', '3-send-B')
  + '<p class="what">Three more moments:</p>' + row(fig(img('send-B5-graphics', (1254, 315, 1845, 836), 'Five fights tried'), 'The boxes fill in one by one: five of twelve tried. Green is won, yellow turned back, red lost.'), fig(img('send-Bno-graphics', (1254, 315, 1845, 836), 'Refused'), 'When they cannot be sent, the reason stands where the date was.'), fig(img('send-odds-graphics', (520, 500, 1390, 600), 'Bad odds'), 'When the odds are bad, the game asks once more.'))
  + '<p class="what">The same in ASCII mode:</p>' + full(img('send-B-glyphs', (0, 180, 1920, 890), 'The same in ASCII mode')), True))
S.append('<div class="row">' + card('A', 'In the side panel', 'The hall stays in view, and it looks like every other panel.', 'Cramped: no gear beside the names, and the worst case is easy to miss.', img('send-A-graphics', P(510), 'In the side panel')) + card('C', 'Two steps', 'Calm: two short questions, one after the other.', 'You cannot see the odds change while you choose who goes. You have to go back and forth.', row(fig(img('send-C1-graphics', (545, 288, 1360, 772), 'Step one'), 'First: who goes.'), fig(img('send-C2-graphics', (545, 288, 1360, 772), 'Step two'), 'Then: what they do.'))) + '</div>')
S.append('''<h2><span class="num">4</span>The tale viewer</h2><p>When they are home you can watch the fight again. It is over, so you can only look, and the screen must say so at a glance.</p>''')
S.append(card('A', 'The map view in a brass frame', 'It works like the game you know: the same map, with look and follow. The tale is beside it and the frame says it is past.', 'The words are small beside the picture.', full(img('tale-A-graphics', None, 'The map view in a brass frame', '4-tale-A')) + '<p class="what">The same in ASCII mode:</p>' + full(img('tale-A-glyphs', None, 'The same in ASCII mode')), True))
S.append(card('B', 'A book', 'The best to read, and nobody can take it for the present.', 'The picture is half as big, and there is no room for how each dwarf is doing.', full(img('tale-B-graphics', None, 'A book'))))
S.append(card('C', 'Pictures along the foot', 'The widest picture, and you click on a moment to jump to it.', 'Only one line of the tale at a time, and the map is less tall. ASCII mode would have to do without the small pictures.', full(img('tale-C-graphics', None, 'Pictures along the foot'))))
S.append('''<h2><span class="num">5</span>The marks of the places</h2><p>On the left as they are drawn on the close map (32 pixels), on the right as they are drawn in lists (14 pixels). A page zoomed to 100% shows them at their true size.</p>''')
S.append(card('A', 'The place itself', 'You see what it is without learning anything: a cave, a tent, a tower.', 'The green mound is faint on green land, and in a list they are small.', img('marks-A', None, 'The place itself', '5-marks-A') + fig(img('markmap-A', None, 'On the map'), 'On the map.'), True))
S.append(card('B', 'Round plates', 'The easiest to find on any land, and clear in a list.', 'You have to learn the signs, and they look like buttons, not like part of the world.', img('marks-B', None, 'Round plates') + fig(img('markmap-B', None, 'On the map'), 'On the map.')))
S.append(card('C', 'Who lives there', 'Nothing new to draw: the game\'s own creatures.', 'They are lost on the map and in lists, and a mark that shows the foe gives away what scouts should find out.', img('marks-C', None, 'Who lives there')))
S.append('<p>ASCII mode has one letter for each kind, whichever you choose: <code>○</code> beast cave, <code>^</code> bandit camp, <code>¥</code> goblin camp, <code>π</code> goblin hold, <code>Ω</code> old hall, <code>Θ</code> barrow field, <code>*</code> lair, <code>⌂</code> steading, <code>?</code> only heard of.</p>')
style = re.search(r'<style>.*?</style>', open(STYLE).read(), re.S).group(0).replace('</style>', '''
  main { max-width: none; padding: 32px 16px 80px; } .card { margin: 16px 0; width: fit-content; max-width: 100%; overflow-x: auto; }
  .card img { max-width: none; height: auto; } .card .what { max-width: 1000px; font-size: 15px; margin: 4px 0; }
  .row { display: flex; flex-wrap: wrap; gap: 16px; align-items: flex-start; } .row .card { margin: 0; } figure { margin: 8px 0 0; max-width: 100%; overflow-x: auto; } .row figure { margin: 0; } figcaption { max-width: 580px; }
  .card:has(.full) { overflow: visible; } .full { overflow-x: auto; width: 100vw; margin: 6px 0 6px -29px; } .card.pick .full { margin-left: -30px; } .full img { border-radius: 0; }
</style>''')
glance = [('1', 'The far map', 'B, close up'), ('2', 'The panel "Our raids"', 'B, one page'), ('3', 'The send screen', 'B, one wide window'), ('4', 'The tale viewer', 'A, the map view in a brass frame'), ('5', 'The marks', 'A, the place itself')]
html = f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Our raids: mock-ups (Deepholm design, 2026-12-25)</title>
{style}
</head>
<body>
<main>
<div class="prose">
<div class="eyebrow">Design · for the owner to choose · 2026-12-25</div>
<h1>Our raids: what they could look like</h1>
<p class="lede">The hall is to send its own dwarves to far places, to fetch what it lacks. This page shows five things to choose the look of. My suggestion comes first in each and has a green edge.</p>
<p class="meta">To choose, answer with a number and a letter, such as "1: B, 2: A". The pictures are drawn by the game at 1920 wide and shown at true size. The places, names and numbers are made up, and do not all belong to the same day.</p>
</div>
<div class="table-wrap"><table><tr><th>#</th><th>What</th><th>My suggestion</th></tr>{''.join(f'<tr><td>{a}</td><td>{b}</td><td>{c}</td></tr>' for a, b, c in glance)}</table></div>
{chr(10).join(S)}
</main>
</body>
</html>
'''
open(OUT, 'w').write(html); print(len(html))
