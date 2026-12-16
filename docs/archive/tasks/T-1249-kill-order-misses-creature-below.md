# T-1249 — A kill order cannot pick a raider seen on the level below

**Closed:** 2026-12-16, in b9ad416e8.

**Source:** play-test 15 (`reports/audits/2026-12-15-playtest-15.md`, finding 2) · **Size:** S · **Needs:** — · **Status:** open (decide)

## Why

In graphics mode the view shows the levels below through open tiles. On a hills site the land drops a level at every cliff, so raiders often stand one level below the view.

In the autumn ambush (Hawkfell, Year 1, autumn 3), two gloam warriors were killing dwarves at the foot of a cliff. The view was at z29 and the raiders were at z28. I opened Military and pressed `Shift+K` (kill), then clicked on the warriors. They were drawn plainly under the pointer, with their red ring and "gloam warrior x2" over them. The status line said "Open space", and the order still waited for "Click a creature to attack" (`reports/audits/2026-12-15-playtest-15/kill-order-open-space.webp`). Only after `<` to z28 did the tile read "Loam floor, grass · 2 more here", and `Enter` gave the kill order (`kill-order-level-below.webp`). Meanwhile two more dwarves died.

By the spec this is right. 23 § Graphical mode says a pixel answers "the open tile on the view's level above" what it shows, and every tool acts on the view's level, as in glyph mode. But the kill order is a creature target, not a tile. In a fight the player clicks what they see. Nothing told me why the click missed or that the creature was a level down.

## What to do

Decide one of:

- **Pick through.** While a tool wants a creature (kill, follow, Look's creature pick), a click on an open tile picks a creature drawn under the pointer on the surface seen below, the one the hover outline already lies on (23 § Graphical mode).
- **Or say so.** Keep the view-level rule, but when the clicked tile is open and a creature stands on the surface below it, the status line says "The gloam warrior is a level down: `<` to go down." The same hint goes on the hover line before the click.

The first is what a player expects. The second is the smaller change. Either way, tile tools (dig, build, zones) keep the view-level rule.

## Decision

Pick through (the orchestrator, 2026-12-16). When the clicked tile is open space, and a creature stands on the floor below it and is drawn there, the click picks that creature. Graphics mode first, then glyph mode, whose look-down draws the creatures below an open cell dimmed.

- A kill or follow order's click takes the tile the click ladder takes. In graphics mode a creature's picture under the pointer is a click on that creature's tile (23 § Graphical mode › Picking), on the view's level or below it: Look already did this, and the order picks now do too. In glyph mode a click on an open cell whose look-down draws a creature is a click on that creature's tile, for Look and for the orders. Station and patrol picks, zones and tools keep the view's level.
- The hover line, over a creature drawn a level or more below through an open tile of the view's level with no liquid (its picture in graphics mode, the look-down in glyph mode), describes that creature's tile and ends "· 1 level below" (`ui.status.levels_below`), so the line no longer reads "Open space" over a raider. The hover outline stays where it was.
- `Enter` at the map cursor keeps the view's level, as in glyph mode.

## Spec

- `docs/02-systems/23-rendering.md` § Graphical mode (the rules for the tile under a pixel and for marks): the creature-target case.
- `docs/02-systems/16-combat.md` § Squads (kill order) and `docs/04-implementation/ui-screens/panels.md` (Military's Orders line), for the hint's words if the second way is chosen.

## Tests

- A graphics-mode UI test: a hostile on z−1 seen through an open tile of the view's level. With the kill tool, a click at its drawn position either gives the kill order (pick through) or shows the "a level down" line (say so).
- Tile tools on the same pixel still act on the view's level.
