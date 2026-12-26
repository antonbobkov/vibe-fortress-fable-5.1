# Materials

**Owner:** content (`materials`) · **Depends on:** [`../02-systems/05-materials-and-temperature.md`](../02-systems/05-materials-and-temperature.md), [glyphs-and-colors.md](glyphs-and-colors.md)

Every material the game knows. Ores, metals and gems have their own extended rows in [minerals-and-metals.md](minerals-and-metals.md) and are listed here only for completeness of ids and base properties. Plant, meat and hide materials are generated from species rows as described at the end.

Columns: `value` is marks per unit; `density` is relative (water 100; used for carry weight and stone-fall damage); `hardness` scales dig time (100 = one `DIG_BASE_TICKS`) and blunt resistance; `meltsAtC` is the melting or burning point (materials with `meltsAtC ≤ MAGMA_C` = 1200 are destroyed by magma); `burnTicks` applies to burnable materials as the burn duration of a tile made of it; `color` names a palette entry.

## Stone (natural layers)

| id | name | class | value | density | hardness | color | meltsAtC | notes |
|---|---|---|---|---|---|---|---|---|
| `sandstone` | sandstone | stone | 1 | 230 | 80 | `sand_tan` | 1400 | sedimentary |
| `limestone` | limestone | stone | 1 | 250 | 90 | `bone_white` | 1300 | sedimentary; `flux` |
| `shale` | shale | stone | 1 | 240 | 70 | `slate_gray` | 1300 | sedimentary |
| `conglomerate` | conglomerate | stone | 1 | 240 | 85 | `pebble_gray` | 1300 | sedimentary |
| `dolomite` | dolomite | stone | 1 | 260 | 95 | `pale_gray` | 1300 | sedimentary; `flux` |
| `chalk` | chalk | stone | 1 | 200 | 50 | `chalk_white` | 1300 | sedimentary |
| `siltstone` | siltstone | stone | 1 | 230 | 75 | `dust_brown` | 1300 | sedimentary |
| `granite` | granite | stone | 2 | 270 | 150 | `granite_gray` | 1300 | igneous intrusive |
| `diorite` | diorite | stone | 2 | 280 | 150 | `diorite_gray` | 1300 | igneous intrusive |
| `gabbro` | gabbro | stone | 2 | 300 | 160 | `dark_gray` | 1300 | igneous intrusive |
| `basalt` | basalt | stone | 2 | 290 | 140 | `basalt_black` | 1300 | igneous extrusive; Sea of Fire pillars and roof |
| `rhyolite` | rhyolite | stone | 2 | 250 | 120 | `rose_gray` | 1300 | igneous extrusive |
| `andesite` | andesite | stone | 2 | 260 | 130 | `ash_gray` | 1300 | igneous extrusive |
| `obsidian` | obsidian | obsidian | 3 | 240 | 110 | `obsidian_black` | 1500 | magma-safe; sharp: knapped daggers, short swords and spears (0.70) |
| `marble` | marble | stone | 3 | 270 | 130 | `marble_white` | 1400 | metamorphic; `flux` |
| `slate` | slate | stone | 2 | 270 | 100 | `slate_blue` | 1300 | metamorphic |
| `gneiss` | gneiss | stone | 2 | 280 | 150 | `banded_gray` | 1300 | metamorphic |
| `schist` | schist | stone | 2 | 270 | 120 | `glitter_gray` | 1300 | metamorphic |
| `quartzite` | quartzite | stone | 2 | 260 | 170 | `quartz_white` | 1600 | metamorphic |
| `phyllite` | phyllite | stone | 2 | 270 | 110 | `sheen_gray` | 1300 | metamorphic |

## Soil

