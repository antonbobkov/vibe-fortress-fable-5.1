# T-910 — A loose item under furniture built over it is shut in for good, and still counted in stock

**Closed:** 2026-12-08, in 1495ec03.

**Source:** [T-902's work file](T-902-mason-stone-out-of-reach.md), the `T902_STONE` trace of `three-years-p4-2` at peril 4 (run 47607296322, master `78ee8b71` with the trace) · **Size:** S · **Needs:** — · **Status:** open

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

## Decisions made in the work

- **The site is cleared, not the count changed** (14 § Placement, the `build` completion). Every building that makes a footprint tile impassable to a walker now moves the loose ground items off that tile before it stands, as a wall's are moved: a wall or a fortification, any piece of furniture, hearth, rack or candle stand that is not passable, and a workshop's impassable tiles. A door, a hatch, a floodgate and a bridge block only by their state and move nothing. The furniture item the build links, and the inputs it consumes, are not moved. The other option, leaving the stone where it is and having 13's available count skip it, was set aside: the stone would still be lost.
- **The destination is any adjacent tile the building leaves passable, its own floor too.** Each item goes to the lowest-index tile of the eight beside it, on the same level, that the building does not make impassable, is solid-bottomed and a walker can stand on; the build waits, consuming nothing, while there is none (as a wall's did). The first version took the wall's "outside the footprint" literally, and CI's `descent (M8)` scenario never finished its magma smelter and kiln: set in the corners of a 9×3 hall, their corner tiles had no tile beside them outside the footprint, so the builds waited for good. A workshop's own passable tiles now count, so a workshop's corner clears onto its own floor; for a wall or fortification (one tile, all of it sealed) the rule is unchanged.
- **The fortification is cleared too.** It already waited for creatures (T-835); an item left on its tile was shut in the same way.
- **No script change.** The three-year script's mason (T-902) counts the stone in its reach; with this rule a stone dug onto a tile it then furnishes is moved beside the furniture and stays to be had. T-902's test of a stone shut in under a chest now drops the stone on the chest's tile after the chest stands, since a build no longer leaves one there.

## Measurements

At `33418bb1` against its base `t910-base` at `15636ac4` (master).

- **Paired sweep**: change 47991490325 against base 47955861662: **trace**.
  - Deaths 118.5 → 149, **+30.5** (± 17.54, +1.74 noises).
  - Living 1081.25 → 1023.25, **−58** (± 36.3 floor, −1.6 noises).
  - Deaths rose in 25 seed-shifts and fell in 24 (+0.14 noises).
  - 72 of 80 timelines moved (20 of 28 at peril 0, all at perils 2 and 4): nearly every fortress builds furniture over a dug stone.
  - By peril: peril 0 deaths +1.25 (± 0.81), living −7.5 (± 2.79); peril 2 +0.25 and −31.5; peril 4 +29 (± 16.13) and −19.
  - Largest movers: `p4-5` shift 100 (+51, extinct on day 333), `p4-3` shift 0 (+22), `p4-4` shift 0 (+21), `p4-5` shift 150 (+19, extinct on day 172), `p2-5` shift 50 (+11), `p2-3` shift 100 (+10); and down `p4-4` shift 150 (−10), `p4-1` shift 50 (−8), `p4-2` shift 50 (−8), `p2-1` shift 50 (−8).
- **The trace** (from the sweep's per-seed records):
  - **The movers' timelines had parted long before their deaths.** On `p4-5` shift 100 the raid lists differ from the second thief (day 45 against day 51), and the deaths are a raid of 21 on day 330 (46 dead in three days) against the base's 19 on day 327 (2 dead). On `p4-5` shift 150 a raid of 17 on day 170 ends the fortress (25 dead in three days), against the base's 16 with no death. On `p4-4` shift 0 the lists part by day 42; its deaths are raids on days 244, 284 and 298. On `p4-3` shift 0 (base extinct on day 305) the change survives to the day-301 raid of 24 and its 8 survivors then starve from day 320 to day 335 (30 deaths of starvation, the sweep's most); on `p4-1` shift 0, 8 starve on days 312 and 313. Every other death of the movers is `killed` or `bled_out` in a raid, a siege or an ambush.
  - **The rule itself kills nobody and breaks no job.** It moves items only at a build's completion, to a tile a walker reaches; a job fetching a moved item reads its tile anew each step (11's `fetching`). No build waited for good: the descent's stall was the only one found, and it is fixed and tested. The first round of this change (`405a58ed`, items moved outside the footprint only, sweep 47956888104) paired **+13** deaths (0.93 noises) and **−55.25** living (1.52 noises) with 5 need deaths against the base's 3; the second, differing only at a workshop's corner, +30.5 with 46. Two rounds of nearly the same rule a noise apart, with their largest movers on other seeds (`p4-1` shift 100, +46, in the first), are the timelines parting, not a cost of the rule.
  - **Peril 0 lost living, no dwarves:** 7.5 a sweep (both rounds: −7.25 and −7.5), all of it fewer immigrants (1,754 → 1,729 over the 28 timelines; 9 down, 2 up). 21's wave size follows the fortress's wealth at each evaluation, and peril 0's year-2 wealth moved both ways (9 up, 10 down; −2.7% in all). Its three deaths are two raids on `p0-6`.
  - Proposed for adoption as a trace, under testing-strategy.md § Judging a change by its paired seed-shifts. The coordinator held it for the peril-0 loss, traced below. The need-death clusters are filed ([T-982](../../work/T-982-need-death-collapses.md)).
- **Defence**, 8 seeds: base 47955867117 turned back **7.00** of 8 raids; change 47991494030 turned back **7.00**. Both pass. (The first round, 47956892455: 6.63.)
- **Instrument** (run 47991497865): **pass**, pooled median 13, worst 9, second-worst 10.13, living 152.13, wildlife-free 9.13. (The first round, 47956896643: pass.)
- **CI** (run 47991501841 at `33418bb1`): **pass**. The first round's (47956901081 at `405a58ed`) failed `descent (M8)` on the workshop-corner stall, now fixed.
- **Local**, at `33418bb1`: typecheck, lint, interface:check and docs:check pass; vitest `t910-items-under-furniture`, `t216-wall-items`, the `test/unit/buildings` folder, `t902-mason-stone`, `t336-built-container-slots`, `t519-chest-behind-locked-gate`, `t536-walled-slot`, `forge`, `t549-making-do-substitutes`, `t896-dressing-in-reach`, `t331-invariants` and `m8 -t descent` pass. The new test fails without the change (all four cases).

### The peril-0 loss, traced by probe

The coordinator held the adoption: both rounds lost about the same living (−55.25 and −58), and peril 0 lost 7.5 living a sweep in both, with no deaths. The probe `test/perf/t910_wealth_probe.test.ts` plays a sweep seed-shift as the sweep plays it. It logs the wealth at each season's change (when 21 evaluates immigration), split into the counted items by top category (installed furniture and goods at the depot apart) and the buildings. It also logs the hall spirit tier, each wave and skip, and every item on a footprint at a build's completion: moved (where to), or left shut in on a tile no walker may enter, and any build that waited. Its figures equal the sweep's (`p0-1` shift 100: 72 and 66 living at the end of Year 3; `p0-5` shift 100: 68 and 62).

| Seed-shift | Run (base, change) | What the rule moved in three years | Builds that waited | Immigrants (base → change) |
|---|---|---|---|---|
| `p0-1` shift 100 | 48020560343, 48020587137 | a raw stone off a chest's tile on day 12; 2 plant food off a forge corner on day 125 | none | 65 → 59 |
| `p0-5` shift 100 | 48020572871, 48020599799 | an ore off a statue's tile on day 55 | none | 61 → 55 |

- **The rule touches one or two items a fortress in three years.** At peril 0 every one of them was a single stone, ore or food unit beside the furniture it was under. None was moved out of a room it furnished, none lost a stockpile slot, and no build waited a tick longer. On the base those items lay shut in (`SHUTIN` lines at the same ticks). The other `MOVED` lines (logs on day 4) are walls' moves under the old rule, equal on both sides.
- **The timeline parts at that move, and the waves follow it.** Each wave is `IMMIGRANT_BASE + floor(wealth / 3000) + (spirit tier − Fine) × step` with a cap of 12. Food is 55 to 85% of the wealth, and it swings by tens of thousands of marks between timelines with the harvest, the meals cooked and the caravans:
  - `p0-1` shift 100: the day-12 stone parts the timelines. By day 29 the food is worth 1,181 marks on the base and 5,324 on the change. The waves that differ are day 85 (4 → 3, the hall spirit Content on the base and Fine on the change), day 113 (6 → 5, wealth 14,492 against 11,267) and day 253 (12 → 8, wealth 71,467 against 19,698: food 56,968 against 6,338).
  - `p0-5` shift 100: the timelines part on day 55. The waves differ on days 113 (8 → 7), 141 (11 → 9) and 253 (12 → 9, wealth 37,546 against 24,906, spirit Content against Fine).
- **The two rounds are one sample at peril 0, not two.** 25 of the 28 peril-0 timelines are equal between round one (`405a58ed`) and round two (`33418bb1`): no peril-0 workshop corner held an item. So their equal peril-0 loss (−7.25 and −7.5) is one measurement. At perils 2 and 4, 12 of 28 and 7 of 24 timelines are equal between the rounds.
- **Over the 28 peril-0 timelines** of round two the change has fewer immigrants in 9 and more in 2, but neither year's wealth leans one way: year-2 wealth up in 9 and down in 10 (−2.7% in all), year-3 up in 9 and down in 11. Every wave that differs in the two probes follows that timeline's food or spirit tier at the check.
- **The conclusion: no cause the rule can avoid was found.** It moves too few items to change a fortress's wealth or rooms directly: one stone, ore or food unit worth 1 to 8 marks, against waves decided by tens of thousands. What it does is part the timeline early, as any one-item change would. Whether peril 0's −7.5 is more than the spread of parted peril-0 timelines cannot be told from this one sample. The placebo floor at peril 0 is 1.75 living, measured on changes that re-roll a stream; this change's −7.5 is 4.3 times that. If the loss is real, it is the cost of a fortress getting back the items it used to lose, worth −7.5 living a sweep at peril 0 (0.7 dwarves a peril-0 fortress-timeline) and −58 pooled, with no deaths at peril 0.
- **What would decide it:** a second paired sweep of base and change at shifts 200, 250, 300 and 350 (`-f shifts=200,250,300,350`), whose timelines are independent of these. Not run: the queue is full, and it is the coordinator's call.
- **Something goofy, which may be kept** (for docs/fun-features.md): a row of coffins built one after another in a tomb pushes the dug stones from each site onto the next. On `p4-1` shift 0, day 172, three stones hopped from coffin site to coffin site, and one coffin's build pushed the neighbouring coffin's own delivered furniture item off that site, so it was fetched again. It costs a haul and is visible as stones walking down the tomb.

### The gate's `defence_year (M8)` failure, after the first merge

Merged onto master as `98e13ee8`, T-910 failed master's gate: `defence_year (M8)`, "building 0: expected false to be true" (run 48027168703). The coordinator reverted it (`ad3d199c`), and the branch was rebuilt on `ad3d199c` (T-911, T-915, T-916, T-917, T-904, T-923, T-913/T-922 and the graphics work since `15636ac4`). The scenario run 48033342288 reproduced the failure on the branch.

- **No build waited.** The probe `test/perf/t910_defence_probe.test.ts` plays `playDefenceYear` as the scenario does. It logs every build completion's items, the defence works each day, the carpenter's orders and every order event.
  - Branch: run 48069965252 (and 48033637509). Master `ad3d199c`: run 48033652999, on `t910-probe-master`.
  - On both, every trap, the bridge and the lever stand built. No build waited (no `WAIT`), and no build stood planned for more than five days at the end.
- **The building that was 0 is the archery target, and it was never placed because it was never made.**
  - The timelines part on day 4, when the rule moves a log off a corridor fortification's tile (master leaves it shut in).
  - On master the carpenter made the target by day 31, and it stood by day 61.
  - On the branch the carpenter met its first logs late (every order skipped for want of a log on day 4). Its once order `make_archery_target` stood last in its list all year, behind the standing `make_barrel` order, whose threshold follows the drink (20 to 115) and is never met. 12 § Work orders takes the orders in list order, so an order behind it waits for good, as T-522 found for the cage and the club.
- **The fix is the script's, as a player would do it:** the defence script moves the target's order up with the cage and the club (`defence_year_fortress.ts`, after T-522's), to third. A maintained order that is met is passed over, and a once order done is gone, so it costs the routine work nothing. Test: `test/unit/t910-archery-target-order.test.ts` (fails without it: the target stood tenth, behind the barrels). The rule is unchanged, so the three-year sweep stands. The defence script's change moves the `defence_year` timelines, so `defence_seeds` is run again on the new base and the change.
- **Gates on the rebuilt branch** (`ad3d199c` plus T-910 and the script fix):
  - CI pass (run 48071452383), `defence_year (M8)` among it.
  - `defence_seeds`: base `t910-base2` at `ad3d199c` (run 48071463817) turned back **6.63** of 8 raids, living 21.70 a seed. The change (run 48071458055) turned back **7.38**, living 23.58. Both pass.
  - The paired sweep and the instrument above stand: the rule is unchanged, and the script fix touches only `defence_year`.

## Decided at merge

- Adopted by the orchestrator (2026-12-08): the sweep's trace was traced (peril-0 timelines part at one move of the rule; the two rounds one sample there); defence 7.00 of 8 on both. Its first merge broke defence_year (M8) on master: the archery target's one-off order sat behind a never-met barrel order once the rule moved one log; fixed in the test script, defence on the new base 6.63 to 7.38.
