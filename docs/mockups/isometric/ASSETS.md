# Asset inventory: what a full graphical Deepholm needs

How many pictures a fully graphical Deepholm (the steep isometric view of the [demo](README.md#interactive-demo)) would need, counted from the content tables (`src/content/*.json`) and the tile kinds (`src/core/map3d.ts`). It also says how much of that the mock already draws.

## Headline

- **About 660 distinct assets:** one per content row or tile variant that needs a picture of its own.
- **About 4,600 drawn sprite frames:** those assets with their facings, animation frames, growth stages, building states and worn-gear layers.
- Creatures and the gear worn over dwarves are about 60% of the frames. Buildings are another 18%.

| Group | Assets | Drawn frames | Share |
|---|---:|---:|---:|
| Creatures (61 species, the dwarf body, hair) | 62 | ~2,060 | 45% |
| Worn and held gear on dwarves (20 weapons, 18 armour, 4 clothing) | 42 | ~730 | 16% |
| Buildings and furniture | 71 | ~815 | 18% |
| Plants | 47 | ~265 | 6% |
| Items | 171 | ~235 | 5% |
| Tiles | 67 | ~160 | 3% |
| UI icons | ~150 | ~150 | 3% |
| Spells and combat effects | 9 + ~15 | ~140 | 3% |
| Zones, weather, skeletons | 31 | ~40 | 1% |
| **Total** | **~660** | **~4,600** | |

The mock covers 88 of the 351 rows of the four main tables (buildings, items, creatures and plants) with art of their own; it was 41 before the assets pass. Another 165 rows share a sprite with their kind. The demo's footer carries this line, computed by `test/mockups/isometric/coverage.ts`.

## Assumptions behind the frame count

- **Materials are tints, not separate art.** The game has 151 materials. A wall, an item or a piece of furniture is drawn once, in neutral tones, and coloured at run time from its material's palette colour, as the mock does. Drawing each material separately would multiply the items by about ten and the walls by about forty.
- **Facings.** The diagonal camera turns in four steps. A symmetric thing needs one drawing. An asymmetric one needs two, and the other two are mirrors. Creatures face four ways on the diagonal grid: two are drawn and two mirrored. Mirrored frames are not counted; on screen they double the creature frames.
- **Creature frames:**
  - idle 2, walk 4, attack 3, hurt 1, lying or dead 1, asleep 1;
  - that is 12 frames per facing, 24 drawn per species.
  - Young animals get idle and walk only.
- **Buildings:**
  - built, and planned or ruined (both tints of built, no art);
  - one shared scaffold for any building under construction;
  - a 3-frame working loop for the workshops that move or burn;
  - open and shut, armed and sprung, and raised and lowered for doors, levers, traps and bridges.
- **Plants:** trees in four seasons, crops in four growth stages, and wild shrubs with and without fruit.
- **Worn gear is layered on dwarves only.** Gear is drawn per facing and per frame over the dwarf body. Other species keep their kit drawn in, as the mock's gloams do.

## By category

Columns:
- **rows:** how many the game has;
- **own:** drawn by the mock with art for that row;
- **shared:** drawn with a sprite shared by its kind (one furnace for every furnace, one robed figure for every gloam);
- **generic:** drawn with a catch-all (a crate, a sack, a four-legged animal);
- **none:** not drawn.

The numbers in brackets are from before the assets pass.

### Tiles: 67 entries, about 160 frames

| Kind | Entries | Own | Shared | None | Frames |
|---|---:|---:|---:|---:|---:|
| Walls: rough rock, soil, ore vein, gem vein, smoothed, engraved, built blocks, ice, glass | 9 | 7 | 2 | 0 | 27 (3 textures each) |
| Floors: rough rock and soil, smoothed, engraved, paved, grass, cave moss, snow, mud, ash, glass | 11 | 10 | 1 | 0 | 33 |
| Ramps: four directions, grassy or bare | 8 | 8 | 0 | 0 | 8 |
| Stairs: up, down, up/down; fortification | 4 | 4 | 0 | 0 | 4 |
| Boulders (rock, bone) | 2 | 1 | 1 | 0 | 2 |
| Fluids: water levels 1–7, magma levels 1–7, frozen | 15 | 14 | 1 | 0 | 60 (4-frame flow) |
| Fire, web, smoke and mist | 3 | 0 | 0 | 3 | 9 |
| Designation marks (dig, channel, stairs, ramp, smooth, engrave, remove, chop, gather, harvest, ice, ignite, blast …) | 15 | 0 | 0 | 15 | 15 |

### Buildings and furniture: 71 rows (34 → 42 own), about 815 frames

- **Multi-tile (30):** alchemist, bowyer, butcher, carpenter, clothier, craftdwarf, farmers_workshop, forge, jeweler, kennel, kiln, kitchen, leatherworks, loom, magma_forge, magma_kiln, magma_smelter, mason, mechanic, runeforge, smelter, smokehouse, still, tannery, trade_depot, wagon, wood_furnace (all 3×3), and nitre_bed (2×2). These are 265 tile pieces; at two facings, plus working loops for the 12 that burn or move, about 710 frames.
- **Constructions (8):** wall, floor, paved_floor, ramp, stairs_up, stairs_down, stairs_updown and fortification are tiles once built, counted above.
- **Single-tile (33):** furniture, mechanisms and traps. Two facings and their states come to about 100 frames.

| | Rows | Own | Shared | Generic | None |
|---|---:|---:|---:|---:|---:|
| Before | 71 | 34 | 26 | 11 | 0 |
| After | 71 | 42 | 25 | 4 | 0 |

The pass added the archery target, beehive, rune circle, drying rack, cage, lever, spike trap and nest box. Still on the catch-all crate: chain_post, drawbridge, nitre_bed and pressure_plate. Shared: the furnace family, the craft benches (jeweler, alchemist, smokehouse), the traps, and the cabinet, coffin and rack boxes.

### Items: 171 rows (2 → 34 own), about 235 frames

171 drawings, plus a pile variant for about 60 stackable rows (bars, blocks, logs, food, ammunition, seed) and a few full-container states.

| | Rows | Own | Shared | Generic | None |
|---|---:|---:|---:|---:|---:|
| Before | 171 | 2 | 127 | 42 | 0 |
| After | 171 | 34 | 99 | 38 | 0 |

The pass drew these by row:
- **Weapons:** axe, pick, bow, crossbow, spear, short sword, dagger, warhammer.
- **Shields and armour:** shield, buckler, helm, mail shirt, breastplate.
- **Crafts and gems:** mug, crown, figurine, ring, rough and cut gem, totem.
- **Food:** cheese, egg, honeycomb.
- **Containers and tools:** bucket, bag, candle, powder keg, quiver, anvil, rope, pot.
- **Remains:** skull.

The rest are still drawn by category (furniture items as crates, food as sacks, cloth as bolts) or by the generic heap: medical, powder, farm and most of the textile rows.

### Creatures: 62 rows (1 → 6 own), about 2,060 frames

| Body plan | Species |
|---|---|
| quadruped (29) | badger, bear, boar, camel, cat, cave_ox, cow, deer, dog, elk, fox, goat, horse, lynx, mammoth, mole_hound, mountain_goat, mule, pig, rabbit, reindeer, rockgnaw, sheep, snow_leopard, wild_horse, wolf, yak … |
| humanoid (20) | dwarf, elf, human, hillfolk_bandit, the nine gloams, blind_stalker, deep_shade, hollow_stalker, restless_dead, stone_warden, troll, trollkin, vault_warden, wildwood_bearer |
| crawler (6) | cave_crab, cave_crawler, giant_cave_spider, glow_beetle, hollow_crawler, wisp |
| serpent (4) | crocodile, ember_newt, giant_lizard, magma_wyrm |
| bird (1) | chicken |
| fish (1) | blind_fish |
| amorphous (1) | hollow_maw |

The frames:
- 61 species × 24 drawn frames = 1,464.
- Young of about 30 breeding animals = 360.
- The dwarf body: 2 sexes × child and adult × 24 frames = 96.
- Six hair and beard styles over it: 6 × 24 = 144.

| | Rows | Own | Shared | Generic | None |
|---|---:|---:|---:|---:|---:|
| Before | 62 | 1 | 30 | 31 | 0 |
| After | 62 | 6 | 29 | 27 | 0 |

The pass drew the bear, boar, wolf, giant cave spider and troll as silhouettes of their own. The gloams, humans and elves share one robed figure, told apart by colour and kit. Sheep, goats, deer, elk and reindeer share two templates. 27 species are still a generic four-legged animal.

### Weapons (20), armour (18) and ammunition (3), worn and held

As items they are counted above. The rows below count them as layers drawn over a dwarf: about 730 frames, at 2 facings × 12 frames for armour and clothing (22 layers) and 2 facings × 5 frames for weapons.

| | Rows | Own | Shared | Generic | None |
|---|---:|---:|---:|---:|---:|
| Weapons held, before | 20 | 0 | 0 | 1 | 19 |
| Weapons held, after | 20 | 10 | 9 | 1 | 0 |
| Armour worn, before | 18 | 0 | 0 | 0 | 18 |
| Armour worn, after | 18 | 3 | 8 | 0 | 7 |
| Ammunition in flight | 3 | 2 | 0 | 0 | 1 |

The pass drew these held weapons: spear, axe, great axe, pick, bow, crossbow, staff, dagger, short sword and club. The maul, warhammer and mace share a head; the training weapons and the pike share their kind's.

Worn armour drawn: helm, mail shirt and shield. Caps and circlets share the helm. Breastplates, scale shirts, gambesons, jerkins and robes share the body layer. Not yet drawn: bracers, gauntlets, greaves, leggings, boots and the scale skirt.

The sling stone has no flight sprite yet.

### Plants: 47 rows (4 → 6 own), about 265 frames

| Kind | Rows | Frames |
|---|---:|---:|
| Trees: ash, birch, ironwood, maple, oak, pine, willow, yew; fungus trees: stalk_fern, tower_shroom | 10 | 100 (4 seasons × 2 shapes, sapling, stump) |
| Crops: barley, cabbage, flax, hops, nettle, pumpkin, rye, strawberry, turnip, wyrmtongue; cave crops: cavewheat, dimcap, glowcap, pale_bell, sporecloth, sweetroot | 16 | 85 (4 stages and withered) |
| Shrubs and wild patches | 21 | 80 (with and without fruit, 2 seasons) |

| | Rows | Own | Shared | Generic | None |
|---|---:|---:|---:|---:|---:|
| Before | 47 | 4 | 12 | 31 | 0 |
| After | 47 | 6 | 12 | 29 | 0 |

The pass drew pumpkin and barley at all four growth stages. Birch, willow, ash and stalk fern had their own shapes before. The other trees share the broadleaf or conifer shape, and the cave mushrooms share one cap. Other crops and the shrubs are still a generic sprout and bush.

### Zones: 16 rows, 16 icons

The mock outlines 11 zone types with a coloured dashed border, which counts as shared. Compost, fishing, gather, pasture and sanctum are not drawn. A full game needs an icon per zone and a floor tint, and the tint needs no art.

### Spells (9) and combat effects: about 140 frames

| | Rows | Own | Shared | None |
|---|---:|---:|---:|---:|
| Spells | 9 | 2 | 2 | 5 |

Own: emberbolt (the demo's fireball) and frostbind (the frost bolt). Shared: emberbolt_brimstone and firebloom (fire bursts). Not drawn: call, daze, dread, mend and ward.

A full set is a cast (4 frames), a projectile for the four that fly (4), and an impact (6). Combat effects add:
- arrows, bolts and sling stones in flight;
- swing arcs by weapon class;
- blood;
- skeletons per body plan.

The demo has bolt and arrow arcs, a melee slash, hit flashes and the fallen.

### Weather: 8 rows, about 16 sprites

Clear, overcast, rain, storm, snow, fog, heatwave and cold snap: rain and snow particles, a storm flash, and fog, heat and frost overlays. The mock draws none.

### UI icons: about 150

- 27 labors
- 46 skills
- 16 zones
- 15 designation tools
- about 10 overlays
- about 35 menu and panel actions

The game's interface is text and glyphs today, so the mock draws none.

## Where the remaining effort goes

Creatures are most of the work. Grouping them by body plan saves effort but not frames:
- one quadruped rig can be re-skinned across 29 species;
- one humanoid rig across 20;
- one crawler rig across 6.

The gear layers come next. After that, the 30 multi-tile workshops at 9 pieces each.

Items and tiles are cheap. Material tinting already covers their colours, and most items are one small drawing each.
