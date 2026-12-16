# T-1235 — The workshop panel's `t work it out` says "Choose a study" while the studies are out of sight

**Closed:** 2026-12-15, in 3754296a.

**Source:** play-test 13 (`reports/audits/2026-12-15-playtest-13.md`, finding 4) · **Size:** S · **Needs:** — · **Status:** open

## Why

A carpenter's workshop panel opens on its recipes, and the foot shows `t work it out`. I pressed `t`. The status line said "Choose a study under To work out.", but that section was below the fold and the panel did not move (`reports/audits/2026-12-15-playtest-13/06-work-it-out-offscreen.webp`). I had to scroll down the recipe cards to find the studies, select one, and press `t` again. The key is always shown, but it only works with the cursor already on a study row (`src/ui/panels/orders.ts`, the `t` handler with the `ui.workshop.study_choose` notice).

## What to do

- When the cursor is not on a study row, `t` moves it to the first study under To work out that can be started (or the first one, if none can), scrolls it into view, and shows its foot. A second `t` orders it.
- With no study at this workshop, hide `t` from the foot or dim it.

## Spec

12 § Studies (ordering a study from the workshop panel) and 24 § Workshop panel keys.

## Tests

A UI test: a carpenter's panel open with the cursor on a recipe. `t` puts the cursor on the first startable study and it is in view; `t` again queues that study.

## Decision

- `[t]` with the cursor off To work out moves it to the first study that can start (not ordered, its `after` done, a trial runnable here), else the first open one, else the first; the list scrolls it into view and the rows under the orders explain it. The status row says "[t] again works out the bowyer's workshop."; a second `[t]` orders it. If the study it lands on is ordered already or waits for another, it says so as before.
- A workshop with nothing left to work out drops `[t]` from its action rows; `t` there still says "Nothing is left to work out here."

## Progress

- Done with T-1228 on its branch: `src/ui/panels/orders.ts` (`orderStudy`, the action rows), 12 § Player-facing, `panels.md` § Workshop, `ui-keymap-and-screens.md` § Workshop. Test: `test/unit/ui/t1235-study-playtest.test.ts`. Shots: `out/t-benches-hints-shots/{before,after}-{glyphs,graphics}-12..14-workshop-*.png`.
