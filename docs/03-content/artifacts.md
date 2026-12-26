# Artifacts

**Owner:** content (`itemTraits`, `killerKinds`, `itemQuirks`, `artifactSources`) · **Depends on:** [`../02-systems/13-items-and-storage.md`](../02-systems/13-items-and-storage.md) § Artifacts, [weapons-and-armor.md](weapons-and-armor.md), [items.md](items.md), [names.md](names.md)

An artifact is an item that carries one to three traits and at most one quirk, bought from a budget of points ([13](../02-systems/13-items-and-storage.md) § Artifacts). What a row does is a list of effects, each an effect kind with its numbers. The code reads effects by kind, never by a row's id.

Every row of the three tables numbers in the order it is listed here ([row-order.md](row-order.md)), and the generator goes over them in that order. A row is never removed, for saves hold its number; clearing its roads takes it out of the draw. `wave` is when a row is built: the generator draws only from rows whose wave is 1 to `ARTIFACT_WAVE_BUILT` (13), and wave 0 is listed and not built.

## Item classes

The `on` column of the tables below names classes. Each is a test on the item type's own row, so a new weapon row joins its classes by itself.

| class | the test | today's rows |
|---|---|---|
| `melee` | a weapon with damage above 0, made of bars, that is no launcher and no pick | dagger, short sword, battle axe, great axe, mace, warhammer, maul, spear, pike |
| `edged` | `melee` of damage type edge or pierce | all but mace, warhammer and maul |
| `two_handed` | `melee` of two hands | great axe, maul, pike |
| `training` | a training weapon | training axe, sword and spear |
| `launcher` | a launcher with ammunition | crossbow, bow, horn bow, sling |
| `armor` | a worn piece with an armor value, that is no shield and has no rune property | cap to metal boots |
| `helm` | `armor` of the slot head | cap, helm |
| `body` | `armor` of the slot body | jerkin, gambeson, scale shirt, mail shirt, breastplate |
| `limbs` | `armor` of the slots arms and legs | bracers, gauntlets, leggings, scale skirt, greaves |
| `metal_armor` | `armor` of the layers mail and plate | helm, mail shirt, breastplate, gauntlets, greaves, metal boots |
| `shield` | an armor row of the slot shield | shield, buckler |
| `worn` | `armor`, clothing, or a runed robe | adds tunic, trousers, boots, cloak, runed robe |
| `pick` `axe` `crutch` `wand` `staff` `circlet` | the item type | the battle axe is the felling axe, so it is `melee` and `axe` |
| `robe` | the runed robe | |
| `any` | an item type in any class above | |
| `furniture` | a piece that stands in a room and is borne by nobody | statue, table, chair |
| `statue` | the statue | |
| `seating` | what one eats at | table, chair |

An item type in none of these classes cannot be an artifact: crafts, mugs, the crown, the club, the fishing rod, other furniture, ammunition. `furniture` is no part of `any`: the rows of `any` speak of a bearer.

## Item traits

`points` is what the trait costs. `effects` is a kind and its value, then named settings. `line` is the one sentence the item view prints, and it is the whole rule. `group`: an item carries one row of a group. `price`: the trait costs its bearer something. `heart` is the good an inspired design asks for when this is its dearest trait. `apart` names a quirk the trait never stands beside.

