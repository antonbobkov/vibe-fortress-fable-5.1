# T-1290 — A hill over the cut shows its inside, with no ghost of its top

**Closed:** 2026-12-17, in aedc1818e.

**Source:** the owner, 2026-12-16 ("I don't like ghost overlay of above-world cut hills - it should just show the inside like before") · **Size:** S · **Status:** done

## Why

T-1194 and T-1220 drew a see-through ghost of a hill's top (its grass, trees and shrubs, its ramps) over the cut wherever a hill rose above the view's level. The owner wants the cut to show only the hill's inside, as it did before.

## Change

- `src/render/iso/layers/terrain.ts`: the ghost pass (`hillTop` and its helpers) is gone; `src/render/iso/hill-ghost.ts` is deleted, and so is `ghostPlant` in `layers/plants.ts`. The constants `ISO_HILL_LAND_SHARE`, `ISO_HILL_GHOST_ALPHA` and `ISO_HILL_GHOST_PLANT_ALPHA` are removed.
- 23 § Graphical mode › The cut: "A hill over the view" now says that the hill's cut tops are the cut's plane in their own material, hatched, and nothing of its top is drawn.

## Kept from T-1194 and T-1220

- An outdoor ramp takes its neighbours' grass (T-1220's `rampGrass`).
- An undiscovered open tile over a wall counts as closed for the cut, so a hidden cave under a hill reads as rock (T-1194).
- The cut's night light under the open sky (`ISO_CUT_SKY_LEVELS`), which the renderer uses for the cut's light by night.

## Tests

- `test/unit/render/iso/hill-cut-no-ghost.test.ts` (was `t1194-hill-ghost.test.ts`): nothing see-through drawn at a hill, a tree on it, a deep hill, a hall under it, by day or night; the cut's first op on the plane is `tile:cut/section`; a tree's tile draws the plain hill's frames; the night still darkens the cut; the hidden-cave case stays.
- `test/unit/render/iso/t1220-ramp-grass.test.ts`: the cut over a ramp of the hill draws the cut and no ghost of the ramp.
- Goldens and world hashes are unchanged: no golden view has a hill over its level.

## Screenshots

`out/t-owner-1216-shots/hill-z2-before.png` and `hill-z2-after.png` (play-test 12's save, 1920 × 1080, graphics, a hill over z 31). Glyph mode never drew the ghost: `hill-glyph-after.png`.

## Decision

The ghost is removed outright, not put behind a setting: the owner asked for the cut "like before", and a setting would keep code nobody turns on. Play-test 21's finding about the ghost (`hill-ghost-murky-veil`) is settled by the same call.
