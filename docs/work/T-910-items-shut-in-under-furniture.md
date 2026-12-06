# T-910 — A loose item under furniture built over it is shut in for good, and still counted in stock

**Source:** [T-902's work file](../archive/tasks/T-902-mason-stone-out-of-reach.md), the `T902_STONE` trace of `three-years-p4-2` at peril 4 (run 47607296322, master `78ee8b71` with the trace) · **Size:** S · **Needs:** — · **Status:** open

## Why

On `three-years-p4-2` three raw stones lay from Year 1 to the end of Year 6 on tiles of walker region 0, under a built chest at (4, 6, −6), a coffin at (1, −5, −6) and a memorial slab at (11, 18, −6), relative to the gate's stair. Digging drops a stone where the tile was dug (03), and the script then built furniture on the tile with the stone still on it. The chest, the coffin and the slab are impassable, so nothing can reach the stone again, yet it is not forbidden or reserved, so 13's stock counts it available.

14 § Construction says what happens to things on a tile a building makes impassable, but only partly:

- **Walls**: before a wall seals, each loose ground item is moved to a passable tile beside it, and the build waits when there is none.
- **Other impassable buildings**: the creatures on the tile are moved off it. The items are not.

So:

- **The stock counts stone that no job can ever have.** 12 § Operation finds an order runnable by the count, then skips it as `out_of_reach`, and the order panel and the workshop say "raw stone out of reach … open a door, unforbid a way" (`ui.jobs.reason_long.input_out_of_reach`) where the truth is "no raw stone". On `three-years-p4-2` the mason said `out_of_reach` for most of Years 4 to 6 when it had no stone at all, and that sent T-898 and T-902 looking for a locked door.
- **Code that reads the count is misled.** The three-year script ordered its coffins of stone while two stones were "available". T-902 now counts the stone in the mason's reach instead.

## What to do

- Decide the rule in 14: when a building that makes a footprint tile impassable is built, move each loose ground item on that tile as a wall's are moved: to the passable, solid-bottomed tile beside it with the lowest index, and wait when there is none. Then write the matching test.
- Or, alternatively, decide that 13's available count leaves out an item on a tile no walker may enter. That is the smaller change, but the item would still be lost.
- Measure with a paired sweep: the rule moves every timeline that builds furniture over a dropped stone.
