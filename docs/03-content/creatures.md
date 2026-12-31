# Creatures

**Owner:** content (`creatures`, `bodyPlans`) · **Depends on:** [`../02-systems/08-animals-and-domestication.md`](../02-systems/08-animals-and-domestication.md), [`../02-systems/16-combat.md`](../02-systems/16-combat.md), [`../02-systems/17-health-and-medicine.md`](../02-systems/17-health-and-medicine.md), [`../02-systems/18-threats-monsters-and-raids.md`](../02-systems/18-threats-monsters-and-raids.md)

## Body plans

Every plan maps its parts onto the six slots `head, torso, left_arm, right_arm, left_leg, right_leg`. `hit` is the hit weight (sums to 100); `hpFactor` × size gives the part's max hp; `functions` decide what a lost or disabled part costs.

| id | head | torso | left_arm | right_arm | left_leg | right_leg | notes |
|---|---|---|---|---|---|---|---|
| `humanoid` | hit 10, hp 0.5, see | hit 35, hp 1.0 | hit 12, hp 0.6, wield | hit 12, hp 0.6, wield | hit 15, hp 0.6, walk | hit 16, hp 0.6, walk | dwarves, humans, elves, goblins, trollkin, trolls, restless dead |
| `quadruped` | hit 12, hp 0.5, see | hit 40, hp 1.0 | "left foreleg" hit 12, hp 0.5, walk | "right foreleg" hit 12, hp 0.5, walk | "left hindleg" hit 12, hp 0.5, walk | "right hindleg" hit 12, hp 0.5, walk | most animals; a lost leg halves speed, two lost legs immobilize |
| `crawler` | hit 15, hp 0.5, see | hit 45, hp 1.0 | "front legs" hit 10, hp 0.4, walk | "front legs" hit 10, hp 0.4, walk | "back legs" hit 10, hp 0.4, walk | "back legs" hit 10, hp 0.4, walk | insects, crabs, spiders, crawlers |
| `bird` | hit 12, hp 0.4, see | hit 40, hp 1.0 | "left wing" hit 12, hp 0.4 | "right wing" hit 12, hp 0.4 | hit 12, hp 0.4, walk | hit 12, hp 0.4, walk | chickens; wings do nothing in version 1 |
| `serpent` | hit 20, hp 0.6, see | hit 50, hp 1.0 | "left foreclaw" hit 10, hp 0.5, walk | "right foreclaw" hit 10, hp 0.5, walk | "tail" hit 5, hp 0.5 | "tail" hit 5, hp 0.5 | wyrms and lizards |
| `fish` | hit 20, hp 0.5, see | hit 70, hp 1.0 | — 0 | — 0 | "tail" hit 5, hp 0.5, walk | "tail" hit 5, hp 0.5, walk | aquatic |
| `amorphous` | "maw" hit 30, hp 0.8, see | hit 70, hp 1.0 | — 0 | — 0 | — 0 | — 0 | the Hollow Maw; nothing to lose but the whole |
| `winged` | hit 12, hp 0.5, see | hit 40, hp 1.0 | "left wing" hit 15, hp 0.4, walk | "right wing" hit 15, hp 0.4, walk | "left talon" hit 9, hp 0.3 | "right talon" hit 9, hp 0.3 | the fliers: bats and the crag eagle; the wings carry it, so a lost wing halves its speed and two leave it where it is |
| `engine` | "throwing arm" hit 25, hp 0.6 | "frame" hit 45, hp 1.0 | — 0 | — 0 | "left wheels" hit 15, hp 0.5, walk | "right wheels" hit 15, hp 0.5, walk | the goblin catapult; a machine: its arm or its frame smashed wrecks it |

Parts with hit weight 0 are never hit. Head and torso destruction kill every plan.

## Column key

`speed` in tiles per tick; `diet` `grazer` / `carnivore` / `omnivore` / `none`; `temper` `timid` / `neutral` / `territorial` / `aggressive`; `class` movement class; `products` with intervals in days, a wool of its own material in brackets; `meat`/`hide` values for generated materials (0 = none); `value` in marks (embark and trade); `attacks` as `name type damage size`, with an optional bracket `(venom: pain +V for T ticks)`: a hit of that attack that does damage pains its target by V for T ticks (16 § Melee resolution; 25 § Effects, `pain`), or `(charge: N tiles, ×M, knocks down)`: at the end of a straight run of N tiles it strikes M times as hard and knocks its target down (16 § Melee resolution, The charge), or `(ignites)` on a ranged one: the ground where it ends burns as a set fire (16 § Ranged resolution; 05 § Fire, A set fire); `armor` natural armor; `flee` blood percent at which the creature flees (`—` never); `group` spawn group size; `season` when the species is seasonal; `habit` the row of [habits.md](habits.md) it lives by (`—` none); flags: `S` stealth, `D` breaks doors, `O` opens doors, `M` magma-safe, `N` nocturnal, `B` butcherable, `T` tameable, `W`/`H` trainable war/hunting, `G` glows (lights its tile, and from a built cage the four tiles beside it for a `glow` crop: [07](../02-systems/07-plants-and-farming.md) § Growth). Words beside the letters, each a rule of its own:

- `fauna`: an animal of the later waves. It arrives on a stream of its own ([08](../02-systems/08-animals-and-domestication.md) § Fauna), so the animals above it keep their days in an old seed.
- `vermin`: it lives on what the hall leaves about (08 § Vermin): it springs no trap, is not hunted by the hunters, and a wound of its bite is `clean`, never rolled for infection (17).
- `ratter`: tame, it hunts vermin near it, hungry or not (08 § Vermin).
- `only`: there is one of it, set down by a rule of its own ([08](../02-systems/08-animals-and-domestication.md) § The pale hart). It never leaves the map, and the hunters let it be until the player puts it on their list.
- `bloodless`: it neither bleeds, nor feels pain, nor falls unconscious of its wounds, and none of them festers, so only a destroyed head or torso ends it. A stun still holds it ([17](../02-systems/17-health-and-medicine.md) § Bleeding, pain, consciousness).
- `construct`: a machine, not a body (the goblin catapult). It is `bloodless`; it leaves no corpse (18 drops its wreck), and is never butchered, caged or named.
- `dawnbound`: at sunrise it goes back to its rest, by 17's death with the cause `dawn` and no killer, and leaves its `bones` ([18](../02-systems/18-threats-monsters-and-raids.md) § Party composition, the dead who rise).
- `mindless`: it never flees, and a party of none but the mindless has no morale, and never loots, loiters, stalls or retreats (18 § Party AI).
- `bodiless`: it has no body. Nothing targets, wounds, cages, wards or mends it, no foe sees it, it holds no tile, discovers none and springs no trap, and fluid, fire, cold and miasma do nothing to it; it carries and wears nothing (16, 17, 19, 22, 25).
- `no corpse`: no death of it leaves a corpse; what it wore and carried, and its `bones`, lie on its tile (17 § Death and corpses).
- `own colour`: as a foe it is drawn on the glyph map in its row's `fg` rather than in `hostile` ([23](../02-systems/23-rendering.md) § Compositor, step 6), so the dead are told from the goblins at a glance.

