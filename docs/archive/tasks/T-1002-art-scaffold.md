# T-1002 — The shared scaffold's picture

**Closed:** 2026-12-08, in 682560aa.

**Source:** [T-939's work file](T-939-iso-buildings.md) · **Size:** S · **Needs:** T-939 · **Status:** open

## Why

23 › Buildings draws a building under construction as the shared scaffold. T-939 owned only the buildings layer, so the layer draws it as lines (four poles, two rails, two braces, in `brown`); it already draws `building:scaffold` instead wherever an art module defines that key.

## What to do

- `render/sprites/art/buildings-base.ts`: `building:scaffold`, one facing, one frame, in the classic style (lit tops, sides at 0.8 and 0.6, a one-pixel dark outline): wooden poles at the tile's corners about `ISO_OBJECT_PX` + 3 tall, planks across at half height and at the top, a brace on each near side; `tint: 'none'` (wood colours), or `material` in neutral greys if the construction's material should show.
- Nothing in the layer changes.

## Files

Owns: `src/render/sprites/art/buildings-base.ts` and its art test.

## Gates

lint, typecheck, docs:check; the art test; `iso/buildings` and the iso goldens unchanged unless a view holds a construction site (none do today).

## Decisions (as done)

- **In greys, tinted by the layer** (`tint: 'material'`): the layer already passes its scaffold colour (`brown`), so the scaffold is brown wood without a second colour rule. Four poles set in from the tile's corners, `ISO_OBJECT_PX` + 3 px tall in the object basis, planks round them at half height and at the top, a brace across each near side, outlined one pixel dark; frame 34 × 44, anchor (17, 31). Drawn back to front so the front pole and planks cover the back ones.
- Lives in `art/buildings-base.ts` with T-975's construction pictures; 23 › Buildings describes it. No golden shows a construction site, so none moved. Test: `t945-art-tiles.test.ts` › T-1002.
