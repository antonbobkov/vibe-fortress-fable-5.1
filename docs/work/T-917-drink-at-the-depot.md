# T-917 — the drink bought from the caravans lies at the trade depot, and the parties carry most of it off

**Source:** [T-909's work file](../archive/tasks/T-909-depot-goods-no-room.md), the depot figures of T-906's change sweep (run 47638516850, `depot_watch.ts`) · **Size:** M · **Needs:** — · **Status:** open

## Why

Of all the goods bought from a caravan, the drink lies longest at the depot and is carried off most. Over the four shifts of T-906's sweep (means of the units summed over the seeds): 126,109 unit-days of bought drink at the depot at peril 2 and 59,598 at peril 4, against 70,081 and 18,882 of bars; the parties took 240 units of it at peril 2 and 996 at peril 4 (bars: 167 and 153; seed: 373 and 1,131). At peril 0 the room trace of `three-years-p0-5` (run 47709974646) shows the drink stockpiles full of barrels by day 300 and 460 units of ale lying outdoors with no home.

T-909 did not look at the drink: its work file named the bars, stone, logs and seed.

## What to do

- Trace where the bought drink waits at perils 2 and 4: in barrels with no drink stockpile with room (the barrels the drink stockpiles want, `SetStockpileContainers`), or behind the haulers.
- Give it room below as a player would (a larger drink store, or more barrels wanted), and judge it by a paired sweep with `depot_watch.ts`.
