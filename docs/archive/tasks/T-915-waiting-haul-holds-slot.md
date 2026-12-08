# T-915 — an open haul that nobody takes holds its stockpile slot for months

**Closed:** 2026-12-07, in ab1b907a.

**Source:** [T-909's work file](T-909-depot-goods-no-room.md), its traces 47709965779 and 47711313224 (`three-years-p4-4` at shift 150) and 47708740821 (`three-years-p2-6` at shift 100), on `t909-trace` (master `8643bbcb` with the read-only room trace) · **Size:** M · **Needs:** — · **Status:** done (branch `t915-haul-slot`)

## Why

13 makes a `haul_to_stockpile` job with its destination slot and holds the slot from that moment until the job is done or cancelled, claimed or not (13 § Stockpiles; `Hauling.createHaul`). 11 § Assignment keeps priority strict and lets no job age, so a haul at the general priority (6) waits for as long as the fortress has routine work (5) open to its workers. In the three-year script's fortresses at perils 2 and 4 the dwarves are idle at well under 1% of the looks, and those hauls wait for good:

- On `three-years-p4-4` at shift 150 the surface stockpile by the gate (30 tiles) held nothing and had no free slot from day 220 to the end of the run: every tile was promised to hauls 50 to 180 days old that had never been claimed, most of them the clothing of dead raiders lying some twenty tiles outside the gate. The ore store by the smelter (24 tiles, T-642) never held an ore: from the day it was made, each tile was promised to an ore in the drifts whose haul was never claimed (up to 120 days). The flux store's six tiles the same.
- On `three-years-p2-6` at shift 100, the same for the surface stockpile, the ore store and the flux store.
- A good that comes later finds no slot and has no home (`full`): the goods bought from a caravan at the trade depot, whose hauls T-906 raises to the deadline priority, get no haul to raise.

T-909 answered it in the script, as 13 now says a player does: the stores of what the caravans sell haul at the larder's priority (5). The rule stays: a slot held by a haul nobody will take keeps the stockpile looking empty and full at once, and a player sees only that goods do not move.

## What to do

- Decide whether a waiting haul should hold its slot: reserve the slot at the claim (and find it again there when another took it), or let a haul of a more urgent priority take the slot of an unclaimed less urgent one, or let a haul unclaimed for a long time give its slot up.
- Measure it by a paired sweep with `depot_watch.ts`'s room trace (`T909_TRACE=1`: each stockpile's tiles, used and free, and the hauls bound for it by state and age).

## Decisions made in the work

- **Turns, not a claim-time reservation or priority theft.** The goods waiting for room take turns at a stockpile's slots: an open or blocked haul that no worker has taken for `HAUL_TURN_TICKS` (a day) since it was made or last claimed gives its slot to the next good without a home that the stockpile accepts, in item id order after its own good and round again, and its own good waits for its next turn (13 § Stockpiles; 11 § Hauling; algorithms/jobs-and-hauling.md). A haul the player raised above its stockpile's priority keeps its slot; so does a haul with no good waiting, the haul of an empty container the stockpile wants, a building's wants and a tile out of the way. Reserving at the claim would have changed every haul's timing; letting a more urgent haul take a slot would not help the stores, whose hauls are all at one priority.
- **`HAUL_TURN_TICKS` = 1,200** (a day), *unmeasured*: short against the 50 to 180 days the hauls waited, long against a haul's walk.
- **`homestead_year`'s barrels.** CI 47817778400 failed `homestead_year`: `brew_hopped` waited for a barrel to the end. Traced locally: the script's carpenter order named `make_barrel_wood`, which is no recipe, so it was rejected unchecked from T-153 on and no barrel was ever made; the still lived on the wagon's five empty barrels, which stayed in the wagon only because the stockpile's slots were all held by hauls nobody took. With turns, the wagon's barrels get their turn, are stored, and are filled with milk and drink, as any barrel in a stockpile is. The order is now `make_barrel` (the script's own intent; no expectation changed), and the carpenter's barrels carry the still. That the script sends its orders unchecked is filed ([T-924](../../work/T-924-homestead-orders-unchecked.md)).

