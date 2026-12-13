# T-1175 — The scripted player posts its soldiers in the gatehouse with nothing to drink

**Source:** [T-1155](../archive/tasks/T-1155-critical-thirst-at-post.md)'s trace of `three-years-p2-1` at shift 50 (measure run 49075604219, master `3f31337a`) · **Size:** S · **Needs:** — · **Status:** open

## Why

Under a raid alert the three-year player stations its melee squads on the gatehouse stair (`gatehouseStairsTile` in `test/scenarios/three_years_fortress.ts`, the `post` of the alert answer). The alert then locks the gate above and the inner doors below, so the soldiers stand shut in with no drink or food for as long as the alert lasts: Lida Hearthgate stood twenty hours at a critical thirst there in a four-day hearth alert, until the Gloam broke the gate. T-518 already keeps a siege's squad below the line for this reason ("a squad in the gatehouse ... has no drink and no way back"); a long raid alert is the same. The rules are right (10 § Eating and drinking, 19 § Hearth alert retreat): it is the player's posting.

## What to do

Script only (sweep batched): keep a barrel of drink and some meals in the gatehouse, on a small stockpile there, or bring the squad below the line once a raid alert has lasted a day with no raider at the gate. Probe `three-years-p2-1` at shift 50 before and after.
