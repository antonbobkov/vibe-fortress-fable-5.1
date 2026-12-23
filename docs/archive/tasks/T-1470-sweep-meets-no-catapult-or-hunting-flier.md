# T-1470 — The sweep meets no catapult and no hunting flier

**Closed:** 2026-12-22, in c62edebc3.

**Source:** the 2026-12-22 features check (t-features-1222-check): the twenty-seed sweep of master with the siege and flier watch (`test/perf/siege_flier_watch.ts`, run 51228222323) · **Severity:** minor (coverage) · **Size:** M · **Needs:** none · **Status:** open

## Why

Over the sweep's 80 seed-shifts the watch counted 66 ladders raised, 40 climbed, 24 pushed down and 12 dropped, but no catapult and no flier's dive. A catapult comes with a siege from Year 3 at schedule peril 4 (Year 4 at peril 3, 18 § Siege breakers), and the three-year sweep's sieges come in Year 2. The only fliers that came were cave bats (44, from roosts found); blood bats roost in cavern 2, which the three-year fortresses do not reach, and the crag eagle's biome rows are not the sweep maps'. So the paired verdict judges the ladders and nothing of the catapult or of a predator flier's dives over long play.

## What to do

A long probe that does, beside the sweep (not in its verdict): `test/perf/t_features_1222_saves.test.ts` can force a siege with ladders and a catapult on a played fortress (`SAVE_SIEGE_DAYS`), and saves and loads at each feature's first event; a seed on a mountain map, or a fortress that digs to cavern 2, would bring the hunters. Run it at perils 2 and 4 on Actions when a change touches 18's breakers or 08's fliers, and read the deaths, the walls broken and the dives. A sweep long enough for Year 3 sieges is the other way, at more than twice the cost.

## Decision

2026-12-22, t-features-1222-check: the check covered these by unit tests (two ladders at two places, catapult saves mid-throw, fliers on the wing), a local probe of soldiers and archers against crag eagles and blood bats, and one run of the probe (measure.yml 51238679020: `three-years-p4-1`, `p4-4`, `p2-7` and `p2-3` at shift 0, sieges forced on days 250 and 300): each siege's catapult was set and threw, ladders went up, were climbed and pushed down, and every load run beside the game at those moments played on equal. A standing probe is left open as above.

2026-12-22, t-siege-tail-1222: the standing probe is `test/perf/breakers_probe.test.ts`, run with `gh workflow run measure.yml --ref <branch> -f suite=breakers`. It runs on demand, not on a schedule: a schedule would spend minutes on commits that touch neither system. It is written up in [testing-strategy.md § The breakers probe](../../process/testing-strategy.md#the-breakers-probe).

- Four seeds at perils 2 and 4 (`three-years-p4-1`, `p4-4`, `p2-7`, `p2-3` at shift 0), one job each, to day 330. Sieges of 24 with two ladders and a catapult are forced on days 250 and 300, through the threats system's arrivals as the saves probe forces them.
- Two hungry crag eagles come from days 230 and 280, by daylight, two levels over a dwarf in the open. A blood bat's roost is in cavern 2, which the three-year fortresses do not reach, and spawning a roost flier with no roost would not be its behaviour.
- Each seed writes `SiegeFlierWatch`'s figures, the walls and doors broken by what, the locks picked and the dwarf deaths by day. A seed fails when its sieges carried no ladder to the walls, set no catapult, or its eagles made no dive.
- No saves and loads beside it: `t_features_1222_saves.test.ts` does that.
- The probe imports `three_years_seeds.test.ts`, which registers its twenty seeds in the importing file, so the job runs `-t "breakers probe"`. The first run (51256262252) had no filter, played the twenty seeds first, and was cancelled.

**The first run** (51267897122, on `ad071068e`, this branch: master with T-1468 and T-1471; about 12 minutes a job):

| Seed | Dwarf deaths | Ladders raised / climbed / pushed / dropped | Catapults set, shots (hits) | Doors broken (by the catapult) | Eagle dives, blows, eagles dead |
|---|---|---|---|---|---|
| `p2-3` | 18 (12 by archers) | 0 / 0 / 0 / 2 | 4, 30 (15) | 4 (3) | 4, 8, 2 |
| `p2-7` | 7 | 7 / 3 / 1 / 0 | 2, 10 (8) | 2 (2) | 4, 7, 2 (one tame creature killed) |
| `p4-1` | 6 (all by archers) | 4 / 2 / 1 / 0 | 3, 23 (10) | 4 (3) | 4, 7, 0 |
| `p4-4` | 15 | 4 / 3 / 2 / 2 | 1, 3 (2) | 1 (0) | 4, 7, 0 |

- No catapult broke a wall; they went for the gate's doors.
- `p2-3` failed the first assertion, "a ladder raised": both of its sieges' ladders were dropped when their carriers fell, and its catapult broke both gate doors, so no ladder was needed. That is play, not a fault, so the assertion now counts a ladder carried to the walls (raised or dropped).
- Nothing here asks for a fix. The archers' share of the deaths (26 of 46) is the siege's ranged party, as in the sweep.

Gates: ci.yml 51270629010 green on `b2485127e` (e2e: 64 passed); `sweep: batched` (script and probe only).
