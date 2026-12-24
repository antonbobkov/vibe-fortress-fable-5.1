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
| T-1517 | [Artifacts and inspiration: build the detailed design](work/T-1517-artifacts-and-inspiration.md) | [artifacts and inspiration, detailed](../reports/designs/2026-12-23-artifacts-and-inspiration-detailed.html) | — | open |
| T-1529 | [Artifacts: the measurements](work/T-1529-artifact-measure.md) | [artifacts and inspiration, detailed](../reports/designs/2026-12-23-artifacts-and-inspiration-detailed.html) | T-1521 to T-1525 | open |
| T-1541 | [A marksdwarf parches in the script's locked gallery while a siege stands by](work/T-1541-gallery-relief-under-a-siege.md) | [T-1537](archive/tasks/T-1537-open-gallery-stair.md) | — | open |
| T-1542 | [A strongroom does not draw the artifacts to it](work/T-1542-strongroom-draws-the-artifacts.md) | [play-test 35](../reports/audits/2026-12-24-playtest-35.md) | — | open |
| T-1543 | [An idea can ask for a material the hall can never get](work/T-1543-idea-asks-for-what-cannot-come.md) | [play-test 35](../reports/audits/2026-12-24-playtest-35.md) | — | open |
| T-1544 | [The bearers' list names what the artifact replaces, not whether it is better](work/T-1544-artifact-against-what-is-worn.md) | [play-test 35](../reports/audits/2026-12-24-playtest-35.md) | — | open |
| T-1545 | [The hall's drink runs out with no warning](work/T-1545-drink-runs-out-unsaid.md) | [play-test 35](../reports/audits/2026-12-24-playtest-35.md) | — | open |
| T-1546 | [Dwarves shut outside when the way in is closed are not named](work/T-1546-shut-outside-not-named.md) | [play-test 35](../reports/audits/2026-12-24-playtest-35.md) | — | open |
| T-1547 | [Medics walk out one after another to the last one's body while the raiders stand by it](work/T-1547-medics-follow-each-other-out.md) | [play-test 35](../reports/audits/2026-12-24-playtest-35.md) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