Two columns of the hostile table and of § Summons go with them: `bones`, the count and item that a `dawnbound` creature's dawn and a `no corpse` species' death leave (`—` nothing), and `named`, the glyph of one that carries a name, in place of the row's `glyph`, and the colour it takes where that is not the row's `fg` (`—` the same glyph). An `fg` cell may name a ground after the colour ("`bone_white` on `caller_ground`"): the background the glyph stands on.

Ids keep `gloam`: they are in saves, the row order and tests. The people are goblins wherever a player reads, and `content:check` fails on a display text that says otherwise.

Species defaults follow their section: dwarves and domestic animals are `fortress`; humans are `trader:hillfolk`, elves and Wildwood bearers `trader:wildwood`; wild surface animals, cavern fauna, cavern monsters, the restless dead, the revenant, the drowned and the barrow wight are `wild`; Hollow-born are `deep`; the goblins, trollkin and the risen are `hostile:gloam`, the Hillfolk bandit is `hostile:hillfolk`, and a great beast is `hostile:beast`; a lingerer is `fortress`. Perception uses the default of [08 Animals](../02-systems/08-animals-and-domestication.md).

## Dwarves and traders

| id | name | plan | size | speed | class | value | attacks | flags | glyph | fg |
|---|---|---|---|---|---|---|---|---|---|---|
| `dwarf` | dwarf | humanoid | 60 | 0.15 | walker | — | punch blunt 6 size 3 | O | `☺` | state color |
| `human` | human | humanoid | 70 | 0.165 | walker | — | punch blunt 7 size 3 | O | `☺` | `trader_hillfolk` |
| `elf` | elf | humanoid | 55 | 0.18 | walker | — | punch blunt 5 size 3 | O | `☺` | `trader_wildwood` |
| `wildwood_bearer` | Wildwood bearer | humanoid | 55 | 0.165 | walker | — | punch blunt 5 size 3 | O | `☺` | `trader_wildwood` |

Traders and guards wear civ gear (see [caravan-goods.md](caravan-goods.md)).

## Domestic animals

| id | name | plan | size | speed | diet | temper | class | products | meat | hide | value | attacks | armor | flee | gestation / litter / grow (days) | flags | glyph | fg | habit |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `dog` | dog | quadruped | 20 | 0.195 | none | neutral | walker | — | 2 | 3 | 30 | bite edge 8 size 3 | 0 | 50 | 20 / 2–4 / 60 | B T W H; ratter | `d` | `dog_tan` | — |
| `cat` | cat | quadruped | 6 | 0.195 | none | neutral | small | — | 1 | 2 | 10 | scratch edge 3 size 1 | 0 | 40 | 20 / 2–4 / 45 | B T; ratter | `c` | `cat_gray` | — |
| `cow` | cow | quadruped | 90 | 0.12 | grazer | timid | walker | milk 4 | 4 | 8 | 60 | kick blunt 12 size 6 | 0 | 60 | 60 / 1 / 120 | B T | `C` | `cow_brown` | — |
| `sheep` | sheep | quadruped | 40 | 0.135 | grazer | timid | walker | wool 28 | 3 | 5 | 30 | butt blunt 6 size 4 | 0 | 60 | 45 / 1–2 / 80 | B T | `s` | `sheep_cream` | — |
| `goat` | goat | quadruped | 35 | 0.165 | grazer | neutral | walker | milk 5 | 3 | 5 | 25 | butt blunt 7 size 4 | 0 | 55 | 40 / 1–2 / 70 | B T | `g` | `goat_gray` | — |
| `chicken` | chicken | bird | 4 | 0.135 | none | timid | small | eggs 3 | 1 | 0 | 6 | peck pierce 1 size 1 | 0 | 40 | egg hatching 12 / 1 / 30 | B T | `h` | `chicken_white` | — |
| `pig` | pig | quadruped | 55 | 0.135 | none | neutral | walker | — | 5 | 6 | 35 | bite edge 7 size 4 | 0 | 55 | 35 / 3–6 / 70 | B T | `p` | `pig_pink` | — |
| `mule` | mule | quadruped | 90 | 0.15 | grazer | timid | walker | — | 3 | 7 | 50 | kick blunt 12 size 6 | 0 | 60 | — (mules do not breed) | B T | `m` | `mule_brown` | — |
| `yak` | yak | quadruped | 120 | 0.12 | grazer | neutral | walker | milk 5, wool 28 | 4 | 10 | 70 | gore pierce 14 size 7 | 1 | 55 | 65 / 1 / 140 | B T | `Y` | `yak_black` | — |
| `horse` | horse | quadruped | 110 | 0.24 | grazer | timid | walker | — | 3 | 8 | 120 | kick blunt 14 size 6 | 0 | 65 | 70 / 1 / 120 | B T | `H` | `horse_brown` | — |
| `reindeer` | reindeer | quadruped | 70 | 0.195 | grazer | timid | walker | milk 6 | 4 | 7 | 45 | butt blunt 8 size 5 | 0 | 65 | 50 / 1 / 100 | B T | `R` | `reindeer_brown` | — |
| `camel` | camel | quadruped | 110 | 0.15 | grazer | neutral | walker | milk 5, wool 28 | 4 | 8 | 80 | kick blunt 12 size 6 | 0 | 60 | 70 / 1 / 140 | B T | `K` | `camel_tan` | — |
| `goose` | gray goose | bird | 8 | 0.15 | grazer | neutral | walker | eggs 4 | 2 | 0 | 15 | peck blunt 2 size 1 | 0 | 60 | egg hatching 14 / 3–6 / 40 | B T; fauna | `q` | `feather_white` | `sentry` |
| `aurochs` | aurochs | quadruped | 140 | 0.165 | grazer | neutral | walker | milk 8 | 8 | 12 | 120 | gore pierce 18 size 7 | 1 | 40 | 60 / 1 / 140 | B T; fauna | `U` | `hide_brown` | `stampede` |
| `musk_ox` | musk ox | quadruped | 120 | 0.15 | grazer | neutral | walker | wool 30 (`qiviut`) | 7 | 10 | 110 | butt blunt 16 size 7 | 2 | 30 | 55 / 1 / 130 | B T; fauna | `Q` | `dung_brown` | `herd_ring` |

Horses come only from Hillfolk caravans at reputation ≥ 50. Yaks from the Mountainhome and in `frostmarrow` embarks.

Reindeer and camels also live wild, in herds (§ Wild herds); a camel spits now and then when it is milked or shorn ([08](../02-systems/08-animals-and-domestication.md) § Products). The Hillfolk sell camels in hot regions ([caravan-goods.md](caravan-goods.md)).

## Wild herds

Domestic species that also live wild, in herds that spawn on a stream of their own ([08](../02-systems/08-animals-and-domestication.md) § Wild herds), so these weights are not in the biome lists of the ordinary wild spawning. A herd's cap follows the cap rule below; its group is the herd's, not the row's. Every number in the table is *unmeasured*.

| species | biomes (weight) | group | season |
|---|---|---|---|
| `reindeer` | tundra 20, taiga 15 | 4–8 | all |
| `camel` | desert 20, badlands 15, savanna 8 | 2–4 | all |
| `goose` | wetland 15, temperate_grassland 10, tundra 10, taiga 8 | 4–8 | spring, autumn |
| `aurochs` | temperate_grassland 15, cold_steppe 12, temperate_hills 8 | 4–10 | all |
| `musk_ox` | tundra 15, alpine 10 | 4–8 | all |

