# T-917 — the drink bought from the caravans lies at the trade depot, and the parties carry most of it off

**Closed:** 2026-12-07, in 6adda845.

**Source:** [T-909's work file](T-909-depot-goods-no-room.md), the depot figures of T-906's change sweep (run 47638516850, `depot_watch.ts`) · **Size:** M · **Needs:** — · **Status:** open

## Why

Of all the goods bought from a caravan, the drink lies longest at the depot and is carried off most. Over the four shifts of T-906's sweep (means of the units summed over the seeds): 126,109 unit-days of bought drink at the depot at peril 2 and 59,598 at peril 4, against 70,081 and 18,882 of bars; the parties took 240 units of it at peril 2 and 996 at peril 4 (bars: 167 and 153; seed: 373 and 1,131). At peril 0 the room trace of `three-years-p0-5` (run 47709974646) shows the drink stockpiles full of barrels by day 300 and 460 units of ale lying outdoors with no home.

T-909 did not look at the drink: its work file named the bars, stone, logs and seed.

## What to do

- Trace where the bought drink waits at perils 2 and 4: in barrels with no drink stockpile with room (the barrels the drink stockpiles want, `SetStockpileContainers`), or behind the haulers.
- Give it room below as a player would (a larger drink store, or more barrels wanted), and judge it by a paired sweep with `depot_watch.ts`.

## What the trace found

Traced with a read-only drink trace in `depot_watch.ts` (`T917_TRACE=1`, on top of T-909's room trace): each day, every bought drink stack at the depot with its container, haul job and `haulState`; every fifth day, each drink stockpile's tiles, free slots, barrels wanted and present (empty, full, units), the empty barrels by where they stand and the loose drink by where it lies and its state. Base `t917-trace` (master `c1690822`, whose `src/` and `test/` are `15636ac4`'s, with the trace), change `t917-trace-change` (`e44e07d9` with the trace).

- **The bought drink is loose.** A caravan packs its ale as `drink` ×20 in a `barrel` (`caravan-goods.md`), but the barrel and its drink are both goods of the caravan, and the unload puts every good into the depot's container (`TradeSystem.unload`), so the drink comes out of its barrel: the depot offers empty barrels and loose stacks of drink, and the script buys the drink (priority 2) and not the barrels (6). Every bought stack in the traces lay at the depot outside any container (`c0`).
- **Loose drink had no home though the drink store had free tiles.** Drink keeps on a stockpile only in a barrel there with room for its whole stack, or waits for a wanted barrel still to come (13 § Stockpiles; a local probe on `flat-test` showed it: a drink stockpile of 8 tiles wanting 2 barrels and holding 5 full ones, 3 tiles free, an empty barrel lying nearby: the ale `full`, the barrel `no_stockpile`; set to 8 barrels, the empty barrel was hauled in and the ale went into it). The script's drink stores wanted barrels on a third of their tiles, and the stills' barrels, full or part-full, already were more than that, so no barrel was ever wanted and a 20-unit stack fitted none.
- **`three-years-p2-3` at shift 150** (base 47968124145): the Mountainhome caravan of day 122 sold 15 stacks (297 units). The fortress had one drink store, the larder's 12 tiles (wanting 4 barrels, holding 11, none empty, 0 or 1 tile free). From day 126 the stacks stood `full` with no haul for T-906's `clearDepot` to raise; six were still there on day 238 (114 days), and on day 240 the parties carried three of them off (60 units). 15,240 unit-days of bought drink at the depot (the same timeline as T-909's change sweep, 15,239).
- **`three-years-p4-4` at shift 150** (base 47956857657): only 2 units of drink bought (day 265), which found a home; nothing waited.

## Decisions made in the work

- **The script's answer, as a player's** (no rule changed): once bought drink lies at the depot with no home, the player has every drink stockpile take a barrel on every tile (`keepDrinkBarrels`, phase `DRINK_BARRELS`), and so does each drink stockpile made later (the larder's, `checkLarder`). An empty barrel is then wanted on each free tile, the bought drink waits for it (`container`) instead of having no home, and the stills' brew is poured into the stores' barrels as 13 says it is when every tile holds one. The carpenter's barrel order counts the drink stores' tiles from then on (`checkLarder`'s barrels). A fortress whose drink never waits at the depot plays as before.
- **Not done: a larger drink store.** On `p2-3` the 12 tiles held 6 to 11 barrels; what the drink waited for after the change was empty barrels (none free at most looks while the carpenter's order caught up), not tiles. Both sides of `p2-3` run out of drink at the end of Year 3 (73 dwarves), the stills behind the population; that is outside this task.
- **The unpacking itself is a rule question**, filed ([T-926](../../work/T-926-caravan-barrel-unpacked.md)): whether a good packed in a container stays in it through the depot. It also leaves `makingDoWant`'s "a barrel of honey by its contents" reading an empty barrel.
- **No new fun feature.**

## Measurements

At `e44e07d9` (the change) against `t917-base` (`15636ac4`). Under the owner's batch process (2026-12-08) a script fix is gated by CI, the traces, the unit test, typecheck and lint; the paired sweep, defence and instrument are batched on master.

- **Traces** (`T917_TRACE=1 T909_TRACE=1 T906_TRACE=1`, base → change):

  | | `p2-3` shift 150 (47968124145 → 47968127655) | `p4-4` shift 150 (47956857657 → 47968131369) |
  |---|---|---|
  | Drink stores' barrels wanted | 4 → 12 from day 124 | 4 (the phase never set) |
  | Bought drink at the depot, unit-days (summed daily) | 15,240 → 10,820 | 0 → 0 |
  | Longest stay of a bought stack | 117 days (the last 2 hauled from day 239) → 103 days (the last gone after day 227) | — |
  | Bought drink the parties carried off | 60 units on day 240 → 0 | 0 → 0 |
  | Dwarf deaths / living at Year 3 | 5 / 71 → 4 / 73 | 23 / 46 → 23 / 46 (identical timeline) |

  With the change the stacks wait for barrels (`container`) instead of having no home, and leave as empty barrels arrive: of 12 stacks lying there on day 124 (and two more bought on day 145), 6 were left on day 137 (base: day 144), 5 on day 172 (base: 6 to day 238), 3 on day 206 and the last left after day 227; on the base the last two were hauled from day 239, after the loot.
- **CI** (run 47963292308 at `e44e07d9`): pass.
- **Local**: typecheck, lint, docs:check; `test/unit/t917-depot-drink.test.ts`, which fails without the change (`keepDrinkBarrels` and `DRINK_BARRELS` do not exist; the ale stays `full`).
- **Sweep, defence, instrument**: batched. The change sweep 47963280974, defence 47963285004 and instrument 47963289045 were queued and then cancelled to free the queue.

## Follow-ups

- [T-926](../../work/T-926-caravan-barrel-unpacked.md): a caravan's barrel of drink is unloaded as an empty barrel and loose drink.