| id | name | class | value | density | hardness | color | notes |
|---|---|---|---|---|---|---|---|
| `loam` | loam | soil | 0 | 150 | 30 | `loam_brown` | best farming soil |
| `clay` | clay | soil | 0 | 180 | 40 | `clay_red` | `soil_drop` |
| `sand` | sand | soil | 0 | 160 | 20 | `sand_yellow` | `soil_drop`, `drains`; deserts, riverbanks, beaches |
| `silt` | silt | soil | 0 | 150 | 25 | `silt_gray` | wetlands |
| `peat` | peat | soil | 0 | 100 | 20 | `peat_black` | `soil_drop`; burnable (tile burns 200 ticks, leaves ash) |
| `cave_loam` | cave loam | soil | 0 | 160 | 30 | `cave_umber` | cavern floors; grows cave moss |
| `ash_soil` | ash | soil | 0 | 120 | 20 | `ash_gray` | `glasslands` surface patches |

Soil tiles drop nothing when dug, except those tagged `soil_drop`, which drop a `soil_load` half the time, whether a wall is dug or a floor is channelled ([03](../02-systems/03-terrain-and-mining.md) § Tile transitions).

A soil tagged `drains` lets rain through: rain and melting snow leave no mud on a floor of it ([06](../02-systems/06-weather-and-seasons.md) § Effects of each state, § Snow cover), and grass does not spread onto it outdoors ([07](../02-systems/07-plants-and-farming.md) § Grass), so a desert stays sand and a beach stays a beach. Standing water still muds it ([04](../02-systems/04-fluids.md) § Mud).

## Ice

| id | name | class | value | density | hardness | color | meltsAtC |
|---|---|---|---|---|---|---|---|
| `ice` | ice | ice | 0 | 90 | 40 | `ice_blue` | 0 |

## Wood (one per tree species; the material of logs, blocks, furniture and charcoal input)

| id | name | class | value | density | hardness | color | burnTicks | notes |
|---|---|---|---|---|---|---|---|---|
| `oak` | oak | wood | 3 | 75 | 60 | `oak_brown` | 600 | `fine_cask`: an oak barrel ages its drink in a year ([13](../02-systems/13-items-and-storage.md) § Aging in a cellar) |
| `pine` | pine | wood | 2 | 55 | 40 | `pine_yellow` | 400 | |
| `birch` | birch | wood | 2 | 60 | 45 | `birch_pale` | 400 | |
| `willow` | willow | wood | 2 | 50 | 35 | `willow_green` | 350 | riverbanks |
| `yew` | yew | wood | 5 | 70 | 65 | `yew_red` | 500 | best bow wood: bows of yew get +10% power |
| `ash` | ash | wood | 3 | 68 | 55 | `ash_pale` | 500 | |
| `maple` | maple | wood | 3 | 70 | 58 | `maple_amber` | 500 | |
| `tower_shroom` | tower shroom | wood | 2 | 40 | 30 | `shroom_gray` | 300 | cavern fungus wood |
| `stalk_fern` | stalk fern | wood | 1 | 35 | 25 | `fern_teal` | 250 | cavern fungus wood |
| `ironwood` | ironwood | wood | 6 | 90 | 200 | `ironwood_dark` | 1200 | `fire_resistant`: spread fire catches it at a quarter of the chance (05); chops at twice the time (07); weapons and bolts at 0.60 (sharpness) |
| `lanternwood` | lanternwood | wood | 12 | 45 | 50 | `gold_yellow` | 500 | `glows`: a thing built of it lights its 3×3 as a lantern does (14 § Candle stands and lanterns); only the second cavern's grove has it (03 § The lanternwood grove), and no caravan |

All wood is burnable and melts (burns) at 300 °C for the melting rule. Wood's weapons are at 0.40 sharpness; a row that names its own in the notes ("at 0.60 (sharpness)") has that.

## Animal products

