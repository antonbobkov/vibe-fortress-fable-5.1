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
| T-1478 | [[x] on a Build job in Jobs does nothing: the job is made again at once, and the panel says nothing](work/T-1478-jobs-cancel-build-comes-back.md) | [play-test 32](../reports/audits/2026-12-23-playtest-32.md) | — | open |
| T-1479 | [The immigration lines say the hall must be Content; the bar is 55, the top of Fine](work/T-1479-immigration-spirit-words-say-content.md) | [play-test 32](../reports/audits/2026-12-23-playtest-32.md) | — | open |
| T-1480 | [Unquiet dead: build the owner's picks A, B, C and E](work/T-1480-the-unquiet-dead.md) | [the unquiet dead, detailed](../reports/designs/2026-12-23-the-unquiet-dead-detailed.html) | T-1481 to T-1495 | in progress |
| T-1481 | [Unquiet dead: mock-ups of its ten look items, in both modes](work/T-1481-dead-mockups.md) | [the unquiet dead, detailed](../reports/designs/2026-12-23-the-unquiet-dead-detailed.html) | — | open |
| T-1482 | [Unquiet dead, step zero: dawnbound, mindless, bloodless, bodiless and the risings table](work/T-1482-dead-columns.md) | [the unquiet dead, detailed](../reports/designs/2026-12-23-the-unquiet-dead-detailed.html) | — | open |
| T-1483 | [Unquiet dead A, first half: the tomb's tier, the remembered dead, epitaphs, the tomb panel](work/T-1483-dead-remembered.md) | [the unquiet dead, detailed](../reports/designs/2026-12-23-the-unquiet-dead-detailed.html) | — | open |
| T-1484 | [Unquiet dead A, second half: the wake, sitting with the dead, ancestors, the Night of Names](work/T-1484-dead-wake.md) | [the unquiet dead, detailed](../reports/designs/2026-12-23-the-unquiet-dead-detailed.html) | T-1483 | open |
| T-1485 | [Unquiet dead: the order to bury remains, a stranger's coffin, and named items kept out of recipes](work/T-1485-dead-bury-remains.md) | [the unquiet dead, detailed](../reports/designs/2026-12-23-the-unquiet-dead-detailed.html) | — | open |
| T-1486 | [Unquiet dead C1: the revenant of the Old Battlefield](work/T-1486-dead-revenant.md) | [the unquiet dead, detailed](../reports/designs/2026-12-23-the-unquiet-dead-detailed.html) | T-1482, T-1485 | open |
| T-1487 | [Unquiet dead B: the lingerer, its haunt, its price, and the grave that ends it](work/T-1487-dead-lingerer.md) | [the unquiet dead, detailed](../reports/designs/2026-12-23-the-unquiet-dead-detailed.html) | T-1482 | open |
| T-1488 | [Unquiet dead B: habits and wishes](work/T-1488-dead-habits-wishes.md) | [the unquiet dead, detailed](../reports/designs/2026-12-23-the-unquiet-dead-detailed.html) | T-1487, T-1484 | open |
| T-1489 | [Unquiet dead C2: the Barrow Downs trait, the barrows and their goods](work/T-1489-dead-barrow-land.md) | [the unquiet dead, detailed](../reports/designs/2026-12-23-the-unquiet-dead-detailed.html) | — | open |
| T-1490 | [Unquiet dead C2: the keeper, the Hillfolk's price, the warning dialog, putting it back](work/T-1490-dead-barrow-keeper.md) | [the unquiet dead, detailed](../reports/designs/2026-12-23-the-unquiet-dead-detailed.html) | T-1482, T-1489 | open |
| T-1491 | [Unquiet dead C3: the Black Mere trait, the mere, its peat and its bodies](work/T-1491-dead-mere-land.md) | [the unquiet dead, detailed](../reports/designs/2026-12-23-the-unquiet-dead-detailed.html) | — | open |
| T-1492 | [Unquiet dead C3: mist nights, the drowned, bog bodies, the quiet mere](work/T-1492-dead-mere-nights.md) | [the unquiet dead, detailed](../reports/designs/2026-12-23-the-unquiet-dead-detailed.html) | T-1482, T-1485, T-1491 | open |
| T-1493 | [Unquiet dead E: the raise spell, the risen and what they leave](work/T-1493-dead-raise.md) | [the unquiet dead, detailed](../reports/designs/2026-12-23-the-unquiet-dead-detailed.html) | T-1482 | open |
| T-1494 | [Unquiet dead E: the bone-caller, its warning, and the four lines of the vision](work/T-1494-dead-bone-caller.md) | [the unquiet dead, detailed](../reports/designs/2026-12-23-the-unquiet-dead-detailed.html) | T-1493 | open |
| T-1495 | [Unquiet dead: the measurements](work/T-1495-dead-measure.md) | [the unquiet dead, detailed](../reports/designs/2026-12-23-the-unquiet-dead-detailed.html) | T-1484, T-1486, T-1488, T-1490, T-1492, T-1494 | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
