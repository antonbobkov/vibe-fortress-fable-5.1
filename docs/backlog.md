# Backlog

Every open item, and nothing else. A row is added when an item is accepted and deleted in the commit that closes it; git is the history. How to pick up, work and close an item is in [`process/agent-workflow.md`](process/agent-workflow.md).

- **Id.** New items take the next free `T-1nn`. The older ids below (`U-`, `F-`, `C-`, `B-`) keep theirs until they close; nothing new gets one.
- **Source.** The audit, report or plan that produced the item. An item without a source is not accepted.
- **Needs.** Items that must be closed first. "—" means it can start now.
- **Status.** `open`, `in progress (who or which branch)`, or `blocked (why)`.

**Who has what (2026-10-11).** The cloud agent ([`../agents/cloud-agent.md`](../agents/cloud-agent.md)) stopped on 2026-10-11 after closing T-111, T-196, T-144, T-197, T-198, T-199 and T-212; its log is [`../reports/cloud-agent-log.md`](../reports/cloud-agent-log.md). Everything open is the local orchestrator's again.

| Id | Title | Source | Needs | Status |
|---|---|---|---|---|
| T-1222 | [At 1920 × 1080 the side panel takes 45% of the screen and is mostly empty](work/T-1222-gfx-side-panel-wide-and-empty.md) | [play-test 12](../reports/audits/2026-12-14-playtest-12.md) | — | open |
| T-1224 | [On `three-years-p2-4` at shift 0 a soldier stands two days at a surface post with thirst 100](work/T-1224-p2-4-soldier-frozen-at-surface-post.md) | [src](archive/tasks/T-1215-fixture-grows-for-its-population.md) | — | open |
| T-1226 | [Four Benches, step 3: studies in the build menu and the workshop panel, in both modes](work/T-1226-four-benches-ui.md) | [src](archive/tasks/T-1225-four-benches-core.md) | — | open |
| T-1227 | [Four Benches, step 4: new fortresses start with studies, and six new migrant professions](work/T-1227-four-benches-embark.md) | [src](archive/tasks/T-1225-four-benches-core.md) | — | open |
| T-1228 | [Four Benches, step 5: hints and the tutorial for studies](work/T-1228-four-benches-hints.md) | [src](archive/tasks/T-1225-four-benches-core.md) | — | open |
| T-1229 | [Four Benches, step 6: a measured three-year run with studies, and tuning the numbers](work/T-1229-four-benches-measure.md) | [src](archive/tasks/T-1225-four-benches-core.md) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
