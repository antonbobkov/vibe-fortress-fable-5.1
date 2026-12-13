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
| T-1115 | [Measure the graphical frame at zoom 1 over a big fortress](work/T-1115-gfx-frame-at-zoom-1.md) | [src](../reports/audits/2026-12-10-graphics-playtest-4.md) | — | open |
| T-1127 | [A nicer look for stairs on the graphical map](work/T-1127-iso-stairs-look.md) | owner | — | open |
| T-1148 | [At Interface size 1.5 the camera bar, gauge and minimap cover a quarter of the map](work/T-1148-gui-large-text-map-widgets.md) | [src](../reports/audits/2026-12-12-playtest-7.md) | — | open |
| T-1155 | [A soldier at its post goes twenty hours at a critical thirst](work/T-1155-critical-thirst-at-post.md) | [src](archive/tasks/T-1151-sweep-soldiers-frozen-on-duty.md) | — | open |
| T-1156 | [A training job holds its worker's wants for two days](work/T-1156-training-job-holds-wants.md) | [src](archive/tasks/T-1151-sweep-soldiers-frozen-on-duty.md) | — | open |
| T-1157 | [Playground: an erase tool whose plain drag selects and erases, for mouse-only play](work/T-1157-gfx-playground-erase-tool.md) | [src](../reports/audits/2026-12-12-playtest-7.md) | — | open |
| T-1158 | [The tool cursor and the ghost follow the pointer under the camera bar, the gauge and the minimap](work/T-1158-gfx-tool-cursor-under-widgets.md) | [src](archive/tasks/T-1147-gfx-hover-after-turn-and-under-widgets.md) | — | open |
| T-1159 | [The stoop reads from behind](work/T-1159-gfx-stoop-from-behind.md) | [src](archive/tasks/T-1150-gfx-pickup-and-stairs.md) | — | open |
| T-1160 | [The profiled graphics measurement finds pixels off by one at zoom 1](work/T-1160-profiled-frame-pixels-off-by-one.md) | [src](../reports/audits/2026-12-13-graphics-frame-at-zoom-1-pass-3.md) | — | open |
| T-1161 | [The reference fortress's new day and hours still take 20 to 50 ms a tick at 4×](work/T-1161-reference-new-day-tick.md) | [src](archive/tasks/T-1154-full-stockpiles-return-hitch.md) | — | open |
| T-1162 | [With a tool panel open, the camera bar, gauge and minimap sit mid-map, where the tool's clicks go](work/T-1162-gfx-map-widgets-beside-tool-panel.md) | [src](../reports/audits/2026-12-13-playtest-8.md) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