## Measurements

**Room trace** (`T909_TRACE=1`, the `t915-trace` branches: base 47817681390 and 47817697976, change 47817714875 and 47817731377), means over the daily looks:

| Seed, shift | Store | Base: used / tiles | Change: used / tiles |
|---|---|---|---|
| `three-years-p4-4`, 150 | surface stockpile | 4.0 / 30 | 9.7 / 30 |
| | ore store | 1.6 / 24 | 10.9 / 24 |
| | seed store | 12.2 / 20 | 16.2 / 20 |
| | bar store | 7.7 / 12 | 3.0 / 12 |
| `three-years-p2-6`, 100 | surface stockpile | 8.6 / 32 | 6.8 / 32 |
| | ore store | 0.0 / 24 | 0.0 / 24 |
| | flux store | 0.3 / 6 | 2.8 / 6 |

The hauls bound for a store, counted at each look by age: on p4-4, base 305 under a day, 1,046 under 10 days, 1,206 under 50 and 1,294 older; change 2,823, 504, 198 and 1. On p2-6, base 389, 1,136, 1,330 and 1,200; change 2,762, 388, 160 and 15. About 250 turns pass every five days at p4-4. So no slot is held for months any more, and a good waiting for room gets it within days; but the hauls at the general priority are still seldom taken in these busy fortresses, so the stores fill only a little faster, and on p2-6 the ore store stays empty on both sides (its ore waits in far drifts; the turns hand its slots round among ore that nobody hauls).

**Gates** (base `t915-base` = master 15636ac4, change a1376b2f; the barrel fix after them changes only the homestead script):

- Paired sweep, change 47817641504 against base 47817620663: **pass**. 80 of 80 moved; deaths 118.5 → 117.25, -1.25 (-0.1 noises, floor); living 1081.25 → 1094.25, +13 (+0.36 noises, floor); deaths rose in 21 seed-shifts and fell in 26 (-0.73 noises). By peril: 0, deaths 0 and living -4.25 (± 2.8); 2, +3.75 and -4; 4, -5 and +21.25. Largest movers: `three-years-p4-3` at 50 (deaths 11 → 32), `three-years-p2-3` at 100 (5 → 24), `three-years-p4-4` at 50 (13 → 32); `three-years-p4-4` at 150 (23 → 12), `three-years-p2-1` at 50 (17 → 7). Nothing at 1.5 noises, so no mover was traced.
- `defence_seeds`: base 47817815934 pass, 7.0 of 8 raids turned back on the mean over the cadences (living 27.75 a seed, dwarf deaths 4.03); change 47817831367 pass, 6.38 of 8 (living 25.08, deaths 4.41; the cadence-30 row lost 10 dwarves to raids).
- Instrument 47817796756: pass (median 13, worst 9.63, living 151.88, wildlife-free 9.38, none extinct or starved).
- CI 47854554205 (with the barrel fix): pass. 47817778400 (before it) failed `homestead_year` as above.
- `test/unit/items/t915-haul-turns.test.ts`: its first case (the goods waiting for one tile take turns at it) fails on the base and passes on the change.

## The defence drop (7.0 to 6.38 of 8)

**Row by row.** The two `defence_seeds` tables (base 47817815934, change 47817831367) differ in 17 seed-cadence cells' outcomes. The raid was turned back on the base and not on the change in 11 of them, and the other way in 6 (net −5 of 64, so 56 to 51; a sign test of 11 against 6 gives p ≈ 0.33):

