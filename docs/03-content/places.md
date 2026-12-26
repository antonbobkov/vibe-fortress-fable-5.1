# Places

**Owner:** content (`placeKinds`, `placeGrounds`, `placeHolds`, `placeNames`, `grudgeKinds`) · **Depends on:** [`../02-systems/27-sorties.md`](../02-systems/27-sorties.md), [regions-biomes-and-traits.md](regions-biomes-and-traits.md), [creatures.md](creatures.md), [items.md](items.md), [names.md](names.md)

The far places a hall may raid: the eight kinds, the seven small maps they are fought on, what each holds, and their names. How a region comes to hold a place, how strong its holders are and how a hall hears of it are [27](../02-systems/27-sorties.md)'s. Every kind has its rows here from the start. `wave` says when a kind is built: 27 shows only kinds whose wave is `PLACE_WAVE_BUILT` or lower, and draws the others all the same, so switching a kind on adds places and never moves one.

Every table here is a list in its own order: the draws go over the rows as they stand, so a new row goes at the end of its kind's rows. No save holds a row's number.

## Kinds of place

`‰` is the chance in a thousand that a region it may lie in holds the kind. A kind with a `fixed` lies, besides or instead, where the word says (`trait`: every region with that trait; `ruins`: every ruin of the world, [02](../02-systems/02-embark-and-loadout.md) § Ruins; `beasts`: one for each great beast the hall's region can send, [18](../02-systems/18-threats-monsters-and-raids.md) § Great beasts). `rumoured` is all a rumour says of it. `offends` is whom a raid there angers.

| id | name | rumoured | glyph | fg | ‰ | fixed | ground | offends | wave |
|---|---|---|---|---|---|---|---|---|---|
| `beast_cave` | beast cave | cave | `○` | `prof_brown` | 40 | — | `cave` | — | 1 |
| `bandit_camp` | bandit camp | camp | `^` | `hostile` | 100 | — | `camp` | `hillfolk` | 2 |
| `goblin_camp` | goblin camp | camp | `¥` | `hostile` | 40 | — | `camp` | `gloam` | 2 |
| `goblin_hold` | goblin hold | stronghold | `π` | `hostile_bright` | 40 | — | `hold` | `gloam` | 4 |
| `old_hall` | old hall | old hall | `Ω` | `magenta` | 0 | trait `sunken_halls`, ruins | `ruin` | — | 3 |
| `barrow_field` | barrow field | field of mounds | `Θ` | `mound_green` | 20 | trait `barrow_downs` | `mounds` | `hillfolk` | 3 |
| `beast_lair` | lair | lair | `*` | `hostile` | 0 | beasts | `lair` | — | 3 |
| `settlement` | settlement | village | `⌂` | `trader_hillfolk` | 80 | — | `steading` | `hillfolk`, `wildwood` | 5 |

A settlement is a Hillfolk steading or a Wildwood grove, by the nearer of the two peoples (the Hillfolk on a tie).

### Where they lie

A drawn kind is allowed in a region that fits any one of its rows; a row holds when everything it states does. `deepness` and `peril` are the least of it. `travel` is the land travel cost to that people's home ([01](../02-systems/01-world-generation.md) § Civilizations). No place lies in a biome that cannot be embarked on (ocean, glacier) or in a people's home region.

| kind | volcano | river | deepness | peril | biomes | people | travel |
|---|---|---|---|---|---|---|---|
| `beast_cave` | yes | — | — | — | — | — | — |
| `beast_cave` | — | — | 100 | — | temperate_hills, mountain, alpine, taiga, temperate_forest, dark_forest, tropical_forest, tundra, badlands | — | — |
| `bandit_camp` | — | — | — | — | — | `hillfolk` | 1–8 |
| `bandit_camp` | — | yes | — | — | — | — | — |
| `goblin_camp` | — | — | — | — | — | `gloam` | 1–18 |
| `goblin_camp` | — | — | — | 2 | — | — | — |
| `goblin_hold` | — | — | — | — | — | `gloam` | 1–6 |
| `goblin_hold` | — | — | — | — | dark_forest | `gloam` | 1–12 |
| `barrow_field` | — | — | — | — | temperate_grassland, temperate_hills, cold_steppe, tundra | — | — |
| `settlement` | — | — | — | — | — | `hillfolk` | 1–4 |
| `settlement` | — | — | — | — | — | `wildwood` | 1–4 |

### How strong

The strength of a place is `min(max, base + ⌊grain × spread / 1000⌋ + ⌊years × a year⌋)` ([27](../02-systems/27-sorties.md) § Strength). `morale` is what its holders start with; `—` holders flee by their own row or not at all. `empty` is how many years it stands empty once the hall has won there, `—` for good; what comes back is stronger by `back` in a hundred for each time it was taken, at most `back max`. `near`: so many fewer where it lies close by. `wary`: its holders do not sleep once the hall has been there.

| kind | base | spread | a year | max | near | morale | empty | back | back max | wary |
|---|---|---|---|---|---|---|---|---|---|---|
| `beast_cave` | 3 | 4 | 0.25 | 9 | — | — | 1 | — | — | — |
| `bandit_camp` | 6 | 4 | 0.5 | 12 | 2 | 80 | 2 | — | — | yes |
| `goblin_camp` | 6 | 6 | 1 | 16 | — | 80 | 1 | — | — | yes |
| `goblin_hold` | 20 | 10 | 2 | 40 | — | 100 | 3 | 25 | 50 | yes |
| `old_hall` | 1 | 3 | 0 | 3 | — | — | — | — | — | — |
| `barrow_field` | 3 | 4 | 0 | 6 | — | — | — | — | — | — |
| `beast_lair` | 1 | 0 | 0 | 1 | — | — | — | — | — | — |
| `settlement` | 8 | 8 | 1 | 20 | — | 80 | 1 | — | — | yes |

### Who holds them

The holders of a place of strength `s`, its rows in order. `number`: a plain number; `each n`, one for each `n` points of strength; `n a point`; `1 in n`, one in `n` of the strength that the plain numbers above it have not taken; `rest`, what is left of the strength. A row `on top` takes nothing from the strength. A row holds only from its `strength`, its gear `tier` (18's, the place's region peril up to 3) and within its `grain`. `people` is the settlement's. `role` is one of 18's, with the gear tier it is armed by whatever the region's peril (a leader of bandits has a captain's iron); a row with a `year` holds from that year on.

