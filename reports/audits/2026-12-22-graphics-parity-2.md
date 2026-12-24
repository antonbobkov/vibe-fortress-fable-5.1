# Audit: graphics parity 2, the map view

**Task:** audit (branch `t-gfx-parity-2`) · **Date:** 2026-12-22 · **Commit examined:** master `0857754a4` · **Kind:** the map half of [the 12-08 parity audit](2026-12-08-graphics-parity.md) again: everything the glyph map shows, drawn in both modes side by side at graphics zoom 2 (`Auto` at 1920 × 1080) and zoom 4 (the closest), and the reverse · **Source:** the 217 merges since 12-08 (T-1100 … T-1396) and `docs/fun-features.md`. Panels and text are left to the UI sweep (`t-ui-sweep-2`).

## The answer

- **Nothing the glyph map shows is missing from the graphics map.** Every terrain kind, finish and material, fluid level, building, item, creature, plant, designation, zone, overlay, mark and weather state examined has a picture. The things added since 12-08 are all drawn: the open-cart wagon, snow, rain, storm, fog and night, fires and their light, deep water, the sea and its sandy shore, desert sand, wetland pools, pastures, crops by stage, packed charges, the line of fire, crowd counts, the Thane's crown, carried things and the sleep `z`.
- **Art coverage is still complete:** all 351 rows of the four main tables have their own art (`npm run sprites:sheet`).
- **One finding confuses:** on grass, the graphics map's zone tints and chop marks all but vanish. A pasture cannot be seen at all, and five zone kinds share one olive shift of the grass (finding 1). Glyph mode shows each as a clear coloured block. On worked stone the tints read.
- **One polish finding:** small, dark or green loose items are specks on grass at zoom 2 (finding 2).
- **The reverse holds too, and graphics mode is ahead.** Graphics mode shows things the glyph map cannot: a crop's species and stage, a sprung cage trap (lid up), a floodgate open or shut, an occupied coffin, the wagon's shape, the wetland's willows and reeds. It also tells apart species that share a glyph and colour (dog and deer are both a tan `d`).

## How it was examined

At master `0857754a4`, scratch Vitest files (deleted before the commit) built scenes and drew each one twice. The glyph picture came from `Compositor.compose`, rasterized as `src/app/screenshot.ts` does. The graphics pictures came from `IsoRenderer.build` through the raster backend at zoom 2 and zoom 4, centred on the same tile, with animation on where it matters (weather, smoke, fire). The scenes:

- **Built scenes** on the flat test world and on `Playground` sites: every terrain kind, finish and material; water 1–7, magma 1/4/7, mist, smoke, burning floor, tree and wall; snow; every building, in each state (planned, building, ruined, locked, occupied, trap armed, sprung, jammed, set to `anyone`); all 171 items alone on grass and in a smoothed hall; all 62 species and the creature states (asleep, unconscious, child, crowd, carrying, corpse); every designation and zone kind on grass and on stone; the overlays (fluid levels, temperature, light, connectivity, chunks); crops at stages 0–3; keg, oil and rune charges; a line of fire; and eight weather and light states (clear, overcast, rain, storm, snow and fog by day; clear and storm by night).
- **Generated sites** (`regionSpec`, relief 1): desert, wetland, tundra, glacier, badlands, tropical forest, savanna, and a temperate forest with the sea on its west edge.
- **Fixtures:** `played-fortress` (the wagon camp, a raid), `played-halls`, `siege-late-p4` (the Thane, crowds, beds, farms on the surface) and `reference-fortress`.
- **Not examined:** the lightning flash, heard-tunnel dots, squad stations and the fuse ring, which have no ready save and are covered by the iso goldens; camera turns; the browser build. The well, wagon, hatch and magma kiln were drawn, but the magma forge, magma smelter and nitre bed would not place in a scratch scene. Their art is in the sprite sheet.

## Findings

Severity as in the 12-08 audit: **blocks**, **confuses**, **polish**.

