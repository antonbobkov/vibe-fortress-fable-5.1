# T-915 — an open haul that nobody takes holds its stockpile slot for months

**Source:** [T-909's work file](../archive/tasks/T-909-depot-goods-no-room.md), its traces 47709965779 and 47711313224 (`three-years-p4-4` at shift 150) and 47708740821 (`three-years-p2-6` at shift 100), on `t909-trace` (master `8643bbcb` with the read-only room trace) · **Size:** M · **Needs:** — · **Status:** open

## Why

13 makes a `haul_to_stockpile` job with its destination slot and holds the slot from that moment until the job is done or cancelled, claimed or not (13 § Stockpiles; `Hauling.createHaul`). 11 § Assignment keeps priority strict and lets no job age, so a haul at the general priority (6) waits for as long as the fortress has routine work (5) open to its workers. In the three-year script's fortresses at perils 2 and 4 the dwarves are idle at well under 1% of the looks, and those hauls wait for good:

- On `three-years-p4-4` at shift 150 the surface stockpile by the gate (30 tiles) held nothing and had no free slot from day 220 to the end of the run: every tile was promised to hauls 50 to 180 days old that had never been claimed, most of them the clothing of dead raiders lying some twenty tiles outside the gate. The ore store by the smelter (24 tiles, T-642) never held an ore: from the day it was made, each tile was promised to an ore in the drifts whose haul was never claimed (up to 120 days). The flux store's six tiles the same.
- On `three-years-p2-6` at shift 100, the same for the surface stockpile, the ore store and the flux store.
- A good that comes later finds no slot and has no home (`full`): the goods bought from a caravan at the trade depot, whose hauls T-906 raises to the deadline priority, get no haul to raise.

T-909 answered it in the script, as 13 now says a player does: the stores of what the caravans sell haul at the larder's priority (5). The rule stays: a slot held by a haul nobody will take keeps the stockpile looking empty and full at once, and a player sees only that goods do not move.

## What to do

- Decide whether a waiting haul should hold its slot: reserve the slot at the claim (and find it again there when another took it), or let a haul of a more urgent priority take the slot of an unclaimed less urgent one, or let a haul unclaimed for a long time give its slot up.
- Measure it by a paired sweep with `depot_watch.ts`'s room trace (`T909_TRACE=1`: each stockpile's tiles, used and free, and the hauls bound for it by state and age).