## Vermin (owned by 08)

What lives in the hall itself on the food left loose ([08](../02-systems/08-animals-and-domestication.md) § Vermin). `lives` says where; it has no biome, no cavern and no season. Its cap follows the stock its habit names.

| id | name | plan | size | speed | diet | temper | class | meat | hide | value | attacks | armor | flee | group | lives | flags | glyph | fg | habit |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `rat` | rat | quadruped | 2 | 0.18 | omnivore | timid | small | 0 | 0 | 0 | bite edge 1 size 1 | 0 | 95 | 1–3 | the hall, by loose food | fauna, vermin, no corpse | `r` | `pebble_gray` | `raids_stores` |

## Wild surface animals

| id | name | plan | size | speed | diet | temper | class | meat | hide | value | attacks | armor | flee | group | biomes (weight) | season | flags | glyph | fg | habit |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `deer` | deer | quadruped | 40 | 0.24 | grazer | timid | walker | 4 | 6 | 25 | kick blunt 6 size 4 | 0 | 70 | 2–5 | temperate_forest 30, temperate_hills 25, temperate_grassland 20, taiga 15, wetland 10 | all | B | `d` | `deer_tan` | — |
| `boar` | boar | quadruped | 60 | 0.18 | omnivore | territorial | walker | 5 | 6 | 30 | gore pierce 12 size 5 | 1 | 50 | 1–3 | temperate_forest 25, dark_forest 20, wetland 15, temperate_hills 10 | all | B T | `b` | `boar_brown` | — |
| `wolf` | wolf | quadruped | 35 | 0.225 | carnivore | aggressive | walker | 2 | 5 | 20 | bite edge 10 size 3 | 0 | 45 | 3–6 | taiga 30, temperate_forest 15, cold_steppe 20, tundra 15, dark_forest 25, mountain 10 | all | B T W | `w` | `wolf_gray` | — |
| `bear` | bear | quadruped | 130 | 0.165 | omnivore | aggressive | walker | 6 | 12 | 80 | claw edge 18 size 6; bite edge 16 size 5 | 2 | 35 | 1 | temperate_forest 10, taiga 15, mountain 10, dark_forest 15, temperate_hills 8 | spring–autumn | B T W | `B` | `bear_brown` | — |
| `fox` | fox | quadruped | 12 | 0.225 | carnivore | timid | small | 1 | 3 | 12 | bite edge 4 size 2 | 0 | 60 | 1–2 | temperate_grassland 20, temperate_forest 15, cold_steppe 15, tundra 10, temperate_hills 15 | all | B T; ratter | `f` | `fox_orange` | — |
| `rabbit` | rabbit | quadruped | 8 | 0.225 | grazer | timid | small | 1 | 2 | 6 | — | 0 | 90 | 3–8 | temperate_grassland 35, temperate_hills 20, cold_steppe 20, savanna 10, temperate_forest 10 | all | B T | `r` | `rabbit_gray` | — |
| `elk` | elk | quadruped | 110 | 0.21 | grazer | neutral | walker | 5 | 9 | 50 | gore pierce 14 size 7 | 0 | 60 | 2–4 | taiga 30, cold_steppe 20, tundra 15, temperate_forest 10 | autumn, winter | B | `E` | `elk_brown` | — |
| `mountain_goat` | mountain goat | quadruped | 40 | 0.18 | grazer | neutral | walker | 3 | 5 | 25 | butt blunt 8 size 4 | 0 | 60 | 2–5 | mountain 35, alpine 35, temperate_hills 10 | all | B T | `g` | `goat_white` | — |
| `snow_leopard` | snow leopard | quadruped | 45 | 0.24 | carnivore | aggressive | walker | 3 | 9 | 60 | bite edge 12 size 3; claw edge 9 size 2 | 0 | 40 | 1 | alpine 20, tundra 10, mountain 15 | all | B N | `L` | `leopard_pale` | — |
| `giant_lizard` | giant lizard | serpent | 70 | 0.15 | carnivore | territorial | walker | 4 | 7 | 35 | bite edge 12 size 5 | 2 | 45 | 1–2 | desert 30, badlands 30, savanna 15 | all | B | `l` | `lizard_green` | — |
| `crocodile` | crocodile | serpent | 120 | 0.135 | carnivore | aggressive | amphibious | 5 | 10 | 70 | bite edge 22 size 7 | 4 | 30 | 1–2 | wetland 30, tropical_forest 15 (water within 6) | all | B | `A` | `croc_green` | — |
| `wild_horse` | wild horse | quadruped | 110 | 0.24 | grazer | timid | walker | 3 | 8 | 60 | kick blunt 14 size 6 | 0 | 70 | 3–6 | temperate_grassland 20, cold_steppe 25, savanna 20 | all | B T | `H` | `horse_dun` | — |
| `badger` | badger | quadruped | 15 | 0.15 | omnivore | territorial | small | 1 | 3 | 10 | bite edge 6 size 2 | 1 | 40 | 1 | temperate_forest 15, temperate_grassland 10, temperate_hills 15 | all | B | `b` | `badger_gray` | — |
| `lynx` | lynx | quadruped | 25 | 0.225 | carnivore | neutral | walker | 2 | 6 | 30 | bite edge 8 size 3 | 0 | 50 | 1 | taiga 20, temperate_forest 10, mountain 10 | all | B N | `l` | `lynx_tan` | — |
| `mammoth` | mammoth | quadruped | 220 | 0.12 | grazer | neutral | large | 8 | 20 | 300 | tusk pierce 30 size 10; trample blunt 25 size 9 | 4 | 40 | 2–4 | tundra 10, glacier-adjacent tundra 15 | winter | B | `M` | `mammoth_brown` | — |
| `marmot` | marmot | quadruped | 7 | 0.165 | grazer | timid | small | 1 | 2 | 8 | — | 0 | 90 | 3–6 | mountain 15, alpine 15, cold_steppe 10, temperate_hills 10 | spring–autumn | B; fauna | `z` | `dust_brown` | `sentry` |
| `wolverine` | wolverine | quadruped | 22 | 0.195 | carnivore | aggressive | walker | 1 | 8 | 30 | bite edge 11 size 3 | 1 | — | 1 | taiga 8, tundra 8, alpine 5, mountain 5 | all | B; fauna | `u` | `hound_umber` | `plunders` |
| `hyena` | hyena | quadruped | 40 | 0.21 | carnivore | aggressive | walker | 2 | 4 | 20 | bite edge 12 size 4 | 0 | 50 | 3–5 | savanna 15, badlands 10, desert 8 | all | N B; fauna | `h` | `savanna_gold` | `drags_off` |
| `dune_scorpion` | dune scorpion | crawler | 30 | 0.12 | carnivore | territorial | walker | 1 | 0 | 25 | sting pierce 12 size 3 (venom: pain +15 for 300 ticks); pinch blunt 6 size 2 | 4 | 30 | 1 | desert 12, badlands 10 | spring–autumn | S B; fauna | `x` | `brimstone_yellow` | — |
| `night_cat` | night cat | quadruped | 50 | 0.24 | carnivore | aggressive | walker | 2 | 10 | 60 | bite edge 16 size 4; claw edge 12 size 3 | 0 | 40 | 1 | tropical_forest 10 | all | S N B T; fauna | `L` | `savanna_gold` | — |
| `nosehorn` | nosehorn | quadruped | 170 | 0.15 | grazer | territorial | large | 9 | 12 | 150 | horn pierce 26 size 8 (charge: 4 tiles, ×2, knocks down); trample blunt 14 size 7 | 6 | 20 | 1–2 | savanna 8 | all | B; fauna | `N` | `slate_gray` | `charge` |
| `beaver` | beaver | quadruped | 14 | 0.135 | grazer | neutral | amphibious | 1 | 5 | 20 | bite edge 5 size 2 | 0 | 70 | 2–4 | wetland 12, temperate_forest 10, taiga 10 (a brook on the map, by its habit) | spring–autumn | B; fauna | `t` | `hide_brown` | `dams` |
| `otter` | otter | quadruped | 10 | 0.21 | carnivore | timid | amphibious | 1 | 4 | 25 | bite edge 3 size 1 | 0 | 80 | 2 | wetland 12, temperate_forest 8, taiga 8, temperate_hills 6 (a river or lake on the map, by its habit) | all | B T; fauna | `o` | `hide_brown` | `fishes` |
| `warg` | warg | quadruped | 55 | 0.225 | carnivore | aggressive | walker | 3 | 7 | 40 | bite edge 14 size 4 | 1 | 25 | 2–4 | dark_forest 15, taiga 8, badlands 8 (region peril 2 or more, by its habit) | all | N B; fauna | `w` | `hematite_red` | `man_hunter` |
| `ice_bear` | ice bear | quadruped | 150 | 0.165 | carnivore | aggressive | walker | 7 | 14 | 90 | claw edge 20 size 6; bite edge 18 size 5 | 2 | 30 | 1 | tundra 8 | all | B T W; fauna | `B` | `snow_white` | `drawn_by_smell` |
| `saiga` | saiga | quadruped | 30 | 0.255 | grazer | timid | walker | 3 | 4 | 15 | — | 0 | 80 | 20–40 | cold_steppe 10, temperate_grassland 10 (in passage only, by its habit) | spring, autumn | B; fauna | `a` | `sand_tan` | `migrates` |
| `troop_monkey` | troop monkey | quadruped | 9 | 0.21 | omnivore | neutral | small | 1 | 1 | 20 | bite edge 3 size 1 | 0 | 75 | 4–8 | tropical_forest 20 | all | O B T; fauna | `m` | `honey_amber` | `pilfers` |

