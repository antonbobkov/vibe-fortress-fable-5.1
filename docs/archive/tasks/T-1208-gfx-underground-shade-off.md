# T-1208 — The underground is not shaded: keep the fire's warm pools, drop the shade (T-1183 option A)

**Closed:** 2026-12-14, in 87a02124.

**Source:** the owner's decision on T-1183 ([its archived file](T-1183-gfx-fire-light-in-the-halls.md), Mock-ups and Decision) · **Size:** S · **Needs:** nothing · **Status:** open

## Why

T-1183 was built as option B, picked by the orchestrator: a warm pool round each fire, and the underground outside every pool drawn half a lighting step darker (`ISO_UNDERGROUND_SHADE`). The owner was shown the sheet and switches to option A: keep the warm pools, drop the shade, so spec 23's "the underground is never darkened" holds again.

## What to do

- The underground outside every light is drawn at full light again, as before T-1183; the fire light's warm pools stay as they are (strength, reach, walls, the night lift outdoors, the warmth by day).
- `ISO_UNDERGROUND_SHADE` goes (constant, spec tuning row); spec 23's Lighting bullet says again that the underground is not darkened.
- Keep T-1188's hill-cut night rule (a cut top under the open sky within `ISO_CUT_SKY_LEVELS` darkens with the land at night) and T-1196's rule on `t-gfx-hill` (a cut top keeps the lighting it has with no fire light) working.

## Spec

23 § Graphical mode › The cut (Lighting, Fire light, cut tops), tuning table.

## Tests

Unit: a floor far from every light under the ground is drawn as with no fire light (`t1183-fire-light.test.ts`); the render tests that expected the shade expect the plain colours again. Graphics goldens whose views hold the underground re-recorded, looked at and listed; glyph goldens and world hashes unchanged.

## Decision (owner, 2026-12-14): A

Keep the warm light pools round fires, drop the underground shade.

## Progress

2026-12-14 (t1183-switch): built. `litSteps` gives the underground no steps (lit or not); `Lit.Underground` stays only for the warmth by day (an underground tile takes its whole warmth by a clear day, a tile by the outdoors `ISO_FIRE_LIGHT_DAY` of it). `ISO_UNDERGROUND_SHADE` removed from `render/constants.ts` and spec 23; the ten render tests T-1183 changed to expect the shade went back to their plain colours, `t1184-hill-cut` and `t1183-fire-light` expect no shade. A flicker mock-up (option C over A) on branch `t1183-flicker-mockups` for the owner to see, not for master.

Thirteen iso goldens re-recorded and looked at (the halls and the cut under the ground lighter, the pools as they were): buildings, creatures-raid, creatures-work, effects-volley, iso-halls, iso-halls-reference, iso-raid, iso-raid-reference, iso-surface, iso-surface-reference, marks-tools, overlays, plants-woods; before/after in `out/t1183-switch-shots/`. CI 49349288994 green (e2e 61 passed); after merging master, CI 49352887675.

Flicker mock-up (`node test/mockups/t1183-flicker/run.mjs`): each source's flood scaled by its own wobble (two sines at 3–5 Hz, ±15 %), the light combined again every frame and the chunks whose light parts moved built again, as a real flicker through the cached layers would be. Clips (1920 × 1080, 4 s at 20 fps; steady, flicker, and side by side) in `out/t1183-flicker-shots/`. Cost: about 6–7 chunks' layers built again every frame on the day-150 fortress (every lit chunk, on every lit level), and in the headless raster recording a flicker frame took 18–52 ms more than a steady one (mean about 38 ms): several times T-1115's 8 ms zoom-1 budget, against nothing for a still frame without it. A cheaper flicker would have to leave the layers alone (a moving additive pool over the lit tiles, or steps of a few per second on the view's level only).
