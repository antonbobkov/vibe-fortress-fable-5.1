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
| T-1117 | [No large text on a laptop screen; browser zoom makes text smaller](work/T-1117-gfx-large-text-on-small-windows.md) | [src](../reports/audits/2026-12-10-graphics-playtest-5.md) | — | open |
| T-1118 | [Mouse only: half the panels, and the camera's turn, are out of reach](work/T-1118-gui-mouse-only-panels-out-of-reach.md) | [src](../reports/audits/2026-12-10-graphics-playtest-5.md) | — | open |
| T-1119 | [Colorblind palette: the minimap's grass reads as water](work/T-1119-gfx-colorblind-grass-reads-as-water.md) | [src](../reports/audits/2026-12-10-graphics-playtest-5.md) | — | open |
| T-1120 | [Resizing the window moves the graphical view off the fortress](work/T-1120-gfx-resize-moves-the-view.md) | [src](../reports/audits/2026-12-10-graphics-playtest-5.md) | — | open |
| T-1121 | [Follow the system's reduced-motion setting, from the first launch](work/T-1121-os-reduced-motion-and-first-intro.md) | [src](../reports/audits/2026-12-10-graphics-playtest-5.md) | — | open |
| T-1124 | [The spatial index's kind queries miss a creature after a move within its chunk](work/T-1124-spatial-kind-query-counterexample.md) | [src](archive/tasks/T-1123-graphics-default.md) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
