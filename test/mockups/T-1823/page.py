"""The page and the single pictures: python3 page.py <frames> <page.html> <shots> (frames: what run.mjs wrote)."""
import base64, io, os, re, sys
from PIL import Image
SRC, PAGE, SHOTS = sys.argv[1:4]
OLD = 'reports/designs/2026-12-26-ascii-alike-mockups.html'
css = re.search(r'<style>(.*?)</style>', open(OLD).read(), re.S).group(1)

def pic(name, box, alt):
    im = Image.open(f'{SRC}/{name}.png').convert('RGB').crop(box)
    best = None
    for kw in ({'lossless': True, 'quality': 95, 'method': 6},):
        b = io.BytesIO(); im.save(b, 'WEBP', **kw); best = b.getvalue()
    return f'<img width="{im.width}" height="{im.height}" alt="{alt}" src="data:image/webp;base64,{base64.b64encode(best).decode()}">'

def shot(out, name, x, y, w=900, h=600):
    im = Image.open(f'{SRC}/{name}.png').convert('RGB').crop((x, y, x + w, y + h))
    if im.width != 900: im = im.resize((900, round(im.height * 900 / im.width)), Image.NEAREST)
    b = io.BytesIO(); im.save(b, 'WEBP', lossless=True, quality=95, method=6)
    for q in (92, 88, 82, 75, 68):
        if len(b.getvalue()) < 195_000: break
        b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6)
    open(f'{SHOTS}/{out}.webp', 'wb').write(b.getvalue()); print(out, im.size, len(b.getvalue()) // 1024, 'KB')

VIEW = (0, 240, 1590, 990); HALF = (830, 360, 1590, 960); CLOSE = (640, 130, 1400, 670); HIVE = (650, 150, 1410, 750)

def way(letter, key, title, pick, lead, words):
    v = lambda s, size, box, alt: pic(f'meadow-{key}-{s}-{size}', box, alt)
    small = ''.join(f'<div class="card"><p><b>{t}</b></p>{p}</div>' for t, p in (
        ('Autumn, as large as in play', v('autumn', 'view', HALF, f'{letter}, the meadow in autumn')),
        ('A beehive being placed, spring', pic(f'hive-{key}', HIVE, f'{letter}, a beehive being placed')),
        ('Spring, zoomed in twice as far', v('spring', 'close', CLOSE, f'{letter}, close, in spring')),
        ('Autumn, zoomed in twice as far', v('autumn', 'close', CLOSE, f'{letter}, close, in autumn'))))
    tag = '<span class="tag">my pick</span>' if pick else ''
    return f'<h3 id="{letter}"><span class="letter">{letter}</span> {title}{tag}</h3><p>{lead}</p><p>{words}</p><div class="card{" pick" if pick else ""}"><p><b>Spring, as large as in play</b></p>{v("spring", "view", VIEW, f"{letter}, the meadow in spring")}</div><div class="opts" style="margin-top:16px">{small}</div>'

def garden(letter, title, pick, lead, cost, pics):
    tag = '<span class="tag">my pick</span>' if pick else ''
    cards = ''.join(f'<div class="card{" pick" if pick else ""}" style="margin-top:12px"><p><b>{t}</b></p>{pic(n, b, f"{letter}, {t}")}</div>' for t, n, b in pics)
    return f'<h3 id="{letter}"><span class="letter">{letter}</span> {title}{tag}</h3><p>{lead}</p><p><b>To build:</b> {cost}</p>{cards}'

rows = [
 ('<a href="#a">A. Flowers one can see</a>', '<b>A1</b> single flowers, <b>A2</b> drifts, <b>A3</b> clumps', '<b>A2.</b> The only one that shows from the usual zoom, and it makes a meadow.'),
 ('<a href="#b">B. A garden</a>', '<b>B1</b> kitchen garden, <b>B2</b> hall garden, <b>B3</b> garden below', '<b>B2</b> first. Then B1&rsquo;s beds and B3&rsquo;s moss as things to put in the same zone.'),
]
table = ''.join('<tr>' + ''.join(f'<td>{c}</td>' for c in r) + '</tr>' for r in rows)

page = f'''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Flowers one can see, and a garden: mock-ups (Deepholm, 2026-12-27)</title><style>{css}
h3 {{ font-size:18px; margin:36px 0 6px; }} li {{ max-width:900px; margin:0 0 6px; }}
</style></head><body><main>
<h1>Flowers one can see, and a garden</h1>
<p>Mock-ups for T-1823, from play-test 60. Nothing here is in the game. The pictures are frames of the game&rsquo;s own renderer, from the hall of that play-test in its fourth year, with the new things drawn in. They are as large as in play in a 1920 by 1080 window, unless it says otherwise.</p>
<p>Name one letter for each point, such as &ldquo;A2, B2&rdquo;, or &ldquo;now&rdquo; to leave it. The gardens can also be had together.</p>
<div class="wrap"><table><tr><th>Point</th><th>Options</th><th>My suggestion</th></tr>{table}</table></div>

<h2 id="a">A. Flowers one can see</h2>
<p>This is the meadow today. There are flowers in it: a few blue-grey pixels each, right of the middle. A beehive needs three of them within six tiles.</p>
<div class="opts"><div class="card"><p><b>Now</b>, as large as in play</p>{pic('meadow-now-spring-view', HALF, 'The meadow today, in spring')}</div><div class="card"><p><b>Now</b>, zoomed in twice as far</p>{pic('meadow-now-spring-close', CLOSE, 'The meadow today, close')}</div></div>
{way('A1', 'single', 'Single flowers, larger', False, 'The same flowers on the same tiles, drawn large enough to see, in two or three colours for each land and season.', '<b>Bees:</b> as now, 3 flowers in reach. The build panel counts them, here 3. <b>To build:</b> small. Nothing changes but the picture. In a forest flowers stay as rare as they are, about one grass tile in a hundred, so most of the meadow stays plain and most places are still wrong for a hive.')}
{way('A2', 'drift', 'Drifts that make a meadow', True, 'Many small flowers in patches, each patch mostly of one colour, thin at its edges. Another colour comes with each season. Sheep leave a bare track through them.', '<b>Bees:</b> counted in tiles, 12 in reach, here 19. On this map a hive would find enough on about half of the grass, against a tenth today. That is kinder than now, and the number can be raised. <b>To build:</b> medium. Flowers move to other tiles in old saves too, so a hive that had enough may have to be moved once, and the bees&rsquo; number must be measured in every land.')}
{way('A3', 'clump', 'Few, large clumps', False, 'About as rare as today, but each a low cushion full of blooms, as large as a shrub.', '<b>Bees:</b> 2 clumps in reach, here 3. <b>To build:</b> small to medium. Easy to count and to aim a hive at, but a clump can be taken for a berry bush, and in autumn it is mostly a green lump.')}
<h3>While a beehive is placed</h3>
<p>All three do the same. A pale gold line goes round the hive&rsquo;s reach, the flowers inside it light up, and the build panel says &ldquo;In reach: 19 tiles in flower. Bees need 12.&rdquo;, in gold when it is enough and red when it is not. It costs little and is worth having with any of them.</p>
<h3>The letters</h3>
<p>A1 and A3 leave the letter display as it is: a coloured star for a flower. With A2 the stars stand in drifts too, in the colour of the flower, on the same tiles as in the picture view. While a hive is placed, the ground of those in reach turns gold.</p>
<div class="opts"><div class="card"><p><b>Now</b>, and with A1 and A3</p>{pic('letters-now', (780, 330, 1540, 800), 'The letter display today')}</div><div class="card pick"><p><b>With A2</b>, a hive being placed on the right</p>{pic('letters-hive', (780, 330, 1540, 800), 'The letter display with drifts')}</div></div>

<h2 id="b">B. A garden</h2>
<p><b>What it is for.</b> A hall can be made grand below ground, and nothing says so at its door. A garden is a room without a roof: a place to sit on a summer evening, and something to lose.</p>
<ul>
<li><b>Making one.</b> A new kind of zone, <i>garden</i>: <code>z</code>, one key, drag. Bench, statue, lantern, hedge and fence come from the build menu and stand in it like furniture. A path is a paved floor, as now. In the zone&rsquo;s panel one picks what the beds grow, as for a field.</li>
<li><b>What grows.</b> Flowers of the land, and clipped bushes. Kitchen crops, if wanted. Below ground moss and pale mushrooms.</li>
<li><b>Who sits there, and when.</b> Whoever has a free hour goes to the best seat near by, as today, and by day in fair weather a garden seat counts. In summer they stay after sunset if there is a lantern. The idle wander there and talk. Nobody goes in rain, snow, or an alarm.</li>
<li><b>What it asks.</b> Seed, picked from a wild meadow or bought. A planter&rsquo;s hours, taken from the fields: a garden left alone goes back to grass. No watering, as fields have none.</li>
<li><b>What threatens it.</b> It lies outside the doors. Sheep eat the flowers unless there is a hedge or a fence. The iron boar roots it up as it does a field. Frost takes the flowers, and they come again in spring. Bandits camp in it and trample the beds. Whoever planted it minds.</li>
<li><b>What it gives.</b> The garden has a quality like any room, bare to royal, from the same sum: what stands in it, how large it is, and half as much again if a hedge or wall closes it. A sit there helps as a sit in a room of that quality does. There are a few new thoughts, stronger ones at evening.</li>
<li><b>What it ties to.</b> Its flowers count for bees. The harvest fire is lit there if there is room. Kin who come to a grave sit a while, and a grave in the garden is visited like one in the tomb. The Thane may wish for a bench under the sky, or a finer garden.</li>
</ul>
<p>So there is one new number, how long a bed lasts without a planter. All the rest use sums the game has.</p>
{garden('B1', 'A kitchen garden', False, 'Beds edged with planks, a path between them, beans on poles, leeks, cabbages, pumpkins and strawberries, a row of lavender by two hives, a wooden bench along a woven fence. It feeds the hall and is lovely by the way.', 'medium to large. The beds can be small fields inside the garden. New are the fence, the bench, the plank edges and three plants. A risk: a player asks why not simply lay a field.', [('A summer day', 'b1-day', (0, 14, 1590, 760))])}
{garden('B2', 'A hall garden', True, 'A clipped hedge, paths of pale stone that meet at a statue, four beds of flowers, bushes in stone tubs, stone benches and lanterns. It gives nothing to eat. It is the hall&rsquo;s pride, and the one that differs most from what the game has.', 'large. New are the garden zone, the hedge, the bench, the flower beds and the bushes. The statue, the lanterns and the paving are there already.', [('A summer day', 'b2-day', (0, 14, 1590, 760)), ('The same garden late on a summer evening, with dwarves sitting there', 'b2-evening', (0, 14, 1590, 760)), ('The middle of it, twice as large', 'c-b2-evening', (150, 180, 1500, 960))])}
{garden('B3', 'A garden below, by the cave', False, 'A room with a window on the cave: moss, a pool with a stone rim, pale mushrooms, a bench and a lantern. The room was there and has been made two tiles wider. No frost, no sheep, no season; what comes through the window is another matter.', 'medium, once the garden zone is there. Moss, water and lanterns are in the game. New are the pale mushrooms, the rim of the pool and the moss cushions. It needs water brought to it, which is a job of its own.', [('A summer day, which one does not notice down here', 'b3-day', (0, 60, 1590, 806)), ('The room, twice as large', 'c-b3', (0, 0, 1320, 1010))])}

<h2>What would be hard</h2>
<ul>
<li><b>Hedge and fence.</b> They must join at corners and ends, stop sheep but not dwarves, and not hide who sits behind them. This is most of the drawing work.</li>
<li><b>The drifts and the bees.</b> The number that is right in a forest is too easy on a grassland. It has to be measured land by land.</li>
<li><b>Going outside.</b> Dwarves who sit in the garden at night are the first that a raid meets. That is a good story once and a nuisance the tenth time, so an alarm must bring them in at once.</li>
</ul>
<p><b>The order I would build it in:</b> A2 with the light round a beehive; then the garden zone with bench, beds and hedge as in B2; then B1&rsquo;s kitchen beds and B3&rsquo;s moss and mushrooms as more things to put in it.</p>
</main></body></html>'''
open(PAGE, 'w').write(page); print('page', len(page) // 1024, 'KB')

os.makedirs(SHOTS, exist_ok=True)
shot('a-now-spring', 'meadow-now-spring-view', 690, 390); 
for l, k in (('a1', 'single'), ('a2', 'drift'), ('a3', 'clump')):
    shot(f'{l}-spring', f'meadow-{k}-spring-view', 690, 390); shot(f'{l}-autumn', f'meadow-{k}-autumn-view', 690, 390)
    shot(f'{l}-hive', f'hive-{k}', 512, 130, 900, 620)
shot('a2-letters', 'letters-hive', 640, 330)
shot('b1-day', 'b1-day', 560, 130); shot('b2-day', 'b2-day', 560, 130); shot('b2-evening', 'b2-evening', 560, 130); shot('b3-day', 'b3-day', 500, 130)
shot('b2-evening-close', 'c-b2-evening', 150, 180, 1350, 780); shot('b3-close', 'c-b3', 0, 0, 1320, 1010)
