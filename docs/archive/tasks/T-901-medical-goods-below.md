# T-901 — The three-year script keeps its bandages on the surface stockpile by the gate

**Closed:** 2026-12-06, in 21e3b8eb.

**Source:** [T-896's work file](T-896-ambush-at-the-look.md), the six-year probe's wound trace (`T896_WOUNDS`) at peril 4 · **Size:** S · **Needs:** — · **Status:** open

## Why

Where ambushes come, the three-year script keeps its food, drink and seed below (T-580, T-889), but the surface stockpile by the gate still takes `medical` and `textile` goods (`SURFACE_GOODS_BELOW` in `test/scenarios/three_years_economy.ts`). The hospital's chest keeps only its ten cloth (`HOSPITAL_DEFAULT_SUPPLIES`: `bandages` 0), so the bandages the squad buys from the caravans (`SQUAD_PURCHASES`) and the cloth beyond the hospital's ten lie on the surface by the gate:

- every ambush and raid that reaches the gate carries them off: on master `2292de52`'s `three-years-p4-3` (run 47419960789) an ambush took 3 bandages and 7 cloth on day 246 and another 15 bandages on day 283;
- under an alert they are behind the locked gate. Before T-896 a first aid asked for a bandage while one was to be had anywhere, and the wounded bled out waiting for one (9 deaths over three of T-896's base traces). T-896 fixed the rule (a dressing within reach of the wounded comes first, so the hospital's cloth serves), but the bandages themselves are still out of reach and still looted.

## What to do

- Keep the dressings below as a player would: the hospital asks for the bandages too (its `bandages` setting), with its `cloth` lowered so the dressings kept from the workshops (12 § Cloth kept for dressings) stay about what they are, or the surface stockpile stops taking `medical` goods once the fortress eats below and a stockpile below takes them.
- Measure with a paired sweep: the ambushes' loot of bandages and cloth (`T873_TRACE`'s party ends), and the bled-out deaths.

## Decisions made in the work

- **A dressings store below, not the hospital's settings (script, testing-strategy.md).** Once the fortress eats below (`fed below`, the day ambushes are possible), a block of rock three tiles by four off a corridor of the hall level (`hallBlockSite`, as T-889's seed store) is dug and made a stockpile of `medical` and `textile/cloth`, and the surface stockpile by the gate then takes no medical goods and of the textiles all but the cloth (`keepDressingsBelow`; the seed store and it share `keepHallStore`, whose seed steps are unchanged). The hospital's chest still takes its supplies from it (13, T-676). Why not the hospital's `bandages` setting: the kept dressings of 12 are cloth and bandages together, so asking for the bought bandages (15 and more at a visit) would have held every cloth from the workshops while bandages were short, and a lower ask would have left the rest on the surface. Why the store does not share the seed store: its 20 tiles hold the seed loose, one stack to a tile, and a fuller one would have pushed seed back out onto the surface.
- **Its tiles are the economy's workings** (`economy.workings`), so `hallBlockSite`'s later blocks leave them out without a change to `three_years_fortress.ts`.
- **Its hauls go at the larder's priority** (`SetStockpilePriority`, `HAUL_PRIORITY_FOOD`). At the general haul priority the first change's sweep (run 47569336499) moved the loot from the surface stockpile to the trade depot: bandages and cloth bought from a caravan lay there for months with their `haul_to_stockpile` jobs open behind a backlog of 100 to 240 hauls (`three-years-p4-1` shift 0: 31 cloth, days 188 to 300; `p4-3` shift 0: from day 125 to the end; traces 47592917558, 47591219831), and peril 4's looted cloth rose from 38 to 58. A player marks the stockpile that matters, as the larder is. The backlog itself is filed (below).
- **Thread and crutches stay on the surface stockpile**: the hospital keeps its five thread and two crutches in its chest, and the loom's thread is the clothier's.
- **No rule changed.** The sweep seed records the dressings (`test/perf/dressings_watch.ts`, read only, on both sides of the paired sweep; `T901_TRACE=1` adds a daily line of where each outdoor dressing lies, its haul job and the store's room).
- **No new fun feature.**

## Measurements

At `27deac37` (the change) against `t901-base` at `cf6d1855` (master `2e141b81` with the read-only dressings watch).

- **Paired sweep**: change 47600317753 against base 47569063745: **pass**. Deaths 129.75 → 115.5, **−14.25** (± 13.58, −1.05 noises); living 1068.25 → 1085.25, **+17** (± 36.3 floor, +0.47 noises); deaths rose in 21 seed-shifts and fell in 26 (−0.73 noises); 52 of 80 timelines moved (every one at perils 2 and 4, none at peril 0). By peril: peril 2 deaths 52.25 → 45.5, living 382.25 → 390.5; peril 4 deaths 76.5 → 69, living 196.75 → 205.5. Nothing at 1.5 noises.
- **The dressings** (sums over the four shifts, perils 2 and 4; `dressings_watch.ts`):

  | | Base | Change |
  |---|---|---|
  | Bandages carried off by the parties | 268 | 20 |
  | Cloth carried off | 51 | 11 |
  | Dwarves bled out (`bled_out`) | 347 of 513 deaths | 302 of 456 |
  | Bandages in stock, mean a day (peril 2 / 4) | 2.4 / 1.7 | 3.7 / 3.0 |
  | Bandages lying outdoors, mean a day (peril 2 / 4) | 2.36 / 1.67 | 0.03 / 0.11 |
  | Seed-shifts with more than 3 dressings outdoors on average | 13 | 2 |

  The two left (`p4-6` shifts 50 and 100) are cloth, none of it carried off; where it lay was not traced.
- **The first change** (`32c75345`, at the general haul priority; sweep 47569336499): pass, deaths −0.25 (−0.02 noises), living +5.25; bandages carried off 92 against 268 and cloth 63 against 51, the depot's (above).
- **Defence**, 8 seeds (run 47600322268): pass, 7.13 of 8 raids turned back and 6.63 of 8 with a soldier who killed (mean over the cadences).
- **Instrument** (run 47600324194): pass, pooled median 13, worst 8.5, sum of the living 151.25, wildlife-free 9.13 (peril 0: unchanged).
- **CI** (run 47615668004 at `9ab749df`): pass, e2e 47 passed.
- **Local**: typecheck, lint, strings:check, content:check, interface:check, docs:check; the 56 unit files that play the three-year script (with `t889-seed-below`, `t356-world-order`, `t176-seed-hashes`) and the new `test/unit/t901-dressings-below.test.ts`, which fails without the change (the surface stockpile still takes the bandages and the cloth, and no store is planned).

## Follow-ups

- [T-906](../../work/T-906-depot-haul-backlog.md): goods bought from a caravan lie at the trade depot for months behind the haulers' backlog.
