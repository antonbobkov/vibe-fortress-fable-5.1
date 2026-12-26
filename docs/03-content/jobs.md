# Jobs

**Owner:** content (`jobTypes`) · **Depends on:** [`../02-systems/11-jobs-and-labor.md`](../02-systems/11-jobs-and-labor.md), [skills-and-professions.md](skills-and-professions.md)

Every job type the game creates. Columns: `labor` required; `skill` used (— none; then no skill scaling and no xp); `target` kind; `workTile` where the worker stands (`adjacent` = an 8-neighbor on the same level, `at` = the target tile, `workshop` = the workshop's work tile, `entity` = adjacent to the entity); `baseTicks` before skill and productivity scaling (`—` when the producer computes it, e.g. from hardness or recipe); `tool` (a pick or an axe works at its metal's `toolMult`, [minerals-and-metals.md](minerals-and-metals.md) § Metals: the times here are an iron one's); `xp` on completion; `producer`; `interruptible` whether a critical need may interrupt it (`no` jobs are short enough to finish).

## Terrain (producer `terrain`)

| id | name | labor | skill | target | workTile | baseTicks | tool | xp | interruptible |
|---|---|---|---|---|---|---|---|---|---|
| `dig` | Dig | mining | mining | tile | adjacent | `DIG_BASE_TICKS × hardness/100` | pick | 8 | yes |
| `channel` | Channel | mining | mining | tile | at, then adjacent | `CHANNEL_BASE_TICKS × hardness/100` | pick | 10 | yes |
| `carve_stairs` | Carve stairs | mining | mining | tile | adjacent (up) / at (down) | `DIG_BASE_TICKS × 1.2 × hardness/100` | pick | 10 | yes |
| `carve_ramp` | Carve ramp | mining | mining | tile | adjacent | `DIG_BASE_TICKS × hardness/100` | pick | 8 | yes |
| `smooth` | Smooth | masonry | masonry | tile | adjacent / at (floor) | `SMOOTH_BASE_TICKS` | — | 6 | yes |
| `engrave` | Engrave | crafts | engraving | tile | adjacent / at (floor) | `ENGRAVE_BASE_TICKS` | — | 15 | yes |
| `remove_construction` | Remove construction | mining | mining | tile | adjacent | `DIG_BASE_TICKS / 2` | pick | 4 | yes |
| `chop` | Chop tree | woodcutting | woodcutting | tile | adjacent | `CHOP_BASE_TICKS × max(100, hardness)/100` | axe | 10 | yes |
| `gather` | Gather plant | herbalism | herbalism | tile | adjacent | `GATHER_BASE_TICKS` | — | 5 | no |
| `harvest_ice` | Cut ice | mining | mining | tile | adjacent, or above | `ICE_HARVEST_TICKS` | pick | 6 | yes |
| `ignite` | Set a fire | woodcutting | — | tile | adjacent | `IGNITE_TICKS` | firebrand (consumed) | 0 | yes |
| `pack_charge` | Pack a charge | mining | mining | tile | adjacent | `BLAST_PACK_TICKS`, `BLAST_GREAT_PACK_TICKS` for two kegs or more | powder kegs (consumed) | 12 | yes |

For up or up/down stairs, the terrain producer's `extraStandTiles` also permits the tile directly above when it is a down or up/down stair, and for down or up/down stairs the tile directly below when it is an up or up/down stair (a stairwell carved from the bottom up; for down stairs, besides the target itself); for `harvest_ice`, an ice floor itself (standing on the ice), the tile directly above the ice and its eight neighbours (the bank above). An `ignite` job fetches one `firebrand` as its input and spends it; it takes the woodcutting labor, so children never light fires. A `pack_charge` job fetches its charge's powder kegs and packs them into the face; it needs no pick ([03](../02-systems/03-terrain-and-mining.md) § Blasting). Floor smoothing and engraving, channel and down stairs work at the target; the other terrain rows work adjacent.

## Plants (producer `plants`)

| id | name | labor | skill | target | workTile | baseTicks | tool | xp | interruptible |
|---|---|---|---|---|---|---|---|---|---|
| `plant` | Plant seed | farming | farming | tile | at | `PLANT_TICKS` | — | 5 | no |
| `harvest` | Harvest | farming | farming | entity (crop) | at | `HARVEST_TICKS` | — | 8 | no |

## Animals (producer `animals`)

| id | name | labor | skill | target | workTile | baseTicks | tool | xp | interruptible |
|---|---|---|---|---|---|---|---|---|---|
| `milk_animal` | Milk | animal_care | animal_care | entity | workshop (farmer's) | 120 | — | 6 | no |
| `shear_animal` | Shear | animal_care | animal_care | entity | workshop (farmer's) | 150 | — | 6 | no |
| `collect_egg` | Collect eggs | hauling | — | building (nest box) | adjacent | 20 | — | 0 | no |
| `slaughter` | Slaughter | butchery | butchery | entity | workshop (butcher) | 60 | — | 4 | yes |
| `train_animal` | Train animal | animal_training | animal_training | entity | workshop (kennel) | `TRAIN_TICKS` | — | 20 | yes |
| `tame_animal` | Tame animal | animal_training | animal_training | entity (caged) | adjacent (to its cage) | `TRAIN_TICKS` | — | 25 | yes |
| `collect_honey` | Collect honey | animal_care | animal_care | building (hive) | adjacent | `COLLECT_HONEY_TICKS` | — | 4 | no |
| `let_out_animal` | Let out animal | animal_care | animal_care | entity (caged) | adjacent (to its cage) | `LET_OUT_TICKS` | — | 2 | no |
| `cage_animal` | Cage animal | animal_care | animal_care | entity | at (the depot) | 40 | — | 3 | yes |

## Foraging (producer `foraging`)

| id | name | labor | skill | target | workTile | baseTicks | tool | xp | interruptible |
|---|---|---|---|---|---|---|---|---|---|
| `hunt` | Hunt | hunting | hunting | entity (animal) | ranged (see 09) | — | ranged weapon + ammo | 5 per shot, 20 per kill | yes |
| `fish` | Fish | fishing | fishing | zone tile | at | `FISH_TICKS` | — | 6 (+10 on catch) | yes |
| `butcher` | Butcher | butchery | butchery | entity (corpse) | workshop (butcher) | `BUTCHER_TICKS` | — | 8 | yes |

## Workshops (producer `workshops`)

| id | name | labor | skill | target | workTile | baseTicks | tool | xp | interruptible |
|---|---|---|---|---|---|---|---|---|---|
| `craft` | Craft (recipe) | recipe's labor | recipe's skill | building (workshop) | workshop | recipe | — | recipe | yes |

## Items (producer `items`)

| id | name | labor | skill | target | workTile | baseTicks | tool | xp | interruptible |
|---|---|---|---|---|---|---|---|---|---|
| `haul_to_stockpile` | Haul | hauling | — | entity (item) | destination slot | 5 (drop) | — | 0 | yes (drops the item) |
| `haul_to_dump` | Dump | hauling | — | entity (item) | dump zone tile | 5 | — | 0 | yes |
| `strip_corpse` | Strip corpse | hauling | — | entity (corpse) | adjacent | 40 | — | 0 | no |
| `return_grave_good` | Put back | hauling | — | entity (item) | barrow chamber tile | 5 | — | 0 | yes |

## Buildings (producer `buildings`)

| id | name | labor | skill | target | workTile | baseTicks | tool | xp | interruptible |
|---|---|---|---|---|---|---|---|---|---|
| `build` | Build | by category (construction, carpentry, masonry, mechanics) | building | building | adjacent / at | type's `buildTicks` | — | 8 | yes |
| `deconstruct` | Deconstruct | as build | building | building | adjacent | `buildTicks / 2` | — | 4 | yes |
| `pull_lever` | Pull lever | hauling | — | building (lever) | adjacent | 10 | — | 0 | no |
| `link_mechanism` | Link mechanism | mechanics | mechanics | building pair | adjacent (target, then source) | `LINK_WORK_TICKS` each (14) | — | 12 | yes |
| `bury` | Bury | hauling | — | entity (corpse) | coffin tile | 60 | — | 0 | yes |
| `cut_name` | Cut a name | crafts | engraving | entity (memorial slab) | adjacent | `NAME_CUT_TICKS` | — | 8 | yes |
| `light_pyre` | Set the pyre's match | hauling | — | building | adjacent | 40 | — | 0 | yes |

For a down or up/down stair built on an open tile over a stair, the buildings producer's `extraStandTiles` also permits the stair directly under it ([14](../02-systems/14-buildings-and-rooms.md) § Constructions).

## Health (producer `health`)

| id | name | labor | skill | target | workTile | baseTicks | tool | xp | interruptible |
|---|---|---|---|---|---|---|---|---|---|
| `carry_patient` | Carry patient | hauling | — | entity (dwarf) | at, then the bed tile | 10 | — | 0 | yes |
| `feed_patient` | Feed patient | hauling | — | entity | entity | 40 | — | 0 | no |
| `water_patient` | Water patient | hauling | — | entity | entity | 30 | — | 0 | no |
| `stop_bleeding` | Bandage | medicine | medicine | entity | entity | `BANDAGE_TICKS` | — | 10 | no |
| `set_bone` | Set bone | medicine | medicine | entity | entity | `TREAT_TICKS × 1.5` | — | 12 | no |
| `suture` | Suture | medicine | medicine | entity | entity | `TREAT_TICKS` | — | 10 | no |
| `clean_wound` | Clean wound | medicine | medicine | entity | entity | `TREAT_TICKS` | bucket (filled) | 10 | no |
| `dress_burn` | Dress burn | medicine | medicine | entity | entity | `TREAT_TICKS` | — | 10 | no |
| `diagnose` | Diagnose | medicine | medicine | entity | entity | `TREAT_TICKS / 2` | — | 20 | no |
| `give_crutch` | Give crutch | medicine | medicine | entity | entity | 30 | — | 4 | no |
| `bandage_animal` | Bandage animal | animal_care | animal_care | entity | entity | 100 | — | 6 | no |
| `wash_patient` | Wash patient | medicine | medicine | entity | entity | `TREAT_TICKS` | — | 4 | no |


## Defense (producer `defense`)

| id | name | labor | skill | target | workTile | baseTicks | tool | xp | interruptible |
|---|---|---|---|---|---|---|---|---|---|
| `rearm_trap` | Rearm trap | mechanics | mechanics | building (trap) | adjacent | 80 | — | 6 | no |
| `clean_trap` | Clean trap | cleaning | — | building (trap) | adjacent | 100 | — | 0 | no |

## Combat (producer `combat`)

| id | name | labor | skill | target | workTile | baseTicks | tool | xp | interruptible |
|---|---|---|---|---|---|---|---|---|---|
| `fetch_artifact` | Fetch artifact | hauling | — | entity (item) | adjacent | 5 | — | 0 | yes |

An artifact that is nobody's yet, fetched for the dwarf who is to bear it ([16](../02-systems/16-combat.md) § Bearing an artifact, Fetched first).

## Trade (producer `trade`)

| id | name | labor | skill | target | workTile | baseTicks | tool | xp | interruptible |
|---|---|---|---|---|---|---|---|---|---|
| `haul_to_depot` | Haul to depot | hauling | — | entity (item) | depot tile | 5 | — | 0 | yes |
| `trade` | Trade | trading | trading | building (depot) | inside depot | session | — | per session | yes (closes the session) |

## Magic (producer `magic`)

| id | name | labor | skill | target | workTile | baseTicks | tool | xp | interruptible |
|---|---|---|---|---|---|---|---|---|---|
| `attune` | Attune | attunement | runecraft | building (rune circle) | adjacent | `ATTUNE_TICKS` | — | 0 | yes |
| `give_draught` | Give draught | medicine | medicine | entity | entity | 30 | — | 4 | no |

An `attune` job's xp is granted by the producer at completion, scaled by the sanctum's tier ([25](../02-systems/25-runecraft.md) § The sanctum), so its row holds 0. A `give_draught` job brings one draught to its patient, who drinks it at completion (25 § Draughts).

## Inspiration (producer `dwarves`)

| id | name | labor | skill | target | workTile | baseTicks | tool | xp | interruptible |
|---|---|---|---|---|---|---|---|---|---|
| `inspired_work` | Work of inspiration | none | — | building (workshop) | workshop | `INSPIRE_WORK_TICKS` | — | 0 | yes |

An `inspired_work` job has no labor (`none`): it is offered to its maker alone, whatever labors that dwarf has on, and takes as long at any skill; the experience is granted by the producer at completion ([10](../02-systems/10-dwarves.md) § Inspiration).

## Notes

- Jobs with `baseTicks` given as a constant name use that system's tuning constant.
- Every job's work rate is `1000 / baseTicks` per tick × skill factor `(100 + SKILL_TIME_BONUS_PERCENT × level) / 100` × productivity (mood and wounds), as defined in 11.
- Tool jobs require the tool in the weapon slot; the fetch step happens before the job's travel step.
- Interruptible `no` means the job is short enough that a critical need waits for it; the need is served immediately after.