| kind | species | number | on top | strength | tier | grain | people | role | year |
|---|---|---|---|---|---|---|---|---|---|
| `bandit_camp` | `hillfolk_bandit` | 1 | — | — | — | — | — | captain 3 | 3 |
| `bandit_camp` | `hillfolk_bandit` | 1 in 3 | — | — | — | — | — | archers 1 | 3 |
| `bandit_camp` | `hillfolk_bandit` | rest | — | — | — | — | — | warriors 1 | 3 |
| `bandit_camp` | `hillfolk_bandit` | rest | — | — | — | — | — | — | — |
| `goblin_camp` | `gloam_captain` | 1 | — | — | — | — | — | — | — |
| `goblin_camp` | `gloam_archer` | 1 in 3 | — | — | — | — | — | — | — |
| `goblin_camp` | `gloam_warrior` | rest | — | — | — | — | — | — | — |
| `goblin_camp` | `gloam_hexer` | 1 | yes | 12 | 2 | — | — | — | — |
| `goblin_hold` | `gloam_captain` | 2 | — | — | — | — | — | — | — |
| `goblin_hold` | `gloam_archer` | 1 in 3 | — | — | — | — | — | — | — |
| `goblin_hold` | `gloam_warrior` | rest | — | — | — | — | — | — | — |
| `goblin_hold` | `trollkin` | each 8 | yes | — | — | — | — | — | — |
| `goblin_hold` | `gloam_hexer` | 1 | yes | — | — | — | — | — | — |
| `goblin_hold` | `gloam_hexer` | 1 | yes | 30 | — | — | — | — | — |
| `old_hall` | `blind_stalker` | 3 a point | — | — | — | 0–499 | — | — | — |
| `old_hall` | `restless_dead` | 4 a point | — | — | — | 500–999 | — | — | — |
| `barrow_field` | `barrow_wight` | rest | — | — | — | — | — | — | — |
| `settlement` | `human` | rest | — | — | — | — | `hillfolk` | — | — |
| `settlement` | `elf` | rest | — | — | — | — | `wildwood` | — | — |

