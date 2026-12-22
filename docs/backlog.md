# Backlog

Every open item, and nothing else. A row is added when an item is accepted and deleted in the commit that closes it; git is the history. How to pick up, work and close an item is in [`process/agent-workflow.md`](process/agent-workflow.md).

- **Id.** New items take the next free `T-1nn`. The older ids below (`U-`, `F-`, `C-`, `B-`) keep theirs until they close; nothing new gets one.
- **Source.** The audit, report or plan that produced the item. An item without a source is not accepted.
- **Needs.** Items that must be closed first. "—" means it can start now.
- **Status.** `open`, `in progress (who or which branch)`, or `blocked (why)`.

**Who has what (2026-10-11).** The cloud agent ([`../agents/cloud-agent.md`](../agents/cloud-agent.md)) stopped on 2026-10-11 after closing T-111, T-196, T-144, T-197, T-198, T-199 and T-212; its log is [`../reports/cloud-agent-log.md`](../reports/cloud-agent-log.md). Everything open is the local orchestrator's again.

| Id | Title | Source | Needs | Status |
|---|---|---|---|---|
| T-1375 | [Heat notes are back to front: the picker is silent in a 36°C desert summer, while the alert cries at a forest's 29°C noon](work/T-1375-heat-notes-silent-in-desert-loud-in-forest.md) | [play-test 27](../reports/audits/2026-12-19-playtest-27.md) | — | open |
| T-1376 | [Starving dwarves sit idle beside 204 ripe shrubs: the tip points to one-shot gathering, not the Gather zone](work/T-1376-starving-tip-points-to-one-shot-gather.md) | [play-test 27](../reports/audits/2026-12-19-playtest-27.md) | — | open |
| T-1377 | ["146 goods wait: no stockpile" for a whole year, beside a stockpile that takes nothing](work/T-1377-goods-wait-line-hides-nothing-stockpile.md) | [play-test 27](../reports/audits/2026-12-19-playtest-27.md) | — | open |
| T-1379 | ["Carries no ammunition for the hunt" while the top bar says Ammo 32: the bolts lie where they fell](work/T-1379-ammo-count-includes-lost-bolts.md) | [play-test 27](../reports/audits/2026-12-19-playtest-27.md) | — | open |
| T-1380 | [The food probe's two sheep starve in year-two spring](work/T-1380-food-probe-sheep-starve-y2-spring.md) | [src](archive/tasks/T-1371-herd-starves-in-pasture-before-hall.md) | — | open |
| T-1389 | [The food the party brings rots within its first month, on every site](work/T-1389-embark-food-rots-in-first-month.md) | [play-test 28](../reports/audits/2026-12-22-playtest-28.md) | — | open |
| T-1390 | [After a fight's first-death pause, a rout runs on unpaused until most of the fort is dead](work/T-1390-rout-after-first-death-pause.md) | [play-test 28](../reports/audits/2026-12-22-playtest-28.md) | — | blocked (owner's pick: asked 2026-12-22) |
| T-1391 | [A caravan waiting at the edge for a depot leaves after three days with no warning and no deadline](work/T-1391-caravan-at-edge-leaves-unwarned.md) | [play-test 28](../reports/audits/2026-12-22-playtest-28.md) | — | open |
| T-1392 | [A bridge floor whose far end is a tree goes nowhere, and nothing names the tree](work/T-1392-bridge-lands-on-a-tree.md) | [play-test 28](../reports/audits/2026-12-22-playtest-28.md) | — | open |
| T-1393 | ["No hospital" nags a new fortress from Day 2 when an earlier fortress of the session had a patient](work/T-1393-hospital-alert-carries-over-to-next-fortress.md) | [play-test 28](../reports/audits/2026-12-22-playtest-28.md) | — | open |
| T-1394 | [In a young fort the Thane wishes for the same fine table and chair every season](work/T-1394-thane-whim-same-every-season.md) | [play-test 28](../reports/audits/2026-12-22-playtest-28.md) | — | open |
| T-1395 | [perf_reference: system 10 is over its 0.5 ms allocation on the played fortress](work/T-1395-perf-reference-system-10-over-allocation.md) | [src](archive/tasks/T-1388-vitest-5-upgrade.md) | — | open |
| T-1396 | [ci.yml's unit shard 3 ran 20 minutes under Vitest 5, against 12 under Vitest 2](work/T-1396-ci-shard-3-slower-under-vitest-5.md) | [src](archive/tasks/T-1388-vitest-5-upgrade.md) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
