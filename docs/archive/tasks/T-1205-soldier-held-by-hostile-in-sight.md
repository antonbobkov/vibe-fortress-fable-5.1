# T-1205 — A soldier stands two days at its post past its hold marks while a siege's archers stay in sight

**Closed:** 2026-12-14, in c99c3e65.

**Source:** [T-1178](T-1178-shelter-holds-hunger-thirst.md)'s first sweep (run 49163876447, `e0a6ba1e`, against the base 49162967338): `three-years-p2-3` at shift 0 · **Size:** S · **Needs:** the paired sweep (rule change) · **Status:** open

## Why

`dwarf.frozen-2d (duty/On duty)` from tick 340800: Ottar Grimmantle stood at 19,14,32 from tick 338364 with thirst 72, rest 88.3 and hunger 66.7, past the hold marks of thirst (67.5) and rest (75), through a siege that held the alert from tick 337220 to 341880 (day 282 to 285); gloam archers killed three dwarves at 19,11..13,32 meanwhile. 10 § Behavior selection step 5 holds a soldier at its post while a hostile is in sight whatever its marks and its watch (T-1176: "a soldier in a fight is not relieved"), so only a critical need moves it: rest 90, thirst and hunger 85. Archers that keep in sight and out of reach make that a fight with no end for two days. The change of T-1178 does not touch soldiers on duty; it moved the timeline, and the base's `p2-3`@0 had no such siege.

## What to do

Decide whether a hostile in sight holds a soldier's wants only to their hold marks (as an order does), past which it serves them from a target outside the hostile's reach, or whether a soldier under fire that long is right and the invariant should pass over a soldier with a hostile in sight. Include a unit test with a soldier at a station under an archer in sight and out of reach through a three-day alert, watched by the invariant.

## Decision

2026-12-14, by the builder under the owner's standing "decide without asking" (the orchestrator's lean): **a hostile the soldier cannot come at holds it only as an order does.** A soldier is *engaged* when a hostile in sight is one it can come at, by 16 § Threat detection's test with the soldier as the one coming (`hostileReaches`: its walker label at the hostile's tile or beside it, or a launcher or channel in hand with a clear line of fire). Engaged, nothing changes: duty holds its wants until critical and its watch is not relieved (T-1176's "a soldier in a fight is not relieved"), and it is not relieved either while it holds a combat target it can come at. A hostile in sight that it cannot come at (archers across a gap, on a wall) holds its wants to their hold marks and, under an order, for one watch, as the order does; past a mark or relieved, the soldier serves its wants and takes its turn only from a target outside the reach of every hostile in sight (no tile within `PERCEPTION_RADIUS` and two levels of one that the hostile can come at, by the same test), and with none it stays. The other choice, the invariant passing over a soldier with a hostile in sight, would hide a soldier at thirst 72 and rest 88 for two days with a well out of the archers' reach; a soldier that can strike or walk to its enemy is not taken from the fight, so real fights are untouched. Not changed: step 3's fighting patient still stays on duty while any hostile is in sight.

## Progress (branch t1205-soldier)

- Rule: 10 § Behavior selection step 5 (engaged, a hostile out of reach holds as an order does, targets outside its reach), 16 § Squads (the want sentence), `creature-brains.md` (select, duty).
- Code: `src/systems/dwarves/brain.ts` (`hostilesInSight`, `canComeAt`, `inReachOf`, `select`'s duty branch).
- Test `test/unit/dwarves/t1205-hostile-out-of-reach.test.ts` (5): the rested Endurance 90 soldier through a three-day hearth alert under an archer on an island across a trench, watched by the invariant (relieved each watch, drinks from ale out of the archer's reach, never from the ale in it, no finding); past the mark (thirst 72) it leaves within the hour's look; below the mark within its watch it stays; with only ale in the archer's reach it stays; a reachable gloam warrior in sight still holds a want past its mark. The first two fail on the base.
- Found: 16 holds a soldier where it first sees a hostile it cannot reach (perception re-takes it every `TARGET_LOSE_TICKS`), off its post: filed as `T-1212-soldier-takes-unreachable-target.md`.
- Sweep 49301689779 (`7b012ba2`) paired with master `98329ea2`'s 49286419312 (`a7580a1e`, this branch's base, differs from it only in render and app code, so its base runs were reused): verdict `pass`, 3 of 80 timelines moved and none in deaths or living: deaths 139.75 → 139.75, living 1282.25 → 1282.25 (0 noises), rose 0 / fell 0; no extinction moved. Invariant findings: none on either side (no `dwarf.frozen-2d`). The rule acts rarely: Ottar's case did not recur on the base either.
- defence_seeds 49301695443 against 98329ea2's 49286429187: both `pass` and identical: raids turned back 6.88 of 8, a soldier killed 7.25, dwarves killed by raids 1.63, dwarf deaths a seed 3.16.
