# T-1471 — The fortress script's line opens for the starving with a captain at the stair's foot

**Closed:** 2026-12-22, in c62edebc3.

**Source:** the 2026-12-22 features check (t-features-1222-check): `three-years-p4-3` at shift 150 died out on day 293 in the master sweep (run 51228222323; 10 deaths and 40 living in the base 51190283923); traced with `test/perf/t_features_1222_ladder_trace.test.ts` on branch t-features-1222-trace (run 51237150279) · **Severity:** major (sweep extinction) · **Size:** S–M · **Needs:** none · **Status:** open

## Why

Not the ladders. The raid of day 243 had a sapper, whose tunnel broke through at (34,17,32), into the gatehouse shaft beside the stair (a ladder went up too, but the second line was already locked, and two died). The tunnel was still open 47 days later. The raid of day 290 walked in by it: its captain came out at (34,17,32) at tick 347053 and stood at the stair's foot (33,18,27) by 347093, the rest of the raid behind it on the stair. The second line was locked. Then from tick 348423 it opened and locked again, back and forth (`open` for 20 to 120 ticks, then `lock_on_alert`), a dozen times in the next day, and the raid came through it each time: 48 dead on days 291 and 292, the fortress gone.

The opening is most likely T-1306's rule in `shutBetween` (the trace did not log the script's reason; with a hostile at the stair's foot, `hostileInFront` stops every other let-in): a dwarf in front of the line at a critical thirst or hunger is let in "even with a hostile in front of the line". It was made for an archer in the shaft that the squad could not hurt. With a captain and a raid at the doors, each opening lets them into the halls. The old tunnel is the other half: `keepTunnelsWalled` walls up a tunnel once the Gloam are gone, but this one was not walled, and `oldTunnel` counts only a walled tunnel that is not sealed, so nothing kept the line locked for it.

## What to do

In `test/scenarios/three_years_fortress.ts`: (0) confirm the reason with the journal's `three_years_let_in` and thirst notes; (1) `starvingInFront` lets in nobody while a hostile stands on the stair's foot or beside one of the line's doors (a player does not open a door with a captain at it); (2) find out why the day-243 tunnel was not walled (`keepTunnelsWalled`; the journal's `three_years_tunnel*` notes on that seed), and count an unwalled old tunnel into the shaft as `oldTunnel` does a walled one. Judge each with a paired sweep: T-1306's case (`three-years-p4-5` at shift 0, day 237) must not come back.

## Decision

2026-12-22, t-features-1222-check: not done in the check. The rule is T-1306's, older than the batch, and changing who is let in moves many timelines; it wants its own paired sweep and trace. Left open as above.

2026-12-22, t-siege-tail-1222: traced and fixed in the script (`test/scenarios/three_years_fortress.ts`; no rule of the game changes, so `sweep: batched`).

**The trace** (branch `t-siege-tail-1222-trace`, not for master: a journal line at each change of the line's mode under an alert with its reasons, and each tunnel's tiles day by day; run 51255455855 on master `a12f1b774`, which still dies out on day 293, 65 deaths):

- The opening is T-1306's rule, as suspected: at tick 348420 (day 291) the line opened for one dwarf at thirst 86 on the gatehouse stair's top (33, 18, 33), with the captain at the stair's foot (33, 18, 27) and 26 more of the raid two levels up the stair. The raid came in behind her. The later openings (day 291 to 292) were T-1175's let-in of the squads brought below, with the raid already in the halls.
- The tunnel was walled, but not shut. It was three tiles long: from the hillside's ramp at (34, 16, 32), a step in to a stair cut down at (34, 17, 32), down onto the shaft's level at (34, 17, 31). It was walled beside its mouth on day 245: walls went on three sides, and the fourth (34, 18, 31) was kept, because a wall there would part the fortress (`besideWalls`). So it counted as `sealed`, and `oldTunnel` left it out. Its stair should then have been filled from the top (`keepShaftsFilled`). But `shaftTops` looked for a route's first stair down only before the route's last step, so a stair cut down onto the very tile the tunnel broke into was never a top. The raid of day 290 walked down it.

**The fixes:**

1. `hostileAtLine`: `starvingInFront` lets nobody in while a hostile the fortress can see stands on the stair's foot, on the stair up to `LINE_HOSTILE_LEVELS` (2, *unmeasured*) over it, or in a doorway of the line. T-1306's case, an archer higher up the shaft, still lets the dwarf in.
2. `shaftTops` now takes the route down to its end, so the short tunnel's stair is a top and is filled.
3. That stair had been forbidden with the tunnel's inside on day 245, before it was a top. A channel is dug standing on its tile (`jobTypes` workTile `at`), and a forbidden tile is no stand tile, so the first re-run left the channel designated and undug for 90 days. `keepShaftsFilled` now lets a forbidden top again before it channels it.
4. `oldTunnel` also counts a walled tunnel that is still a way in (`tunnelStillOpen`): its route and its mouth are passable to a Gloam walker, its steps up and down are still stairs, and a side of its mouth is open. It does so until the top is filled, so the line locks outright against it in the meantime.

**Targeted re-runs** (perf suite, `three_years_seeds.test.ts`, the trace branch with the fixes):

| Run | Seed-shift | Code | Deaths | Living at year 3 | Extinct |
|---|---|---|---|---|---|
| 51255455855 | `p4-3` @ 150 | master | 65 | 0 | day 293 |
| 51257894697 | `p4-3` @ 150 | fixes 1, 2, 4 | 25 | 40 | no |
| 51259386603 | `p4-3` @ 150 | all four | 19 | 46 | no |
| 51261033164 | `p4-5` @ 0 | all four | 11 | 43 | no |

- In the second run the channel stood undug and `oldTunnel` held the line `locked` for the raid of day 290, which again came down the old stair. The line opened once, at day 292, for a dwarf at thirst 98 with the raid four levels up: nobody died of it.
- In the third run the stair was channelled on day 245 and walled by day 250. The raid of day 290's sapper dug a new tunnel from the same ramp into the gate's stair (4 dead).
- In the `p4-5` run (T-1306's seed; the sweep base `a0143060` had 12 deaths and 42 living) there are no need deaths, and T-1306's case does not come back.

Tests: `test/unit/t1306-shut-in-thirst.test.ts` (locked with a captain at the foot and at two levels up, let in with it higher), `test/unit/t893-old-tunnel-shaft.test.ts` (the three-tile tunnel's stair is a top, let and channelled; open until its top is walled); each fails without its fix.

Gates: ci.yml 51270629010 green on `b2485127e` (e2e: 64 passed); `sweep: batched` (script and probe only).