| id | name | points | on | effects | line | roads | group | price | heart | apart | wave |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `old_edge` | Old edge | 3 | melee | `damage_percent` 50 | Its blows do 50% more damage. | vault, trader, captain, inspired | damage | — | 2 `cut_gem` | — | 1 |
| `bloodletter` | Bloodletter | 3 | edged | `bleed_dealt_percent` 100 | Wounds it makes bleed at twice the rate. | vault, trader, captain, inspired | — | — | 1 `spider_venom` | — | 1 |
| `light_in_hand` | Light in the hand | 3 | two_handed | `size_delta` −4 | Strikes as a weapon four sizes smaller. | vault, trader, inspired | — | — | 10 `feather` | — | 1 |
| `helm_splitter` | Helm-splitter | 3 | melee | `part_weight` 5 part head | The head is five times as likely to be struck. | vault, trader, inspired | — | — | 2 `horn` | — | 2 |
| `kin_warder` | Kin-warder | 3 | melee, shield | `aura` 1 effect flee_immune radius 3 | While its bearer stands, no ally within 3 tiles is put to flight. | vault, trader, inspired | — | — | 1 `bar` gold | — | 2 |
| `heart_heavy` | Heart-heavy | 2 | melee | `damage_percent` 75; `size_delta` 3 | +75% damage. Strikes as a weapon three sizes larger. | vault, trader, inspired | damage | yes | 2 `bar` lead | — | 2 |
| `thirsting` | Thirsting | 2 | melee | `damage_percent` 60; `need_percent` 100 need thirst | +60% damage. Its bearer's thirst rises twice as fast. | vault, trader, inspired | damage | yes | 5 `charcoal_bar` | — | 1 |
| `dread_song` | Dread-song | 2 | melee | `morale_kill_percent` 100 | A kill with it counts twice for morale. | vault, trader, captain, inspired | — | — | 1 `totem` | — | 1 |
| `old_master` | Old Master | 2 | melee, training | `train_xp_percent` 100 | Sparring with it teaches both dwarves twice as much. | vault, trader, inspired | — | — | 2 `leather_piece` | — | 1 |
| `killer` | Kind-killer | 1 | melee, launcher | `vs_kind_percent` 75 | +75% damage to {kind}. | vault, trader, captain, inspired | killer | — | — | — | 1 |
| `storied` | Storied | 1 | melee, launcher | `value_per_kill_percent` 5 cap 200 | Worth 5% more for each foe it kills, up to three times its worth. | vault, trader, inspired | — | — | — | — | 2 |
| `far_reaching` | Far-reaching | 2 | launcher | `range` 6 | +6 range. | vault, trader, inspired | — | — | 10 `feather` | — | 1 |
| `through_shot` | Through-shot | 2 | launcher | `pierce_through` 1 | A missile that hits flies on to the next creature in its line. | vault, trader, inspired | — | — | 2 `horn` | — | 3 |
| `stalwart` | Stalwart | 3 | armor | `armor` 8 | +8 armor. | vault, trader, captain, inspired | — | — | 2 `cut_gem` | — | 1 |
| `arrow_turner` | Arrow-turner | 3 | shield | `block_missile` 80 | Blocks a missile eight times in ten. | vault, trader, captain, inspired | — | — | 5 `shell_piece` | — | 1 |
| `captains_voice` | Captain's voice | 3 | helm | `aura` 15 effect haste radius 4 | Allies within 4 tiles of its wearer strike 15% faster. | vault, trader, captain, inspired | — | — | 1 `bar` gold | — | 2 |
| `staunch` | Staunch | 2 | body, limbs | `bleed_taken_percent` −50 | Wounds on the parts it covers bleed at half the rate. | vault, trader, captain, inspired | — | — | 3 `leather_piece` | — | 1 |
| `last_stand` | Last stand | 2 | body | `stand_on` 300 | Once a day, when its wearer would fall senseless, they stand 300 ticks more. | vault, trader, inspired | — | — | 1 `ember_gland` | — | 3 |
| `rune_quiet` | Rune-quiet | 1 | metal_armor | `rune_free` 1 | It drinks no rune. | vault, trader, inspired | — | — | — | — | 2 |
| `rock_eager` | Rock-eager | 3 | pick | `tool_percent` 100 | Digs at twice the pace. | vault, trader, inspired | — | — | 1 `blasting_oil` | — | 1 |
| `vein_finder` | Vein-finder | 2 | pick | `dig_reveal` 3 classes ore+gem | Each tile it digs shows the ore and gems within 3 tiles. | vault, trader, inspired | — | — | 3 `rough_gem` | — | 2 |
| `gem_lucky` | Gem-lucky | 2 | pick | `dig_bonus_drop` 40 item rough_gem | One stone tile in 25 it digs also drops a rough gem. | vault, trader, inspired | — | — | 2 `cut_gem` | — | 3 |
| `timber_wise` | Timber-wise | 1 | axe | `fell_bonus_logs` 1 | Each tree it fells gives one log more. | vault, trader, inspired | — | — | — | — | 2 |
| `good_crutch` | The good crutch | 1 | crutch | `crutch_speed` 100 | A dwarf on it walks at full speed. | trader, inspired | — | — | — | — | 1 |
| `deep_well` | Deep well | 2 | circlet, robe, staff | `rune_max` 25 | +25 rune. | vault, trader, inspired | — | — | 10 `glowcap` | — | 1 |
| `frugal` | Frugal | 2 | wand, staff | `spell_cost` −1 | Its spell costs one rune less, never under 1. | vault, trader, inspired | — | — | 1 `bar` silver | — | 1 |
| `far_speaking` | Far-speaking | 2 | wand, staff | `spell_reach_percent` 100 | Its ward, mend and dread reach twice as far. | vault, trader, inspired | — | — | 10 `glowcap` | — | 2 |
| `wild` | Wild | 2 | wand, staff | `power_percent` 25; `cast_mishap` 50 | +25% power. One cast in 20 looses a wisp instead. | vault, trader, inspired | — | yes | 1 `ember_gland` | — | 1 |
| `battle_staff` | Battle-staff | 1 | staff | `melee_as` 1 item maul | In melee it strikes as a maul of its metal. | vault, trader, inspired | — | — | — | — | 2 |
| `blood_fed` | Blood-fed | 4 | wand, staff | `power_percent` 60; `cast_on_blood` 30 | +60% power. Out of rune it casts on: each cast costs its holder 30 blood, never below half. | — | — | yes | 1 `wyrmscale` | — | 0 |
| `twin_voiced` | Twin-voiced | 4 | staff | `second_stone` 1 | Holds two stones and casts each by its own rule. | — | — | — | 1 `cut_gem` | — | 0 |
| `singing` | Singing | 1 | melee, launcher, armor | `hidden_alert` 1 | It hums while a hidden foe is on the map. | vault, trader, inspired | — | — | — | — | 2 |
| `hearth_warm` | Hearth-warm | 1 | worn | `thought_block` 1 thoughts bitter_cold | Its wearer does not mind the cold. | vault, trader, inspired | — | — | — | `cold` | 1 |
| `wide_brimmed` | Rain-shedding | 1 | worn | `thought_block` 1 thoughts caught_in_rain+caught_in_storm | Rain does not soak its wearer. | vault, trader, inspired | — | — | — | — | 1 |
| `lantern_bright` | Lantern-bright | 1 | armor, shield, staff | `light` 1 | It lights the tiles around its bearer. | vault, trader, inspired | — | — | — | — | 2 |
| `hall_proud` | Hall-proud | 3 | furniture | `room_value_percent` 200 | It counts three times over for the room it stands in. | inspired | room | — | 1 `bar` gold | — | 1 |
| `room_warming` | Room-warming | 1 | furniture | `room_value_percent` 50 | It counts half as much again for the room it stands in. | inspired | room | — | — | — | 1 |
| `never_old` | Never old | 2 | statue | `admired_days` 7 | Who has admired it admires it again after a week. | inspired | — | — | 2 `cut_gem` | — | 1 |
| `kingly` | Kingly | 2 | seating | `user_thought` 1 thoughts dined_like_a_king | Whoever eats at it feels like a king. | inspired | — | — | 3 `leather_piece` | — | 1 |

