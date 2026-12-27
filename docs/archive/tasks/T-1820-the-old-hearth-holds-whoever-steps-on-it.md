# T-1820 — The old hearth holds whoever steps on it

**Closed:** 2026-12-27.

**Source:** [play-test 60](../../../reports/audits/2026-12-27-playtest-60.md), finding 1 · **Kind:** bug · **Severity:** high · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

After the embers were carried to a new hearth hall, six dwarves (the Thane, the broker and the best fighter among them) and three cats stood on the cold old hearth and could not leave it. "Bjarni Grimwall is dying of thirst, shut in at (73,46,z24)" was the middle of the great hall. They walked out once the ruin was taken apart.

## Cause

`BuildingStore.hearthMoved` (`src/systems/buildings/build.ts:1031`) sets the old hearth to `ruined`, and with that its tile can be walked on. It marks the chunk with `markChunkDirty(t, true, false)` (line 1038): for the picture, not for the paths. The tile keeps connectivity label 0, so a dwarf may step on it, and no search finds a way off. Checked by playing on from the save: from the hour of the move the tile is passable and has label 0, until the building is removed or the game is loaded. A finished building uses `(t, true, true)`.

`lightNext` (line 1055) has the same call for the new hearth: that tile can no longer be walked on and keeps its label.

## Ideas

1. `(t, true, true)` in both places.
2. Whoever stands on the new hearth as it is lit moves to a tile beside it, as for any building that shuts its tile.
3. A look for other places that change a building's state between `built` and `ruined` with a mark for the picture only.

## Done when

A test carries the fire, walks a dwarf over the old stone and off again, and finds the labels of both hearths right without a load.

## How to reproduce

`s18-au19-harvest-4-of-11` in the main checkout's `out/t-playtest-60-saves/`. Run on to Autumn 24: the embers go over on the 23rd. **Do not load `s20-wi3-shut-in-the-old-hearth` to see the fault**: a load makes the labels anew and frees them, though it shows the heap.
