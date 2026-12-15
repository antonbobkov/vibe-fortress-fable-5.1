# T-1225 — Four Benches, steps 1 and 2: the studies table and the study system

**Closed:** 2026-12-15, in 1ef4e304.

**Source:** the owner-approved Four Benches design, [reports/designs/2026-12-14-four-benches.html](../../../reports/designs/2026-12-14-four-benches.html), with its [spec changes](../../../reports/designs/2026-12-14-four-benches-spec-changes.html), [tables](../../../reports/designs/2026-12-14-four-benches-tables.html) and [mock-ups](../../../reports/designs/2026-12-14-four-benches-mockups.html) · **Size:** L · **Status:** closed

## Why

A new fortress shows all 22 workshops and 277 recipes at once. The design starts a fortress with four benches (the carpenter's, the mason's, the kitchen and the still) and has it unlock the rest. A dwarf works a study out over a few trials at a workshop it already has, or a dwarf who comes with a craft at level 5 brings that craft's workshop. Steps 1 and 2 of the design's six cover the spec text and content, and the system with its saves and tests. The game is unchanged until the switch that starts new fortresses with studies is turned on (step 4).

## What

- **Step 1, the content.** Two new tables in `workshops-and-recipes.md` § Studies, exported as `studies.json` with `row-order.md` numbers:
  - **Workshop studies:** 18 rows, one per workshop beyond the four.
  - **Recipe studies:** 48 rows that open 171 of the 277 recipes; the other 106 come with their workshop.

  The schema cross-checks each study row; the rules are listed in `content-rows.md`. One thought was added (`worked_out_craft`) and three announcements.
- **Step 2, the system.** `12` § Studies covers:
  - the study state in 12's saved state (absent means the fortress knows everything)
  - study orders through `AddWorkOrder { studyId }`
  - trials as `craft` jobs that use up their inputs, add `10 + 2 × level` points and grant XP
  - `StudyAdvanced`, `StudyCompleted` and `WorkshopBrought`
  - the level-5 rule on embark, arrival and level-up
  - `PlaceBuilding` refusing an unknown workshop
  - the Thane's whims and the tomb's coffin orders taking only known recipes

  Two switches control it. The scenario option `studies: true` (and `TestWorld.studies()`) turns studies on for one world. `STUDIES_AT_EMBARK` (off) will turn them on for new fortresses.
- **Tests.**
  - `test/unit/workshops/studies.test.ts`: 13 tests.
  - Scenarios: `st_four_benches`, `st_work_out_workshop`, `st_skill_counts`, `st_brought_at_embark`, `st_brought_by_migrant`, `st_recipe_study`.

## Decision

What this task does differently from the design, or settles where the design left it open:

- **What a study opens is named on the study row** (`workshop`, or a `recipes` list). The design added a study column to the 277 recipe rows and to the workshops table. Putting it on the study row keeps everything in one table, names generated recipes explicitly, and leaves `recipes.json` and `buildings.json` byte-identical.
- **A trial is a `craft` job** that runs a trial recipe the operator makes for each study (`study:<id>`; the order's `recipe` is minus the study's row number). It is not a new job type. So reach checks, out-of-reach handling, order-ahead, render poses, icons and the job announcements all work unchanged.
- **Trials the design named a corpse for take meat instead.**
  - The butcher's trial is "1 raw_meat or raw_fish or easy_meal", and the kennel's takes a meal or meat. Corpse items include dwarf corpses, which burial and corpse handling hold, and an `ItemFilter` cannot exclude them.
  - The kiln's trial is "1 soil_load or stone_block". The material alternatives with different counts the design gave cannot be expressed as one input.
  - The laboratory's trial is "1 glowcap or ore (glowcap, brimstone)", at count 1.
- **Bone splints and crutches stay at the craftsdwarf's** for now. The design moves them to the mason's, but that move changes play with studies off: it breaks the T-583 making-do perf test and the T-549 substitutes unit expectations. It belongs to step 4, when new fortresses start with studies.
- **A refused `PlaceBuilding` uses the existing `precondition_failed`.** The build menu's own wording, the ghost reason and the panels' strings are step 3. `strings:check` forbids unused keys, so they come with their UI.
- **Caravan requests are the player's** (20 § Requests), so they need no known-recipe filter. The Thane's whim and the tomb's coffin orders are the fortress's own choices, so both now take only known recipes.
- **A workshop brought by a dwarf** counts as studied: its points are dropped and its study orders are removed (an order's job is cancelled with `order_changed`). Points of an unfinished study survive removing its order, deconstructing the workshop and the death of the dwarf who earned them.
- **A testing fortress never studies** (02 § Testing mode).
- **The sites scenario (`st_sites`) of the design is not here.** Whether every site can reach every workshop through studies is a question about embark sites and supplies, so it moves to step 4 with the switch.

## Progress

- Content, schema checks, the system, saves, unit tests and the six scenarios are done.
- Every scenario and world from before the change plays the same. A fortress with no study state has no `studies` key in 12's save, so world hashes and goldens do not move.
- Follow-ups:
  - [T-1226-four-benches-ui](../../work/T-1226-four-benches-ui.md) (step 3)
  - [T-1227-four-benches-embark](../../work/T-1227-four-benches-embark.md) (step 4)
  - [T-1228-four-benches-hints](../../work/T-1228-four-benches-hints.md) (step 5)
  - [T-1229-four-benches-measure](../../work/T-1229-four-benches-measure.md) (step 6)