| Seed | Cadence | Base | Change |
|---|---|---|---|
| defence-year | 30 | looted, 1 killed by the raid | repelled |
| defence-year | 55 | looted | repelled |
| defence-year-2 | 30 | repelled | looted |
| defence-year-2 | 45 | repelled | looted, 1 killed |
| defence-year-3 | 25 | repelled | looted |
| defence-year-3 | 50 | looted | repelled |
| defence-year-5 | 35 | repelled | looted, 1 killed |
| defence-year-5 | 55 | repelled | looted, 1 killed |
| defence-year-6 | 45 | repelled | looted |
| defence-year-7 | 20 | looted, 1 killed (4 living) | repelled (29 living) |
| defence-year-7 | 25 | repelled (14 living) | looted (7 living) |
| defence-year-7 | 30 | repelled (9 living) | looted, **7 killed** (0 living) |
| defence-year-7 | 35 | repelled (14 living) | looted (5 living) |
| defence-year-7 | 45 | repelled (43 living) | looted (3 living) |
| defence-year-7 | 50 | repelled (29 living) | looted, 1 killed (3 living) |
| defence-year-7 | 55 | looted (3 living) | repelled (6 living) |
| defence-year-8 | 40 | looted | repelled |

Five of the eleven losses are `defence-year-7`, a seed that already collapses on the base: at cadences 20, 40 and 55 it ends with 3 or 4 dwarves, its immigration skipped for `spirit`. On the change it collapses at six cadences. Raids killed 10 dwarves in the worst row (cadence 30): 7 on `defence-year-7` and 3 on `defence-year-6`, where the fortress was already down to none.

**The worst row traced.** `test/perf/t915_defence_probe.test.ts` (`T915_PROBE=1`, read-only) ran both seeds of the cadence-30 row on both sides: base on `t915-probe-base` (the base plus the probe), runs 47956848843 (defence-year-7) and 47956860761 (defence-year-6); change runs 47956885594 and 47956896933. It logs each dwarf's job at its death, the dwarves outdoors while a hostile party is on the map, and each haul a turn made (`TURN`).

- **The timelines part on day 3.** The world hashes are equal on days 1 and 2 and differ from day 3 on. The first turns pass on day 2, 9 to 16 a day, about half of them for a good outdoors.
- **No dwarf died on a turned haul.** None of the 38 dwarf deaths (base 6 and 9, change 12 and 11) had a turned haul as its last job. The last jobs were soldiers on `duty`, `flee`, a `need`, or a `patient`. In the change runs, a dwarf on a turned haul was outdoors at 3 of the 233 looks taken while hostiles were on the map, and none of the three was hurt. Dwarves on any haul were outdoors at 2 looks on the base and 10 on the change for `defence-year-7`, and at 23 and 1 for `defence-year-6`: no direction.
- **defence-year-7 at 30.** Both sides take a day-74 ambush (base: 5 dead, change: 3). The change's raid of day 122 is 10 strong (the base's, 9). It found three soldiers on `duty` at the gate and four other dwarves outdoors: at needs, fleeing, feeding a patient, and on a p4 haul raised by T-906's depot clearing (not a turn). It killed 7. The base's raid found two soldiers outdoors and killed none.
- **defence-year-6 at 30.** On the change, a day-62 ambush by bandits killed 5 of 11: soldiers on duty, and dwarves at needs, fleeing, or patients. None was on a haul. On the base the same bandits looted and killed none.
  - On day 59, the script's `keepShaftsFilled` floored a shaft over dwarf 16777284, who stood on its stairs one level down. He died of thirst on day 77 with 55 drinks in stock (followed locally: `T915_FOLLOW`). This is a fault of the script, open on the base too, and filed as [T-925](../../work/T-925-shaft-floor-seals-dwarf.md) (likely the same fault as [T-922](../../work/T-922-dwarf-shut-in-sealed-tunnel.md), being fixed with T-913).
  - Two more dwarves died of thirst on day 120, after the drink ran out in a fortress of five.

So the drop traces to the timelines parting on day 3 and to which dwarves stood outdoors when each raid or ambush came. Haul turns did not send the dead outdoors. No fix inside the rule was made: there was no haul to stop. Restricting turns to indoor goods during an alert would change nothing these probes saw.
