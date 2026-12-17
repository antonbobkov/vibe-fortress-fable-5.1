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
| T-1317 | ["Barrel ≥30 · stocked (39)" while the still waits for an empty barrel; food rots outside barrels](work/T-1317-barrels-stocked-but-none-empty.md) | [play-test 22](../reports/audits/2026-12-17-playtest-22.md) | — | open |
| T-1319 | [Graphics mode stalls for 0.2–4 s at a time in the first season, gone by Year 3](work/T-1319-graphics-stalls-first-season.md) | [play-test 22](../reports/audits/2026-12-17-playtest-22.md) | — | open |
| T-1323 | [A brew order turns the embark's food into drink, and the first word comes at 8 food](work/T-1323-brew-order-eats-embark-food.md) | [play-test 23](../reports/audits/2026-12-17-playtest-23.md) | — | open |
| T-1324 | [A cloth pallet's build takes the cloth kept for wounds](work/T-1324-pallet-build-takes-kept-cloth.md) | [play-test 23](../reports/audits/2026-12-17-playtest-23.md) | — | open |
| T-1326 | [A kill order sends an unarmed squad at a boar without a word](work/T-1326-kill-order-unarmed-squad.md) | [play-test 23](../reports/audits/2026-12-17-playtest-23.md) | — | open |
| T-1327 | [Help › Start's steps 4 and 6 lead to orders that wait or harm](work/T-1327-start-help-steps-blocked.md) | [play-test 23](../reports/audits/2026-12-17-playtest-23.md) | — | open |
| T-1329 | [A click with a zone tool makes a one-tile zone, while dig takes two clicks](work/T-1329-zone-click-makes-one-tile.md) | [play-test 23](../reports/audits/2026-12-17-playtest-23.md) | — | open |
| T-1331 | [A craft-only quality curve, so a fine craft is worth more than a fine meal](work/T-1331-craft-quality-curve.md) | [src](archive/tasks/T-1314-stone-economy-cannot-grow.md) | — | open |
| T-1332 | [Stocks: fold the repeated level ("log ▾ log"), and Ctrl+A in the filter field](work/T-1332-stocks-tree-repeated-level.md) | [src](archive/tasks/T-1318-stocks-picker-no-marks.md) | — | open |
| T-1333 | [One offer of many wooden goods costs the Wildwood's standing for good](work/T-1333-wildwood-wood-offer-uncapped.md) | [src](archive/tasks/T-1313-standing-cannot-grow.md) | — | open |
| T-1334 | [Moving the map and changing level are slow on a strong computer](work/T-1334-perf-pan-and-level.md) | owner, 2026-12-17 | — | open |
| T-1335 | [A pasture's "Feeds N" runs out within a season, and breeding grows the herd past it](work/T-1335-pasture-feeds-overstated.md) | [play-test 24](../reports/audits/2026-12-17-playtest-24.md) | — | open |
| T-1336 | [Grazers starve every winter, and the warning comes once, late, and with no way out](work/T-1336-herd-winter-unwarned.md) | [play-test 24](../reports/audits/2026-12-17-playtest-24.md) | — | open |
| T-1337 | [Farmers replant after a late harvest, and frost kills the crop and its last seeds](work/T-1337-late-replant-frost-kills-seed-line.md) | [play-test 24](../reports/audits/2026-12-17-playtest-24.md) | — | open |
| T-1338 | [Decide: a farm can never outgrow the embark's seeds, and nothing says where more come from](work/T-1338-seeds-cap-farm-size.md) | [play-test 24](../reports/audits/2026-12-17-playtest-24.md) | — | open |
| T-1339 | [The crop picker and plot panel don't say how long a crop takes, what it gives, or what fertilizer does](work/T-1339-crop-picker-no-growth-info.md) | [play-test 24](../reports/audits/2026-12-17-playtest-24.md) | — | open |
| T-1340 | [Every newborn needs a pasture by hand, and [p] re-sorts the list under the cursor](work/T-1340-pasture-assignment-chores.md) | [play-test 24](../reports/audits/2026-12-17-playtest-24.md) | — | open |
| T-1341 | [With a food surplus, rot and miasma alerts fill the log all game](work/T-1341-food-surplus-rot-alerts.md) | [play-test 24](../reports/audits/2026-12-17-playtest-24.md) | — | open |
| T-1342 | [A brook-side fishing zone never fished, and only the Jobs panel said why](work/T-1342-fishing-zone-no-path-silent.md) | [play-test 24](../reports/audits/2026-12-17-playtest-24.md) | — | open |
| T-1343 | [A resting dwarf sometimes turns on the spot: keep it, as a little dance](work/T-1343-idle-dwarf-twirl.md) | owner, 2026-12-17 | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
