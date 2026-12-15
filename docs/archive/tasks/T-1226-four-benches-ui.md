# T-1226 — Four Benches, step 3: studies in the build menu and the workshop panel, in both modes

**Closed:** 2026-12-15, in b48d2430.

**Source:** [T-1225-four-benches-core](T-1225-four-benches-core.md) (its Decision); the Four Benches design and its [mock-ups](../../../reports/designs/2026-12-14-four-benches-mockups.html) · **Size:** M · **Status:** open

## Why

Steps 1 and 2 put studies into the simulation, but with them on, the player has no way to see or use them. The Build menu still lists every workshop. `PlaceBuilding` refuses an unknown one with the generic `precondition_failed`. Nothing shows a study's points or lets the player order one.

## What to do

In ASCII and graphical mode, following the design's mock-ups:

- **Build menu.** Lists unknown workshops greyed, each with "Work it out at the <host>", its trials left and who would bring it (12's reader: `knowsWorkshop`, `studiesAt`, `trialsLeft`, `bringsOf`).
- **Placement.** The build tool's ghost gets a reason of its own (`not_known`) with its own message, in place of `precondition_failed`.
- **Workshop panel.** Gets a Studies section: each study at that workshop with its points out of its size, its after-study, and an Order button (`AddWorkOrder { studyId }`). The recipe list hides unknown recipes or marks them with the study that opens them.
- **Work-order panels.** Show study orders by the study's name (a trial recipe has no output).
- **Strings.** Add the `ui.*` strings with the UI (`strings:check` forbids unused keys).

Test with studies on (`TestWorld.studies()` or a dev toggle). The game is unchanged while `STUDIES_AT_EMBARK` is off.

## Tests

UI unit tests for each panel. Render goldens with studies on, in both modes. A failing-without-fix test for the ghost reason.

## Progress

- Done: the `not_known` reason (ghost and `PlaceBuilding`) with its messages; Build › Workshops lists known workshops and "To work out" (Enter orders a study at its host); the Workshop panel lists known recipes and its studies, explains the chosen one, `[t] work it out`; Orders shows study orders ("Study: …") and keeps their count; Add order lists studies and, under a filter, the recipes not worked out yet. Spec: 12 § Studies and Player-facing behavior, `fortress-screen.md` § Build tool, `panels.md` §§ Orders, Add order, Workshop, the keymap, the command catalog. Tests: `test/unit/ui/t1226-studies-ui.test.ts`.
- Following the design's mock-ups, the Build list folds the workshops nothing could be tried for into one line, and does not name who would bring each (the design: "the 18 names would bring back the long list"); the embark screen says what a craft brings (T-1227).
- Goldens with studies on: `test/golden/render/t1226-studies` (glyph) and `test/golden/iso/gui-studies-*` (graphics, four pictures). Every existing golden unchanged. Screenshots at 1920 × 1080 in both modes checked.
- CI green on 503ac38f (run 49545874322, e2e 64 passed). Done.