Beyond its group, an item never carries two effects of one kind, its quirk's included: Light in the hand and Heart-heavy never meet, and neither meets the quirk Heavy.

`killer` takes its cost, its heart and its roads from the kind drawn with it, its `points` standing for the cheapest. In its `line`, `{kind}` is the kind's phrase.

## Killer kinds

A Kind-killer's one setting. The trait's name is the stem and "-killer": Goblin-killer. A creature is of the kind when it passes every test the row names: its `species` is listed, its `faction` is the one named, its size is `min size` or more.

| id | stem | points | species | faction | min size | phrase | roads | heart | wave |
|---|---|---|---|---|---|---|---|---|---|
| `gloam` | Goblin | 4 | `gloam_warrior` `gloam_archer` `gloam_captain` `gloam_hexer` `gloam_snatcher` `gloam_picklock` `gloam_sapper` `gloam_driver` `gloam_blaster` `gloam_bonecaller` `trollkin` | — | — | goblins | vault, trader, inspired | 1 `totem` | 1 |
| `giant` | Giant | 3 | — | — | 100 | anything of size 100 or more | vault, trader, inspired | 2 `horn` | 1 |
| `dwarf` | Dwarf | 3 | `dwarf` | — | — | dwarves | captain | — | 1 |
| `hollow` | Hollow | 2 | — | deep | — | the Hollow-born | vault, trader, inspired | 1 `hollow_ichor` | 1 |
| `crawler` | Crawler | 2 | `cave_crawler` | — | — | cave crawlers | vault, trader, inspired | 1 `totem` | 1 |
| `dead` | Dead | 2 | `restless_dead` `revenant` `barrow_wight` `drowned_dead` `risen` | — | — | the walking dead | vault, trader, inspired | 2 `bone_pile` | 1 |
| `spider` | Spider | 1 | `giant_cave_spider` | — | — | giant cave spiders | vault, trader, inspired | — | 1 |
| `stalker` | Stalker | 1 | `blind_stalker` | — | — | blind stalkers | vault, trader, inspired | — | 1 |
| `wyrm` | Wyrm | 1 | `magma_wyrm` `hoard_drake` `rime_wyrm` | — | — | wyrms and drakes | vault, trader, inspired | — | 1 |
| `beast` | Beast | 1 | `wolf` `bear` `snow_leopard` `crocodile` `crag_eagle` `wolverine` `hyena` `night_cat` `dune_scorpion` `warg` `ice_bear` | — | — | wild beasts | vault, trader, inspired | — | 1 |
| `bandit` | Bandit | 1 | `hillfolk_bandit` | — | — | bandits | vault, trader, inspired | — | 1 |
| `bat` | Bat | 1 | `cave_bat` `blood_bat` | — | — | bats | vault, trader, inspired | — | 1 |
| `rabbit` | Rabbit | 1 | `rabbit` | — | — | rabbits | vault, trader, inspired | — | 1 |
| `crab` | Crab | 1 | `cave_crab` | — | — | cave crabs | vault, trader, inspired | — | 1 |
| `warden` | Warden | 1 | `vault_warden` | — | — | vault wardens | vault | — | 1 |
| `rat` | Rat | 1 | `rat` | — | — | rats | vault, trader, inspired | — | 1 |

