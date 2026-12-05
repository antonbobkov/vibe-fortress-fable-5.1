# T-892 — The second line is unlocked with a raid at the stair's foot

**Closed:** 2026-12-04, in 49818c1a.

**Source:** the peril-4 death trace of master `2292de52` (branch `t-p4-death-trace`, the six-year probe with `T890_ECHO`; runs 47409998521 and 47415331232) · **Size:** S · **Needs:** — · **Status:** open

## Why

`three-years-p4-5` at peril 4, breakers on, lost its whole fortress in Year 4: 19 living, all 19 dead on days 351 to 353 (16 bled out, 3 killed), every one on the hall level or the level under it. A three-year-script gap; the door rule it meets is noted below.

- Day 346 a siege's sapper broke into the soil at (7, −6, −1). T-884's rule locked the second line outright (`locked`), the siege loitered at the stair's foot (0, 0, −6) for five days, and on day 348 its breaker broke the gate's north door. Day 350 a raid of 19 arrived and came down the open shaft to the stair's foot too, and an ambush of 8 joined them there.
- Day 351, tick 420620: the siege left the map (looted). With no tunnel's party on the map, `keepInnerLine` set the line from `locked` back to `lock_on_alert`, with the raid and the ambush (31 Gloam) standing at the stair's foot, against the doors. 14 starts a door's grace again on `SetDoorMode`, and a door does not lock with a creature in its doorway: by tick 420740 the parties stood on the west door's tile (−1, 0, −6), the other three doors locked at 421060 (400 ticks, the full grace), and the west door never did. Every dwarf of the halls died in the next two days.
- The rule is `shut = … (tunnelInFront(w, state, true) || oldTunnel)`: the line is locked outright only for a tunnel. `hostileInFront` exists (T-884) and was true the whole time.

A smaller case on `three-years-p4-1` (run 47415336171): on day 399 the line, locked when a sapper's tunnel was heard close, went back to `lock_on_alert` at tick 478020 when the sapper's dig ended, with the raid of 24 in the gatehouse; it stood unlocked to 478500.

## What to do

- In `keepInnerLine`, once the line is locked outright, keep it `locked` while any hostile stands in front of it (`hostileInFront`) or a raid, siege or ambush that came down to it is on the map, and set it back to `lock_on_alert` only when the alert is calm or the parties are gone. A player who has locked the inner doors on a siege does not unlock them with another raid at them.
- Note in the work whether 14's restart of the grace on `SetDoorMode` from `locked` to `lock_on_alert` under a standing `hearth` alert is the rule meant (19 § Hearth alert retreat says the grace starts when the `AlertChanged` to `hearth` is handled; a door already shut by the player has no grace left to wait). If it is not, that is a rule fix with its own test; decide it here.
- Re-run the six-year probe `three-years-p4-5:4:1` and a paired sweep.

## What the trace found