| id | name | class | value | density | color | notes |
|---|---|---|---|---|---|---|
| `bone` | bone | bone | 1 | 120 | `bone_white` | crafts, bolts |
| `shell` | shell | shell | 3 | 130 | `shell_pink` | crafts |
| `skull_bone` | skull | bone | 2 | 120 | `bone_white` | totems |
| `leather` | leather | leather | 6 | 90 | `leather_brown` | one material for all tanned hides but the nosehorn's; the hide's species affects only the raw hide value |
| `wool` | wool | cloth | 4 | 30 | `wool_cream` | fiber |
| `tallow` | tallow | liquid | 2 | 90 | `tallow_yellow` | soap, with potash; sold |
| `milk` | milk | liquid | 2 | 100 | `milk_white` | |
| `cheese` | cheese | meat | 5 | 110 | `cheese_yellow` | food; rots slowly |
| `egg` | egg | meat | 2 | 100 | `egg_cream` | food |
| `chitin` | chitin | shell | 4 | 130 | `chitin_brown` | a cave crawler's shell; flux at 3 a steel bar |
| `horn` | horn | bone | 3 | 120 | `horn_gray` | horn bows, drinking horns, scale |
| `ivory` | ivory | bone | 13 | 180 | `ivory_cream` | a craft of it is worth about 40 |
| `soap` | soap | liquid | 3 | 100 | `soap_white` | tallow and potash boiled at the kitchen; a hospital supply |
| `cinder_shell` | cinder shell | shell | 30 | 130 | `garnet_red` | the slag crab's shell; as armour it lets 50% of fire through to the part it covers |
| `nosehorn_hide` | nosehorn hide | leather | 12 | 110 | `slate_gray` | it tans to nosehorn leather, not to plain leather |
| `nosehorn_leather` | nosehorn leather | leather | 18 | 110 | `slate_gray` | armour of it has 1 more point of armour |
| `qiviut` | qiviut | cloth | 12 | 20 | `dung_brown` | the musk ox's underwool; spun and woven as wool |

## Salt

| id | name | class | value | density | color | notes |
|---|---|---|---|---|---|---|
| `salt` | salt | plant | 2 | 120 | `salt_white` | `seasoning`; crushed from halite at the kitchen |

## Fired at the kiln

| id | name | class | value | density | hardness | color | meltsAtC | notes |
|---|---|---|---|---|---|---|---|---|
| `brick` | brick | stone | 1 | 200 | 90 | `brick_red` | 1400 | blocks only; magma-safe; a brick wall draws smooth, as every block wall does |
| `earthenware` | earthenware | stone | 1 | 180 | 60 | `clay_red` | 1300 | `fragile`; fired clay: pots, jugs, mugs |
| `glass` | glass | glass | 6 | 250 | 60 | `glass_pale` | 1400 | magma-safe; glass blocks and mugs |
| `potash` | potash | stone | 1 | 90 | | `ash_gray` | | burned from logs; a glass flux |

Made at the kiln from clay, sand, logs and bones ([workshops-and-recipes.md](workshops-and-recipes.md) § Kiln); none is dug. A `fragile` material breaks when its carrier is hit: a pot, or a clay jug ([16](../02-systems/16-combat.md) § Pots break).

## Farm materials

| id | name | class | value | density | hardness | color | meltsAtC | burnTicks | notes |
|---|---|---|---|---|---|---|---|---|---|
| `dung` | dung | plant | 0 | 60 | | `dung_brown` | 300 | 200 | `fertilizer`; dries to a half fuel |
| `compost` | compost | soil | 0 | 80 | | `loam_brown` | | | `fertilizer`; rotten food or dung turned on a compost heap |
| `guano` | guano | soil | 1 | 70 | | `dung_brown` | | | `fertilizer`; dropped by bat roosts |

Guano is dropped by the bat roosts of caverns one and two ([08](../02-systems/08-animals-and-domestication.md) § Bat roosts). Dung is dropped by pastured grazers ([08](../02-systems/08-animals-and-domestication.md) § Dung) and burns as peat does; three of it dry on a rack into a dung cake, a smoky half fuel ([items.md](items.md) § Wood and bars).

