# T-897 — An ambush springs in the halls and kills thirty in Year 6

**Closed:** 2026-12-06, in 377920e7.

**Source:** [T-889's work file](T-889-year-six-food-at-seventy.md), the change's six-year probe of `three-years-p4-4` at peril 4 (run 47424565674 at `25b2b00d`) · **Size:** M · **Needs:** — · **Status:** open

## Why

With the seed kept below (T-889) `three-years-p4-4` no longer starves, but on its new timeline an ambush of ten sprang on day 566 on four soldiers on duty outdoors at the gate, and then in the halls: 27 civilians were killed or bled out on days 566 to 568 on the hall level beside the stair's foot (one to seven tiles east of the gate's column, six levels down), and three soldiers at the gate and on the stair, most of them by the ambush's captain. The fortress fell from 33 to 11, and the raid of day 600 killed the rest by day 630 with food and drink in stock. T-596 has the squad hunt an ambush that has sprung indoors; here it took three days and most of the fortress.

## What to do

- Trace day 566 on that timeline (the probe's `T873_WINDOW=565-569` with `T873_ALL=1`, `T827_TRACE=1`): how the ambush reached the halls past the gate and the second line, where the squad was, and why the hunt did not end it.
- Decide whether it is the script's answer (the look before the all-clear, the second line, the hunt indoors) or a rule, and fix it.

## Note from T-896

T-896 traced `three-years-p4-4` at peril 4 on master `3fbed622` (run 47486745938, the six-year probe with `T896_WOUNDS`; no snapshot window). The timeline has moved since `25b2b00d`: day 566 is now a raid of 24 and an ambush of 10 at the gate together, 25 dead, most killed outdoors on the gatehouse's west side where the squad met the raid at the gatehouse stair and the ambush joined it, a few bled out in the shaft; the fortress dies in Year 6 all the same (60 dead: day 566, the siege of day 601, the raid of day 629). No ambush reached the halls past the second line, so this file's question (how an ambush got past the gate and the line) has no case on master. T-896 tried locking the line outright whenever a hostile stood in front of it and dropped it (it shut eighteen civilians of `p4-3` in the shaft with an ambush that had hidden there). What stays open here: a raid with an ambush beside it at the gate, met by the squad at the gatehouse stair (trace day 566 with `T873_WINDOW=565-567`, `T873_ALL=1`, `T890_HOSTILES=1`: who stood outside the gate and why).

## What the trace found

The six-year probe at peril 4, breakers on, on master `2e141b81` (T-894, T-895, T-896 merged; `t897-base`): `p4-4` run 47591477296 (with `T873_WINDOW=564-568`, `T873_ALL=1`, `T890_HOSTILES=1`), `p4-1` 47591479565, `p4-3` 47591481713, `p4-5` 47591483846. Deaths / living at each year's end:

| Case | Y1 | Y2 | Y3 | Y4 | Y5 | Y6 | Dead |
|---|---|---|---|---|---|---|---|
| `three-years-p4-1` | 0 / 14 | 7 / 35 | 17 / 43 | 29 / 56 | 7 / 67 | 2 / 79 | 62 |
| `three-years-p4-3` | 2 / 13 | 2 / 27 | 7 / 27 | 5 / 31 | 16 / 28 | 12 / 27 | 44 |
| `three-years-p4-4` | 0 / 17 | 4 / 30 | 17 / 35 | 11 / 42 | 10 / 50 | 8 / 54 | 50 |
| `three-years-p4-5` | 3 / 9 | 4 / 14 | 10 / 26 | 34 / 0 | 0 / 0 | 0 / 0 | 51 |

What kills in Years 4 to 6:

- **`p4-4` no longer dies.** Day 566 (the raid and the ambush together) is not on this timeline: the window 564–568 holds no fight, and the fortress ends Year 6 with 54. Its Years 4 to 6 lose 29, in small days: ambushes on dwarves outdoors, stood down from (days 453, 490, 535, 572, 625: 2 to 4 each), an ambush on day 400 under a siege's alert (5), sieges and raids (1 or 2 each).
- **`p4-5` dies in Year 4 to a siege sapper's tunnel** into the halls (days 398 to 402, 34 dead): T-893's area, not touched here.
- **`p4-1`, days 410 and 411: 28 dead**, the largest that is the script's (below).
- **`p4-3`**: ambushes that spring on the dwarves at work outdoors in the calm, stood down from (day 557, 7; day 595, 7), and an ambush with bandits on day 479 (9). T-575's answer working as written; nothing new.

**`p4-1`, day 410** (trace run 47597196193, `T873_WINDOW=409-411`, `T873_EVERY=30`, `T873_ALL=1`, `T890_HOSTILES=1`). A siege of 40 came on day 403; its ram broke the gate's north door (iron) on day 405, and the door stood `planned` through the alert. With the gate open on that side, an ambush of ten that came during the siege walked in hidden, down the shaft, and waited at the stair's foot (an archer on the foot itself, two warriors at (0,0,−4), the rest on the surface beside the gate). The siege left on day 410 (looted) and the look before the all-clear began at t491420: the line opened for the watchmen, and as they came up the shaft the ambush sprang on them (t491460, `out: []`, answered "in the halls"). `endLook(found)` set the line open and then, with the gate, back to `lock_on_alert`, whose grace starts at the command (T-892): it locks only once no fortress dwarf has stood outside it for 20 ticks. After eight days shut in, 17 to 23 dwarves were at critical thirst (the snapshots' `critT`), and the drink they went for lay outdoors (`drink:out` 31, falling to 16, while the 40 units behind the line went untouched); one after another they went up through the line, each keeping it open for the next. It stood open 500 ticks (to t491960) and 20 dwarves were on the surface when it locked, shut out with the ambush for a day; with the ambush gone outdoors the answer became "stood down". 6 died on day 410 and 22 on day 411, most on the surface (−14,−8 and −5,6) and in the shaft, many bled out.

## Decisions made in the work

- **The biggest killer is the script's: the line reopened on a fresh grace after the look found an ambush** (script, testing-strategy.md § The long scenarios). T-896 meant the reopened line for "whoever stands in front of it, the watchmen and the squad at the gatehouse stair"; on its grace it stood open for whoever went out, too. Now, when the look finds something, the script lists the fortress dwarves then in front of the line (above the hall level, or at the stair's foot); the line stands `open` while any of them lives and is still in front, up to `FOUND_LET_IN_TICKS` (120, two posts' holds), and is then locked outright; set back to `lock_on_alert` afterwards it keeps that lock to the all-clear (T-892). With nobody in front (every post a war dog's, or the find at the look's start) it is locked at once. The gate's doors lock on the alert as before (`setGateDoors` no longer sets the line in that case). A player who sees an ambush spring at the foot of the stair lets in the watchmen running down and bolts the inner doors.
- **Not a rule bug.** The door's grace (14, 19 § Hearth alert retreat) did what it says; the script chose it. Whether a sheltering dwarf at critical thirst should walk past the well and the drink inside its shelter to the drink outdoors (10 § Behavior selection step 2, § Eating and drinking) is a rule question of its own, and why the 40 units behind the line went undrunk is not traced here: filed, below.
- **The hunt in front of the line.** With the line locked, a squad behind it no longer goes out into the shaft to hunt an ambush there (T-596 still hunts an ambush that is behind the line); the ambush in front waits at a locked door. Accepted: it was the open line that let the thirsty out.
- **The broken north door.** The ram's broken door stood `planned` for the five days of the siege's alert, so the hidden ambush walked into the shaft. Rebuilding a gate door under the alert would send a builder out to the siege; not changed. With the line now locked after a find, an ambush in the shaft meets a shut door.
- **`p4-4`'s raid with an ambush beside it (the T-896 note)** has no case on today's master; nothing is changed for it. **`p4-5`'s tunnel** is T-893's.
- **No new fun feature.**

## Measurements

At `0b726db4` (the change) against `t897-base` at `2e141b81` (master). The base sweep is run 47571272757, a sweep of the same commit `2e141b81` already played for `t898-base`; every seed-shift plays the same timeline at the same commit, so it was used in place of a second one.

- **Paired sweep**: change 47602361052 against base 47571272757: **pass**. Deaths 129.75 → 122.5, **−7.25** (± 7, −1.04 noises); living 1068.25 → 1086.75, **+18.5** (± 17.41, +1.06 noises); deaths rose in 5 seed-shifts and fell in 3 (+0.71 noises); 10 of 80 timelines moved, 8 of them at peril 4 (peril 4: deaths 76.5 → 69.25, living 196.75 → 215.25), 2 at peril 2 with no figure changed. Largest movers: `p4-1` shift 50 −18 deaths (+64 living: it lived to Year 3 instead of dying out), `p4-6` shift 100 −17, `p4-4` shift 150 −10; `p4-1` shift 0 +6, shift 100 +5, shift 150 +3. Nothing at 1.5 noises. The sweep verdict passes (pooled living 1086.75, deaths 122.5, no bound exceeded).
- **Six-year probe, peril 4, breakers on** (deaths / living at each year's end; base runs above, change runs `p4-1` 47602370420, `p4-4` 47602372635, `p4-3` 47602374703, `p4-5` 47602376540):

  | Case | Y1 | Y2 | Y3 | Y4 | Y5 | Y6 | Dead |
  |---|---|---|---|---|---|---|---|
  | `three-years-p4-1`, base | 0 / 14 | 7 / 35 | 17 / 43 | 29 / 56 | 7 / 67 | 2 / 79 | 62 |
  | `three-years-p4-1`, change | 1 / 13 | 11 / 24 | 5 / 42 | 11 / 60 | 11 / 73 | 4 / 77 | 43 |
  | `three-years-p4-4`, base | 0 / 17 | 4 / 30 | 17 / 35 | 11 / 42 | 10 / 50 | 8 / 54 | 50 |
  | `three-years-p4-4`, change | 0 / 17 | 4 / 30 | 17 / 35 | 10 / 43 | 11 / 50 | 7 / 55 | 49 |
  | `three-years-p4-3`, base | 2 / 13 | 2 / 27 | 7 / 27 | 5 / 31 | 16 / 28 | 12 / 27 | 44 |
  | `three-years-p4-3`, change | 2 / 13 | 2 / 27 | 7 / 27 | 5 / 31 | 16 / 28 | 12 / 27 | 44 |
  | `three-years-p4-5`, base | 3 / 9 | 4 / 14 | 10 / 26 | 34 / 0 | 0 / 0 | 0 / 0 | 51 |
  | `three-years-p4-5`, change | 3 / 9 | 2 / 10 | 4 / 28 | 36 / 0 | 0 / 0 | 0 / 0 | 45 |

  `p4-1` loses 43 over six years against 62, with no day of more than 6 dead after Year 1 (its day-410 fight is gone; its timeline parts in Year 1). `p4-4` parts on day 400 (the ambush under the siege's alert) and loses one fewer. `p4-5` still dies in Year 4 to a siege's sapper tunnel (day 380 on the change's timeline, 34 dead: T-893).
- **Defence**, 8 seeds (run 47602363337, its `defence-verdict` job): pass, 7.13 of 8 raids turned back and 6.63 of 8 with a soldier who killed (mean over the cadences).
- **Instrument** (run 47602365533): pass, pooled median 13, worst 8.5, sum of the living 151.25, wildlife-free 9.13; no bound exceeded.
- **CI** (run 47602367715 at `0b726db4`): pass, e2e 47 passed.
- **Local**: typecheck, lint, strings:check, content:check, interface:check, docs:check; `t653-look-before-all-clear` (two new T-897 cases, which fail without the change: the line stays open on its grace with a dwarf in front of it, and is not locked at once with nobody in front) and the script's door, alert and line tests (t363, t461, t518, t519, t575, t601, t835, t844, t855, t884, t889, t890, t891, t892, t822, t823), t176, world-hash-script: 26 files, 105 tests passed.

## Follow-ups

- [T-905 — A sheltering dwarf at critical thirst walks past the well inside to the drink outside](../../work/T-905-critical-thirst-walks-past-the-well.md).
