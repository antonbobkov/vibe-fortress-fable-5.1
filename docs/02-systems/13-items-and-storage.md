# 13 Items & Storage

**Owner:** `systems/items` · **Depends on:** [`../01-architecture/data-model.md`](../01-architecture/data-model.md), [05-materials-and-temperature.md](05-materials-and-temperature.md), [11-jobs-and-labor.md](11-jobs-and-labor.md), [14-buildings-and-rooms.md](14-buildings-and-rooms.md), [22-pathfinding-and-spatial.md](22-pathfinding-and-spatial.md)

## Purpose

Track every object in the fortress: what it is, what it is made of, how good it is, where it is, whether it is spoken for, and where it should go. Own stockpiles, containers, decay, value, and the stock counts that the rest of the game plans around.

## Concepts

- **Item type**: a row of `items.md` with a three-level category path (`food/meat/raw`), a value multiplier, stacking rules, the container class it wants in a stockpile, a rot time, tags, and a glyph.
- **Item**: an entity with `Item { type, material, quality, wear, count, containerId, ownerId, flags }` and a `Position` when it lies on the ground. A relic of a king's tomb (03 § Sealed vaults) carries its own name, `Item.name`, which the look panel says before its material and type ("Grimsong, deepsilver warhammer"). Items in a container have no `Position`; items carried have `Item.carriedBy` naming their creature, corpse or in-flight projectile, and no `Position`.
- **Stack**: one entity with `count > 1` for stackable types (ammunition, seeds, meals, bars, blocks, coins). Stacks split when part of one is taken and merge when identical stacks meet in a stockpile slot: same type, material, quality, stone (a channel's gem, 25), enchantment (25 § Setting stones: the same row at the same tier), flags and owner. A split keeps the stone and the enchantment.
- **Container**: an item with `Container { contents, capacity }`. Classes: `barrel` (drink, liquids, food; a `pot` is a barrel that holds 10), `bag` (seeds, flour, powders), `bin` (crafts, cloth, leather, bars, ammunition), `chest` (personal items, hospital supplies), `bucket` (one unit of water or milk). A cage is not a container: it holds one creature, named by the cage item's `occupantId` (0 when it is empty).
- **Stockpile**: a zone with a filter, container wants, a priority, and optional source links.
- **Slot**: a stockpile tile, or a container in a stockpile tile. A tile holds one item or stack, or one container.
- **Rot**: the decay of perishable items in stages.
- **Wealth**: the sum of item values in fortress possession plus building values (14).

## Rules

### Category tree (fixed by this design; leaves in `03-content/items.md`)

```
food/      meat/{raw, cooked, cured}  fish/{raw, cured}  plant/{raw, processed}  meal/{easy, fine, lavish, feast}  egg  cheese  milk  fat  tallow  salt  honey  honeycomb  wax
drink/     ale  beer  wine  spirits
seed/
stone/     raw  block  gem_rough  gem_cut  soil  fossil
ore/
wood/      log  block
bar/       metal  coal  charcoal  peat  dung
furniture/ bed  table  chair  door  hatch  cabinet  chest  coffin  statue  cage  mechanism  floodgate  anvil  nest_box  weapon_rack  armor_stand  memorial_slab  trap_part  stone_bed  bedding  pillow  beehive  lantern  archery_target  chain
container/ barrel  bag  bin  bucket  pot  basket
weapon/    melee  ranged
ammo/
armor/     head  body  arms  legs  feet  shield
clothing/  body  legs  feet
tool/      pick  axe  fishing_rod  crutch  candle  firebrand  quiver
craft/     figurine  ring  amulet  mug  totem  crown
textile/   fiber  thread  cloth  wool  hide  leather  bone  shell  skull  horn  tusk  feather  straw  reed
medical/   splint  bandage  brightleaf  glowcap  vial  draught  wyrmscale  ichor  venom  gland  soap  salve
farm/      bone_ash  potash  dung  compost  guano  nitre
powder/    blasting  keg  wet  oil  rune
refuse/    corpse  skeleton  rotten  part
```

Every item type's category is a node of this tree, so each type has a place in it: a melee weapon (a training weapon too) is `weapon/melee`, a launcher or a channel `weapon/ranged`, and every ammunition `ammo`; a weapon's class is a column of its row, not a node. Stockpile filters select any node; selecting a node selects its subtree. Material class and quality range refine the selection.

### Value

An item that does not come from the fortress (a hostile's gear, its corpse, what it drops) carries the `foreign` flag (`ItemFlag.Foreign`). The flag survives splitting, dropping and rot, and a creature whose death is still queued when the game is saved keeps the origin of what it holds. A foreign item is in no stock count and adds nothing to wealth. The flag is cleared, and the item counted, when a fortress dwarf picks it up (a container's contents with it) or when the `strip_corpse` job that recovers it completes.

`value(item) = materialValue × type.valueMultiplier × qualityMultiplier × count × ageFactor`, integer marks, where `qualityMultiplier` is 12's tier table (0.5 … 5.0) and 1.0 for non-quality items, and `ageFactor` is 1 for a young item, `AGED_VALUE_PERCENT` / 100 for an aged one and `VINTAGE_VALUE_PERCENT` / 100 for a vintage one (§ Aging in a cellar); the product is truncated once. An enchanted item (25 § Setting stones) adds `stone value × ENCHANT_STONE_VALUE_MULT + vials × ENCHANT_VIAL_VALUE`, from its `enchants` row; a gem stone's and a metal's value is its material's (a cut gem, a bar), and an item stone's is one unit of that item in the material that shares its id (a wyrmscale 80, a hollow ichor 60, a spider venom 20, an ember gland 25). Enchanted ammunition carries it per unit, `round(enchant value / 25)` whole marks a unit times the count, so value is linear in the count and a split or a merge never changes wealth: a set of 25 bolts of embers carries 25 × round(96 / 25) = 100. A masterwork steel breastplate is 4,000; set adamant, 4,000 + 90 × 3 + 12 × 15 = 4,450. A `stuffed` item whose stuffing (`Item.stuffing`, 12 § Operation) is `feather` takes its type's multiplier twice over: a featherbed's bedding and pillow are worth double. Engravings, decorations and encrusting do not exist in version 1, so this is the whole formula.

Fortress wealth is maintained incrementally: `+value` on `ItemCreated` (fortress faction), `−value` on `ItemDestroyed`, `±` on quality change (none in version 1) and on a set stone (`items.setEnchant`), `+` when a hostile's loot is recovered, `−` when a thief escapes, plus building values from 14 (`BuildingCompleted` adds its material value plus a per-type bonus; `BuildingRemoved` subtracts). `WealthChanged` is emitted at the items cadence when the cached value differs from the last emitted by more than `WEALTH_EVENT_STEP`.

### Portable value

What raiders can carry off: an item's value weighted by its value per unit of carry weight, `portable(item) = value × min(1, value / (cap × weight))`, where `weight` is the item's count times the weight of one unit of its type's weight class (`WEIGHT_UNITS_LIGHT`, `WEIGHT_UNITS_MEDIUM`, `WEIGHT_UNITS_HEAVY`; [items.md](../03-content/items.md) `weight`) and `cap` the marks a unit of weight at which an item counts in full (18's `RENOWN_PORTABLE_CAP`). A gold mug (120 marks, light) counts in full; a granite block (3 marks, medium) counts 3 × 3 / 60 = 0.15; a pine log or a granite table, a few hundredths of its value. It is not rounded. Fortress portable wealth (`items.portableWealth(cap)`) sums it over the items wealth counts, less furniture installed as a building (`Installed`), with food and drink (the categories under `food` and `drink`) apart; it is a scan of every item, taken when read, and not kept.

