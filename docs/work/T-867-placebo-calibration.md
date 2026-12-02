# T-867 — Calibrate the paired sweep against placebos

**Source:** [T-849](../archive/tasks/T-849-proximity-wake.md) § Measured, and the decision · **Size:** M · **Needs:** — · **Status:** open

## Why

T-849's placebo (one extra draw on 18's stream after generation, no change in behaviour) read **trace** on the paired sweep: peril 4 deaths +24 and living −37.25 (−1.51 noises) against master `37a83c33` (run 46831750832 against 46773045487). A change that does nothing should pass well inside the noise.

Two likely causes, not exclusive:
- **The noise is too narrow.** The paired noise is the spread of seed-shift differences, but at peril 4 a re-rolled raid stream decides whole timelines (a fortress lives or dies), so the differences are heavy-tailed and four shifts of 24 seeds do not show the tail.
- **Master's timelines are selected.** Every adopted change had to pass the paired sweep on these same 80 seed-shifts, so master drifts toward timelines where they turn out well. Any re-roll then regresses toward the mean and reads as a cost, mostly at peril 4.

## What to do

- Run several placebos on master (different no-op draws: 18's stream, 10's, the generation stream), each a paired sweep against the same base. Record the spread of their pooled deaths, living and rise counts by peril.
- From that, either widen the noise (an empirical floor from the placebos, by peril) or change the judging rule (for example, judge a change that re-rolls a stream against the placebos' spread, not the base). Write the rule into `testing-strategy.md` § Judging a change by its paired seed-shifts, and teach `sweep:compare` to print it.
- Check selection: compare master's peril-4 deaths at the current seeds with fresh seeds or larger shifts that no change was judged on.
