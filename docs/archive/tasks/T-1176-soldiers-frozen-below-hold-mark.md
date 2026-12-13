# T-1176 — Soldiers stand two days at their post with every want below its hold mark

**Closed:** 2026-12-13, in 66ce0f4e.

**Source:** T-1155/T-1156's base sweep of master `2383d9c1` for T-1155/T-1156 (measure run 49077639692, 2026-12-13): 3 of 80 seed jobs failed their T-176 invariants (the verdict passed) · **Size:** M · **Needs:** the paired sweep (rule change) · **Status:** open

## Why

`dwarf.frozen-2d (duty/On duty)` on `three-years-p2-4` at shifts 50 and 150 (Halla Wolfpick from tick 305866, Wilrun Thunderaxe from 295083, both at 16,10,27) and `three-years-p4-1` at shift 100 (Runa Stormcloak at 29,10,26 from 358599): each stood at its station under an alert for two days with rest 72.8–74.5, thirst 48–62 and hunger 30–57, every want below its hold mark (T-1151's `HOLD_MARK_SHARE`: rest 75, hunger and thirst 67.5), so the order held them all. T-1151's sweep (run 49040316984) had all 80 green; the merges since moved the timelines, and the cases are of the same kind.

The arithmetic says the hold mark cannot close this. Since T-1128 a soldier of Endurance 73 tires 1.54 an hour awake, so one who comes to its post rested reaches the rest mark of 75 after 48.7 hours, just past the invariant's two days. At Endurance 88 and above (1.24 an hour or less), rest reaches even its want threshold of 60 only after two days, and thirst (0.8 an hour) reaches 50 after 62 hours: such a soldier stands two days with no want at all, and no hold rule is involved. So a station kept through a long alert is "frozen" by the invariant's definition, whatever the hold mark is set to.

The T-1155/T-1156 branch's sweep (run 49080672004, paired with the base above) kept two of these (`p2-4` at 150, `p4-1` at 100, the same findings), lost `p2-4` at 50 with its moved timeline, and found a sheltering civilian of the same kind: `three-years-p4-3` at shift 100, Brida Boardelve `retreat/Retreating` at 27,6,27 from tick 191914 with hunger 80.6, thirst 68 and rest 73.5. A shelter holds a want-level hunger and thirst until critical when nothing inside it serves them (10 § Behavior selection step 2; T-1151 gave the shelter a hold mark for rest only), and at T-1128's rates that is two days.

## Decision

2026-12-13, by the orchestrator under the owner's standing "decide without asking": **give a watch a length** (a rule change, paired sweep). The frozen-dwarf invariant stays as it is: a soldier on a station is still a dwarf whose wants must move. A guard is relieved after a set watch to eat, drink and sleep, even below its hold marks, then returns; the civilian sheltering case (`p4-3`) is checked under the same sweep and filed again if it remains.

## What to do

Decide one of the following, then sweep it:

- **A watch has a length.** An order holds a soldier at its post at most `WATCH_HOURS` (say 24) at a stretch: past it the soldier serves its highest want, or, with none, steps away for a turn (a meal, a drink, a seat in the hall) and comes back. This needs a saved per-dwarf "on watch since" tick. It is a rule change of 10 § Behavior selection step 5 and 16 § Squads.
- **The invariant knows a watch.** `dwarf.frozen-2d` passes over a soldier on duty under an alert whose squad has a station order, as it does over sleep and patients. The task that sets this file up says the invariant stays unchanged, so this one needs the owner's word.

Whichever is chosen, include a unit test with a rested soldier of Endurance 90 at a station through a three-day hearth alert, watched by the invariant.

## Progress (branch t-sim-watch)

- Rule (10 § Behavior selection step 5, 16 § Squads, `creature-brains.md`): an alert's order holds a soldier at its post for one watch of `WATCH_HOURS` (24) at most. Relieved, it serves its wants below their hold marks (all of them, the highest first); with none over its want it takes one turn: a drink or a meal (whichever need is nearer its want), else a sit in the hearth hall; then a new watch begins. Leaving the post for a need within the watch also begins a new watch on return. A soldier with a hostile in sight or a combat target is not relieved until the fight is over (the hourly look sends it then); a soldier shut in at its post (T-1155) finds nothing on its turn and begins a new watch where it stands. Saved in the brain: `watchSince`, `watchLeft`. The frozen-dwarf invariant, T-1128's rates and T-1151's hold mark are unchanged.
- Test `test/unit/dwarves/t1176-watch-length.test.ts` (5 tests): the rested soldier of Endurance 90 through a three-day hearth alert, watched by the invariant (relieved for a drink after 24 hours, for sleep after the second watch, no finding).
- The sheltering civilian (`p4-3`@100) does not fall out of the watch: filed as docs/work/T-1178-shelter-holds-hunger-thirst.md.
- Paired sweep 49104175147 (`eeef51db`, with T-1175) against master `58776a17`'s 49101534596: verdict `pass`, deaths +6 (+0.47 noises, floor), living +45.25 (+1.25 noises), rose 21 / fell 23 (-0.3 noises); pooled 20 / 7 / 0.25 / 1303 living / 140 deaths against 1257.75 / 134. 52 of 80 timelines moved, none at peril 0. Largest movers: `p4-4`@0 +29 deaths, `p4-1`@50 +18, `p4-3`@100 +12, against `p2-5`@150 -16, `p2-2`@100 -11, `p4-3`@50 -10, `p4-5`@50 -9 (and 0 to 33 living); nothing reached 1.5 noises, so none was traced.
- Seed jobs: all 80 pass their invariants on the branch. The base had 3 failures, all `dwarf.frozen-2d`: `p2-4`@150 (Wilrun Thunderaxe) and `p4-1`@100 (Runa Stormcloak) on duty, and `p4-3`@100 (Brida Boardelve) sheltering; on the branch the first two are gone with the watch, and `p4-3`@100's timeline moved and shows no such finding (the rule behind Brida's case is filed, above).
- defence_seeds 49104181714 against the base's 49101536590: both `pass`; raids turned back 6.88 against 6.63 of 8, a soldier killed 7.00 against 6.88, dwarves killed by raids 0.5 against 0.88, dwarf deaths a seed 2.14 against 2.34.
