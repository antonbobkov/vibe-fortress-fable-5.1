# Backlog

Every open item, and nothing else. A row is added when an item is accepted and deleted in the commit that closes it; git is the history. How to pick up, work and close an item is in [`process/agent-workflow.md`](process/agent-workflow.md).

- **Id.** New items take the next free `T-1nn`. The older ids below (`U-`, `F-`, `C-`, `B-`) keep theirs until they close; nothing new gets one.
- **Source.** The audit, report or plan that produced the item. An item without a source is not accepted.
- **Needs.** Items that must be closed first. "—" means it can start now.
- **Status.** `open`, `in progress (who or which branch)`, or `blocked (why)`.

**Who has what (2026-10-11).** The cloud agent ([`../agents/cloud-agent.md`](../agents/cloud-agent.md)) stopped on 2026-10-11 after closing T-111, T-196, T-144, T-197, T-198, T-199 and T-212; its log is [`../reports/cloud-agent-log.md`](../reports/cloud-agent-log.md). Everything open is the local orchestrator's again.

| Id | Title | Source | Needs | Status |
|---|---|---|---|---|
| T-865 | [The player can set a squad to `hold`](work/T-865-squad-hold-command.md) | [T-845](archive/tasks/T-845-breach-one-at-a-time.md) | — | open |
| T-870 | [The Gloam powder crew packs against a raised drawbridge](work/T-870-powder-bridge-face.md) | [T-826](archive/tasks/T-826-siege-breakers-powder-crew.md) | — | open |
| T-871 | [A dwarf stands idle in a fight for two days on three-years-p4-2](work/T-871-frozen-fighter-p4-2.md) | [T-867](archive/tasks/T-867-placebo-calibration.md) | — | open |
| T-872 | [The three-year script cannot put its gate back after breakers took the gatehouse floor](work/T-872-gatehouse-lost-to-breakers.md) | [T-827](archive/tasks/T-827-siege-breakers-pacing.md) | — | open |
| T-873 | [The siege breakers' six-year cost at peril 4](work/T-873-breakers-p4-six-year-cost.md) | [T-827](archive/tasks/T-827-siege-breakers-pacing.md) | — | open |
| T-874 | [A gate wall lost late in a siege fails the T-156 witness on three-years-p4-2](work/T-874-gate-wall-blast-witness.md) | [T-868](archive/tasks/T-868-haul-follows-moved-container.md) | — | open |
| T-875 | [The script's cave farm strip is rejected as `bad_zone_tiles` on three-years-p4-5 (master)](work/T-875-cave-strip-zone-rejected.md) | [T-868](archive/tasks/T-868-haul-follows-moved-container.md) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
