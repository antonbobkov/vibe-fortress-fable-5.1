# Backlog

Every open item, and nothing else. A row is added when an item is accepted and deleted in the commit that closes it; git is the history. How to pick up, work and close an item is in [`process/agent-workflow.md`](process/agent-workflow.md).

- **Id.** New items take the next free `T-1nn`. The older ids below (`U-`, `F-`, `C-`, `B-`) keep theirs until they close; nothing new gets one.
- **Source.** The audit, report or plan that produced the item. An item without a source is not accepted.
- **Needs.** Items that must be closed first. "—" means it can start now.
- **Status.** `open`, `in progress (who or which branch)`, or `blocked (why)`.

**Who has what (2026-10-11).** The cloud agent ([`../agents/cloud-agent.md`](../agents/cloud-agent.md)) stopped on 2026-10-11 after closing T-111, T-196, T-144, T-197, T-198, T-199 and T-212; its log is [`../reports/cloud-agent-log.md`](../reports/cloud-agent-log.md). Everything open is the local orchestrator's again.

| Id | Title | Source | Needs | Status |
|---|---|---|---|---|
| T-1246 | [A global study order waits behind every order of a busy workshop](work/T-1246-global-study-order-waits.md) | [src](archive/tasks/T-1229-four-benches-measure.md) | — | open |
| T-1247 | [A studies-on peril-4 hall ends without its gate walls](work/T-1247-p4-5-gate-witness-studies.md) | [src](archive/tasks/T-1229-four-benches-measure.md) | — | open |
| T-1248 | [A new zone can take an older zone's number](work/T-1248-new-zone-takes-older-zones-number.md) | [play-test 15](../reports/audits/2026-12-15-playtest-15.md) | — | open |
| T-1249 | [A kill order cannot pick a raider seen on the level below](work/T-1249-kill-order-misses-creature-below.md) | [play-test 15](../reports/audits/2026-12-15-playtest-15.md) | — | open |
| T-1250 | [The Warband and Farmstead presets bring less than the embark hint's minimum](work/T-1250-presets-under-own-minimum.md) | [play-test 15](../reports/audits/2026-12-15-playtest-15.md) | — | open |
| T-1251 | [A farm plot short of seeds says it has none](work/T-1251-plot-short-of-seeds-says-none.md) | [play-test 15](../reports/audits/2026-12-15-playtest-15.md) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
