# T-1531 — By night, haulers still walk to a waking keeper: a job kept over a sleep, and a keeper that has stepped out

**Closed:** 2026-12-23, in d510abf82, e5ce2c39a.

**Source:** play-test 34, 2026-12-23 · **Size:** S · **Needs:** — · **Status:** done · **Severity:** moderate

T-1504 stopped most of this. Two ways are left, and together they killed Jorunn.

## What was seen

Amberhollow (play-test 33's `amber-sp10-snorri`), peril 2, Spring 10, by night. The keeper wakes at (35,77,z27); items of the dead lie beside it at (35,78).

1. **A job kept over a sleep is taken up again with no second look.** Jorunn claimed haul 101 by day (tick 11168) and went to bed with it at 11351. She rose at 11751, at night, and set out for the barrow at once. The job itself remembered the keeper (`threatHits` 7, `threatHostile`) and the keeper stood awake one tile from the item. The keeper met her on the way.
2. **The item counts as safe while the keeper is out chasing.** Driven off at tick 11917, she claimed another haul, 110, at 11924, for an item in the same barrow, and at 11990 a third, 93, whose item lay at (35,78). The keeper was one or two levels up at that moment, chasing her, so nothing on the barrow's level was "beside" it. She ran past it into its barrow, and Hrolf followed at 12194 on haul 101. She was struck down and bled to death by the next morning.

## Why

`src/systems/jobs/board.ts`. `threatHolds` is asked at the interrupt and at a retry, not when a worker comes back to a job it holds (`awayBack`). `threatOf` measures from where the hostile stands now and asks for the same level, and a keeper goes home when it is done.

## What to do

1. When a worker comes back to a held job that remembers a hostile, ask `threatHolds`, and block it `threatened` if it does.
2. For a hostile with a home (a keeper's barrow, a restless dead's `rose`), test the tiles round the home as well as round where it stands. The barrow's truce by day stays.
3. A worker that has just been driven off by a hostile takes no job that starts within its reach until it has forgotten it, on whatever level the hostile stands.
4. Spec: [11](../../02-systems/11-jobs-and-labor.md) § Assignment step 1 and § Job steps, interruptions. Tests beside T-1504's.

`board.ts` was another branch's on the day this was found, so nothing was changed here.

## Decision

Built as written, with these choices.

- Point 1 holds for a claim too: a job that remembers a hostile which threatens it now is blocked when a worker would take it.
- Point 2: the home counts at all times, and the keeper's own words (`mayMind`: quiet, reach) and the truce still decide.
- Point 3: a civilian keeps the hostile it fled in mind for `FLED_AVOID_TICKS` (200) and passes over jobs by where that hostile stands now, or by its home. Levels are not counted as tiles: a raider at the head of the stair would have stopped all work in the hall under it.

## Measured

Paired sweep 51525471754 (2a89699ef) against 51495459721 (0938d57b), 80 seed-shifts: pass, no measurable effect. Pooled deaths 115 to 114.25 (-0.75 ± 12.79), living 1190.5 to 1218.25 (+27.75 ± 40.73). The comparison also holds T-1532, T-1533 and what play-test 34's branch had already changed in the simulation since the base.

Deaths over the four shifts, base to change: peril 0, 1 to 1; peril 2, 140 to 129 (killed 48 to 36, bled out 90 to 91, infection 2 to 2); peril 4, 308 to 322 (killed 145 to 147, bled out 162 to 172, infection 0 to 3, starvation 1 to 0). The fall in deaths expected at peril 4 is not there: +3.5 ± 12.84 a sweep.
