# T-1229: the three-year fortress with studies, measured (Four Benches, step 6)

Twenty-seed sweeps of the three-year fortress (20 seeds × shifts 0, 50, 100, 150 = 80 seed-shifts; Balanced party), with `STUDIES_AT_EMBARK` on, paired by seed and shift with a baseline that knows everything (`DEEPHOLM_STUDIES=0`). `test/perf/study_watch.ts` records each seed's studies and beds in its result file.

| Run | What |
|---|---|
| 49590420403 | Baseline, studies off, at 41659bff (verdict pass) |
| 49695390808 | Studies on, every script fix but the last, sizes as designed |
| 49706461268 | Studies on, final (b02c488a): the forge's kit studies tuned; paired with 49590420403 |
| 49706472857 | `three_years_main` at b02c488a: pass |

## What the sweeps found first

The first studies-on runs measured the three-year script, not the studies. Each fault below came out of a sweep or of the trace `test/perf/t1229_study_trace.test.ts` and was fixed in the script's player (`test/scenarios/script-studies.ts`, `three_years_economy.ts`), each with a test in `test/unit/t1229-*.test.ts`:

- The script never ordered a workshop study: its site checks took the ghost's `not_known` for a bad site, so no seed had a wood furnace or a smelter in three years.
- A global study order waited behind the busy carpenter's own orders for three years (the game rule: [T-NEW](../../docs/archive/tasks/T-1246-global-study-order-waits.md)).
- A study whose labor no adult had waited (the script keeps its specialists to their labors).
- A study order went with the forge the script moves below, and was never ordered again.
- The squad's kit orders, refused while their studies ran, were given again to the forge since moved, and later behind the iron goods ordered meanwhile: the squad was never armed in metal and `three_years_main` forged no mail shirt.

