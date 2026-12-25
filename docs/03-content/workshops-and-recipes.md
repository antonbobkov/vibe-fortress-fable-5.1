# Workshops and Recipes

**Owner:** content (`workshops`, `recipes`) · **Depends on:** [`../02-systems/12-workshops-and-professions.md`](../02-systems/12-workshops-and-professions.md), [items.md](items.md), [minerals-and-metals.md](minerals-and-metals.md), [weapons-and-armor.md](weapons-and-armor.md)

## Workshops

All are 3×3. `inputs` to build; `fuel` whether its fuel recipes consume a fuel bar; `magma` whether a magma variant exists; `tags` any function tags. `fire` marks a workshop with a fire in it (a furnace, a forge, a kitchen's hearth, a still's), which sets off powder near it ([03](../02-systems/03-terrain-and-mining.md) § Blasting, the hazards); a magma variant has it too.

| id | name | inputs | labor | ticks | fuel | magma | glyph pattern | tags |
|---|---|---|---|---|---|---|---|---|
| `carpenter` | carpenter's workshop | 2 `log` | carpentry | 200 | no | no | `carpenter` | `logs_only` |
| `mason` | mason's workshop | 2 `raw_stone` or `stone_block` | masonry | 200 | no | no | `mason` |
| `craftdwarf` | craftsdwarf's workshop | 1 `raw_stone` + 1 `log` | construction | 200 | no | no | `craftdwarf` |
| `jeweler` | jeweler's workshop | 2 `stone_block` | masonry | 200 | no | no | `jeweler` |
| `mechanic` | mechanic's workshop | 2 `raw_stone` | masonry | 200 | no | no | `mechanic` |
| `wood_furnace` | wood furnace | 3 `raw_stone` or `stone_block` (fireproof: not peat) | masonry | 250 | no | no | `furnace` | `fire` |
| `smelter` | smelter | 3 `raw_stone` or `stone_block` | masonry | 300 | yes | `magma_smelter` | `smelter` | `fire` |
| `forge` | forge | 1 `anvil` + 3 `stone_block` | masonry | 300 | yes | `magma_forge` | `forge` | `fire` |
| `kitchen` | kitchen | 1 `table` + 1 `raw_stone` | construction | 200 | no | no | `kitchen` | `fire` |
| `still` | still | 1 `barrel` + 1 `raw_stone` | construction | 200 | no | no | `still` | `fire` |
| `tannery` | tannery | 2 `log` + 1 `bucket` | carpentry | 200 | no | no | `tannery` |
| `leatherworks` | leatherworks | 1 `table` + 1 `log` | carpentry | 200 | no | no | `leatherworks` |
| `loom` | loom | 2 `log` | carpentry | 200 | no | no | `loom` |
| `clothier` | clothier's shop | 1 `table` + 1 `chest` | carpentry | 200 | no | no | `clothier` |
| `farmers_workshop` | farmer's workshop | 1 `table` + 1 `bucket` | carpentry | 150 | no | no | `farmers` |
| `butcher` | butcher's shop | 1 `table` + 1 `raw_stone` | construction | 150 | no | no | `butcher` |
| `kennel` | kennel | 2 `log` + 1 `chain` or `rope` | carpentry | 200 | no | no | `kennel` |
| `bowyer` | bowyer's workshop | 2 `log` | carpentry | 200 | no | no | `bowyer` | |
| `alchemist` | laboratory | 1 `table` + 2 `stone_block` + 1 `bucket` | construction | 250 | no | no | `alchemist` | `rune_work` |
| `runeforge` | runeforge | 1 `anvil` + 3 `stone_block` + 1 `cut_gem` | masonry | 300 | no | no | `runeforge` | `rune_work` |
| `kiln` | kiln | 3 `stone_block` | masonry | 250 | yes | `magma_kiln` | `kiln` | `fire` |
| `smokehouse` | smokehouse | 3 `stone_block` | masonry | 250 | yes | no | `smokehouse` | `fire` |

Magma variants require `MAGMA_POWER_LEVEL` magma directly below at least one footprint tile at build time and at every job start, and every input must be magma-safe (the anvil is iron or steel; blocks must be magma-safe stone or obsidian).

| id | name | variant of | inputs | labor | ticks |
|---|---|---|---|---|---|
| `magma_smelter` | magma smelter | `smelter` | 3 `stone_block` (magma-safe) | masonry | 350 |
| `magma_forge` | magma forge | `forge` | 1 `anvil` (iron or steel) + 3 `stone_block` (magma-safe) | masonry | 350 |
| `magma_kiln` | magma kiln | `kiln` | 3 `stone_block` (magma-safe) | masonry | 300 |

A workshop built of logs may be built of stone blocks instead, two blocks a log, in half as long again ([14](../02-systems/14-buildings-and-rooms.md) § Placement, Workshops of stone), except the carpenter's (`logs_only`). The kiln is built of blocks, and bricks are blocks. Its magma variant needs no anvil, so it is the magma workshop a fortress can build before it has metal: on a Glasslands site, over one of its two shallow magma pools, a kiln that burns no fuel from the first days.

## Recipe columns

`inputs` as `count × (item | tag | class)` with material constraints in parentheses (a `fuel` input is fuel taken into the product, steel's carbon, on top of the fuel the job burns); `outputs` as `count × item (material source)`; `skill`; `ticks` base; `fuel`; `Q` quality-bearing; `xp`; `spoilable`, in a table that has the column, a batch a low-skill worker can spoil. `from_input` means the output takes the material of the first input; `container` means an empty container of that class is an input and holds the output; "(empty)" on an input takes a container of its kind that holds nothing, and uses it up (a powder keg's barrel). Parenthesised constraints are data: "(a or b)" and "(a, b)" list the allowed materials; "(brewable species)" and "(magma-safe metal)" name a material property; "(same material)" makes every unit of the input share one material; "(matching thread material)" and "(matching cloth material)" take the next stage of the input's material (`materials.md` § Cloth and fiber); a work order's material filter constrains only the input the first output takes its material from. An input that may be cloth takes none of the dressings the fortress keeps ([12](../02-systems/12-workshops-and-professions.md) § Cloth kept for dressings): `make_bed` then takes raw wool, and an input that is only cloth waits.

## Carpenter (`carpentry`)

| id | name | inputs | outputs | ticks | Q | xp |
|---|---|---|---|---|---|---|
| `make_bed` | Bed | 1 log + 2 cloth or wool_raw | 1 bed (from_input) | 150 | yes | 8 |
| `make_bed_straw` | Bed (straw) | 1 log + 3 fiber or straw or reed | 1 bed (from_input) | 150 | yes | 8 |
| `make_table_wood` | Table | 1 log | 1 table | 120 | yes | 6 |
| `make_chair_wood` | Chair | 1 log | 1 chair | 100 | yes | 6 |
| `make_door_wood` | Door | 1 log | 1 door | 120 | yes | 6 |
| `make_hatch_wood` | Hatch | 1 log | 1 hatch | 120 | yes | 6 |
| `make_cabinet_wood` | Cabinet | 2 log | 1 cabinet | 180 | yes | 8 |
| `make_chest_wood` | Chest | 1 log | 1 chest | 120 | yes | 6 |
| `make_coffin_wood` | Coffin | 2 log | 1 coffin | 150 | yes | 6 |
| `make_barrel` | Barrel | 1 log | 1 barrel | 100 | no | 5 |
| `make_bin` | Bin | 1 log | 1 bin | 100 | no | 5 |
| `make_bucket` | Bucket | 1 log | 1 bucket | 80 | no | 4 |
| `make_wood_block` | Wooden blocks | 1 log | 2 wood_block | 60 | no | 3 |
| `make_cage_wood` | Cage | 2 log | 1 cage | 150 | no | 6 |
| `make_nest_box` | Nest box | 1 log | 1 nest_box | 80 | no | 4 |
| `make_weapon_rack_wood` | Weapon rack | 1 log | 1 weapon_rack | 100 | yes | 5 |
| `make_armor_stand_wood` | Armor stand | 1 log | 1 armor_stand | 100 | yes | 5 |
| `make_archery_target` | Archery target | 1 log | 1 archery_target | 80 | no | 4 |
| `make_splint` | Splints | 1 log | 4 splint | 80 | no | 4 |
| `make_crutch` | Crutch | 1 log | 1 crutch | 80 | no | 4 |
| `make_training_axe` | Training axe | 1 log | 1 training_axe | 80 | no | 4 |
| `make_training_sword` | Training sword | 1 log | 1 training_sword | 80 | no | 4 |
| `make_training_spear` | Training spear | 1 log | 1 training_spear | 80 | no | 4 |
| `make_buckler_wood` | Buckler | 1 log | 1 buckler | 100 | yes | 5 |
| `make_shield_wood` | Shield | 1 log + 1 bar | 1 shield (wood) | 150 | yes | 6 |
| `make_club` | Club | 1 log | 1 club | 60 | no | 3 |
| `make_spike_wood` | Wooden spikes | 1 log | 3 spike (wood) | 100 | no | 4 |
| `make_bolts_wood` | Wooden bolts | 1 log | 20 bolt (wood) | 80 | no | 4 |
| `make_hive_wood` | Beehive | 1 log | 1 beehive (from_input) | 100 | no | 4 |

