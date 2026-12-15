# T-1228 — Four Benches, step 5: hints and the tutorial for studies

**Source:** [T-1225-four-benches-core](../archive/tasks/T-1225-four-benches-core.md); the Four Benches design, step 5 · **Size:** S · **Status:** open

## Why

Once a new fortress starts with four benches (step 4), a new player has to learn that a workshop is worked out at another, or brought by a dwarf with the craft. Nothing in the hints or the tutorial says so yet.

## What to do

- **Hints.** Add a hint when the player first opens the Build menu with a greyed workshop. Add one when the first study completes, and one when a dwarf first brings a workshop.
- **Tutorial.** Change the tutorial step that builds a workshop so it builds one of the four, then orders the craftsdwarf's study at the mason's.
- **Wording.** Keep the design's wording ("work it out", "brought by").

## Tests

Hint triggers in the UI unit tests. The tutorial e2e steps with studies on.

## Decision

- **Four hints**, worded with the design's "work it out" and "brings":
  - `hint_study`: the first time Build › Workshops lists a workshop not known (under To work out, or counted by its last line), at the player's action, also in the tutorial.
  - `hint_study_done`: on the first `StudyCompleted`, after its line. It names no dwarf or trial count (the design's "{dwarf} needed {n} trials"): trials of one study are often made by several dwarves, and counting them would need new saved UI state. It works for a recipe study too, which often comes first.
  - `hint_brought`: on the first `WorkshopBrought`, a party's at embark or a migrant's.
  - `hint_butcher_unknown`, the design's owner-approved hint: hourly, while a fresh corpse of a butcherable species lies and the butcher's shop is not known. Its words name the trial T-1225 settled on (meat, fish or a meal), not the design's "kills or fish".
- **The tutorial** builds the mason's workshop (step 7, "a new hall knows four of them"), then a new step `study` (check `study_ordered`) orders the craftsdwarf's study through Orders › Add order, typed "craftsdwarf": the Build list lists a study only once its host is built, and the tutorial's mason's is only planned then, while Add order lists every study. `order_queued` now counts recipe orders only, so the study's order does not pass the order step. Twelve steps.
- **The leftovers of T-1226:** a study row's status row reads "↑↓ choose · Enter work it out · Esc back" ("· being worked out ·" once ordered); in Add order a chosen study's quantity, mode and material rows give way to one dim line in the same rows (the list keeps its height) and `Tab` skips them; in graphics mode the Build list's study rows are cards with a blank line under each.
- **The pass over the other hints:** those that name a workshop (fuel, containers, glowcap, cage, hunter, cap) stay true with studies: they name what makes a thing, and the Build list says how to work the workshop out. None changed.

## Progress

- Done: hints, tutorial, the three leftovers, spec text, tests (`test/unit/ui/t1228-studies-hints.test.ts`; the tutorial e2e takes the mason's and the study). Screenshots at 1920 × 1080, both modes, before and after: `out/t-benches-hints-shots/`.
- Follow-up: [T-NEW-four-benches-milestones](T-NEW-four-benches-milestones.md).