Two game faults: a save with a study order standing crashed (master's T-1234 fixed the same in the meantime, and this branch takes its fix), and a bed's fiber waited on the farmer's workshop's study (below).

## Studies on against off (final sweep, paired)

| | Studies off | Studies on |
|---|---|---|
| Living at year 3 (pooled mean of the four shifts) | 1314 | 1207 (−107, 2.8 noises) |
| Dwarf deaths (pooled) | 106.8 | 110.5 (+3.8, 0.3 noises) |
| Living, peril 0 / 2 / 4 | 501 / 464 / 349 | 503 / 402 / 302 |
| Extinct fortresses, of 80 | 0 | 4 (peril 2: 1, peril 4: 3) |
| Squad reached its fighting bar, peril 2 / 4 | 21 of 26 / 6 of 24 | 7 of 26 / 2 of 24 |
| Year-1 wealth, peril 2 (mean) | 26,400 | 16,900 |
| First bed (median day) | 11 | 10 |
| Beds for every adult (median day) | 81 | 80 |
| Floor nights, year 1 by season | 59 / 32 / 21 / 5 % | 60 / 33 / 14 / 2 % |

The sweep's own verdict passes (living 1207 against a bound of 934.5); the paired verdict calls it a cost: at peril 0 the halls are the same, at perils 2 and 4 they hold 13% fewer dwarves by year 3.

## Pacing

Workshops known by the end of year 1: median 7 of 18 (5 to 10); by year 3, 12. The two the Balanced party brings (craftsdwarf's, jeweler's) are known on day 1.

| Workshop | Known (median day) | By study / migrant / never | Wait from order (median, max) |
|---|---|---|---|
| Wood furnace | 13 | 78 / 0 / 0 | 8, 18 |
| Smelter | 28 | 78 / 0 / 0 | 11, 39 |
| Forge | 33 | 43 / 35 / 0 | 20, 102 |
| Kennel | 57 | 46 / 31 / 1 | 30, 105 |
| Kiln | 116 | 41 / 36 / 1 | 5, 160 |
| Loom, clothier's | 121 | 37 / 40 / 1; 74 / 0 / 4 | 14 and 8, 170 and 153 |

Recipe studies are done a median 2 to 21 days after they are ordered; the longest are steel (150 points, median 21 days, 22 of 73 not done by the end, ordered on day 225) and the statuary (150, median 15). The script orders the later workshops when it wants them (the kiln, loom and clothier's near day 120), so their days are its plan, not the studies'. Nothing stayed stuck in numbers: of each workshop study, 0 to 4 of the 78 were still waiting at the end (the longest from day 113, a loom and a kiln); of steel, 22 of 73, ordered late in year 2 and waiting on flux and fuel as the alloy itself does.

A fortress made a median 104 trials (61 to 132), about 26 dwarf-days at skill 0, by 19 dwarves, and spent on them a median 13 logs, 9 stones, 10 ore, 48 bars (70 before the tuning), 6 meals, 6 cloth and 45 drinks.

## What was tuned, and why

- **`forge_blades` and `forge_mail`: 100 points and 2 bars a trial → 60 and 1 bar.** In sweep 49695390808 the squad reached its bar in 9 of 26 seed-shifts at peril 2 and 1 of 24 at peril 4 (22 and 6 off), and these two studies took 40 of a fortress's median 70 bars spent on trials. After: the studies are done a median 6 and 9 days after they are ordered (10 and 15 before), the bars spent fall to 48, and the peril-4 squad's best metal pieces rise from a median 0.5 to 2.5.
- **Flax and sporecloth are processed into fiber at the kitchen**, not the farmer's workshop (play-test 13: no bed until the farmer's workshop was worked out; everyone on the floor by day 21). The sweep's fortress stuffs its beds from straw and brings 3 beds, so its first bed is the same day on and off (above); a hall with flax and no straw, as in play-test 13, waited on a study for every bed. A starting bench now makes the stuffing, as bone splints are made at the mason's. Chosen over a cheap early study because no need should wait on one.
- The study constants (`STUDY_POINTS_BASE` 10, `STUDY_POINTS_PER_LEVEL` 2, `STUDY_TRIAL_TICKS` 300, `STUDY_TRIAL_XP` 8) and the other sizes and trials: measured and kept. The workshops open across the first year as designed.

## The cost at peril: the squad that waited for a smith

The decide row in `docs/fun-features.md`, left as it is for the owner: with studies on the forge is known on a median day 33 (studied in 43 seed-shifts, brought by a migrant smith in 35), where without studies it stood on about day 6. The forge's study needs bars, the bars the smelter's study (day 28), and the kit then waits on the blades and mail studies. The squad arms half a year later, and that is the 13% at perils 2 and 4 and the four extinct halls (peril 2 and 4 sieges of days 58 to 190 met an unarmed squad). It is the trade-off the row names; if it should go, the smallest changes would be a Balanced party that brings a smith at 5 (its forge known on day 1), or the smelter's and the forge's studies at 60.

## Play-test 14's notes

- **A brought workshop missing on the paused arrival**: T-1231 (this branch) runs the bringing check at the arrival.
- **Stone**: on deep soil the mason's studies of stone things (fittings, statuary, the mechanic's) wait for stone, as their work does; the kiln's trial takes soil. Kept, with no stone in the supplies; the sweep's sites dig stone from the first week.
- **The kennel's trials eat meals**: six trials at skill 0, so six meals (the sweep's median); with the butcher's, about a dozen. Kept: not a famine on its own.
- **The four-benches milestone** (`m_benches`) is out of reach on a site with no ore or gems: it wants the laboratory, the runeforge and the smelter, whose trials take glowcap or ore, a bar and a gem, and ore. Kept.

## One seed's witness

`three-years-p4-5` at shift 100 failed its T-156 witnesses in the final sweep: a living fortress of 54 with its gate walls not built at the end, after a Gloam raid on day 283; its meals went from 773 to 0 and its wealth from 80,000 to 34,000 between days 280 and 308. Not traced here: [T-NEW](../../docs/archive/tasks/T-1247-p4-5-gate-witness-studies.md).
