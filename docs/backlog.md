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
| T-825 | [Siege breakers P4: the rockgnaw and its driver](work/T-825-siege-breakers-rockgnaw.md) | [Siege Breakers](../reports/designs/2026-11-28-siege-breakers.html) | T-824 | open |
| T-826 | [Siege breakers P5: the Gloam powder crew](work/T-826-siege-breakers-powder-crew.md) | [Siege Breakers](../reports/designs/2026-11-28-siege-breakers.html) | T-825, T-829 | open |
| T-827 | [Siege breakers P6: pacing, the preview row and the final measure](work/T-827-siege-breakers-pacing.md) | [Siege Breakers](../reports/designs/2026-11-28-siege-breakers.html) | T-825 | open |
| T-838 | [The minerals exporter never tags coal `fuel`](work/T-838-coal-fuel-tag.md) | [T-829](archive/tasks/T-829-powder-blast-core.md) | — | open |
| T-840 | [A fire hit sets off the powder its target carries](work/T-840-fire-hit-sets-off-carried-powder.md) | [T-830](archive/tasks/T-830-powder-hazards-second-uses.md) | — | open |
| T-843 | [A blocked job's retry searches from a stand tile no one can reach](work/T-843-retry-origin-cut-off.md) | [T-831](archive/tasks/T-831-sealed-vaults.md) | — | open |
| T-844 | [The three-year script's gate swap stalls on an unclaimed deconstruct job](work/T-844-stalled-gate-swap.md) | [T-823](archive/tasks/T-823-siege-breakers-picklock.md) | — | open |
| T-845 | [A squad behind a gate meets the breach one at a time](work/T-845-breach-one-at-a-time.md) | [T-842](archive/tasks/T-842-army-against-the-raid-it-draws.md) | — | open |
| T-846 | [The three-year script's "gate doors built" witness fails when breakers take the gate late in Year 3](work/T-846-gate-doors-witness.md) | [T-833](archive/tasks/T-833-burst-rune-blasting-oil.md) | — | open |
| T-848 | [A dwarf who likes a relic's kind is glad of it](work/T-848-dwarf-likes.md) | [T-832](archive/tasks/T-832-vault-kinds.md) | — | open |
| T-849 | [A cavern's sleepers wake unannounced when a dwarf comes within 12, through rock](work/T-849-proximity-wake.md) | [T-847](archive/tasks/T-847-sunken-halls-stalker.md) | — | open |
| T-850 | [The crowd at the gate: a party waits on one tile](work/T-850-crowd-at-the-gate.md) | [T-834](archive/tasks/T-834-blast-trap.md) | — | open |
| T-851 | [The burst rune draws `?` on the map](work/T-851-burst-rune-glyph.md) | [T-837](archive/tasks/T-837-charge-on-map.md) | — | open |
| T-853 | [Three look-panel slips met while taking screenshots](work/T-853-look-panel-nits.md) | screenshots of 2026-11-30 | — | open |
| T-854 | [A walker steps diagonally between two locked doors](work/T-854-diagonal-past-locked-doors.md) | [T-835](archive/tasks/T-835-siege-wipes-the-script.md) | — | open |
| T-855 | [The gate gallery's builders meet the ambushes, and two stuck jobs on `three-years-p2-3`](work/T-855-gallery-building-in-ambush-country.md) | [T-835](archive/tasks/T-835-siege-wipes-the-script.md) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