## Mason (`masonry`)

| id | name | inputs | outputs | ticks | Q | xp |
|---|---|---|---|---|---|---|
| `make_stone_block` | Blocks | 1 raw_stone | 2 stone_block | 60 | no | 3 |
| `make_table_stone` | Table | 1 raw_stone | 1 table | 150 | yes | 6 |
| `make_chair_stone` | Chair | 1 raw_stone | 1 chair | 120 | yes | 6 |
| `make_door_stone` | Door | 1 raw_stone | 1 door | 150 | yes | 6 |
| `make_hatch_stone` | Hatch | 1 raw_stone | 1 hatch | 150 | yes | 6 |
| `make_cabinet_stone` | Cabinet | 2 raw_stone | 1 cabinet | 200 | yes | 8 |
| `make_chest_stone` | Chest | 1 raw_stone | 1 chest | 150 | yes | 6 |
| `make_coffin_stone` | Coffin | 2 raw_stone | 1 coffin | 200 | yes | 6 |
| `make_statue` | Statue | 3 raw_stone | 1 statue | 400 | yes | 15 |
| `make_floodgate` | Floodgate | 2 raw_stone | 1 floodgate | 200 | no | 8 |
| `make_nest_box_stone` | Nest box | 1 raw_stone | 1 nest_box | 100 | no | 4 |
| `make_memorial_slab` | Memorial slab (for a dead dwarf) | 1 raw_stone | 1 memorial_slab | 300 (skill `engraving`) | yes | 15 |
| `make_sling_stones` | Sling stones | 1 raw_stone | 30 sling_stone | 60 | no | 2 |
| `make_stone_bed` | Stone bed | 1 raw_stone + 2 cloth or wool_raw | 1 stone_bed (from_input) | 120 | no | 5 |
| `make_stone_bed_straw` | Stone bed (straw) | 1 raw_stone + 3 fiber or straw or reed | 1 stone_bed (from_input) | 120 | no | 5 |
| `cut_bone_blocks` | Bone blocks | 1 fossil | 2 stone_block (from_input) | 80 | no | 3 |
| `make_table_bone` | Bone table | 1 fossil | 1 table (from_input) | 150 | yes | 6 |
| `make_chair_bone` | Bone chair (a throne) | 1 fossil | 1 chair (from_input) | 120 | yes | 6 |
| `make_door_bone` | Bone door | 1 fossil | 1 door (from_input) | 150 | yes | 6 |
| `make_coffin_bone` | Bone coffin | 2 fossil | 1 coffin (from_input) | 200 | yes | 6 |
| `make_statue_bone` | Bone statue | 3 fossil | 1 statue (from_input) | 400 | yes | 15 |
| `mount_skull` | Mount the skull | 1 giant_skull | 1 statue (from_input) | 300 | yes | 15 |
| `make_splint_bone` | Bone splints | 1 bone_pile | 2 splint (from_input) | 80 | no | 4 |
| `make_crutch_bone` | Bone crutch | 2 bone_pile | 1 crutch (from_input) | 100 | no | 4 |

Bone is the treeless site's first building stuff: a fossil, dug from a boneyard's spine and ribs on the surface of a desert, badlands, wetland or tundra map or from the fossil clusters of the sedimentary rock ([03](../02-systems/03-terrain-and-mining.md) § Local map generation, stage 9b), is cut into two blocks of `giant_bone` or made into furniture and statues of bone. Bone blocks are a substitute ([12](../02-systems/12-workshops-and-professions.md) § Substitutes): one fossil for two blocks in 80 ticks against one stone for two in 60 (`make_stone_block`), and the skeleton runs out. A boneyard's skull, dug to its last tile, drops one `giant_skull`, which the mason mounts as a statue of bone: the largest piece of room value a surface site finds lying about.

## Craftsdwarf (`crafting`)

| id | name | inputs | outputs | ticks | Q | xp |
|---|---|---|---|---|---|---|
| `craft_stone` | Stone crafts | 1 raw_stone | 3 craft (random of figurine, ring, amulet; from_input) | 150 | yes | 24 |
| `craft_wood` | Wood crafts | 1 log | 3 craft | 150 | yes | 8 |
| `craft_bone` | Bone crafts | 1 bone_pile | 2 craft (bone) | 150 | yes | 8 |
| `craft_shell` | Shell crafts | 1 shell_piece | 2 craft (shell) | 150 | yes | 8 |
| `make_mug_stone` | Stone mugs | 1 raw_stone | 3 mug | 120 | yes | 6 |
| `make_mug_wood` | Wooden mugs | 1 log | 3 mug | 120 | yes | 6 |
| `make_totem` | Totem | 1 skull | 1 totem | 200 | yes | 10 |
| `make_bolts_bone` | Bone bolts | 1 bone_pile | 15 bolt (bone) | 100 | no | 5 |
| `make_arrows_bone` | Bone arrows | 1 bone_pile | 15 arrow (bone) | 100 | no | 5 |
| `knap_dagger_obsidian` | Obsidian dagger | 1 raw_stone (obsidian) | 1 dagger (from_input) | 120 | yes | 6 |
| `knap_short_sword_obsidian` | Obsidian short sword | 2 raw_stone (obsidian) | 1 short_sword (from_input) | 180 | yes | 8 |
| `knap_dagger_bone` | Bone dagger | 1 bone_pile | 1 dagger (from_input) | 120 | yes | 6 |
| `knap_short_sword_bone` | Bone short sword | 2 bone_pile | 1 short_sword (from_input) | 180 | yes | 8 |
| `knap_spear_obsidian` | Obsidian spear | 1 raw_stone (obsidian) + 1 log | 1 spear (from_input) | 150 | yes | 7 |
| `knap_spear_bone` | Bone spear | 1 bone_pile + 1 log | 1 spear (from_input) | 150 | yes | 7 |
| `make_mug_horn` | Drinking horns | 1 horn | 3 mug (from_input) | 120 | yes | 6 |
| `craft_ivory` | Ivory crafts | 1 tusk | 2 craft (from_input) | 150 | yes | 8 |
| `weave_basket` | Basket | 3 reed (reed) | 1 basket (from_input) | 100 | no | 4 |
| `twist_reed_rope` | Reed rope | 3 reed (reed) | 1 rope (from_input) | 80 | no | 3 |
| `weave_wicker_shield` | Wicker buckler | 3 reed (reed) | 1 buckler (from_input) | 120 | yes | 5 |
| `weave_hive` | Wicker beehive | 3 reed (reed) | 1 beehive (from_input) | 100 | no | 4 |
| `make_candles_tallow` | Tallow candles | 1 tallow | 4 candle (`tallow`) | 80 | no | 3 |
| `make_candles_wax` | Wax candles | 1 beeswax | 4 candle (`beeswax`) | 80 | no | 3 |
| `make_firebrand` | Firebrands | 1 log or bone_pile + 1 tallow or beeswax | 2 firebrand (from_input) | 60 | no | 2 |
| `carve_fossil` | Carve fossil | 1 fossil | 1 figurine (from_input) | 150 | yes | 8 |
| `carve_ivory_statue` | Ivory statue | 3 tusk | 1 statue (from_input) | 400 | yes | 15 |

