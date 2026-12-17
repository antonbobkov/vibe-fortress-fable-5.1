# T-1284 — Engraved walls at the cut read as stone cabinets

**Closed:** 2026-12-16, in 87cfb4533.

**Source:** play-test 21 (`reports/audits/2026-12-16-playtest-21.md`, finding 6) · **Size:** S · **Needs:** mock-ups, then a look decision (owner or orchestrator) · **Status:** open

## Why

An engraved wall (`tile:wall/engraved`, carved from the smoothed wall in `src/render/sprites/art/tiles.ts`) is drawn with black outlines and sunken panels on its faces. In Silverstair's hall (z26, zoom 3), the engraved walls between the dining hall and the hearth stand out of the wall line as separate blocks, each with a panelled front: they read as stone cabinets, dressers or furniture, not as a carved part of the wall (`reports/audits/2026-12-16-playtest-21/engraved-walls-furniture.webp`). A run of them breaks the wall into a row of objects, so the room's outline is harder to read than with plain smoothed walls.

Engraving is the reward for a grown hall; it should look richer than a smoothed wall, but still like a wall.

## What to do

Mock-ups of the same hall at zoom 2 and 3, then a pick:

- **A.** Keep the panels but drop the black outline between neighbouring engraved walls, so a run of them reads as one carved wall.
- **B.** Carve the engraving as a lighter relief (a band of motifs) in the face of the smoothed wall, with no frame round it.
- **C.** Keep it.

## Spec

23 § Terrain pictures (the engraved wall), if its description changes.

## Tests

Goldens with engraved walls, if a change is picked.

## Diagnosis: the cabinets are doors

Probed on play-test 16's Silverstair save, at the spot of the report's picture: the four tall stone boxes are **slate doors** (building `door`, material slate, lock on alert), one on each side of the spiral stair at (23, 14, 26); the engraved walls are the four pillars at the stair's corners, (22, 13), (24, 13), (22, 15) and (24, 15), and draw as every other cut wall does (a hatched section top). Swapping the engraved wall's art for the smoothed wall's changed nothing in the picture. A shut door was a leaf with two panel bands and a knob, flush between its posts and outlined in black: slate between slate walls, a stone cabinet. So the options below redraw the **door**; the engraved wall is unchanged, and options A and B above (about the engraved wall's outline and relief) would not have changed the picture.

## Mock-ups

Rendered by the real game at 1920 × 1080 in graphics mode, zoom 1 to 3, from play-test 16's Silverstair save played on with master; the art's source patched as Vite loads it per option (mock-up code on branch `t-look-things-mockups`, not for master). Page: `reports/designs/2026-12-16-look-fixes-2.html`; PNGs: `out/t-look-things-shots/mockups/`. Scenes: the hall's stair at zoom 1 to 3, and the stair's top on the surface at zoom 3.

- **Now:** panelled leaves with a knob, flush with the frame: stone cabinets.
- **A · boards, set back, a ring pull:** the shut leaf a step darker than its frame and set back in it, as upright boards, with an iron ring pull (an accent, so it reads on any stone or wood); no panels. Pro: reads as an opening with a door in it, at every zoom and on the surface. Con: door goldens change.
- **B · A, no outline:** as A without the black outline, so the door sits in the wall line. Pro: no boxes. Con: the doors melt into the cut walls and read as nothing.

## Decision

**A** (orchestrator's pick, prepared here). Readability first: the dark, set-back leaf in a lighter frame reads as a door; B loses the door. Fits the furniture's art (outlined like every building), and costs one drawing. Spec: 23 § Buildings (a door's states).

## Progress

- 2026-12-16: diagnosed (doors, not engraved walls); mock-ups done; A implemented in `src/render/sprites/art/furniture.ts` (`doorLeaf`, `ringPull`); test in `t1281-look-things.test.ts` (a shut door has its iron ring as an accent and its leaf darker than its frame; an open door has no ring).
- 2026-12-16: goldens re-recorded after looking at each picture beside master's (see the commit); CI run 49973709525 green (unit 7281 passed, e2e 64 passed). Done on branch t-look-things.
