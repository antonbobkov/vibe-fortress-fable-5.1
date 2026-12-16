# Backlog

Every open item, and nothing else. A row is added when an item is accepted and deleted in the commit that closes it; git is the history. How to pick up, work and close an item is in [`process/agent-workflow.md`](process/agent-workflow.md).

- **Id.** New items take the next free `T-1nn`. The older ids below (`U-`, `F-`, `C-`, `B-`) keep theirs until they close; nothing new gets one.
- **Source.** The audit, report or plan that produced the item. An item without a source is not accepted.
- **Needs.** Items that must be closed first. "—" means it can start now.
- **Status.** `open`, `in progress (who or which branch)`, or `blocked (why)`.

**Who has what (2026-10-11).** The cloud agent ([`../agents/cloud-agent.md`](../agents/cloud-agent.md)) stopped on 2026-10-11 after closing T-111, T-196, T-144, T-197, T-198, T-199 and T-212; its log is [`../reports/cloud-agent-log.md`](../reports/cloud-agent-log.md). Everything open is the local orchestrator's again.

| Id | Title | Source | Needs | Status |
|---|---|---|---|---|
| T-1229 | [Four Benches, step 6: a measured three-year run with studies, and tuning the numbers](work/T-1229-four-benches-measure.md) | [src](archive/tasks/T-1225-four-benches-core.md) | — | open |
| T-1231 | [A party's brought workshops are known from the arrival, not from the first tick](work/T-1231-brought-at-arrival.md) | [src](archive/tasks/T-1230-four-benches-embark-screen.md) | — | open |
| T-1240 | [A space typed in Add order's Find runs time](work/T-1240-order-find-space-runs-time.md) | [play-test 14](../reports/audits/2026-12-15-playtest-14.md) | — | open |
| T-1241 | [In graphics mode a workshop panel or the Build list throws the map 290 px left](work/T-1241-gfx-beside-panel-moves-map.md) | [play-test 14](../reports/audits/2026-12-15-playtest-14.md) | — | open |
| T-1242 | [Embark skill rows re-sort under the pointer between two clicks on `+`](work/T-1242-embark-skill-rows-move-under-pointer.md) | [play-test 14](../reports/audits/2026-12-15-playtest-14.md) | — | open |
| T-1243 | [The kiln's study asks for "1 load or block"](work/T-1243-kiln-trial-says-load.md) | [play-test 14](../reports/audits/2026-12-15-playtest-14.md) | — | open |
| T-1244 | [The site panel says a site "lacks" wood or stone it plainly has](work/T-1244-site-lacks-reads-as-missing.md) | [play-test 14](../reports/audits/2026-12-15-playtest-14.md) | — | open |
| T-1245 | [After one `Esc` too many, `Space` does nothing in the game menu](work/T-1245-game-menu-space-runs-time.md) | [play-test 14](../reports/audits/2026-12-15-playtest-14.md) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
