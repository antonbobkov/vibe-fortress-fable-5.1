# T-1325 — Ground a level down looks like the level in view, and clicks there say "Open space"

**Closed:** 2026-12-17, in b2fe1f044.

**Source:** play-test 23 (`reports/audits/2026-12-17-playtest-23.md`, finding 3) · **Size:** M · **Needs:** — · **Status:** open

## Why

At Coldpool the wagon stands at z31. The meadow to its west and south is z30, one level down (`reports/audits/2026-12-17-playtest-23/arrival.webp`, the left half). From z31 it draws at the same brightness as the z31 ground, with the same grass and trees. Only a dark-green stepped band between them hints at an edge, and it reads as a hedge, not a drop.

As a new player I tried to put my first stockpile there. The status said "Stockpile: none of the 1 tiles qualify (floor that no other zone holds)", and the hover line said "Open space" (`stockpile-open-space.webp`). It took about 4 minutes and five tries (three stray one- and two-tile stockpiles) before I found a spot on z31. Chop trees from z31 then skipped the meadow's trees ("2 designated, 22 skipped (15 floor…)"). Gather did the same. I learned the meadow was a level down only from the z number in the Look panel.

Higher ground has the opposite problem, a murky veil (T-1279). Lower ground needs the counterpart: a quiet sign that it is below.

## What to do

Mock-ups first (the owner picks; `reports/designs/`). Options to show:

- **A.** Ground one level down is drawn a step darker (about 0.85) than the level in view, two levels down darker again. This is the cut view's rule for levels below, applied to open sky.
- **B.** A light rim on the upper edge where the level in view drops to the one below (a cliff lip), plus A's shade.
- **C.** Hovering open space over lower ground says "Open space (ground at z30, [<] goes down)", and the zone and designate tools say "on z30: press [<]" when every tile in the box is open space over ground one level down. This is a text-only fallback; it can also go with A or B.

## Spec

- `docs/02-systems/23-rendering.md` (graphics, levels below the view).
- `docs/01-architecture/graphical-mode.md` (the cut and the levels below).
- `docs/04-implementation/ui-screens/fortress-screen.md` (the hover line) for C.

## Tests

- A picture golden: a two-level meadow seen from the upper level, with the lower ground shaded (A/B).
- A UI test for C's hover and tool lines.

## Mock-ups

Rendered from the real game at 1920 × 1080 (Coldpool, `deep-9646-1`, the arrival view at z31), mock code on branch `t-ui-1217-mockups` (`test/mockups/t-ui-1217/`, not for master). Page: `reports/designs/2026-12-17-ui-1217.html`.

- **A, shade by depth** (`lower-A`, `band-A`): a quarter lighting step per level down, at most one. Pro: one rule, cheap (the layers are keyed by the view's level already), matches glyph mode's dimming. Con: alone it is faint at 1080; the meadow still reads as the same level at a glance.
- **B, A plus a lip** (`band-B`): a pale line along a floor's near edge where the ground beyond drops a level. Pro: the edge reads as a drop, not a hedge; no new art. Con: a line per edge tile on the static layer (a few ops per chunk; frame time unchanged, the layers are cached).
- **C, words** (`hover-C`): the hover line over open air says where the ground is and the key to go there; an empty dig or zone box says it too. Pro: tells a new player what to press. Con: text only; with nothing else, the picture still misleads.

## Decision

B + C. The shade and the lip make the meadow read as lower; the hover and box text tell the player which key to press. Clicks and tools on the view's level were already right (the tile at z31 is open air, as in glyph mode), so no picking change.

## Progress

- Built: `IsoRenderer.lit` adds the depth steps (`ISO_BELOW_LEVEL_STEPS` 0.25 a level, at most `ISO_BELOW_STEPS_MAX` 0.5, two levels: deeper levels look the same from the view's level and its neighbours, so a level change rebuilds two levels' layers, not eight); the terrain layer draws the lip (`ISO_LIP_COLOR`, `ISO_LIP_ALPHA`); `groundBelow` in `fortress.ts` feeds the hover line (`ui.status.ground_below`) and the empty-box notices (`ui.status.ground_below_box`).
- Spec: 23 § The cut (replaces "There is no fog"), constants table; 24 § Fortress screen layout (hover line) and § Input model (empty box); `fortress-screen.md` § Status row 3.
- Tests: `test/unit/render/iso/t1325-lower-ground.test.ts` (depth shade, the lip), `test/unit/ui/t1325-ground-below.test.ts` (hover, box text); both fail without the change.
- Overlays on a lower level darken with it (`t944-overlays` expects the dimmed tint); `level-ahead`'s sharing test digs a pit four levels deep, since the ground right under the view no longer shares its layers.
- Goldens re-recorded after a before/after look at each view: `iso/buildings`, `creatures-raid`, `creatures-work`, `effects-volley`, `fluids-brook`, `iso-halls`, `iso-halls-reference`, `iso-raid`, `iso-raid-reference`, `iso-surface`, `iso-surface-reference`, `items-stockpile`, `marks-tools`, `overlays`, `plants-woods`. In each, only water, ground and map-side faces a level or more down are darker, with the lip along banks; the view's level is unchanged. `test/golden/render/` unchanged.
- Shots: `out/t-ui-1217-shots/after/lower-*` (graphics, then `lower-glyphs-after`).
- Gates: lint, typecheck, docs, strings, interface checks; local render, ui and golden suites (3231 passed); CI run 50070559503 green (unit 7365 passed, e2e 64 passed).
