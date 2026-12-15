# T-1224 — On `three-years-p2-4` at shift 0 a soldier stands two days at a surface post with thirst 100

**Closed:** 2026-12-15, in 55e0ef53.

**Source:** [T-1215](T-1215-fixture-grows-for-its-population.md) (its seed runs) · **Size:** S (a trace first) · **Status:** open

## Why

The twenty-seed file's `three-years-p2-4` at shift 0 fails its invariants on T-1213's head (`2f158d4c`, run 49476963540) and, identically, with the fixture's growing halls on top (runs 49471662761, 49476971308): `dwarf.frozen-2d (duty/On duty)` for Oskar Wolfcrown at 34,11,32, a surface tile, unchanged from tick 275864 (day 229) to 278400, with thirst 100, hunger 57 and rest 88. 10 § Eating and drinking lets a soldier the alert's locks shut in at its post stay there, looking again each hour; two days at thirst 100 is past what the watch (`WATCH_HOURS`) and the hold mark should allow, or the post is one the script should not man under a long alert.

## What to do

Trace the seed from day 225 (`THREE_YEARS_WATCH` on the soldier): which squad and order hold it, the alert and the gate doors' locks, and what drink it could reach. Then decide between a rule (10 § Behavior selection step 5, a shut-in soldier) and the script's posting (`keepGateWatch`), and whether the invariant should excuse a soldier shut in by the locks. Check whether master before T-1213 (`f19ba76c`) fails the same.

## Tests

The seed at shift 0 passes; a unit test of whatever rule or script line changes.

## Progress (branch t-p24-soldier)

- On master `3dd2aaa1` the seed at shift 0 passes (run 49521573917): the timeline has moved (T-1161, T-1051 and T-1215 since `2f158d4c`) and Oskar Wolfcrown's id is no longer that dwarf. Traced on `2f158d4c` (branch `t-p24-soldier-trace`, not for master; runs 49524220563 and 49527954999) with a probe of what the soldier could reach and of its shot.
- **Why he did not leave to drink: the drink was out of reach.** Oskar was a marksdwarf (squad "Bolts", crossbow 11) at the gate's gallery (station 34,12,32) under a raid's `hearth` alert from tick 274820 to 280000. The script locks the gallery's hatch once its marksdwarves stand in the room (`keepGalleryHatch`, T-835), and the gate doors and the second line were locked too: his walker region held no drink, well or water, with 700 drinks in the halls below. A critical need wins (step 4) but its search found nothing, so by 10 § Eating and drinking he stayed (as T-1155's soldier on the gatehouse stair). Not the post order, not a path fault: the player's lock.
- **A second, rule-side fault:** from tick 276600 to 278250 both marksdwarves had shot their last bolt and held the ram's trollkin as their target (16 lets a launcher hold a target without ammunition). Step 5 counted that as a fight: it held their wants until critical (rest 88 unslept) and never relieved them at a watch's end. Then bolts the forge made reached their quivers through the locked hatch (16's kit claim attaches gear where the soldier stands).
- Fixes: rule (10 § Behavior selection step 5, `canComeAt` in `dwarves/brain.ts`, `hasShotToHand` in `combat/threats.ts`): from range a soldier comes at a hostile only with a shot to hand. Script (`keepGalleryHatch`): the hatch opens while a marksdwarf in the room has hunger or thirst past its hold mark, and stays open `GALLERY_HATCH_TICKS` after for his way back.
- The invariant should not excuse a soldier shut in by the locks: it found a real fault of the player's posting.
- Tests: `test/unit/dwarves/t1224-empty-quiver.test.ts`, `test/unit/t898-gallery-shut.test.ts` (T-1224 case). Both fail without their fix.
- Gates on `f573ebc5`: CI 49533243850 green (e2e 64 passed; goldens and world hashes unchanged). Sweep at shift 0, run 49533249846: all 20 seeds pass their invariants, `three-years-p2-4` included; living 1325, dwarf deaths 130, need deaths 0, no bound exceeded (the verdict is "not judged" with one shift).
