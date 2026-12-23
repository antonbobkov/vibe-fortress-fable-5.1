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
| T-1473 | ["Every dwarf is outside the locked gate" while every dwarf is inside: a courtyard gate is judged by the hearth's x and y alone](work/T-1473-shut-out-line-wrong-side.md) | [play-test 31](../reports/audits/2026-12-23-playtest-31.md) | — | open |
| T-1474 | [The catapult's throw and the eagle's dive cry are out of hearing from the level they are watched on](work/T-1474-siege-and-eagle-sounds-out-of-hearing.md) | [play-test 31](../reports/audits/2026-12-23-playtest-31.md) | — | open |
| T-1475 | [A roost's bats never rest: a cave crawler sealed in the rock a level below startles them all season](work/T-1475-bats-startled-through-rock.md) | [play-test 31](../reports/audits/2026-12-23-playtest-31.md) | — | open |
| T-1476 | [Half of the land sites have no bat roost, so half of all forts never meet a bat](work/T-1476-half-of-sites-no-roost.md) | [play-test 31](../reports/audits/2026-12-23-playtest-31.md) | — | blocked (owner's pick: asked 2026-12-23) |
| T-1477 | [Walls planned over the drop of a slope wait "no path", and the advice blames water, a locked door or undug rock](work/T-1477-wall-over-air-no-path-advice.md) | [play-test 31](../reports/audits/2026-12-23-playtest-31.md) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
