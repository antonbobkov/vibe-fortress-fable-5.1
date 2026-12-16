# Backlog

Every open item, and nothing else. A row is added when an item is accepted and deleted in the commit that closes it; git is the history. How to pick up, work and close an item is in [`process/agent-workflow.md`](process/agent-workflow.md).

- **Id.** New items take the next free `T-1nn`. The older ids below (`U-`, `F-`, `C-`, `B-`) keep theirs until they close; nothing new gets one.
- **Source.** The audit, report or plan that produced the item. An item without a source is not accepted.
- **Needs.** Items that must be closed first. "—" means it can start now.
- **Status.** `open`, `in progress (who or which branch)`, or `blocked (why)`.

**Who has what (2026-10-11).** The cloud agent ([`../agents/cloud-agent.md`](../agents/cloud-agent.md)) stopped on 2026-10-11 after closing T-111, T-196, T-144, T-197, T-198, T-199 and T-212; its log is [`../reports/cloud-agent-log.md`](../reports/cloud-agent-log.md). Everything open is the local orchestrator's again.

| Id | Title | Source | Needs | Status |
|---|---|---|---|---|
| T-1253 | [A weave order waits on threads of three materials while the spin order calls them stocked](work/T-1253-weave-waits-on-mixed-thread.md) | [play-test 16](../reports/audits/2026-12-16-playtest-16.md) | — | open |
| T-1256 | ["Stockpile is full" notes come every day in a big fortress and fill the log](work/T-1256-full-stockpile-notes-fill-the-log.md) | [play-test 16](../reports/audits/2026-12-16-playtest-16.md) | — | open |
| T-1257 | [Decide: a planting job takes one seed, not the whole stack](work/T-1257-plant-job-one-seed.md) | [src](archive/tasks/T-1252-plot-scan-counts-reserved-seeds-twice.md) | — | open |
| T-1258 | [Orders open in a big fortress halves the frame rate, even paused](work/T-1258-orders-panel-costs-frames.md) | [play-test 17](../reports/audits/2026-12-16-playtest-17.md) | — | open |
| T-1259 | [Cavern monsters never move, and a dig beside them stays "threatened" forever](work/T-1259-cavern-monsters-stand-still.md) | [play-test 17](../reports/audits/2026-12-16-playtest-17.md) | — | open |
| T-1260 | [A magma workshop's ghost is green with material "any", then the click is refused](work/T-1260-magma-ghost-green-then-refused.md) | [play-test 17](../reports/audits/2026-12-16-playtest-17.md) | — | open |
| T-1261 | [Continue loads the older of two saves made at the same game tick](work/T-1261-continue-picks-older-save-on-tie.md) | [play-test 17](../reports/audits/2026-12-16-playtest-17.md) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