### Placement and pickup

- A count above an item type's stack size creates several stacks at the requested place and returns the first id.
- `spawn.item` places items on a walkable tile; if the tile is `open`, the item falls (movement helper rules) to the first solid-bottomed tile below.
- Items on a tile stack in a list; a tile can hold any number of items (there is no tile capacity outside stockpiles), but the compositor shows the most valuable.
- Pickup and drop are core operations used by 11 (`items.attachToCarrier(itemId, carrierId)`, `items.dropAt(itemId, tile)`, `items.putIn(itemId, containerId)`, `items.takeOut(itemId)`); each updates the spatial index and the "wants hauling" set. An item that leaves the creature carrying it (dropped, put in a container, installed, or attached to another carrier) leaves every slot of that creature's `Equipment` that names it in the same operation (16 § Equipment); attached again to its own carrier, it stays worn.

### Stockpiles

```
Stockpile { filter: { categories: Set<CategoryPath>, materialClasses: Set<MaterialClass> | 'any', materialTags?: Set<MaterialTag>, minQuality, maxQuality, allowRot: boolean },
            containersWanted: { barrel, bag, bin },  priority, linkedSources: EntityId[], acceptsFromAnywhere: boolean,
            cellar?: true, cellarOk?: true, cellarReason?: 'lit' | 'too_warm' | 'too_cold', cellarC?: number }
```

