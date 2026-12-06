# T-902 — The three-year script's mason waits for months on stone out of reach

**Closed:** 2026-12-06, in 5ea8a833.

**Source:** [T-898's work file](T-898-gallery-open-to-siege.md), the gallery trace of `three-years-p4-2` at peril 4, breakers on (run 47494107332, T-891's `44d62882` with `T898_GALLERY`), and the six-year probes of master `4f191d17` and of T-898's change (runs 47489214469, 47546758308) · **Size:** M · **Needs:** — · **Status:** open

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
  - New stone nearly stopped once the halls stood. Stone dug, by month from day 210: 21, 28, 9, 7, 5, 3, 0 and 8 units. From day 200 to day 700, 70 to 97 `dig` jobs stood open at routine priority, some for 270 days, and 300 to 540 more stood `blocked: unreachable`. The trace did not find out why nobody took the open ones ([T-911](../../work/T-911-digs-open-for-months.md)).
  - The craftdwarf's standing stone crafts (`craft_stone`, kept at 120 or six a dwarf for the caravans, never met because every craft goes to the depot) took the most. From day 330 to day 450 they used 37 stones; the mason used about 20 for blocks, coffins and furniture.
  - Caravans took a few: about 8 in days 200 to 210, 5 in days 240 to 270 and 8 in days 450 to 480.
- **Why the workshop said `out_of_reach`:** three stones lay shut in, on tiles of walker region 0, under a chest, a coffin and a memorial slab built over them. Digging drops a stone on the dug tile, and the script built the tombs' coffins and slabs there. They are not forbidden or reserved, so 13's stock counts them available (`items.available('raw_stone')` was 3). So 12 § Operation found every stone order runnable by the count, then skipped it, `out_of_reach`, for want of a stone it could claim. The same count made the tombs ask the mason for coffins of stone: `make_coffin_stone` stood in its list from day 445, while the carpenter could have made them of wood.
- **No rule did other than its spec.** 14 § Construction moves the loose items off a wall's tile before it seals, and the creatures off a tile any other building makes impassable, but not that tile's items. The spec says nothing either way, and the stone was lost to it ([T-910](../../work/T-910-items-shut-in-under-furniture.md)).

## Decisions made in the work

