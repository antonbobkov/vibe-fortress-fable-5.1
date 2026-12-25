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
| T-1606 | [With two hunters down, the squad leaves the one who cannot walk](work/T-1606-two-hunters-down.md) | [T-1603](archive/tasks/T-1603-hunters-leave-the-wounded.md) | — | open |
| T-1607 | [A stray bolt at a bear makes the squads kill the caravan](work/T-1607-stray-bolt-kills-a-caravan.md) | [play-test 40](../reports/audits/2026-12-24-playtest-40.md) | — | open |
| T-1608 | [A lever pulled before its link is done is out of step with its bridge](work/T-1608-lever-out-of-step.md) | [play-test 40](../reports/audits/2026-12-24-playtest-40.md) | — | open |
| T-1609 | [Newcomers arrive in the hour a warned raid does, on the same edge](work/T-1609-newcomers-walk-into-a-warned-raid.md) | [play-test 40](../reports/audits/2026-12-24-playtest-40.md) | — | open |
| T-1610 | [An order below a standing order of the same workshop may never be made, and only says "queued"](work/T-1610-orders-starve-behind-a-standing-order.md) | [play-test 40](../reports/audits/2026-12-24-playtest-40.md) | — | open |
| T-1611 | ["A masterwork, any masterwork" is not met by a masterwork that is put to use](work/T-1611-masterwork-wish-misses-what-is-used.md) | [play-test 40](../reports/audits/2026-12-24-playtest-40.md) | — | open |
| T-1612 | ["A statue in the hall" is not met by a statue in the room with the hearth](work/T-1612-statue-wish-in-the-hearth-room.md) | [play-test 40](../reports/audits/2026-12-24-playtest-40.md) | — | open |
| T-1613 | [Small lines that mislead, from play-test 40](work/T-1613-small-lines-40.md) | [play-test 40](../reports/audits/2026-12-24-playtest-40.md) | — | open |
| T-1614 | [Everything comes on the first day of a season](work/T-1614-first-day-of-a-season.md) | [play-test 40](../reports/audits/2026-12-24-playtest-40.md) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