A cave has no rows here: one kind of beast holds it, drawn from its region's own ([27](../02-systems/27-sorties.md) § Beasts of a cave). A lair is held by its great beast, the black hound's by two of them (`LAIR_HOLDERS`): they hunt together, and a hall sees no more than one.

## Grounds

The seven small maps, each `POCKET_W` × `POCKET_H` and `POCKET_LEVELS` deep. `spots` are the places on it where goods may lie; `on` in § What they hold names one of them.

| id | spots |
|---|---|
| `cave` | heap, rock, pool, beast |
| `camp` | hoard, fire, pen, cage, holder |
| `hold` | cellar, yard, cages, holder, captain |
| `ruin` | vault, room, bones |
| `mounds` | chamber |
| `lair` | heap, beast |
| `steading` | store, pens |

The cave is drawn from the place's seed ([27](../02-systems/27-sorties.md) § The fight, *The cave*; `src/systems/sorties/ground-cave.ts`): `heap` is behind the holders, `rock` along the walls of the deepest chamber, `pool` by the magma under a volcano, `beast` wherever a holder falls.

The camp is drawn the same way (27 § The fight, *The camp*; `src/systems/sorties/ground-camp.ts`): `hoard` is the tent beside the fire, `fire` the ground about it, `pen` the fenced corner, `cage` one tile, `holder` wherever a goblin falls.

The hold too (27 § The fight, *The hold*; `src/systems/sorties/ground-hold.ts`): `cellar` is under the hall, `yard` the logs in the yard, `cages` three single tiles, `holder` wherever a goblin falls, `captain` whichever of them has the thing with a name.

## What they hold

One row a good. `what` is an `item` or an `animal` (alive), whose `good` and `material` are ids, or a kind of good a later wave makes by a rule of its own: `products` (what butchering the beasts gives, less the meat), `arms` (the weapons of the fallen as bars, and what their captain bore), `captive`, `stolen` (caravan goods worth that many ☼), `wand` (a hexer's), `artifact`, `grave` (03's grave goods, [03](../02-systems/03-terrain-and-mining.md) § Barrows), `trophy` (a great beast's), `took` (what the beast took from this hall), `caravan` (rows of that people's caravan list). Two materials or more: one of them, each as likely. `gem of the rock`, `flux of the rock` and `ore of the rock` are the gems, the flux stones and the ores of a metal that the layers of the region's geology bear; where they bear none the row holds nothing.

`count` is for a place at its base strength, and a range grows with the place: `count × strength / base`, rounded down, by the strength the place was found with, before any years. A plain number does not grow. `‰` is the chance the place holds it; `=`: it comes with the row above or not at all, and `= n` with the row above at `n` in a thousand. `where` states what the region must have: a `volcano`, a biome, a gear `tier` or more; or whose lair it is (`beast`).

