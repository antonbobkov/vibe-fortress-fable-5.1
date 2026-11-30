# Backlog

Every open item, and nothing else. A row is added when an item is accepted and deleted in the commit that closes it; git is the history. How to pick up, work and close an item is in [`process/agent-workflow.md`](process/agent-workflow.md).

- **Id.** New items take the next free `T-1nn`. The older ids below (`U-`, `F-`, `C-`, `B-`) keep theirs until they close; nothing new gets one.
- **Source.** The audit, report or plan that produced the item. An item without a source is not accepted.
- **Needs.** Items that must be closed first. "—" means it can start now.
- **Status.** `open`, `in progress (who or which branch)`, or `blocked (why)`.

**Who has what (2026-10-11).** The cloud agent ([`../agents/cloud-agent.md`](../agents/cloud-agent.md)) stopped on 2026-10-11 after closing T-111, T-196, T-144, T-197, T-198, T-199 and T-212; its log is [`../reports/cloud-agent-log.md`](../reports/cloud-agent-log.md). Everything open is the local orchestrator's again.

| Id | Title | Source | Needs | Status |
|---|---|---|---|---|
| T-766 | [Lonely counts once: confirm the sweep's deaths and adopt](work/T-766-lonely-counts-once.md) | [T-763](archive/tasks/T-763-busy-first-week-misery.md) | — | open |
| T-818 | [the peril-0 smelter's open steel jobs lose their iron bar to the forge](work/T-818-peril0-steel-race.md) | [T-817](archive/tasks/T-817-three-years-main-alloy-steel.md) | — | open |
| T-820 | [`year_one`'s "no dwarf dies" rests on one timeline](work/T-820-year-one-one-timeline.md) | [T-815](archive/tasks/T-815-balanced-spear-and-food.md) | — | open |
| T-824 | [Siege breakers P3: the breach framework and the sapper](work/T-824-siege-breakers-sapper.md) | [Siege Breakers](../reports/designs/2026-11-28-siege-breakers.html) | T-822 | open |
| T-825 | [Siege breakers P4: the rockgnaw and its driver](work/T-825-siege-breakers-rockgnaw.md) | [Siege Breakers](../reports/designs/2026-11-28-siege-breakers.html) | T-824 | open |
| T-826 | [Siege breakers P5: the Gloam powder crew](work/T-826-siege-breakers-powder-crew.md) | [Siege Breakers](../reports/designs/2026-11-28-siege-breakers.html) | T-825, T-829 | open |
| T-827 | [Siege breakers P6: pacing, the preview row and the final measure](work/T-827-siege-breakers-pacing.md) | [Siege Breakers](../reports/designs/2026-11-28-siege-breakers.html) | T-825 | open |
| T-832 | [Deep powder P4: the tomb, the drowned vault and the Hollow vault](work/T-832-vault-kinds.md) | [Deep Powder](../reports/designs/2026-11-28-deep-powder-and-vaults.html) | T-831 | open |
| T-834 | [Deep powder P6: the blast trap](work/T-834-blast-trap.md) | [Deep Powder](../reports/designs/2026-11-28-deep-powder-and-vaults.html) | T-830 | open |
| T-835 | [The three-year script's fortress is wiped by its first peril-3 siege](work/T-835-siege-wipes-the-script.md) | [T-802](archive/tasks/T-802-peril-grows-with-renown.md) | — | in progress (t835-script-army) |
| T-836 | [Renown from portable wealth, dwarves and trade](work/T-836-renown-swings-with-meals.md) | [T-802](archive/tasks/T-802-peril-grows-with-renown.md) | — | open |
| T-837 | [Show packed charges and their fuse on the map](work/T-837-charge-on-map.md) | [T-829](archive/tasks/T-829-powder-blast-core.md) | — | open |
| T-838 | [The minerals exporter never tags coal `fuel`](work/T-838-coal-fuel-tag.md) | [T-829](archive/tasks/T-829-powder-blast-core.md) | — | open |
| T-840 | [A fire hit sets off the powder its target carries](work/T-840-fire-hit-sets-off-carried-powder.md) | [T-830](archive/tasks/T-830-powder-hazards-second-uses.md) | — | open |
| T-841 | [A dropped ram should slow the door](work/T-841-dropped-ram-door.md) | [T-839](archive/tasks/T-839-shoot-the-ram.md) | — | open |
| T-843 | [A blocked job's retry searches from a stand tile no one can reach](work/T-843-retry-origin-cut-off.md) | [T-831](archive/tasks/T-831-sealed-vaults.md) | — | open |
| T-844 | [The three-year script's gate swap stalls on an unclaimed deconstruct job](work/T-844-stalled-gate-swap.md) | [T-823](archive/tasks/T-823-siege-breakers-picklock.md) | — | open |
| T-845 | [A squad behind a gate meets the breach one at a time](work/T-845-breach-one-at-a-time.md) | [T-842](archive/tasks/T-842-army-against-the-raid-it-draws.md) | — | open |
| T-846 | [The three-year script's "gate doors built" witness fails when breakers take the gate late in Year 3](work/T-846-gate-doors-witness.md) | [T-833](archive/tasks/T-833-burst-rune-blasting-oil.md) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
