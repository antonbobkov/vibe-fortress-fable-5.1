# T-1075 — Stagger the snow's coming and going on the graphical map

**Closed:** 2026-12-10, in c5d57468.

**Source:** T-1063 (the graphics play-test of 2026-12-10, [report](../../../reports/audits/2026-12-10-graphics-playtest.md)) · **Size:** M · **Needs:** — · **Status:** open

## Why

06 covers and melts snow by chunk column, every exposed tile of a column in the same tick, and the graphical map draws each change at once: a 16 × 16 block of ground turns white (or green) in one frame. T-1063 feathered the snow's edge, so the block no longer ends in a ruled line, but the whole block still pops.

## What to do

- Presentation only, in the terrain layer (and the plants layer's snow caps): when the renderer hears 06's `SnowCoverChanged { chunks }` (`layer-events.ts`'s `registerEventRule`), remember the tick each chunk changed. For `ISO_SNOW_STAGGER_TICKS` after it, a tile of that chunk draws its old snow state until its own moment, `changed + hash(tile) × ISO_SNOW_STAGGER_TICKS`.
- Rebuild only the changed chunks, on their own level (`DirtyMarks.level`), at a few stage ticks (three, say), through a `registerDirtyPoll` that reads the calendar's tick; never every frame. A fresh renderer (a load, a screenshot, a golden) draws the settled state.
- Measure on GitHub Chromium (`measure.yml` graphics) at 4× in a snowfall: the stages add up to `SNOW_CHUNKS_PER_HOUR` × stages chunk builds an hour.
- Glyph mode and 06 unchanged.

## Tests

Unit: within the stagger window a changed chunk draws some tiles in the old state and some in the new; after it, all in the new; the poll marks the chunk's level at each stage and not between.

## Done (2026-12-10, branch t1051-moving)

`src/render/iso/snow-stagger.ts`: each changed tile shows its old snow until its stage (one of `ISO_SNOW_STAGGER_STAGES` = 3 within `ISO_SNOW_STAGGER_TICKS` = 45), the chunk's level (and the one across an edge a tile of that stage lies on) built again whole at each stage. A fresh renderer draws the snow as it lies. At 4× on the reference fortress it adds 1.3–2.8 ms a frame ([the measurement](../../../reports/audits/2026-12-10-graphics-moving-pass-and-snow.md)).

