# T-1001 — The shared plant pictures by kind

**Closed:** 2026-12-08, in c11fa300.

**Source:** [T-941's work file](T-941-iso-plants.md) · **Size:** S · **Needs:** T-941 · **Status:** open

Phase 3b, art. Presentation only.

## Why

The fallback chain of [23 § Graphical mode](../../02-systems/23-rendering.md#graphical-mode) › The sprite atlas resolves `plant:<id>` to `plant-kind:<kind>` before the glyph, and T-941's work file gave `render/sprites/art/plants-base.ts` the kind pictures (broadleaf, conifer, fungus cap, sapling, bush, crop sprout). T-941 was narrowed to the plants layer and did not draw them. Every one of today's 47 plant rows has its own art (T-954), so nothing shows the gap until a new row is added: it then draws as its glyph on a plinth instead of a tree, bush or crop.

## What to do

- `render/sprites/art/plants-base.ts`: one `plant-kind:<kind>` sprite for each `kind` of the `plants` table (`tree`, `fungus_tree`, `shrub`, `crop`, `cave_crop`), with the same animations as the rows' own art (`spring-a` … `winter-b`, `sapling`, `stump`; `stage0` … `stage3`, `withered`; `fruit`, `bare`, `winter-fruit`, `winter-bare`), so the plants layer, which always names its state, picks the right one. Drawn in neutral greys tinted by the row's colour (`tint: 'species'`), so a new row takes its colour at once. The frames and anchors of `art/plants.ts` (trees 44 × 60 at (22, 46), the rest 36 × 44 at (18, 30)).
- The plants layer draws a fallback sprite by the context's rule, in its row's colour and without step 2's plant shade. Giving a kind picture the shade too is a two-line change in `layers/plants.ts`'s `shaded` (the row's colour times the shade as the tint); decide it here.

## Files

Owns: `src/render/sprites/art/plants-base.ts`.

## Tests

`test/unit/render/sprites/art/`: each `plant-kind:` key builds and draws inside its frame and has every animation the layer asks for; a plant row with no art of its own resolves to its kind's picture.

## Gates

lint, typecheck, docs:check; the unit test; every file under `test/golden/` byte-identical (no current row uses a kind picture). No sweep.

## Decisions (as done)

- **The pictures are rows' own drawings turned to greys** (`art/plants-base.ts`, with the shared helper `art/greys.ts`): `tree` from oak, `fungus_tree` from the tower shroom, `crop` from cabbage, `cave_crop` from dimcap, `shrub` from the nutbush, each with that drawing's frame, anchor and every state (`spring-a` … `winter-b`, `sapling`, `stump`; `stage0` … `stage3`, `withered`; `fruit`, `bare`, `winter-fruit`, `winter-bare`), `tint: 'species'`. A drawing in colour is turned to greys by luminance, its accent and glow drawn into the one picture, and lifted so its upper quartile stands at 0.8 of white (`GREY_UPPER_QUARTILE`; the brightest clamp to white), about where the rigs drawn for a tint have theirs, so a dark drawing is not a shadow of its row's colour. A whole tree takes the row's colour, trunk too: a fallback until the row's art is drawn.
- **Shade: yes.** A kind picture takes the plant shade as a row's own art does: `shaded` in `layers/plants.ts` tints it by the row's colour times the shade (and the night step). 23 › Plants says so.
- **Seen.** `fallback-before.png` (glyphs on plinths) and `fallback-after.png` (every tree drawn by `plant-kind:tree` in its row's colour), and `shared-pictures-sheet.png`, in the scratchpad's `gfx/t981/`.
- **Tests.** `test/unit/render/sprites/art/t1001-plant-kinds.test.ts`: one key per kind of the table, each state drawn in greys inside its frame at the plants' frames and anchors; a row with no art of its own (a test sprite registry) resolves to its kind's picture in its row's colour.
- **Gates.** The gates of the closing commit (lint, typecheck, content:check, strings:check, interface:check, docs:check; `test/unit/render`, `test/unit/ui/graphical`, T-936, T-1017; `test/golden/render` byte-identical, `test/golden/iso` with only `iso/effects-volley` moved; CI run 48206827622 green, e2e: 51 passed). No golden moves: every row has its own art.
