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
| T-1481 | [Unquiet dead: mock-ups of its ten look items, in both modes](work/T-1481-dead-mockups.md) | [the unquiet dead, detailed](../reports/designs/2026-12-23-the-unquiet-dead-detailed.html) | — | blocked (owner's picks: asked 2026-12-23; built with the page's picks meanwhile) |
| T-1496 | [Embark: another way to choose skills and items, mock-ups](work/T-1496-embark-selection-interface.md) | [choosing at the embark, mock-ups](../reports/designs/2026-12-23-embark-selection-mocks.html) | — | blocked (owner's pick: asked 2026-12-23) |
| T-1548 | [An inspired crafter only ever thinks of a bone or an obsidian blade](work/T-1548-more-works-for-an-inspired-crafter.md) | [the artifact measurements](../reports/audits/2026-12-24-artifact-measurements.md) | — | open |
| T-1549 | [A people's regard grows so slowly by trade that its upper half is never seen](work/T-1549-reputation-by-trade-is-slow.md) | [the artifact measurements](../reports/audits/2026-12-24-artifact-measurements.md) | — | open |
| T-1555 | [Relieved soldiers sit down to talk while the raid is at the door](work/T-1555-relief-leaves-the-fight.md) | [play-test 36](../reports/audits/2026-12-24-playtest-36.md) | — | open |
| T-1556 | [Seven carers in turn run past the wounded dwarf to fetch a bandage from among the raiders](work/T-1556-medics-fetch-past-the-raiders.md) | [play-test 36](../reports/audits/2026-12-24-playtest-36.md) | — | open |
| T-1557 | [A wounded soldier dies at the gate that the alert locked, and nothing says that it is outside](work/T-1557-wounded-soldier-at-the-locked-gate.md) | [play-test 36](../reports/audits/2026-12-24-playtest-36.md) | — | open |
| T-1558 | [A dwarf goes back to the same empty corner for a talk, again and again, until something else is pressing](work/T-1558-talk-errand-never-ends.md) | [play-test 36](../reports/audits/2026-12-24-playtest-36.md) | — | open |
| T-1559 | [Brightleaf is worth nothing, so a caravan gives it away](work/T-1559-brightleaf-has-no-price.md) | [play-test 36](../reports/audits/2026-12-24-playtest-36.md) | — | open |
| T-1560 | [Ale runs out unsaid in a hall that has any water to drink](work/T-1560-ale-runs-out-by-the-sea.md) | [play-test 36](../reports/audits/2026-12-24-playtest-36.md) | — | open |
| T-1561 | [A dwarf that places a coffin shuts itself in behind it](work/T-1561-builder-walls-itself-in.md) | [play-test 36](../reports/audits/2026-12-24-playtest-36.md) | — | open |
| T-1562 | [A raid's captain walks in front, dies under the first stone-fall trap, and the raid goes home](work/T-1562-captain-dies-to-the-first-trap.md) | [play-test 36](../reports/audits/2026-12-24-playtest-36.md) | — | open |
| T-1563 | [A siege that its ram and ladders cannot serve stands on the hill for a week, and nothing says why](work/T-1563-siege-below-a-high-gate.md) | [play-test 36](../reports/audits/2026-12-24-playtest-36.md) | — | blocked (owner's pick: asked 2026-12-24) |
| T-1564 | [More monsters: habits, great beasts as rare visits, goblins, the quiet hall](work/T-1564-more-monsters.md) | owner 2026-12-24, [more monsters](../reports/designs/2026-12-24-more-monsters-detailed.html) | — | open |
| T-1565 | [Goblins, and the quiet hall: the rename, and no armed party at peril 0](work/T-1565-goblins-and-the-quiet-hall.md) | owner 2026-12-24, [more monsters](../reports/designs/2026-12-24-more-monsters-detailed.html) | — | open |
| T-1566 | [Habits, and the first twelve animals](work/T-1566-habits-and-twelve-animals.md) | owner 2026-12-24, [more monsters](../reports/designs/2026-12-24-more-monsters-detailed.html) | — | open |
| T-1567 | [More monsters: mock-ups of the look items, in both modes](work/T-1567-monster-mockups.md) | owner 2026-12-24, [more monsters](../reports/designs/2026-12-24-more-monsters-detailed.html) | — | open |
| T-1568 | [Ten more animals, five more hooks, and the region's own fauna](work/T-1568-ten-more-animals.md) | owner 2026-12-24, [more monsters](../reports/designs/2026-12-24-more-monsters-detailed.html) | T-1566 | open |
| T-1569 | [The visit of a great beast, with the hill giant](work/T-1569-great-beast-visits.md) | owner 2026-12-24, [more monsters](../reports/designs/2026-12-24-more-monsters-detailed.html) | — | open |
| T-1570 | [The bestiary, the region panel and the beast lines of the Threats panel](work/T-1570-bestiary-and-panels.md) | owner 2026-12-24, [more monsters](../reports/designs/2026-12-24-more-monsters-detailed.html) | T-1567, T-1568, T-1569 | open |
| T-1571 | [The iron boar and the hoard drake](work/T-1571-iron-boar-and-hoard-drake.md) | owner 2026-12-24, [more monsters](../reports/designs/2026-12-24-more-monsters-detailed.html) | T-1568, T-1569 | open |
| T-1572 | [Five more great beasts: rime wyrm, roc, dawn troll, black hound, old root](work/T-1572-five-more-beasts.md) | owner 2026-12-24, [more monsters](../reports/designs/2026-12-24-more-monsters-detailed.html) | T-1571 | open |
| T-1573 | [Pictures of the new animals and great beasts in graphical mode](work/T-1573-monster-pictures.md) | owner 2026-12-24, [more monsters](../reports/designs/2026-12-24-more-monsters-detailed.html) | T-1566, T-1567 | open |
| T-1574 | [Measure the new animals and the visits](work/T-1574-monster-measurements.md) | owner 2026-12-24, [more monsters](../reports/designs/2026-12-24-more-monsters-detailed.html) | T-1568, T-1571 | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