## Powder

| id | name | class | value | density | hardness | color | meltsAtC | notes |
|---|---|---|---|---|---|---|---|---|
| `nitre` | nitre | soil | 2 | 90 | | `salt_white` | | scraped from a nitre bed |
| `blasting_powder` | blasting powder | soil | 4 | 90 | | `charcoal_gray` | | ground at the laboratory from nitre, brimstone and charcoal; packed into kegs |
| `blasting_oil` | blasting oil | soil | 10 | 120 | | `honey_amber` | | sold by caravans only, a cask at a time; no recipe |

Nitre ripens in a nitre bed from dung or guano and potash ([14](../02-systems/14-buildings-and-rooms.md) § The nitre bed). Both are of class `soil`, a loose earth, so no caravan's pool of stone goods draws them (a nitre figurine). Blasting oil is of class `soil` with them, for the same reason; a caravan brings it outside its draw ([20](../02-systems/20-trade-and-caravans.md) § Blasting oil). Blasting powder is ground from one nitre, one brimstone (an ore, [minerals-and-metals.md](minerals-and-metals.md) § Ores) and one charcoal; five of it fill a powder keg, which a miner packs into a charge ([03](../02-systems/03-terrain-and-mining.md) § Blasting).

## Wardstone

| id | name | class | value | density | hardness | color | meltsAtC | notes |
|---|---|---|---|---|---|---|---|---|
| `wardstone` | wardstone | ward | 3 | 300 | 1500 | `ward_violet` | 1600 | the sealed vaults' shell; magma-safe |

Wardstone is the stone the old folk sealed their vaults with ([03](../02-systems/03-terrain-and-mining.md) § Sealed vaults). It is of class `ward`, a natural stone of its own, so nothing that draws on stone draws it: no caravan good, no block, no quarry. Every pick but a deepsilver one rings off it, and with a deepsilver pick it takes ten times as long as granite (hardness 1500 against 150). Dug or blasted, it drops nothing; any blast clears it. It can be smoothed and engraved as stone can.

## Hive products

| id | name | class | value | density | hardness | color | meltsAtC | burnTicks | notes |
|---|---|---|---|---|---|---|---|---|---|
| `honey` | honey | liquid | 6 | 140 | | `honey_amber` | | | an ingredient; brews mead; dresses wounds |
| `beeswax` | beeswax | liquid | 4 | 95 | | `wax_yellow` | 300 | 300 | candles that burn twice as long and do not smoke |

A hive's comb is pressed at the farmer's workshop into a honey and a beeswax ([08](../02-systems/08-animals-and-domestication.md) § Hives). Beeswax burns as cloth does.

## Cloth and fiber