Wildlife follows the region-trait hooks: `beastwood` multiplies all wildlife caps by 1.5, then `wolf` and `bear` caps by 2, and doubles those species' group sizes; `serene_vale` removes `wolf`, `bear`, `snow_leopard` and doubles all grazer caps; `fungal_depths` multiplies cavern caps by 1.5. Cap multipliers round up.

Per-species caps per biome are `cap = weight / 5` (rounded up, minimum 2); the biome's `wildlifeDensity` multiplies caps (see [regions-biomes-and-traits.md](regions-biomes-and-traits.md)).

## Cavern fauna (non-hostile; owned by 08)

The fauna cavern cell accepts an optional `initial N` after its weight and cap, and after a semicolon another cavern the species lives in with its weight there; its cap is one, over both. When absent, `cavern.initial` is zero. The shipped rows therefore have zero initial fauna; a later nonzero row is initialized at first breach by 08 without changing code. Monsters use their separate initial/count/respawn cells and belong to 18.

| id | name | plan | size | speed | diet | temper | class | meat | hide/shell | value | attacks | armor | flee | group | cavern (weight, cap) | flags | glyph | fg | habit |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `glow_beetle` | glow beetle | crawler | 5 | 0.12 | none | timid | small | 1 | shell 4 | 8 | — | 1 | 90 | 2–6 | 1 (40, cap 12) | B G; lights its tile | `i` | `glow_green` | — |
| `cave_crab` | cave crab | crawler | 12 | 0.105 | none | timid | small | 2 | shell 4 | 12 | pinch blunt 4 size 2 | 3 | 60 | 2–4 | 1 (30, cap 8) | B | `k` | `crab_pale` | — |
| `blind_fish` | blind fish | fish | 3 | 0.15 | none | timid | aquatic | 3 | 0 | 5 | — | 0 | 100 | 4–8 | cavern lakes (fish pool species, not spawned as creatures) | B | `f` | `fish_pale` | — |
| `cave_ox` | cave ox | quadruped | 100 | 0.12 | grazer | neutral | walker | 5 | 9 | 70 | gore pierce 14 size 7 | 1 | 55 | 2–4 | 2 (25, cap 6) | B T | `O` | `ox_gray` | — |
| `mole_hound` | mole hound | quadruped | 30 | 0.18 | omnivore | territorial | walker | 2 | 5 | 40 | bite edge 10 size 3 | 1 | 45 | 1–3 | 2 (25, cap 6) | B T W | `h` | `hound_umber` | — |
| `ember_newt` | ember newt | serpent | 8 | 0.135 | none | timid | walker | 1 | 0 | 40 | — | 0 | 80 | 1–3 | 3 (30, cap 8) | M; lives within 5 of magma; sold to the Mountainhome | `n` | `ember_orange` | — |
| `rust_grub` | rust grub | crawler | 20 | 0.075 | none | neutral | walker | 1 | shell 6 | 20 | — | 5 | 80 | 1–2 | 2 (10, cap 2) | B; fauna | `i` | `hematite_red` | `eats_metal` |
| `slag_crab` | slag crab | crawler | 35 | 0.12 | carnivore | territorial | walker | 2 | shell 8 | 40 | pinch edge 14 size 4 | 7 | 30 | 1–2 | 3 (15, cap 4) | M B; fauna | `k` | `garnet_red` | — |
| `cave_cricket` | cave cricket | crawler | 1 | 0.12 | none | timid | small | 0 | 0 | 6 | — | 0 | 95 | 3–8 | 1 (30, cap 10); 2 (20) | B; fauna | `c` | `rot_green` | `falls_silent` |
| `pale_hart` | pale hart | quadruped | 60 | 0.24 | grazer | timid | walker | 4 | 8 | 200 | kick blunt 8 size 5 | 0 | 80 | 1 | 2 (0, cap 1) | B; only | `d` | `bone_white` | — |

## Fliers (owned by 08)

The creatures of the `flier` movement class ([22](../02-systems/22-pathfinding-and-spatial.md) § Flight): they fly through open air over chasms, water and the tops of walls, and are stopped by rock, doors and roofs. Wild, as the other animals; 08 drives them by its fliers' rules ([08](../02-systems/08-animals-and-domestication.md) § Fliers). The cave bat and the blood bat live in the bat roosts' colonies (§ Roost colonies below) and so have no biomes and no cavern weight; the raven, the magpie and the bone vulture come to the surface as the later fauna does (08 § Fauna) and forage from the air (08 § Habits); the crag eagle comes to the surface by the ordinary wild spawning, a dangerous species, its group and cap growing with the schedule peril (08 § Fliers). Every number is *unmeasured*.

