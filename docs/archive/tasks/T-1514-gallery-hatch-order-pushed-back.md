# T-1514 — The gallery's hatch is ordered first, pushed behind other orders and never made, and a siege walks down the open stair

**Closed:** 2026-12-23, in a4d090ab2, 0938d57b1.

**Source:** the unquiet dead's sweeps (`three-years-p4-4` at shift 150 on `d5ab59165` and at shift 250 on `94606e392`) · **Severity:** major for the instrument (two seed-shifts fall to it) · **Size:** S · **Needs:** — · **Status:** done

## Why

On both seed-shifts raiders come down the gallery's stair at (31, 16) before the gate's door breaks, and the fortress falls.

## Cause

Traced tick by tick (a local replay of each commit to day 185, with the stair's column, its hatch, the forge's orders and the parties' ladders). **A fair breach above, a fault of the script's below it.**

| | shift 150 | shift 250 |
|---|---|---|
| gallery planned, the hatch's order put first at the forge | day 159 | day 173 |
| the order stands 3rd or 4th, behind `forge_pick` and one or two studies | from day 159 to the siege | from day 173 to the siege |
| stair dug without a hatch (`GALLERY_HATCH_WAIT_DAYS`, 8), room closed | day 172 | day 182 |
| siege arrives; hatch still `planned`, its job blocked `missing_input` | day 184 | day 184 |
| ladders raised on the gallery's west wall, (30, 15) and (30, 16), and climbed | t219837 to 219863 | t219869 to 219904 |

- **The way in is the ladder** (18 § Siege breakers, ladders). It is fair, and the player is told twice: `LadderRaised`, and `LadderClimbed` ("The Gloam are coming over the ... by a ladder!"). No lock was picked or lifted, and no door was broken.
- **The way down is the open stair.** `askGalleryHatch` put the hatch's order first in the forge's list once. The study keeper (`keepStudies`) and the pick's keeper then put theirs first at each of their looks, and changed places with each other about twice a day. The forge's one job was always one of those, at ROUTINE, and its one smith was at other work for weeks. The hatch's order was never reached, with 21 to 36 bars of iron free.

T-1468 made the stair wait for a hatch; this is the way its eight days run out in a fortress that could have made one on the first.

## Decision

2026-12-23, t-fix-sweep-faults: `askGalleryHatch` puts a hatch order that can be made now back at the head of its list at each look, as T-1363 does for the feller's axe. The eight days stay: a fortress with nothing to make a hatch of still gets its gallery. Test: `test/unit/t1468-gallery-hatch-before-stair.test.ts`, *keeps the hatch's order first* (fails without the change).

**After**, the same two replays with only this change:

| | shift 150 | shift 250 |
|---|---|---|
| hatch built, before the room is closed | day 165 | day 175 |
| ladders raised | none | none |
| dwarves dead from the siege's arrival to day 190 | 2 (both in the gallery, to archers) | 2 (the same) |
| siege leaves | t227201 | t227194 |

`three-years-p4-4` at shift 100 on `5da61c10c` fell the same way: gallery closed on day 180, hatch planned at t214880 and never built, ladders up at t219878. The sweep is in T-1515.
