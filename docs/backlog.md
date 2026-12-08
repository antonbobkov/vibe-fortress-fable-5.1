# Backlog

Every open item, and nothing else. A row is added when an item is accepted and deleted in the commit that closes it; git is the history. How to pick up, work and close an item is in [`process/agent-workflow.md`](process/agent-workflow.md).

- **Id.** New items take the next free `T-1nn`. The older ids below (`U-`, `F-`, `C-`, `B-`) keep theirs until they close; nothing new gets one.
- **Source.** The audit, report or plan that produced the item. An item without a source is not accepted.
- **Needs.** Items that must be closed first. "—" means it can start now.
- **Status.** `open`, `in progress (who or which branch)`, or `blocked (why)`.

**Who has what (2026-10-11).** The cloud agent ([`../agents/cloud-agent.md`](../agents/cloud-agent.md)) stopped on 2026-10-11 after closing T-111, T-196, T-144, T-197, T-198, T-199 and T-212; its log is [`../reports/cloud-agent-log.md`](../reports/cloud-agent-log.md). Everything open is the local orchestrator's again.

| Id | Title | Source | Needs | Status |
|---|---|---|---|---|
| T-910 | [A loose item under furniture built over it is shut in for good, and still counted in stock](work/T-910-items-shut-in-under-furniture.md) | [T-902](archive/tasks/T-902-mason-stone-out-of-reach.md) | — | open |
| T-913 | [A filled tunnel's stair beside the hollow keeps its foot the outside's](work/T-913-old-stair-beside-hollow.md) | [T-907](archive/tasks/T-907-old-tunnel-floor-under-soil.md) | — | open |
| T-922 | [A dwarf starves shut in a sealed tunnel's stair](work/T-922-dwarf-shut-in-sealed-tunnel.md) | [T-908](archive/tasks/T-908-sapper-up-into-cave-farm.md) | — | open |
| T-923 | [The three-year script's fortress digs with two or three picks among dozens of miners](work/T-923-few-picks-many-miners.md) | [T-911](archive/tasks/T-911-digs-open-for-months.md) | — | open |
| T-924 | [homestead_year sends its work orders unchecked](work/T-924-homestead-orders-unchecked.md) | [T-915](archive/tasks/T-915-waiting-haul-holds-slot.md) | — | open |
| T-925 | [The script floors a shaft over a dwarf standing on its stairs, who dies of thirst there](work/T-925-shaft-floor-seals-dwarf.md) | [T-915](archive/tasks/T-915-waiting-haul-holds-slot.md) | — | open |
| T-926 | [a caravan's barrel of drink is unloaded as an empty barrel and loose drink](work/T-926-caravan-barrel-unpacked.md) | [T-917](archive/tasks/T-917-drink-at-the-depot.md) | — | open |
| T-927 | [The soil lining's walls are built of logs and burn when a blast lights them](work/T-927-lining-walls-burn.md) | [T-904](archive/tasks/T-904-lining-broken-under-blast.md) | — | open |
| T-929 | [The Display setting, its key and the map painter switch](work/T-929-graphics-mode-setting.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-930 | [The steep projection, the camera, the cut rule and picking math](work/T-930-iso-projection-camera.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-931 | [The sprite atlas: raster, keys, registry, tinting, glyph fallback and the sheet script](work/T-931-sprite-atlas-core.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-932 | [One decision, two drawings: the scene layers under the compositor](work/T-932-scene-layers.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-933 | [The fortress screen hands its map drawings over as marks](work/T-933-map-marks-seam.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-934 | [Widgets say what they are: UI marks beside the cells](work/T-934-ui-marks.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-935 | [The graphical map draws the terrain in the cut view](work/T-935-iso-terrain-renderer.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-936 | [The graphical map in play: MapView, camera controls and picking](work/T-936-iso-in-game.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-937 | [The cursor, the hover outline and the interface's marks on the graphical map](work/T-937-iso-marks.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-938 | [Water, magma, ice, mist, smoke, fire and weather on the graphical map](work/T-938-iso-fluids-fire-weather.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-939 | [Buildings, furniture, workshops and their states on the graphical map](work/T-939-iso-buildings.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-940 | [Items, piles, corpses and containers on the graphical map](work/T-940-iso-items.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-941 | [Trees, saplings, shrubs and crops on the graphical map](work/T-941-iso-plants.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-942 | [Creatures on the graphical map: facings, animations, states and the step slide](work/T-942-iso-creatures.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-943 | [Projectiles, spells, hit flashes and blood on the graphical map](work/T-943-iso-effects.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-944 | [Designations, zones and every overlay on the graphical map](work/T-944-iso-overlays.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-945 | [Art: every tile, wall, floor and fluid variant](work/T-945-art-tiles.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-946 | [Art: the thirty multi-tile workshops](work/T-946-art-workshops.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-947 | [Art: furniture, mechanisms and traps](work/T-947-art-furniture.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-948 | [Art: weapons, armour, ammunition, tools and containers as items](work/T-948-art-items-gear.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-949 | [Art: food, drink, materials, crafts, medicine and remains as items](work/T-949-art-items-goods.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-950 | [Art: the quadruped rig and its 29 species](work/T-950-art-creatures-quadruped.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-951 | [Art: the dwarf body and the humanoids](work/T-951-art-creatures-humanoid.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-952 | [Art: crawlers, serpents, the bird, the fish and the Hollow Maw](work/T-952-art-creatures-other.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-953 | [Art: armour and weapons worn and held by dwarves](work/T-953-art-gear-layers.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-954 | [Art: trees, crops and shrubs](work/T-954-art-plants.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-955 | [Art: spells, combat effects, skeletons and weather](work/T-955-art-effects.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-956 | [Art: the interface's icons](work/T-956-art-ui-icons.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-957 | [The graphical interface painter and its theme](work/T-957-gui-painter-theme.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-958 | [Graphics: the status bar, the log cards and the feed over the map](work/T-958-gui-status-log-feed.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-959 | [Graphics: portraits, and the Units, squads and population lists](work/T-959-gui-portraits-units.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-960 | [Graphics: the creature view (the dwarf sheet)](work/T-960-gui-creature-view.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-961 | [Graphics: workshops, stockpiles and the building panels](work/T-961-gui-workshop-stockpile.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-962 | [Graphics: the raid banner, the red edges and raiders' tags](work/T-962-gui-alert-moment.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-963 | [Graphics: the minimap and the level gauge](work/T-963-gui-minimap-gauge.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-964 | [Graphics: the menus, Settings, Load, Legends and the dialogs](work/T-964-gui-menus-dialogs.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-965 | [Graphics: the world map and the embark screen](work/T-965-gui-world-map-embark.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-966 | [Graphics: the remaining sidebar panels, the trade session and the labor manager](work/T-966-gui-panels-rest.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-967 | [Graphics mode: picture goldens of every layer, the e2e suite and the screenshot tool](work/T-967-iso-goldens-e2e.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-968 | [Graphics mode: measure and hold the frame budget](work/T-968-iso-frame-budget.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |
| T-969 | [Graphics mode: the parity audit and the default display](work/T-969-graphics-parity-audit.md) | [T-928](archive/tasks/T-928-graphical-mode-design.md) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