Stone crafts give 8 experience for each of the three crafts a job makes, 24 a job; the other crafts give 8 a job. A stone comes from one dug tile in three (03 `MINING_STONE_DROP_PERMILLE`) and the crafter walks to each, so a crafter kept on stone crafts makes well under one a day; at 24 a job one reaches level 13, where masterworks start, late in year 3 ([balance.md](balance.md) § Wealth curve). Wood, bone and shell crafts keep 8: their stuff comes without digging, and a crafter kept on wood crafts trains nearly twice as fast as a stone crafter would at 8 (crafting 11 by the end of year 3 against 8, measured in the same fortress), so at 24 wood would bring masterworks in year 2.

The knapped blades are the primitive tier of the dagger, the short sword and the spear, for a fortress with no metal: obsidian cuts at 0.70 and bone at 0.50 of the blade's damage ([weapons-and-armor.md](weapons-and-armor.md) § Melee), made by a crafter with no forge and no fuel.

A carved fossil is a figurine of `giant_bone`, of a beast no one has seen: the Mountainhome pays 150% for one ([caravan-goods.md](caravan-goods.md) § Preferences). An ivory statue takes three tusks, from a tundra boneyard's skull or a butchered mammoth.

Candles are tallow or beeswax, four to a lump, of its material: a tallow candle burns 7 days in a candle stand and smokes now and then, a beeswax one 14 and clean ([14](../02-systems/14-buildings-and-rooms.md) § Candle stands and lanterns). A `maintain` order for candles keeps the stands fed. Firebrands are a stick or a bone dipped in tallow or wax, two to a dip, of the stick's material: the `ignite` job spends one ([03](../02-systems/03-terrain-and-mining.md) § Setting a fire).

Reeds stand in for wood ([12](../02-systems/12-workshops-and-professions.md) § Substitutes): a basket is a bin of reed that holds 15 (`make_bin`), reed rope a rope of reed (`make_rope`), a wicker buckler a buckler of reed that blocks as a wooden one and burns (`make_buckler_wood`), and a wicker beehive is a hive of reed (`make_hive_wood`). Bone splints and crutches, which serve a hospital as wooden ones do (`make_splint`, `make_crutch`), are the mason's (§ Mason), so that a treeless hall splints a break before it has worked out the craftsdwarf's.

## Jeweler (`gem_cutting`)

| id | name | inputs | outputs | ticks | Q | xp |
|---|---|---|---|---|---|---|
| `cut_gem` | Cut gem | 1 rough_gem | 1 cut_gem (from_input) | 200 | yes | 12 |
| `make_glowstone_lamp` | Glowstone lamp | 1 rough_gem (glowstone) + 1 stone_block | 1 statue (glowstone; lights 3×3) | 300 | yes | 15 |

## Mechanic (`mechanics`)

| id | name | inputs | outputs | ticks | Q | xp |
|---|---|---|---|---|---|---|
| `make_mechanism` | Mechanism | 1 raw_stone | 1 mechanism | 200 | yes (affects trap and plate reliability: poor mechanisms jam +50‰) | 10 |
| `make_mechanism_metal` | Metal mechanism | 1 bar (magma-safe metal) | 1 mechanism | 250 | yes | 12 |

## Wood furnace (`smelting`)

| id | name | inputs | outputs | ticks | fuel | xp |
|---|---|---|---|---|---|---|
| `make_charcoal` | Charcoal | 1 log | 1 charcoal_bar | 100 | no | 3 |

## Smelter (`smelting`)

Generated per ore and alloy (see [minerals-and-metals.md](minerals-and-metals.md)). Base: `smelt_*` 150 ticks, xp 6; `alloy_*` 200 ticks, xp 8; `melt_metal_item` 120 ticks, xp 3. `smelt_bituminous_coal` and `smelt_lignite` have `fuel: false`. Authored beside them, with fuel and no quality as the alloys:

| id | name | inputs | outputs | ticks | Q | xp |
|---|---|---|---|---|---|---|
| `make_steel_shell` | Steel (shell flux) | 1 bar (iron) + 3 shell_piece + 1 fuel | 1 bar (steel) | 200 | no | 8 |
| `make_steel_bone_ash` | Steel (bone ash flux) | 1 bar (iron) + 1 bone_ash + 1 fuel | 1 bar (steel) | 200 | no | 8 |

Shells of any shell material (`chitin` included) stand in for `alloy_steel`'s flux stone, three for one, and bone ash from the kiln one for one: substitutes ([12](../02-systems/12-workshops-and-professions.md) § Substitutes). Bone ash takes as many inputs and as long as the flux stone, and costs a kiln job and a fuel before it.

## Forge (`weaponsmithing`, `armorsmithing`, `metalcrafting`)

Bars per item from [weapons-and-armor.md](weapons-and-armor.md) and [items.md](items.md); all `Q` yes unless noted ("no quality" in the outputs); `fuel` yes. The metal crutch stands in for the carpenter's (`make_crutch`, 12 § Substitutes).

