# T-842 — The army against the raid it draws

**Closed:** 2026-11-29, in b2f7fd61, 560e7518, a0b9b1b8, 58847c12.

**Source:** the owner's question and decision of 2026-11-29 ("Generally I would expect stronger attacks/raids as fortress is more wealthy. But then would it also have a much stronger army? Should strong army be able to repel large raids easier?" — then "yes, do the suggested checks"); the T-822 and T-839 ram arenas · **Size:** M (arenas, then tuning if the army loses) · **Needs:** — · **Status:** open

## Why

Wealth draws raids, and the army protects: a rich fortress that arms itself should hold, and one that grows rich without arming should suffer. Raids already grow with renown (party sizes, and T-802's stepped peril); raider gear stays at the region's peril. Nothing yet shows that a fortress which invests in its army can beat the raid its wealth draws. The one measurement points the other way: in T-822's and T-839's ram arena, two Skilled marksdwarves in iron behind fortifications lost 38 to 43 of 48 to a siege of 13.

## What to do

1. Build an arena (the combat-pace style, 24 trials per variant, like `test/perf/t822_ram_arena.test.ts`) that sets a fortress of a given wealth against the raid and the siege its renown draws at peril 2 and peril 4 (18 § Renown, § Schedule peril; `threat-schedules.md`), with armies of increasing investment:
   - none (the locked doors only);
   - one squad of three with iron spears, untrained (the sweep's script today);
   - 15 to 20% of the dwarves as soldiers, iron then steel, at the skill a fortress of that age reaches with training (16 § Training; measure the training time it takes);
   - the same with marksdwarves on fortifications covering the gate.
2. Record losses, raids repelled, and attackers killed, per variant. The target: a fortress putting 15 to 20% of its dwarves into steel-armed, trained squads repels the raid or siege of its tier with few losses, and an unarmed fortress of the same wealth is hurt.
3. If the invested army still loses, find why and tune the soldier side, recording each change: training speed, armour or weapon values by metal (`weapons-and-armor.md`), ranged accuracy and cover from fortifications (16, 19), morale. Do not weaken the raids to get there: the owner wants strong raids that a strong army can answer.
4. Hand the army that is enough to T-835, whose script grows its military with wealth.

Tuning moves the sweep and the defence check: measure as T-819 says, and report the figures. A rule that makes soldiers stronger is adopted on the arena's evidence even if the sweep moves, since the sweep's script will change under T-835.

## Done

- [x] The arena, its variants and its figures in a report under `reports/audits/` ([army against the raid](../../../reports/audits/2026-11-29-t842-army-against-the-raid.md)).
- [x] Any tuning, with its arena and paired sweep figures.

## Decisions made in the work

- **One fortress, two perils.** The fortress has 80 dwarves and 88,000 marks: renown 60, the step at which a peril-2 fortress first reads peril 3's rows (T-802's fortress stepped on day 557, with 80 living). At peril 2 it meets a raid of 22 and a siege of 42 in Year 5. At peril 4, at the same wealth, it meets a raid of 26 and a siege of 53 in Year 3. Both are built by the threats system's own `calculatePartyComposition` and `calculateGearTier`, hexers and the ram included, and arrive all at once at the north edge.
- **The army.** 15% is twelve soldiers in two squads of six; 20% is the twelve and four marksdwarves. "Trained" is Proficient (10): T-606 measured about 84 days of drill to it (median 53), so a Year-2 squad is Proficient to Adept by Year 5. Rows at Talented and Adept show what more drill buys. Steel is helm, mail shirt and greaves with axe and shield; the sweep's squad is three Novices with iron spears and mail shirts.
- **What the arena holds still.** Needs are held at zero; there is no medic, and the dead are counted a day after the party is gone, with those who died after it broke counted apart. Ten civilians stand for the rest of the fortress; ten iron bars outside the gate are the stock a raid takes.
- **Two posts and two gatehouses.**
  - Posts: the melee squads meet the party at the gatehouse mouth (`mouth`), or wait behind the locked gate (`gate`).
  - Gatehouses: the slits stand in the corridor's side walls (`slits`), or back across a ditch (`gallery`).
  - The first run showed that the post and the gatehouse decide a siege more than skill does, so the report measures both.
- **"Repelled" means the party broke** on its morale or its losses before its loiter time was out (18 § Morale), whether or not it carried loot away. A siege broken by marksdwarves at the slits still leaves with the bars and the spent bolts outside the gate, so its end reads `looted`. Loot is counted apart.
- **The tuning: cover behind a fortification, at a quarter.**
  - The rule: a missile shot in through a fortification at a creature beside it, by a shooter not beside it, hits at `FORTIFICATION_COVER_PERCENT` (25) of its chance (16 § Ranged resolution, Cover; 19 § Fortifications and ranged defense).
  - Why: the traces showed marksdwarves at the slits shot down by the siege's archers at the open odds. 89 of 96 fell at peril 2 and 96 of 96 at peril 4.
  - Two creatures either side of one slit shoot as in the open. A fortification has no inside and outside, and the symmetric rule keeps a 1-wide kill corridor a place where traps, not shots, decide.
  - A quarter is the round figure at which the gallery's four marksdwarves break 23 of 24 peril-2 sieges.
  - It touches nothing in the open, so the raids are not weakened.
- **Not tuned: training speed.**
  - Twelve soldiers at Adept lose 0.2 a peril-2 raid and 2.75 a peril-4 raid in the field, against 0.7 and 4.0 at Proficient.
  - That is the age the arena already assumes, and skill does not change a siege: at Adept the squad behind the gate still dies whole at a peril-4 breach.
- **Not tuned: metal values.** At peril 4 both sides are in steel, so a change by metal helps the siege's steel as much as the dwarves'.
- **Not tuned: morale.** A siege's morale rises 5 for each dwarf it fells, more than a raider's death costs a party of 42. Lowering that weakens the raids, which the owner ruled out; the marksdwarves break sieges at half their number instead.
- **Not done here: the breach.** Soldiers walk into a broken gate's doorway one at a time (16's `pursue`) and die there. The owner declined door-holding (fun-features § Declined), so what a squad should do at a breach is [T-845-breach-one-at-a-time](../../work/T-845-breach-one-at-a-time.md).
- **The army that is enough, for T-835:**
  - **Raids:** twelve soldiers (15%) in steel, Proficient or better, meet raids in the field.
  - **Sieges:** sieges are met behind the locked gate by four marksdwarves (20% with the twelve) at a gatehouse whose slits no raider can stand beside, with the squad as the reserve.
  - **The figures:** at peril 2 this breaks every raid for 0.7 dead and 23 of 24 sieges for 1.6. At peril 4 it breaks every raid for 4 dead, and 19 of 24 sieges for 6.5. T-841's dropped-ram door is most of the rest at peril 4.
- **Fun:** the siege takes the spent bolts home (fun-features).
