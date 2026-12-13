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
| T-1160 | [The profiled graphics measurement finds pixels off by one at zoom 1](work/T-1160-profiled-frame-pixels-off-by-one.md) | [src](../reports/audits/2026-12-13-graphics-frame-at-zoom-1-pass-3.md) | — | open |
| T-1161 | [The reference fortress's new day and hours still take 20 to 50 ms a tick at 4×](work/T-1161-reference-new-day-tick.md) | [src](archive/tasks/T-1154-full-stockpiles-return-hitch.md) | — | open |
| T-1162 | [With a tool panel open, the camera bar, gauge and minimap sit mid-map, where the tool's clicks go](work/T-1162-gfx-map-widgets-beside-tool-panel.md) | [src](../reports/audits/2026-12-13-playtest-8.md) | — | open |
| T-1165 | [At 4× one routine sound plays once or twice a second: the hearth slurps, the halls creak](work/T-1165-routine-sounds-at-speed.md) | [src](../reports/audits/2026-12-13-playtest-9.md) | — | open |
| T-1166 | [Music plays under half the time in a running fortress](work/T-1166-music-silence-share.md) | [src](../reports/audits/2026-12-13-playtest-9.md) | — | open |
| T-1167 | [At 80 columns the status row's date flips between its long and short form as the weather changes](work/T-1167-status-row-flips-with-weather.md) | [src](../reports/audits/2026-12-13-playtest-9.md) | — | open |
| T-1168 | [Over two years a dwarf spends more of its day walking to its bed, food and the hearth than using them](work/T-1168-walks-to-needs-pacing.md) | [src](../reports/audits/2026-12-13-playtest-9.md) | — | open |
| T-1169 | [After Add order from a workshop, the game drops from the workshop's cards to the plain Orders list](work/T-1169-gui-add-order-lands-on-plain-orders-list.md) | [src](../reports/audits/2026-12-13-ui-sweep.md) | — | open |
| T-1171 | [Jobs: craft rows read just "Craft", and Add order's "Buckler · forge · no forge"](work/T-1171-jobs-craft-rows-name-the-work.md) | [src](../reports/audits/2026-12-13-ui-sweep.md) | — | open |
| T-1172 | [Labor manager: the cursor's line loses its priority on a narrow grid](work/T-1172-labor-manager-cursor-line-cut.md) | [src](../reports/audits/2026-12-13-ui-sweep.md) | — | open |
| T-1173 | [Help's tab icons sit in the gap and touch the previous tab's word](work/T-1173-gui-help-tab-icons-touch-words.md) | [src](../reports/audits/2026-12-13-ui-sweep.md) | — | open |
| T-1174 | [Animals: an empty tab shows a bare header and actions that look live](work/T-1174-animals-empty-tabs.md) | [src](../reports/audits/2026-12-13-ui-sweep.md) | — | open |
| T-1175 | [The scripted player posts its soldiers in the gatehouse with nothing to drink](work/T-1175-gatehouse-post-without-drink.md) | [src](archive/tasks/T-1156-training-job-holds-wants.md) | — | open |
| T-1176 | [Soldiers stand two days at their post with every want below its hold mark](work/T-1176-soldiers-frozen-below-hold-mark.md) | [src](archive/tasks/T-1156-training-job-holds-wants.md) | — | open |
| T-1177 | [Military's "order one [o]" names a key that, in Military, turns the squad off](work/T-1177-military-stock-line-key.md) | [src](archive/tasks/T-1170-caption-keys-clickable.md) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
