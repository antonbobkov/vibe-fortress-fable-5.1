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
| T-944 | [Designations, zones and every overlay on the graphical map](work/T-944-iso-overlays.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-967 | [Graphics mode: picture goldens of every layer, the e2e suite and the screenshot tool](work/T-967-iso-goldens-e2e.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-968 | [Graphics mode: measure and hold the frame budget](work/T-968-iso-frame-budget.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-969 | [Graphics mode: the parity audit and the default display](work/T-969-graphics-parity-audit.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-970 | [graphical-mode.md's sprite atlas section to match the atlas as built](work/T-970-graphical-mode-doc-atlas.md) | [T-931](archive/tasks/T-931-sprite-atlas-core.md) | — | open |
| T-971 | [The sprite raster's steep basis from the projection's constants](work/T-971-sprite-basis-from-projection.md) | [T-931](archive/tasks/T-931-sprite-atlas-core.md) | — | open |
| T-972 | [One `TilePoint` for the map seams](work/T-972-one-tile-point.md) | [T-933](archive/tasks/T-933-map-marks-seam.md) | — | open |
| T-973 | [Panels and screens record their panel marks and rows](work/T-973-ui-marks-panels.md) | [T-934](archive/tasks/T-934-ui-marks.md) | — | open |
| T-974 | [A timing of the compositor against the rendering budget](work/T-974-compose-timing.md) | [T-932](archive/tasks/T-932-scene-layers.md) | — | open |
| T-976 | [Mirrored facings light the wrong side](work/T-976-sprite-mirror-light.md) | [T-947](archive/tasks/T-947-art-furniture.md) | — | open |
| T-977 | [Material sprites with untinted accents](work/T-977-sprite-untinted-accents.md) | [T-947](archive/tasks/T-947-art-furniture.md) | — | open |
| T-978 | [The sprite atlas's build time against its budget, with every art batch in](work/T-978-atlas-build-budget.md) | [T-946](archive/tasks/T-946-art-workshops.md) | — | open |
| T-979 | [An untinted layer for a sprite's own light: fire, glow, magma, runes](work/T-979-sprite-untinted-glow.md) | [T-946](archive/tasks/T-946-art-workshops.md) | — | open |
| T-980 | [Art: a dark species' creatures read against dark ground](work/T-980-art-dark-species-rim.md) | [T-950](archive/tasks/T-950-art-creatures-quadruped.md) | — | open |
| T-981 | [When a stump and a withered crop are shown](work/T-981-plant-stump-withered-rules.md) | [T-954](archive/tasks/T-954-art-plants.md) | — | open |
| T-983 | [The graphical interface lights what is hovered and sinks what is pressed](work/T-983-gui-hover-press.md) | [T-957](archive/tasks/T-957-gui-painter-theme.md) | — | open |
| T-984 | [A pile's key chain and colour](work/T-984-pile-key-chain.md) | [T-949](archive/tasks/T-949-art-items-goods.md) | — | open |
| T-987 | [The creature view's skill pips, body outline and paper doll](work/T-987-gui-creature-pictures.md) | [T-960](archive/tasks/T-960-gui-creature-view.md) | — | open |
| T-989 | [Wide static pictures across a chunk seam of the graphical map](work/T-989-iso-chunk-seams.md) | [T-935](archive/tasks/T-935-iso-terrain-renderer.md) | — | open |
| T-990 | [A played fixture with dug halls for the graphical map's goldens](work/T-990-iso-hall-fixture.md) | [T-935](archive/tasks/T-935-iso-terrain-renderer.md) | — | open |
| T-992 | [The dwarf look colours live beside appearanceOf](work/T-992-appearance-colours.md) | [T-959](archive/tasks/T-959-gui-portraits-units.md) | — | open |
| T-993 | [Graphics: the immigrants' line shows the newcomers' portraits](work/T-993-immigrant-portraits.md) | [T-959](archive/tasks/T-959-gui-portraits-units.md) | — | open |
| T-982 | [Two peril-4 fortresses lose a dozen or more dwarves to need deaths at the end of Year 3](work/T-982-need-death-collapses.md) | [T-910](archive/tasks/T-910-items-shut-in-under-furniture.md) | — | open |
| T-995 | [`Space` + left drag pans the map](work/T-995-space-drag-pan.md) | [T-936](archive/tasks/T-936-iso-in-game.md) | — | open |
| T-996 | [Art: the body plans' shared creature pictures (`body:<plan>`)](work/T-996-art-body-plans.md) | [T-942](archive/tasks/T-942-iso-creatures.md) | — | open |
| T-997 | [Dwarves in graphics mode all wear the same pale tunic](work/T-997-dwarf-clothes-colour.md) | [T-942](archive/tasks/T-942-iso-creatures.md) | — | open |
| T-999 | [`ISO_STEP_TWEEN_MS` into `render/constants.ts`](work/T-999-iso-step-tween-constant.md) | [T-942](archive/tasks/T-942-iso-creatures.md) | — | open |
| T-1001 | [The shared plant pictures by kind](work/T-1001-plant-kind-pictures.md) | [T-941](archive/tasks/T-941-iso-plants.md) | — | open |
| T-1003 | [A charge taken up redraws its face on the graphical map](work/T-1003-iso-charge-taken-up.md) | [T-939](archive/tasks/T-939-iso-buildings.md) | — | open |
| T-1004 | [Drop the empty occluders list from the graphical map's draw list](work/T-1004-iso-drop-occluders-list.md) | [T-998](archive/tasks/T-998-iso-occluders-in-order.md) | — | open |
| T-1006 | [Flames on a burning block in the graphical map](work/T-1006-iso-burning-blocks.md) | [T-938](archive/tasks/T-938-iso-fluids-fire-weather.md) | — | open |
| T-1007 | [The fluids and weather layers' numbers into render/constants.ts](work/T-1007-iso-fluid-constants.md) | [T-938](archive/tasks/T-938-iso-fluids-fire-weather.md) | — | open |
| T-1008 | [The storm's stroke falls where 06's lightning strikes](work/T-1008-iso-lightning-at-strike.md) | [T-938](archive/tasks/T-938-iso-fluids-fire-weather.md) | — | open |
| T-1009 | [Magma's art takes its colours from the palette's magma ramp](work/T-1009-magma-ramp-from-palette.md) | [T-938](archive/tasks/T-938-iso-fluids-fire-weather.md) | — | open |
| T-1010 | [Graphics: items, buildings and creatures read small in a one-cell icon](work/T-1010-gui-item-icon-size.md) | [T-956](archive/tasks/T-956-art-ui-icons.md) | — | open |
| T-1013 | [Hand the map layers the events: every blast, and each spell's true target](work/T-1013-effects-events.md) | [T-943](archive/tasks/T-943-iso-effects.md) | — | open |
| T-1014 | [Draw blood stains under the creatures and items on their tile](work/T-1014-effects-floor-slot.md) | [T-943](archive/tasks/T-943-iso-effects.md) | — | open |
| T-1015 | [Graphics: a see-through red edge for the alert moment](work/T-1015-gui-edge-vignette.md) | [T-962](archive/tasks/T-962-gui-alert-moment.md) | — | open |
| T-1016 | [A key for the raid banner's Go there](work/T-1016-gui-go-there-key.md) | [T-962](archive/tasks/T-962-gui-alert-moment.md) | — | open |
| T-1017 | [Graphics: a click on a creature's picture picks nothing](work/T-1017-iso-creature-picking.md) | [T-962](archive/tasks/T-962-gui-alert-moment.md) | — | open |
| T-1018 | [Graphics: a drag on the minimap moves the view with it](work/T-1018-minimap-drag.md) | [T-963](archive/tasks/T-963-gui-minimap-gauge.md) | — | open |
| T-1019 | [Graphics: the world map's pictures under the colorblind palette](work/T-1019-world-map-colorblind.md) | [T-965](archive/tasks/T-965-gui-world-map-embark.md) | — | open |
| T-1020 | [Graphics: the game menu and dialogs over the dimmed fortress](work/T-1020-gui-dialog-over-fortress.md) | [T-964](archive/tasks/T-964-gui-menus-dialogs.md) | — | open |
| T-1021 | [Graphics: key caps for long key names](work/T-1021-gui-long-keycaps.md) | [T-964](archive/tasks/T-964-gui-menus-dialogs.md) | — | open |
| T-1022 | [Graphics: a text field as a sunken field](work/T-1022-gui-text-field-mark.md) | [T-964](archive/tasks/T-964-gui-menus-dialogs.md) | — | open |
| T-1023 | [Graphics: the labor grids' one-cell boxes as pictures](work/T-1023-gui-grid-boxes.md) | [T-966](archive/tasks/T-966-gui-panels-rest.md) | — | open |
| T-1024 | [Graphics: the Units panel's tabs show their icons](work/T-1024-gui-tab-icons.md) | [T-966](archive/tasks/T-966-gui-panels-rest.md) | — | open |
| T-1025 | [Render-dirty versions per chunk and level](work/T-1025-iso-layer-level-versions.md) | [T-1005](archive/tasks/T-1005-iso-items-cached.md) | — | open |
| T-1026 | [More items in the static layers: floors before standing pictures](work/T-1026-iso-items-static-overreach.md) | [T-1005](archive/tasks/T-1005-iso-items-cached.md) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