| id | name | skill | inputs | outputs | ticks | xp |
|---|---|---|---|---|---|---|
| `forge_dagger` | Dagger | weaponsmithing | 1 bar | 1 dagger | 150 | 8 |
| `forge_short_sword` | Short sword | weaponsmithing | 2 bar | 1 short_sword | 220 | 10 |
| `forge_battle_axe` | Battle axe | weaponsmithing | 2 bar | 1 axe | 220 | 10 |
| `forge_great_axe` | Great axe | weaponsmithing | 3 bar | 1 great_axe | 300 | 12 |
| `forge_mace` | Mace | weaponsmithing | 2 bar | 1 mace | 200 | 10 |
| `forge_warhammer` | Warhammer | weaponsmithing | 2 bar | 1 warhammer | 220 | 10 |
| `forge_maul` | Maul | weaponsmithing | 3 bar | 1 maul | 300 | 12 |
| `forge_spear` | Spear | weaponsmithing | 1 bar + 1 log | 1 spear | 180 | 8 |
| `forge_pike` | Pike | weaponsmithing | 2 bar + 1 log | 1 pike | 250 | 10 |
| `forge_pick` | Pick | weaponsmithing | 2 bar | 1 pick | 200 | 10 |
| `forge_crossbow` | Metal crossbow | weaponsmithing | 1 bar + 1 log | 1 crossbow (metal) | 250 | 10 |
| `forge_bolts` | Bolts | weaponsmithing | 1 bar | 25 bolt | 120 | 5 |
| `forge_arrows` | Arrowheads | weaponsmithing | 1 bar | 25 arrow | 120 | 5 |
| `forge_spikes` | Spikes | weaponsmithing | 1 bar | 3 spike | 120 | 5 |
| `forge_helm` | Helm | armorsmithing | 1 bar | 1 helm | 180 | 8 |
| `forge_mail_shirt` | Mail shirt | armorsmithing | 3 bar | 1 mail_shirt | 350 | 14 |
| `forge_breastplate` | Breastplate | armorsmithing | 4 bar | 1 breastplate | 400 | 16 |
| `forge_gauntlets` | Gauntlets | armorsmithing | 1 bar | 1 gauntlets | 180 | 8 |
| `forge_greaves` | Greaves | armorsmithing | 2 bar | 1 greaves | 250 | 10 |
| `forge_metal_boots` | Metal boots | armorsmithing | 1 bar | 1 metal_boots | 180 | 8 |
| `forge_shield` | Shield | armorsmithing | 2 bar | 1 shield | 220 | 10 |
| `forge_buckler` | Buckler | armorsmithing | 1 bar | 1 buckler | 150 | 8 |
| `forge_anvil` | Anvil | metalcrafting | 5 bar (iron or steel) | 1 anvil | 400 | 15 |
| `forge_chain` | Chain | metalcrafting | 1 bar | 1 chain | 150 | 6 |
| `forge_cage` | Metal cage | metalcrafting | 2 bar | 1 cage | 200 | 8 |
| `forge_metal_block` | Metal blocks | metalcrafting | 1 bar | 2 stone_block (metal; used as `block`) | 100 | 4 |
| `forge_table` | Metal table | metalcrafting | 2 bar | 1 table | 200 | 8 |
| `forge_chair` | Metal chair | metalcrafting | 1 bar | 1 chair | 150 | 6 |
| `forge_door` | Metal door | metalcrafting | 2 bar | 1 door | 200 | 8 |
| `forge_hatch` | Metal hatch | metalcrafting | 1 bar | 1 hatch | 150 | 6 |
| `forge_floodgate` | Metal floodgate | metalcrafting | 2 bar | 1 floodgate | 220 | 8 |
| `forge_cabinet` | Metal cabinet | metalcrafting | 2 bar | 1 cabinet | 220 | 8 |
| `forge_chest` | Metal chest | metalcrafting | 2 bar | 1 chest | 200 | 8 |
| `forge_coffin` | Metal coffin | metalcrafting | 3 bar | 1 coffin | 250 | 8 |
| `forge_statue` | Metal statue | metalcrafting | 4 bar | 1 statue | 400 | 15 |
| `forge_crafts` | Metal crafts | metalcrafting | 1 bar | 3 craft | 150 | 8 |
| `forge_mug` | Metal mugs | metalcrafting | 1 bar | 3 mug | 120 | 6 |
| `forge_bucket` | Metal bucket | metalcrafting | 1 bar | 1 bucket | 100 | 4 |
| `forge_barrel` | Metal barrel | metalcrafting | 2 bar | 1 barrel | 150 | 6 |
| `forge_bin` | Metal bin | metalcrafting | 2 bar | 1 bin | 150 | 6 |
| `forge_crutch` | Metal crutch | metalcrafting | 1 bar | 1 crutch (no quality) | 120 | 4 |

Wooden crossbows, bows and shields are made at the bowyer and carpenter. Leather and cloth armor at the leatherworks and clothier.

## Kitchen (`cooking`)

| id | name | inputs | outputs | ticks | Q | xp |
|---|---|---|---|---|---|---|
| `cook_easy_meal` | Easy meal | 2 ingredient (distinct stacks) | 4 easy_meal | 120 | yes | 6 |
| `cook_fine_meal` | Fine meal | 3 ingredient | 6 fine_meal | 180 | yes | 10 |
| `cook_lavish_meal` | Lavish meal | 4 ingredient | 8 lavish_meal | 250 | yes | 15 |
| `render_fat` | Render fat | 1 fat | 1 tallow | 80 | no | 3 |
| `crush_halite` | Crush rock salt | 1 ore (halite) | 5 salt (`salt`) | 60 | no | 3 |
| `salt_meat` | Salt meat | 5 raw_meat (same material) + 1 salt | 5 cured_meat (from_input) | 100 | no | 5 |
| `salt_fish` | Salt fish | 5 raw_fish (same material) + 1 salt | 5 cured_fish (from_input) | 100 | no | 5 |
| `cure_meat_nitre` | Cure meat with nitre | 5 raw_meat (same material) + 1 nitre | 5 cured_meat (from_input) | 100 | no | 5 |
| `cure_fish_nitre` | Cure fish with nitre | 5 raw_fish (same material) + 1 nitre | 5 cured_fish (from_input) | 100 | no | 5 |
| `make_soap` | Soap | 1 tallow + 1 potash | 2 soap (`soap`) | 100 | no | 4 |
| `process_flax` | Process flax | 1 plant_food (flax) | 2 fiber (flax_fiber) | 100 | no | 4 |
| `process_sporecloth` | Process sporecloth | 1 plant_food (sporecloth) | 2 fiber (sporecloth_fiber) | 100 | no | 4 |
| `cook_feast` | Feast | 1 salt or honey or plant_food (salt, honey, wyrmtongue) + 6 ingredient (distinct stacks) | 20 feast (a stack of servings; from input 2) | 400 | yes | 20 |

A feast is a stack of 20 servings of the first of its six ingredients, seasoned with salt, honey or wyrmtongue; the seasoning is named first so that the six ingredients are fetched from what is left ([12](../02-systems/12-workshops-and-professions.md) § Feasts). Ingredients: the items tagged `ingredient` ([items.md](items.md) § Meal ingredients), which leaves out meals, tallow and milk. Each recipe consumes one unit from each input stack. A meal with salt among its ingredients is salted: "salted boar stew", and `ate_salted_meal` beside its own thought ([12](../02-systems/12-workshops-and-professions.md) § Smoke, salt and the smokehouse). Salting meat or fish burns no fuel: the desert's way of keeping meat. Nitre from a nitre bed cures it as salt does, one for five, for a fortress with no salt.

## Still (`brewing`)

