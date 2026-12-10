# Backlog

Every open item, and nothing else. A row is added when an item is accepted and deleted in the commit that closes it; git is the history. How to pick up, work and close an item is in [`process/agent-workflow.md`](process/agent-workflow.md).

- **Id.** New items take the next free `T-1nn`. The older ids below (`U-`, `F-`, `C-`, `B-`) keep theirs until they close; nothing new gets one.
- **Source.** The audit, report or plan that produced the item. An item without a source is not accepted.
- **Needs.** Items that must be closed first. "—" means it can start now.
- **Status.** `open`, `in progress (who or which branch)`, or `blocked (why)`.

**Who has what (2026-10-11).** The cloud agent ([`../agents/cloud-agent.md`](../agents/cloud-agent.md)) stopped on 2026-10-11 after closing T-111, T-196, T-144, T-197, T-198, T-199 and T-212; its log is [`../reports/cloud-agent-log.md`](../reports/cloud-agent-log.md). Everything open is the local orchestrator's again.

| Id | Title | Source | Needs | Status |
|---|---|---|---|---|
| T-924 | [homestead_year sends its work orders unchecked](work/T-924-homestead-orders-unchecked.md) | [T-915](archive/tasks/T-915-waiting-haul-holds-slot.md) | — | open |
| T-1051 | [The frames after a turn, a level change or a light step within 8 ms, with margin for a hauled item](work/T-1051-iso-new-view-frames.md) | [T-968](archive/tasks/T-968-iso-frame-budget.md) | — | open |
| T-1090 | [The graphical map's frame at 4× on the reference fortress](work/T-1090-iso-frame-at-4x.md) | [T-1051](work/T-1051-iso-new-view-frames.md) | — | open |
| T-1096 | [A channel's miner steps off into a nook the channel shuts off](work/T-1096-channel-step-off-into-nook.md) | [T-1089](archive/tasks/T-1089-p4-1-dwarf-shut-in-south.md) | — | open |
| T-1104 | [Water deep enough to drown in is drawn as water a dwarf can wade](work/T-1104-iso-drowning-water-looks-wadeable.md) | [src](../reports/audits/2026-12-10-graphics-playtest-3.md) | — | open |
| T-1105 | [A tantrum leaves no mark on the map: the chair just vanishes, the sulker looks like everyone else](work/T-1105-iso-sulk-leaves-no-mark.md) | [src](../reports/audits/2026-12-10-graphics-playtest-3.md) | — | open |
| T-1106 | [What a dwarf carries is not drawn: a burial is a dwarf walking empty-handed to a coffin](work/T-1106-iso-carried-goods-and-bodies.md) | [src](../reports/audits/2026-12-10-graphics-playtest-3.md) | — | open |
| T-1107 | [A ward is a faint wash after its dome fades, and a hex it stops looks like one that hurt](work/T-1107-iso-ward-faint-and-held-hex.md) | [src](../reports/audits/2026-12-10-graphics-playtest-3.md) | — | open |
| T-1108 | [Look on a fighter says "Attacking" but not whom; the map says it only by who stands beside whom](work/T-1108-gui-look-names-the-foe.md) | [src](../reports/audits/2026-12-10-graphics-playtest-3.md) | — | open |
| T-1109 | [Raiders' name tags are cut by the feed's cards](work/T-1109-gui-raider-tags-under-cards.md) | [src](../reports/audits/2026-12-10-graphics-playtest-3.md) | — | open |
| T-1110 | [The graphics screenshot draws the old level after the level keys](work/T-1110-tool-screen-level-keys-stale.md) | [src](../reports/audits/2026-12-10-graphics-playtest-3.md) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
