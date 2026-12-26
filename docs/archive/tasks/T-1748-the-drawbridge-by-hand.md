# T-1748 — The surest gate is the hardest thing to build

**Closed:** 2026-12-26.

**Source:** [play-test 52](../../../reports/audits/2026-12-26-playtest-52.md), finding 4 · **Kind:** faults · **Severity:** medium: the game itself recommends the drawbridge · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

1. **[width] changes the height.** In Build, Drawbridge, a click on the word [width] makes the bridge taller. Only a click on "Size: 1" makes it wider.
2. **"Needs a floor at its hinge edge"** does not say which edge is the hinge. Nothing on the ghost shows it. I turned and moved it many times before it stood.
3. **No note.** Build says "n block + 1 mechanism" and not a word on what a drawbridge does, that it needs a channel and a lever, or that the link takes another mechanism.
4. **Raised, it is drawn along the passage**, like a fence at its side, and not across it. Seen for one direction, a passage from west to east.

## Cause

1. `src/ui/panels/build.ts:1109–1110`: the click areas are columns 1 to 12 for the width and 13 onward for the height. In `ui.build.size` (`src/ui/strings.ts:1827`) the word [width] begins behind column 12.
2. `bridgeHinge` (`src/systems/buildings/build.ts:566`): the west, north, east or south edge, by the orientation. The text is `ui.build.rule.hinge` (`src/ui/strings.ts:1884`).
3. There is no `ui.build.note.drawbridge`.
4. Not settled. `src/render/iso/layers/buildings.ts:14` says a raised bridge lies across its facing; the picture is in `src/render/sprites/art/furniture.ts:493`. Look first whether the facing is the hinge's.

## How to reproduce

`p2-slits` in `out/t-playtest-52-saves/` has the bridge, at (44,51,z27) and (45,51,z27), with its lever at (35,47,z27).

## The words

- The refusal: "its {side} edge must rest on floor: [r] turns it", with west, north, east or south.
- The note: "Lay it over a channel, one edge on floor. A lever [m] linked to it raises it, and then nothing walks in, nor breaks it."
- The ghost marks the hinge edge.

## Done when

Each of the two words changes what it says, the ghost shows the hinge, and a raised bridge looks shut from both sides in all four directions.

## Decision

- The two words each turn their own number, as the bridge lies on the map.
- The hinge edge is a line in the alert colour on the ghost, is named in the panel's rotate row and in the refusal, and only its tiles are red when it is the fault.
- The note says channel, lever and the second mechanism.
- The raised picture: it was drawn across the hinge's own way, and the bridge of `p2-slits` hinges on the long side of the passage. It now stands from wall to wall, whichever edge it hinges on; with no walls beside it, as before. The art is unchanged.
