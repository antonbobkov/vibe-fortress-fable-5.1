# T-1215 — From day 140 the three-year fixture's dwarves stand idle a third of the day

**Closed:** 2026-12-15, in 7abdb559.

**Source:** [T-1213](T-1213-fixture-idle-share.md) (its probe figures) · **Size:** M · **Status:** open

## Why

T-1213 split the pacing probe's `other` bucket: on the three-year fixture it is all idle, and idle grows with the population. On `three-years-p0-3`, with T-1213's idle hands (the script gives idle masons the fortress's rough stone to smooth and engrave), idle is 2–10% of the day to day 140 and then 24–38% of it with 44–56 dwarves (runs 49460346580; `pt9-a` 49460343238: 24% in days 196–224). By then the stone within reach of the hearth is smoothed and engraved (no idle-hands tile waiting in 71% of the idle samples), and the board offers the idle no job they may take: the craftsdwarf's job is held for its assigned worker, and a few digs and fellings wait for the pick and axe holders (`MINERS_PER_PICK` = 6, unmeasured).

## What to do

Have the script grow the fortress for its population as a player does: dig new rooms or a new level when the idle hands run out of stone (more picks for the miners as the digs grow, `MINERS_PER_PICK` measured), and a second craftsdwarf's workshop with no assigned worker for stone crafts. Measure with the pacing probe (`PACE_FROM=8 PACE_DAYS=224` on `pt9-a` and `three-years-p0-3`) before and after: idle under 10% of the day after day 140. A script change, batched.

## Tests

A unit test of the new script rule, the probe's figures before and after, and the scenario runs.

## Decision (agent, 2026-12-14)

The fortress grows halls for its idle hands; no second craftsdwarf's workshop and no change to `MINERS_PER_PICK`. A script change, batched (no game rule changes). `growHalls` (`test/scenarios/three_years_economy.ts`), called from `keepIdleHandsBusy`: at a look with two or more idle masons that leaves fewer than `GROW_WHEN_LEFT` (24) rough stone floors unclaimed in the idle hands' reach, a block of rock `GROW_HALL_W` × `GROW_HALL_H` (8 × 6) nearest the hearth, on the hall level or one of the `BUSY_LEVELS` below it above the first cavern, over rock (no open tile below it) and off a corridor or an earlier hall the halls reach (`hallBlockSite`, now with a level and that check), is dug at `BUSY_PRIORITY` (7, spare work), one hall at a time (the next once it is dug, or `GROW_STALL_DAYS`, 28, after it was designated; a lost designation is asked for again), and once no block of that size is left a smaller one, `GROW_SMALL_W` × `GROW_SMALL_H` (4 × 3), in the rock between. The idle hands then smooth and engrave it. `raiseWaitingDigs` leaves a dig at `BUSY_PRIORITY` where it is: raised to a step ahead of routine work it would take the miners from the ore drifts. The halls are left unzoned, so the next may open off them.

- With the halls, idle is under 6% of the day in every 28 days from day 140 on both seeds, so the second craftsdwarf's workshop was not needed: it would add one worker at a time and more crafts (portable wealth, renown) where the fortress needed some ten more dwarves at work.
- `MINERS_PER_PICK` measured: one pick for three miners instead of six changed nothing the probe sees (work 53.2% against 53.3% on `three-years-p0-3`, 54.9% against 54.6% on `pt9-a`; idle and the halls' pace the same), so it stays 6 and its *unmeasured* mark is replaced by that measurement.

## Progress

- Pacing probe, days 8–224 (`PACE_FROM=8 PACE_DAYS=224`), before (T-1213's head, runs 49460346580 / 49460343238) and after (runs 49468285547 / 49468300630); `MINERS_PER_PICK` = 3 on top (scratch branch `t-fixture-grows-mpp3`, not for master: runs 49468314838 / 49468322727):

  | | `three-years-p0-3` before | after | picks ×2 | `pt9-a` before | after | picks ×2 |
  |---|---|---|---|---|---|---|
  | Work, days 8–224 | 34.8% | 53.3% | 53.2% | 48.2% | 54.6% | 54.9% |
  | Other (all idle) | 24.1% | 5.3% | 5.3% | 10.7% | 4.5% | 4.6% |
  | Work / idle, days 140–224 | 25.5 / 33.0% | 53.1 / 4.7% | 53.1 / 4.8% | 46.4 / 13.2% | 55.6 / 4.4% | 55.9 / 4.6% |
  | Idle by 28 days from day 140 | 24.4, 36.8, 37.7 | 3.4, 5.0, 5.8 | 3.6, 4.8, 5.9 | 4.0, 11.3, 24.2 | 4.0, 5.1, 4.2 | 4.3, 5.3, 4.1 |
  | Smooth + engrave, % of work | 9.6 + 13.0 | 16.1 + 25.2 | 16.7 + 25.8 | 6.1 + 8.1 | 8.7 + 12.8 | 8.9 + 12.8 |
  | Dig, % of work | 2.7 | 7.5 | 7.6 | 1.5 | 2.6 | 2.9 |
  | Idle samples with no idle-hands tile waiting | 71.3% | 32.8% | 31.3% | 70.6% | 50.9% | 51.8% |
  | Halls dug by day 224 | | 31 (from day 144) | 31 | | 8 (from day 182) | 9 |

  The idle that is left is mostly dwarves with no labor for the open jobs (the specialists, 45–54% of the idle samples) and children (14–20%).
- A first try on the hall level alone (runs 49466644739 / 49466652108) ran out of sites on `three-years-p0-3` after ten halls (day 169), and idle came back to 28–33% from day 168: hence the levels below.
- Year 3 (`PACE_FROM=224 PACE_DAYS=336` on `three-years-p0-3`, 68–80 dwarves): with the 8 × 6 halls alone (run 49473013079) the levels in reach had no such block left after day 274 (43 halls) and idle came back to 35.2% and 33.9% of the day in days 280–336; with the 4 × 3 halls after them (run 49475122888, some 50 more from day 277) 11.7% and 13.5%, and over days 224–336 work 46.6% against 36.4%, idle 8.2% against 20.0%. Days 8–224 are unchanged by them (the first small hall is dug on day 277).
- Seeds of the twenty-seed file at shift 0 on the change without the small halls (`a167fc6f`): `three-years-p0-1`, `p0-3`, `p4-2`, `p2-7`, `p4-5` pass (runs 49471686832, 49471662761, 49471701699); `three-years-p2-4` failed its invariants with a soldier frozen two days at a post on the surface, thirst 100, from day 230 (`dwarf.frozen-2d`, 10 § Eating and drinking: a soldier shut in at its post by the alert's locks stays there). T-1213's head without this change fails it the same, the same soldier from the same tick (run 49476963540; this branch with the small halls, 49476971308): the change leaves that timeline as it was to day 230. Filed as a follow-up ([T-NEW](../../work/T-1224-p2-4-soldier-frozen-at-surface-post.md)). three_years_main passes (49470489145, 18 minutes as before).
- Gates on the final head (master `56df1264` merged in): CI 49509344114 (e2e 64 passed), three_years_main 49509350028, seeds `three-years-p0-3` and `p2-7` 49509355788; before that merge, on `8fb71ca8`, seeds `p0-1`, `p0-3`, `p4-2`, `p2-7`, `p0-5`, `p4-5` (49479382111, 49479390174, 49479396705) and three_years_main 49479372268.
- Tests: `test/unit/t1215-fixture-grows.test.ts` (a hall nearest the hearth off the halls at `BUSY_PRIORITY` when the rough floors in reach run short, none while they last or with one idle, one at a time; a 4 × 3 hall once no 8 × 6 block is left; a dig at `BUSY_PRIORITY` is not raised).