| id | name | class | value | density | color | burnTicks | notes |
|---|---|---|---|---|---|---|---|
| `flax_fiber` | flax fiber | cloth | 2 | 30 | `flax_straw` | | from flax plants |
| `flax_thread` | flax thread | cloth | 3 | 30 | `flax_straw` | | |
| `flax_cloth` | linen | cloth | 8 | 30 | `linen_cream` | | |
| `wool_thread` | wool thread | cloth | 4 | 30 | `wool_cream` | | |
| `wool_cloth` | wool cloth | cloth | 10 | 35 | `wool_cream` | | warmer: halves cold injury risk when worn |
| `sporecloth_fiber` | sporecloth fiber | cloth | 3 | 25 | `spore_violet` | | from sporecloth plants |
| `sporecloth_thread` | sporecloth thread | cloth | 4 | 25 | `spore_violet` | | |
| `sporecloth_cloth` | sporecloth | cloth | 12 | 25 | `spore_violet` | | |
| `silk_web` | web silk | cloth | 8 | 20 | `silk_white` | | collected from cave spider webs (`gather` on a web tile) |
| `silk_cloth` | silk | cloth | 20 | 20 | `silk_white` | | the finest cloth: a silk gambeson weighs 1 |
| `reed_thread` | reed thread | cloth | 2 | 30 | `reed_green` | | 2 reeds a thread |
| `reed_cloth` | reed cloth | cloth | 6 | 35 | `reed_green` | | |
| `cactus_fiber` | cactus fiber | cloth | 1 | 30 | `cactus_green` | | from barrel cacti |
| `cactus_thread` | cactus thread | cloth | 2 | 30 | `cactus_green` | | 2 fiber a thread |
| `cactus_cloth` | cactus cloth | cloth | 6 | 35 | `cactus_green` | | |
| `nettle_fiber` | nettle fiber | cloth | 1 | 30 | `nettle_green` | | from nettles, wild or farmed |
| `nettle_thread` | nettle thread | cloth | 2 | 30 | `nettle_green` | | 2 fiber a thread |
| `nettle_cloth` | nettle cloth | cloth | 6 | 35 | `nettle_green` | | |
| `feather` | feather | cloth | 2 | 10 | `feather_white` | 100 | `stuffing`; fletching |
| `qiviut_thread` | qiviut thread | cloth | 12 | 20 | `dung_brown` | | |
| `qiviut_cloth` | qiviut cloth | cloth | 30 | 20 | `dung_brown` | | who wears it has no cold thought outdoors (15) |

Cloth burns (300 ticks, unless its row gives `burnTicks`) and melts at 300 °C.

