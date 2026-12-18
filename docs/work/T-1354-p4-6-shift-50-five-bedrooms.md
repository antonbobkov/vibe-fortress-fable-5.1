# T-1354 — Seed p4-6 at shift 50 skips a Year-2 wave and ends with five bedrooms, not seven

**Source:** T-1348..T-1353's paired sweep (measure run 50209493571, sweep job p4-6 shift 50; base run 50206294716) · **Size:** S · **Needs:** trace · **Status:** open

## Why

In the paired sweep of the late-game fixes, `three-years-p4-6` at shift 50 failed its T-156 witnesses with `[ 'seven bedrooms (5)' ]`. The fortress lived three years at peril 4: 13 dwarves at year 1, 13 at year 2, 22 at year 3, 16 deaths, 23 raids. The base sweep at 4a4face95 grew the same seed and shift to 13, 20 and 41, with the same 16 deaths. So this timeline lost a migrant wave in Year 2 and with it the dwarves the script builds bedrooms for. The paired verdict passed (deaths +8, living -0.5, both under a noise), but a sweep job failing is red on the run.

The branch's only change to the simulation is the Thane's draw (10 § The Thane's whim): a whim already met when drawn is not drawn. That moves every timeline with a Thane. A fortress that used to get a free met whim (312 superior items in stock) now has to meet one, so its hall spirit may be lower in some seasons, and a wave can be skipped while spirit is below Content. That may be what happened here, or it may be a plain chaotic move at peril 4.

## What to do

- Trace p4-6 at shift 50 on the branch and the base (`suite=perf`, `file=test/perf/three_years_seeds.test.ts`, `perf_filter=p4-6`, `perf_env=THREE_YEARS_SHIFT=50`): the Year-2 wave (skipped, and why), the whims drawn and met, and the hall spirit at each season change.
- If met whims carried this fortress's spirit, look at whether the whims the script can meet are too few. If the witness asks seven bedrooms of a fortress that lawfully stays small, make it scale with the population instead.

## Spec

- `docs/04-implementation/testing-strategy.md` (the three-year witnesses, T-156); `docs/02-systems/10-dwarves.md` § The Thane's whim; `docs/02-systems/21-immigration.md` (waves and spirit).

## Progress

- Traced p4-6 at shift 50 on the branch's code (t-late-fixes, 63912b855) and the base (4a4face95), each reproducing its sweep hash (`116f7276f2d8dc14`, `4c9a9df44b5364df`), with a season trace (spirit, eligibility, whims, rooms, beds) and a weekly axe trace (runs 50237715468/50237718930, 50239897242/50239909645, 50242662362/50242666283; trace code on branches `t-p46-trace` and `t-p46-trace-base`, not for master).
- **Not a skipped Year-2 wave, and not the whim's spirit.** The timelines part on day 65, when the first raid kills another founder: on the branch the founding woodcutter, who held the only axe. The whims don't lower spirit: the branch met three of four (a missed whim grumbles only the Thane), the base two of two; the Thane died on day 130 on the branch and on day 65 on the base. Both got a wave on day 141; the branch lost three to the day-130 raid, then ten more to a wolf pack that hung about the gate from day 202 to 250 (bled out in the hospital), and its Year-3 spring roll was skipped for spirit (53.7, under 55) with 13 dwarves; it regrew from 8 on day 253 to 23 by day 281.
- **The five bedrooms are beds, in both timelines.** Every bedroom plan was dug and zoned by day 113, but the fortress had six beds built from day 85 to the end (base: to day 281). The carpenter's bed order (9 to 18 to make) never ran: no log in stock for most of days 78 to 150 and 210 to 285 (`noLogDays` 195; base 146), with 150 trees of the plan standing. On the branch the founder's axe went with the day-65 raiders; the forge's two axes came on day 150 to general dwarves who took their other work first (nine others left the chops to them); wolves killed both, and their axes lay loose for a month (days 246 to 281) while 44 chops stood open. The few logs felled went to the charcoal kiln. The base's founder lived, held the only axe as a soldier and hauled; it recovered on time only because its felling came back in Year 3 (37 trees) and beds were built from day 281.
- **Decision: the three-year script's play.** Like T-890's wood gone, a player whose carpenter has waited a season for a log while beds wait puts the mason on the beds. `woodGone` (three_years_fortress.ts) is now also true after `STONE_BEDS_DROUGHT_DAYS` (28) with no log in stock while a wooden bed waits at one of the script's bed sites (`logSeenTick` in the economy state); the rest is T-890's stone-bed switch. Spec: docs/process/testing-strategy.md § the three-year script's beds.
- Test: `test/unit/t1354-stone-beds-drought.test.ts` (the drought turns a waiting wooden bed to stone with trees standing, which fails without the fix; the drought counts from the last log seen; no bed waiting, no switch).
- Paired sweep 50245896704 against base 50239969638 (bfb741dc3); CI 50245904700.
