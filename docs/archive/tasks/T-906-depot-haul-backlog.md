# T-906 — goods bought from a caravan lie at the trade depot for months behind the haulers' backlog

**Closed:** 2026-12-06, in 79d6ad95.

**Source:** [T-901's work file](T-901-medical-goods-below.md), its traces 47592917558 and 47591219831 · **Size:** M · **Needs:** — · **Status:** open

## Why

In T-901's first change the three-year script's dressings store took its hauls at the general haul priority (`HAUL_PRIORITY`). The bandages and cloth bought from a caravan then lay at the trade depot, outdoors by the caravan road, with their `haul_to_stockpile` jobs open and unclaimed for months while the fortress's wants set held 100 to 240 items: `three-years-p4-1` at shift 0, 31 cloth from day 188 to day 300; `three-years-p4-3` at shift 0, from day 125 to the end of Year 3, while the store below had room. The parties that reached the gate carried them off there. T-901 raised its own store to the larder's priority; every other good bought (the seed for the seed store, the armour, the steel bars, the flux) still goes at the general one.

## What to do

- Measure the backlog over a sweep: the wants set's size by day, the days a bought good waits at the depot before it is picked up, and what the parties carry off from the depot's tile (`dressings_watch.ts` shows how to read it).
- Decide whether it is the script's to answer (a player raises the stockpiles bought goods go to, or keeps haulers for the depot after a caravan) or 13's (a haul job's choice among hundreds at one priority, nearest first, leaves the far ones for ever: 11 § Assignment does not age a job). Judge any change by a paired sweep.

## Decisions made in the work

- **The script's to answer, not 11's or 13's.** 11 § Assignment says outright that priority is strict, that a job does not age and that the player raises a job that waits, and T-570 kept it so for the same reason: aging would move every fortress and blur the priorities a player sets. The measurement agrees with the rule's reading: at the base, the goods at the depot that waited had an open `haul_to_stockpile` job at the general priority, behind 70 to 170 goods wanting hauling on a year's average at perils 2 and 4 (up to 880 on a day), the fortress's dwarves idle 2.3% and 0.6% of the looks. A player who has just traded sees what lies at the depot and raises it.
- **`clearDepot`: each look, the open haul of every good lying loose on the depot's tiles goes to DEADLINE (4), the crafts excepted** (`test/scenarios/three_years_economy.ts`, called from `checkEconomy` before its once-a-day steps). DEADLINE is the priority the script already gives the goods it carries to the depot for a visiting caravan; the larder's priority (5) would leave the depot's hauls among the routine work of the same priority, nearer to every worker, where T-570's jobs waited. Not only the bought goods: the stone taken back for the mason (`takeBackStone`) and the goods a departing caravan returned lie there the same way. The crafts stay: they are the next caravan's goods, which the script sends back to the depot. `SetJobPriority` per job, not the stockpiles' priority: the bought goods go to the surface stockpile, the seed store, the dressings and flux stores, and raising those would raise the whole backlog bound for them.
- **Measured with a read-only watch on both sides** (`test/perf/depot_watch.ts`, in the sweep's seed; `T906_TRACE=1` adds a daily line of each good at the depot with its haul job and `items.haulState`). The base branch `t906-base` is master `af1d7cb4` with the watch (`eea914c4`), so that the base sweep is the measurement too.
- **What still waits is a stockpile with no room** (`full`), not the priority: filed as T-909 (below).
- **No rule changed**, no world hash or seed hash moved (the unit files that play the three-year script pass unchanged). **No new fun feature.**

## Measurements

At `b1817e58` (the change) against `t906-base` at `eea914c4`.

- **Paired sweep**: change 47638516850 against base 47638514284: **pass**. Deaths 113.75 → 130.75, **+17** (± 13.61, +1.25 noises); living 1093.75 → 1076, **−17.75** (± 36.3 floor, −0.49 noises); deaths rose in 30 seed-shifts and fell in 23 (+0.96 noises); 80 of 80 timelines moved. By peril: peril 0 deaths 1 → 1.5, living 489.25 → 490.5; peril 2 deaths 48.5 → 48.75, living 385 → 366.75; peril 4 deaths 64.25 → 80.5 (+16.25, ± 12.84 floor, 1.27 noises), living 219.5 → 218.75. Nothing at 1.5 noises. At perils 2 and 4 the deaths by cause over the four shifts went bled out 302 → 335 and killed 128 → 157; the sprung ambushes' toll did not rise (by the script's first answer: met at the gate 93 → 76 dead, stood down 178 → 133, in the halls 12 → 60), so the rise is not dwarves met on their way to the depot.
- **The depot** (`depot_watch.ts`; a sweep's figures, means over the four shifts):

  | | Peril 2 base | Peril 2 change | Peril 4 base | Peril 4 change |
  |---|---|---|---|---|
  | Goods wanting hauling, mean of the three years' daily means | 127 | 103.1 | 118.9 | 110.7 |
  | Bought goods at the depot, unit-days | 152,674 | 80,548 | 129,040 | 47,644 |
  | Bought seed at the depot, unit-days | 64,280 | 17,452 | 65,698 | 9,826 |
  | A bought stack's days at the depot before hauled: median / 90th percentile | 9.5 / 51.5 | 2.5 / 30.3 | 13.5 / 66 | 3.3 / 27.5 |
  | Bought goods the parties carried off the depot, units | 205.5 | 200.25 | 994.25 | 678.5 |
  | Of them seed | 80 | 93.25 | 523 | 282.75 |
  | All goods the parties carried off the map, units | 901.5 | 982.75 | 3,453.75 | 3,058.75 |

  At peril 0 nothing changed (bought goods 128,367 → 132,174 unit-days): the goods waiting there have no stockpile with room. At the base the open hauls stood at the general priority (6) almost all, 52 and 62 a day at perils 2 and 4, against 7 at 5.
- **Traces** of the change (`T906_TRACE=1`): `three-years-p2-6` at shift 100 (run 47684325217) and `three-years-p4-4` at shift 150 (run 47684327875), the seed-shifts with the most bar-days at the depot. Of the goods that had lain there five days or more, nearly every stack-day was `full` (no stockpile with room accepts it): bought bars 2,253 and 1,014, bought stone 2,275 (p4-4), own stone 1,437 and 1,643, logs 1,772 and 1,373. Raised hauls still open after five days were a few hundred stack-days, `three-years-p4-4`'s bought farm goods most of them.
- **The ambushes in the halls, traced** (the sweep's toll by first answer: in the halls 16 ambushes and 12 dead at the base, 22 and 60 with the change). Four seed-shifts carry it, 0 → 50 of the +48 dead: `three-years-p4-1` shift 50 (0 → 16), `p4-2` shift 150 (0 → 15), `p4-4` shift 150 (0 → 12) and `p2-5` shift 0 (0 → 7); elsewhere it went both ways (`p4-3` shift 100 7 → 0, shift 150 2 → 7). Each was played again on the change with the watch's trace (`d0569938`, read only; runs 47688302998, 47688305663, 47688308491, 47688311755: the same deaths, 20, 17, 30 and 17), which logs every claim of a raised haul with the alert and the hostile parties on the map, the first watch at which a hostile party has a member indoors, and the dwarves out on raised hauls while a party is on the map. Findings:
  - All 505 raised claims in the four were made under a Calm alert; 8 while a party the fortress had not seen was on the map (thieves, or an ambush still outside), and none of those parties came in behind them, but for `p4-2`'s day-221 ambush, indoors 2 ticks before the claim (1 dead; at the base the same ambush also went in the halls, 0 dead).
  - At the watch at which each costly ambush first had a member indoors, no dwarf held a raised haul and none was outdoors on one; the last raised claim was 14 days earlier (`p4-1`, day 201, 16 dead; it came in under a hearth alert), 11 days (`p4-2`, day 279, 13), 10 days (`p4-4`, day 191, 8), 9 days (`p2-5`, day 229, 7) and half a day (`p4-4`, day 270, 4: claimed with no hostile on the map, the ambush arriving after). `clearDepot` touches no door or lever, and with every claim under Calm the gate stood as the script sets it for Calm work.
  - The timelines parted at the first raised claim, day 41 to 46, months before. The ambushes came on the same or nearby days on both sides, and what moved is how each was met: on `p4-1` the base's ambush of day 182 was stood down and the change's next, on day 201, walked in unseen; on `p4-2` the base's ambush of day 277 was stood down and the change's of day 279 walked in; `p2-5`'s day-229 ambush was met at the gate at the base and in the halls with the change. The rise is the timelines moving, not dwarves sent to the depot, so `clearDepot` stays as it is.
- **Defence**, 8 seeds (run 47638519128): pass, 7.00 of 8 raids turned back and 6.00 of 8 with a soldier who killed (mean over the cadences).
- **Instrument** (run 47638521380): pass, pooled median 13, worst 8.5, sum of the living 151.25, wildlife-free 9.13 (as T-901's).
- **CI** (run 47686224777 at `e5868d10`): pass, e2e 47 passed.
- **Local**: typecheck, lint, strings:check, content:check, interface:check, docs:check; the 61 test files that play the three-year script and the new `test/unit/t906-depot-cleared.test.ts`, which fails without the change (the depot's hauls stay at the general priority; `clearDepot` does not exist).

## Follow-ups

- [T-909](../../work/T-909-depot-goods-no-room.md): bars, stone and logs left at the trade depot have no stockpile with room.
