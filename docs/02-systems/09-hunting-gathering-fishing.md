# 09 Hunting, Gathering & Fishing

**Owner:** `systems/foraging` · **Depends on:** [08-animals-and-domestication.md](08-animals-and-domestication.md), [07-plants-and-farming.md](07-plants-and-farming.md), [04-fluids.md](04-fluids.md), [16-combat.md](16-combat.md), [12-workshops-and-professions.md](12-workshops-and-professions.md), [13-items-and-storage.md](13-items-and-storage.md)

## Purpose

Feed the fortress from the wild: hunt animals with ranged weapons, gather plants in zones, fish rivers and lakes, and turn corpses into meat, hide, bone and fat.

## Concepts

- **Huntable**: a wild species the player has toggled on for hunting.
- **Hunter**: a dwarf with the `hunting` labor and a ranged weapon with ammunition.
- **Gather zone**: a zone in which mature shrubs are automatically designated for gathering.
- **Fishing zone**: a zone of walkable tiles adjacent to water where fishers work.
- **Water body**: a connected set of water tiles; has a fish pool.
- **Butchery**: the workshop job that converts a corpse into products.

## Rules

### Hunting

- Huntable species default: all `timid` and `neutral` wild species of size ≥ `HUNT_MIN_SIZE` that leave a corpse (creatures.md, the word `no corpse`: a barrow's keeper is no game); what fights back is off by default (the player can enable it: below, *What fights back*). `SetHuntable` takes every species with wild members: a wild species, a domestic kind that lives wild in herds (`creatures.md` § Wild herds), and any species with a wild member on the map (the wild yaks of a `frostmarrow` tundra). Only the wild members are quarry; the fortress's own animals of that species are never hunted (08's slaughter is their end). Turning a species on with no wild member to hunt is refused (`precondition_failed`, "none of that species lives wild here; tame animals are slaughtered, not hunted"); turning one off is always accepted.
- Every hunt comes of its species' toggle; none is marked on one animal by hand (a squad's kill order is 16's, and no job). Turning a species off ends its hunts at once, those under way too: the hunter turns back, and his hunting dogs with him. Two are let be: one whose quarry is dead, which is brought in, and one whose hunter the quarry or another of its species has as its target, until it lets go of him. A hunt of a species that is off in an older save ends the same way.
- *What fights back* (play-test 61). A `timid` or `neutral` animal runs from who shoots it, and anybody with the `hunting` labor hunts it: that is how one learns. A `territorial` or `aggressive` one (the `temper` of its row, 08; a boar, a bear, a wolf) goes for the hunter, and only a skilled hunter goes after it: one whose Crossbow or Bow, the better of the two, is at `HUNT_SKILL` of its temper, and only while no other of its kind is within `HUNT_COMPANY_TILES` of it on its level, since a pack kills the best of them. With nobody up to it, or while it is not alone, the hunt waits, blocked `no_hunter` (11 § Blocking and retry). The player can send anybody after such a species (`SetHuntable` with `anybody`): then neither the skill nor its company counts. It is a word on the species, with no mark on a dwarf: newcomers without the skill come with Hunting off (21), so those with it on are those the player means. Turning the species off takes the word back. Both are asked when a hunt is taken up; one under way goes on. *Measured* (one hunter, 120 hunts a case, run 52171877049): deer and other `neutral` animals killed no hunter at any skill; one `territorial` beast 4 to 8% of them at skill 0 and at most 4.2% at 4 (a boar none); one `aggressive` beast 55 to 78% at 0 and at most 1.7% at 14; three boars 41%, four wolves 86% and three wargs 88% at 14. Two halls that hunt every kind, a year each (dark forest, temperate hills; one seed): without the rule 24 such hunts, 1 kill and 3 hunters dead of them, all at skill 0; with it no such hunt and nobody dead of one, nobody starving in either, and 362 plant food in stock against 379.
- A hunt the player cancels in Jobs is not made again for that animal for `HUNT_SPARED_TICKS`; turning its species on again ends the wait.
- The `hunt` job is produced when: a huntable wild animal is on the map at a reachable tile, a hunter is idle, and no other hunter is assigned to that animal. The job's target is the animal.
- Hunter equipment: a crossbow with bolts or a bow with arrows in the quiver (16 equipment rules). A hunter without a ranged weapon does not take hunt jobs and the jobs panel says "no ranged weapon". A hunt is taken only by a worker that holds, or can reserve at the claim, both a launcher and ammunition of that launcher's kind: a bow is not taken while the fortress has no free arrows, and bolts are not taken by a worker with no crossbow to go with them (11 § Assignment, step 5). The hunter fetches the launcher and up to `AMMO_FETCH` of its ammunition before the hunt and keeps them like miners keep picks, until a melee weapon fills its weapon slot, or until it takes a pick or an axe for a mining or woodcutting job (a worker holds one tool), when it puts both down (11 § Assignment, step 5). An off-duty soldier with a melee weapon in its weapon slot does not hunt: the hunt goes to a dwarf with a free hand (11 § Assignment, step 5). With more hunts open than launchers, the hunts beyond the armed hunters stay unclaimed. While the hall has no bow and no crossbow at all (`foraging.armed()`: none in stock, in hand or with a soldier; a merchant's and a foe's do not count) no hunt is made, and those nobody has begun are withdrawn (T-1677).
- Behavior (run by 11 as the job's work step, with 16 doing the shooting): approach until within `weapon.range` and line of sight (22); fire (16 `shoot`; held, and the hunter steps aside, while a fortress creature, its own dog among them, or a guest stands on the line or close behind the quarry, unless the hunter is careless this time: 16 § Ranged resolution, Held shot); repeat until the target is dead, flees out of perception for `HUNT_GIVE_UP_TICKS`, or the hunter runs out of ammunition. A hunt given up waits its turn again (11 § Blocking and retry), and whoever takes it up looks for the quarry anew. A hunter whose quiver runs dry first fetches more of its launcher's ammunition, as it does before the hunt (the nearest free stack it can reach, up to `AMMO_FETCH`, loose on the ground or stocked; its own spent bolts are such stacks), and hunts on; only when it can fetch none is the job cancelled with reason `no_ammo` (with reason `no_weapon` when the hunter holds no launcher at all). Spent ammunition is a loose good like any other: a stockpile that takes `ammo` (the Everything and Weapons and armor presets) gets it hauled. A fleeing target is pursued at the hunter's speed; a hunting dog assigned to the hunter attacks it in melee.
- A quarry on a tile nobody can walk to (a ledge, a corner of the cliff): the hunter goes to the nearest tile beside it that he can come to, and shoots if he has a line there. `HUNT_GIVE_UP_TICKS` with no step taken and no shot end it: `HuntAbandoned { reason: unreachable }`, and the job is blocked `unreachable` for a day, or until the ground there changes.
- Somebody on the line: a hunter that holds its shot (16 § Ranged resolution, Held shot, *Guests*) walks to the nearest tile with a clear line to the quarry in range, within `HUNT_ASIDE_STEPS` on its level, and looks for one again every `HUNT_ASIDE_LOOK_TICKS`; it shoots as soon as its line is clear. With no such tile it waits where it stands. After `HUNT_HELD_TICKS` held, with the line never clear between, it gives the hunt up: `HuntAbandoned { reason: held, inTheWay }`, and the job is blocked `no_clear_shot` for `HUNT_GIVE_UP_TICKS`, after which any hunter may take it. While it holds, Look says for whom: "Aiming at a deer: waits, a mule is in the way".
- A kill is a death: the hunt's quarry died (`CreatureDied`), by the hunter's bolts or anything else; one struck dead on its last step off the map too, though it is gone before its death is read (T-1793). A quarry that leaves the map alive (a wounded or frightened animal flees to the edge and is gone, 08's `AnimalLeft`) got away: the hunt ends with `HuntAbandoned { reason: escaped }` and its note "The elk got away from Brida Brightmark." (the first of a kind, and each time for a dangerous one: 24 § Announcements and the log), with no `HuntKill`, no kill experience and no corpse to wait for.
- On kill: before the quarry is removed, an active hunt targets the tile where it died and keeps its original id in data.animal while waiting for CorpseCreated. An unclaimed hunt is cancelled when its target is removed, and any hunt when its target is caught in a cage (19). The active job continues as a haul of the quarry's own corpse, and of no other. 13 makes the corpse on its next tick; the job learns it from `CorpseCreated { creatureId }` and waits for it. If no corpse exists `CORPSE_WAIT_TICKS` after the death, the job ends. The hunter carries the corpse to the nearest built butcher's workshop, or sets it down where it stands if there is none (the ordinary butcher job and the refuse hauling take it from there). A corpse of size > `CARRY_MAX_SIZE` (an elk, a yak, a mammoth) is too big to carry and is butchered where it lies: the hunter walks to it and works `BUTCHER_TICKS` there, with no workshop, and its products (§ Butchery, at `FIELD_BUTCHER_PERCENT`) are left on the corpse's tile for the haulers; `ButcheryDone` names no workshop (`workshopId` 0). A big corpse of a species that is not butchered is left where it lies.
- A kill that another dwarf has already picked up (for a stockpile, a pyre) is left to him: the hunt is done. Nobody takes a thing out of another worker's arms (11 § Job steps).
- Hunting at night halves perception (06). Fog reduces effective range by 2.
- Hunting gives `hunting` skill experience per shot and per kill; the shooting itself uses the weapon's skill (16).

### Gathering

- 03 owns the `gather` designation and job. This system adds the `gather` zone type: each `DayPassed`, every mature shrub and every `web` tile inside a gather zone without a designation gets a `gather` designation at the zone's priority, so a zone over a spider ranch's room collects its silk daily (18 § Cavern monsters). Webs on the hall's own ways need no zone (18 § Cavern monsters, Webs in the hall). When a gather zone is removed or loses tiles, the `gather` designations on the tiles it leaves go too, one made by hand among them: the map does not tell them apart.
- `gather` on a web tile (any tile with the `web` flag, a stair or a ramp as well as a floor; 03 § Tile transitions) yields one `thread` of `silk_web` and clears the web; it draws nothing. The gatherer still works from a tile beside the web, and a web it walks into entangles it (18). Two silk threads weave a `silk_cloth` at the loom (`weave_cloth`).
- Gathering wild crop species may yield a seed (07).
- A shrub row with a second product gives it with the first at each gathering: `barrel_cactus` its pulp and its fiber. `reed_bed` yields `reed`; `salt_crust` yields 2 `salt`.
- `gather` on a shrub whose row is tagged `stings` (`wild_nettle`) stings the gatherer with `NETTLE_STING_PERMILLE`: `Stung { id, source: nettle }`, and 15 gives `nettles`. The draw is on its own stream, `rngFor('09.stings')`, made only for such a shrub, so a game without nettles draws the same numbers.
- Brightleaf (the medicine herb) is what hospitals use for infection treatment (17); it is the reason to gather in the woods.

### Fishing

- `fishing` zone: walkable bank tiles beside deep, unfrozen water (level ≥ `FLUID_DEEP_LEVEL`). One of the four same-level cardinal neighbours must either contain that water or be open air above a straight drop through only open air to that water, at most `FISH_BANK_DROP` levels below the bank. Intervening floors, solid tiles or shallow fluid stop the lookup. Water with cardinal magma adjacency does not qualify. Zone validation and fishing jobs use the same bank-to-water lookup. Tiles that do not qualify are excluded at placement and shown red.
- Water bodies: on `init` and whenever `TilesChanged` or `FluidsChanged` touches water tiles in a way that changes connectivity (checked lazily: a body is recomputed when a fishing job starts and the body's version is stale), flood-fill water tiles through same-level cardinal neighbours into bodies (vertical flow does not join pools) with an id, a tile count and a `fishPool`. `fishPool` starts at `tileCount × FISH_PER_TILE` and regenerates `FISH_REGEN_PERCENT` of capacity per day, capped at capacity. Bodies with fewer than `MIN_FISHING_TILES` tiles have no fish. River bodies (containing a source) regenerate at double rate. A body with a source on a map edge that the sea lies along (water over more than half the edge's surface, 03 stage 2c) is the sea's, and regenerates at double rate too. Match each recomputed body to the unused old body with the largest tile overlap, ties by old id. Retain that id and, if the old body had fish capacity, its fraction of remaining capacity; a body without an eligible old pool starts full. Save the version, next body id and per-zone retry ticks alongside the bodies.
- A bank draws its catch from the water body at the bottom of its qualifying shore column. Looking down from a bank does not join water bodies on different levels.
- The `fish` job (labor `fishing`, skill `fishing`) is produced per fishing zone while its body has fish and a fisher is idle: the fisher stands on the zone's first bank tile that a dwarf of the hall can walk to (a zone laid over a river has two sides; with no such tile its first, whose job then says that nobody can) and works `FISH_TICKS` (skill-scaled); success with `FISH_BASE_PERMILLE + skill × FISH_PER_SKILL`; on success the pool decreases by one and a `raw_fish` item is spawned with a material by body type (`trout` for rivers, `perch` for lakes, `blindfish` for cavern lakes, `herring` for the sea). Failure ends the job; the producer re-creates it after `FISH_RETRY_TICKS`.
- Frozen water and water with magma adjacency have no fishing.

### Butchery

- While the standing order `autoButcher` is on (11), the `butcher` job (labor `butchery`, skill `butchery`) is produced for any corpse item of a butcherable species (not dwarves, not sapient hostiles; the species row has `butcherable`) that is not rotten beyond `BUTCHER_ROT_LIMIT`, when a butcher's workshop exists: at the first built one that a dwarf can walk to, else the first. A job that nobody has taken up goes to another when its shop is taken apart, or when nobody can walk there and there is one where they can. The corpse is hauled to the workshop (the haul is part of the job) and processed in `BUTCHER_TICKS` (skill-scaled).
- Yields, by species `size`:
  - `meat`: `max(1, size / MEAT_PER_SIZE)` items of material `<species>_meat` (each species is a meat material with value by species).
  - `hide`: 1 if `size ≥ HIDE_MIN_SIZE`, of material `<species>_hide`; large animals (`size ≥ 120`) give 2.
  - `bone`: `size / BONE_PER_SIZE` items (stack), material `bone`.
  - `fat`: `size / FAT_PER_SIZE` items, rendered to `tallow` at a kitchen.
  - `skull`: 1 if `size ≥ SKULL_MIN_SIZE` (crafts).
  - `shell`: for `cave_crab` and `crocodile` in place of hide.
  - Butcher parts: the items a species row of `creatures.md` § Butcher parts lists, each an item, a material and a count (`yak` 2 `horn` of `horn`; `mammoth` 2 `tusk` of `ivory`; `chicken` 2 `feather` of `feather`; `cave_crawler` 2 `shell_piece` of `chitin`; and the rest of the table). A species not listed gives none.
- A species whose row has no meat (`meat` 0) gives no meat and no fat; one with no hide gives no hide. So `cave_crawler`, butcherable for its parts, gives its bones, its skull and its chitin.
- A shelled species gives `max(1, hideYield)` shells, even below `HIDE_MIN_SIZE`; that threshold still applies to hide. A corpse with its saved `juvenile` marker gives `max(1, floor(adultMeat / 2))` meat and unchanged other yields.
- Keep the stage-2 admission limit for corpses; the separate `skeleton` item type is accepted as a bones-only input. A rotten corpse (13) yields only bones: none of its butcher parts. A field-butchered corpse gives its butcher parts whole: `FIELD_BUTCHER_PERCENT` scales meat, hide, bone and fat only, each to the nearest whole item, a half up (a mammoth's 18 meat, 2 hides, 8 bones and 7 fat give 11, 1, 5 and 4; its skull and its two tusks come whole).
- Slaughtered animals (08) go through the same job at the workshop where they were killed. Slaughter completion owns corpse creation; its `CorpseCreated` cancels the general pending corpse transition in 13.

## State

- `huntable: Set<species>`, `hunterAssignments: Map<animalId, hunterId>`, `spared: Map<animalId, until>` (a hunt cancelled in Jobs), `anybody: Set<species>` (those of `huntable` that fight back and that anybody goes after; omitted when empty, as in older saves).
- `waterBodies: { id, tiles version, tileCount, fishPool, kind }[]`, `bodyOfTile: Map<TileIndex, bodyId>`.
- `gatherZones`, `fishingZones` (zone ids).
- Rng stream.

## Interfaces

### Reader

- `foraging.isHuntable(species)`, `foraging.huntTargets()` (animal ids currently eligible), `foraging.armed()` (the hall has a bow or a crossbow)
- `foraging.huntSkill(species)` (the level asked, 0 for what runs), `foraging.shooting(dwarfId)` (the better of Crossbow and Bow), `foraging.anybodyHunts(species)`, `foraging.company(animalId)` (how many of its kind are by a beast that fights back), `foraging.mayHunt(dwarfId, animalId)` (all of it together: 11 asks it)
- `foraging.waterBodyAt(i)`, `foraging.fishPool(bodyId)`, `foraging.canFishAt(i)`
- `foraging.bankBody(i)` — the water body a bank tile fishes, as the bodies were last flooded (no recount: the fishing zone's inspector reads it)
- `foraging.fishableWater()` — the kind (`river` or `lake`) of the largest body of open water, not a cavern's, of at least `MIN_FISHING_TILES` tiles with a bank a fishing zone could take, or null; a fresh flood fill of the map that leaves the saved bodies as they are (24's `hint_starving` reads it once)
- `foraging.butcherYields(species)` — computed from the rules above, for the inspector, with the species' butcher parts

### Commands

`SetHuntable { species, on[, anybody] }`; `anybody` counts only with `on` and for a species that fights back. (Gather and fishing zones are created through 14's `CreateZone` with the zone type; this system reads them.)

### Events consumed

`DayPassed`, `AnimalSpawned`, `AnimalLeft`, `CreatureDied` (release assignments; corpse butchery), `FluidsChanged`, `TilesChanged`, `ZoneChanged`, `JobCompleted`, `JobCancelled`, `ProjectileFired` (ammo counting for `no_ammo`), `HabitActed` with a `bodyId` (08 § Habits: an otter's fish, one less in the pool).

### Events emitted

`FishCaught { fisherId, bodyId, species }`, `ButcheryDone { workshopId, species, yields }`, `FishPoolDepleted { bodyId }`, `Stung { id, source }` (a gatherer stung by a nettle). (The hunt events `HuntStarted`, `HuntKill` and `HuntAbandoned` are emitted by 11, which executes this system's hunt jobs; they are listed in 11.)

### Registrations

Job producer `foraging` (`hunt`, `fish`, `butcher`); inspector sections `zone › fishing` (body, pool, catch rate), `zone › gather`; announcements: `HuntKill` note ("Oskar Stonetongue has brought down a deer.", the one line of a hunt that ends in a kill: neither the hunter's blows at the quarry, unless it turns on him, nor its death by a hand of ours has another (T-1793); the event carries the quarry's species because the quarry is gone), `FishPoolDepleted` note ("The pond is fished out"), `HuntAbandoned { no_ammo }` alert, saying the hunter carries none and can fetch none, and where its launcher's ammunition lies: the units on the ground (on no stockpile tile, in no container, carried by nobody) and those on stockpile tiles ("Ulf Graniteheart carries no bolts for the hunt and can fetch none: 32 bolts loose on the ground, none in a stockpile."; "…: 12 bolts in stockpiles."; "…: 4 bolts loose on the ground, 12 bolts in stockpiles."; "Ulf Graniteheart carries no bolts for the hunt." when the fortress has none but what others carry), `HuntAbandoned { no_weapon }` alert ("Ulf Graniteheart holds no ranged weapon for the hunt."), `HuntAbandoned { held }` note ("Brida Brightmark gives up on a deer for now: a mule stands in the line of fire."), and `HuntAbandoned { escaped }` note ("The elk got away from Brida Brightmark."; the event carries the quarry's `species`, because the quarry is gone).

## Player-facing behavior

- Animals panel › Wild tab: a huntable checkbox per species with a count on the map.
- Zones menu: gather zone, fishing zone.
- A fishing zone's panel (`zone › fishing`) names the water it fishes, by the bank-to-water lookup, with its kind, size and fish ("Fishes a river of 40 tiles: 62 of 80 fish"; a body under `MIN_FISHING_TILES` has none), and the catch a try ("A try lands a fish 35% of the time, +3% a fishing level", `FISH_BASE_PERMILLE`, `FISH_PER_SKILL`). In the alert colour it says "No fishable water: no tile of it faces deep, open water" when none of its tiles is a bank any more, and "No dwarf can reach it: open a way to its banks" while its `fish` job is blocked for want of a path; the latter is also a standing alert in the log, "Fishing #1: no dwarf can reach it." (24 § Announcements and the log). The zone tool refuses a rectangle with no bank: "Fishing: none of the 9 tiles qualify (a bank facing deep, open water)."
- The jobs panel shows hunts as "Hunting a deer (Brynja Coldhammer)".
- Hints: "Hunters need a crossbow and bolts", "Fishing needs deep water next to the bank".

## Tuning constants

| Name | Value | Meaning |
|---|---|---|
| `HUNT_MIN_SIZE` | 10 | Rabbits (size 8) are not hunted by default (*unmeasured*) |
| `NETTLE_STING_PERMILLE` | 100 | A gatherer of a `stings` shrub is stung (*unmeasured*) |
| `AMMO_FETCH` | 20 | Bolts a hunter keeps (*unmeasured*) |
| `HUNT_GIVE_UP_TICKS` | 300 | *unmeasured* |
| `HUNT_SPARED_TICKS` | 1200 | A day: how long the animal of a hunt cancelled in Jobs is left alone (*unmeasured*) |
| `HUNT_SKILL` | territorial 4, aggressive 14 | The Crossbow or Bow level asked of who hunts what fights back |
| `HUNT_COMPANY_TILES` | 10 | Within so many tiles of another of its kind it is let be (*unmeasured*) |
| `HUNT_HELD_TICKS` | 100 | Ticks a hunter's shot is held before it gives the hunt up (*unmeasured*) |
| `HUNT_ASIDE_STEPS` | 6 | How far it steps aside for a clear line, in tiles walked (*unmeasured*) |
| `HUNT_ASIDE_LOOK_TICKS` | 10 | How often it looks for one (*unmeasured*) |
| `CARRY_MAX_SIZE` | 100 | Larger corpses are butchered in the field (*unmeasured*) |
| `FIELD_BUTCHER_PERCENT` | 60 | *unmeasured* |
| `CORPSE_WAIT_TICKS` | 20 | Twice 13's cadence: how long a hunter waits for its kill's corpse (*unmeasured*) |
| `FISH_BANK_DROP` | 2 | Maximum straight open-air drop from bank level to deep water (*unmeasured*) |
| `FISH_PER_TILE` | 2 | Pool capacity (*unmeasured*) |
| `FISH_REGEN_PERCENT` | 5 | Of capacity per day (*unmeasured*) |
| `MIN_FISHING_TILES` | 6 | *unmeasured* |
| `FISH_TICKS` | 200 | *unmeasured* |
| `FISH_BASE_PERMILLE` | 350 | *unmeasured* |
| `FISH_PER_SKILL` | 30 | *unmeasured* |
| `FISH_RETRY_TICKS` | 100 | *unmeasured* |
| `BUTCHER_TICKS` | 120 | *unmeasured* |
| `BUTCHER_ROT_LIMIT` | stage 2 | Corpses past "rotting" give bones only (13 stages) (*unmeasured*) |
| `MEAT_PER_SIZE` | 12 | *unmeasured* |
| `HIDE_MIN_SIZE` | 15 | *unmeasured* |
| `BONE_PER_SIZE` | 25 | *unmeasured* |
| `FAT_PER_SIZE` | 30 | *unmeasured* |
| `SKULL_MIN_SIZE` | 30 | *unmeasured* |

## Extension points

- Trapping small game: a `snare` building with a daily catch roll, reusing the corpse path.
- Fish species by season or depth: the body kind is one field.
- Melee hunting for war-trained squads: a `hunt` order in 16 rather than a job here.