| id | name | plan | size | speed | diet | temper | class | meat | hide | value | attacks | armor | flee | group | biomes (weight) | season | flags | glyph | fg | habit |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `cave_bat` | cave bat | winged | 3 | 0.27 | none | timid | flier | 0 | 0 | 2 | bite pierce 1 size 1 | 0 | 90 | 1 | — | all | N | `v` | `bat_brown` | — |
| `blood_bat` | blood bat | winged | 10 | 0.24 | carnivore | aggressive | flier | 0 | 0 | 0 | bite edge 5 size 2 (venom: pain +10 for 200 ticks) | 0 | 50 | 1 | — | all | N | `v` | `blood_red` | — |
| `crag_eagle` | crag eagle | winged | 25 | 0.27 | carnivore | aggressive | flier | 1 | 0 | 30 | talons edge 9 size 3; beak pierce 7 size 2 | 0 | 50 | 1 | mountain 10, alpine 10, temperate_hills 6, cold_steppe 5, tundra 5, badlands 5 | spring–autumn | B | `e` | `eagle_brown` | — |
| `raven` | raven | winged | 4 | 0.27 | omnivore | neutral | flier | 0 | 0 | 15 | peck pierce 2 size 1 | 0 | 80 | 2–5 | dark_forest 12, taiga 10, tundra 8, temperate_hills 8, mountain 8, alpine 6, temperate_forest 6 | all | B T; fauna | `v` | `slate_blue` | `herald` |
| `magpie` | magpie | winged | 3 | 0.27 | omnivore | timid | flier | 0 | 0 | 5 | — | 0 | 90 | 1–2 | temperate_forest 10, temperate_grassland 8, temperate_hills 8 | spring–autumn | B; fauna | `j` | `white` | `steals_shiny` |
| `bone_vulture` | bone vulture | winged | 12 | 0.24 | carnivore | timid | flier | 1 | 0 | 10 | beak pierce 3 size 2 | 0 | 80 | 2–4 | desert 12, badlands 12, savanna 8, mountain 5 | all | B; fauna | `v` | `bone_white` | `picks_clean` |

### Roost colonies

The fliers that live in a bat roost ([08](../02-systems/08-animals-and-domestication.md) § Bat roosts): a roost's colony is laid when its drop tile is first discovered, each row of the roost's cavern in this order, `count` drawn on the animals' stream, plus one for every `perPeril` steps of the schedule peril ([18](../02-systems/18-threats-monsters-and-raids.md) § Schedule peril; `—` adds none). Every number is *unmeasured*.

| cavern | species | count | perPeril |
|---|---|---|---|
| 1 | `cave_bat` | 3–6 | — |
| 2 | `cave_bat` | 2–4 | — |
| 2 | `blood_bat` | 0–1 | 2 |

## Cavern monsters (owned by 18)

