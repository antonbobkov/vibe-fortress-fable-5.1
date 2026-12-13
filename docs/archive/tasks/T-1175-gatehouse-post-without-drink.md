# T-1175 — The scripted player posts its soldiers in the gatehouse with nothing to drink

**Closed:** 2026-12-13, in 66ce0f4e.

**Source:** [T-1155](T-1155-critical-thirst-at-post.md)'s trace of `three-years-p2-1` at shift 50 (measure run 49075604219, master `3f31337a`) · **Size:** S · **Needs:** — · **Status:** open

## Why

Under a raid alert the three-year player stations its melee squads on the gatehouse stair (`gatehouseStairsTile` in `test/scenarios/three_years_fortress.ts`, the `post` of the alert answer). The alert then locks the gate above and the inner doors below, so the soldiers stand shut in with no drink or food for as long as the alert lasts: Lida Hearthgate stood twenty hours at a critical thirst there in a four-day hearth alert, until the Gloam broke the gate. T-518 already keeps a siege's squad below the line for this reason ("a squad in the gatehouse ... has no drink and no way back"); a long raid alert is the same. The rules are right (10 § Eating and drinking, 19 § Hearth alert retreat): it is the player's posting.

## What to do

Script only (sweep batched): keep a barrel of drink and some meals in the gatehouse, on a small stockpile there, or bring the squad below the line once a raid alert has lasted a day with no raider at the gate. Probe `three-years-p2-1` at shift 50 before and after.

## Progress (branch t-sim-watch)

- Script (`test/scenarios/three_years_fortress.ts`): once a raid's party (or an ambush met at the gate) has stood on the map `RAID_POST_TICKS` (a day, from its `arrivedTick`, so a warning's lead does not count), with the second line built and no hostile in front of it, the melee squads are posted below the line for the rest of that alert, as a siege's are (T-518), and `shutBetween` opens the line for them (journal `three_years_squad_below`). Not a sally, a muster, a fight in the field, or a heard tunnel in front of the line. Without a line the stair's foot is open to the halls and nothing changes.
- Test `test/unit/t1175-raid-post-below.test.ts` (fails without the change).
- Swept with T-1176 on the same branch (paired sweep 49104175147 against 49101534596: `pass`, see T-1176). `p2-1`@50's seed jobs are the probe: on the base the raid alert of day 247 (295220 to 299920) ended its look with 3 dwarves at a critical thirst; on the branch the raid came at 296401, the squad was brought below at 297620 (`three_years_squad_below`, as on days 127 and 172), and the look found none at a critical thirst. defence_seeds unchanged in outcome (49104181714: `pass`).