| kind | what | good | material | count | ‰ | on | where |
|---|---|---|---|---|---|---|---|
| `beast_cave` | item | `bone_pile` | `bone` | 3–8 | 1000 | heap | — |
| `beast_cave` | item | `skull` | `skull_bone` | 1–3 | 1000 | heap | — |
| `beast_cave` | item | `horn` | `horn` | 2–6 | 600 | heap | — |
| `beast_cave` | item | `tusk` | `ivory` | 1–3 | 400 | heap | tundra |
| `beast_cave` | products | — | — | 1 | 1000 | beast | — |
| `beast_cave` | item | `rough_gem` | gem of the rock | 3–8 | 700 | rock | — |
| `beast_cave` | item | `raw_stone` | flux of the rock | 6–12 | 800 | rock | — |
| `beast_cave` | item | `ore` | `brimstone` | 8–16 | 1000 | rock | volcano |
| `beast_cave` | item | `raw_stone` | `obsidian` | 4–8 | 800 | rock | volcano |
| `beast_cave` | animal | `ember_newt` | — | 1–3 | 700 | pool | volcano |
| `beast_cave` | item | `pick` | `iron` | 1 | 300 | heap | — |
| `beast_cave` | item | `bar` | `iron`, `copper` | 1–3 | = | heap | — |
| `beast_cave` | item | `mug` | `pewter` | 1 | = | heap | — |
| `beast_cave` | item | `ore` | ore of the rock | 6–12 | 500 | rock | — |
| `beast_cave` | item | `ore` | `brimstone` | 5–10 | 250 | rock | — |
| `beast_cave` | item | `ore` | `halite` | 5–10 | 250 | rock | — |
| `beast_cave` | item | `bar` | `tin`, `silver`, `gold`, `bismuth`, `zinc` | 3–8 | 500 | heap | — |
| `beast_cave` | item | `cut_gem` | `garnet`, `emerald`, `sapphire`, `ruby`, `diamond` | 1–3 | 300 | heap | — |
| `beast_cave` | item | `cloth` | `silk_cloth` | 3–6 | = 500 | heap | — |
| `bandit_camp` | item | `cloth` | `flax_cloth`, `wool_cloth` | 4–10 | 900 | hoard | — |
| `bandit_camp` | item | `leather_piece` | `leather` | 3–8 | 700 | hoard | — |
| `bandit_camp` | item | `cheese` | `cheese` | 5–15 | 600 | hoard | — |
| `bandit_camp` | item | `salt` | `salt` | 5–10 | 500 | hoard | — |
| `bandit_camp` | item | `flour` | `flour` | 10–20 | 500 | hoard | — |
| `bandit_camp` | item | `drink` | `ale`, `strawberry_wine` | 20–40 | 700 | hoard | — |
| `bandit_camp` | item | `log` | `oak`, `pine`, `birch` | 4–8 | 400 | fire | — |
| `bandit_camp` | animal | `cow` | — | 1–2 | 300 | pen | — |
| `bandit_camp` | animal | `horse` | — | 1 | 100 | pen | — |
| `bandit_camp` | captive | — | — | 1 | 200 | cage | — |
| `goblin_camp` | arms | — | — | 1 | 1000 | holder | — |
| `goblin_camp` | item | `bar` | `iron`, `copper` | 3–8 | 600 | hoard | — |
| `goblin_camp` | item | `powder_keg` | `oak` | 1 | 300 | hoard | tier 2 |
| `goblin_camp` | stolen | — | — | 200–500 | 800 | hoard | — |
| `goblin_camp` | captive | — | — | 1 | 200 | cage | — |
| `goblin_camp` | wand | — | — | 1 | 1000 | holder | — |
| `goblin_hold` | arms | — | — | 1 | 1000 | holder | — |
| `goblin_hold` | item | `bar` | `steel` | 4–10 | 700 | cellar | — |
| `goblin_hold` | item | `log` | `ironwood` | 4–8 | 600 | yard | — |
| `goblin_hold` | item | `log` | `yew` | 3–6 | 500 | yard | — |
| `goblin_hold` | item | `rune_vial` | `rune` | 5–15 | 600 | cellar | — |
| `goblin_hold` | item | `powder_keg` | `oak` | 2–4 | 800 | cellar | — |
| `goblin_hold` | item | `cut_gem` | `quartz`, `amethyst`, `garnet`, `emerald` | 3–8 | 500 | cellar | — |
| `goblin_hold` | artifact | — | — | 1 | 250 | captain | — |
| `goblin_hold` | captive | — | — | 1–3 | 400 | cages | — |
| `old_hall` | item | `bar` | `iron`, `bronze` | 2–6 | 900 | vault | — |
| `old_hall` | item | `bar` | `gold` | 1–2 | 300 | vault | — |
| `old_hall` | item | `cut_gem` | `quartz`, `amethyst`, `garnet`, `emerald` | 1–3 | 600 | vault | — |
| `old_hall` | item | `mechanism` | `granite` | 1–3 | 600 | vault | — |
| `old_hall` | item | `anvil` | `iron` | 1 | 300 | room | — |
| `old_hall` | arms | — | — | 1–3 | 1000 | bones | — |
| `old_hall` | item | `bar` | `deepsilver` | 1 | 250 | vault | — |
| `old_hall` | item | `bar` | `deepsilver` | 1 | = 250 | vault | — |
| `old_hall` | artifact | — | — | 1 | 80 | vault | — |
| `barrow_field` | grave | — | — | 1 | 1000 | chamber | — |
| `beast_lair` | trophy | — | — | 1 | 1000 | beast | — |
| `beast_lair` | took | — | — | 1 | 1000 | heap | — |
| `beast_lair` | stolen | — | — | 400–800 | 1000 | heap | — |
| `beast_lair` | item | `ring`, `figurine`, `amulet` | `gold` | 2–5 | 1000 | heap | beast hoard_drake |
| `beast_lair` | item | `cut_gem` | `amethyst`, `garnet`, `emerald`, `ruby` | 2–4 | 1000 | heap | beast hoard_drake |
| `beast_lair` | item | `bar` | `gold` | 3–6 | 600 | heap | beast hoard_drake |
| `settlement` | caravan | — | — | 6–10 | 1000 | store | — |
| `settlement` | animal | `horse` | — | 2–4 | 1000 | pens | people hillfolk |
| `settlement` | animal | `cow`, `sheep`, `goat`, `pig` | — | 2–6 | 1000 | pens | people hillfolk |
| `settlement` | animal | `horse`, `reindeer` | — | 2–5 | 1000 | pens | people wildwood |
| `settlement` | animal | `dog` | — | 1–3 | 1000 | pens | people wildwood |
| `goblin_hold` | item | `ring`, `amulet`, `figurine` | `gold` | 5–10 | 850 | cellar | — |
| `goblin_hold` | stolen | — | — | 800–1500 | 900 | cellar | — |