| id | name | plan | size | speed | temper | class | attacks | armor | flee | group | cavern (initial, cap, respawn) | flags | glyph | fg |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `cave_crawler` | cave crawler | crawler | 45 | 0.21 | aggressive | walker | bite edge 12 size 3; claw edge 8 size 2 | 2 | 30 | 1–2 | 1 (2, cap 3, daily 30‰) | B N | `C` | `hostile` |
| `giant_cave_spider` | giant cave spider | crawler | 70 | 0.165 | territorial | walker | bite pierce 16 size 4 (venom: pain +20 for 300 ticks) | 3 | 40 | 1 | 1 (2, cap 3, daily 30‰); spins `web` on 8 tiles around its lair each day; in a built cage, spins around the cage | B S | `S` | `hostile` |
| `blind_stalker` | blind stalker | humanoid | 65 | 0.18 | aggressive | walker | claw edge 14 size 3; bite edge 10 size 3 | 2 | 25 | 1–2 | 2 (2, cap 3, daily 30‰); 3 (1, cap 2, daily 20‰) | S N | `S` | `hostile` |
| `troll` | troll | humanoid | 140 | 0.135 | aggressive | large | slam blunt 26 size 8; bite edge 14 size 5 | 4 | 30 | 1–2 | 2 (1, cap 2, daily 20‰); 3 (1, cap 2, daily 20‰) | D B | `T` | `hostile` |
| `magma_wyrm` | magma wyrm | serpent | 220 | 0.12 | aggressive | large | bite edge 45 size 9; tail blunt 30 size 8; fire breath burn 40 ranged 6 size 10 | 12 | — | 1 | 3 (1 in `wyrm_roost`, else 0; cap 1; no respawn; the Deep may send one) | M D | `W` | `wyrm_red` |
| `vault_warden` | vault warden | humanoid | 200 | 0.15 | aggressive | walker | glaive edge 36 size 7; slam blunt 28 size 8 | 14 | — | 1 | — (a king's tomb's guardian at cavern three's depth or below, [03](../02-systems/03-terrain-and-mining.md) § Sealed vaults; no cavern spawns it) | D M | `V` | `ward_violet` |

## Hollow-born (faction `deep`; never flee; never loot)

| id | name | plan | size | speed | class | attacks | armor | flags | glyph | fg |
|---|---|---|---|---|---|---|---|---|---|---|
| `hollow_crawler` | hollow crawler | crawler | 55 | 0.225 | walker | bite edge 16 size 3; claw edge 10 size 2 | 4 | M N | `H` | `hollow_violet` |
| `hollow_stalker` | hollow stalker | humanoid | 80 | 0.195 | walker | claw edge 20 size 3; bite edge 14 size 3 | 6 | S M N | `H` | `hollow_violet` |
| `hollow_maw` | the Hollow Maw | amorphous | 250 | 0.075 | large | engulf edge 50 size 12; crush blunt 40 size 10 | 15 | M D | `H` | `hollow_violet` |

## Goblins, Hillfolk bandits, the restless dead (owned by 18)

| id | name | plan | size | speed | class | attacks (unarmed) | armor | flee | flags | bones | gear (see caravan-goods and threat-schedules) | glyph | named | fg |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `gloam_snatcher` | goblin snatcher | humanoid | 45 | 0.225 | walker | dagger (carried) | 0 | 80 | S O | — | dagger, cap, leather jerkin | `G` | — | `hostile` |
| `gloam_warrior` | goblin warrior | humanoid | 55 | 0.165 | walker | punch blunt 5 size 3 | 0 | 40 | O | — | weapon by gear tier, cap or helm, jerkin or mail, shield 50% | `G` | — | `hostile` |
| `gloam_archer` | goblin archer | humanoid | 50 | 0.18 | walker | punch blunt 5 size 3 | 0 | 50 | O | — | bow, 30 arrows, dagger, cap, jerkin | `G` | — | `hostile` |
| `gloam_captain` | goblin captain | humanoid | 60 | 0.165 | walker | punch blunt 6 size 3 | 0 | 30 | O | — | best gear tier + 1, helm, mail, shield | `G` | — | `hostile_bright` |
| `gloam_hexer` | goblin hexer | humanoid | 50 | 0.165 | walker | punch blunt 5 size 3 | 0 | 50 | O | — | wand of frost, dagger, cap, jerkin | `G` | — | `hostile` |
| `gloam_bonecaller` | bone-caller | humanoid | 50 | 0.165 | walker | punch blunt 5 size 3 | 0 | 50 | O own colour | — | wand of raising, dagger, cap, jerkin | `G` | — | `bone_white` on `caller_ground` |
| `gloam_picklock` | goblin picklock | humanoid | 45 | 0.18 | walker | dagger (carried) | 0 | 70 | O | — | dagger, cap, leather jerkin | `G` | — | `hostile` |
| `gloam_sapper` | goblin sapper | humanoid | 50 | 0.165 | walker | dagger (carried) | 0 | 60 | O | — | dagger, cap, leather jerkin | `G` | — | `hostile` |
| `gloam_driver` | goblin driver | humanoid | 50 | 0.165 | walker | dagger (carried) | 0 | 60 | O | — | dagger, cap, leather jerkin | `G` | — | `hostile` |
| `gloam_blaster` | goblin blaster | humanoid | 50 | 0.165 | walker | dagger (carried) | 0 | 60 | O | — | dagger, cap, leather jerkin | `G` | — | `hostile` |
| `gloam_catapult` | goblin catapult | engine | 200 | 0.045 | large | — | 6 | — | construct | — | — | `¥` | — | `hostile` |
| `trollkin` | trollkin | humanoid | 150 | 0.135 | large | slam blunt 28 size 8 | 3 | 25 | D | — | club | `T` | — | `hostile` |
| `hillfolk_bandit` | Hillfolk bandit | humanoid | 70 | 0.165 | walker | punch blunt 7 size 3 | 0 | 60 | O | — | club or dagger, cap, jerkin | `B` | — | `hostile` |
| `restless_dead` | restless dead | humanoid | 60 | 0.09 | walker | claw edge 8 size 4 | 1 | — | N dawnbound mindless own colour | 1 `bone_pile` | rusted weapon 30% | `Z` | — | `undead_gray` |
| `revenant` | revenant | humanoid | 70 | 0.12 | walker | axe edge 17 size 6 | 3 | — | N dawnbound mindless bloodless no corpse own colour | — | — | `Z` | `☻` `undead_named` | `undead_gray` |
| `barrow_wight` | barrow wight | humanoid | 90 | 0.105 | walker | blade edge 15 size 6 | 6 | — | N bloodless, no corpse, own colour | 1 `bone_pile` | — | `Z` | — | `wight_pale` |
| `drowned_dead` | drowned dead | humanoid | 60 | 0.09 | amphibious | claw edge 8 size 4 | 1 | — | N dawnbound mindless bloodless no corpse own colour | — | — | `Z` | — | `mere_teal` |

Gear tiers: `hostile gear tier = min(peril, 3)` metal tier (1 copper, 2 bronze, 3 iron), sieges +1 (steel at peril 4). Captains +1.

The barrow wight ([18](../02-systems/18-threats-monsters-and-raids.md) § Cavern monsters, the keeper of a barrow) is the Hillfolk lord a `barrow_downs` map's barrow was raised over (03 § Barrows). It rises when its barrow is opened and minds only what comes near it. It beats one Novice soldier in bronze four times in five, and loses to three.

The revenant (18 § The revenant) beats one Novice soldier in bronze about three times in four, and loses to three of them, who all live through the fight. His cuts bleed: with no medic, one of the three is dead within a day in five fights of eight.

The drowned (`drowned_dead`; 18 § Mist nights) are the restless dead's match in a fight, but they do not bleed, cross water as easily as ground, and carry nothing.

The ram ([18](../02-systems/18-threats-monsters-and-raids.md) § Siege breakers; `threat-schedules.md` § Siege breakers) is a role (`ram`) for two `trollkin`, not a species: drawn as `T` like any trollkin; while both stand it breaks doors and built walls in a time set by their material, a door in half the time a trollkin alone takes, and when one falls the other drops it, leaving a log of oak.

The picklock (`gloam_picklock`, role `picklock`, T-823; 18 § Siege breakers) is small (45, so a cage trap takes it), weak and quick to run (flee 70: its nerve is 50 to 69, so it runs once its party is shaken). It picks the lock of a door or hatch that is not metal, slowly and quietly; a war or hunting dog that hears it at work barks, and it runs.

The sapper (`gloam_sapper`, role `sapper`, T-824; 18 § Siege breakers) is a weak fighter (flee 60: its nerve is 40 to 59). Two come with a party; the first that stands digs a tunnel through soil toward the hearth, about two hours a tile, and the other takes it over if it falls. It never digs rock, anything built, deepsilver or wardstone.

The driver (`gloam_driver`, role `driver`, T-825; 18 § Siege breakers) walks behind the rockgnaw in its tunnel and goads it on. It is a weak fighter (flee 60), and when it falls, is caged or runs, the rockgnaw slips its chain.

The blaster (`gloam_blaster`, role `blaster`, T-826; 18 § Siege breakers) packs and wires the powder crew's charge against a door, a built wall, a raised drawbridge's span or thin rock, for a day, while its porter (an ordinary `gloam_warrior` of role `porter`) stands by with the keg. It is a weak fighter (flee 60), and a blow that hits it at work may set the charge off early.

The catapult (`gloam_catapult`, role `engine`; 18 § Siege breakers, siege engines) is a machine a siege drags to the walls, not a creature: a `construct` on the `engine` plan. Two warriors of role `engineer` work it, and it throws a stone at a door, a built wall or a fortification every three hours from up to 14 tiles off. It cannot fight, never flees, and is slow (0.045, a tile in 22 ticks); soldiers smash it as they would strike any foe, its arm and its frame its weak points, and a catapult whose crew is gone is taken by the fortress for its timbers. Every number is *unmeasured*.

The ladder crews (role `ladder`; 18 § Siege breakers, ladders) are ordinary `gloam_warrior`s, two to a scaling ladder, who carry no shield.

## Beasts of the goblins (owned by 18)

Beasts a goblin party drives, as members of the party (faction `hostile:gloam`), while chained. The rockgnaw (`rockgnaw`, role `rockgnaw`, T-825; 18 § Siege breakers) is blind and slow; it gnaws through natural rock, soil and ore toward the hearth, three to six hours a tile by the hardness of the stone. Loose, it is nobody's: it turns on the nearest creature for a few hours, then burrows away. Butchered, it gives its hide and its great teeth (§ Butcher parts). Every number is *unmeasured*.

| id | name | plan | size | speed | diet | temper | class | meat | hide | value | attacks | armor | flee | flags | glyph | fg |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `rockgnaw` | rockgnaw | quadruped | 120 | 0.105 | none | aggressive | walker | 0 | 10 | 0 | bite edge 30 size 8; claw edge 16 size 5 | 6 | 30 | B | `D` | `hostile` |

## Great beasts (owned by 18)

A great beast comes alone, by the schedule kind `beast` ([18](../02-systems/18-threats-monsters-and-raids.md) § Great beasts; `threat-schedules.md` § Great beasts), stays some days and goes. Faction `hostile:beast`. All are over `CAGE_MAX_SIZE`, so no cage holds one. No pain fells one (17 § Bleeding, pain, consciousness), so its `flee`, the percent of its blood left at which it turns for home, stands above the 40 at which it would faint. Every number is *unmeasured* unless 18 says so.

| id | name | plan | size | speed | temper | class | meat | hide | attacks | armor | flee | flags | glyph | fg |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `hill_giant` | hill giant | humanoid | 240 | 0.12 | neutral | large | 0 | 0 | club blunt 38 size 10; thrown stone blunt 20 ranged 8 size 6 | 19 | 60 | D | `J` | `hide_brown` |
| `hoard_drake` | hoard drake | serpent | 230 | 0.18 | aggressive | flier | 0 | 0 | bite edge 40 size 9; claw edge 28 size 7; fire breath burn 35 ranged 6 size 10 (ignites) | 15 | 62 | M | `W` | `gold_yellow` |
| `iron_boar` | iron boar | quadruped | 200 | 0.165 | territorial | large | 6 | 14 | tusk pierce 36 size 9 (charge: 4 tiles, ×2, knocks down); trample blunt 20 size 8 | 8 | 82 | B | `B` | `slate_gray` |
| `roc` | roc | winged | 180 | 0.30 | neutral | flier | 5 | 0 | talons edge 30 size 8; beak pierce 24 size 6 | 10 | 65 | B | `R` | `eagle_brown` |
| `old_root` | old root | humanoid | 280 | 0.05 | neutral | large | 0 | 0 | limb blunt 36 size 10 | 8 | — | D | `I` | `jungle_green` |
| `rime_wyrm` | rime wyrm | serpent | 200 | 0.12 | territorial | large | 5 | 0 | bite edge 34 size 8; tail blunt 24 size 8; frost breath frost 20 ranged 5 size 8 | 11 | 65 | B | `W` | `frost_blue` |
| `dawn_troll` | dawn troll | humanoid | 260 | 0.15 | aggressive | large | 0 | 0 | fist blunt 42 size 10; thrown boulder blunt 26 ranged 6 size 8 | 13 | — | D N; bloodless | `T` | `pebble_gray` |
| `black_hound` | black hound | quadruped | 155 | 0.30 | neutral | large | 0 | 0 | bite edge 30 size 7 | 8 | — | S N | `H` | `peat_black` |

### Visits

What a beast's visit is, one row a beast (`greatBeasts`). `biomes` and `peril` (the least region peril) say which regions send it, `season` when, `weight` how likely it is among those that could come. `warn` is the days between its warning and its arrival, `stay` the days it stays, the day of its arrival counted: it goes at the dusk of the last. `aim` is what it wants, one of the aims 18 knows; `a day` is how many of each thing in `sated` it takes a day at most, and `sated` is how many of each make it go at once. `livestock` is the pastured animals it takes besides; with `else wild`, a wild grazer under the open sky on a day no pastured one is there to take. `burns` is the things of the hall under the open sky it sets alight a day. `breaks` is the buildings under the open sky it knocks down a day; `wooden`, those of wood alone, doors too. `manner` is what it does that is a rule of its own (18 § Great beasts): `dives`, it strikes once and lifts away; `sows`, saplings grow where it has walked; `catches`, fire that touches it stays on it; `chills`, a cold goes about with it; `nights`, it comes at dusk and is gone by day, and `stay` counts its nights; `stone`, the sun turns it to stone. With `sated` `—` nothing sends it home before its days are up. `asleep` is when it lies down, `—` never. `sack` is the trade goods it leaves when it is killed, and what one of them is worth in marks.

| id | biomes | peril | weight | season | warn | stay | aim | a day | sated | livestock | burns | breaks | manner | asleep | sack |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `hill_giant` | taiga, mountain, temperate_hills, cold_steppe | 1 | 30 | all | 2 | 3 | `larder` | 30 | 40 food, 40 drink | 1 a day of size 120 or less, from day 2 | — | — | — | night | 3 of 50–200 |
| `hoard_drake` | mountain, alpine, temperate_hills, badlands | 2 | 15 | spring–autumn | 3 | 3 | `hoard` | 1000 | 1000 hoard | 1 a day of size 120 or less, from day 1 | 1 a day | — | — | — | — |
| `iron_boar` | temperate_forest, temperate_grassland, temperate_hills, savanna, wetland | 1 | 30 | spring–autumn | 2 | 5 | `crops` | 12 | 36 crops | — | — | — | — | — | — |
| `roc` | savanna, desert, badlands, mountain | 1 | 20 | spring–autumn | 2 | 6 | `herd` | 1 | 4 animal | 1 a day of size 120 or less, from day 1, else wild | — | — | dives | — | — |
| `old_root` | temperate_forest, dark_forest, tropical_forest, taiga | 1 | 20 | spring–autumn | 3 | 5 | `wood` | 10 | 20 wood | — | — | 1 a day, wooden | sows, catches | — | — |
| `rime_wyrm` | tundra, alpine, taiga | 1 | 20 | autumn–spring | 2 | 4 | `water` | 0 | — | — | — | — | chills | — | — |
| `dawn_troll` | mountain, alpine, temperate_hills, tundra | 2 | 20 | all | 1 | 3 | `works` | 0 | — | — | — | 3 a day | nights, stone | — | — |
| `black_hound` | dark_forest, wetland, temperate_hills, taiga | 2 | 15 | autumn–winter | 3 | 3 | `marked` | 0 | — | — | — | — | nights | — | — |

Its lines are the strings `announce.beast.<id>.warned`, `.arrived`, `ui.threats.beast_takes.<id>` and `ui.threats.beast_ways.<id>`, what keeps it off or sends it home; every row has all four. One may have its own `announce.beast.<id>.engaged` and `.gone.<outcome>` in place of the common line. `hoard` counts in marks, every other thing in units.

## Summons (owned by 25)

What a runecaster's Call brings ([25-runecraft.md](../02-systems/25-runecraft.md) § Summons). A summon is called war-trained, which adds 50% to its attacks and 1 to its armor, so the rows hold the lower numbers. `summoned` in the flags column marks a summoned species: it leaves no corpse, is never butchered, named, assigned or trained, gives no grief, and fades. `turns` marks the species that may come through the call turned. Every number is *unmeasured*.

| id | name | plan | size | speed | temper | class | attacks | armor | flee | flags | bones | glyph | named | fg |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `wisp` | wisp | crawler | 10 | 0.24 | neutral | walker | touch ember 4 size 2 | 0 | — | summoned | — | `*` | — | `rune_cyan` |
| `stone_warden` | stone warden | humanoid | 90 | 0.105 | aggressive | walker | slam blunt 15 size 8 | 7 | — | summoned | — | `Φ` | — | `granite_gray` |
| `deep_shade` | deep shade | humanoid | 60 | 0.21 | aggressive | walker | claw edge 12 size 3 | 1 | — | summoned turns | — | `δ` | — | `hollow_violet` |
| `risen` | risen dead | humanoid | 60 | 0.09 | aggressive | walker | claw edge 8 size 4 | 0 | — | N summoned mindless bloodless own colour | 1 `bone_pile` | `Z` | `☻` `hostile_bright` | `hostile` |

A wisp is `neutral`: called, it fights as any war animal does, and below `FLEE_BLOOD_PERCENT` of its blood it runs; loose from a mishap, 08's wild brain wanders it, and it turns only on what strikes it. (A `timid` wisp would run from the apprentice beside it and, in a sanctum with no way to the map's edge, leave the map at once.) A warden and a shade are `aggressive`, so they never run.

