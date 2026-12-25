# Backlog

Every open item, and nothing else. A row is added when an item is accepted and deleted in the commit that closes it; git is the history. How to pick up, work and close an item is in [`process/agent-workflow.md`](process/agent-workflow.md).

- **Id.** New items take the next free `T-1nn`. The older ids below (`U-`, `F-`, `C-`, `B-`) keep theirs until they close; nothing new gets one.
- **Source.** The audit, report or plan that produced the item. An item without a source is not accepted.
- **Needs.** Items that must be closed first. "—" means it can start now.
- **Status.** `open`, `in progress (who or which branch)`, or `blocked (why)`.

**Who has what (2026-10-11).** The cloud agent ([`../agents/cloud-agent.md`](../agents/cloud-agent.md)) stopped on 2026-10-11 after closing T-111, T-196, T-144, T-197, T-198, T-199 and T-212; its log is [`../reports/cloud-agent-log.md`](../reports/cloud-agent-log.md). Everything open is the local orchestrator's again.

| Id | Title | Source | Needs | Status |
|---|---|---|---|---|
| T-1630 | [33 warriors fight from one tile of a gateway, so a narrow gate is no defence](work/T-1630-a-horde-in-one-tile-of-a-gateway.md) | [play-test 43](../reports/audits/2026-12-25-playtest-43.md) | — | open |
| T-1642 | [An aim for the weeks when a new hall has none](work/T-1642-an-aim-for-the-first-winter.md) | [play-test 42](../reports/audits/2026-12-25-playtest-42.md) | — | open |
| T-1644 | [The hall's own raids: a party sent to a far place, a fight on a small map, loot, a tale](work/T-1644-dwarf-raids.md) | [dwarf raids](../reports/designs/2026-12-24-dwarf-raids-detailed.html) | — | open |
| T-1647 | [Mock-ups of the far map, the panel, the send screen and the tale viewer](work/T-1647-raids-mockups.md) | [dwarf raids](../reports/designs/2026-12-24-dwarf-raids-detailed.html) | — | open |
| T-1654 | [Beast caves measured and played](work/T-1654-raids-wave-1-measured.md) | [dwarf raids](../reports/designs/2026-12-24-dwarf-raids-detailed.html) | T-1650, T-1651, T-1652, T-1653 | blocked (T-1650, T-1651, T-1652, T-1653) |
| T-1655 | [Wave 2: bandit and goblin camps, the taken, and the goblins' answer](work/T-1655-raids-camps-and-captives.md) | [dwarf raids](../reports/designs/2026-12-24-dwarf-raids-detailed.html) | T-1654 | blocked (T-1654) |
| T-1657 | [Wave 3: old halls, barrow fields, lairs](work/T-1657-raids-old-halls-barrows-lairs.md) | [dwarf raids](../reports/designs/2026-12-24-dwarf-raids-detailed.html) | T-1655 | blocked (T-1655) |
| T-1658 | [Wave 4: goblin holds](work/T-1658-raids-goblin-holds.md) | [dwarf raids](../reports/designs/2026-12-24-dwarf-raids-detailed.html) | T-1655 | blocked (T-1655) |
| T-1659 | [Wave 5: steadings and groves](work/T-1659-raids-steadings-and-groves.md) | [dwarf raids](../reports/designs/2026-12-24-dwarf-raids-detailed.html) | T-1655 | blocked (T-1655) |
| T-1660 | [A squad on hold stands by while the hall is killed a few tiles away](work/T-1660-hold-answers-a-breach.md) | [hold in a siege](../reports/balance/2026-12-25-hold-in-a-siege.md) | — | open |
| T-1666 | [The second cavern gives no reason to go there](work/T-1666-second-cavern-worth-the-stair.md) | Play-test 44 | — | open |
| T-1667 | [The hearth can never be moved, and the buttons say it can](work/T-1667-carry-the-hearth.md) | Play-test 44 | — | open |
| T-1668 | [Forty orders of turnip supper are worth nearly as much as the hall](work/T-1668-fine-meals-outweigh-metal.md) | Play-test 44 | — | open |
| T-1669 | [An engraving shows nothing](work/T-1669-engravings-tell-the-hall.md) | Play-test 44 | — | open |
| T-1670 | [A bought cow starves in its crate at the depot](work/T-1670-bought-animal-starves-in-its-crate.md) | Play-test 45 | — | open |
| T-1671 | [Our farmers want to milk the merchants' cows](work/T-1671-milking-the-merchants-cows.md) | Play-test 45 | — | open |
| T-1672 | [A ghost asks for a slab that nobody may cut](work/T-1672-slab-for-a-body-out-of-reach.md) | Play-test 45 | — | open |
| T-1673 | [A channel beside the sea drowns the digger, and nothing warns](work/T-1673-digging-beside-the-sea.md) | Play-test 45 | — | open |
| T-1674 | [A beautiful hall brings nobody](work/T-1674-a-beautiful-hall-is-spoken-of.md) | Play-test 45 | — | open |
| T-1675 | [One cow asked for, fourteen brought](work/T-1675-a-request-has-a-number.md) | Play-test 45 | — | open |
| T-1676 | [No artifact can come from a mason or an engraver](work/T-1676-masters-of-stone-have-ideas-too.md) | Play-test 45 | — | open |
| T-1677 | [Small lines that misled a peaceful hall](work/T-1677-small-lines-45.md) | Play-test 45 | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
