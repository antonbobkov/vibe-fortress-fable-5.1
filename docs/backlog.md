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
| T-926 | [a caravan's barrel of drink is unloaded as an empty barrel and loose drink](work/T-926-caravan-barrel-unpacked.md) | [T-917](archive/tasks/T-917-drink-at-the-depot.md) | — | open |
| T-927 | [The soil lining's walls are built of logs and burn when a blast lights them](work/T-927-lining-walls-burn.md) | [T-904](archive/tasks/T-904-lining-broken-under-blast.md) | — | open |
| T-968 | [Graphics mode: measure and hold the frame budget](work/T-968-iso-frame-budget.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-970 | [graphical-mode.md's sprite atlas section to match the atlas as built](work/T-970-graphical-mode-doc-atlas.md) | [T-931](archive/tasks/T-931-sprite-atlas-core.md) | — | open |
| T-971 | [The sprite raster's steep basis from the projection's constants](work/T-971-sprite-basis-from-projection.md) | [T-931](archive/tasks/T-931-sprite-atlas-core.md) | — | open |
| T-972 | [One `TilePoint` for the map seams](work/T-972-one-tile-point.md) | [T-933](archive/tasks/T-933-map-marks-seam.md) | — | open |
| T-974 | [A timing of the compositor against the rendering budget](work/T-974-compose-timing.md) | [T-932](archive/tasks/T-932-scene-layers.md) | — | open |
| T-978 | [The sprite atlas's build time against its budget, with every art batch in](work/T-978-atlas-build-budget.md) | [T-946](archive/tasks/T-946-art-workshops.md) | — | open |
| T-984 | [A pile's key chain and colour](work/T-984-pile-key-chain.md) | [T-949](archive/tasks/T-949-art-items-goods.md) | — | open |
| T-987 | [The creature view's skill pips, body outline and paper doll](work/T-987-gui-creature-pictures.md) | [T-960](archive/tasks/T-960-gui-creature-view.md) | — | open |
| T-989 | [Wide static pictures across a chunk seam of the graphical map](work/T-989-iso-chunk-seams.md) | [T-935](archive/tasks/T-935-iso-terrain-renderer.md) | — | open |
| T-990 | [A played fixture with dug halls for the graphical map's goldens](work/T-990-iso-hall-fixture.md) | [T-935](archive/tasks/T-935-iso-terrain-renderer.md) | — | open |
| T-992 | [The dwarf look colours live beside appearanceOf](work/T-992-appearance-colours.md) | [T-959](archive/tasks/T-959-gui-portraits-units.md) | — | open |
| T-993 | [Graphics: the immigrants' line shows the newcomers' portraits](work/T-993-immigrant-portraits.md) | [T-959](archive/tasks/T-959-gui-portraits-units.md) | — | open |
| T-982 | [Two peril-4 fortresses lose a dozen or more dwarves to need deaths at the end of Year 3](work/T-982-need-death-collapses.md) | [T-910](archive/tasks/T-910-items-shut-in-under-furniture.md) | — | open |
| T-995 | [`Space` + left drag pans the map](work/T-995-space-drag-pan.md) | [T-936](archive/tasks/T-936-iso-in-game.md) | — | open |
| T-1004 | [Drop the empty occluders list from the graphical map's draw list](work/T-1004-iso-drop-occluders-list.md) | [T-998](archive/tasks/T-998-iso-occluders-in-order.md) | — | open |
| T-1006 | [Flames on a burning block in the graphical map](work/T-1006-iso-burning-blocks.md) | [T-938](archive/tasks/T-938-iso-fluids-fire-weather.md) | — | open |
| T-1010 | [Graphics: items, buildings and creatures read small in a one-cell icon](work/T-1010-gui-item-icon-size.md) | [T-956](archive/tasks/T-956-art-ui-icons.md) | — | open |
| T-1019 | [Graphics: the world map's pictures under the colorblind palette](work/T-1019-world-map-colorblind.md) | [T-965](archive/tasks/T-965-gui-world-map-embark.md) | — | open |
| T-1025 | [Render-dirty versions per chunk and level](work/T-1025-iso-layer-level-versions.md) | [T-1005](archive/tasks/T-1005-iso-items-cached.md) | — | open |
| T-1026 | [More items in the static layers: floors before standing pictures](work/T-1026-iso-items-static-overreach.md) | [T-1005](archive/tasks/T-1005-iso-items-cached.md) | — | open |
| T-1027 | [The sprite atlas packs each frame trimmed to what it draws](work/T-1027-atlas-trim-frames.md) | [T-977](archive/tasks/T-977-sprite-untinted-accents.md) | — | open |
| T-1028 | [One-drawing buildings whose states are not symmetric turn with the camera](work/T-1028-one-drawing-states-turn.md) | [T-977](archive/tasks/T-977-sprite-untinted-accents.md) | — | open |
| T-1029 | [The interface's sprite icons keep their accent and glow colours](work/T-1029-gui-icon-sprite-layers.md) | [T-977](archive/tasks/T-977-sprite-untinted-accents.md) | — | open |
| T-1030 | [One raster canvas for the screenshot tool and the interface's picture tests](work/T-1030-raster-canvas-shared.md) | [T-967](archive/tasks/T-967-iso-goldens-e2e.md) | — | open |
| T-1031 | [The Look panel stays open and empty after a quick-load](work/T-1031-look-panel-after-load.md) | [T-967](archive/tasks/T-967-iso-goldens-e2e.md) | — | open |
| T-1032 | [Graphics: icons for the Units All tab and Help's tabs](work/T-1032-gui-tab-icons-art.md) | [T-1024](archive/tasks/T-1024-gui-tab-icons.md) | — | open |
| T-1033 | [Graphics: key caps for the `[` and `]` keys](work/T-1033-gui-bracket-keycaps.md) | [T-1024](archive/tasks/T-1024-gui-tab-icons.md) | — | open |
| T-1034 | [A press released off the canvas ends its drag](work/T-1034-pointer-release-off-canvas.md) | [T-983](archive/tasks/T-983-gui-hover-press.md) | — | open |
| T-1035 | [Spread the graphical map's static layer rebuilds over frames](work/T-1035-iso-layer-rebuilds-spread.md) | [T-944](archive/tasks/T-944-iso-overlays.md) | — | open |
| T-1036 | [Graphics: a blood stain shows under the items on its tile](work/T-1036-stain-under-items.md) | [T-1014](archive/tasks/T-1014-effects-floor-slot.md) | — | open |
| T-1037 | [Graphics: the map cursor and its marks stay clear of the minimap and the level gauge](work/T-1037-gui-cursor-clear-of-minimap.md) | [T-969](archive/tasks/T-969-graphics-parity-audit.md) | — | open |
| T-1038 | [Graphics: Help's Legend shows the map's pictures](work/T-1038-gui-legend-map-pictures.md) | [T-969](archive/tasks/T-969-graphics-parity-audit.md) | — | open |
| T-1039 | [Graphics: the Labors panel's column heads keep their names](work/T-1039-gui-labors-panel-heads.md) | [T-969](archive/tasks/T-969-graphics-parity-audit.md) | — | open |
| T-1040 | [Graphics: ore and gem veins stand out in the cut](work/T-1040-iso-cut-veins.md) | [T-969](archive/tasks/T-969-graphics-parity-audit.md) | — | open |
| T-1041 | [Graphics: the Auto zoom opens on a wider view](work/T-1041-iso-auto-zoom-wider.md) | [T-969](archive/tasks/T-969-graphics-parity-audit.md) | — | open |
| T-1042 | [Graphics: six small gaps from the parity audit](work/T-1042-gui-parity-small-gaps.md) | [T-969](archive/tasks/T-969-graphics-parity-audit.md) | — | open |
| T-1043 | [The screenshot tool clicks and keys in graphics mode](work/T-1043-screenshot-graphics-input.md) | [T-969](archive/tasks/T-969-graphics-parity-audit.md) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
