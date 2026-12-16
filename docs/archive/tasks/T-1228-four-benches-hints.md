# T-1228 — Four Benches, step 5: hints and the tutorial for studies

**Closed:** 2026-12-15, in 3754296a.

**Source:** [T-1225-four-benches-core](T-1225-four-benches-core.md); the Four Benches design, step 5 · **Size:** S · **Status:** open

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
- **The pass over the other hints** (revised with play-test 13's T-1237): a hint that names a workshop the hall has not worked out adds a sentence for each, "The hall works out the clothier's shop at the carpenter's workshop before it can build one." (`hint_containers` clothier, `hint_fuel` wood furnace, `hint_cage` kennel, `hint_magma` forge, `hint_glowcap` jeweler, `hint_cap` runeforge; the list is `HINT_WORKSHOPS` in `src/ui/hints.ts`). A sentence after the hint, not words inside it, so the hints table keeps one text and a fortress without studies reads it unchanged. Every "made at" in notes (Add order and the Workshop panel's recipe notes, a blocked workshop's fuel line, a stand's candles, a lever's mechanism, a whim, a squad's weapons) goes through `whereMade`/`workshopList`, which now add "(worked out at the kitchen)" to a workshop not known.
- **Play-test 13's T-1235:** `[t]` with the cursor off To work out moves it to the first study that can start (else the first open one, else the first), says "[t] again works out …", and the list scrolls it into view; a workshop with nothing left to work out drops `[t]` from its action rows.
- **Play-test 13's T-1236:** points are the unit, said with the figure ("0/60 points", "60 points"); trials are counts of items for a dwarf ("60 points: 6 trials of 1 log, 5 in stock", "would need 2 more trials"). Trials alone would not do: points per trial differ by dwarf, so a study's progress has no fixed count of trials. The last lines of the Build list's To work out split into "N more at workshops not built yet" and "N more with nothing in stock for a trial".

## Progress

- Done: hints, tutorial, the three leftovers, spec text, tests (`test/unit/ui/t1228-studies-hints.test.ts`; the tutorial e2e takes the mason's and the study). Play-test 13's T-1235, T-1236 and T-1237 folded in (`test/unit/ui/t1235-study-playtest.test.ts`). Screenshots at 1920 × 1080, both modes, before and after: `out/t-benches-hints-shots/`.
- Follow-up: [T-1238-four-benches-milestones](../../work/T-1238-four-benches-milestones.md).
