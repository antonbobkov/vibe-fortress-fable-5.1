# T-1537 — A raid walks down an open stair past every locked door

**Closed:** 2026-12-24, in 50c647ff8.

**Source:** the trace of T-1530 ([archived](T-1530-carrier-never-goes-to-the-patient.md)), 2026-12-23 · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

`three-years-p4-4` at shift 50, day 154: a raid of 19 came down the stair of the script's gallery, at (31, 16), into the dining hall. The gate and the inner doors were all locked, and the fortress, 63 dwarves before the raid, was lost. No hatch shut that stair. T-1514 met the same way in.

## What to do

- Find out why: the script never ordered a hatch, had none to place, or the game did not shut it with the alert.
- If the script is at fault, mend it, for the sweeps then count deaths no player would have. Say how far the hardest peril's figures move, and which run is the new base.
- If the game is, a player falls into the same hole: shut the hatch, or say in the raid's warning that a way in stands open.

## Done when

The cause is known and mended, with a test.

## Cause

The script's fault, not the game's. Traced on `three-years-p4-4` at shift 50 (run 51541961987):

| | tick | day |
|---|---|---|
| gallery planned; the script asks the forge for an iron hatch, which the fortress has yet to study | 170400 | 143 |
| study done, the hatch ordered | 180580 | 151 |
| eight days (`GALLERY_HATCH_WAIT_DAYS`) run out: the whole stair is designated without a hatch | 181200 | 152 |
| hatch made | by 181680 | 152 |
| stair joins the halls; hatch and last wall placed | 182240 | 152 |
| the raid's alert calls both builders in, the hatch `constructing` | 182440 | 153 |
| the raid of 19 arrives, and walks in by the unbuilt wall and down the stair: 37 dead, nobody left | 183601 | 154 |

## Decision

2026-12-24, t-fix-stair-kennel: the script digs the stair's top with a hatch in hand, builds the hatch over it, and only then digs the column below, which joins the halls. The eight days are gone: with no hatch the stair is never dug, and the room stays apart from the halls. Test: `test/unit/t1468-gallery-hatch-before-stair.test.ts`.

**After** (run 51542096682): the same raid of 19 on day 154 finds no way down, nobody dies, the stair joins on day 157, and 49 live on day 170.

**The new sweep**, run 51543886056 (50c647ff8), paired verdict pass against both older ones. Dwarf deaths, mean of the four shifts:

| | against T-1530's sweep, 51513332245 | against the older base, 51495459721 |
|---|---|---|
| peril 0 | 0.25 to 0.25 | 0.25 to 0.25 |
| peril 2 | 33.25 to 33.75 (+0.5 ± 1.29) | 37.5 to 33.75 (-3.75 ± 6.76) |
| peril 4 | 74.5 to 68.25 (-6.25 ± 7.07) | 77.25 to 68.25 (-9 ± 12.84) |
| all | 108 to 102.25 (-5.75 ± 7.17) | 115 to 102.25 (-12.75 ± 12.16) |
| living, all | 1213.75 to 1230.75 (+17 ± 19.14) | 1190.5 to 1230.75 (+40.25 ± 34.51) |

- Every pooled move is about its own noise or less, and most of peril 4's is the one fortress: `p4-4` at shift 50 went from 37 dead to 11. The second column holds T-1530's change too.
- **One seed job of the run is red**, `p2-3` at shift 0: a marksdwarf stood two days in the locked gallery with thirst 100 (`dwarf.frozen-2d`). Neither older sweep has it. Traced (run 51554524949): the script's own rule of T-1466 gives no relief while a hostile is within six tiles, and a siege stood there from day 249 to 254. The rule is older than this change, which only moved the dice. See [T-NEW](../../work/T-1541-gallery-relief-under-a-siege.md).
