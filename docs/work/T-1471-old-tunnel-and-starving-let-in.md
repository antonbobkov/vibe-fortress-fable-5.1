# T-1471 — The fortress script's line opens for the starving with a captain at the stair's foot

**Source:** the 2026-12-22 features check (t-features-1222-check): `three-years-p4-3` at shift 150 died out on day 293 in the master sweep (run 51228222323; 10 deaths and 40 living in the base 51190283923); traced with `test/perf/t_features_1222_ladder_trace.test.ts` on branch t-features-1222-trace (run 51237150279) · **Severity:** major (sweep extinction) · **Size:** S–M · **Needs:** none · **Status:** open

## Why

Not the ladders. The raid of day 243 had a sapper, whose tunnel broke through at (34,17,32), into the gatehouse shaft beside the stair (a ladder went up too, but the second line was already locked, and two died). The tunnel was still open 47 days later. The raid of day 290 walked in by it: its captain came out at (34,17,32) at tick 347053 and stood at the stair's foot (33,18,27) by 347093, the rest of the raid behind it on the stair. The second line was locked. Then from tick 348423 it opened and locked again, back and forth (`open` for 20 to 120 ticks, then `lock_on_alert`), a dozen times in the next day, and the raid came through it each time: 48 dead on days 291 and 292, the fortress gone.

The opening is most likely T-1306's rule in `shutBetween` (the trace did not log the script's reason; with a hostile at the stair's foot, `hostileInFront` stops every other let-in): a dwarf in front of the line at a critical thirst or hunger is let in "even with a hostile in front of the line". It was made for an archer in the shaft that the squad could not hurt. With a captain and a raid at the doors, each opening lets them into the halls. The old tunnel is the other half: `keepTunnelsWalled` walls up a tunnel once the Gloam are gone, but this one was not walled, and `oldTunnel` counts only a walled tunnel that is not sealed, so nothing kept the line locked for it.

## What to do

In `test/scenarios/three_years_fortress.ts`: (0) confirm the reason with the journal's `three_years_let_in` and thirst notes; (1) `starvingInFront` lets in nobody while a hostile stands on the stair's foot or beside one of the line's doors (a player does not open a door with a captain at it); (2) find out why the day-243 tunnel was not walled (`keepTunnelsWalled`; the journal's `three_years_tunnel*` notes on that seed), and count an unwalled old tunnel into the shaft as `oldTunnel` does a walled one. Judge each with a paired sweep: T-1306's case (`three-years-p4-5` at shift 0, day 237) must not come back.

## Decision

2026-12-22, t-features-1222-check: not done in the check. The rule is T-1306's, older than the batch, and changing who is let in moves many timelines; it wants its own paired sweep and trace. Left open as above.
