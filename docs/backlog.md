# Backlog

Every open item, and nothing else. A row is added when an item is accepted and deleted in the commit that closes it; git is the history. How to pick up, work and close an item is in [`process/agent-workflow.md`](process/agent-workflow.md).

- **Id.** New items take the next free `T-1nn`. The older ids below (`U-`, `F-`, `C-`, `B-`) keep theirs until they close; nothing new gets one.
- **Source.** The audit, report or plan that produced the item. An item without a source is not accepted.
- **Needs.** Items that must be closed first. "—" means it can start now.
- **Status.** `open`, `in progress (who or which branch)`, or `blocked (why)`.

**Who has what (2026-10-11).** The cloud agent ([`../agents/cloud-agent.md`](../agents/cloud-agent.md)) stopped on 2026-10-11 after closing T-111, T-196, T-144, T-197, T-198, T-199 and T-212; its log is [`../reports/cloud-agent-log.md`](../reports/cloud-agent-log.md). Everything open is the local orchestrator's again.

| Id | Title | Source | Needs | Status |
|---|---|---|---|---|
| T-1564 | [More monsters: habits, great beasts as rare visits, goblins, the quiet hall](work/T-1564-more-monsters.md) | owner 2026-12-24, [more monsters](../reports/designs/2026-12-24-more-monsters-detailed.html) | — | open |
| T-1574 | [Measure the new animals and the visits](work/T-1574-monster-measurements.md) | owner 2026-12-24, [more monsters](../reports/designs/2026-12-24-more-monsters-detailed.html) | T-1568, T-1571 | open |
| T-1595 | [The 12-24 batch may have made a tick a fifth dearer](work/T-1595-batch-tick-cost.md) | [raid cost](../reports/audits/2026-12-24-raid-cost.md) | — | open |
| T-1596 | [A memorial slab cannot be given a name, so a lost dwarf never rests](work/T-1596-memorial-slab-cannot-be-named.md) | [play-test 39](../reports/audits/2026-12-24-playtest-39.md) | — | open |
| T-1597 | [One archer takes every arrow, and the squad counts as armed](work/T-1597-one-archer-takes-every-arrow.md) | [play-test 39](../reports/audits/2026-12-24-playtest-39.md) | — | open |
| T-1598 | ["A fine table and chair in the dining hall" cannot be met where the hall dines](work/T-1598-dining-hall-wish-in-a-hearth-hall.md) | [play-test 39](../reports/audits/2026-12-24-playtest-39.md) | — | open |
| T-1599 | [A squad sent to kill goes home one by one](work/T-1599-hunting-party-goes-home-one-by-one.md) | [play-test 39](../reports/audits/2026-12-24-playtest-39.md) | — | open |
| T-1600 | [A tunnel into a cavern already seen is not told](work/T-1600-second-way-into-a-cavern-untold.md) | [play-test 39](../reports/audits/2026-12-24-playtest-39.md) | — | open |
| T-1601 | [Small lines that mislead, from play-test 39](work/T-1601-small-lines-39.md) | [play-test 39](../reports/audits/2026-12-24-playtest-39.md) | — | open |
| T-1602 | [The midwinter feast costs a stocked hall nothing](work/T-1602-feast-costs-a-full-hall-nothing.md) | [play-test 39](../reports/audits/2026-12-24-playtest-39.md) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