## Item quirks

A quirk is a small, visible drawback. Its points are negative and go back to the budget. An item has at most one, and an item with one is borne only by order. `metal`: the quirk fits only an item of metal.

| id | name | points | on | metal | effects | line | roads | wave |
|---|---|---|---|---|---|---|---|---|
| `heavy` | Heavy | −1 | melee | — | `size_delta` 1 | Strikes as a weapon one size larger. | vault, trader, inspired | 1 |
| `jealous` | Jealous | −1 | any | — | `sole_artifact` 1 | Its bearer will carry no other artifact. | vault, trader, captain, inspired | 1 |
| `bites` | Bites | −1 | edged | — | `first_touch_wound` 1 | Each new bearer is cut the first time: a scratch on the hand. | vault, trader, captain, inspired | 1 |
| `gloam_forged` | Goblin-forged | −1 | any | — | `bearer_thought` 1 thoughts carrying_gloam_thing | Its bearer does not like carrying it: -2. | captain | 1 |
| `cold` | Cold | −1 | metal_armor | — | `thought_percent` 100 thoughts bitter_cold | Its wearer minds the cold twice as much. | vault, trader, inspired | 1 |
| `ill_omened` | Ill-omened | −1 | any, furniture | — | `no_trade` 1 | No trader will take it, as goods or as a gift. | vault, captain, inspired | 1 |
| `proud` | Proud | −1 | melee, launcher | — | `min_skill` 6 | It is borne only by a dwarf Competent or better with its kind. | vault, trader, inspired | 1 |
| `storm_called` | Storm-called | −2 | melee, metal_armor, staff | yes | `lightning_weight` 10 | Outdoors in a storm, lightning looks for its bearer first. | vault, trader, inspired | 2 |
| `staring` | Staring | −1 | statue | — | `user_thought` 1 thoughts stared_at | Its eyes follow whoever passes: -2. | inspired | 1 |

## Sources

What each source of artifacts hands the generator. `budget` is the least budget, and `roll` what one more draw may add to it. An entry with ×n in a list counts n times. A type takes only the materials of the list its own row allows; `lesser` stands for one more draw among § Lesser metals. `quality` is one draw among those named. What a source leaves blank its own rule gives.