Stages: `flax_fiber` → `flax_thread` → `flax_cloth`; `sporecloth_fiber` → `sporecloth_thread` → `sporecloth_cloth`; `wool` → `wool_thread` → `wool_cloth`; `qiviut` → `qiviut_thread` → `qiviut_cloth`; `nosehorn_hide` → `nosehorn_leather` (a hide with a next stage tans into it); `reed` → `reed_thread` → `reed_cloth` (`reed` is the material of `plants.md`'s reed bed's product, generated from its row); `cactus_fiber` → `cactus_thread` → `cactus_cloth`; `nettle_fiber` → `nettle_thread` → `nettle_cloth`; `silk_web` → `silk_cloth` (web silk is gathered as thread, so two of it weave a silk at the loom's `weave_cloth`). The coarse fibers (reed, cactus and nettle) are spun at the loom by their own recipe, `spin_coarse_thread`, two to a thread.

## Gems (rough and cut share the material; the item type differs)

See [minerals-and-metals.md](minerals-and-metals.md) for placement. Base rows:

| id | name | class | value | density | hardness | color |
|---|---|---|---|---|---|---|
| `quartz` | quartz | gem | 4 | 265 | 170 | `quartz_white` |
| `amethyst` | amethyst | gem | 10 | 265 | 170 | `amethyst_violet` |
| `garnet` | garnet | gem | 12 | 380 | 180 | `garnet_red` |
| `emerald` | emerald | gem | 40 | 280 | 190 | `emerald_green` |
| `ruby` | ruby | gem | 50 | 400 | 210 | `ruby_red` |
| `sapphire` | sapphire | gem | 45 | 400 | 210 | `sapphire_blue` |
| `diamond` | diamond | gem | 90 | 350 | 250 | `diamond_white` |
| `glowstone` | glowstone | gem | 25 | 200 | 120 | `glow_green` | cavern only; a placed glowstone (statue recipe) lights its 3×3 |

Gems melt at 1600 °C or above (magma-safe).

## Ores and metals

Ids fixed here; properties in [minerals-and-metals.md](minerals-and-metals.md).

Ores: `hematite`, `magnetite`, `limonite`, `malachite`, `native_copper`, `cassiterite`, `galena`, `sphalerite`, `tetrahedrite`, `native_gold`, `native_silver`, `native_platinum`, `bismuthinite`, `bituminous_coal`, `lignite`, `deepsilver_ore`, `halite`, `bog_iron`, `star_iron`, `brimstone`, and the fossil `giant_bone` (class `bone`).

Metals: `copper`, `tin`, `bronze`, `iron`, `steel`, `silver`, `gold`, `lead`, `zinc`, `brass`, `platinum`, `electrum`, `bismuth_bronze`, `deepsilver`, `pewter`, `star_steel`.

Fuels (bar materials): `coal` (value 5, density 130, burns), `charcoal` (value 3, density 60, burns).

## Meal, drink and plant materials

- `meal` — class `meat` (edible), value 1; meal item types carry the value multiplier.
- Drink materials, class `liquid`, value per unit: `ale` 2, `dimcap_ale` 2, `cavewheat_beer` 2, `bellwine` 4, `rootwine` 3, `strawberry_wine` 4, `hopped_ale` 3, `black_ale` 3 (rye, an ale), `cactus_wine` 3 (a wine), `emberwine` 6 (wyrmtongue, a wine), `mead` 5 (honey, a wine), `deepfire` 8 (spirits, distilled from an ale or a wine at the still; group `drink/spirits`, colour `ember_orange`).
- `flour` — class `plant`, value 2 (from barley or cavewheat at the farmer's workshop).
- Each plant species is a material of class `plant` with the value in [plants.md](plants.md), and so is a shrub's product material that no table above defines (`bramble_berry`, `reed`, `cactus_pulp`, `lichen`). A plant row's material tags go on it: `wyrmtongue` carries `seasoning`, `cactus_pulp` `drinkable`. A product material whose `<id>_thread` exists has it as its next stage (`reed`), and burns as cloth does (300 ticks): a basket or a wicker buckler of reed burns.

## Rune

| id | name | class | value | color | meltsAtC |
|---|---|---|---|---|---|
| `rune` | rune | liquid | 15 | `rune_cyan` | |
| `wyrmscale` | wyrmscale | shell | 80 | `wyrm_red` | 1600 |
| `hollow_ichor` | hollow ichor | liquid | 60 | `hollow_violet` | |
| `spider_venom` | spider venom | liquid | 20 | `lizard_green` | |
| `ember_gland` | ember gland | liquid | 25 | `ember_orange` | |
| `giant_knuckle` | giant's knuckle | bone | 300 | `bone_white` | |
| `drake_heart` | drake's heart | bone | 500 | `wyrm_red` | |
| `iron_bristle` | iron bristle | bone | 150 | `slate_gray` | |
| `roc_feather` | roc feather | bone | 60 | `eagle_brown` | |
| `heartwood` | heartwood | bone | 80 | `hide_brown` | |
| `rime_heart` | rime heart | bone | 500 | `frost_blue` | |
| `troll_heartstone` | troll heartstone | bone | 400 | `pebble_gray` | |
| `hound_pelt` | black pelt | bone | 400 | `peat_black` | |

A wyrmscale, a hollow ichor, a spider venom and an ember gland are items made of the material that shares their id ([items.md](items.md) § Medical and herbs), so one of each is worth 80, 60, 20 and 25 (*unmeasured*). Wyrmscale does not burn in magma.

## Generated per species

For every species with `butcherable: true` in [creatures.md](creatures.md), the loader creates:

- `<species>_meat` — class `meat`, value `meatValue` from the species row (2–6), density 100, color `meat_red`, rots (see items).
- `<species>_hide` — class `leather`, value `hideValue` (3–12), density 90, color `hide_brown`; tanning produces the single `leather` material.
- `<species>_shell` for shelled species instead of hide (value 4).

For fish: `trout_meat`, `perch_meat`, `blindfish_meat` are created from the three fish rows with value 2, 2, 3, and `herring_meat`, the sea's fish (`herring`), with value 2.

## Material colors summary

Every `color` value above must exist in [glyphs-and-colors.md](glyphs-and-colors.md).
