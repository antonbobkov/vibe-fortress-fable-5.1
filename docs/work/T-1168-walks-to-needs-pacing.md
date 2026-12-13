# T-1168 — Over two years a dwarf spends more of its day walking to its bed, food and the hearth than using them

**Source:** [play-test 9](../../reports/audits/2026-12-13-playtest-9.md) · **Size:** M (a measurement and a decision first) · **Needs:** the owner's choice of lever · **Status:** open

## Why

The owner's notes say sleep and food come too often. T-1128 made the stretches longer, and they hold over two years. The pacing probe (`test/perf/pacing_probe.test.ts`, measure run 49075656442, days 8–224) on a new seed (`pt9-a`) and on `three-years-p0-3`:

| | `pt9-a` | `three-years-p0-3` |
|---|---|---|
| Hours between sleeps (median) | 31.3 | 31.0 |
| … of them at work | 11.4 | 6.0 |
| Hours between meals / drinks | 104.5 / 64.9 | 104.4 / 64.5 |
| Share of the day: sleep errand | 17.5% | 17.4% |
| … asleep in a bed or on the floor (`use`) | 6.9% | 9.6% |
| Share: eat, drink, leisure | 5.2, 4.7, 16.8% | 5.2, 4.9, 15.6% |
| Share: all need errands, in use / walking | 18.7 / 25.4% | 21.7 / 21.4% |
| Share: work / other (idle, duty, flight) | 32.4 / 23.5% | 27.2 / 29.7% |

T-1128 measured work at 43–45% of the day over days 28–112 of the first year; over two years it is 27–32%. Of the time on need errands, more than half is the walk: a dwarf on its way to bed in `pt9-a`'s day-180 save took 150–375 ticks (3–7.5 game hours) to cross 20–30 tiles and a stair (`out/t-playtest-9-shots/`, sampled in the test build). So what a player sees is dwarves walking to bed, to the dining hall and to the hearth much of the time, which reads as "they sleep and eat all the time" even though each need comes about as rarely as T-1128 set.

## What to do

A decision for the owner, then a change and its paired sweep:

- **A. Leisure less often.** Leisure (social, comfort, the hearth) is 16–17% of the day, about as much as sleep; halve how often comfort and joy pull a dwarf off work.
- **B. Walk faster on a need errand** (a need's walk at ×1.5), so the trip to bed and table costs half the hours. A trade-off like T-1128's: less realistic, more work seen.
- **C. Nothing in the rules:** the walks are the fortress's layout; add a hint when the average walk to bed passes N tiles ("Beds near the workshops save long walks").

## Tests

The pacing probe's figures before and after (work share up, need walking down), the paired twenty-seed sweep for a rule change, and a unit test of the changed rate.
