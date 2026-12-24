# Backlog

Every open item, and nothing else. A row is added when an item is accepted and deleted in the commit that closes it; git is the history. How to pick up, work and close an item is in [`process/agent-workflow.md`](process/agent-workflow.md).

- **Id.** New items take the next free `T-1nn`. The older ids below (`U-`, `F-`, `C-`, `B-`) keep theirs until they close; nothing new gets one.
- **Source.** The audit, report or plan that produced the item. An item without a source is not accepted.
- **Needs.** Items that must be closed first. "—" means it can start now.
- **Status.** `open`, `in progress (who or which branch)`, or `blocked (why)`.

**Who has what (2026-10-11).** The cloud agent ([`../agents/cloud-agent.md`](../agents/cloud-agent.md)) stopped on 2026-10-11 after closing T-111, T-196, T-144, T-197, T-198, T-199 and T-212; its log is [`../reports/cloud-agent-log.md`](../reports/cloud-agent-log.md). Everything open is the local orchestrator's again.

| Id | Title | Source | Needs | Status |
|---|---|---|---|---|
| T-1390 | [After a fight's first-death pause, a rout runs on unpaused until most of the fort is dead](work/T-1390-rout-after-first-death-pause.md) | [play-test 28](../reports/audits/2026-12-22-playtest-28.md) | — | blocked (owner's pick: asked 2026-12-22) |
| T-1397 | [On grass, the graphical map's zone tints and chop marks all but vanish; a pasture cannot be seen](work/T-1397-iso-tints-on-grass.md) | [graphics parity 2](../reports/audits/2026-12-22-graphics-parity-2.md) | — | blocked (owner's pick of the mock-ups: asked 2026-12-22) |
| T-1398 | [Small, dark or green loose items are specks on grass at the default zoom](work/T-1398-iso-small-items-on-grass.md) | [graphics parity 2](../reports/audits/2026-12-22-graphics-parity-2.md) | — | blocked (owner's pick of the mock-ups: asked 2026-12-22) |
| T-1457 | [In glyph mode a wolf pack hunting the fort is grey `W`s in the forest, and nothing finds it](work/T-1457-glyph-hunting-wolves-look-like-stumps.md) | [play-test 30](../reports/audits/2026-12-22-playtest-30.md) | — | blocked (owner's pick of the mock-ups: asked 2026-12-22) |
| T-1458 | [In glyph mode a tomb is a flat grey block: its coffins and stones are drawn grey on grey](work/T-1458-glyph-tomb-tint-hides-coffins.md) | [play-test 30](../reports/audits/2026-12-22-playtest-30.md) | — | blocked (owner's pick of the mock-ups: asked 2026-12-22) |
| T-1476 | [Half of the land sites have no bat roost, so half of all forts never meet a bat](work/T-1476-half-of-sites-no-roost.md) | [play-test 31](../reports/audits/2026-12-23-playtest-31.md) | — | blocked (owner's pick: asked 2026-12-23) |
| T-1480 | [Unquiet dead: build the owner's picks A, B, C and E](work/T-1480-the-unquiet-dead.md) | [the unquiet dead, detailed](../reports/designs/2026-12-23-the-unquiet-dead-detailed.html) | T-1481 to T-1495 | in progress |
| T-1481 | [Unquiet dead: mock-ups of its ten look items, in both modes](work/T-1481-dead-mockups.md) | [the unquiet dead, detailed](../reports/designs/2026-12-23-the-unquiet-dead-detailed.html) | — | blocked (owner's picks: asked 2026-12-23; built with the page's picks meanwhile) |
| T-1495 | [Unquiet dead: the measurements](work/T-1495-dead-measure.md) | [the unquiet dead, detailed](../reports/designs/2026-12-23-the-unquiet-dead-detailed.html) | — | open |
| T-1496 | [Embark: another way to choose skills and items, mock-ups](work/T-1496-embark-selection-interface.md) | [choosing at the embark, mock-ups](../reports/designs/2026-12-23-embark-selection-mocks.html) | — | blocked (owner's pick: asked 2026-12-23) |
| T-1517 | [Artifacts and inspiration: build the detailed design](work/T-1517-artifacts-and-inspiration.md) | [artifacts and inspiration, detailed](../reports/designs/2026-12-23-artifacts-and-inspiration-detailed.html) | — | open |
| T-1519 | [Artifacts: the tables, the item, the generator and the shared contract](work/T-1519-artifact-groundwork.md) | [artifacts and inspiration, detailed](../reports/designs/2026-12-23-artifacts-and-inspiration-detailed.html) | — | open |
| T-1520 | [Artifacts: the first wave of traits and quirks at their seams](work/T-1520-artifact-seams.md) | [artifacts and inspiration, detailed](../reports/designs/2026-12-23-artifacts-and-inspiration-detailed.html) | T-1519 | open |
| T-1521 | [Artifacts: one in every vault, and the king's relic](work/T-1521-artifact-vaults.md) | [artifacts and inspiration, detailed](../reports/designs/2026-12-23-artifacts-and-inspiration-detailed.html) | T-1519, T-1520 | open |
| T-1522 | [Artifacts: giving one to a bearer, the kit look, death and burial](work/T-1522-artifact-bearing.md) | [artifacts and inspiration, detailed](../reports/designs/2026-12-23-artifacts-and-inspiration-detailed.html) | T-1519 | open |
| T-1523 | [Artifacts: the captain's piece, and the road back of a lost one](work/T-1523-artifact-captains.md) | [artifacts and inspiration, detailed](../reports/designs/2026-12-23-artifacts-and-inspiration-detailed.html) | T-1519, T-1520, T-1522 | open |
| T-1524 | [Artifacts: old work with a trader](work/T-1524-artifact-traders.md) | [artifacts and inspiration, detailed](../reports/designs/2026-12-23-artifacts-and-inspiration-detailed.html) | T-1519 | open |
| T-1525 | [Inspiration: the idea, the answer and the work](work/T-1525-inspiration.md) | [artifacts and inspiration, detailed](../reports/designs/2026-12-23-artifacts-and-inspiration-detailed.html) | T-1519 | open |
| T-1526 | [Artifacts: the item view, the gold mark, Stocks and the trade row](work/T-1526-artifact-look.md) | [artifacts and inspiration, detailed](../reports/designs/2026-12-23-artifacts-and-inspiration-detailed.html) | T-1518, T-1519 | open |
| T-1527 | [Inspiration: the offer, the list and the dwarf's mark](work/T-1527-inspiration-look.md) | [artifacts and inspiration, detailed](../reports/designs/2026-12-23-artifacts-and-inspiration-detailed.html) | T-1518, T-1525 | open |
| T-1528 | [Artifacts: the later traits, strongrooms, ruins and the legend](work/T-1528-artifact-second-rows.md) | [artifacts and inspiration, detailed](../reports/designs/2026-12-23-artifacts-and-inspiration-detailed.html) | T-1520, T-1522 | open |
| T-1529 | [Artifacts: the measurements](work/T-1529-artifact-measure.md) | [artifacts and inspiration, detailed](../reports/designs/2026-12-23-artifacts-and-inspiration-detailed.html) | T-1521 to T-1525 | open |
| T-1530 | [A fallen dwarf is carried to its bed by a carrier that never goes near it](work/T-1530-carrier-never-goes-to-the-patient.md) | the check of [T-1504](archive/tasks/T-1504-haulers-walk-into-a-lair.md)'s leftover | — | open |
| T-1531 | [By night, haulers still walk to a waking keeper: a job kept over a sleep, and a keeper that has stepped out](work/T-1531-hauls-still-lead-into-a-lair-by-night.md) | [play-test 34](../reports/audits/2026-12-23-play-test-34.md) | — | open |
| T-1532 | [At Calm, hungry dwarves climb through a raid to food on the surface, past meals below](work/T-1532-hungry-dwarves-climb-through-a-raid.md) | [play-test 34](../reports/audits/2026-12-23-play-test-34.md) | — | open |
| T-1533 | [A wounded or dismissed soldier keeps the squad's best kit through the siege](work/T-1533-kit-stays-with-the-wounded.md) | [play-test 34](../reports/audits/2026-12-23-play-test-34.md) | — | open |
| T-1534 | [Under Hearth, squads on "pursue" still walk out one by one to meet a horde](work/T-1534-squads-chase-out-of-the-shelter.md) | [play-test 34](../reports/audits/2026-12-23-play-test-34.md) | — | open |
| T-1535 | [Gloam archers stand for hours behind one another, holding their fire](work/T-1535-foe-archers-queue-behind-one-another.md) | [play-test 34](../reports/audits/2026-12-23-play-test-34.md) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
