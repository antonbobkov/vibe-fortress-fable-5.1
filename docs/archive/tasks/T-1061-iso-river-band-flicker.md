# T-1061 — Rivers flicker between navy and bright blue in square blocks

**Closed:** 2026-12-10, in eaac5839.

**Source:** the graphics play-test of 2026-12-10 ([report](../../../reports/audits/2026-12-10-graphics-playtest.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

The fluids layer colours water by its level's band of the glyph ramp: levels 5–6 `water_3` (#1848A8), level 7 `water_7` (#0C1C60). A river that sloshes between 6 and 7 as 04 moves it flips whole runs of tiles between a bright blue with white glints and a near-black navy, and since 04 settles by chunks the flips come in square blocks. Over a few seconds of a busy fortress the river looks like a glitching checkerboard rather than running water.

- Clip: `npm run record -- --fixture reference-fortress --ticks 160 --every 2 --zoom 1 --size 640x400 --center 48,84,27 --spin 20 --stills 10 --out out/t-gfx-playtest-shots/ref-busy-spin.png`
- Stills: `out/t-gfx-playtest-shots/ref-busy-spin-frames/000.png` (all navy), `010.png` (half bright, a hard edge), `060.png` (dark squares in bright water).

## What to do

- In graphics mode, draw deep water (levels 5 to 7) as one colour with depth shown by the glints and the side faces, not by a band jump: for example blend `water_3` and `water_7` by level so 6 and 7 differ by a few percent, and keep the bright band for shallow water (1–4), where it says "you can wade".
- Leave the palette and glyph mode alone (render goldens byte-identical).

## Tests

Unit: the fluids layer's surface colours of levels 6 and 7 differ by less than a set distance; of levels 2 and 7 by more. Graphics goldens with water re-recorded and named.

## Decisions

- Deep water (levels 5 to 7) is `water_3` blended toward `water_7` by `ISO_DEEP_WATER_MIX` (0.4 at level 5, 0.56 at level 7, linear between), its opacity running from `ISO_WATER_ALPHA`'s 5–6 value to its 7 value the same way: levels 6 and 7 differ by about 6 in a channel, where the two bands differed by 72. A lake at rest (level 7) is a mid blue (#112F80 before the floor shows through), lighter than the old navy.
- The shallows (1 to 4) keep their bands of the ramp, so wading depth still reads. A river sloshing between 4 and 5 still shows that boundary in blocks: it is the wading line, kept on purpose.
- The faster pale streaks of an active surface (04's `isActive`, which settles by chunks) are unchanged; with one colour for deep water they read as flow, not as a colour flip.
- Spec: 23 § Fluids, fire and weather and § Tuning constants (`ISO_DEEP_WATER_MIX`).