A risen is what a bone-caller's Raise makes of any body ([25-runecraft.md](../02-systems/25-runecraft.md) § Summons, The risen). It is called by a foe and trained for nothing, so its numbers are as fought; its armor is what the body wore. Its `bones` are what a stranger leaves: a dwarf leaves its own ([13](../02-systems/13-items-and-storage.md) § Corpses).

## The lingering (owned by 10)

A dead dwarf that no one has laid to rest ([10-dwarves.md](../02-systems/10-dwarves.md) § The lingering). It carries the dead dwarf's name and look, stands in one place from sunset to sunrise, and is no dwarf, no soldier and no one's enemy. Its size and speed are never used: it does not walk.

| id | name | plan | size | speed | temper | class | attacks | armor | flee | flags | glyph | fg |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `lingerer` | lingerer | humanoid | 60 | 0.15 | neutral | walker | — | 0 | — | bodiless | `☺` | `lingerer_pale` |

## Remains

What a dead creature leaves on its corpse besides its gear: items made of the material that shares their id, which the `strip_corpse` job recovers like worn gear ([13](../02-systems/13-items-and-storage.md) § Corpses). A species not listed leaves none.

| species | remains |
|---|---|
| `magma_wyrm` | 4 `wyrmscale` |
| `hollow_stalker` | 1 `hollow_ichor` |
| `hollow_maw` | 1 `hollow_ichor` |
| `giant_cave_spider` | 1 `spider_venom` |
| `ember_newt` | 1 `ember_gland` |
| `hill_giant` | 1 `giant_knuckle` |
| `hoard_drake` | 4 `wyrmscale`, 1 `drake_heart` |
| `iron_boar` | 1 `iron_bristle` |
| `roc` | 6 `roc_feather` |
| `old_root` | 6 `heartwood` |
| `rime_wyrm` | 1 `rime_heart` |
| `dawn_troll` | 1 `troll_heartstone` |
| `black_hound` | 1 `hound_pelt` |
| `dune_scorpion` | 1 `spider_venom` |

