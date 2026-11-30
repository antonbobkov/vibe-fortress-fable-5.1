# T-835 — The three-year script's fortress is wiped by its first peril-3 siege

**Source:** T-802 ([report](../../reports/audits/2026-11-28-peril-grows-with-renown.md), § Six years) · **Size:** L (a trace, then the script grows its army with wealth, then the reference moves) · **Needs:** T-842 · **Status:** open

## Why

On `playtest-1126-p2` the three-year script's fortress does not survive a peril-3 siege:

- at peril 2 with T-802's rule, renown reaches 60 in Year 5, and the first siege (32 strong, with 6 trollkin and 2 hexers) comes in Year 6. The fortress goes from 80 to 0 living, with 80 dwarf deaths;
- at peril 3 on master (`f1c62fc4`), a siege of 24 and the raids around it wipe it out in Year 5, with 43 deaths, from 43 living.

On `three-years-p2-3` the same sieges cost 1 to 10 dwarves a year. The sweep plays three years and never meets these sieges at peril 2, so it does not see this.

## Owner's decision (2026-11-29)

"The scripted player should grow army with wealth (and benchmark targets should reflect that)." The owner expects raids to grow with wealth, and a fortress that invests in its army to repel them. So the answer here is not only a siege answer: the three-year script grows its military as the fortress grows, as a sensible player would (more squads, steel when it has it, training, archers on the gate's fortifications), scaled to its wealth or renown. Then the sweep's reference is set again from the new script's figures, by decision, so the benchmark measures a fortress that arms itself (balance.md § Three-year sweep; `SWEEP_REFERENCE`, the drift reference). Coordinate with T-842 (the army against the raid it draws), whose arena tells what army is enough.

**From T-823 (the picklock, adopted 2026-11-29 at a cost of −42.75 living, 2.02 noises, all at peril 4):** after a siege breaks the gate, the next raid's picklock opens the unguarded second line (`p4-4` shift 0: 32 dead on day 203). The script's answer belongs here: post a war dog (from spare dogs) behind the second line, which on one probe turned that 32-death siege into 5; a soldier or a candle at the second line also scares a picklock off (18 § Siege breakers). See [T-823](../archive/tasks/T-823-siege-breakers-picklock.md) and [T-844](T-844-stalled-gate-swap.md).

**From T-824 (the sapper, a cost of +22.25 deaths, 2.68 noises, and −28 living, 2.93 noises, all at peril 4):** every sweep tunnel is one tile of soil from the open ground beside the gate into the cave farm one level down (the farm is sited where the soil is), dug on the raid's first day, so the iron gate no longer holds a raid in year 3. The deaths come on the breakthrough day: dwarves still outdoors when the raid comes in, and where the squad falls, the halls (`p4-1` shift 0, 26 dead on days 278 to 280). The script's fuller answers belong here: line the soil at the gate's foot (the cave farm and the stair shaft's soil levels) with built walls, or site the cave farm in rock, once raids are named "with sappers" (18 § Siege breakers, diggers; 19 § Against a sapper); and an army grown with wealth to meet the raid at the second line. See [T-824](../archive/tasks/T-824-siege-breakers-sapper.md).

## What to do

1. Trace the Year-6 siege on `playtest-1126-p2` at peril 2 (the T-802 probe: `test/scenarios/t802-probe.test.ts` on the branch `t802-tmp-probe-rule`, `-f suite=scenario -f scenario=t802a`, with `T802_TRACE=1` for the step and siege lines). Find how the siege gets in: trollkin breaking the gate (14 § Doors, `DOOR_BREAK_TICKS`), hexers, a door left open, or the alert. Find what the script does in answer (16 § Alerts, the squad).
2. If the script lacks an answer a player would give (a second gate, a squad at the breach, traps on the approach), teach it one, as T-816 does for whims. If no reasonable answer exists, it is a balance finding for the owner: the trollkin formula, the siege row of peril 3, or T-802's step.
3. Re-measure the six-year probe at peril 2 and peril 3.

## Done

- [ ] The trace and its finding recorded here.
- [ ] The change, or the balance question put to the owner, with the six-year figures before and after.
