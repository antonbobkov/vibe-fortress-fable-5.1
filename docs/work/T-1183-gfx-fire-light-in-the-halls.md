# T-1183 — The halls are lit evenly grey: a hearth, a forge or a candle lights nothing round it

**Source:** [play-test 10](../../reports/audits/2026-12-13-playtest-10.md) § 5 · **Size:** M · **Needs:** owner's pick of a mock-up (look change) · **Status:** open

## Why

23 § Graphical mode › Lighting: "the underground is never darkened" (the player sees what the dwarves know). So every dug hall is the same flat blue-grey from wall to wall, day and night. A hearth's flames, a forge's embers and a candle's wick are drawn in their glow layers, bright, but the floor, the walls and the dwarves beside them take no light from them.

- **The hearth hall** of the scripted fortress on day 150: the fire is the brightest thing on screen and the chairs round it are as grey as the corridor (`out/t-playtest-10-shots/c06-d150-hearth-frames/000.png`).
- **The workshop hall** (`c05-d150-shops-z3-frames/040.png`): a forge, a smelter and a kiln burning, and the floor round them the same tone as the empty corners.
- **Played halls** (`d09-halls-hearth-frames/040.png`): the hearth's own square is warm stone, but the nine dwarves sheltering round it, the chairs and the room's walls take no light from it.
- **A grass fire on the surface at night** (`d16-halls-fire-frames/030.png`): the flames are bright, the night-dark grass and trees round them stay dark. A fire is the one light outdoors at night, so option A should cover burning tiles too.

The halls are where a player spends most of the game; one even tone makes them read as a plan, not a place. The Light overlay already knows which tiles are in comfort light (14's `comfortLightAt`).

## What to do

Mock-ups first, then the owner picks:

- **A.** A warm pool: the tiles in comfort light (the hearth's square, lamps, burning candle stands, lanterns) and those within two tiles of a burning workshop take a warm tint on their floor and the faces that look onto them, strongest at the source, fading over two tiles. Nothing is darkened, so the rule "the underground is not darkened" holds.
- **B.** A and a gentle shade: underground tiles out of any light are drawn a quarter step darker, so the lit places stand out. Changes what "not darkened" means; the spec's reason (the player sees what the dwarves know) still holds, as nothing is hidden.
- **C.** Flicker: A, with the pool's strength moving a little on the animation clock (off with Reduced motion).

Mind the layer cache: the pool is static (built with the chunk's layers, keyed by the lights it holds), so a still frame costs nothing new; a candle lit or put out dirties its chunk.

## Spec

23 § Graphical mode › Lighting; § Tuning constants for the pool's colour, reach and strength.

## Tests

Unit (`test/unit/render/iso/`): a floor tile beside a burning hearth is drawn warmer than the same floor four tiles away; with no light source the hall's floor is drawn as today. Graphics goldens of the halls re-recorded and named; glyph goldens byte-identical.
