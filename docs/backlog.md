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
| T-1331 | [A craft-only quality curve, so a fine craft is worth more than a fine meal](work/T-1331-craft-quality-curve.md) | [src](archive/tasks/T-1314-stone-economy-cannot-grow.md) | — | open |
| T-1332 | [Stocks: fold the repeated level ("log ▾ log"), and Ctrl+A in the filter field](work/T-1332-stocks-tree-repeated-level.md) | [src](archive/tasks/T-1318-stocks-picker-no-marks.md) | — | open |
| T-1333 | [One offer of many wooden goods costs the Wildwood's standing for good](work/T-1333-wildwood-wood-offer-uncapped.md) | [src](archive/tasks/T-1313-standing-cannot-grow.md) | — | open |
| T-1344 | [The three-year script's barrels and logs after a keep order counts empty containers](work/T-1344-script-barrels-after-empties.md) | [src](archive/tasks/T-1317-barrels-stocked-but-none-empty.md) | — | open |
| T-1345 | [The Animals panel's `[p]` cycles pastures; a list and a "move all here" would be quicker](work/T-1345-pasture-picker-and-move-all.md) | [src](archive/tasks/T-1340-pasture-assignment-chores.md) | — | open |
| T-1346 | [The herd still starves in its first winter when nobody moves it; measure whether a cave pasture saves it](work/T-1346-herd-winter-outcome.md) | [src](archive/tasks/T-1336-herd-winter-unwarned.md) | — | open |
| T-1347 | [Seed p2-5 at shift 100 stalls at seven dwarves and keeps no hearth hall](work/T-1347-p2-5-shift-100-no-hearth-hall.md) | [src](archive/tasks/T-1306-p4-5-soldier-frozen-on-duty.md) | — | open |
| T-1348 | [At 4× in a late siege, the frame rate falls to 10 and held arrows move the view 2.7 s late](work/T-1348-siege-4x-frames-starved.md) | [play-test 25](../reports/audits/2026-12-17-playtest-25.md) | — | open |
| T-1349 | [With 71 zones, the Zones list shows 26, the wheel doesn't scroll it, and the hearth hall is 63 presses of Tab away](work/T-1349-zones-list-wheel-and-reach.md) | [play-test 25](../reports/audits/2026-12-17-playtest-25.md) | — | open |
| T-1350 | ["{dwarf} is wounded and needs care." in the log after a mass-casualty raid at 4×](work/T-1350-patient-placeholder-name.md) | [play-test 25](../reports/audits/2026-12-17-playtest-25.md) | — | open |
| T-1351 | [A legendary crafter's masterwork a day fills the log for years, with the beginner's hint each time](work/T-1351-masterwork-lines-flood.md) | [play-test 25](../reports/audits/2026-12-17-playtest-25.md) | — | open |
| T-1352 | [Decide: ten cave crawlers that can't reach the fortress stand as "!10" and "Active" for four years](work/T-1352-unreachable-cavern-hostiles-standing.md) | [play-test 25](../reports/audits/2026-12-17-playtest-25.md) | — | open |
| T-1353 | [Decide: a fortress of 80 can go seven years with no Thane and nothing says so; a tier whim says no way to meet it](work/T-1353-thane-vacant-unprompted.md) | [play-test 25](../reports/audits/2026-12-17-playtest-25.md) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
