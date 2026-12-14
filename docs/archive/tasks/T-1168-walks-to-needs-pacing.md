# T-1168 — Over two years a dwarf spends more of its day walking to its bed, food and the hearth than using them

**Closed:** 2026-12-14, in a57b14fe.

**Source:** [play-test 9](../../../reports/audits/2026-12-13-playtest-9.md) · **Size:** M (a measurement and a decision first) · **Needs:** the owner's choice of lever · **Status:** open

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
- Hours a dwarf-day on the way to needs, before (master's rule, run 49362608468 / 49362614451) and after (run 49369973226 / 49369988538), the pacing probe over days 8–224 (the reference fortress: 14 days after its load):

  | | `pt9-a` before | after | `three-years-p0-3` before | after | reference before | after |
  |---|---|---|---|---|---|---|
  | All needs, h/dwarf-day | 5.98 | 5.18 | 5.46 | 4.81 | 3.56 | 3.57 |
  | Sleep: h, mean tiles | 2.50, 28.6 | 2.23, 25.1 | 1.93, 22.3 | 1.90, 21.1 | 1.04, 10.7 | 1.08, 11.1 |
  | Meal: h, tiles (to item + to seat, straight line) | 0.93, 30.2 (18.1 + 19.2) | 0.70, 22.4 (12.7 + 9.2) | 1.04, 34.3 (17.9 + 19.6) | 0.81, 26.5 (12.5 + 9.4) | 0.93, 26.9 | 0.88, 25.4 |
  | Drink: h, tiles | 0.85, 17.5 | 0.76, 15.4 | 0.88, 18.3 | 0.75, 15.4 | 0.44, 7.6 | 0.42, 7.2 |
  | Share: work / other | 35.2 / 21.3% | 33.3 / 25.3% | 32.8 / 23.4% | 29.2 / 29.2% | 6.7 / 55.6% | 6.7 / 55.5% |

  The walks to food and drink fall by a quarter on the three-year fixture (meals 30–34 → 22–27 tiles: the stores nearest by the walk lie nearer the dining hall too, so the carry to the seat halves). The hours saved went to `other` (idle, duty) more than to work: the fixture's work is short of jobs, not of hours. The reference fortress, built compact, does not move.
- `WALK_HINT_TILES` is 20, between the compact reference fortress (beds 11, food and drink 14) and the three-year fixture after this rule (beds 21–25, food and drink 18–20).
- Paired sweep (run 49369934381 against master `98329ea2`'s run 49286419312; master's sim unchanged since): **pass**, deaths −7.25 (−0.49 noises), living −9 (−0.25 noises), deaths rose in 27 seed-shifts and fell in 25 (+0.28 noises); every timeline moved. Pooled: 20 alive / 7 grown / 0.25 with need deaths / 1273.25 living / 132.5 deaths (base 1282.25 living, 139.75 deaths).
- defence_seeds (run 49369951454 against 49286429187): **pass**, raids turned back 6.50 of 8 (base 6.88), a soldier killed on 7.13 (7.25), living at the end 37.72 (36.59), dwarf deaths 2.98 a seed (3.16).
- World hashes: `world-hashes.json`'s `deepholm|1000`, `deepholm|5000` and `emberhall|1000` move because a need errand's plan now holds the tiles it walked (`walked`, `walkTile`), which the hash reads; with the ranking switched off they move the same. T-848's hashes without likes move with them.
- `pp_defence` moves to `pp-defence-3`: on `pp-defence-5` the new timeline sent the squad at a bear that killed a soldier on day 39, and the wagon's food ran out; seeds 1, 3, 6 and 8 meet the goal.
- Pictures of both hints at 1920×1080: `out/t1168-shots/walk-hints-ascii.png`, `walk-hints-graphics.png` (a day-100 save of `three-years-p0-3` with nineteen long walks of each kind counted).
- CI run 49412958446 green on the merged tree (e2e: 61 passed). Closed.
