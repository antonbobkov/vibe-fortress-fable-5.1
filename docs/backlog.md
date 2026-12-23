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
| T-1501 | [A named skull is listed like any other, so the revenant's can be sold without a word](work/T-1501-named-skull-in-stocks-and-trade.md) | [axe title and embark Tab](archive/tasks/T-1497-axe-title-and-embark-tab.md) | — | open |
| T-1502 | [A fighter outside a squad is titled "Axedwarf", where the spec gives its best civilian skill's title](work/T-1502-fighter-title-ignores-civilian-skill.md) | [axe title and embark Tab](archive/tasks/T-1497-axe-title-and-embark-tab.md) | — | open |
| T-1503 | [A hostile slower than its quarry stands still for as long as the quarry walks](work/T-1503-slow-hostile-stands-still.md) | [play-test 33](../reports/audits/2026-12-23-playtest-33.md) | — | open |
| T-1504 | [Dwarf after dwarf walks into a monster's lair to haul what lies there](work/T-1504-haulers-walk-into-a-lair.md) | [play-test 33](../reports/audits/2026-12-23-playtest-33.md) | — | open |
| T-1505 | [How to put a barrow's goods back is told nowhere, and a haul by night breaks the truce](work/T-1505-barrow-put-back-untold.md) | [play-test 33](../reports/audits/2026-12-23-playtest-33.md) | — | open |
| T-1506 | [A burial ordered while paused says "no free coffin" with coffins free](work/T-1506-burial-order-says-no-coffin.md) | [play-test 33](../reports/audits/2026-12-23-playtest-33.md) | — | open |
| T-1507 | [The alert for a lingering dead is cut before it says what to do](work/T-1507-lingering-alert-cut-before-advice.md) | [play-test 33](../reports/audits/2026-12-23-playtest-33.md) | — | open |
| T-1508 | [The ring that comes up with a bog body hides the body](work/T-1508-bog-body-hidden-by-its-find.md) | [play-test 33](../reports/audits/2026-12-23-playtest-33.md) | — | open |
| T-1509 | [The mist and mere lines jump to the water's level, one below the shore they speak of](work/T-1509-mere-lines-jump-under-the-shore.md) | [play-test 33](../reports/audits/2026-12-23-playtest-33.md) | — | open |
| T-1510 | [Look says a bloodless dead's wound is bleeding](work/T-1510-bloodless-wound-says-bleeding.md) | [play-test 33](../reports/audits/2026-12-23-playtest-33.md) | — | open |
| T-1511 | ["The bone-caller has raised a dead a gloam archer"](work/T-1511-raised-line-two-articles.md) | [play-test 33](../reports/audits/2026-12-23-playtest-33.md) | — | open |
| T-1512 | [A ghost's Look says "Was a axedwarf."](work/T-1512-lingerer-look-article.md) | [play-test 33](../reports/audits/2026-12-23-playtest-33.md) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
