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
| T-1397 | [On grass, the graphical map's zone tints and chop marks all but vanish; a pasture cannot be seen](work/T-1397-iso-tints-on-grass.md) | [graphics parity 2](../reports/audits/2026-12-22-graphics-parity-2.md) | — | open (a look change: mock-ups first, for the owner's pick) |
| T-1398 | [Small, dark or green loose items are specks on grass at the default zoom](work/T-1398-iso-small-items-on-grass.md) | [graphics parity 2](../reports/audits/2026-12-22-graphics-parity-2.md) | — | open (a look change: mock-ups first, for the owner's pick) |
| T-1399 | [Hostile kits: "or" weapons are rolled one by one, and archers' jerkins, wooden and bone arrows and the tier-3 jerkin fallback are lost](work/T-1399-hostile-gear-kit-export.md) | [unmeasured spec numbers 2](../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) | — | open |
| T-1400 | [A cornered civilian stops fighting below half its blood: the animals' flee rule runs for dwarves](work/T-1400-civilians-drop-fight-at-half-blood.md) | [unmeasured spec numbers 2](../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) | — | open |
| T-1401 | [The restless dead rise too few, and anywhere outdoors instead of in the battlefield band](work/T-1401-restless-dead-count-and-place.md) | [unmeasured spec numbers 2](../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) | — | open |
| T-1402 | [Talk relief has no Thane bonus, no Ecstatic bonus and no Charm; Unhappy dwarves do not idle at the hearth](work/T-1402-talk-relief-modifiers.md) | [unmeasured spec numbers 2](../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) | — | open |
| T-1403 | [Mist and warm springs relieve no joy, and a test pins the joy a mist step leaves](work/T-1403-mist-relieves-no-joy.md) | [unmeasured spec numbers 2](../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) | — | open |
| T-1404 | [Only an exceptional or masterwork meal relieves joy, not a fine meal](work/T-1404-fine-meal-joy-quality.md) | [unmeasured spec numbers 2](../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) | — | open |
| T-1405 | [A Warden who is also the Thane gives no training bonus and leads no squad by default](work/T-1405-warden-held-with-thane.md) | [unmeasured spec numbers 2](../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) | — | open |
| T-1406 | [A hunter never gives up on quarry that runs out of sight; `HUNT_GIVE_UP_TICKS` is unused](work/T-1406-hunt-give-up-out-of-sight.md) | [unmeasured spec numbers 2](../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) | — | open |
| T-1407 | [A sleeper is hit in the head twice as often by blows, and blocks arrows as if awake](work/T-1407-sleeper-head-hits-and-blocks.md) | [unmeasured spec numbers 2](../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) | — | open |
| T-1408 | [Archery practice destroys a fifth of the bolts it shoots](work/T-1408-archery-practice-breaks-ammo.md) | [unmeasured spec numbers 2](../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) | — | open |
| T-1409 | [Flour in a bag never rots; the spec stops rot in bags for raw plants and seeds only](work/T-1409-flour-in-bags-never-rots.md) | [unmeasured spec numbers 2](../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) | — | open |
| T-1410 | [At peril 4 thieves never come in pairs](work/T-1410-peril4-thief-pairs.md) | [unmeasured spec numbers 2](../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) | — | open |
| T-1411 | [Grudges never fade; the grudge written lasts "2 days", and `GRUDGE_DAYS` (28) is unused](work/T-1411-grudges-never-fade.md) | [unmeasured spec numbers 2](../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) | — | open |
| T-1412 | [Embark prices: the seeds and the splints do not follow the catalog's price rule, and nothing checks it](work/T-1412-embark-prices-off-markup-rule.md) | [unmeasured spec numbers 2](../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) | — | open |
| T-1413 | [A paved floor counts in room value, and paving an engraved floor lowers it](work/T-1413-paved-floor-room-value.md) | [unmeasured spec numbers 2](../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) | — | open |
| T-1414 | [No skill-milestone thought at level 20: the system docs say 5, 10, 15 and 20, the thought table and the code stop at 15](work/T-1414-skill-milestone-level-20.md) | [unmeasured spec numbers 2](../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) | — | open |
| T-1415 | [The embark wagon comes apart in no time: its build time is 0 and `BUILD_BASE_TICKS` is never a default](work/T-1415-wagon-takedown-instant.md) | [unmeasured spec numbers 2](../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) | — | open |
| T-1416 | [Tuning constants that tune nothing: dead copies, literals in their place, and a cavern respawn at 24 tiles for 25](work/T-1416-tuning-constants-that-tune-nothing.md) | [unmeasured spec numbers 2](../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) | — | open |
| T-1417 | [Spec numbers behind the code: fifteen sentences that say what the game no longer does](work/T-1417-spec-numbers-behind-the-code.md) | [unmeasured spec numbers 2](../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) | — | open |
| T-1418 | [Spec rules with numbers that no code carries out](work/T-1418-spec-rules-with-no-code.md) | [unmeasured spec numbers 2](../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) | — | open |
| T-1419 | [Pin the threat numbers: 18's table, the schedule rows, cavern monsters and morale](work/T-1419-pin-threat-numbers.md) | [unmeasured spec numbers 2](../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) | — | open |
| T-1420 | [Pin the combat numbers: 16's table and the hit, parry, cooldown and training terms](work/T-1420-pin-combat-numbers.md) | [unmeasured spec numbers 2](../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) | — | open |
| T-1421 | [Pin the health numbers: 17's table, healing, infection, treatment and the environment's damage](work/T-1421-pin-health-numbers.md) | [unmeasured spec numbers 2](../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) | — | open |
| T-1422 | [Pin the mood and needs numbers: 15's table, the tiers, the reliefs and the standing thoughts](work/T-1422-pin-mood-and-needs-numbers.md) | [unmeasured spec numbers 2](../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) | — | open |
| T-1423 | [Pin the rot, miasma, blasting and generation numbers of 13 and 03](work/T-1423-pin-items-and-terrain-numbers.md) | [unmeasured spec numbers 2](../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) | — | open |
| T-1424 | [Pin the room value, quality roll and workshop numbers of 14 and 12](work/T-1424-pin-rooms-and-workshop-numbers.md) | [unmeasured spec numbers 2](../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) | — | open |
| T-1425 | [Mirror tests for the tuning tables of 09, 19, 20, 21 and 22, and pins for the trade and immigration numbers no test names](work/T-1425-mirror-tests-for-the-other-tables.md) | [unmeasured spec numbers 2](../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) | — | open |
| T-1426 | [Glyph mode: a key bar tooltip covers the open panel's last row](work/T-1426-keybar-tooltip-hides-panel-foot.md) | [UI sweep 2](../reports/audits/2026-12-22-ui-sweep-2.md) | — | open |
| T-1427 | [Facts cut with `»` at the sidebar's width (reasons, values, counts)](work/T-1427-facts-cut-at-sidebar-width.md) | [UI sweep 2](../reports/audits/2026-12-22-ui-sweep-2.md) | — | open |
| T-1428 | [The stock bar, Stocks, Orders and Military give one stock two different numbers](work/T-1428-stock-figures-read-alike.md) | [UI sweep 2](../reports/audits/2026-12-22-ui-sweep-2.md) | — | open |
| T-1429 | [Lists that read A to Z, then add later rows at the end](work/T-1429-lists-out-of-order.md) | [UI sweep 2](../reports/audits/2026-12-22-ui-sweep-2.md) | — | open |
| T-1430 | [Jobs: forty "Hunt deer · no worker" rows bury the list in a large fort](work/T-1430-jobs-hunts-flood-the-list.md) | [UI sweep 2](../reports/audits/2026-12-22-ui-sweep-2.md) | — | open |
| T-1431 | [Small wording fixes from UI sweep 2 (plurals, a category id in a sentence, bare keys)](work/T-1431-small-wording-fixes-1222.md) | [UI sweep 2](../reports/audits/2026-12-22-ui-sweep-2.md) | — | open |
| T-1432 | [Embark in glyph mode: the Presets list shows the dwarf card through it; the Items hint writes over the filter](work/T-1432-embark-glyph-overlaps.md) | [UI sweep 2](../reports/audits/2026-12-22-ui-sweep-2.md) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
