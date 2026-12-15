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
| T-1215 | [From day 140 the three-year fixture's dwarves stand idle a third of the day](work/T-1215-fixture-grows-for-its-population.md) | [src](archive/tasks/T-1213-fixture-idle-share.md) | — | open |
| T-1216 | [In graphics mode a box dragged corner to corner on the screen designates a one-tile strip](work/T-1216-gfx-box-drag-diagonal-strip.md) | [play-test 12](../reports/audits/2026-12-14-playtest-12.md) | — | open |
| T-1217 | [A panel's hover box covers the row next to what is hovered](work/T-1217-gui-hover-box-covers-next-row.md) | [play-test 12](../reports/audits/2026-12-14-playtest-12.md) | — | open |
| T-1218 | [The farm plot's crop list calls every crop too cold at night](work/T-1218-farm-list-cold-by-the-hour.md) | [play-test 12](../reports/audits/2026-12-14-playtest-12.md) | — | open |
| T-1219 | [The beast hint says the Wild tab shows where it is; it does not](work/T-1219-wild-animals-where.md) | [play-test 12](../reports/audits/2026-12-14-playtest-12.md) | — | open |
| T-1220 | [The hill-top ghost is broken by dark hatched bands and reads as roads](work/T-1220-gfx-hill-ghost-dark-bands.md) | [play-test 12](../reports/audits/2026-12-14-playtest-12.md) | — | open |
| T-1221 | [At the wagon the dwarves read as stickers: cut-outs, a count and blue bars](work/T-1221-gfx-wagon-crowd-marks.md) | [play-test 12](../reports/audits/2026-12-14-playtest-12.md) | — | open |
| T-1222 | [At 1920 × 1080 the side panel takes 45% of the screen and is mostly empty](work/T-1222-gfx-side-panel-wide-and-empty.md) | [play-test 12](../reports/audits/2026-12-14-playtest-12.md) | — | open |
| T-1223 | [After rain or a thaw the meadow is dotted with blue pebbles](work/T-1223-gfx-puddles-read-as-gems.md) | [play-test 12](../reports/audits/2026-12-14-playtest-12.md) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
