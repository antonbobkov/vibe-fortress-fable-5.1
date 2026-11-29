# T-842 — The army against the raid it draws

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

- [ ] The arena, its variants and its figures in a report under `reports/audits/`.
- [ ] Any tuning, with its arena and paired sweep figures.
