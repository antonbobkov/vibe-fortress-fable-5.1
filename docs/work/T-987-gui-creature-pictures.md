# T-987 — The creature view's skill pips, body outline and paper doll

**Source:** [T-960's work file](../archive/tasks/T-960-gui-creature-view.md) · **Size:** M · **Needs:** T-960, T-956 · **Status:** open

Phase 4, the graphical interface. Presentation only.

## Why

T-960 asked for skills with level pips, health on a body outline and the gear as a paper doll. It drew the creature view in graphics mode only through T-957's existing marks (D-256, the cell route), so three of those pictures are simpler than the mock's (`docs/mockups/graphical-ui/dwarf-after.png`):

- **Level pips.** No mark draws pips, and a skill's row has no free cells for them: at 34 columns, "Animal training 12 (Talented)" already pushes its progress bar past the row's end. The level stays a number, and only the progress is a brass bar.
- **Body outline.** No mark draws a picture with a tone for each part. Each part's line has a bar that is good from half its hit points and bad below.
- **Paper doll.** The held and worn items are a strip of one-cell icons over the Equipment line, not slots on a figure. The icons are plinths showing the item's glyph until the atlas's interface icons (T-956) are drawn there.

## What to do

- A mark, or an extension of `bar`, for level pips, in `ui/ui-marks.ts` and `ui/graphical/widgets.ts`. Decide where the pips go so that the skill's level number, tier and progress all stay in the row's cells or its tooltip.
- A body outline picture of the creature's body plan, with each part toned by its hit points. It can be a `body:` sprite that the painter tints part by part, or a mark kind of its own. Put it beside the Health section's part lines, which stay where they are.
- The held and worn icons laid out by slot (hand, shield, head, body, arms, legs, feet), as in the mock. Each icon keeps its item's name in its tooltip and opens the item's view as the name's link does.
- Say how each is drawn in 24 § Graphical interface › Graphical layouts.

## Tests

Unit: T-960's fact test (`test/unit/ui/graphical/t960-creature-view.test.ts`) still passes. The new marks stand where the test says. Picture golden `iso/gui-dwarf` is rewritten with `npm run golden:update`.

## Gates

lint, typecheck, docs:check, strings:check; `npx vitest run test/unit/ui test/golden`; every file under `test/golden/render/` byte-identical. No sweep.
