# T-873 — The siege breakers' six-year cost at peril 4

**Source:** [T-827's work file](../archive/tasks/T-827-siege-breakers-pacing.md), its six-year probe (a decision made in the merge) · **Size:** M · **Needs:** — · **Status:** open

## Why

T-827's six-year probe (`test/perf/t827_six_year_probe.test.ts`) played four timelines with every siege-breaker row on, then with every renown floor out of reach. Peril 2 is close to free: 22 against 20 dead on `three-years-p2-3`. Peril 4 is not:

- `three-years-p4-1`: 124 against 69 dead, 15 against 64 living at the end. Years 1 to 5 went better with breakers (41 against 67 dead). The gap is Year 6, where a siege of 40 killed 42 on day 603 with no breaker line at all: an ambush the day before had left the alert up with dwarves outside.
- `three-years-p4-4`: 50 against 33 dead, 21 against 67 living. No single massacre: every breaker raid ended "looted", and the fortress stalled at 21 to 29 living.

The three-year sweep does not see this (T-825, T-826 and T-827 each passed it), so the cost lands in Years 4 to 6. The breakers stay on; peril 4 is meant to be hard, but a fortress that stalls for years after every raid is looted is not the intended curve.

## What to do

- Trace `three-years-p4-4` with breakers on (the probe's case, on Actions): what each looting raid takes and kills, and why the fortress does not recover its numbers between raids (migrants, births, food, mood).
- Trace `p4-1`'s day 602 to 603: whether the ambush's alert keeping dwarves outside is the script's fault (a player would call them in) or a rule's.
- Then decide the dial, if one is needed: the peril-4 columns of `src/content/siegeBreakers.json` or the renown floors. Re-run the probe's peril-4 cases and record the before and after.
