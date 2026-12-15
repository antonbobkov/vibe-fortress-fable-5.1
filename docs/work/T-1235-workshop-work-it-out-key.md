# T-1235 — The workshop panel's `t work it out` says "Choose a study" while the studies are out of sight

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
