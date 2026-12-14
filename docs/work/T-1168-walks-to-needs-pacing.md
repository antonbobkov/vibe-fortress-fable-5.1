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

## Decision (orchestrator, 2026-12-14)

C plus a rule change. No change to how often leisure comes, nor to the walk's speed.

1. **A hint for long walks.** When the fortress's average walk to bed, or to food and drink, passes `WALK_HINT_TILES` tiles, a hint says so: "Beds near the workshops save long walks" / "Food and drink near the workshops save long walks". Shown once, by the hint system's rules.
2. **Eat and drink nearer the work.** A hunger or thirst below its critical threshold takes its food or drink, and its chair, by the walk from where the dwarf stands, preferring a stocked spot near its work to the dining hall's stores far away. A critical need still goes to the nearest of anything, as before.

## Progress

- The pacing probe (`test/perf/pacing_probe.test.ts`) now measures the walks: for each need, the tiles walked before its `use`, the hours a dwarf-day on the way, and for a meal or drink its legs (to the item, to the seat); `PACE_PATHS=1` also measures the legal steps to the item taken and to the nearest it could have taken; the seed `reference` plays the reference fortress.
- What the search did (master, `three-years-p0-3` days 100–130, `PACE_PATHS=1`): a meal's item lay 20.2 steps away where the nearest edible one lay 16.6 (125 of 158 meals had a nearer one by the walk); a drink's 20.0 where the nearest drink lay 14.3 (145 of 261). The straight line with a level counted as four tiles ranks stores on other levels wrongly. The seat leg is the dining hall's: 19–20 tiles from where the food was taken, over days 8–224.