No place holds more than two bars of deepsilver, and none holds star steel or hollow ichor.

## Names of places

A drawn name is two draws, a first word of the list and a second word of the kind's: `{first}` and `{second}` in its form. Each name of a world's drawn places is its own: of two that would be the same, the later by region id takes the next second word, and after the last of them the next first. A settlement's row is its people's.

**First words (24):** Ash, Bone, Bramble, Cinder, Cold, Crow, Dun, Fern, Flint, Frost, Gall, Grey, Hag, Kettle, Moth, Mud, Nettle, Reed, Rook, Rust, Salt, Thorn, Toad, Wind.

| kinds | people | form | first words | second words |
|---|---|---|---|---|
| `beast_cave` | — | {first} {second} | — | Hole, Den, Cleft, Maw, Sink, Hollow, Crack, Pit |
| `bandit_camp` | — | {first}{second} | — | moor, ford, wick, stead, hythe, mere, holt, end |
| `goblin_camp`, `goblin_hold` | — | {first}'s {second} | — | Knuckle, Tooth, Elbow, Spite, Thumb, Jaw, Rib, Heel |
| `barrow_field` | — | The {first} {second} | Long, Low, Nine, Cold, Green, Quiet, Old, Far | Sleepers, Kings, Sisters, Watchers |
| `settlement` | `hillfolk` | {first} {second} | — | Farm, Garth, Acre |
| `settlement` | `wildwood` | {first} {second} | — | Ring, Shade, Glade |

An old hall bears its ruin's name; one of the `sunken_halls` takes a fortress name ([names.md](names.md) § Fortress names) by the same two draws. A lair is named for its beast ("the hoard drake's lair").

## The grudge book

What the hall writes in its grudge book, and who has what it lost ([27](../02-systems/27-sorties.md) § The grudge book). `taker` is who did it: a `thief`, `goblins` (of an ambush, a raid or a siege), `bandits` or a great `beast`. `places` are the kinds of place that one goes home to: the nearest in reach that somebody holds has it. A row without a taker is any of theirs, or a raid of our own, and its place is known by that. `years` is how long they keep the things; `—`: until the hall comes for them. A loss whose taker has no place in reach is no line, so a kind of place that is not built yet writes none.

| id | what was lost | taker | places | years |
|---|---|---|---|---|
| `theft` | what a thief slipped out with | `thief` | `goblin_camp`, `goblin_hold` | — |
| `goblin_loot` | what goblins carried off the map | `goblins` | `goblin_camp`, `goblin_hold` | — |
| `bandit_loot` | what bandits carried off; they sell it on | `bandits` | `bandit_camp` | 2 |
| `artifact` | an artifact of the hall's | — | — | — |
| `kin_killed` | a dwarf, killed by one who got away | — | — | — |
| `kin_held` | a dwarf who sits in a cage there | — | — | — |
| `kit_left` | what a raid of ours left lying | — | — | — |
| `body_left` | our dead, left where they fell, and their kit | — | — | — |
| `beast_took` | what a great beast took to its lair | `beast` | `beast_lair` | — |

What the lines say, in several wordings for each kind, is in the code's strings (`ui.grudge.line.<kind>.<n>`).
