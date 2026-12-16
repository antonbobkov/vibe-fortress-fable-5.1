# Backlog

Every open item, and nothing else. A row is added when an item is accepted and deleted in the commit that closes it; git is the history. How to pick up, work and close an item is in [`process/agent-workflow.md`](process/agent-workflow.md).

- **Id.** New items take the next free `T-1nn`. The older ids below (`U-`, `F-`, `C-`, `B-`) keep theirs until they close; nothing new gets one.
- **Source.** The audit, report or plan that produced the item. An item without a source is not accepted.
- **Needs.** Items that must be closed first. "—" means it can start now.
- **Status.** `open`, `in progress (who or which branch)`, or `blocked (why)`.

**Who has what (2026-10-11).** The cloud agent ([`../agents/cloud-agent.md`](../agents/cloud-agent.md)) stopped on 2026-10-11 after closing T-111, T-196, T-144, T-197, T-198, T-199 and T-212; its log is [`../reports/cloud-agent-log.md`](../reports/cloud-agent-log.md). Everything open is the local orchestrator's again.

| Id | Title | Source | Needs | Status |
|---|---|---|---|---|
| T-1252 | [The farm plot scan counts a reserved seed twice](work/T-1252-plot-scan-counts-reserved-seeds-twice.md) | [src](archive/tasks/T-1251-plot-short-of-seeds-says-none.md) | — | in progress (t-seed-scan) |
| T-1253 | [A weave order waits on threads of three materials while the spin order calls them stocked](work/T-1253-weave-waits-on-mixed-thread.md) | [play-test 16](../reports/audits/2026-12-16-playtest-16.md) | — | open |
| T-1254 | [The Military panel jumps beside the map in a raid, and the map moves under the pointer](work/T-1254-military-panel-jumps-beside-in-a-raid.md) | [play-test 16](../reports/audits/2026-12-16-playtest-16.md) | — | open |
| T-1255 | [Orders shows five orders at a time in a big fortress](work/T-1255-orders-list-shows-five-orders.md) | [play-test 16](../reports/audits/2026-12-16-playtest-16.md) | — | open |
| T-1256 | ["Stockpile is full" notes come every day in a big fortress and fill the log](work/T-1256-full-stockpile-notes-fill-the-log.md) | [play-test 16](../reports/audits/2026-12-16-playtest-16.md) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
