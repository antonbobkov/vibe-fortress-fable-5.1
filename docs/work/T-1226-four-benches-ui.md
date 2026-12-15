# T-1226 — Four Benches, step 3: studies in the build menu and the workshop panel, in both modes

**Source:** [T-1225-four-benches-core](../archive/tasks/T-1225-four-benches-core.md) (its Decision); the Four Benches design and its [mock-ups](../../reports/designs/2026-12-14-four-benches-mockups.html) · **Size:** M · **Status:** open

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
