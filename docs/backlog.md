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
| T-982 | [Two peril-4 fortresses lose a dozen or more dwarves to need deaths at the end of Year 3](work/T-982-need-death-collapses.md) | [T-910](archive/tasks/T-910-items-shut-in-under-furniture.md) | — | open |
| T-1051 | [The frames after a turn, a level change or a light step within 8 ms, with margin for a hauled item](work/T-1051-iso-new-view-frames.md) | [T-968](archive/tasks/T-968-iso-frame-budget.md) | — | open |
| T-1054 | [The canvas backend's kept layers held to the presentation's memory budget](work/T-1054-iso-layer-canvas-bytes.md) | [T-1052](archive/tasks/T-1052-iso-atlas-memory.md) | — | open |
| T-1059 | [Dusk and dawn switch the whole map's light in one frame](work/T-1059-iso-dusk-pop.md) | [graphics play-test](../reports/audits/2026-12-10-graphics-playtest.md) | — | open |
| T-1060 | [A storm by day looks like a sunny day with a few drops](work/T-1060-iso-storm-by-day.md) | [graphics play-test](../reports/audits/2026-12-10-graphics-playtest.md) | — | open |
| T-1061 | [Rivers flicker between navy and bright blue in square blocks](work/T-1061-iso-river-band-flicker.md) | [graphics play-test](../reports/audits/2026-12-10-graphics-playtest.md) | — | open |
| T-1062 | [Two hours of rain turn the whole meadow to brown mud at once](work/T-1062-iso-mud-swallows-grass.md) | [graphics play-test](../reports/audits/2026-12-10-graphics-playtest.md) | — | open |
| T-1063 | [Snow falls and melts in 16-tile squares with ruler-straight edges](work/T-1063-iso-snow-chunk-squares.md) | [graphics play-test](../reports/audits/2026-12-10-graphics-playtest.md) | — | open |
| T-1064 | [Trees and shrubs stay summer-green on fresh snow](work/T-1064-iso-plants-under-snow.md) | [graphics play-test](../reports/audits/2026-12-10-graphics-playtest.md) | — | open |
| T-1065 | [Dwarves vanish behind the wagon, workshops and trees](work/T-1065-iso-occluded-silhouettes.md) | [graphics play-test](../reports/audits/2026-12-10-graphics-playtest.md) | — | open |
| T-1066 | [Fog is a regular screen-door pattern over the whole surface](work/T-1066-iso-fog-screen-door.md) | [graphics play-test](../reports/audits/2026-12-10-graphics-playtest.md) | — | open |
| T-1067 | [A fallen dwarf reads as a red smear with a stick](work/T-1067-iso-fallen-dwarf-unreadable.md) | [graphics play-test](../reports/audits/2026-12-10-graphics-playtest.md) | — | open |
| T-1068 | [Caravan elves seen from behind look like green bottles](work/T-1068-iso-elves-from-behind.md) | [graphics play-test](../reports/audits/2026-12-10-graphics-playtest.md) | — | open |
| T-1069 | [The grass is a quilt of hard-edged squares](work/T-1069-iso-grass-quilt.md) | [graphics play-test](../reports/audits/2026-12-10-graphics-playtest.md) | — | open |
| T-1070 | [Cut rock tops stay daylight-bright at night](work/T-1070-iso-cut-tops-at-night.md) | [graphics play-test](../reports/audits/2026-12-10-graphics-playtest.md) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
