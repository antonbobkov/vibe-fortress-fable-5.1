# Faults in the week's drawing, sound, files and core

A hunt through what changed in `src/render`, `src/platform`, `src/core` and in the ground of raid places between 12-21 and 12-28 (since 5b59b533f). Fights and raids are in [2026-12-29-faults-fights.md](2026-12-29-faults-fights.md); the rest of the week's code is in a report of its own.

## What there was to look at

| Part | Files | Lines added | The largest |
|---|---|---|---|
| render | 57 | 5,450 | scene, far map, creatures, renderer, compositor, backend-canvas, atlas, light, fire light |
| of these, drawings only | 20 | 2,600 | monsters, humanoids, quadrupeds, places, monster things |
| core | 27 | 3,175 | components, film, events, pocket, path-finding, movement, connectivity |
| platform | 3 | 435 | ambience, audio, sounds |
| ground of raid places | 8 | 1,100 | cave, hold, steading, camp, ruin, lair, mounds |

## In what order, and why

1. **The renderer, its layers' cache and the light** (`iso/renderer`, `backend-*`, `layer-cache`, `light`, `fire-light`). Every frame goes through them, they keep pictures between frames, and night was reworked on 12-27.
2. **What the scene shows** (`scene/*`, `iso/layers/*`), beside **the glyph map** (`compositor`, `things`, `environment`): the two must tell the same.
3. **The atlas and the sprites' table**: made in slices since 12-26; a creature or a thing without a picture.
4. **The far map, the legend's marks, the tale's map and film** (`far-map`, `core/film`, `core/pocket`).
5. **Path-finding, movement, connectivity** (`core`): a wrong way or a costly search.
6. **Saving and files**: `platform/storage` did not change, but what goes into a save did.
7. **Sound** (`audio`, `ambience-synth`): what plays on and never stops.
8. **The ground of raid places**: what is drawn where, and whether it can be reached.
