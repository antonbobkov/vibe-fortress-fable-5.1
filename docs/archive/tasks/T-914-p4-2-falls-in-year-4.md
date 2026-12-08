# T-914 — `three-years-p4-2` falls to a Year 4 siege on master `44102889`

**Closed:** 2026-12-07, in b276fef1.

**Source:** [T-912's work file](T-912-mason-job-open-for-months.md), the six-year probe of master `44102889` (run 47725661329) · **Size:** M · **Needs:** — · **Status:** open

## Why

T-902 measured `three-years-p4-2` at peril 4 with the breakers on (`af1d7cb4`, run 47651809636): 10 deaths and 39 living at Year 4's end, 20 living at Year 6's end. On master `44102889` the same probe gives:

| Y1 | Y2 | Y3 | Y4 | Y5 | Y6 |
|---|---|---|---|---|---|
| 0 / 17 | 3 / 21 | 4 / 31 | 50 / 2 | 2 / 0 | 0 / 0 |

Year 4 has one siege of 38, with picklocks, rams, sappers, powder and a rockgnaw named. Its 50 deaths are 26 `bled_out` and 24 `killed`. T-912's trace (run 47725578098) shows:
- the fortress under a `hearth` alert on day 419;
- the builder fleeing and then a patient on day 420;
- about 40 memorial slabs ordered on days 441 to 443.

T-912's change (run 47750739818) falls the same way.

Between those two commits master took T-903, T-906, T-905 and T-902. T-906 noted its ambush deaths in the halls rising, from timelines moving. The defence verdict moved too: 7.13 of 8 on `af1d7cb4` (run 47651804105, T-902's base) and 7.00 on T-902's change (run 47691430583), against 6.75 on master `44102889` (run 47725658403, T-912's base).

## What to do

- Trace the Year 4 siege on master (`T890_ECHO=1`, `T873_WINDOW` round days 415 to 445): how it got in, where the dead fell, and the alert and doors meanwhile.
- Find which merge moved the seed into it (the probe at each merge since `af1d7cb4`). Decide whether it is a fault, or a timeline that met a siege it cannot hold.

## Cause

The siege of day 419 on master `90c3d15c` (trace run 47805461710; at `5412ee49`, run 47805494794, dumps on days 376 and 418) came in by a sapper's tunnel into the cave farm, walked down the gate's stair to a coal drift four levels down, along the drift, and down the gallery's stairwell into the halls behind the locked second line. The drift had come beside the stairwell between days 376 and 418: the coal drifts off the gate's stair lie in front of the line, the gallery's stairwell (T-835) goes up from the halls behind it, and `mine` checked neither. The first dwarf died on the drift's level (`25,13,28`), the rest in the halls (z 26): 43 on days 419 to 421. It is a fault of the script, not a siege the fortress cannot hold: with the drift kept off, the same siege of 37 kills 6.

The probe at each merge since `af1d7cb4` (T827 six-year probe, `three-years-p4-2` at peril 4, breakers on; deaths by year, living at Year 6's end):

| Commit | Run | Y1 | Y2 | Y3 | Y4 | Y5 | Y6 | Living Y6 |
|---|---|---|---|---|---|---|---|---|
| `af1d7cb4` | 47651809636 (T-902) | | | | 10 deaths, 39 living | | | 20 |
| `5667304e` (T-903) | 47799701262 | 2 | 4 | 13 | 10 (siege 28) | 15 | 4 | 20 |
| `8643bbcb` (T-906) | 47799704974 | 1 | 0 | 5 | 9 (siege 40) | 80 (siege 40) | 0 | 0 |
| `5412ee49` (T-905) | 47799710363 | 0 | 3 | 4 | 50 (siege 38) | 2 | 0 | 0 |
| `90c3d15c` (base) | 47805461710 | 0 | 3 | 4 | 49 (siege 37) | 1 | 0 | 0 |

T-906 moved the timeline first (its fall is in Year 5, not traced); T-905 brought it to the Year 4 siege that master has held since. Each is a timeline that the drift beside the stairwell let a siege through, not a fault of those merges.

## Decisions

- `mine` skips a face of the gate's band whose drift (or the face itself) would come beside the gallery's stairwell, dug or planned, or beside a walkable tile of another walker region on its level (`joinsBehindTheLine` in `three_years_economy.ts`). The stairwell is told by its column, because with the line's doors unlocked the halls and the shaft are one walker region.
- The gallery's stairwell is not planned beside rock already designated to dig (`stairFits` in `three_years_army.ts`).
- Script only; no rule changed. testing-strategy.md describes the drift rule.

## The defence drift

`defence_seeds` per row (seed × cadence) against `af1d7cb4` (run 47651804105, 57 of 64 rows turned back, 7.13):

| Commit | Run | Turned back | Raids moved | Gained / lost | Living a seed | Dwarf deaths a seed |
|---|---|---|---|---|---|---|
| T-902's change `d76b9ab5` | 47691430583 | 56 (7.00) | 1 | 0 / 1 | 28.09 | 4.31 |
| `5412ee49` (T-903, T-906, T-905) | 47799971133 (rows) | 55 (6.88) | 22 | 3 / 5 | 27.75 | 3.70 |
| `44102889` (T-902 merged) | 47725658403 | 54 (6.75) | 23 | 3 / 6 | 28.20 | 3.53 |
| `90c3d15c` (T-914's base) | 47825971145 | 54 (6.75) | 23 | 3 / 6 | 28.06 | 3.59 |

The drift is timelines moving: the merges before T-902 re-rolled 22 of the 64 raids, three rows turning back that had not and five the other way; T-902 took one more row (`defence-year-4` at cadence 35, also on its own change). Living and deaths did not move. No fault; the set rule is 5.

## Measurements

Change `6a84d5f6` against base `90c3d15c`:

- **p4-2 six-year probe** (run 47821966008): 0 / 3 / 4 / 6 / 8 / 7 deaths by year, living 17 / 21 / 31 / 44 / 54 / 65; Year 4's siege of 37 kills 6, Year 6's of 40 kills 7. Base (run 47805461710): 0 / 3 / 4 / 49 / 1 / 0, living 1 at Year 4's end and none from Year 5.
- **Paired sweep** (base 47822012281, change 47822032609): 13 of 80 moved, deaths -0.75 (-0.41 noises), living +0.5 (+0.23 noises), 4 up / 3 down (+0.38 noises): pass. Pooled 117.75 deaths, 1108 living to 117 and 1108.5. Largest mover `three-years-p4-5` at shift 50, 12 to 6 deaths.
- **defence_seeds**: 6.75 of 8 on both (base 47825971145, change 47825993091), soldier kills 5.63; no row moved.
- **Instrument** (run 47852445372): pass; pooled median 13, worst 9, second-worst 10.13, living 152.13, wildlife-free 9.13.
- **CI** (run 47821977610): green, 5,537 unit tests, e2e 47 passed.
- **Unit test** `test/unit/t914-drift-beside-gallery-stair.test.ts` fails without the drift check (`30,6,28 beside the stairwell`).
