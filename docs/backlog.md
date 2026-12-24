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
| T-1570 | [The bestiary, the region panel and the beast lines of the Threats panel](work/T-1570-bestiary-and-panels.md) | owner 2026-12-24, [more monsters](../reports/designs/2026-12-24-more-monsters-detailed.html) | T-1567, T-1568, T-1569 | open |
| T-1572 | [Five more great beasts: rime wyrm, roc, dawn troll, black hound, old root](work/T-1572-five-more-beasts.md) | owner 2026-12-24, [more monsters](../reports/designs/2026-12-24-more-monsters-detailed.html) | T-1571 | open |
| T-1574 | [Measure the new animals and the visits](work/T-1574-monster-measurements.md) | owner 2026-12-24, [more monsters](../reports/designs/2026-12-24-more-monsters-detailed.html) | T-1568, T-1571 | open |
| T-1576 | [The Hearth alert shuts the doors and does not say that the hall is still open elsewhere](work/T-1576-alarm-does-not-say-the-hall-is-open.md) | [play-test 37](../reports/audits/2026-12-24-playtest-37.md) | — | open |
| T-1577 | [A caravan whose depot was broken can never trade at the one built in its place](work/T-1577-rebuilt-depot-refuses-the-caravan.md) | [play-test 37](../reports/audits/2026-12-24-playtest-37.md) | — | open |
| T-1578 | [A siege that has broken in says that it finds no way in](work/T-1578-siege-inside-finds-no-way-in.md) | [play-test 37](../reports/audits/2026-12-24-playtest-37.md) | — | open |
| T-1579 | [What stops a ram is told when the ram has already broken the door](work/T-1579-the-ram-is-told-too-late.md) | [play-test 37](../reports/audits/2026-12-24-playtest-37.md) | — | open |
| T-1580 | [The hill giant's arrival gives the advice for a raid](work/T-1580-advice-against-a-quiet-giant.md) | [play-test 37](../reports/audits/2026-12-24-playtest-37.md) | — | open |
| T-1581 | [Five soldiers in plain iron kill the hill giant without a loss](work/T-1581-hill-giant-faints-in-a-fight.md) | [play-test 37](../reports/audits/2026-12-24-playtest-37.md) | — | open |
| T-1582 | [Merchants stand by while raiders break the depot under their feet](work/T-1582-caravan-stands-among-the-raiders.md) | [play-test 37](../reports/audits/2026-12-24-playtest-37.md) | — | open |
| T-1583 | [Small lines that mislead, from play-test 37](work/T-1583-small-lines-37.md) | [play-test 37](../reports/audits/2026-12-24-playtest-37.md) | — | open |
| T-1584 | [The first winter has nothing to want in it](work/T-1584-first-winter-has-nothing-to-want.md) | [play-test 37](../reports/audits/2026-12-24-playtest-37.md) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