| id | name | inputs | outputs | ticks | fuel | Q | xp |
|---|---|---|---|---|---|---|---|
| `brew` | Brew drink | 4 plant_food (brewable species) + container barrel | 20 drink (species' drink material) in the barrel | 200 | no | no | 8 |
| `brew_hopped` | Brew hopped ale | 4 plant_food (barley) + 1 plant_food (hops) + container barrel | 20 drink (hopped_ale) | 220 | no | no | 10 |
| `distill` | Distil spirits | 20 drink (ale or wine group; same material) + container barrel | 10 drink (deepfire) in the barrel | 250 | yes | no | 10 |
| `brew_mead` | Brew mead | 4 honey + container barrel | 20 drink (mead) in the barrel | 200 | no | no | 8 |

`fuel`: the recipe burns one fuel bar. "(ale or wine group)" takes a drink whose material is of the `drink/ale` or `drink/wine` group ([items.md](items.md) § Drink); distilling leaves the source barrel a free container ([12](../02-systems/12-workshops-and-professions.md) § Spirits).

## Laboratory (`alchemy`)

| id | name | inputs | outputs | ticks | Q | xp |
|---|---|---|---|---|---|---|
| `distill_rune` | Distill rune | 2 glowcap | 1 rune_vial (rune) | 150 | no | 6 |
| `grind_glowstone` | Grind glowstone | 1 rough_gem (glowstone) | 4 rune_vial (rune) | 200 | no | 8 |
| `quench_deepsilver` | Quench deepsilver | 1 bar (deepsilver) | 12 rune_vial (rune) | 250 | no | 12 |
| `render_ichor` | Render ichor | 1 hollow_ichor | 6 rune_vial (rune) | 200 | no | 10 |
| `grind_powder` | Grind blasting powder | 1 nitre + 1 ore (brimstone) + 1 charcoal_bar | 3 powder (`blasting_powder`) | 200 | no | 8 |
| `fill_powder_keg` | Fill a powder keg | 5 powder + 1 barrel (empty) | 1 powder_keg (`blasting_powder`) | 100 | no | 5 |
| `make_salve` | Grind brimstone salve | 1 ore (brimstone) + 1 tallow | 2 salve (`brimstone`) | 120 | no | 6 |

One lamp over eight tiles grows 0.83 glowcap a day, which is 0.42 vials a day (*unmeasured*). A year is 112 days, so four lamps give 1.7 vials a day and 190 a year.

Quenching a deepsilver bar wakes the Hollow as mining a tile of it does ([25](../02-systems/25-runecraft.md) § Deepsilver).

Blasting powder is ground from a nitre (a nitre bed's, [14](../02-systems/14-buildings-and-rooms.md) § The nitre bed), a brimstone ore (dug beside magma) and a charcoal; a powder keg is five powder sealed in an empty barrel, which it uses up. A miner packs kegs into a charge ([03](../02-systems/03-terrain-and-mining.md) § Blasting). Brimstone salve is brimstone ground into tallow, a medicine against infection ([17](../02-systems/17-health-and-medicine.md) § Infection).

### Draughts

Each brews two draughts ([items.md](items.md) § Draughts). `spoilable`: an alchemist below level 10 can spoil the batch, and every output is then a murky draught ([12](../02-systems/12-workshops-and-professions.md) § Operation).

| id | name | inputs | outputs | ticks | Q | xp | spoilable |
|---|---|---|---|---|---|---|---|
| `brew_mending_draught` | Brew draught of mending | 1 rune_vial + 2 brightleaf | 2 mending_draught | 150 | yes | 8 | yes |
| `brew_stout_draught` | Brew draught of stoutness | 1 rune_vial + 2 plant_food (pale_bell) | 2 stout_draught | 150 | yes | 8 | yes |
| `brew_quick_draught` | Brew draught of quickness | 1 rune_vial + 2 plant_food (sweetroot) | 2 quick_draught | 150 | yes | 8 | yes |
| `brew_calm_draught` | Brew calming draught | 1 rune_vial + 2 plant_food (hops) | 2 calm_draught | 150 | yes | 8 | yes |
| `brew_hollowsight_draught` | Brew draught of hollowsight | 1 rune_vial + 1 hollow_ichor | 2 hollowsight_draught | 150 | yes | 8 | yes |
| `brew_wyrmblood_draught` | Brew draught of wyrmblood | 1 rune_vial + 1 wyrmscale | 2 wyrmblood_draught | 150 | yes | 8 | yes |

## Runeforge (`runesmithing`)

No fuel. Authored:

| id | name | inputs | outputs | ticks | Q | xp | spoils |
|---|---|---|---|---|---|---|---|
| `make_rune_robe` | Runed robe | 3 cloth (sporecloth_cloth) + 2 rune_vial | 1 rune_robe (from_input) | 250 | yes | 12 | — |
| `make_circlet` | Circlet | 1 bar (silver, gold, electrum, platinum or deepsilver) + 1 cut_gem + 2 rune_vial | 1 circlet (from_input) | 220 | yes | 10 | — |
| `inscribe_burst_rune` | Burst rune | 1 stone_block + 1 rough_gem (glowstone) | 1 burst_rune (from_input) | 200 | no | 10 | under skill 3 |

The burst rune is a stone block inscribed with a glowstone the runesmith grinds into it: a blast in a line, set in a face by a miner ([03](../02-systems/03-terrain-and-mining.md) § Blasting, the burst rune). `spoils`: a runesmith under that `runesmithing` skill spoils the stone `RUNE_SPOIL_PERMILLE` of the time, and the job ends with its inputs spent and nothing made (`RecipeSpoiled`, [12](../02-systems/12-workshops-and-professions.md) § Operation).

Generated per row of `spells` ([weapons-and-armor.md](weapons-and-armor.md) § Spells): `make_wand_<stone>` is 1 log + 1 cut_gem (the stone) → 1 wand of the log's wood, 200 ticks, `Q` yes, xp 10; `make_staff_<stone>` is 1 log + 1 cut_gem (the stone) + 1 bar → 1 staff of the bar's metal, 300 ticks, `Q` yes, xp 12. The output's stone is the gem's material. A work order's material filter picks the wand's wood and the staff's metal.

Generated per row of `enchants` ([weapons-and-armor.md](weapons-and-armor.md) § Enchantments) with no `workshop`: `set_<slot>_<enchant>` sets the row's stone in an item, `Q` yes. A row that names a workshop has its setting there, with the skill of that workshop's recipes and by the same rules (the bowyer's fletching, § Bowyer). It is a transform recipe: it has no outputs, input 0 is kept and gains the enchantment, and an order for it is `once` only ([12-workshops-and-professions.md](../02-systems/12-workshops-and-professions.md) § Work orders). Its name is the slot's word with the row's suffix ("Keen weapon", "Ammunition of rime"); a row whose slot and suffix an earlier row in the table already has adds its stone in brackets, with spaces for underscores ("Weapon of embers (ember gland)").

| slot | input 0, kept | then | ticks | xp |
|---|---|---|---|---|
| weapon | 1 of every melee weapon type (`weapons` rows with no launcher that are not for training), as alternatives | the stone + the row's vials in rune_vial | 300 | 15 |
| armor | 1 of every `armor` row with a layer (of the row's `only` slot when it has one), as alternatives | the same | 300 | 15 |
| ammo | 25 of bolt or arrow (units) | the same (a row of 0 vials takes no vial input) | 200 | 10 |

The stone is 1 cut_gem of a gem material, 1 bar of a metal (`deep`: a deepsilver bar) and 1 of the item for an item id (`wyrmscale`, `hollow_ichor`, `spider_venom`, `ember_gland`).

## Tannery (`tanning`)

| id | name | inputs | outputs | ticks | Q | xp |
|---|---|---|---|---|---|---|
| `tan_hide` | Tan hide | 1 raw_hide or salted_hide | 1 leather_piece (`leather`) | 150 | no | 6 |

A salted hide tans as a raw hide does ([13](../02-systems/13-items-and-storage.md) § Curing).

## Leatherworks (`leatherworking`)

| id | name | inputs | outputs | ticks | Q | xp |
|---|---|---|---|---|---|---|
| `make_cap` | Cap | 1 leather_piece | 1 cap | 120 | yes | 6 |
| `make_leather_jerkin` | Leather jerkin | 3 leather_piece | 1 leather_jerkin | 220 | yes | 10 |
| `make_bracers` | Bracers | 1 leather_piece | 1 bracers | 120 | yes | 6 |
| `make_leggings` | Leather leggings | 2 leather_piece | 1 leggings | 180 | yes | 8 |
| `make_leather_boots` | Leather boots | 1 leather_piece | 1 leather_boots | 120 | yes | 6 |
| `make_quiver` | Quiver | 1 leather_piece | 1 quiver | 100 | no | 5 |
| `make_bag_leather` | Leather bag | 1 leather_piece | 1 bag | 100 | no | 5 |
| `make_sling` | Sling | 1 leather_piece | 1 sling | 80 | yes | 5 |
| `make_tunic_leather` | Leather tunic | 2 leather_piece | 1 tunic | 150 | yes | 6 |
| `make_trousers_leather` | Leather trousers | 2 leather_piece | 1 trousers | 150 | yes | 6 |
| `make_boots_leather` | Boots | 1 leather_piece | 1 boots | 100 | yes | 5 |
| `cut_leather_rope` | Leather rope | 2 leather_piece | 1 rope (from_input) | 120 | no | 3 |
| `make_scale_shirt` | Scale shirt | 3 shell_piece or bone_pile or horn (same material) + 1 leather_piece or cloth | 1 scale_shirt (from_input) | 330 | yes | 12 |
| `make_scale_skirt` | Scale skirt | 2 shell_piece or bone_pile or horn (same material) + 1 leather_piece or cloth | 1 scale_skirt (from_input) | 270 | yes | 10 |

A scale piece takes the material of its plates: shell, chitin, bone or horn ([weapons-and-armor.md](weapons-and-armor.md) § Armor).

## Loom (`weaving`)

| id | name | inputs | outputs | ticks | Q | xp |
|---|---|---|---|---|---|---|
| `spin_thread` | Spin thread | 1 fiber or 1 wool_raw (flax_fiber, sporecloth_fiber, wool) | 1 thread (matching thread material) | 80 | no | 4 |
| `weave_cloth` | Weave cloth | 2 thread (same material) | 1 cloth (matching cloth material) | 150 | no | 6 |
| `spin_coarse_thread` | Spin coarse thread | 2 fiber or reed (reed, cactus_fiber, nettle_fiber; same material) | 1 thread (matching thread material) | 100 | no | 4 |
| `collect_web` | not a recipe: `gather` on a web tile yields 1 thread (`silk_web`) | | | | | |

Silk needs no recipe of its own: `weave_cloth` takes 2 `silk_web` thread to 1 `silk_cloth` by its stage ([materials.md](materials.md) § Cloth and fiber). The webs come from a spider ranch, a caged giant cave spider in a built cage, gathered daily by a gather zone over its room ([09](../02-systems/09-hunting-gathering-fishing.md) § Gathering).

## Clothier (`clothesmaking`)

| id | name | inputs | outputs | ticks | Q | xp |
|---|---|---|---|---|---|---|
| `make_tunic` | Tunic | 2 cloth | 1 tunic | 120 | yes | 6 |
| `make_trousers` | Trousers | 2 cloth | 1 trousers | 120 | yes | 6 |
| `make_boots_cloth` | Cloth boots | 1 cloth | 1 boots | 100 | yes | 5 |
| `make_cloak` | Cloak | 3 cloth (wool_cloth) | 1 cloak | 180 | yes | 8 |
| `make_gambeson` | Gambeson | 3 cloth | 1 gambeson | 220 | yes | 10 |
| `make_bag_cloth` | Cloth bag | 1 cloth | 1 bag | 80 | no | 4 |
| `make_rope` | Rope | 2 thread | 1 rope | 100 | no | 4 |
| `make_bandages` | Bandages | 1 cloth | 4 bandage | 60 | no | 3 |
| `make_bedding` | Bedding | 2 cloth + 2 straw or wool_raw or feather (same material) | 1 bedding (from_input) | 150 | yes | 6 |
| `make_pillow` | Pillow | 1 cloth + 1 straw or wool_raw or feather | 1 pillow (from_input) | 80 | yes | 4 |

## Farmer's workshop (`farming`, `animal_care`)

| id | name | skill | inputs | outputs | ticks | Q | xp |
|---|---|---|---|---|---|---|---|
| `mill_flour` | Mill flour | farming | 2 plant_food (barley, cavewheat or rye) + container bag | 3 flour in the bag | 120 | no | 5 |
| `make_cheese` | Make cheese | animal_care | 3 milk | 2 cheese | 150 | yes | 6 |
| `press_honeycomb` | Press honeycomb | animal_care | 1 honeycomb | 1 honey + 1 beeswax (`beeswax`) | 80 | no | 4 |
| (`milk_animal`, `shear_animal` are jobs, not recipes) | | | | | | | |

## Butcher (`butchery`)

`butcher` is a job (09); yields are computed from the species. No recipe rows.

## Kennel (`animal_training`)

`train_animal` and `tame_animal` are jobs (08). No recipe rows.

## Bowyer (`carpentry`)

| id | name | inputs | outputs | ticks | Q | xp |
|---|---|---|---|---|---|---|
| `make_bow` | Bow | 1 log | 1 bow (from_input; yew: power 1.10) | 180 | yes | 8 |
| `make_horn_bow` | Horn bow | 1 log + 1 horn | 1 horn_bow (from_input) | 220 | yes | 9 |
| `make_crossbow_wood` | Crossbow | 1 log | 1 crossbow (wood) | 220 | yes | 10 |
| `make_arrows_wood` | Wooden arrows | 1 log | 20 arrow (wood) | 80 | no | 4 |

A horn bow shoots as a yew bow (power 1.10) whatever its wood, and a yew horn bow is no better: the horn stands in for the yew, at a horn and 40 ticks more. Generated: `set_ammo_fletched`, "Fletched ammunition", from the `fletched` enchantment, which names the bowyer ([weapons-and-armor.md](weapons-and-armor.md) § Enchantments): 25 bolts or arrows, kept, + 1 feather, no vials, 200 ticks, `Q` yes, xp 10, skill `carpentry`. It is a setting by every rule of § Runeforge: a transform recipe, `once` orders only, and a fletched set takes no stone after.

## Kiln (`pottery`)

Every kiln recipe burns a fuel, unless the kiln is the magma kiln. A brick is a `stone_block` of `brick`; a glass block a `stone_block` of `glass`: glass comes out of the kiln as blocks, with no glass item between.

| id | name | inputs | outputs | ticks | Q | xp |
|---|---|---|---|---|---|---|
| `fire_bricks` | Bricks | 1 soil_load (clay) | 1 stone_block (`brick`) | 80 | no | 4 |
| `make_pot` | Pot | 1 soil_load (clay) | 1 pot (`earthenware`) | 100 | no | 4 |
| `make_jug` | Clay jug | 1 soil_load (clay) | 1 bucket (`earthenware`) | 80 | no | 4 |
| `make_mugs_clay` | Clay mugs | 1 soil_load (clay) | 3 mug (`earthenware`) | 120 | yes | 6 |
| `make_glass_block` | Glass block | 2 soil_load (sand) | 1 stone_block (`glass`) | 150 | no | 6 |
| `make_glass_block_potash` | Glass blocks (potash) | 2 soil_load (sand) + 1 potash | 2 stone_block (`glass`) | 200 | no | 8 |
| `make_mugs_glass` | Glass mugs | 1 stone_block (glass) | 3 mug (`glass`) | 120 | yes | 6 |
| `burn_potash` | Potash | 1 log | 2 potash (`potash`) | 80 | no | 3 |
| `burn_bone_ash` | Bone ash | 2 bone_pile | 1 bone_ash (`bone`) | 80 | no | 3 |
| `crush_fossil` | Crush fossil | 1 fossil | 2 bone_ash (`bone`) | 100 | no | 4 |
| `make_hive_clay` | Clay beehive | 1 soil_load (clay) | 1 beehive (`earthenware`) | 100 | no | 4 |
| `make_lantern` | Lantern | 1 stone_block (glass) + 1 candle | 1 lantern (`glass`) | 150 | yes | 8 |

A lantern is a glass block and a candle: a light that never burns out, at the price of glass. Five are substitutes ([12](../02-systems/12-workshops-and-professions.md) § Substitutes): a brick is 1 clay load and a fuel for one block against the mason's 1 stone for two (`make_stone_block`); a pot holds 10 against a barrel's 20 for one input and a fuel (`make_barrel`); a clay jug, clay mugs and a clay beehive take a fuel beside the input that a bucket, stone mugs and a wooden hive take alone (`make_bucket`, `make_mug_stone`, `make_hive_wood`).

## Smokehouse (`cooking`)

Every smokehouse recipe burns a fuel: a coal or charcoal bar, or two half fuels. Smoking is the forest's way of keeping meat, faster than a rack.

| id | name | inputs | outputs | ticks | Q | xp |
|---|---|---|---|---|---|---|
| `smoke_meat` | Smoke meat | 5 raw_meat (same material) | 5 cured_meat (from_input) | 150 | no | 6 |
| `smoke_fish` | Smoke fish | 5 raw_fish (same material) | 5 cured_fish (from_input) | 150 | no | 6 |

## Studies

A fortress knows the workshops and recipes it can build and order ([12](../02-systems/12-workshops-and-professions.md) § Studies). A workshop that no row of the first table opens is known from the start: the carpenter's, the mason's, the kitchen and the still. A recipe that no row of the second table names is known as soon as its workshop is: 106 of the 279. The rest are worked out by a study, or brought by a dwarf who knows the craft.

`at` is the workshop type the study is done at (its magma variant too); `skill` the craft the study uses: the job's labor is its labor, and when the row names several (one labor between them), the worker's highest of them counts; `size` the points that finish the study; `trial` what one trial uses up, written as a recipe's inputs are, and named in the game as an input is, by the item type's name without a material ([items.md](items.md) § Names without a material: the kiln's "1 load of soil or block"); `after` a study at the same workshop that must be done first; `opens` the workshop type the study makes known; `recipes` the recipes it makes known, every one of them made at `at`. `brought by`: the crafts that make the workshop known when a dwarf of the fortress has one of them at `CRAFT_KNOWN_LEVEL` (12 § Studies); `—`, a workshop only a study opens.

Every workshop study is done at one of the four starting workshops, picked by what the new workshop works: wood, thread and charcoal at the carpenter's, stone and metal at the mason's, beasts and food at the kitchen, mixtures at the still. No workshop study waits on another. A trial takes something the new workshop works, as raw as can be had: the leatherworks' a raw hide or a leather piece, so it does not wait for the tannery; the butcher's and the kennel's a meal of the embark's own food, so neither waits for a kill. The forge's trial takes a bar and the runeforge's a bar and a gem, as their work does. No need waits on a study: flax and sporecloth are processed into fiber at the kitchen, so a new hall stuffs its beds and pallets from the start, and bone splints and crutches are made at the mason's. The sizes are 30 (the three workshops a first-year fortress wants within weeks, and small side studies), 60, 100 (the smelter, the forge, the laboratory, the runeforge, and middle studies) and 150 (the last study of a line). The squad's first kit, `forge_blades` and `forge_mail`, are 60 with a trial of 1 bar: at 100 and 2 bars they took 40 of the first year's bars and the three-year fortress's squad reached its fighting bar in 9 of 26 seed-shifts at peril 2 and 1 of 24 at peril 4, against 22 and 6 knowing everything (T-1229, [`reports/data/2026-12-16-t1229-studies-measure.md`](../../reports/data/2026-12-16-t1229-studies-measure.md)). The other sizes and trials were measured there and kept.

### Workshop studies

| id | name | at | opens | skill | size | trial | brought by |
|---|---|---|---|---|---|---|---|
| `ws_bowyer` | Bowyer's workshop | `carpenter` | `bowyer` | carpentry | 60 | 1 log | — |
| `ws_loom` | Loom | `carpenter` | `loom` | weaving | 60 | 1 fiber or wool_raw or reed or thread | weaving |
| `ws_clothier` | Clothier's shop | `carpenter` | `clothier` | clothesmaking | 60 | 1 cloth or thread or fiber or wool_raw or reed | clothesmaking |
| `ws_wood_furnace` | Wood furnace | `carpenter` | `wood_furnace` | smelting | 60 | 1 log | smelting |
| `ws_craftdwarf` | Craftsdwarf's workshop | `mason` | `craftdwarf` | crafting | 30 | 1 raw_stone | crafting |
| `ws_mechanic` | Mechanic's workshop | `mason` | `mechanic` | mechanics | 60 | 1 raw_stone | mechanics |
| `ws_kiln` | Kiln | `mason` | `kiln` | pottery | 60 | 1 soil_load or stone_block | pottery |
| `ws_jeweler` | Jeweler's workshop | `mason` | `jeweler` | gem_cutting | 60 | 1 rough_gem | gem_cutting |
| `ws_smelter` | Smelter | `mason` | `smelter` | smelting | 100 | 1 ore | smelting |
| `ws_forge` | Forge | `mason` | `forge` | weaponsmithing, armorsmithing or metalcrafting | 100 | 1 bar | weaponsmithing, armorsmithing or metalcrafting |
| `ws_runeforge` | Runeforge | `mason` | `runeforge` | runesmithing | 100 | 1 bar + 1 rough_gem | — |
| `ws_butcher` | Butcher's shop | `kitchen` | `butcher` | butchery | 30 | 1 raw_meat or raw_fish or easy_meal | butchery |
| `ws_farmers_workshop` | Farmer's workshop | `kitchen` | `farmers_workshop` | farming | 30 | 1 plant_food | — |
| `ws_kennel` | Kennel | `kitchen` | `kennel` | animal_training | 60 | 1 easy_meal or raw_meat or raw_fish | animal_training |
| `ws_smokehouse` | Smokehouse | `kitchen` | `smokehouse` | cooking | 60 | 1 raw_meat or raw_fish | — |
| `ws_tannery` | Tannery | `kitchen` | `tannery` | tanning | 60 | 1 raw_hide | tanning |
| `ws_leatherworks` | Leatherworks | `kitchen` | `leatherworks` | leatherworking | 60 | 1 raw_hide or leather_piece | leatherworking |
| `ws_alchemist` | Laboratory | `still` | `alchemist` | alchemy | 100 | 1 glowcap or ore (glowcap, brimstone) | — |

### Recipe studies

| id | name | at | skill | size | trial | after | recipes |
|---|---|---|---|---|---|---|---|
| `carp_fittings` | Fittings | `carpenter` | carpentry | 60 | 1 log | — | `make_cabinet_wood`, `make_chest_wood`, `make_hatch_wood` |
| `carp_animals` | Animal keeping | `carpenter` | carpentry | 60 | 1 log | — | `make_cage_wood`, `make_nest_box`, `make_hive_wood` |
| `carp_drill` | Drill yard | `carpenter` | carpentry | 60 | 1 log | — | `make_archery_target`, `make_armor_stand_wood`, `make_training_axe`, `make_training_spear`, `make_training_sword`, `make_weapon_rack_wood` |
| `carp_arms` | Wooden arms | `carpenter` | carpentry | 60 | 1 log | — | `make_buckler_wood`, `make_bolts_wood`, `make_club`, `make_shield_wood`, `make_spike_wood` |
| `mason_fittings` | Fittings | `mason` | masonry | 60 | 1 raw_stone | — | `make_cabinet_stone`, `make_chest_stone`, `make_floodgate`, `make_hatch_stone`, `make_nest_box_stone` |
| `mason_statuary` | Statuary | `mason` | masonry | 150 | 1 raw_stone | — | `make_statue`, `make_statue_bone`, `mount_skull` |
| `kit_fine` | Fine cooking | `kitchen` | cooking | 60 | 2 ingredient | — | `cook_fine_meal`, `cook_lavish_meal` |
| `kit_curing` | Curing | `kitchen` | cooking | 60 | 1 raw_meat or raw_fish + 1 salt or nitre | — | `salt_meat`, `salt_fish`, `cure_meat_nitre`, `cure_fish_nitre` |
| `kit_soap` | Soap | `kitchen` | cooking | 30 | 1 tallow | — | `make_soap` |
| `kit_feast` | Feast | `kitchen` | cooking | 150 | 3 ingredient | `kit_fine` | `cook_feast` |
| `still_hops` | Hops and honey | `still` | brewing | 60 | 1 plant_food or honey (hops, honey) | — | `brew_hopped`, `brew_mead` |
| `still_spirits` | Spirits | `still` | brewing | 100 | 5 drink | — | `distill` |
| `bow_crossbow` | Crossbow | `bowyer` | carpentry | 60 | 1 log | — | `make_crossbow_wood` |
| `bow_fine` | Fine archery | `bowyer` | carpentry | 60 | 1 log | — | `make_horn_bow`, `set_ammo_fletched`, `set_ammo_fire_tipped` |
| `cloth_warm` | Warm and padded | `clothier` | clothesmaking | 60 | 1 cloth | — | `make_cloak`, `make_gambeson` |
| `cloth_bedding` | Bedding | `clothier` | clothesmaking | 60 | 1 cloth | — | `make_bedding`, `make_pillow` |
| `craft_carving` | Fine carving | `craftdwarf` | crafting | 60 | 1 bone_pile or shell_piece or horn or tusk | — | `craft_shell`, `make_totem`, `make_mug_horn`, `craft_ivory`, `carve_fossil`, `carve_ivory_statue` |
| `craft_knapping` | Knapping and bone points | `craftdwarf` | crafting | 60 | 1 bone_pile or raw_stone | — | `make_arrows_bone`, `make_bolts_bone`, `knap_dagger_obsidian`, `knap_short_sword_obsidian`, `knap_dagger_bone`, `knap_short_sword_bone`, `knap_spear_obsidian`, `knap_spear_bone` |
| `craft_chandlery` | Chandlery | `craftdwarf` | crafting | 60 | 1 tallow or beeswax | — | `make_candles_wax`, `make_candles_tallow`, `make_firebrand` |
| `craft_wicker` | Wickerwork | `craftdwarf` | crafting | 30 | 3 reed | — | `weave_wicker_shield`, `weave_hive` |
| `mech_metal` | Metal mechanism | `mechanic` | mechanics | 60 | 1 bar | — | `make_mechanism_metal` |
| `kiln_ash` | Ash and potash | `kiln` | pottery | 30 | 1 log or bone_pile | — | `burn_potash`, `burn_bone_ash`, `crush_fossil` |
| `kiln_glass` | Glass | `kiln` | pottery | 100 | 2 soil_load (sand) | — | `make_glass_block`, `make_glass_block_potash`, `make_mugs_glass`, `make_lantern` |
| `jewel_lamp` | Glowstone lamp | `jeweler` | gem_cutting | 60 | 1 rough_gem (glowstone) | — | `make_glowstone_lamp` |
| `smelt_alloys` | Alloys | `smelter` | smelting | 100 | 1 bar | — | `alloy_bismuth_bronze`, `alloy_brass`, `alloy_bronze`, `alloy_electrum`, `alloy_pewter` |
| `smelt_steel` | Steel | `smelter` | smelting | 150 | 1 bar (iron) + 1 fuel | — | `alloy_steel`, `make_steel_shell`, `make_steel_bone_ash` |
| `forge_blades` | Blades and hammers | `forge` | weaponsmithing | 60 | 1 bar | — | `forge_mace`, `forge_short_sword`, `forge_warhammer` |
| `forge_great` | Great weapons | `forge` | weaponsmithing | 150 | 2 bar | `forge_blades` | `forge_great_axe`, `forge_maul`, `forge_pike` |
| `forge_missiles` | Missiles | `forge` | weaponsmithing | 60 | 1 bar | — | `forge_arrows`, `forge_bolts`, `forge_crossbow`, `forge_spikes` |
| `forge_mail` | Mail and shield | `forge` | armorsmithing | 60 | 1 bar | — | `forge_mail_shirt`, `forge_metal_boots`, `forge_shield` |
| `forge_plate` | Plate | `forge` | armorsmithing | 150 | 2 bar | `forge_mail` | `forge_breastplate`, `forge_gauntlets`, `forge_greaves` |
| `forge_furniture` | Metal furniture | `forge` | metalcrafting | 100 | 1 bar | — | `forge_cabinet`, `forge_chair`, `forge_chest`, `forge_coffin`, `forge_door`, `forge_floodgate`, `forge_hatch`, `forge_statue`, `forge_table` |
| `forge_wares` | Metal wares | `forge` | metalcrafting | 60 | 1 bar | — | `forge_barrel`, `forge_bin`, `forge_bucket`, `forge_crafts`, `forge_mug`, `forge_crutch` |
| `forge_heavy` | Heavy castings | `forge` | metalcrafting | 100 | 2 bar | — | `forge_anvil`, `forge_cage`, `forge_metal_block` |
| `rune_staffs` | Staffs | `runeforge` | runesmithing | 100 | 1 log + 1 bar | — | `make_staff_garnet`, `make_staff_amethyst`, `make_staff_quartz`, `make_staff_emerald`, `make_staff_sapphire`, `make_staff_ruby`, `make_staff_diamond`, `make_staff_glowstone`, `make_staff_brimstone` |
| `rune_burst` | Burst rune | `runeforge` | runesmithing | 60 | 1 stone_block | — | `inscribe_burst_rune` |
| `rune_wear` | Rune-wear | `runeforge` | runesmithing | 100 | 2 rune_vial | — | `make_rune_robe`, `make_circlet` |
| `rune_weapon` | Weapon settings | `runeforge` | runesmithing | 150 | 2 rune_vial | — | `set_weapon_keen`, `set_weapon_ember`, `set_weapon_rime`, `set_weapon_sure`, `set_weapon_fearsome`, `set_weapon_blaze`, `set_weapon_sunder`, `set_weapon_deep`, `set_weapon_hollowbane`, `set_weapon_venomed`, `set_weapon_ember_gland`, `set_weapon_ember_brimstone` |
| `rune_armor` | Armour settings | `runeforge` | runesmithing | 150 | 2 rune_vial | — | `set_armor_stout`, `set_armor_emberward`, `set_armor_rimeward`, `set_armor_adamant`, `set_armor_glowing`, `set_armor_wyrmhide`, `set_armor_hollowsight`, `set_armor_calm`, `set_armor_emberward_brimstone` |
| `rune_ammo` | Ammunition settings | `runeforge` | runesmithing | 60 | 1 rune_vial | — | `set_ammo_ember_ammo`, `set_ammo_rime_ammo`, `set_ammo_seeking`, `set_ammo_ember_ammo_brimstone` |
| `farm_dairy` | Dairy and honey | `farmers_workshop` | animal_care | 30 | 1 milk or honeycomb | — | `make_cheese`, `press_honeycomb` |
| `leather_armour` | Leather armour | `leatherworks` | leatherworking | 60 | 1 leather_piece | — | `make_bracers`, `make_cap`, `make_leather_boots`, `make_leather_jerkin`, `make_leggings` |
| `leather_archer` | Archer's kit | `leatherworks` | leatherworking | 30 | 1 leather_piece | — | `make_quiver`, `make_sling` |
| `leather_scale` | Scale armour | `leatherworks` | leatherworking | 100 | 2 shell_piece or bone_pile or horn | `leather_armour` | `make_scale_shirt`, `make_scale_skirt` |
| `lab_sources` | Rune sources | `alchemist` | alchemy | 60 | 2 glowcap | — | `grind_glowstone`, `quench_deepsilver`, `render_ichor` |
| `lab_draughts` | Draughts | `alchemist` | alchemy | 100 | 1 rune_vial | — | `brew_mending_draught`, `brew_stout_draught`, `brew_quick_draught`, `brew_calm_draught` |
| `lab_deep` | Deep draughts | `alchemist` | alchemy | 150 | 2 rune_vial | `lab_draughts` | `brew_hollowsight_draught`, `brew_wyrmblood_draught` |
| `lab_powder` | Blasting powder | `alchemist` | alchemy | 100 | 1 nitre or ore (nitre, brimstone) | — | `grind_powder`, `fill_powder_keg` |


## Recipe counts

Carpenter 29, mason 24, craftsdwarf 26, jeweler 2, mechanic 2, wood furnace 1, smelter (generated: 18 ores + 6 alloys + 1 melt = 25; authored 2), forge 41, kitchen 13, still 4, tannery 1, leatherworks 14, loom 3, clothier 10, farmer's workshop 3, bowyer 4 (and generated: 1 fletching and 1 fire arrows), kiln 12, smokehouse 2, laboratory 13 (6 of them draughts), runeforge 3 (and generated: 2 per spell = 18, and 1 per enchantment with no workshop = 25). Total 279: 106 known with their workshop, 173 opened by the 48 recipe studies (§ Studies).

## Time arithmetic

A level-6 carpenter (factor 148%) makes a bed in 150 × 100/148 ≈ 101 ticks, about five seconds at 1×; a legendary one in 58 ticks. A level-0 armorsmith needs 400 ticks for a breastplate; a level-12 one 205 ticks. Meals: a level-4 cook makes 4 easy meals in 91 ticks; twenty dwarves eat about 30 meals a day, which is 8 cooking jobs or 12 minutes of a cook's day.
