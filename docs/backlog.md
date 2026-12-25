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
| T-1616 | [A friend who is a soldier never comes to sit with the ghost](work/T-1616-awaited-friend-on-duty.md) | [play-test 41](../reports/audits/2026-12-25-playtest-41.md) | — | open |
| T-1617 | [A slab ordered with a name is finished without a word, and gives no rest until it is placed](work/T-1617-named-slab-finished-unsaid.md) | [play-test 41](../reports/audits/2026-12-25-playtest-41.md) | — | open |
| T-1618 | ["Allow" on gold rings in Stocks robs two graves, months later and without a warning](work/T-1618-allowing-a-type-robs-a-grave.md) | [play-test 41](../reports/audits/2026-12-25-playtest-41.md) | — | open |
| T-1619 | [The longer a ghost is left alone, the less it does](work/T-1619-a-ghost-left-alone.md) | [play-test 41](../reports/audits/2026-12-25-playtest-41.md) | — | open |
| T-1620 | [The Night of Names happens in the log only](work/T-1620-night-of-names-to-be-seen.md) | [play-test 41](../reports/audits/2026-12-25-playtest-41.md) | — | open |
| T-1621 | [Small lines about the dead that mislead](work/T-1621-small-lines-41.md) | [play-test 41](../reports/audits/2026-12-25-playtest-41.md) | — | open |
| T-1622 | [The trade screen takes two seconds a key with a thousand loose arrows at the depot](work/T-1622-trade-screen-slow.md) | [play-test 41](../reports/audits/2026-12-25-playtest-41.md) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
