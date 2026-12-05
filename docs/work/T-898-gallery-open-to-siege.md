# T-898 — A siege walks into the gallery and down its stair: open walls and no hatch on `three-years-p4-2`

**Source:** [T-891's work file](../archive/tasks/T-891-gallery-stair-in-soil.md), the six-year probe of `three-years-p4-2` at peril 4, breakers on: the base's `T891_SHOTS` trace (run 47429230580, master `4be6f6c4`'s timeline) and the change's trace of days 370 to 373 (run 47478583724, T-891's `44d62882`) · **Size:** M · **Needs:** — · **Status:** open

## Why

With T-891 the sappers no longer tunnel into the gallery's stairwell, but `three-years-p4-2` is still wiped out in Year 4 (56 dead, 0 living), by the same stair from above.

- **The gallery had no hatch.** The three-year script puts a stone hatch over the gallery's stair once the gallery is closed, and locks it while the marksdwarves hold the room (T-835): without it, a siege that has broken the gate takes the gallery's built wall as its ram's face and comes down the stair into the halls (`three-years-p4-5` shift 50, 28 killed). On `three-years-p4-2` the gallery closed on day 323, and on every traced line to day 373 the hatch was not built (`galleryHatch` 0), in both timelines. The script asks the mason for one hatch once (`make_hatch_stone`, the phase `gallery hatch`) and never again, and places it only while the stair's top holds no building and the hatch's ghost fits.
- **Two of the room's walls stood open.** On the change's timeline the siege of day 369 blew the gate's north door with powder on day 371 (75 tiles cleared, the candle stands north of the gate among them) while the second line stood locked. Between ticks 445,200 (day 372's dump: every gallery wall impassable) and 446,220 the back wall at (−5, −1) and the north wall at (−3, −3), relative to the gate's stair, became passable, their tiles still showing a wall building (so planned again, not built), with no `WallBroken`, `DoorBroken` or second blast seen. The siege's archers and warriors walked round the gallery's north end into the room at tick 446,260, down the open stair into the halls behind the locked line, and killed 52 on days 373 to 375.

## What to do

- Trace why the two walls went (the change's probe at `44d62882`, `T873_WINDOW=372-372` with `T873_EVERY=10` and `T890_DUMPTICKS` between ticks 445,200 and 446,260; and `TilesChanged` on those tiles), and why the hatch is never built (the order given, made, the item placed or refused).
- Have the script ask again while the hatch is owed (as it does for a lost gate door), and keep the room shut while the alert is up.
- Re-run the six-year probe `three-years-p4-2:4:1` and a paired sweep.
