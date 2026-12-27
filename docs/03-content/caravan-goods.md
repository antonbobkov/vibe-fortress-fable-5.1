# Caravan Goods

**Owner:** content (`caravanGoods`) · **Depends on:** [`../02-systems/20-trade-and-caravans.md`](../02-systems/20-trade-and-caravans.md), [items.md](items.md), [creatures.md](creatures.md)

## Budget

`budget = CARAVAN_VALUE_BASE + renown × CARAVAN_VALUE_PER_RENOWN + reputation × CARAVAN_VALUE_PER_REP` = `2500 + renown × 150 + reputation × 20` marks of goods at *fortress value*. Requests take `REQUEST_SHARE` = 30% first. The remainder is drawn by weight until the budget is spent (an entry that would exceed the remaining budget by more than 20% is skipped).

Guards: `GUARDS_BASE + peril × GUARDS_PER_PERIL` = `2 + peril`, plus 1 with `twilight_pass`. Pack animals: one per `PACK_VALUE` = 800 marks.

Every entry is available at every reputation. The `Rare` column names only the variant that is added at reputation ≥ 50 (never the whole row), and the deepsilver entry is drawn only at reputation ≥ 75. A live animal travels in a pine cage and is budgeted at its species value plus the cage's item value.

## Mountainhome (spring, from year 2)

Merchants: dwarves. Guards: dwarves with iron axes, helms, mail shirts, shields (steel at reputation ≥ 50). Pack animals: mules.

| Entry | Item | Material pool | Count | Weight | Rare (reputation ≥ 50) |
|---|---|---|---|---|---|
| Bars | `bar` | copper 30, bronze 20, iron 35, steel 10, silver 5 | 5–10 | 25 | steel weight 30 |
| Picks | `pick` | iron 70, steel 30 | 1–2 | 10 | |
| Axes | `axe` | iron 70, steel 30 | 1–2 | 8 | |
| Weapons | `short_sword`, `mace`, `warhammer`, `spear` | iron 70, steel 30 | 1–3 | 8 | |
| Armor | `helm`, `mail_shirt`, `gauntlets`, `greaves`, `metal_boots`, `shield` | iron 70, steel 30 | 1–3 | 8 | `breastplate` added |
| Anvil | `anvil` | iron | 1 | 6 | |
| Crossbows and bolts | `crossbow` (metal) + `bolt` ×50 | iron | 1 | 6 | |
| Ale | `drink` ×20 in `barrel` | ale 50, dimcap_ale 30, hopped_ale 20 | 2–4 barrels | 15 | |
| Cave seeds | `seed` ×10 in `bag` | dimcap, cavewheat, sweetroot, pale_bell, sporecloth | 2–4 bags | 12 | |
| Cave crops | `plant_food` ×20 | dimcap, sweetroot | 1–2 | 8 | |
| Crafts | `craft` | stone, bone, metal | 3–6 | 8 | |
| Cut gems | `cut_gem` | quartz 40, amethyst 30, garnet 20, emerald 10 | 1–3 | 5 | ruby, sapphire added |
| Mechanisms | `mechanism` | granite | 1–3 | 6 | |
| Animals | `dog`, `cat`, `mule`, `yak` (cold regions) | — | 1–3 | 8 | `cave_ox` (tame) |
| Cloth | `cloth` | sporecloth_cloth | 2–4 | 5 | |
| Deepsilver | `bar` | deepsilver | 1 | 1 | only at reputation ≥ 75, weight 4 |

Sundries: raw materials in small lots, ordinary entries of the weighted draw after the ones above ([20](../02-systems/20-trade-and-caravans.md) § Sundries). A lot is its count of units, or its count of containers of the units named. The weights are *unmeasured*.

| Sundries | Item | Material pool | Count | Weight |
|---|---|---|---|---|
| Flux stone | `raw_stone` | limestone 40, dolomite 30, marble 30 | 5–10 | 6 |
| Coal | `coal_bar` | coal | 5–10 | 6 |
| Charcoal | `charcoal_bar` | charcoal | 5–10 | 6 |
| Glowstone | `rough_gem` | glowstone | 1–2 | 6 |
| Sand | `soil_load` | sand | 5–10 | 6 |