| # | Where | What graphics mode shows | Glyph mode | Severity | Work |
|---|---|---|---|---|---|
| 1 | Zones and chop marks on outdoor grass | The 0.25 zone fill vanishes into the grass. A pasture is invisible except for its dashed green border. Farm plot, gather, compost, dining hall and dump are one olive. Range, barracks, tomb, meeting area, sanctum and stockpile are one pale veil. A chop mark is hidden under the tree's crown at zoom 2. On stone the same tints read. | Each zone a clear block of its colour; the chop tint behind the tree glyph | confuses | [T-NEW](../../docs/archive/tasks/T-1397-iso-tints-on-grass.md) (look change: mock-ups) |
| 2 | Loose items on grass at zoom 2 | Green items (brightleaf, draughts, venom) blend in. Small dark ones (ore, powder, peat brick, raw meat) are specks. All read at zoom 4 and on stone. | A full glyph on black | polish | [T-NEW](../../docs/archive/tasks/T-1398-iso-small-items-on-grass.md) (look change: mock-ups) |

## Thing by thing

**Verdicts:** *same* means both modes read it. *graphics better* means graphics shows more. *weaker* means graphics shows it but less clearly than glyphs. *finding n* points to the table above.

| Thing | Glyph | Graphics (zoom 2 / zoom 4) | Verdict |
|---|---|---|---|
| Walls, floors, ramps, stairs by material and finish | glyph and colour | block or floor in the material, smoothed and engraved visible | same |
| Ore, gem, wardstone veins; ice; sand; glass over a pit | colour | tint and marks | same |
| Stairs up vs up/down | `<` vs `X` | spiral stair; up/down outlined, only a little unlike the up at zoom 2 | weaker (owner's pick, T-1127) |
| Mud on bare loam | darkened bg | darkened floor | same (faint in both) |
| Undiscovered | dark | the unexplored block | same |
| Water 1–7, deep band | `~` `≈` ramp | depth bands, deep water darker | same |
| Magma 1/4/7 | ramp | glowing levels | same |
| Mist | pale bg | pale veil | same |
| Smoke | dark bg | dark drifting veil; clear on stone, faint on dark loam | same on stone (see below) |
| Fire on floor, tree, wooden wall; light pool | flame glyphs | flames and light pool | same |
| Snow, snow on shrubs | white | feathered snow | same |
| Rain, storm, fog, night | dimmed palette | streaks, puddle rings, fog veil, darkening, hearth light | graphics better |
| Desert, wetland, tundra, glacier, coast | glyph palette | sand, pools and willows, olive tundra, ice field, sea and beach | same |
| Every building (71) and its states | glyph, ghost colours | sprite; planned faint at zoom 2, plain at 4; locked door's red bar small | same |
| Trap sprung / jammed / `anyone` | `^`, red for `anyone` | cage lid up; jammed not shown; red outline for `anyone` | graphics better (jammed shown in neither) |
| Floodgate open/shut, coffin occupied | one glyph | two pictures | graphics better |
| Wagon (open cart), well, hatch, magma kiln | glyphs | sprites | same |
| Items (171) | glyph in colour | sprite; small on grass | finding 2 |
| Several items on a tile; containers | grey bg | pile and container pictures | same |
| Packed charges (keg, oil, rune) | `δ`, cyan | keg, cask, cyan gem at the face | graphics better (the glyph keg is dark on a wall) |
| Crops by stage | same `,` per stage | species and stage pictures | graphics better |
| Creatures (62) | letter and colour | sprite each; dog vs deer told apart | graphics better |
| Asleep, unconscious, child, crowd ×N, carrying, corpse, Thane crown, hostile ring | colour and glyph | `z`, lying with ring, child ring, ×N, carried log, corpse, crown, red ring | same |
| Designations (dig, channel, stairs, ramp, smooth, engrave, remove, gather, ice, ignite, blast) | bg tint | tinted diamond with outline and blink | same (smooth/engrave and remove/blast/ignite share a tint in both) |
| Chop on a tree | bg tint | under the crown | finding 1 |
| Zones on stone | bg tint | wash and dashed border | weaker (pale, but reads) |
| Zones on grass | bg tint | nearly nothing | finding 1 |
| Selected zone; stockpile usage | stronger tint; green/yellow/red | solid border; usage washes | same |
| Line of fire | red bg | red hatching; faint at zoom 2 on grass, clear at 4 | weaker |
| Overlays: fluid levels, light, chunks, connectivity | digits, tints | digits, glow, tints | same |
| Overlay: temperature | magenta bg | faint purple wash | weaker (noted in finding 1's file) |

## Already filed, and confirmed

- Stairs: the spiral-stair look is the owner's tentative pick ([T-1127](../../docs/archive/tasks/T-1127-iso-stairs-look.md)). The up/down stair differs from the up mainly by its outline, which is small at zoom 2.
- Desert and wetland looks ([T-1361](../../docs/archive/tasks/T-1361-desert-and-wetland-look-like-grassland.md)) and the sea on a coast ([T-1362](../../docs/archive/tasks/T-1362-island-embark-has-no-sea.md)): both are in, and both read in graphics.

## Seen and not filed

- **Smoke over dark loam** is hard to see in graphics, because 23 makes smoke a dark veil. On stone, where indoor fires burn, it reads, and burning tiles have flames of their own.
- **A jammed weapon trap** looks like an armed one in both modes. That is parity; the Inspector says it.
- **The temperature overlay** is weaker in graphics. Noted in finding 1's work file as the same cause.
- **Glyph-side:** a keg packed in a wall is a dark `δ` on a dark wall, and the salt-crust shrub is a single dot. Graphics draws both better.
- **Setup artifacts, not game bugs:** fire needs both `TileFlag.Burning` and an entry in `materials.burning` to draw in graphics, which the game always sets together. Trap states set before the first tick are overwritten.

## Art coverage

`npm run sprites:sheet`: 948 sprites, 17,566 frames.

| Table | Rows | Own | Shared | Generic | Glyph |
|---|---|---|---|---|---|
| creature | 62 | 62 | 0 | 0 | 0 |
| item | 171 | 171 | 0 | 0 | 0 |
| building | 71 | 71 | 0 | 0 | 0 |
| plant | 47 | 47 | 0 | 0 | 0 |

## Screenshots

In `out/t-gfx-parity-2-shots/` (not committed). Each card is glyph, then graphics zoom 2, then zoom 4.

| File | What it shows |
|---|---|
| `10-terrain-sheet.png` | Terrain kinds, finishes, materials, mud, ash, web, sand, ice, pits, fire, snow |
| `11-fluids-sheet.png`, `11-fluids-sheet-anim.png` | Water 1–7, magma, mist, smoke |
| `20-buildings-all.png`, `21-building-states.png`, `22-special-buildings.png`, `23-fixture-buildings.png` | Every building; states; well; wagon, hatch, kiln from fixtures |
| `30-items-grass-{0,1,2}.png`, `30-items-hall-{0,1,2}.png` | All 171 items on grass (finding 2) and in a hall |
| `40-species-{0,1}.png`, `41-creature-states.png` | All species; creature states |
| `50-designations.png`, `50-designations-digits.png` | Designations, with priority digits |
| `51-zones.png`, `53-zones-stone.png`, `51-zones-selected-usage.png` | Zones on grass (finding 1) and on stone; selection and usage |
| `52-overlays.png` | Fluid levels, temperature, light, connectivity, chunks |
| `54-retest.png` | Trap states, smoke on stone, chop in a wood (finding 1) |
| `55-misc.png` | Crops by stage, charges, line of fire |
| `60-weather.png`, `60-weather-b.png` | Clear, overcast, rain, storm, snow, fog; night clear and storm |
| `70-biome-*.png` | Desert, wetland, tundra, glacier, badlands, tropical forest, savanna, coast |
| `80-*.png`, `80-*-z4.png` | Fixtures: wagon camps, halls, the siege fortress (crowds, Thane, beds, farms) |
| `sprites/` | The sprite contact sheet |
