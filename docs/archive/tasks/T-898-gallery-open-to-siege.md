# T-898 — A siege walks into the gallery and down its stair: open walls and no hatch on `three-years-p4-2`

**Closed:** 2026-12-05, in a293c48f.

**Source:** [T-891's work file](T-891-gallery-stair-in-soil.md), the six-year probe of `three-years-p4-2` at peril 4, breakers on: the base's `T891_SHOTS` trace (run 47429230580, master `4be6f6c4`'s timeline) and the change's trace of days 370 to 373 (run 47478583724, T-891's `44d62882`) · **Size:** M · **Needs:** — · **Status:** open

## Why

With T-891 the sappers no longer tunnel into the gallery's stairwell, but `three-years-p4-2` is still wiped out in Year 4 (56 dead, 0 living), by the same stair from above.

- **The gallery had no hatch.** The three-year script puts a stone hatch over the gallery's stair once the gallery is closed, and locks it while the marksdwarves hold the room (T-835): without it, a siege that has broken the gate takes the gallery's built wall as its ram's face and comes down the stair into the halls (`three-years-p4-5` shift 50, 28 killed). On `three-years-p4-2` the gallery closed on day 323, and on every traced line to day 373 the hatch was not built (`galleryHatch` 0), in both timelines. The script asks the mason for one hatch once (`make_hatch_stone`, the phase `gallery hatch`) and never again, and places it only while the stair's top holds no building and the hatch's ghost fits.
- **Two of the room's walls stood open.** On the change's timeline the siege of day 369 blew the gate's north door with powder on day 371 (75 tiles cleared, the candle stands north of the gate among them) while the second line stood locked. Between ticks 445,200 (day 372's dump: every gallery wall impassable) and 446,220 the back wall at (−5, −1) and the north wall at (−3, −3), relative to the gate's stair, became passable, their tiles still showing a wall building (so planned again, not built), with no `WallBroken`, `DoorBroken` or second blast seen. The siege's archers and warriors walked round the gallery's north end into the room at tick 446,260, down the open stair into the halls behind the locked line, and killed 52 on days 373 to 375.

## What to do

- Trace why the two walls went (the change's probe at `44d62882`, `T873_WINDOW=372-372` with `T873_EVERY=10` and `T890_DUMPTICKS` between ticks 445,200 and 446,260; and `TilesChanged` on those tiles), and why the hatch is never built (the order given, made, the item placed or refused).
- Have the script ask again while the hatch is owed (as it does for a lost gate door), and keep the room shut while the alert is up.
- Re-run the six-year probe `three-years-p4-2:4:1` and a paired sweep.

## What the trace found

Traced with the six-year probe's new `T898_GALLERY=1` (the gallery's state each day it changes, and the events on its tiles): on T-891's timeline, run 47494107332 (branch `t898-trace-891`, `44d62882` with the trace), days 1 to 374. On master `4f191d17` the timeline of `three-years-p4-2` has moved (T-889, T-892): its gallery is planned on day 443 and closed on day 461, and a raid of 20 wipes the fortress out on days 495 and 496 with the hatch still not built (`hatch: none` on every death line; base run 47489214469). So the trace was run on the timeline the work file names.

- **The hatch was never made.** On closing (day 323) the script placed the hatch over the stair and asked the mason for one stone hatch (`make_hatch_stone`), once. From then to day 374 the mason's list did not move: `make_stone_block`, a door, a table, a chair and the hatch, sixth, with coffins and memorial slabs added before them; every stone order waits for raw stone (12 § Operation: the first runnable order in list order), and the fortress had none to hand (`out_of_reach` and waiting). The hatch's build job stood `blocked: missing_input` for 50 days. The forge had 51 bars and the carpenter 52 logs.
- **The two walls that went were the only two of wood.** Every gallery wall was placed with no material chosen and took the nearest input of `block|log|bar|raw_stone`: eleven were built of stone or metal, and the back wall at (−5, −1) and the north wall at (−3, −3) of logs. The siege's great charge at the north door (tick 444,910, day 371) lit fires (`FireStarted` the next ticks, on the trade depot's wood, the grass and the north wall itself); the north wall burnt out at tick 445,413, the fire walked over the grass west of the room and took the back wall at 445,643. A wooden construction that burns out is removed as a `remove` would, with only `TilesChanged` (03 § Tile transitions, 05 § Fire), so there was no `WallBroken`; the script then placed both walls again, which is the "wall building on a passable tile" of the dumps. Nobody built them under the alert, and the siege walked in at tick 446,260.
- **No rule did other than its spec.** The blast's fire (03 § Blasting; 18 § Siege breakers, the powder crew), fire burning a wooden wall out and the mason's list order are all as written. The gaps are the script's.

## Decisions made in the work

- **The gallery's walls are placed of stone, else of metal, where there is some** (`fireproofWallMaterial`). A wall is placed with the material of the most units to hand among stone blocks, raw stone and bars: stone first, then a metal other than steel (the soldiers' steel is kept). With neither, it is placed of whatever there is, logs among them, as before; and a wall of a chosen material that nobody has taken up within a day (`GALLERY_WALL_WAIT_TICKS`, *unmeasured*) is taken down and placed again of whatever there is. The first version let a wall wait for stone or metal: on its paired sweep (run 47506022025) and six-year probe (run 47506031077) master's `three-years-p4-2` placed its walls of a stone counted to hand but out of reach (the mason's orders waited `out_of_reach` for the same stone), three of them stood planned with their jobs open from day 443 to the end, and the gallery never closed. A wall of logs that a fire may burn is the trade-off for a gallery that closes; the hatch, locked under the alert, keeps a burnt wall from opening the halls. Slits and candle stands take no logs already. Walls already standing of wood are not taken down: the script plans every game from the start.
- **The hatch is asked for while it is owed** (`askGalleryHatch`), of the first workshop that could make one now: the forge's of iron first (a metal lock is barred against the picklock, 18, and it does not burn), then the mason's of stone, then the carpenter's of wood; of the mason's when none could. The order goes first in its workshop's list, as the script's kit orders do. An order standing where it cannot run is taken off when another workshop could make the hatch now, and a hatch made and carried off is asked for again.
- **The room is shut off from the halls under every hearth alert.** The hatch locked only while the marksdwarves held the gallery. Now, with the gallery not manned (an ambush sheltered from, a lit fuse near it, a wall gone), it locks once nobody of the fortress is in the room, and opens again when the alert comes down. The marksdwarves leaving it for a fuse still find it open.
- **A gallery with a wall or a slit gone is not manned** (`galleryShut`): the marksdwarves are not sent into a room the raiders can walk into, and the hatch locks behind them as they come down.
- **No follow-up for the probe's falls elsewhere.** On master `4f191d17` the seed fell in Year 5 to a party coming down the gate's shaft (T-896's ground). On master `2e141b81` it falls in Year 6 by the gallery, which this change closes (§ Measurements).
- **The mason's starved list is filed, not fixed here** ([T-902](../../work/T-902-mason-stone-out-of-reach.md)): the hatch and the walls no longer wait on it.


## Measurements

At `3d591aeb` against its base `t898-base`, master `2e141b81` (with T-894, T-895 and T-896). The first round of measurements, against master `4f191d17` (before T-896), was set aside: its sweep (runs 47546743034 against 47506002493) read deaths +6 (+1.6 noises), 13 seed-shifts up and 4 down (+2.18 noises). Its extra deaths fell at the gate, its shaft and behind the second line, where T-896 then changed the watch's look and first aid.

- **Six-year probe, `three-years-p4-2` at peril 4, breakers on** (deaths / living at each year's end):

  | Run | Y1 | Y2 | Y3 | Y4 | Y5 | Y6 |
  |---|---|---|---|---|---|---|
  | Base `2e141b81` (47571275325) | 11 / 8 | 0 / 12 | 2 / 18 | 4 / 31 | 9 / 34 | 45 / 0 |
  | Change `3d591aeb` (47571311688) | 11 / 8 | 0 / 12 | 2 / 18 | 5 / 30 | 6 / 24 | 15 / 15 |

  The base falls in Year 6 by the gallery, as the work file's trace said it would. The gallery closed on day 440 with no hatch. The siege of day 597 put a sapper's tunnel in and broke the gallery's slate back wall at (−5, 2) with its ram on day 599 (`WallBroken`). On days 600 and 601 it killed 45 in the room, down the stair (−4, 3, −5) and in the halls; every death line reads `hatch: none`. In the change the gallery closed on day 451. A stone hatch was made by the mason and built over the stair, and it stood locked through that siege (`hatch: locked` on all 12 death lines from day 597 on). The siege broke the north gate door with its ram (day 598) and an iron door with a breaker (day 602), and did not come down the gallery. The fortress lives to the end with 15.
- **Paired sweep**: change 47571300983 against base 47571272757: **pass**. Deaths 129.75 → 133.75, **+4** (± 5.01, +0.8 noises); living 1068.25 → 1061.25, **−7** (± 5.73, −1.22 noises); deaths rose in 7 seed-shifts and fell in 7 (0 noises); 15 of 80 timelines moved (6 of 24 at peril 4, 9 of 28 at peril 2, none at peril 0). Largest movers: `p2-1` shift 0 (+14), `p2-5` shift 0 (+9), `p2-1` shift 50 (−6), `p4-5` shift 0 (−5), `p2-3` shift 0 (+4), `p4-2` shift 50 (−4). The two largest rises part at the gallery's closing (day 144 against 145, and day 200) and die in other places: at the gate, in its shaft and outdoors in `p2-1` (days 171 and 251), and at the gate and behind the line in `p2-5` (days 225 to 309). None dies in or through the gallery. No seed job failed in either sweep.
- **Defence**, 8 seeds (run 47571303666, its `defence-verdict` job): pass. On the mean over the cadences, 7.13 of 8 raids were turned back and 6.63 of 8 had a soldier who killed.
- **Instrument** (run 47571306518): pass, pooled median 13, worst 9.63, second-worst 10.5, sum of the living 151.88, wildlife-free 9.38; no bound exceeded.
- **CI** (run 47571309020 at `3d591aeb`): pass, e2e 47 passed.
- **Traces**: master `4f191d17`'s timeline to day 380 (run 47489577246, no gallery yet); T-891's timeline with `T898_GALLERY` (run 47494107332, branch `t898-trace-891`).
- **Local**, on the rebased branch:
  - typecheck, lint, strings:check, content:check, interface:check and docs:check pass.
  - vitest `t898-gallery-shut`, `t835-gate-gallery`, `t855-gallery-way-in`, `t891-gallery-stair-in-soil`, `t884-sapper-gate-foot`, `t835-sweep-reference`, `docs-links-check`, `world-hash-script` and `t176-seed-hashes` pass.
  - The new test fails without the change: no hatch asked of the carpenter, no lock with the gallery unmanned, no wall placed of granite, no wall placed again.
