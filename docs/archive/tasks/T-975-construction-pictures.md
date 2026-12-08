# T-975 — Pictures for constructions while planned

**Closed:** 2026-12-08, in 682560aa.

**Source:** [T-947's work file](T-947-art-furniture.md) · **Size:** S · **Needs:** T-947 · **Status:** open

## Why

23 › Buildings draws a planned building as its picture at half opacity. The eight construction rows of `buildings` (`wall`, `floor`, `paved_floor`, `ramp`, `stairs_up`, `stairs_down`, `stairs_updown`, `fortification`) are tiles once built, so no art batch registers `building:<id>` for them, and a planned wall or stair would draw as its glyph on a plinth. T-947 drew only the furniture rows.

## What to do

Decide whether the buildings layer draws a planned construction from its tile picture (`tile:wall/constructed`, the stair or ramp tiles of `tiles.ts`) or whether eight `building:<id>` keys are registered that borrow those drawings. Record the choice in 23 › Buildings if it adds a rule.

## Tests

A planned construction of each row resolves to a picture that is not the glyph.

## Decisions (as done)

- **Eight `building:<id>` keys borrow the tile drawings** (`art/buildings-base.ts`, `CONSTRUCTION_TILES`), so the buildings layer needs no special case: `wall` the whole built block (`tile:wall/constructed`, its top and both sides in one frame), `floor` the smoothed floor, `paved_floor` the paved floor, `ramp` the built ramp rising toward the back (`mu`), the three stairs and the fortification as their tiles. One facing, one frame (`idle`), `tint: 'material'`; the layer draws them at half opacity in `text_dim` as every planned building.
- 23 › Buildings says so now. Test: `t945-art-tiles.test.ts` › T-975 (every construction row resolves to its own picture, pixel for pixel its tile's animations drawn one over another; a planned wall shows its sides).
