# T-902 — The three-year script's mason waits for months on stone out of reach

**Source:** [T-898's work file](../archive/tasks/T-898-gallery-open-to-siege.md), the gallery trace of `three-years-p4-2` at peril 4, breakers on (run 47494107332, T-891's `44d62882` with `T898_GALLERY`), and the six-year probes of master `4f191d17` and of T-898's change (runs 47489214469, 47546758308) · **Size:** M · **Needs:** — · **Status:** open

## Why

On `three-years-p4-2` the mason's list did not move for at least 50 days (days 324 to 374 of T-891's timeline): `make_stone_block`, a stone door, a table, a chair and the gallery's hatch stood unmade, with coffins and memorial slabs piling up in front of them (`make_coffin_stone` x33 on day 374, a dozen `make_memorial_slab`), and the workshop reported `out_of_reach` again and again. On master's timeline the same: from day 443 the gallery's walls of a stone counted to hand stood planned with their build jobs open for months, and on day 515 the mason's list was all memorial slabs and coffins, `out_of_reach`. The fortress had no raw stone a worker could reach, while the forge had 51 bars and the carpenter 52 logs.

A fortress of forty to fifty-six whose mason cannot reach stone makes no blocks, no stone furniture, no coffins for its dead (whose bodies then weigh on the living) and no hatch. T-898 works round it for the gallery (its hatch is asked of the forge or the carpenter, and its walls are placed again of whatever there is after a day), but not for the rest.

## What to do

- Trace where the fortress's raw stone lies on `three-years-p4-2` from day 300 and why it is out of reach: dug in a drift that was walled off (the soil lining, T-884/T-891), left in a tunnel the sapper dug, forbidden, on the far side of the locked second line, or never dug at all once the halls stood.
- Have the script keep its mason supplied as a player would (dig stone where the mason reaches it, or a stone stockpile beside the mason), and drop or reorder orders that have waited out of reach for days (the coffins and slabs the tombs keep asking for).
- Re-run the six-year probe `three-years-p4-2:4:1` and a paired sweep.

## What the trace found

