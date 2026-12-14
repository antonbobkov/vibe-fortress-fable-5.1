# T-NEW — The underground is not shaded: keep the fire's warm pools, drop the shade (T-1183 option A)

**Source:** the owner's decision on T-1183 ([its archived file](../archive/tasks/T-1183-gfx-fire-light-in-the-halls.md), Mock-ups and Decision) · **Size:** S · **Needs:** nothing · **Status:** open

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