| id | road | budget | roll | quirk permille | quality | types | materials |
|---|---|---|---|---|---|---|---|
| `vault` | vault | 3 | — | — | superior, exceptional | `great_axe`, `axe`, `short_sword`, `mace`, `warhammer`, `maul`, `spear`, `pike`, `helm`, `mail_shirt`, `breastplate`, `greaves`, `gauntlets`, `shield`, `pick` ×2, `crossbow`, `staff` ×2 | `copper` ×2, `bronze` ×3, `iron` ×3, `steel` ×2, `silver`, `deepsilver` |
| `hollow_vault` | vault | 3 | — | 1000 | exceptional | `great_axe`, `axe`, `short_sword`, `mace`, `warhammer`, `maul`, `spear`, `pike`, `staff` ×4 | `copper` ×2, `bronze` ×3, `iron` ×3, `steel` ×2, `silver`, `deepsilver` |
| `tomb` | vault | 6 | — | — | masterwork | `helm`, `shield` | `deepsilver` |
| `trader_mountainhome` | trader | 1 | 2 | — | fine, superior, exceptional | `great_axe`, `axe`, `short_sword`, `mace`, `warhammer`, `maul`, `spear`, `pike`, `helm`, `mail_shirt`, `breastplate`, `shield`, `pick` ×2 | `bronze`, `iron` ×2, `steel` ×2 |
| `trader_hillfolk` | trader | 1 | 2 | — | fine, superior, exceptional | `short_sword`, `axe` ×2, `mace`, `spear`, `crossbow`, `shield`, `crutch` | `copper`, `bronze` ×2, `iron` ×2 |
| `trader_wildwood` | trader | 1 | 2 | — | fine, superior, exceptional | `bow` ×2, `wand`, `staff`, `cloak`, `rune_robe` | `copper`, `silver`, `oak`, `yew`, `wool_cloth`, `sporecloth_cloth` |
| `captain` | captain | 1 | — | — | fine | — | — |
| `inspired_weaponsmithing` | inspired | 1 | 2 | — | — | `dagger`, `short_sword`, `axe`, `great_axe`, `mace`, `warhammer`, `maul`, `spear`, `pike`, `pick`, `crossbow` | `iron` ×4, `steel` ×4, `bronze` ×3, `copper` ×2, `silver`, `deepsilver`, `lesser` |
| `inspired_armorsmithing` | inspired | 1 | 2 | — | — | `helm`, `mail_shirt`, `breastplate`, `gauntlets`, `greaves`, `metal_boots`, `shield`, `buckler` | `iron` ×4, `steel` ×4, `bronze` ×3, `copper` ×2, `silver`, `deepsilver`, `lesser` |
| `inspired_carpentry` | inspired | 1 | 2 | — | — | `bow`, `crossbow`, `crutch`, `training_axe`, `training_sword`, `training_spear` | `oak`, `pine`, `birch`, `ash`, `maple`, `willow`, `yew` |
| `inspired_leatherworking` | inspired | 1 | 2 | — | — | `cap`, `leather_jerkin`, `bracers`, `leggings`, `leather_boots`, `scale_shirt`, `scale_skirt`, `sling` | `leather`, `chitin`, `cave_crab_shell` |
| `inspired_clothesmaking` | inspired | 1 | 2 | — | — | `gambeson`, `cloak`, `tunic` | `wool_cloth` |
| `inspired_crafting` | inspired | 1 | 2 | — | — | `dagger`, `short_sword`, `spear`, `buckler` | `obsidian`, `bone`, `reed` |
| `inspired_runesmithing` | inspired | 1 | 2 | — | — | `wand`, `staff`, `circlet`, `rune_robe` | `iron` ×4, `steel` ×4, `bronze` ×3, `copper` ×2, `silver`, `deepsilver`, `oak`, `pine`, `birch`, `ash`, `maple`, `willow`, `yew`, `sporecloth_cloth`, `lesser` |
| `inspired_masonry` | inspired | 1 | 2 | — | — | `statue` ×2, `table`, `chair` | `granite` ×2, `marble` ×2, `diorite`, `gabbro`, `basalt`, `rhyolite`, `andesite`, `slate`, `gneiss`, `schist`, `quartzite`, `phyllite`, `limestone`, `dolomite`, `sandstone` |

### Lesser metals

`brass`, `bismuth_bronze`, `gold`, `lead`, `tin`, `zinc`, `platinum`, `electrum`, `pewter`, `bismuth`, each as likely.

## Name words

An artifact's name is one of the 40 first words and one of the 32 second words of [names.md](names.md) § Artifact names, joined: Deephand, Stormfell. A captain's takes its first word from the goblin prefixes: Mirebrow.
