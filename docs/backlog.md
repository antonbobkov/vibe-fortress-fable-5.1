# Backlog

Every open item, and nothing else. A row is added when an item is accepted and deleted in the commit that closes it; git is the history. How to pick up, work and close an item is in [`process/agent-workflow.md`](process/agent-workflow.md).

- **Id.** New items take the next free `T-1nn`. The older ids below (`U-`, `F-`, `C-`, `B-`) keep theirs until they close; nothing new gets one.
- **Source.** The audit, report or plan that produced the item. An item without a source is not accepted.
- **Needs.** Items that must be closed first. "—" means it can start now.
- **Status.** `open`, `in progress (who or which branch)`, or `blocked (why)`.

**Who has what (2026-10-11).** The cloud agent ([`../agents/cloud-agent.md`](../agents/cloud-agent.md)) stopped on 2026-10-11 after closing T-111, T-196, T-144, T-197, T-198, T-199 and T-212; its log is [`../reports/cloud-agent-log.md`](../reports/cloud-agent-log.md). Everything open is the local orchestrator's again.

| Id | Title | Source | Needs | Status |
|---|---|---|---|---|
| T-1051 | [The frames after a turn, a level change or a light step within 8 ms, with margin for a hauled item](work/T-1051-iso-new-view-frames.md) | [T-968](archive/tasks/T-968-iso-frame-budget.md) | — | open |
| T-1090 | [The graphical map's frame at 4× on the reference fortress](work/T-1090-iso-frame-at-4x.md) | [T-1051](work/T-1051-iso-new-view-frames.md) | — | open |
| T-1115 | [Measure the graphical frame at zoom 1 over a big fortress](work/T-1115-gfx-frame-at-zoom-1.md) | [src](../reports/audits/2026-12-10-graphics-playtest-4.md) | — | open |
| T-1127 | [A nicer look for stairs on the graphical map](work/T-1127-iso-stairs-look.md) | owner | — | open |
| T-1129 | [Dwarves stand idle while they craft, build, chop, farm, eat and wade](work/T-1129-gfx-work-and-sit-poses.md) | [src](../reports/audits/2026-12-12-graphics-playtest-6.md) | — | open |
| T-1130 | [Clicking the map's right side opens a panel over what was clicked](work/T-1130-gfx-panel-hides-clicked-thing.md) | [src](../reports/audits/2026-12-12-graphics-playtest-6.md) | — | open |
| T-1131 | [Tooltip boxes keep the glyph look in graphics mode](work/T-1131-gui-tooltip-box-text-look.md) | [src](../reports/audits/2026-12-12-graphics-playtest-6.md) | — | open |
| T-1132 | [Help and the Jobs panel still show keys as raw "[d]" in graphics mode](work/T-1132-gui-raw-keys-help-and-jobs.md) | [src](../reports/audits/2026-12-12-graphics-playtest-6.md) | — | open |
| T-1133 | [Help › Legend: a wrapped row overprints the next, and flowers are a glyph](work/T-1133-gui-help-legend-overlap.md) | [src](../reports/audits/2026-12-12-graphics-playtest-6.md) | — | open |
| T-1134 | [The workshop panel says "Orders (5)" and shows 3, with nothing for the rest](work/T-1134-gui-workshop-orders-more-line.md) | [src](../reports/audits/2026-12-12-graphics-playtest-6.md) | — | open |
| T-1135 | [Zooming with the pointer on the minimap or the camera bar jumps the view](work/T-1135-gfx-zoom-over-overlay-widgets.md) | [src](../reports/audits/2026-12-12-graphics-playtest-6.md) | — | open |
| T-1140 | [A dwarf walking to bed counts as asleep in a fight](work/T-1140-asleep-on-the-way-to-bed.md) | [src](archive/tasks/T-1138-dig-swing-animation.md) | — | open |
| T-1141 | [Work poses for the jobs that swing no pick or axe](work/T-1141-work-poses-other-jobs.md) | [src](archive/tasks/T-1138-dig-swing-animation.md) | — | open |
| T-1142 | [The T-672 abandon test fails now and then on a loaded runner](work/T-1142-abandon-test-flake.md) | [src](archive/tasks/T-1138-dig-swing-animation.md) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
