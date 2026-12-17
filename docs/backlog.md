# Backlog

Every open item, and nothing else. A row is added when an item is accepted and deleted in the commit that closes it; git is the history. How to pick up, work and close an item is in [`process/agent-workflow.md`](process/agent-workflow.md).

- **Id.** New items take the next free `T-1nn`. The older ids below (`U-`, `F-`, `C-`, `B-`) keep theirs until they close; nothing new gets one.
- **Source.** The audit, report or plan that produced the item. An item without a source is not accepted.
- **Needs.** Items that must be closed first. "—" means it can start now.
- **Status.** `open`, `in progress (who or which branch)`, or `blocked (why)`.

**Who has what (2026-10-11).** The cloud agent ([`../agents/cloud-agent.md`](../agents/cloud-agent.md)) stopped on 2026-10-11 after closing T-111, T-196, T-144, T-197, T-198, T-199 and T-212; its log is [`../reports/cloud-agent-log.md`](../reports/cloud-agent-log.md). Everything open is the local orchestrator's again.

| Id | Title | Source | Needs | Status |
|---|---|---|---|---|
| T-1257 | [Decide: a planting job takes one seed, not the whole stack](work/T-1257-plant-job-one-seed.md) | [src](archive/tasks/T-1252-plot-scan-counts-reserved-seeds-twice.md) | — | open |
| T-1306 | [On `three-years-p4-5` at shift 0 a soldier stands two days on duty with thirst 99](work/T-1306-p4-5-soldier-frozen-on-duty.md) | [src](archive/tasks/T-1291-owner-barrels-default.md) | — | open |
| T-1308 | [A dwarf hurt in the raiders' line of fire lies there until the shooting stops](work/T-1308-wounded-left-in-line-of-fire.md) | [src](archive/tasks/T-1294-shelter-in-archers-line-of-fire.md) | — | open |
| T-1309 | [The release build's cold atlas build runs over its 1,500 ms budget on Measure](work/T-1309-atlas-cold-build-over-budget.md) | [src](archive/tasks/T-1287-magma-reads-as-wallpaper.md) | — | open |
| T-1310 | [A caravan left untraded twice, with no word that it was going](work/T-1310-caravan-leaves-untraded-silently.md) | [play-test 22](../reports/audits/2026-12-17-playtest-22.md) | — | open |
| T-1311 | [The Wildwood's "We do not care for wooden things" comes after the −20, not before](work/T-1311-wildwood-wood-warning-after-offence.md) | [play-test 22](../reports/audits/2026-12-17-playtest-22.md) | — | open |
| T-1312 | [The trade screen drops quality from row names, so two "6 andesite amulets" rows differ two to one](work/T-1312-trade-rows-hide-quality.md) | [play-test 22](../reports/audits/2026-12-17-playtest-22.md) | — | open |
| T-1313 | [Standing with a people cannot grow: a year's trade earns +1, the yearly drift takes it back](work/T-1313-standing-cannot-grow.md) | [play-test 22](../reports/audits/2026-12-17-playtest-22.md) | — | open |
| T-1314 | [A stone-and-food fortress cannot trade its way up: crafts at 3 ☼, an anvil at 270 ☼](work/T-1314-stone-economy-cannot-grow.md) | [play-test 22](../reports/audits/2026-12-17-playtest-22.md) | — | open |
| T-1315 | [Caravan cages don't say what animal they hold, and the merchants' animals starve in our log](work/T-1315-caravan-cages-hide-animals.md) | [play-test 22](../reports/audits/2026-12-17-playtest-22.md) | — | open |
| T-1316 | [Esc (Hide) on the trade screen forgets the marked quantities; "A fair offer." hides an empty or overpaid offer](work/T-1316-trade-hide-drops-marks.md) | [play-test 22](../reports/audits/2026-12-17-playtest-22.md) | — | open |
| T-1317 | ["Barrel ≥30 · stocked (39)" while the still waits for an empty barrel; food rots outside barrels](work/T-1317-barrels-stocked-but-none-empty.md) | [play-test 22](../reports/audits/2026-12-17-playtest-22.md) | — | open |
| T-1318 | [The move-to-depot picker shows nothing on picked rows, and a click doesn't move its cursor](work/T-1318-stocks-picker-no-marks.md) | [play-test 22](../reports/audits/2026-12-17-playtest-22.md) | — | open |
| T-1319 | [Graphics mode stalls for 0.2–4 s at a time in the first season, gone by Year 3](work/T-1319-graphics-stalls-first-season.md) | [play-test 22](../reports/audits/2026-12-17-playtest-22.md) | — | open |
| T-1320 | [A dig box over a planned stair silently replaces the stair, and the hall below is cut off](work/T-1320-dig-box-overwrites-stairs.md) | [play-test 22](../reports/audits/2026-12-17-playtest-22.md) | — | open |
| T-1321 | [On the world map filter, clicking [-] on a range row raises the value](work/T-1321-world-filter-minus-raises.md) | [play-test 22](../reports/audits/2026-12-17-playtest-22.md) | — | open |
| T-1322 | [The Civilizations panel's requests editor stays open after the panel closes, and then takes the panel's keys](work/T-1322-civ-requests-editor-stays-open.md) | [play-test 22](../reports/audits/2026-12-17-playtest-22.md) | — | open |
| T-1323 | [A brew order turns the embark's food into drink, and the first word comes at 8 food](work/T-1323-brew-order-eats-embark-food.md) | [play-test 23](../reports/audits/2026-12-17-playtest-23.md) | — | open |
| T-1324 | [A cloth pallet's build takes the cloth kept for wounds](work/T-1324-pallet-build-takes-kept-cloth.md) | [play-test 23](../reports/audits/2026-12-17-playtest-23.md) | — | open |
| T-1325 | [Ground a level down looks like the level in view, and clicks there say "Open space"](work/T-1325-lower-ground-reads-as-level.md) | [play-test 23](../reports/audits/2026-12-17-playtest-23.md) | — | open |
| T-1326 | [A kill order sends an unarmed squad at a boar without a word](work/T-1326-kill-order-unarmed-squad.md) | [play-test 23](../reports/audits/2026-12-17-playtest-23.md) | — | open |
| T-1327 | [Help › Start's steps 4 and 6 lead to orders that wait or harm](work/T-1327-start-help-steps-blocked.md) | [play-test 23](../reports/audits/2026-12-17-playtest-23.md) | — | open |
| T-1328 | [The world setup and world map leave most of a 1920 × 1080 screen empty](work/T-1328-front-screens-small-at-1080.md) | [play-test 23](../reports/audits/2026-12-17-playtest-23.md) | — | open |
| T-1329 | [A click with a zone tool makes a one-tile zone, while dig takes two clicks](work/T-1329-zone-click-makes-one-tile.md) | [play-test 23](../reports/audits/2026-12-17-playtest-23.md) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
