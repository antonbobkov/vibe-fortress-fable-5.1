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
| T-1075 | [Stagger the snow's coming and going on the graphical map](work/T-1075-iso-snow-stagger.md) | [T-1063](archive/tasks/T-1063-iso-snow-chunk-squares.md) | — | open |
| T-1076 | [The stills run out of brewable plants at the end of Year 3 in a fortress of 50](work/T-1076-stills-run-dry-year-three.md) | [T-982](archive/tasks/T-982-need-death-collapses.md) | — | open |
| T-1077 | [The Load screen's save previews are glyph maps in graphics mode](work/T-1077-gui-load-previews-glyphs.md) | [interface play-test](../reports/audits/2026-12-10-graphics-interface-playtest.md) | — | open |
| T-1078 | [The fortress's legend after retiring or losing is plain text in graphics mode](work/T-1078-gui-legend-plain-text.md) | [interface play-test](../reports/audits/2026-12-10-graphics-interface-playtest.md) | — | open |
| T-1079 | [The labor manager's column headers are cut-off letter stacks and its toggles are tiny](work/T-1079-gui-labor-manager-headers.md) | [interface play-test](../reports/audits/2026-12-10-graphics-interface-playtest.md) | — | open |
| T-1080 | [The Labors panel's column headers run together in graphics mode](work/T-1080-gui-labors-panel-headers.md) | [interface play-test](../reports/audits/2026-12-10-graphics-interface-playtest.md) | — | open |
| T-1081 | [Settings shows each switch twice: the words "[on]" and a toggle lamp](work/T-1081-gui-settings-double-toggle.md) | [interface play-test](../reports/audits/2026-12-10-graphics-interface-playtest.md) | — | open |
| T-1082 | [The first view of a fortress at the map's edge is a third black void](work/T-1082-gui-camera-void-at-edge.md) | [interface play-test](../reports/audits/2026-12-10-graphics-interface-playtest.md) | — | open |
| T-1083 | [At 1920 × 1080 the interface stays at 16 px cells: tiny menus and a black strip](work/T-1083-gui-large-window-scale.md) | [interface play-test](../reports/audits/2026-12-10-graphics-interface-playtest.md) | — | open |
| T-1084 | [The world map's cursor is a thin small square that is easy to lose](work/T-1084-gui-world-map-cursor.md) | [interface play-test](../reports/audits/2026-12-10-graphics-interface-playtest.md) | — | open |
| T-1085 | [Hints, log lines and tooltips show keys as raw "[d]" brackets](work/T-1085-gui-hint-keys-raw-brackets.md) | [interface play-test](../reports/audits/2026-12-10-graphics-interface-playtest.md) | — | open |
| T-1086 | [The standing orders' toggles read as green stripes](work/T-1086-gui-standing-orders-toggles.md) | [interface play-test](../reports/audits/2026-12-10-graphics-interface-playtest.md) | — | open |
| T-1087 | [Workshop recipe cards' input icons are small and grey, wooden inputs too](work/T-1087-gui-recipe-input-icons.md) | [interface play-test](../reports/audits/2026-12-10-graphics-interface-playtest.md) | — | open |
| T-1088 | [The embark supply list's one-cell icons are too small to read](work/T-1088-gui-embark-supply-icons.md) | [interface play-test](../reports/audits/2026-12-10-graphics-interface-playtest.md) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