Extra goods sit outside the draw by weight. After the budget is spent, each rolls once with its permille and adds one good on top of the budget, on the runecraft stream. They add no pack animal. A request that finds one (its item, and the material it names in the entry's pool: "seed: glowcap", or "rune vial"; [20](../02-systems/20-trade-and-caravans.md) § Requests) does not spend the request share on it: it raises the roll, to 1000‰ at high priority and to the permille plus half the rest at medium (glowcap seeds: 850‰); a low request leaves it as it is. The row's reputation still holds. The permilles are *unmeasured*.

| Entry | Item | Material pool | Count | Permille | Reputation |
|---|---|---|---|---|---|
| Glowcap seeds | `seed` ×10 in `bag` | glowcap | 2–4 bags | 700 | — |
| Glowstone | `rough_gem` | glowstone | 1–2 | 500 | — |
| Rune vials | `rune_vial` ×5 | rune | 1 | 400 | ≥ 50 |

Blasting oil is in no list: from year 3 any civilization's caravan may bring one cask on top of its goods, on a stream of its own ([20](../02-systems/20-trade-and-caravans.md) § Party, blasting oil).

Old work is in no list either, and cannot be requested: from year 3, at reputation 5, any civilization's caravan may bring one artifact on top of its goods (150‰), on a stream of its own, of the types and metals of its row in [artifacts.md](artifacts.md) § Sources ([20](../02-systems/20-trade-and-caravans.md) § Party, Old work).

## Hillfolk (summer, from year 1)

Merchants: humans. Guards: humans with iron spears, caps, leather jerkins, bucklers. Pack animals: mules.

| Entry | Item | Material pool | Count | Weight | Rare (reputation ≥ 50) |
|---|---|---|---|---|---|
| Meals | `easy_meal` ×10 | meal | 2–4 | 15 | `fine_meal` |
| Meat | `raw_meat` ×10 | cow_meat, pig_meat, sheep_meat | 2–3 | 10 | |
| Cheese | `cheese` ×5 | cheese | 2–4 | 10 | |
| Flour | `flour` ×10 in `bag` | flour | 1–3 | 8 | |
| Surface seeds | `seed` ×10 in `bag` | barley, turnip, cabbage, strawberry, flax, pumpkin, hops | 3–5 bags | 15 | |
| Surface crops | `plant_food` ×20 | turnip, cabbage, pumpkin | 2–4 | 10 | |
| Wine and ale | `drink` ×20 in `barrel` | strawberry_wine 40, ale 60 | 2–4 barrels | 12 | |
| Cloth | `cloth` | flax_cloth 60, wool_cloth 40 | 3–6 | 12 | |
| Thread | `thread` | flax_thread, wool_thread | 3–6 | 8 | |
| Leather | `leather_piece` | leather | 4–8 | 10 | |
| Clothing | `tunic`, `trousers`, `boots`, `cloak` | flax_cloth, wool_cloth, leather | 3–6 | 8 | |
| Bags and rope | `bag`, `rope` | flax_cloth | 2–4 | 6 | |
| Livestock | `cow`, `sheep`, `goat`, `pig`, `chicken` ×4 | — | 1–3 | 12 | `horse` |
| Wooden goods | `barrel`, `bin`, `bucket`, `bed`, `chair`, `table` | pine, oak | 2–4 | 8 | |
| Bandages and splints | `bandage` ×4, `splint` ×4 | flax_cloth, pine | 1–2 | 5 | |
| Bedding | `bedding` | flax_cloth | 2–4 | 6 | |
| Bricks | `stone_block` | brick | 5–10 | 6 | |
| Pots | `pot` | earthenware | 2–4 | 6 | |

Sundries: raw materials in small lots, ordinary entries of the weighted draw after the ones above ([20](../02-systems/20-trade-and-caravans.md) § Sundries). A lot is its count of units, or its count of containers of the units named. The weights are *unmeasured*.

| Sundries | Item | Material pool | Count | Weight |
|---|---|---|---|---|
| Logs | `log` | oak 40, pine 40, birch 20 | 5–10 | 6 |
| Leather | `leather_piece` | leather | 5–10 | 6 |
| Salt | `salt` ×10 in `bag` | salt | 1–2 bags | 6 |
| Clay | `soil_load` | clay | 5–10 | 6 |
| Dung in sacks | `dung` ×10 in `bag` | dung | 1–2 bags | 6 |
| Cured meat | `cured_meat` ×10 | cow_meat, pig_meat, sheep_meat | 1–2 | 6 |
| Honey (when the Wildwood's home is farther than the Hillfolk's) | `honey` ×10 in `barrel` | honey | 1 barrel | 6 |
| Candles | `candle` | tallow | 5–10 | 6 |
| Camels (in `desert`, `badlands`, `savanna`) | `camel` | — | 1–2 | 6 |

## Wildwood (autumn, from year 1)

Merchants: elves. Guards: elves with yew bows and 30 wooden arrows, daggers, leather jerkins. Pack animals: `wildwood_bearer` (carrying capacity as a mule).

| Entry | Item | Material pool | Count | Weight | Rare (reputation ≥ 50) |
|---|---|---|---|---|---|
| Seeds | `seed` ×10 in `bag` | strawberry, flax, hops, barley, pumpkin | 2–4 bags | 12 | |
| Saplings | `log` (yew; sold as "yew sapling" and planted by placing: a `plant_sapling` designation is not in version 1, so this entry is yew logs) | yew | 2–4 | 8 | |
| Herbs | `brightleaf` ×5 | brightleaf | 2–4 | 15 | |
| Bows | `bow` | yew 60, ash 40 | 1–2 | 10 | |
| Arrows | `arrow` ×25 | wood 70, bone 30 | 2–4 | 10 | |
| Cloth | `cloth` | flax_cloth | 3–5 | 10 | |
| Fruit | `plant_food` ×10 | sunfruit, bramble_berry, strawberry | 2–4 | 10 | |
| Wine | `drink` ×20 in `barrel` | strawberry_wine, bellwine | 1–3 barrels | 10 | |
| Quivers and bags | `quiver`, `bag` | leather, flax_cloth | 2–3 | 6 | |
| Tame animals | `dog` (hunting-trained), `cat` | — | 1–2 | 6 | `bear` (tame, war-trained), `lynx` (tame) |
| Crafts | `craft` | bone, shell | 3–6 | 6 | |

Sundries: raw materials in small lots, ordinary entries of the weighted draw after the ones above ([20](../02-systems/20-trade-and-caravans.md) § Sundries). A lot is its count of units, or its count of containers of the units named. The weights are *unmeasured*.

| Sundries | Item | Material pool | Count | Weight |
|---|---|---|---|---|
| Reeds | `reed` | reed | 5–10 | 6 |
| Nettle fiber | `fiber` | nettle_fiber | 5–10 | 6 |
| Feathers | `feather` | feather | 5–10 | 6 |
| Brightleaf | `brightleaf` | brightleaf | 5–10 | 6 |
| Honey | `honey` ×10 in `barrel` | honey | 1 barrel | 6 |
| Beeswax | `beeswax` | beeswax | 5–10 | 6 |

## Preferences (valuation multipliers, percent)

Applied to `value(item)` to get the merchant's valuation when buying from the fortress, and inversely when selling to it (`price = value × preference / 100 × MERCHANT_MARKUP / 100`, so a civ that values metal at 150% also charges 150% for it). A `<group>/* of <material>` row (carved fossils) applies to the group's items of that material, before every other row; a `material <id>` row applies to every item of that material, before the category and class rows; a civilization with an empty cell has no such row. A drink is judged by its material's group (`drink/ale`, `drink/wine`, `drink/spirits`): a group's own row comes before `drink/*`.

| Category or material class | Mountainhome | Hillfolk | Wildwood |
|---|---|---|---|
| default | 100 | 100 | 100 |
| `bar/*` | 90 | 150 | 60 |
| `weapon/*`, `armor/*` (metal) | 100 | 150 | 40 |
| `craft/*` | 130 | 100 | 90 |
| `stone/gem_cut` | 140 | 110 | 120 |
| `stone/raw`, `stone/block` | 60 | 80 | 80 |
| `food/*` | 70 | 80 | 110 |
| `drink/*` | 120 | 100 | 100 |
| `drink/spirits` | 150 | 100 | 100 |
| `textile/cloth`, `clothing/*` | 100 | 100 | 120 |
| `textile/leather`, `armor/*` (leather) | 100 | 110 | 60 |
| `medical/brightleaf` | 100 | 100 | 130 |
| `medical/vial`, `medical/draught` | 150 | 100 | 100 |
| creatures (caged) | 120 (exotic cave beasts 200) | 100 | 150 |
| any item with material class `wood` | 100 | 100 | 20 (and −2 reputation per item offered, at most −6 an offer); for the Wildwood a wand or staff counts as wooden |
| `bar` deepsilver, deepsilver items | 300 | 200 | 150 |
| `furniture/*` | 100 | 110 | 80 (wood: 20) |
| material `pewter` | 110 | | |
| material `glass` | | 130 | |
| `food/meat/cured`, `food/fish/cured` | | 120 | |
| material `reed` | | | 100 |
| material `salt` | | 150 | |
| material `silk_cloth` | 150 | | 140 |
| material class `bone` | | | 60 |
| material `star_steel` | 200 | 200 | 200 |
| `food/honey`, `food/wax` | | | 100 |
| `craft/*` of `giant_bone` | 150 | | |

## Scarcity and never sold

A merchant good whose material the site lacks costs `SCARCITY_MARKUP` = 250% of its price, on top of the markup and the preference ([20](../02-systems/20-trade-and-caravans.md) § The scarcity price; what a site lacks is [regions-biomes-and-traits.md](regions-biomes-and-traits.md) § Signatures). The fortress's own goods are valued as before.

Never in any list or request: star steel, aged and vintage goods, silk cloth, giant skulls, wyrmscale, hollow ichor, and deepsilver below reputation 75. The requests editor refuses them.

## Reputation events

| Event | Delta | Civ |
|---|---|---|
| Trade completed | up to +15 a visit by the share of what they brought, at least +1, +2 over 100 ☼ | trading civ |
| Gift | +value / 100 rounded up, max +10 per caravan | trading civ |
| Wooden item offered to the Wildwood | −2 per item, at most −6 an offer | Wildwood |
| Caravan member killed by the fortress (a fortress creature or a trap) | −50, ban 2 years | that civ |
| Caravan left without a depot | −2 | that civ |
| Caravan lost (a merchant killed by the fortress) | −10 | that civ |
| Caravan member hit by a fortress missile or spell gone astray | −2, once a visit | that civ |
| Caravan member dead of one | −10, no ban | that civ |
| Hillfolk bandit killed by the fortress (a fortress creature or a trap) | −1 | Hillfolk |
| Hillfolk bandit caged (alive when the caravan next arrives; the caravan takes them) | +3 | Hillfolk |
| A guest who went home well served (`GuestGone`: a lesson, a grave sat by, a piece sold, a fair or a great evening, a fight stood through) | +1, +2, +3, +3, +10, +8 | theirs |
| A guest turned away, sent home or let go hungry, or who found no grave or a poor table | −1 to −5 | theirs |
| A guest who died here (`GuestDied`) | −5 | theirs |
| Yearly drift | toward 0: −1 from a favour, +3 to a grudge | all |

A caravan member's death the fortress did not cause (a comrade's stray arrow, a raider, a wild or deep creature, no killer) changes no reputation, and a caravan lost to it costs nothing (20 § Movement step 5, Blame). A Hillfolk bandit's death is blamed by the same rule: one killed by another bandit, a raider, a wild or deep creature, or with no killer costs nothing.

## Immigration bonus

Mountainhome reputation adds `reputation / 25` immigrants per wave (21) and `reputation × 2` permille to the wave chance.