- **The mason is kept in stone by the script, not by a rule** (`test/scenarios/three_years_mason.ts`, `keepMasonStone`, called with the tombs' daily look). A player whose mason runs dry does three things. The mason counts as *starved* once, on `STARVED_LOOKS` (3, *unmeasured*) daily looks in a row, it is waiting (no order of it could start: `missing_input` or `out_of_reach`) with fewer than `MASON_STONE_LOW` (10, *unmeasured*) raw stones within its reach. The stone is counted as a job's claim looks, from the workshop's work tile (`stoneInReach`).
  - **Digs a quarry.** Once starved, the script digs a block of rock `QUARRY_W` by `QUARRY_H` (5 by 4, about six stones, *unmeasured*). The block is on the hall level, nearest the mason, off a corridor of the halls (`hallBlockSite`), and at least half of it must be stone. It is dug a step ahead of routine work, as the tombs are, one quarry at a time. Once dug it is made a stockpile of raw stone, so the stone it drops stays beside the mason, and the drifts' stone below is carried there rather than to the surface stockpile by the gate.
  - **Holds back the stone crafts.** The craftdwarf's workshop is suspended from the mason's starving until twice the mark is in its reach.
  - **Sends the stone coffins to the carpenter.** Once the mason has waited with fewer than two stones in reach on `COFFIN_WAIT_DAYS` (2) looks, its stone coffin orders go to the carpenter, of wood, first in its list. While no alert is up, the tombs also choose stone only when the mason can reach two stones, not when two are counted in stock; under an alert they go by the stock as before (§ the defence, below).
  - The memorial slabs, the blocks and the stone furniture wait at the mason, which skips them while there is no stone (12 § Operation 2). There is nothing else to make them of.
- **The count is read only while no alert is up.** Under an alert the surface stockpile is behind the locked gate, and on the base timeline the count fell by 20 to 35 at every hearth alert. The quarries already dug are still zoned under an alert.
- **The stone stockpile is the quarry itself.** The surface stockpile's goods (`SURFACE_GOODS_BELOW`, T-580) are not changed, so the stone already on the surface stays there.
- **The stone shut in under furniture is filed, not fixed here** ([T-910](../../work/T-910-items-shut-in-under-furniture.md)). It is a gap in 14's rule, and it only changed what the workshop said: three stones cannot feed the mason. Fixing it moves every timeline that builds furniture over a dropped stone, so it gets its own sweep.
- **The digs that stand open for months are filed** ([T-911](../../work/T-911-digs-open-for-months.md)). The quarry is dug a step ahead of them.
- **A starved mason, not a short one.** The first version (`b525573f`) dug a quarry and held the crafts whenever fewer than 10 stones lay in reach. A fortress just embarked has fewer than that, so every fortress dug its first quarry, a step ahead of routine work, within its first two weeks, and held its stone crafts from the day the craftdwarf stood. Its paired sweep passed, but `defence_seeds` turned back 6.00 of 8 raids against its base's 7.13 (§ Measurements: a loss on six of the eight seeds, and fewer living and immigrants). Now nothing is done while the mason still has stone to work, however little.
- **The tombs read the reach only while calm** (`keepTheDead`). The second version read it under alerts too, when the surface stockpile's stone is behind the locked gate. On `defence_seeds` the first divergence of every timeline that lost a raid was then a coffin sent to the carpenter, of wood, in the alert of the first raid (days 58 to 76, with 7 to 49 stones in stock). It turned back 6.38 of 8 against its base's 7.13: 6 raids of 64 lost and none gained, over 43 moved timelines, on both bases (`78ee8b71`, run 47651443552; `af1d7cb4`, run 47651819791). The script's journal says so (`three_years_mason`, run 47684887433). Under an alert the tombs now go by the stock, as before.
- **The gate witness excuses the script's own swap for as long as a broken door** (`gateDoorSwapTick`, `fortressWitnesses`). On the first sweep `three-years-p4-3` at shift 50 failed T-156's `gate doors built`: the script took a gate door down on day 336, Year 3's last, calm, to hang it again of iron, and the run ended first. T-846 had excused only a door that breakers broke. Now a door the script took down to hang again is excused for `GATE_WALL_REBUILD_TICKS` (five days) after it was taken down, and a swap that stalls longer still fails. The other way out, beginning no swap in the last days before Year 3's end, would tie the script's play to the measurement's calendar and move the timelines it touched. This one moves none.

## Measurements

At `d76b9ab5`, rebased onto master `af1d7cb4` (with T-893, T-897 and T-901), against its base `t902-base2` at `af1d7cb4`.

- **Six-year probe, `three-years-p4-2` at peril 4, breakers on** (deaths / living at each year's end):

  | Run | Y1 | Y2 | Y3 | Y4 | Y5 | Y6 |
  |---|---|---|---|---|---|---|
  | Base `af1d7cb4` (47651809636) | 2 / 17 | 4 / 24 | 13 / 29 | 10 / 39 | 15 / 24 | 4 / 20 |
  | Change `d76b9ab5` (47691448267) | 2 / 17 | 4 / 24 | 13 / 29 | 10 / 39 | 10 / 29 | 12 / 21 |

  The timelines are equal to day 527.
  - On day 527 the mason is first starved. Its stone in reach fell from 60 on day 282 to none by day 400. It has had three stones shut in under furniture since Year 2, and its `make_memorial_slab` job stood open, untaken, from day 370 to day 526 ([T-912](../../work/T-912-mason-job-open-for-months.md)). A quarry is dug and the crafts held on day 528, and 6 coffins go to the carpenter on day 527.
  - The change then loses 22 in Years 5 and 6 against the base's 19, and ends with 21 living against 20. On master the seed no longer falls in Year 5 or 6 either way.
- **Paired sweep**: change 47691424663 against base 47651798952: **pass**.
  - Deaths 113.75 → 113, **−0.75** (± 1.57, −0.48 noises).
  - Living 1093.75 → 1096.25, **+2.5** (± 4.67, +0.54 noises).
  - Deaths rose in 3 seed-shifts and fell in 4 (−0.38 noises).
  - 13 of 80 timelines moved (5 at peril 0, 4 at peril 2, 4 at peril 4).
  - Largest movers: `p2-2` shift 50 (−4), `p0-6` shift 0 (+3), `p4-4` shift 150 (−2), `p4-1` shift 100 (−2), `p4-4` shift 100 (+2), and `p0-1` shift 100 (no death, −9 living).
  - **No seed job failed.**
- **Defence**, 8 seeds: base 47651804105 turned back 7.13 of 8 raids; change 47691430583 turned back 7.00. Both pass. By seed, of the 64 seed-cadences 27 moved and 26 of those ended their raid as they did on the base. One was lost and none gained: `defence-year-4` at cadence 35, `repelled` to `looted`, one dead. That timeline's mason was starved on day 10 (its first quarry and held crafts) and its raid came on day 69. One flip in 27 is within T-522's measured spread (a seed's raid goes either way on the job timeline). The earlier runs:

  | Run | Commit | Turned back (of 8) | Living (a seed) | Dwarf deaths (a seed) |
  |---|---|---|---|---|
  | 47633055043 | base `78ee8b71` | 7.13 | 28.80 | 3.86 |
  | 47614819124 | `b525573f`, quarry while short | 6.00 | 24.36 | 5.19 |
  | 47651443552 | `48d0d26a`, starved; coffins by reach under alerts | 6.38 | 28.73 | 4.05 |
  | 47651804105 | base `af1d7cb4` | 7.13 | 28.34 | 3.92 |
  | 47651819791 | `6d913f06`, as `48d0d26a`, rebased | 6.38 | 28.39 | 4.39 |
  | 47691430583 | `d76b9ab5`, coffins by reach only while calm | 7.00 | 28.09 | 4.31 |

  - **The first version** (quarry while short) lost on six of the eight seeds, with fewer living and immigrants: every fortress dug a quarry a step ahead of routine work in its first weeks and held its stone crafts.
  - **The second** lost the same six seed-cadences on both bases.
- **Instrument** (run 47691436506): pass.
- **CI** (run 47691441970 at `d76b9ab5`): pass.
- **Earlier rounds**, set aside:
  - `b525573f` against `78ee8b71`: sweep 47614814441 against 47614785864, deaths +9 (+0.55 noises), 78 of 80 moved, one seed job failed on the gate witness.
  - `6d913f06` against `af1d7cb4`: sweep 47651856686, deaths −3.25 (−0.56 noises), 17 of 80 moved, no seed job failed.
  - Six-year probes 47600814555 (base `78ee8b71`) and 47614791505, 47651814716.
- **Traces**: 47600814555 and 47607296322 (branch `t902-trace`). The journal notes: defence run 47684887433 (branch `t902-notes`).
- **Local**, at `d76b9ab5`:
  - typecheck, lint, strings:check, content:check, interface:check and docs:check pass.
  - vitest `t902-mason-stone`, `t582-burial`, `t890-stone-beds`, `t898-gallery-shut`, `t629-rooms-witness`, `t488-keep-a-miner`, `world-hash-script`, `t176-seed-hashes` and `t835-sweep-reference` pass.
  - The new test fails without the change. Without it there is no quarry, no stockpile, no held crafts, no coffins sent to the carpenter, the stone under a chest is counted in reach, and the witness gives no excuse for the script's own swap.