- **`three-years-p4-5`, day 351**: as the Why says. The line was `locked` with its four doors shut; the script set it to `lock_on_alert` when the siege left, 14's `SetDoorMode` started each door's grace again at that tick (`alertAt` the command's tick, and a civilian outside the line holds it to `ALERT_LOCK_GRACE_TICKS`), the line stood open, and the parties at the stair's foot stepped into the west door's way before its grace ran out.
- **`three-years-p4-1`, day 399** (run 47419628238, master `2292de52`'s timeline with the gatehouse dumped at ticks 477620 … 478060). A raid of 24 with a picklock, a sapper and a powder crew. Its sapper's tunnel was heard close at 477777 coming into the second level under the farm (1,−4,−3), and the line was locked outright at 477800 (T-884) with the squad let in behind it. Between the dumps at 477900 and 477960 the gatehouse's west wall (−1,0,0), its corner wall (−1,1,0) and the four paved tiles (−2,0), (−2,1), (−2,2), (−1,2) went down: a 3×3 blast centred on (−2,1,0), where the raid's porter, with its keg, had stood since 477920. The porter's keg was set off where it stood (18 § the powder crew: a fire that reaches the porter, or a fire hit on it; the probe echoes neither `FireHit` nor `Blasted`, which is why no breach event was seen), and the surface joined the halls' walker region in the 477960 dump. At 477960 the sapper's dig was over, so no tunnel's party was in front of the line and the script set it back to `lock_on_alert`: the grace started again, and the line stood open from 477960 to 478360–478400 (the west door last, a Gloam in its way). The raid came in by the blown wall onto the gatehouse stair (the hexer stood on it at 477980); the squad, back up the stair to its raid post, fought there, and the medics, the wounded and the civilians with critical thirst went up the shaft through the open line to them. This run, which stops at the end of day 399, records 16 dead that day (the trace counts 17 for the raid): 12 on the surface (8 of them on the gatehouse stair and the blown wall's tiles) and 4 below (3 in the shaft and at the stair's foot, 1 in the east hall).
- **No rule did other than it says** but 14's grace on `SetDoorMode`. The porter's keg opening the gatehouse is a rule working as written and a kept fun feature ("The fire bolt in the porter", [fun-features.md](../../fun-features.md)); the line going back to lock on the alert with the raid at it is this task's gap, in both games.

## Decisions made in the work

- **Day 399 is this task's gap.** What killed the fortress's people was the line standing open after it had been locked outright, with the raid in front of it; the blast only brought the raid into the gatehouse sooner. It is fixed here, with p4-5's day 351, and nothing is filed for it.
- **14's restart of the grace on `SetDoorMode` from `locked` to `lock_on_alert` under a `hearth` alert is not the rule meant; it is a rule fix.** 19 says the grace starts when the `AlertChanged` to `hearth` is handled, and raising `hearth` again starts it only for doors still open: the grace is for the dwarves outside a door that stood open, and a door the player had shut has nobody coming through it. Such a door now keeps its lock as the alert's (it holds to `calm`, as an alert lock does), and one whose lock still waits on a creature in its doorway takes the alert's lock as soon as the doorway is clear. A door set to `lock_on_alert` from `open` or `no_pets` under the alert starts its grace at the command, as before (the script's let-in, T-835 and T-884, relies on it). Written into 19 § Hearth alert retreat; tested in `test/unit/buildings/t892-locked-to-alert-keeps-lock.test.ts`.
- **The script does not change its door modes.** With the rule, the line set back to `lock_on_alert` from `locked` under the alert is as shut as `locked` to the all-clear, whatever stands in front of it, so the work file's script rule (keep `locked` while a hostile is in front or a party that came down is on the map) adds nothing; the let-in still opens the line, and its grace after a let-in is unchanged. `keepInnerLine`'s comment says so.
- **No new fun feature**: the porter's keg opening the gate is already in the list.

## Measurements

At `49818c1a` (the change) against `t892-base` at `4be6f6c4`.

- **Six-year probe, peril 4, breakers on** (deaths / living at each year's end; trace figures from master `2292de52`):

  | Case | Run | Y1 | Y2 | Y3 | Y4 | Y5 | Y6 |
  |---|---|---|---|---|---|---|---|
  | `three-years-p4-5`, trace | 47409998521 | 1 / 11 | 14 / 10 | 2 / 19 | 19 / 0 | 0 / 0 | 0 / 0 |
  | `three-years-p4-5`, change | 47429892292 | 1 / 11 | 14 / 10 | 2 / 19 | 9 / 34 | 21 / 13 | 13 / 0 |
  | `three-years-p4-1`, trace | 47415336171 | 0 / 14 | 7 / 38 | 7 / 55 | 27 / 58 | 8 / 68 | 3 / 78 |
  | `three-years-p4-1`, change | 47429896775 | 0 / 14 | 7 / 38 | 9 / 53 | 8 / 75 | 2 / 79 | 4 / 79 |

  `p4-5` lives through Year 4 (34 living, against none): the line stays shut when the siege leaves on day 351. It dies in Years 5 and 6: an ambush on day 509 (5 dead), 10 bled out in the halls and below on days 516 and 517 under a raid's alert, and smaller days to 643 (filed, below). `p4-1` loses 30 dwarves over six years against 52, 79 living at the end against 78; its day-399 raid is gone from the deaths.
- **Paired sweep**: change 47429887792 against base 47429855813: **trace**. Deaths 170.25 → 173.75, **+3.5** (± 1.84, +1.9 noises); living 1063.75 → 1059, **−4.75** (± 2.6, −1.83 noises); deaths rose in 7 seed-shifts and fell in 2 (+1.67 noises); 10 of 80 timelines moved, all at peril 4. The sweep verdict passes (pooled deaths 173.75, living 1059, no bound exceeded). In both sweeps the seed jobs `(p4-2, 0)` (a chest with no tile beside it a dwarf reaches, `container.no-work-tile`) and `(p4-4, 50)` fail master's own T-176 invariants.
- **The movers, traced by seed** (the sweep jobs' logs, base against change): `p4-1` shift 50 (+3), `p4-3` shift 150 (+4) and `p4-3` shift 50 (+4) part at the same place: after a raid whose sapper had the line locked outright, the change keeps the line shut to the all-clear where the base's line went open on its restarted grace and let dwarves out to the food and drink in front of it. At the script's look before the all-clear (T-653) the line and the gate open, the dwarves held in with critical hunger and thirst go up together (10 on the surface when `p4-1`'s day-263 ambush sprang, against 5 in the base; 0 out at the look's start against 6), and an ambush that springs then catches more of them: `p4-1` days 263 and 264 (17 → 21 dead), `p4-3` shift 150 days 253 to 255 (7 → 12). Every mover is an ambush at the all-clear, which kills in the base too. Adopted: the change turns two Year-4 wipe-outs of the six-year probe into living fortresses for about 3.5 deaths in the three-year sweep, and the ambush at the look is a script gap of its own (filed, below).
- **Defence**, 8 seeds (run 47429901725, its `defence-verdict` job): pass, 6.88 of 8 raids turned back and 6.75 of 8 with a soldier who killed (mean over the cadences).
- **Instrument** (run 47429906067): pass, pooled median 13, worst 8.5, sum of the living 151.25, wildlife-free 9.13; no bound exceeded.
- **CI** (run 47429910900 at `49818c1a`): pass, e2e 47 passed.
- **Local**: typecheck, lint, strings:check, content:check, interface:check, docs:check; `test/unit/buildings/` (with the new test, which fails without the fix: two of its three cases), the door, alert and second-line unit tests (t518, t519, t653, t884, t363, t745, t769, t770, t780, u05, t753, t777, t822, t823), docs-links-check, world-hash-script, t176-seed-hashes: 39 files, 182 tests passed.

## Follow-ups

- [T-NEW — Shut-in dwarves go out together at the look into an ambush](../../work/T-896-ambush-at-the-look.md).
