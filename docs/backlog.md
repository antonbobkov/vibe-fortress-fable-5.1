# Backlog

Every open item, and nothing else. A row is added when an item is accepted and deleted in the commit that closes it; git is the history. How to pick up, work and close an item is in [`process/agent-workflow.md`](process/agent-workflow.md).

- **Id.** New items take the next free `T-1nn`. The older ids below (`U-`, `F-`, `C-`, `B-`) keep theirs until they close; nothing new gets one.
- **Source.** The audit, report or plan that produced the item. An item without a source is not accepted.
- **Needs.** Items that must be closed first. "—" means it can start now.
- **Status.** `open`, `in progress (who or which branch)`, or `blocked (why)`.

**Who has what (2026-10-11).** The cloud agent ([`../agents/cloud-agent.md`](../agents/cloud-agent.md)) stopped on 2026-10-11 after closing T-111, T-196, T-144, T-197, T-198, T-199 and T-212; its log is [`../reports/cloud-agent-log.md`](../reports/cloud-agent-log.md). Everything open is the local orchestrator's again.

| Id | Title | Source | Needs | Status |
|---|---|---|---|---|
| T-1367 | [The played fixture keeps a bandaging for a dwarf long gone, holding the wagon's cloth](work/T-1367-played-fixture-stale-bandaging.md) | [src](archive/tasks/T-1364-wolf-pack-hospital-bleeds.md) | — | open |
| T-1369 | [Jobs hear of an item destroyed in the dispatch a tick late](work/T-1369-dead-item-heard-a-tick-late.md) | [src](archive/tasks/T-1366-craft-job-holds-dead-item.md) | — | open |
| T-1370 | [A depot across the brook is placed with no word that no dwarf can reach it; its panel blames the trees](work/T-1370-depot-across-brook-no-dwarf-can-reach.md) | [play-test 27](../reports/audits/2026-12-19-playtest-27.md) | — | open |
| T-1372 | [An open trade session with an empty depot hides "the caravan leaves tomorrow", and the trade screen never says how long they stay](work/T-1372-open-trade-session-hides-caravan-leaving.md) | [play-test 27](../reports/audits/2026-12-19-playtest-27.md) | — | open |
| T-1373 | ["Bled to death: there was no bandage or cloth", with 5 cloth just outside the locked door](work/T-1373-bled-to-death-no-cloth-though-cloth-outside-door.md) | [play-test 27](../reports/audits/2026-12-19-playtest-27.md) | — | open |
| T-1375 | [Heat notes are back to front: the picker is silent in a 36°C desert summer, while the alert cries at a forest's 29°C noon](work/T-1375-heat-notes-silent-in-desert-loud-in-forest.md) | [play-test 27](../reports/audits/2026-12-19-playtest-27.md) | — | open |
| T-1376 | [Starving dwarves sit idle beside 204 ripe shrubs: the tip points to one-shot gathering, not the Gather zone](work/T-1376-starving-tip-points-to-one-shot-gather.md) | [play-test 27](../reports/audits/2026-12-19-playtest-27.md) | — | open |
| T-1377 | ["146 goods wait: no stockpile" for a whole year, beside a stockpile that takes nothing](work/T-1377-goods-wait-line-hides-nothing-stockpile.md) | [play-test 27](../reports/audits/2026-12-19-playtest-27.md) | — | open |
| T-1378 | [Marking "seed" for trade sells every turnip seed the farm plot is set to sow, with no word](work/T-1378-trade-sells-farm-seeds-unwarned.md) | [play-test 27](../reports/audits/2026-12-19-playtest-27.md) | — | open |
| T-1379 | ["Carries no ammunition for the hunt" while the top bar says Ammo 32: the bolts lie where they fell](work/T-1379-ammo-count-includes-lost-bolts.md) | [play-test 27](../reports/audits/2026-12-19-playtest-27.md) | — | open |
| T-1380 | [The food probe's two sheep starve in year-two spring](work/T-1380-food-probe-sheep-starve-y2-spring.md) | [src](archive/tasks/T-1371-herd-starves-in-pasture-before-hall.md) | — | open |
| T-1381 | [The Thane's whim asks for what the fort is short of](work/T-1381-thane-whim-asks-what-you-lack.md) | [owner](fun-features.md) | — | open |
| T-1382 | [The game pauses at the first death of a fight, not at every death](work/T-1382-death-pause-once-per-fight.md) | [owner](fun-features.md) | — | open |
| T-1383 | [Snow falls only near freezing; rain above](work/T-1383-snow-only-near-freezing.md) | [owner](fun-features.md) | — | open |
| T-1384 | [A lightning fire gets a short note with a jump to it](work/T-1384-lightning-fire-note.md) | [owner](fun-features.md) | — | open |
| T-1385 | [An island map keeps at least one land edge; no sand landings](work/T-1385-island-keeps-a-land-edge.md) | [owner](fun-features.md) | — | open |
| T-1388 | [Upgrade Vitest 2 → 5 to clear the last npm audit advisories](work/T-1388-vitest-5-upgrade.md) | [src](archive/tasks/T-1387-npm-audit-safe-fixes.md) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