Traced with the six-year probe's new `T902_STONE=<from>-<to>`. At the start of each day it logs a line whenever anything in it changed: the mason's state, orders and remembered skips, the open digs, the miners, and the raw stone by where it lies (in the mason's walker region, in another region, forbidden, reserved, at the depot, carried). It also logs the stone dug, used and carried off since the last line. Runs: 47600814555 (Years 1 to 6) and 47607296322 (days 200 to 700), both on branch `t902-trace`, master `78ee8b71` plus the read-only trace. On master the work file's timeline has moved again: with T-898 the seed lives to Year 6 (deaths / living at Years 1 to 6: 11/8, 0/12, 2/18, 5/30, 6/24, 15/15, as in T-898's change).

- **The stone was not out of reach. It was gone.**
  - From day 40 to day 330 some 70 raw stones lay within the mason's reach, every one in its walker region, behind the line or on the surface stockpile by the gate.
  - From day 330 they fell: 63 on day 330, 24 on day 400, 1 on day 445, none from day 461.
  - From then to day 700 the mason never had more than two in reach, and none in another region. None was forbidden or behind the locked line.
- **Where it went:**
  - New stone nearly stopped once the halls stood. Stone dug, by month from day 210: 21, 28, 9, 7, 5, 3, 0 and 8 units. From day 200 to day 700, 70 to 97 `dig` jobs stood open at routine priority, some for 270 days, and 300 to 540 more stood `blocked: unreachable`. The trace did not find out why nobody took the open ones ([T-NEW](T-NEW-digs-open-for-months.md)).
  - The craftdwarf's standing stone crafts (`craft_stone`, kept at 120 or six a dwarf for the caravans, never met because every craft goes to the depot) took the most. From day 330 to day 450 they used 37 stones; the mason used about 20 for blocks, coffins and furniture.
  - Caravans took a few: about 8 in days 200 to 210, 5 in days 240 to 270 and 8 in days 450 to 480.
- **Why the workshop said `out_of_reach`:** three stones lay shut in, on tiles of walker region 0, under a chest, a coffin and a memorial slab built over them. Digging drops a stone on the dug tile, and the script built the tombs' coffins and slabs there. They are not forbidden or reserved, so 13's stock counts them available (`items.available('raw_stone')` was 3). So 12 § Operation found every stone order runnable by the count, then skipped it, `out_of_reach`, for want of a stone it could claim. The same count made the tombs ask the mason for coffins of stone: `make_coffin_stone` stood in its list from day 445, while the carpenter could have made them of wood.
- **No rule did other than its spec.** 14 § Construction moves the loose items off a wall's tile before it seals, and the creatures off a tile any other building makes impassable, but not that tile's items. The spec says nothing either way, and the stone was lost to it ([T-NEW](T-NEW-items-shut-in-under-furniture.md)).

## Decisions made in the work

- **The mason is kept in stone by the script, not by a rule** (`test/scenarios/three_years_mason.ts`, `keepMasonStone`, called with the tombs' daily look). A player whose mason runs dry does three things. The mason counts as *starved* once, on `STARVED_LOOKS` (3, *unmeasured*) daily looks in a row, it is waiting (no order of it could start: `missing_input` or `out_of_reach`) with fewer than `MASON_STONE_LOW` (10, *unmeasured*) raw stones within its reach. The stone is counted as a job's claim looks, from the workshop's work tile (`stoneInReach`).
  - **Digs a quarry.** Once starved, the script digs a block of rock `QUARRY_W` by `QUARRY_H` (5 by 4, about six stones, *unmeasured*). The block is on the hall level, nearest the mason, off a corridor of the halls (`hallBlockSite`), and at least half of it must be stone. It is dug a step ahead of routine work, as the tombs are, one quarry at a time. Once dug it is made a stockpile of raw stone, so the stone it drops stays beside the mason, and the drifts' stone below is carried there rather than to the surface stockpile by the gate.
  - **Holds back the stone crafts.** The craftdwarf's workshop is suspended from the mason's starving until twice the mark is in its reach.
  - **Sends the stone coffins to the carpenter.** Once the mason has waited with fewer than two stones in reach on `COFFIN_WAIT_DAYS` (2) looks, its stone coffin orders go to the carpenter, of wood, first in its list. The tombs also choose stone only when the mason can reach two stones, not when two are counted in stock.
  - The memorial slabs, the blocks and the stone furniture wait at the mason, which skips them while there is no stone (12 § Operation 2). There is nothing else to make them of.
- **The count is read only while no alert is up.** Under an alert the surface stockpile is behind the locked gate, and on the base timeline the count fell by 20 to 35 at every hearth alert. The quarries already dug are still zoned under an alert.
- **The stone stockpile is the quarry itself.** The surface stockpile's goods (`SURFACE_GOODS_BELOW`, T-580) are not changed, so the stone already on the surface stays there.
- **The stone shut in under furniture is filed, not fixed here** ([T-NEW](T-NEW-items-shut-in-under-furniture.md)). It is a gap in 14's rule, and it only changed what the workshop said: three stones cannot feed the mason. Fixing it moves every timeline that builds furniture over a dropped stone, so it gets its own sweep.
- **The digs that stand open for months are filed** ([T-NEW](T-NEW-digs-open-for-months.md)). The quarry is dug a step ahead of them.
- **A starved mason, not a short one.** The first version (`b525573f`) dug a quarry and held the crafts whenever fewer than 10 stones lay in reach. A fortress just embarked has fewer than that, so every fortress dug its first quarry, a step ahead of routine work, within its first two weeks, and held its stone crafts from the day the craftdwarf stood. Its paired sweep passed, but `defence_seeds` turned back 6.00 of 8 raids against its base's 7.13 (§ Measurements: a loss on six of the eight seeds, and fewer living and immigrants). Now nothing is done while the mason still has stone to work, however little.
- **The gate witness excuses the script's own swap for as long as a broken door** (`gateDoorSwapTick`, `fortressWitnesses`). On the first sweep `three-years-p4-3` at shift 50 failed T-156's `gate doors built`: the script took a gate door down on day 336, Year 3's last, calm, to hang it again of iron, and the run ended first. T-846 had excused only a door that breakers broke. Now a door the script took down to hang again is excused for `GATE_WALL_REBUILD_TICKS` (five days) after it was taken down, and a swap that stalls longer still fails. The other way out, beginning no swap in the last days before Year 3's end, would tie the script's play to the measurement's calendar and move the timelines it touched. This one moves none.

## Measurements

At `b525573f` against its base `t902-base`, master `78ee8b71` (with T-898).

- **Six-year probe, `three-years-p4-2` at peril 4, breakers on** (deaths / living at each year's end):

  | Run | Y1 | Y2 | Y3 | Y4 | Y5 | Y6 |
  |---|---|---|---|---|---|---|
  | Base `78ee8b71` + trace (47600814555) | 11 / 8 | 0 / 12 | 2 / 18 | 5 / 30 | 6 / 24 | 15 / 15 |
  | Change `b525573f` (47614791505) | 2 / 16 | 0 / 23 | 5 / 40 | 6 / 59 | 69 / 0 | — |

  The base is run with the read-only trace on `t902-trace`. Its figures are T-898's change's to the death.

  - **The timelines part in the first days.** The change's first quarry is dug from day 10. In Year 1 the base loses 11 to a raid and the change 2, and the change ends Year 4 with 59 living against the base's 30.
  - **The mason has stone.** In the change the stone in the mason's reach is 15 to 20 from day 380 to the end, against none in the base from day 461. From day 360 the quarries bring 16 to 33 new stones a month, against 0 to 9 in the base. No stone craft is made in days 360 to 390, and they start again once the stone is back to 20. Coffins are made at the mason of stone, and once at the carpenter of wood.
  - **The change falls in Year 5.** On day 455 a raid's sapper tunnels from the soil at (−1, −3, −2) into an ore drift at (−1, −4, −3), relative to the gate's stair. The raid comes in behind the line and kills 69 in three days: 28 killed, 40 bled out, 1 of infection. That is the ground of T-893 (tunnels into the drifts), on a timeline with twice the population. The quarries are on the hall level (−7), nowhere near it.
- **Paired sweep**: change 47614814441 against base 47614785864: **pass**.
  - Deaths 133.75 → 142.75, **+9** (± 16.43, +0.55 noises).
  - Living 1061.25 → 1060.25, **−1** (± 35.6 floor, −0.03 noises).
  - Deaths rose in 25 seed-shifts and fell in 22 (+0.44 noises).
  - 78 of 80 timelines moved.
  - By peril: peril 0 0 deaths, −4.75 living; peril 2 −3 deaths, −14.5 living; peril 4 +12 deaths (± 13.64), +18.25 living.
  - Largest movers: `p4-5` shift 150 (+36, 31 → 0 living), `p4-1` shift 0 (+22), `p4-1` shift 50 (−19, 0 → 52 living), `p2-5` shift 100 (−16), `p4-3` shift 50 (+14), `p2-3` shift 50 (−13). Nothing is at 1.5 noises, so none is traced.
  - One seed job failed, `p4-3` at shift 50, on T-156's `gate doors built` witness (§ Decisions). Its figures are in the pairing.
- **Defence**, 8 seeds (run 47614819124): pass. On the mean over the cadences, 6.00 of 8 raids were turned back and 6.75 of 8 had a soldier who killed; T-898 had 7.13 and T-899 6.88.
- **Instrument** (run 47614824240): pass. Pooled median 13, worst 9.63, second-worst 10.5, sum of the living 151.88, wildlife-free 9.38; no bound exceeded.
- **CI** (run 47614828941 at `b525573f`): pass.
- **Traces**: 47600814555 and 47607296322 (branch `t902-trace`).
- **Local**, at `b525573f`:
  - typecheck, lint and docs:check pass.
  - vitest `t902-mason-stone`, `t582-burial`, `t890-stone-beds`, `t898-gallery-shut`, `world-hash-script`, `t176-seed-hashes`, `t835-sweep-reference` and `docs-links-check` pass.
  - The new test fails without the change: no quarry, no stockpile, no held crafts, no coffins sent to the carpenter, and the stone under a chest counted in reach.
