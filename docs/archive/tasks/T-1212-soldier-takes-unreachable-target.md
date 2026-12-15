# T-1212 — A soldier on duty takes a hostile it cannot reach as its target again and again, and stands where it first saw it

**Closed:** 2026-12-14, in 951f0be0.

**Source:** [T-1205](T-1205-soldier-held-by-hostile-in-sight.md)'s unit test (`test/unit/dwarves/t1205-hostile-out-of-reach.test.ts`) · **Size:** S · **Needs:** the paired sweep (rule change) · **Status:** open

## Why

In T-1205's test a soldier stationed at (20, 20) walks back from a drink toward its post and stops at (14, 21), where a gloam archer on an island cut off by a trench comes within `PERCEPTION_RADIUS`: it takes the archer as its target there and stays, off its post, for as long as the archer lives. 16 § Squads' perception step (`src/systems/combat/squads.ts`) picks the nearest hostile in perception and line of sight with no test of whether the soldier can reach or strike it, and skips squad positioning while one is in perception; § Targeting drops a target that stays unreachable for `TARGET_LOSE_TICKS`, and the next tick's perception step takes it again. So a melee soldier under archers it cannot reach stands wherever it first saw them, not at its station, for a whole siege. T-1205 lets such a soldier leave for its wants past their hold marks and at its watch's end, but does not touch where 16 holds it between.

## What to do

Decide whether 16's perception step passes over a hostile the soldier cannot come at (16 § Threat detection's test with the soldier as the one coming, as 10 § Behavior selection step 5 now uses), so that the squad's positioning takes the soldier to its post, or whether a soldier should keep facing such a hostile. Include a unit test with a stationed melee soldier and an archer across a trench, both ways.

## Decision

2026-12-14, by the builder under the owner's standing "decide without asking": **a soldier takes as its target only a hostile it can come at, and one it cannot come at does not stop positioning.** 16 § Squads' perception step passes over a hostile in sight that the soldier can neither walk to (its walker label at the hostile's tile or beside it, § Threat detection's walk) nor strike from where it stands (a launcher or channel in hand, or a natural ranged attack, with the hostile within that weapon's range by § Targeting's distance and a clear line of fire). With no hostile it can come at, positioning runs: the soldier goes to its post, or on with its patrol or escort, and holds it, and takes the hostile up if it comes within reach. The other choice, a soldier that keeps facing such a hostile, left a melee soldier wherever it first saw archers across a trench, dropping and retaking them each `TARGET_LOSE_TICKS`, for a whole siege, with its station empty.

Details where the spec was silent:
- **Range counts for a launcher** (`soldierReaches` in `combat/threats.ts`), unlike § Threat detection's test for hostiles (where `THREAT_RADIUS` 8 lies inside every launcher's range): a slinger (range 8) under an archer twelve tiles off across a gap cannot shoot it, and would loop as the melee soldier did. 10 § Behavior selection step 5's *can come at* (T-1205's `engaged`) now uses the same test, so a soldier holds its wants until critical only for a fight its perception step would take up. The out-of-reach test for need targets (a hostile reaching a tile) keeps § Threat detection's test.
- **Ammunition does not count**: a launcher in hand counts with or without ammunition, as § Threat detection counts a hostile's. An empty launcher across a gap is rare (soldiers restock), and the check would need the items reader in the perception step.
- **A kill order's target is taken whether or not the soldier can come at it**: the player chose it, and § Squads walks a soldier toward a kill target anywhere on the map.
- **A held target is not dropped early**: a target that becomes unreachable is still dropped after `TARGET_LOSE_TICKS` (§ Targeting); only the retaking stops. A `hold` soldier, which never counts unreachable ticks, now never takes such a target at all.
- The perception step tests the distance before line of sight and reach, so each candidate farther than the nearest kept one costs nothing more (the same pick as before, in the same order).

## Progress (branch t-soldier-target, on t1205-soldier)

- Rule: 16 § Targeting (the soldiers' pick), § Squads (a new bullet), 10 § Behavior selection step 5 (*can come at* by 16 § Squads' test, range included), `combat-and-health.md` (squad duties), `creature-brains.md` (`engaged`).
- Code: `src/systems/combat/threats.ts` (`soldierReaches`, `walksTo` split out of `hostileReaches`), `src/systems/combat/squads.ts` (perception step), `src/systems/dwarves/brain.ts` (`canComeAt` uses `soldierReaches`).
- Test `test/unit/combat/soldier-unreachable-target.test.ts` (4): a melee soldier walking to its station past an archer on an island across a trench reaches its post and holds it, with no target, past four `TARGET_LOSE_TICKS`; with no trench it takes the archer where it first sees it and closes on it; a marksdwarf at its post takes and shoots the archer across the trench; a slinger ten tiles off (range 8) takes no target and holds its post. The first and the last fail on the base. T-1205's test comment updated (its soldier is now back at its post).
- Expectation changed: `test/unit/runecraft/t493-hexer-dread.test.ts` asserted that soldiers back from Dread held the hexer as their target while it was shut in a cell of fortifications (it casts through them; melee soldiers cannot come at it). Now they hold no target and stand at their posts until the cell is opened, then take it within 60 ticks and close on it, as before.
- CI 49383165025 (473a84d1): e2e 61 passed, unit shard 1 failed on that T-493 assertion only; fixed, CI again 49413457932.
- Sweep 49383149157 (`473a84d1`, the merge with master c4c55988) paired with 98329ea2's 49286419312 (master's sim since then is T-1161 pass 5's speed-ups, merged with world hashes unchanged, so its base runs were reused): verdict `pass`, 9 of 80 timelines moved: deaths 139.75 → 139.75 (0 noises), living 1282.25 → 1282.5 (+1 noise), rose 1 / fell 1; nothing at 1.5 noises. Invariant findings: none.
- defence_seeds 49383155934 against 98329ea2's 49286429187: both `pass` and identical: raids turned back 6.88 of 8, a soldier killed 7.25, dwarves killed by raids 1.63, dwarf deaths a seed 3.16. The rule acts rarely: defence_year's soldiers meet raiders they can walk to.
- Merged master 72a0cac0 (no sim change since c4c55988): local checks and render, ui and golden tests (2975) green; goldens unchanged. Done: the final commit closes it.
