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
| T-827 | [Siege breakers P6: pacing, the preview row and the final measure](work/T-827-siege-breakers-pacing.md) | [Siege Breakers](../reports/designs/2026-11-28-siege-breakers.html) | T-825 | open |
| T-857 | [The path cache hands one mover's route to another](work/T-857-path-cache-ignores-the-mover.md) | [T-854](archive/tasks/T-854-diagonal-past-locked-doors.md) | — | open |
| T-858 | [A walker steps diagonally past a raised drawbridge or a closed floodgate](work/T-858-diagonal-past-other-blocking-buildings.md) | [T-854](archive/tasks/T-854-diagonal-past-locked-doors.md) | — | open |
| T-865 | [The player can set a squad to `hold`](work/T-865-squad-hold-command.md) | [T-845](archive/tasks/T-845-breach-one-at-a-time.md) | — | open |
| T-866 | [A raider gets a level in every skill, not only the combat skills](work/T-866-hostile-skills-combat-only.md) | [T-863](archive/tasks/T-863-beast-skills-in-look.md) | — | open |
| T-860 | [A cavern's monsters in a sealed pocket are never announced when the pocket is opened](work/T-860-sealed-pocket-monsters-unheard.md) | [T-849](archive/tasks/T-849-proximity-wake.md) | — | open |
| T-867 | [Calibrate the paired sweep against placebos](work/T-867-placebo-calibration.md) | [T-849](archive/tasks/T-849-proximity-wake.md) | — | open |
| T-868 | [A haul into a container still walks to where the container lay after it moved](work/T-868-haul-follows-moved-container.md) | [T-864](archive/tasks/T-864-haul-unreachable-anchor.md) | — | open |
| T-869 | [Soldiers' equipped weapon and shield lie on the floor (`equip.item-on-floor`)](work/T-869-equipped-items-on-floor.md) | [T-826](archive/tasks/T-826-siege-breakers-powder-crew.md) | — | open |
| T-870 | [The Gloam powder crew packs against a raised drawbridge](work/T-870-powder-bridge-face.md) | [T-826](archive/tasks/T-826-siege-breakers-powder-crew.md) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