- `accepts(stockpile, item)`: the item's category is under a selected node, its material class is allowed or its material carries a tag in `materialTags`, its quality is in range, it is not forbidden, and (if `linkedSources` is non-empty) the item currently sits in one of those stockpiles. `LinkStockpile` accepts only another stockpile zone as source; a building or any other zone type rejects with `not_found`.
- Slot search for an item: if the item's type wants a container class, find an unreserved container of that class in the stockpile with room, else an empty tile if a container is wanted and available to be hauled in (a `haul_to_stockpile` job for an empty container is created first), else the item lies loose as an item of no container class does (T-676: a Food stockpile that wants no barrels takes the wagon's meals and turnips loose, as they lay in the wagon); if the type wants no container, find an empty tile, or a loose stack of the same type, material and quality with room to join. Three exceptions refuse instead of lying loose: drink, which is drunk only from a barrel (10); goods inside an item container (a barrel's or a bag's units, § The "wants hauling" set), which leave it only for another container; and a hospital, which keeps its supplies in its chests. Goods already lying loose on a stockpile that accepts them stay there when it later gets containers. Empty tiles are filled in `(y, x)` order for a tidy look.
- Each items tick requests one nearest free empty container per class per stockpile while wants exceed those present, including incoming containers. A wanted empty container already on its stockpile counts as stored.
- `SetStockpileContainers` accepts each barrel, bag or bin count only as an integer from 0 through the stockpile’s tile count. Reject the whole request with `out_of_range` before writing any count if one is outside that range.
- Container filling: containers in stockpiles are themselves items; `containersWanted` produces haul jobs for empty containers from wherever they are (usually the carpenter's output).
- A haul into a container is worked on the tile the container lay on when the haul chose it, and holds only while the container still lies there, on the ground of the haul's stockpile, with no other job reserving it. Each items tick, a haul into a container that no longer does is cancelled with `target_invalid`, claimed or not: the container was picked up or moved (to another tile of the same stockpile too), its tile left the stockpile, it was destroyed, or a workshop or its own haul reserved it. Its slot is released, a carried item is dropped where its hauler stands, and the item finds a slot again: in the same container at its new tile when that is still the best slot, so the haul follows a container moved within its stockpile, and elsewhere otherwise. A haul into a container filled from beside it (a built chest) and a haul being delivered are not judged so. Before filling a container on delivery, check again that it is unreserved and in the destination stockpile. If another job reserved it or moved it away since the last items tick, leave the item on the delivery tile, release the slot reservation, and let ordinary hauling find another home. A workshop's reserved input container cannot be filled by stockpile haulers.
- A stockpile tile no dwarf can stand on offers no slot: solid or open terrain (a sapling grown into a tree, 07; a wall built there; a floor dug away), or a built building that blocks walkers (a chest, a statue). It is no empty tile and no stack to join, and does not count as space for `StockpileFull`; a dump job goes to its zone's first tile a dwarf can stand on. When the terrain or a building changes on a tile (`TilesChanged`, `BuildingCompleted`) and the tile is no longer one a dwarf can stand on, every haul or dump job whose work tile it is, claimed or not, is cancelled with `target_invalid`, wherever the tile lies: a stockpile or dump tile, the tile a container lay on when the haul chose it and that has since left the stockpile, a tile an item is set aside to (T-864): its slot is released, a carried item is dropped where its hauler stands, and the item finds another home. A haul into a container filled from beside it (a built chest) stands beside its tile and is not affected (T-536).
- Slot reservations: when a haul job is claimed, the destination slot is reserved for the job (`slotReservations: Map<slotKey, jobId>`), released on completion or cancellation.
- A stockpile at capacity emits `StockpileFull { id }` once until it has space again; when it gains space, `noHome` items return to the wants set. A haul that leaves a loose stack on a stockpile with room for more of its kind (it made the stack on an empty tile or joined one, and the stack is below its type's `stack`) returns the `noHome` items of the stack's type, material and quality to the wants set, and no others (T-682): an item judged to have no room while the stockpile's last empty tiles were reserved joins the stack the first delivery made, though the stockpile never had a free tile again. Items waiting for a wanted or incoming container stay in the wants set without a job. Such an item is looked at again only when a stockpile (its place, filter or wanted containers), a zone, a building or a container standing on a stockpile changes, or when a container on a stockpile has room for it after what the slot reservations promise, or when a hospital accepts it (its supply limit is not reached) and a hospital chest has room for it; until then the answer is the one it had. Stale slot reservations are dropped each items tick.
- A filter's material tags (T-665) take a material whatever its class: the only tag a filter may name is `flux` (`STOCKPILE_MATERIAL_TAGS`; another, or a value that is not a list, rejects with `bad_category`), so a stockpile of `stone/raw` with no class and the tag `flux` takes the smelter's flux stone (limestone, marble, dolomite, chalk, 12 § Recipes) and no other rock, where the class `stone` would draw the whole mine's stone. A class beside the tag adds its own materials. Absent or empty: no tag; a preset sets none.
- Stockpile priority is the haul job priority for items going to it (default `HAUL_PRIORITY`, food stockpiles `HAUL_PRIORITY_FOOD`; both from 11). A new stockpile has an empty filter and accepts nothing. Its priority is the default until the player sets one, and the default follows the filter: `HAUL_PRIORITY_FOOD` while the filter selects only food nodes. A priority the player has set stays when the filter changes (`ItemsState.explicitPriority`).
- The presets select category nodes: Food `food`; Drink `drink`; Seeds `seed`; Stone `stone/raw`, `stone/block`, `stone/soil`, `stone/fossil`; Ore and bars `ore`, `bar`; Wood `wood`; Furniture `furniture`; Weapons and armor `weapon`, `ammo`, `armor`; Cloth and leather `textile`, `clothing`; Crafts and gems `craft`, `stone/gem_rough`, `stone/gem_cut`; Farm goods `farm`; Refuse `refuse/skeleton`, `refuse/rotten`, `refuse/part` and Corpses `refuse/corpse` (both allow rot); Powder `powder`; Everything every top-level node but `powder` (rot allowed). Powder is in no other preset, so every stockpile takes none until the player chooses it, by the Powder preset or the tree (03 § Blasting, the hazards). The quality range applies only to types that bear a quality.
- Destroying an item or removing its destination stockpile cancels the affected haul jobs with `target_invalid`.
- Removing a stockpile zone leaves its items where they are; they become "wants hauling" again if another stockpile accepts them.
- **A stockpile clears what does not belong on it** (T-677). An item lying loose on an ordinary stockpile (not a hospital) whose filter does not take it (`belongs`: the filter, a container's goods for a container that holds some, an empty container it wants; linked sources and supply limits aside) is not stored there, so it wants hauling: to a stockpile that accepts it with a slot, as any item. When none has a slot (no stockpile accepts it, or all that do are full), it gets a `haul_to_stockpile` job (`HAUL_PRIORITY`, `data.aside` naming the stockpile it clears) to the nearest tile out of the way instead of joining `noHome`: ring by ring on its level within `ASIDE_RADIUS` of it, a floor with no designation, in no zone, with no building and no item, that a fortress walker may enter and reaches from the item's tile (its connectivity label), and that no other such haul is bound for (the tile is reserved as a slot is). There it has no home and stays, until a stockpile that accepts it has room. It is looked at when it comes into the set (the stockpile placed over it, its filter changed, the item dropped there) and on the slow sweep: on each `HourPassed` the items without a home on ordinary stockpiles they do not belong on (no tile was free) are looked at again. A stockpile whose filter selects nothing (a new one, before the player picks what it takes) clears nothing. Not moved: what lies in a building's container (the wagon), a forbidden or reserved item (a meal a dwarf walks to, a corpse a burial job holds), a corpse whose coffin waits (`bury:` job), an item waiting for a wanted container on another stockpile, and goods the stockpile takes (T-676's loose goods). Removing the stockpile cancels its unclaimed clearing hauls.

Eggs reserved in nest boxes do not enter ordinary hauling. The `collect_egg` job releases a collected egg at its worker's tile, after which the normal hauling rules apply.

### The "wants hauling" set

Maintained incrementally, sorted by item id:

- An item enters the set when it is created on the ground, dropped, released from a reservation, its stockpile is removed, or a stockpile's filter changes to include it.
- It leaves when it is picked up for a job, put in an accepting stockpile slot, forbidden, destroyed, or when no stockpile accepts it and it lies on no stockpile it must clear from (§ Stockpiles, T-677) (it is moved to a `noHome` set that is re-examined when any stockpile filter changes, a hospital's desired supplies change (a supply raised from 0 takes goods that had no home), a stockpile is created, or a stockpile gains a slot: a full stockpile gains space, a container is built on a stockpile or hospital tile (a hospital's chest finished), or a hauled container arrives in its stockpile).
- A hospital takes its supplies from the stockpiles (T-676): an item lying loose in an ordinary stockpile is in the set again while a hospital accepts it (its supply limit not reached) and one of its chests has room for it, and then goes only to a hospital. The items in ordinary stockpiles are looked at for this on each `HourPassed` when some hospital has a built chest, and whenever they change.
- Goods inside a container are hauled with it. A container that holds goods goes whole to a free tile of a stockpile that accepts what it holds. When it stands on no stockpile accepting it and no such tile is found (it is in `noHome`), the goods in it that its class counts in units (drink in a barrel, seed in a bag) enter the set themselves, and go by their whole stack, never split, into a container of that class with room for it on a stockpile that accepts them, while the container itself waits: brew left in its barrel at the still reaches a drink stockpile whose every tile holds a wanted barrel. Goods in a container that stands on a stockpile accepting them stay in it.
- The 13 tick creates `haul_to_stockpile` jobs (through 11's sink) for up to `HAUL_JOBS_PER_TICK` items from the set that do not have a job yet, nearest accepting stockpile with a free slot first (by Chebyshev distance to the stockpile's centroid, then by stockpile priority).
- When an item leaves the set because another job picked it up (a tool fetched, food eaten, an input delivered), an unclaimed haul, dump or strip job for it is cancelled (`target_invalid`).

### Containers in play

- Drinks are made *into* a barrel at the still (12's `container` input) and stay in it on a stockpile that accepts them (off one, § The "wants hauling" set); a dwarf drinks one unit from the barrel where it stands (10 finds the barrel, walks to it, takes one unit: the stack count in the barrel decrements; an empty barrel becomes a free container). A barrel that holds anything is not empty, so a brew never takes one that holds food, seed or another drink; when every barrel holds something the still waits for a new one (12 § Operation).
- Seeds go into bags; bags into stockpiles.
- A `pot` (`items.md` § Containers: capacity is per type) is a container of class `barrel` with capacity 10, of `earthenware`. Stockpile container wants (`SetStockpileContainers`) count it as a barrel: a stockpile that wants 3 barrels takes pots too, nearest first. A brew or anything else that wants an empty barrel takes an empty pot as well, and makes as much as the pot holds (12 § Operation): a pot holds 10 units of drink, half the drink and twice the hauling.
- **A pot breaks.** When a creature that carries a container of a `fragile` material (a pot, or a clay jug: a `bucket` of `earthenware`) is struck by an attack that hits (16's `AttackResolved` with `outcome: 'hit'`, melee or ranged), the container is destroyed (`ItemDestroyed { reason: 'broken' }`) and its contents lie where it was, except drink, which is destroyed with it (the same reason). No draw: every hit breaks it. A pot standing in a stockpile, or anywhere else on the ground, does not break. A job carrying the pot loses it as it loses any destroyed item.
- A `basket` (`items.md` § Containers) is a container of class `bin` with capacity 15, of `reed`, woven at the craftsdwarf's workshop: a bin for a fortress with no wood, which holds half as much. Stockpile container wants (`SetStockpileContainers`) count it as a bin, as they count a pot as a barrel. A basket burns as wood does (its material `reed` is burnable, 05 § Fire).
- Bins hold up to `BIN_CAPACITY` items of any bin-wanting category; a bin in a stockpile that accepts crafts and cloth may hold both.
- Barrels, bags and buckets count units; bins and chests count items. An item container never goes inside another item container. The wagon’s building container can hold item containers; everything held in it resolves to its centre and is found and unloaded as on the ground. A container is hauled with its contents. A destroyed container leaves its contents on its tile (a built chest's on its furniture's tile); a container that leaves the map with its holder, as a thief's escaped loot (18), takes its contents with it, and they are destroyed with the container's reason. Whatever leaves the map takes everything inside it (T-579): a creature that leaves (a raider, 18; a caravan's members, 20) takes the containers it carries or owns with their contents, loot or not, and its own load (a pack animal's `Container`, 20), all as `left_map`, apart from the escaped loot in its hands, which goes as `stolen` with what it holds; no item is ever left inside a container that is gone. A pack animal that dies drops its load on its death tile, as a destroyed container does, and the goods are no longer the merchants' (they lose `merchant` and `atDepot`): unowned foreign stock that the caravan leaves behind and the fortress may pick up.
- Items in containers are visible in the stocks panel and are found by `findItem`; taking one out is part of the fetch step (11).
- A hospital's built chest is a container on a tile nobody stands on. What lies in it is on the chest's tile; the chest's own linked item stays `installed`. A hauler fills it, and a worker takes from it, standing on a walkable tile beside it: the haul job's work tile is `adjacent` to the chest, and the connectivity check of `findItem` accepts an item in a container on an unwalkable tile when a tile beside it has the searcher's label.

### Buildings that want items

A building row may have `wants` (`buildings-and-furniture.md`): item matches with counts (a bed: 1 `bedding` and 1 `pillow`). A built building with wants is a slot for those items, as a hospital's chest is for its supplies (14 § Building wants).

- At the items tick, before the stockpile hauls and within `HAUL_JOBS_PER_TICK`, each built building with wants (14's `buildings.withWants()`, ascending), for each want not met by the items it holds and those on their way, gets a `haul_to_stockpile` job (labor `hauling`, priority `HAUL_PRIORITY`, keyed by the item as any haul is) for the nearest available item that answers it (§ Searching, from the building's tile, or, for an impassable building, from the first walkable tile beside its origin, then beside each other tile of its footprint in order: a nitre bed in a room's corner), worked from a tile beside the building; the job's `data.holder` names the building. An item that has a haul job already is passed over. A want is looked at only while an item of its types is available, and what is on its way is read from the haul jobs only then.
- On delivery the item is *held* by the building (`Building.held`, 14): flagged `installed`, off every search and count of available stock, still in the totals and in wealth. If the building is gone, not built, or has meanwhile been given as many as it wants, the item stays where it was brought and finds another home.
- A held item leaves the building only when the player takes it out (`ReleaseHeld { buildingId }`, which releases every held item to the building's tile) or when the building is taken apart or removed (its held items drop on its tile, unflagged). Later rows that consume what they hold say so.
- A want counts units, not items (a candle stand's 5 candles: a stack is brought whole, so the last may take it over), and wants may share one count (a drying rack's: up to `RACK_CAPACITY` units over all its drying rows, a stack brought whole, so the last may take it over), and may name the material it takes (a rack's peat load is of `peat`): 14's `buildings.holderWants(id)` gives them as item types, counts and materials.
- No new job type: the haul is `haul_to_stockpile`. Save: `Building.held` (14); the wants are content.

### Forbid, dump, melt, claim

`Item.flags`: `forbidden` (ignored by all jobs and searches), `dump` (wants hauling to a `dump` zone; on arrival the flag clears), `melt` (a smelter may consume it), `reserved` (held by a job, or by a dwarf walking to eat or drink it; released when the holder dies or abandons the errand), `owned` (belongs to a dwarf: worn clothing, an assigned bed's owner's chest contents), `installed` (linked to a built piece of furniture, 14: off the map and out of every search, haul and available count, but still in the totals and in wealth; deconstruction clears it and returns the item to the building's tile).

On `CreatureDied`, release every item still reserved under the removed creature's id, including a legacy personal reservation with no current activity plan. Use the ordinary release API and emit `ItemReleased { itemId, jobId: creatureId }` once per actual release. Preserve another holder's reservation. A reservation already released by the activity's death cancellation emits no second release.

Ownership ends with its owner: on `CreatureDied` of any creature, every item with its `ownerId` loses the owner and the `owned` flag through `items.setOwner(id, 0)`, including worn clothing, claimed gear and chest contents. Worn items and any extra carried equipment, including spare weapons and ammunition outside worn slots, stay with the corpse, unowned, except a dwarf's kit, which drops beside it (below). A creature of a summoned species (its row has `flags.summoned`; 25 § Summons) leaves no corpse: it carries nothing, and nothing is created. Nor does a death marked `noCorpse`, whose emitter leaves its remains itself: 08's slaughter makes the corpse at the butcher's workshop, and 18's restless dead collapse to a bone pile, dropping what they wore and carried. Create that live corpse and transfer the carried items through the item API while handling `CreatureDied`, before presentation listeners observe the removal; do not leave `carriedBy` pointing to a destroyed creature until the next items cadence. The corpse, item indices, availability and pending creation events are included in a save taken at that boundary. Older saved pending-death records retain their normal scheduled materialization.

Commands set flags on items, on all items in a rectangle including their container contents, or on all items of a type in the stocks panel. Items dropped by dead dwarves and hostiles are not forbidden by default (unlike the inspiration). A dead worker's held tool and carried item, when they are not in its `Equipment`, drop at the recorded death tile, with no owner or reservation and with the forbidden flag clear; a dwarf falls out of its kit: everything it carried that is not clothing (weapon, shield, armor, quiver, ammunition) drops on its corpse's tile as the corpse is created, unowned, and is fortress stock again for the squad's next look (16), so the recruit who takes a fallen soldier's place is armed with its spear without a hauler or a coffin (T-541). Other items *worn by a corpse* (a dwarf's clothing, all a non-dwarf wears) stay with the corpse until the corpse is buried, rots, or is butchered (every non-dwarf corpse with worn items can be looted by a `strip_corpse` hauling job that moves the equipment to the ground). Dumped items stay in the dump zone; a dump-marked item uses the first tile of the nearest dump zone by centroid, and has no home without a dump zone.

When a corpse is buried, its worn clothing (the `clothing/*` items from `Equipment.clothing`) is destroyed with it as `ItemDestroyed { reason: 'buried' }`, leaving the stock counts and wealth. Its weapon, shield, armor and quiver drop unowned on the coffin's tile. Destroying any corpse through `items.destroy` applies the same disposition at its resolved tile, with clothing using the corpse's destruction reason. A corpse with no resolved tile has left the map with its holder (a thief escaped with it): everything it still wears is destroyed with it, with the corpse's destruction reason. Only items still carried by that corpse are disposed of; a missing item or one already moved to another holder is untouched. Rot drops all worn items at the corpse's tile when it becomes a skeleton.

### Rot

Types with `rotDays > 0` (raw meat, raw fish, raw plants, meals, eggs, cheese, milk, corpses, hides) have a rot timer. Rot advances in a bucket queue keyed by expiry tick (only the head bucket is inspected each 13 tick).

| Stage | At | Effect |
|---|---|---|
| fresh | 0 | normal |
| stale | 50% of `rotDays` | meals and raw food give a smaller meal thought (15 reads the stage) |
| rotting | 100% | inedible; the item is refuse; indoors it emits miasma |
| gone | 150% | destroyed; a corpse becomes a `skeleton` item (bones for animals, a dwarven skeleton for dwarves, still burial-eligible) |

Rot speed: full speed on the ground and in a workshop; `ROT_CONTAINER_PERCENT` when the item is inside a container that is inside a stockpile; `0` for raw plants and seeds in bags (they are dry goods: `rotDays` 0 for seeds anyway); double speed on a tile with temperature above `ROT_HOT_C`; halved below `ROT_COLD_C`; stopped below `FREEZE_C` (a frozen larder is a legitimate design). The stage fractions and the speed factors are *unmeasured*.

An item of material class `ice` (a `stone_block` of `ice`, cut by `harvest_ice`, 03 § Ice harvesting) melts: it rots on the rot queue with `ICE_MELT_DAYS` in place of its type's `rotDays`, with every speed factor above (stopped below `FREEZE_C`, so it keeps outdoors in winter and in an ice larder), and at 100% it is destroyed (`ItemDestroyed { reason: 'melted' }`) with no stale or rotting stage and no miasma. Ice blocks are cut in winter and used in winter. The rot speeds are read again at each season's change and on `IceMelted` (05: a larder's ice walls gone).

A held item (flagged `installed`) does not rot: a raw item on a drying rack keeps while it dries (14 § The drying rack). Its rot is sampled again when it is released.

Miasma: each 13 tick, every rotting item on a tile that is not `outdoor` emits miasma to its tile and the 8 neighbors: `miasmaTiles: Map<TileIndex, expiresTick>` with `MIASMA_DURATION`. Dwarves entering a miasma tile get the `miasma` thought (10 checks `items.isMiasma(i)` on entering, like mist). Refuse stockpiles outdoors are the answer; so are burial and butchering promptly.

The reader tells how long a perishable item keeps: `items.rotOutlook(id)` is its stage and the ticks until it reaches the rotting stage (100%) and until it is gone (150%; for ice, both are its melting), counted from the rot it has gathered at the speed it rots at now, the speed last sampled. Each is 0 once reached and null while the item does not rot where it lies (frozen, held on a rack, raw plants in a bag); the outlook is null for an item with no rot timer (`rotDays` 0, an aged cheese). Reading it changes nothing. The stocks panel, Look and the alert before food rots (24) read it.

### Curing

`cured_meat`, `cured_fish` and `salted_hide` have `rotDays` 0: they never rot. A cured item is worth twice its raw form (its type's `mult` 2). Meat and fish are cured at the smokehouse, at the kitchen with salt, or on a drying rack (12 § Smoke, salt and the smokehouse; 14 § The drying rack); a hide is salted on a rack. `tan_hide` takes a `salted_hide` as it takes a `raw_hide`. An item of a cured or salted form names itself so: "cured boar meat", "cured trout", "salted boar hide".

### Aging in a cellar

- A stockpile zone has the setting `cellar` (`SetStockpileCellar { zoneId, on }`; a hospital has none, and the command refuses it with `not_found`; `on` that is not a boolean is `bad_setting`). A stockpile is a *working cellar* when the setting is on, every tile is dark (no `lit` flag, and in no comfort light: 14's `buildings.comfortLightAt`: the built hearth's square, a built lamp's 3×3, a burning candle stand's or a lantern's 3×3) and every tile's temperature (05's `temperatureAt`) is from `CELLAR_MIN_C` to `CELLAR_MAX_C`. The judgement is cached on the record: `cellarOk`, or the first reason it fails, in this order: `lit`, `too_warm` with the warmest tile's temperature in `cellarC`, `too_cold` with the coldest's. It is made on each `DayPassed`, and at once when the setting is turned on, so the inspector and the hint know before the next day; turning it off clears the judgement. No rng.
- On each `DayPassed`, after the judgement, every item in a working cellar that can age gains one cellar day (`Item.cellarDays`), in ascending id order: the items lying on its tiles and the contents of the containers there. What can age: a stack of `drink` in a container of class `barrel` of a `wood` material, and `cheese` (in a container or not). When its cellar days reach `DAYS_PER_YEAR` for a barrel whose material carries the tag `fine_cask` (oak) or for cheese, or twice that for any other wood, it gains one stage (`Item.age`: absent young, 1 aged, 2 vintage), its cellar days return to 0 and the system emits `ItemAged { id, stage }` (no announcement). A drink in a pot, a metal barrel or no barrel never ages, and vintage is the last stage. A cellar that stops working (a warm week, a lamp, a candle stand lit beside it) only pauses: the days stay with the item, and with it when it leaves the cellar.
- The stage is part of the value (§ Value: wealth is re-accounted on the change of stage). An aged or vintage cheese leaves the rot queue and rots no more. The name says the stage before the material: "a barrel of aged bellwine", "a wheel of vintage cheese" (24). Stacks merge only at the same stage, and a merged stack keeps the fewer cellar days of the two; a split part keeps both.
- Wealth from a cellar is food and drink, which renown counts at a tenth (18 § Renown): a cellar of vintage draws little more attention than a larder, but a thief still takes the most valuable thing it can reach.

### The compost heap

- Zone type `compost` (a compost heap, 14): 13 gives it a `Stockpile` record with a fixed filter, `refuse/rotten` and `farm/dung` with rot allowed, no wanted containers and priority `HAUL_PRIORITY`. Its tiles are slots for those items, filled by hauling as a stockpile's are, one item to a tile: an item goes onto an empty tile whatever container its type wants (dung needs no bag on a heap), and joins no stack. The stockpile commands (`SetStockpileFilter`, `SetStockpileContainers`, `SetStockpilePriority`, `LinkStockpile`, `SetStockpileCellar`) refuse a heap with `not_found`, and it is no link source. Straw is not composted: it is a stuffing and a pallet's material.
- Each `HourPassed`, every item lying on a heap tile (not in a container, not carried) of category `refuse/rotten` or `farm/dung` that has no count yet gets one: `Item.compostAt`, the tick it turns, `COMPOST_DAYS_ROTTEN` days on for rotten food and `COMPOST_DAYS_DUNG` for dung. An item whose tick has come is destroyed (`ItemDestroyed { reason: 'composted' }`) and as many `compost` (of material `compost`) as it had units take its place on the same tile, in ascending id order. An item picked up or put in a container loses its count, and so does an item on a tile the heap no longer covers; it starts again on a heap. No rng.
- Rotten food on a heap does not rot further: its rot stops there (speed 0), so it is not destroyed at its "gone" stage while it waits. It is still rotting, so indoors it emits miasma as a refuse pile does: put the heap outside. Compost is a fertilizer (07 § Fertilizer): a heap turns the fortress's spoiled food and its pastures' dung into a bigger harvest.

### Corpses

A corpse is an item of type `refuse/corpse` with `Corpse { species, diedTick, wornItems[] }`, created on `CreatureDied` at the death tile with the creature's size as its weight (heavier than most things: hauling a troll corpse is slow). Its worn and carried items are those the creature still holds when the corpse is made: an item the death event lists that another creature has taken up since, or that a container holds, stays where it is (a soldier's kit falls from arms it lost and another soldier claims it in the same tick, 16 § Equipment). A species with `remains` ([creatures.md](../03-content/creatures.md) § Remains) leaves them on its corpse: each is spawned at the death tile in the material that shares its id, flagged `foreign`, and joins `wornItems`, so `strip_corpse` recovers it as it recovers gear (25 § Rare materials). No rng. Every corpse is made in `skull_bone` (a species' `<species>_meat` material when one exists), a stand-in that no screen names: a corpse is named after its `Corpse.species`, or a dwarf's after its `dwarfName` (24 § Inspection). Dwarf corpses keep species and dwarf name on the `Corpse` component; they want hauling to a coffin (14 burial job) before a refuse stockpile. Sapient hostile corpses can be dumped or hauled to refuse; they cannot be butchered.

### Stock counts and the stocks panel

`counts: Map<typeIndex, { total, byMaterialClass, byQuality, available (not forbidden, not reserved, not owned, not carried, not installed, not taken to the trade depot; a cage that holds a creature is not available) }>` maintained incrementally. On load, rebuild every stock dimension once from the restored item records, excluding merchant goods and unrecovered foreign items as usual; preserve the saved dirty-type queue. This heals stale counts in older saves and leaves valid counts unchanged. `StocksChanged { types[] }` is emitted batched each 13 tick for types whose counts changed. The stocks panel groups by category with expanders, shows counts and total value, and allows forbid, dump and melt on a type or a selected item.

### Searching

- `items.findItem(filter, fromTile, movementClass, { reservable: true })`: expanding-radius search through the spatial index over items with `Position` (including containers, whose contents are matched), skipping forbidden, reserved and owned items, checking connectivity between `fromTile` and the item's tile (and that dwarves may enter the tile: an item loose on a forbidden tile is not found, since the connectivity labels do not know the traffic setting); returns the nearest match or `0`. Bounded by `FIND_RADIUS_MAX`; beyond that, falls back to all matching items in ascending id order, stockpile items first and then the rest, with the same eligibility and connectivity checks. This works for a filter that names no type as well as one or several types. Carried items remain outside every search. An optional `allowedTile(tile)` search option rejects candidate locations, including the resolved tile of container contents, in both the radius and stock-index searches without changing their order; noncritical need searches use it to avoid remembered threats.
- `items.findItems(filter, count, fromTile, movementClass)` for job inputs. The connectivity check reads the labels, which do not see the forbidden set: 11's input search passes an `allowedTile` that refuses an item a worker reaches only through forbidden tiles (11 § Assignment step 4).
- `items.countAvailable(filter)`: the units of matching items that are available as § Stock counts defines it (not forbidden, reserved, owned, carried or installed, not taken to the trade depot, no merchant's or unrecovered foreign item, no cage that holds a creature), under every filter: a filter of one type reads `counts`, any other filter counts the items by the same rule. Goods at the depot belong to the trade until `RemoveFromDepot` (20), so no build list, order, workshop or need counts them. It counts an item wherever it lies, within reach of a worker or not; a producer that must know the items can be fetched searches for them (`findItems`, 12 § Operation 2).

Filters: `{ type | types (any of several types) | category | tag, materialClass | materialId, minQuality, edible, drinkable, emptyContainer(class), unoccupied, noEnchant }`. `noEnchant` matches only an item with no enchantment: 12 sets it on a transform recipe's input 0. `unoccupied` matches an item with no occupant, which is how a search asks for an empty cage; every search that takes a cage as material (the `rearm_trap` input, the build inputs of a building) sets it, and an occupied cage is never counted by `countAvailable`.

### Items and hazards

- `MagmaContact` (04): items with `meltsAt ≤ MAGMA_C` are destroyed with `ItemMelted` (05 decides; this system destroys).
- Burning tiles (05): burnable items destroyed after `ITEM_BURN_TICKS`.
- Items in deep water are fine (nothing floats or sinks in version 1), except powder.
- **Powder** (03 § Blasting, the hazards): each items tick, while any item tagged `powder` exists, every such stack, lying, in a container or carried, is looked at in id order. One that fire or heat reaches goes off: it is destroyed (`ignited`) and a keg blasts as a `cube` of its kegs centred on its tile, a bag of powder as a `face` blast on its tile (a misfire's small blast), `cause` `fire`, through `terrain.blast`, whose chain takes the kegs in its cube. One that water reaches instead spoils: it is destroyed (`wet`) and as many units of the item tagged `wet_powder` (a keg, `KEG_WET_POWDER` a keg) take its place, in its container or on its tile (a carried one's carrier's), with `PowderSpoiled { tile, itemType, count }`. A fortress with no powder looks at nothing.
- **Blasting oil** (03 § Blasting, blasting oil): an item tagged `oil` is looked at with the powder. Fire and heat set it off as a keg of `OIL_KEGS` kegs a cask; water never spoils it. On `DamageDealt` with an amount (its `defenderId`), `Fell`, `CreatureStunned` or `CreatureUnconscious` (their `id`), every cask that creature carries, in its hands, in its own `Container` (a pack animal's load) or in a container it holds, is destroyed (`jolted`) and blasts as a `cube` of their kegs on the creature's tile, `cause` `jolt`, `byId` the carrier, through `terrain.blast`. A merchant's cask (`Merchant`, not yet bought) is passed over by both rules. A fortress with no oil looks at nothing. A burst rune carries no tag here: nothing happens to it.
- A collapsing construction (03) drops items to the tile below.

## State

- `Item` (with `cellarDays`, `age` and `compostAt`, each omitted when 0), `Container`, `Corpse` components; `itemsAtTile` via the spatial index; `wantsHauling`, `noHome`; `slotReservations`; `rotQueue`; `miasmaTiles`; `counts`; `wealthCached`; `Stockpile` components (with `cellar`, `cellarOk`, `cellarReason` and `cellarC`, each omitted when off or absent) and `stockpileTiles: Map<TileIndex, stockpileId>`.
- `dirtyTypes`, `fullStockpiles` and `buildingWealth`; queued `pendingDeaths` retain foreign origin.
- Rng stream (ammunition breakage, not used here; reserved).

## Interfaces

### Reader

- `items.get(id)` (the `Item` record), `items.value(id)`, `items.rotStage(id)`, `items.isMiasma(i)`
- `items.rotOutlook(id)` — a perishable item's stage and the ticks it has left to the rotting stage and to gone, at its present speed (§ Rot); null for an item that never rots
- `items.at(i)` (ids on a tile), `items.inContainer(id)`, `items.containerOf(id)`
- `items.findItem`, `items.findItems`, `items.countAvailable`, `items.count(typeId)`
- `items.stockpileAt(i)`, `items.stockpileAccepts(stockpileId, itemId)`, `items.freeSlots(stockpileId)`
- `items.wealth()`, `items.wantsHaulingCount()`
- `items.portableWealth(cap)` — `{ goods, food }`: the items wealth counts, less furniture installed as a building, each at its portable value with `cap` marks a unit of weight (§ Portable value), food and drink apart; a scan of every item, read once a day by 18's renown
- `items.haulState(id)` — where an item stands with hauling (T-681): `job` (a haul or dump job holds it), `container` (in the wants set, waiting for a wanted container), `wants` (in the set, its job to come), `no_stockpile` (in `noHome`: no stockpile accepts it), `full` (in `noHome`: the stockpiles that accept it have no room), `none` (it wants no hauling). Presentation only: the wagon's panel and the hover line read it (24 § Building panel)
- `items.def(typeId)`, `items.categoryOf(typeId)`
- `items.tileOf(id)` — the tile an item is on, directly or through its container or carrier; −1 when nowhere
- `items.countOf(typeId)` (the same as `items.count`), `items.available(typeId)` (units not forbidden, reserved or owned), `items.stock(typeId)` (total, available, and the count by quality), `items.stockedTypes()` (the types with a non-zero count), `items.countMatching(filter)` (units of matching items whatever their flags)
- `items.room(containerId)` — room left in a container (units for barrels and bags, items for bins and chests); `items.containerRecord(id)` — the `Container` record (a copy)
- `items.stockpile(id)` — the `Stockpile` record of a stockpile zone (a copy); `items.findSlot(stockpileId, itemId)` — the slot the item would go to, the wanted container to haul in first, or null when the stockpile refuses the item or is full
- `items.itemCategory(id)` — the category path an item files under (a drink by its material's group)
- `items.unburiedDead(tick)` — some dwarf's remains have lain unburied longer than 15's `UNBURIED_DAYS`
- `items.carriedItems(carrierId)` — the items a creature carries directly, in entity-table order (held ammunition is read from it)
- `items.bestUnattendedItems(from?, radius?)` — the highest-valued unattended, unforbidden item of each tile, by descending value and then entity slot. With `from` and `radius`, only the tiles of the same-z Chebyshev square are visited. Thief and loot goals read it; a caller that excludes some items itself (a party's own loot) searches in full when an excluded item could be hiding a tile's next best

### Item API (mutation, called by 11, 12, 10, 14, 16, 20)

`attachToCarrier`, `dropAt`, `putIn`, `takeOut`, `split(itemId, count)`, `merge(a, b)` (`b` is gone: `ItemMerged { id: b, into: a, count }`), `consume(itemId, count)`, `destroy(itemId, reason)`, `setFlag(itemId, flag, on)`, `setOwner(itemId, dwarfId)`, `setEnchant(itemId, { id, tier })` (12's setting of a stone; value and wealth are re-accounted), `setStuffing(itemId, material)` (12's record of a `stuffed` item's stuffing; value and wealth are re-accounted), `setOccupant(itemId, creatureId)` (the creature a cage holds, 0 when released), `reserve(itemId, holderId)`, `release(itemId)` (the caller emits `ItemReleased` when releasing a held reservation).

### Commands

`ForbidItem { itemId | tiles | typeId, on }`, `ClaimItem` (the same with `on: false`), `DumpItem { … }`, `MeltItem { … }`, `SetStockpileFilter { zoneId, filter }`, `SetStockpileContainers { zoneId, wants }`, `SetStockpilePriority`, `LinkStockpile { zoneId, sourceZoneId, on }`, `SetStockpileCellar { zoneId, on }` (§ Aging in a cellar). (`SetHospitalSupplies` is 17's command; its value is stored as a filter here.)

`SetStockpileFilter`, `SetStockpileContainers`, `SetStockpilePriority` and `LinkStockpile` ensure a missing record first for an existing stockpile or hospital zone, using exactly the defaults of the deferred zone event. The later event preserves that record and its settings. A stockpile begins with an empty filter; a hospital begins with its hospital filter. Both have no wanted containers or source links and the initial haul priority specified in Stockpiles. `LinkStockpile` also ensures its source, which must be another stockpile zone. Paused commands retain their ordinary queued event dispatch and the same save format.

### Events consumed

`CreatureDied` (release the creature's item ownership; drop a pack animal's load, § Containers in play; create corpse), `DayPassed` (judge the cellars and age what lies in the working ones), `HourPassed` (the compost heaps), `ZoneChanged` (stockpiles, hospitals and compost heaps), `MagmaContact`, `ItemMelted`, `FireStarted`/`FireSpread` (burn timers), `TilesChanged` (items on tiles that became open fall; hauls and dumps whose work tile nobody can stand on any more are cancelled, § Stockpiles), `BuildingCompleted`/`BuildingRemoved` (wealth; a building that blocks walkers on a haul's work tile cancels the haul, § Stockpiles), `ThiefEscaped` (wealth), `AttackResolved` (a pot or a clay jug its defender carries breaks, § Containers in play), `TemperatureTick` (rot speed sampling for the head bucket), `SeasonChanged` and `IceMelted` (every rot speed read again), `DamageDealt`, `Fell`, `CreatureStunned` and `CreatureUnconscious` (a jolt sets off the blasting oil its creature carries, § Items and hazards), `FireHit` (a fire hit sets off the powder its creature carries, 03 § Blasting, the hazards).

### Events emitted

`ItemCreated { id, itemType, material, count }`, `ItemDestroyed { id, itemType, reason, crafterId }` (type and material are content ids), `ItemMerged { id, into, count }` when `items.merge` ends stack `id` in stack `into` (`count` units joined; no `ItemDestroyed`, T-684), `ItemRotStage { id, stage }`, `ItemRotted { id }`, `PowderSpoiled { tile, itemType, count }`, `ItemAged { id, stage }`, `ItemDestroyed { reason: 'composted' }` for an item turned on a compost heap, `MiasmaSpread { tiles[] }`, `StocksChanged { types[] }`, `StockpileFull { id }`, `WealthChanged { wealth }`, `CorpseCreated { itemId, creatureId }`, and `ItemReleased { itemId, jobId }` when creature-removal cleanup releases a personal reservation.

### Registrations

Job producer `items` (`haul_to_stockpile`, `haul_to_dump`, `strip_corpse`); panel `stocks`; inspector sections `item` (type, material, quality, count, value, rot, maker, owner, flags, the reserving job, container, contents; Look's item view, 24 § Inspection) and `zone › stockpile` (filter, containers, usage, priority, links, cellar); overlay `stockpile usage` (tiles colored by fullness); announcements: `StockpileFull` note (once per stockpile per season), `MiasmaSpread` alert (once per area per day, naming the rotting thing and its place: "Miasma spreads from 20 rotten turnip in Stockpile #2 (Food).", 24 § Announcements and the log; a standing alert, one line per place while it comes day after day).

## Player-facing behavior

- Zones menu › Stockpile: drag, then a filter editor with the category tree (checkboxes with tri-state for partial subtrees), material classes and the flux stone tag, quality range, container counts, priority, source links. Presets: Food, Drink, Seeds, Stone, Ore and bars, Wood, Furniture, Weapons and armor, Cloth and leather, Crafts and gems, Farm goods, Refuse, Corpses, Powder, Everything. A stockpile that takes blasting powder, kegs or blasting oil and has a tile a fire reaches (03 § Blasting, the hazards: within `POWDER_FIRE_RADIUS`, through air) says so in the alert colour under its preset: "Powder is stored within 2 tiles of a fire."; the hint `hint_powder_fire` says it once.
  - The preset is a dropdown opened with its button or `[p]`; arrows choose, `Enter` applies, and accelerator letters jump to matching names (`Shift` for a panel letter the inspector does not bind). In the tree, `↑↓` selects, `→` expands, `←` collapses or selects the parent, and `Space` toggles the selected subtree. Clicking a name expands it; clicking its checkbox toggles it.
  - `q` focuses the wanted barrel count; `↑↓` or `Tab` moves through barrels, bags, bins, priority, minimum quality and maximum quality. `←→` or `+/-` changes the selected value, as do the mouse minus and plus buttons. Counts are non-negative, priority is 1–9 and quality is 0–5 with minimum no greater than maximum. A refused adjustment says why in the status row and changes nothing.
  - `g` returns to the category tree. `v` opens the material-class checklist; arrows select and `Space` toggles, as does a click. The Any row switches between all classes and none. `Esc` returns without another change. All these actions are buttons or fields as well as keys, and are listed in Help. Truncated values have full-text tooltips.
  - `[c]` turns the cellar setting on or off, as does a click on its line; the line says whether the cellar works and why not: "Cellar: working", "Cellar: too warm (16 °C)", "Cellar: lit" (24 § Panels).
  - A full-stockpile announcement names its ordinal and category preset, or Custom, and focuses the stockpile: "Stockpile #2 (Wood) is full."
- Stocks panel: category tree with counts and values, soil loads (`stone/soil`) shown as a top-level `soil` row so the stone row counts only stone; stocked category leaves expand to type rows, and a type to its stacks, those that read alike (material, quality, rot stage, marks) as one row with their units that opens to them (`ui-screens/panels.md` § Stocks). An aged stack names its stage and its years in the cellar: "aged bellwine ×20 (aged, 1 year in the cellar)". A perishable stack says its rot stage and the days it has left ("turnip ×20 · stale, rots in 4 days"), and a row that holds perishable stacks counts the units that rot within `ROT_ALERT_DAYS` (24 § Panels). The tree counts every unit that is not a merchant's; under it a line says how many of the selected row are available now and why the rest are not ("Usable 4 of 21: 11 at the depot, 3 forbidden, 1 carried, 2 reserved", 24 § Panels). Forbid, dump and melt act on the selected scope. With mixed materials in a type, melt addresses only its metal stacks.
- Before food rots: an alert when the food that will rot within `ROT_ALERT_DAYS` would feed the fortress for a day, naming the largest such stack and its place (24 § Announcements and the log).
- Item inspection: every field.
- Glyphs: `%` food and corpses (corpses in dark red), `☼` drink barrels... the full glyph table is in `03-content/glyphs-and-colors.md`; the rule is one glyph per category node at depth 2.
- Zones menu › Compost heap (`[k]`): drag a rectangle; the heap has no settings. Its inspector counts the items on it waiting to turn ("Turning: 4 items").
- Hints: "Stockpiles need barrels for drink and bags for seeds", "Refuse rots: keep the refuse pile outside", and `hint_cellar` while a stockpile with the cellar setting on is not a working cellar.

## Tuning constants

| Name | Value | Meaning |
|---|---|---|
| `BIN_CAPACITY` | 30 | Items per bin (*unmeasured*) |
| `BARREL_CAPACITY` | 20 | Units of drink or food per barrel (*unmeasured*) |
| `BAG_CAPACITY` | 25 | Seeds or units of powder (*unmeasured*) |
| `CHEST_CAPACITY` | 20 | *unmeasured* |
| `HAUL_JOBS_PER_TICK` | 20 | New haul jobs created per items tick (*unmeasured*) |
| `ASIDE_RADIUS` | 12 | Tiles from an item on a stockpile that does not take it within which a tile out of the way is looked for (*unmeasured*) |
| `ROT_CONTAINER_PERCENT` | 25 | Rot speed inside a container in a stockpile (*unmeasured*) |
| `ROT_HOT_C` / `ROT_COLD_C` | 30 / 5 | *unmeasured* |
| `ICE_MELT_DAYS` | 7 | Days an item of `ice` takes to melt at full speed, on the rot queue (*unmeasured*) |
| `MIASMA_DURATION` | 300 | Ticks (*unmeasured*) |
| `FIND_RADIUS_MAX` | 48 | Tiles (*unmeasured*) |
| `WEALTH_EVENT_STEP` | 250 | Marks (*unmeasured*) |
| `CORPSE_ROT_DAYS` | 14 | Default; species may override (*unmeasured*) |
| `ENCHANT_STONE_VALUE_MULT` | 3 | An enchanted item's value adds its stone's value times this (*unmeasured*) |
| `ENCHANT_VIAL_VALUE` | 15 | An enchanted item's value adds this per rune vial of its setting (*unmeasured*) |
| `CELLAR_MIN_C` / `CELLAR_MAX_C` | 2 / 14 | °C: a working cellar's tiles all lie in this range (*unmeasured*) |
| `AGED_VALUE_PERCENT` | 150 | An aged item's value, percent of its young value (*unmeasured*) |
| `VINTAGE_VALUE_PERCENT` | 250 | A vintage item's value, percent of its young value (*unmeasured*) |
| `COMPOST_DAYS_ROTTEN` / `COMPOST_DAYS_DUNG` | 14 / 7 | Days rotten food or dung lies on a compost heap before it turns to compost (*unmeasured*) |
| `WEIGHT_UNITS_LIGHT` / `WEIGHT_UNITS_MEDIUM` / `WEIGHT_UNITS_HEAVY` | 1 / 3 / 10 | The carry weight of one unit of a type of each weight class, for portable value (§ Portable value); set with 18's `RENOWN_PORTABLE_CAP`, which is measured |

Rot days per type, stack sizes and value multipliers are content.

## Extension points

- Item decorations and encrusting: a `decorations[]` on `Item` and a term in `value`.
- Wear on clothing: `wear` exists on the record; a daily increment and a `tattered` threshold with a thought.
- Quantum stockpiles through dumping into a pit are allowed by the fall rule; a rule capping items per tile would go in `dropAt`.
- Minecarts and carts: a container class with movement; out of scope.
