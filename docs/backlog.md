# Backlog

Every open item, and nothing else. A row is added when an item is accepted and deleted in the commit that closes it; git is the history. How to pick up, work and close an item is in [`process/agent-workflow.md`](process/agent-workflow.md).

- **Id.** New items take the next free `T-1nn`. The older ids below (`U-`, `F-`, `C-`, `B-`) keep theirs until they close; nothing new gets one.
- **Source.** The audit, report or plan that produced the item. An item without a source is not accepted.
- **Needs.** Items that must be closed first. "—" means it can start now.
- **Status.** `open`, `in progress (who or which branch)`, or `blocked (why)`.

**Who has what (2026-10-11).** The cloud agent ([`../agents/cloud-agent.md`](../agents/cloud-agent.md)) stopped on 2026-10-11 after closing T-111, T-196, T-144, T-197, T-198, T-199 and T-212; its log is [`../reports/cloud-agent-log.md`](../reports/cloud-agent-log.md). Everything open is the local orchestrator's again.

| Id | Title | Source | Needs | Status |
|---|---|---|---|---|
| T-924 | [homestead_year sends its work orders unchecked](work/T-924-homestead-orders-unchecked.md) | [T-915](archive/tasks/T-915-waiting-haul-holds-slot.md) | — | open |
| T-1051 | [The frames after a turn, a level change or a light step within 8 ms, with margin for a hauled item](work/T-1051-iso-new-view-frames.md) | [T-968](archive/tasks/T-968-iso-frame-budget.md) | — | open |
| T-1089 | [A dwarf of `three-years-p4-1` starves shut in at (19, 40, 31) in Year 3](work/T-1089-p4-1-dwarf-shut-in-south.md) | [T-1076](archive/tasks/T-1076-stills-run-dry-year-three.md) | — | open |
| T-1090 | [The graphical map's frame at 4× on the reference fortress](work/T-1090-iso-frame-at-4x.md) | [T-1051](work/T-1051-iso-new-view-frames.md) | — | open |
| T-1093 | [The legend's kills of note keep only the doer's name](work/T-1093-legend-kill-doer-kind.md) | [T-1078](archive/tasks/T-1078-gui-legend-plain-text.md) | — | open |
| T-1094 | [The drying rack's rows draw their `[x]` box as a key cap in graphics mode](work/T-1094-gui-rack-row-switches.md) | [T-1092](archive/tasks/T-1092-gui-levers-to-switches.md) | — | open |
| T-1095 | [The stockpile materials checklist shows the raw key "ui.stockpile.class.ward"](work/T-1095-stockpile-ward-class-name.md) | [T-1092](archive/tasks/T-1092-gui-levers-to-switches.md) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