## Butcher parts

What a butchered corpse gives besides meat, hide, bone, fat, skull and shell ([09](../02-systems/09-hunting-gathering-fishing.md) § Butchery). Each item is made of the material named. A species not listed gives none.

| species | item | material | count |
|---|---|---|---|
| `yak` | `horn` | `horn` | 2 |
| `mountain_goat` | `horn` | `horn` | 2 |
| `goat` | `horn` | `horn` | 1 |
| `elk` | `horn` | `horn` | 2 |
| `cave_ox` | `horn` | `horn` | 2 |
| `reindeer` | `horn` | `horn` | 2 |
| `mammoth` | `tusk` | `ivory` | 2 |
| `chicken` | `feather` | `feather` | 2 |
| `cave_crawler` | `shell_piece` | `chitin` | 2 |
| `rockgnaw` | `tusk` | `ivory` | 2 |
| `iron_boar` | `tusk` | `ivory` | 2 |
| `crag_eagle` | `feather` | `feather` | 4 |
| `goose` | `feather` | `feather` | 2 |
| `raven` | `feather` | `feather` | 2 |
| `bone_vulture` | `feather` | `feather` | 4 |
| `dune_scorpion` | `shell_piece` | `chitin` | 2 |
| `rust_grub` | `shell_piece` | `chitin` | 1 |
| `slag_crab` | `shell_piece` | `cinder_shell` | 2 |
| `nosehorn` | `tusk` | `ivory` | 1 |
| `aurochs` | `horn` | `horn` | 2 |
| `musk_ox` | `horn` | `horn` | 2 |
| `saiga` | `horn` | `horn` | 2 |
| `pale_hart` | `horn` | `horn` | 2 |

## Damage taken

What a blow or a burn does to a species that is not flesh like the rest, in percent of what it would do, after its armor (`takes`; 17 § Wound creation). A species or a type not listed takes it whole. Every number is *unmeasured* unless 18 says so.

| species | takes |
|---|---|
| `old_root` | blunt 50, pierce 50, burn 200, ember 200 |
| `rime_wyrm` | burn 200, ember 200, frost 50 |

## Cold tolerance

The animals of the cold biomes, furred or fat against it, take frostbite only below their own `coldC` in °C, a row's `coldC` field, in place of 17's `COLD_INJURY_C` ([17](../02-systems/17-health-and-medicine.md) § Wound creation, Heat and cold). Each lies below the coldest night of the biomes it lives in, a winter cold snap on the coldest tundra, so the tundra's own wildlife does not freeze where it lives. A species not listed takes frostbite below `COLD_INJURY_C`. Every number in the table is *unmeasured*.

| species | coldC |
|---|---|
| `yak` | −60 |
| `reindeer` | −60 |
| `mammoth` | −60 |
| `snow_leopard` | −55 |
| `mountain_goat` | −50 |
| `elk` | −50 |
| `wolf` | −50 |
| `fox` | −50 |
| `lynx` | −50 |
| `bear` | −45 |
| `hill_giant` | −60 |
| `hoard_drake` | −60 |
| `wolverine` | −50 |
| `raven` | −40 |
| `goose` | −30 |
| `marmot` | −30 |
| `musk_ox` | −60 |
| `ice_bear` | −60 |
| `warg` | −50 |
| `saiga` | −40 |
| `aurochs` | −30 |
| `rime_wyrm` | −90 |

## Plurals

A name is written in lower case, as it stands in a line after an article ("a goblin warrior"); a people in it keeps its capital ("a Hillfolk bandit", "a Wildwood bearer") and it is a kind all the same ("Hillfolk bandit corpse"). A proper name takes no article ("the Hollow Maw", "corpse of the Hollow Maw").

More than one of a species is named by the plural of its name's last word: a word ending in `lf` or `fe`, and `dwarf`, take `ves` ("wolves", "dwarves", "elves"); a word ending in `s`, `x`, `z`, `ch` or `sh` takes `es` ("lynxes", "foxes"); a consonant and `y` take `ies`; any other word takes `s` ("cows", "snow leopards"). The rows below name their own plural, as a row's `plural` field.

| id | plural |
|---|---|
| `sheep` | sheep |
| `deer` | deer |
| `reindeer` | reindeer |
| `elk` | elk |
| `cave_ox` | cave oxen |
| `blind_fish` | blind fish |
| `trollkin` | trollkin |
| `restless_dead` | restless dead |
| `gloam_bonecaller` | bone-callers |
| `risen` | risen dead |
| `drowned_dead` | drowned dead |
| `goose` | gray geese |
| `musk_ox` | musk oxen |
| `aurochs` | aurochs |
| `saiga` | saiga |
| `hollow_maw` | Hollow Maws |

## Fish pools

Water body kinds and their fish material: river → `trout`, lake → `perch`, cavern lake → `blindfish`, sea → `herring`. These are not creatures; the `blind_fish` creature above is the visible schooling animal in cavern lakes and is separate from the pool.

## Speeds in play

At `SIM_TICKS_PER_SECOND` = 20 and 1×, a dwarf at 0.15 crosses 3 tiles per second; a deer at 0.24 outruns a dwarf; a wolf at 0.225 nearly matches a deer; trolls at 0.135 are slower than dwarves, which is why sealing a breach is possible.
