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
| T-1419 | [Pin the threat numbers: 18's table, the schedule rows, cavern monsters and morale](work/T-1419-pin-threat-numbers.md) | [unmeasured spec numbers 2](../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) | — | open |
| T-1420 | [Pin the combat numbers: 16's table and the hit, parry, cooldown and training terms](work/T-1420-pin-combat-numbers.md) | [unmeasured spec numbers 2](../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) | — | open |
| T-1421 | [Pin the health numbers: 17's table, healing, infection, treatment and the environment's damage](work/T-1421-pin-health-numbers.md) | [unmeasured spec numbers 2](../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) | — | open |
| T-1422 | [Pin the mood and needs numbers: 15's table, the tiers, the reliefs and the standing thoughts](work/T-1422-pin-mood-and-needs-numbers.md) | [unmeasured spec numbers 2](../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) | — | open |
| T-1423 | [Pin the rot, miasma, blasting and generation numbers of 13 and 03](work/T-1423-pin-items-and-terrain-numbers.md) | [unmeasured spec numbers 2](../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) | — | open |
| T-1424 | [Pin the room value, quality roll and workshop numbers of 14 and 12](work/T-1424-pin-rooms-and-workshop-numbers.md) | [unmeasured spec numbers 2](../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) | — | open |
| T-1425 | [Mirror tests for the tuning tables of 09, 19, 20, 21 and 22, and pins for the trade and immigration numbers no test names](work/T-1425-mirror-tests-for-the-other-tables.md) | [unmeasured spec numbers 2](../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) | — | open |
| T-1457 | [In glyph mode a wolf pack hunting the fort is grey `W`s in the forest, and nothing finds it](work/T-1457-glyph-hunting-wolves-look-like-stumps.md) | [play-test 30](../reports/audits/2026-12-22-playtest-30.md) | — | blocked (owner's pick of the mock-ups: asked 2026-12-22) |
| T-1458 | [In glyph mode a tomb is a flat grey block: its coffins and stones are drawn grey on grey](work/T-1458-glyph-tomb-tint-hides-coffins.md) | [play-test 30](../reports/audits/2026-12-22-playtest-30.md) | — | blocked (owner's pick of the mock-ups: asked 2026-12-22) |
| T-1468 | [The gallery's hatch is owed only once the gallery is closed: a siege soon after finds its stair open](work/T-1468-gallery-hatch-before-the-stair.md) | [src](archive/tasks/T-1466-gallery-wall-breach.md) | — | open |
| T-1469 | [The ladders, the catapult and the fliers make no sound](work/T-1469-siege-and-flier-sounds.md) | [features check 1222](https://github.com/antonbobkov/vibe-fortress-fable-5.1/actions/runs/51237477345) | — | open |
| T-1470 | [The sweep meets no catapult and no hunting flier](work/T-1470-sweep-meets-no-catapult-or-hunting-flier.md) | [features check 1222](https://github.com/antonbobkov/vibe-fortress-fable-5.1/actions/runs/51237477345) | — | open |
| T-1471 | [The fortress script's line opens for the starving with a captain at the stair's foot](work/T-1471-old-tunnel-and-starving-let-in.md) | [features check 1222](https://github.com/antonbobkov/vibe-fortress-fable-5.1/actions/runs/51237477345) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
