# T-1821 — Cave spiders are set down in rooms the hall has shut

**Closed:** 2026-12-27.

**Source:** [play-test 60](../../../reports/audits/2026-12-27-playtest-60.md), finding 2 · **Kind:** bug · **Severity:** high · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

A giant cave spider was "about in cavern 1, and can walk in" three times when every opening to the cavern was walled or barred. One came up the stair and killed three, the Thane among them. One was inside a gallery behind a shut door, and later three of them sat there at the tables among twenty webs. One stood in a closed passage outside that locked door. Threats said "open near" and named another tile at each look; none was a hole. The player looks for a gap that does not exist.

The first spider did come by a real hole, where an exploring tunnel had broken into the cave far from the stair. Nobody had told of that hole.

## Cause

- `dailyCavernRespawn` (`src/systems/threats/caverns.ts:752`) allows a kind its cap (3) among those that can walk to the hall, and as many again where they cannot. In all five saves looked at, three spiders sat on far shelves with labels of their own, so `room(false)` was used up, and every new spider had to go to a tile with the hall's label.
- The tiles are `getWalkableCavernTiles` (line 101): every walkable floor in the cavern's levels. With the cavern walled off, those with the hall's label are **only what the hall dug there**: 73 tiles on Winter 15 of Year 2 (the stair foot, a tunnel, a gallery). A shut or locked door does not part labels. So the better the cave is shut, the surer the next one stands in the hall's own rooms, at 30 in 1000 a day.
- With no such tile far from dwarves it is laid at any of them (line 787).
- `cavernWayText` (`src/ui/panels/threats.ts:241`) gives the place of the beast as the place of the opening.

## Ideas

1. Beasts are laid on floor that the world made, or on dug floor joined to it by an open way. Where the hall's walk has none of it, the hall's share of the cap is nothing, and none comes. (The other kinds go by `cavernGround` and do not have this fault.)
2. If a beast in a shut room is wanted now and then (the picture is worth it), it is an event: a dwarf hears it, the log says where, and a tile of its wall is broken.
3. Threats names the opening. With none it says "None of the ways in is open; this one is in the passage at …".
4. When a dig breaks into a cavern that is already known, the log says so once, with the place.

**My pick:** 1, 3 and 4.

## Done when

With every opening shut, no beast appears on the hall's side in a year of play; a tunnel that breaks into the cave is told.

## How to reproduce

`s22-wi15-after-feast` (the second comes on Winter 21), `s26-sp12-third-spider` (in the gallery), `s27-su9-spider-dinner` (three at the tables), `s29-au3-y3-before-supper` (outside the locked door), all in the main checkout's `out/t-playtest-60-saves/`.
