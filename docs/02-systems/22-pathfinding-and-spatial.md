# 22 Pathfinding & Spatial

**Owner:** `core/pathfinding.ts`, `core/open-set.ts`, `core/region-guide.ts`, `core/connectivity.ts`, `core/spatial.ts`, `core/movement.ts` · **Depends on:** [`../01-architecture/data-model.md`](../01-architecture/data-model.md), [04-fluids.md](04-fluids.md), [14-buildings-and-rooms.md](14-buildings-and-rooms.md), [`../01-architecture/performance-budget.md`](../01-architecture/performance-budget.md)

## Purpose

Answer "can this creature get there, and how" quickly and deterministically for hundreds of creatures on a 3D grid, keep track of where entities are, and move them along their paths.

## Concepts

- **Movement class**: `walker`, `small`, `large`, `aquatic`, `amphibious`, `flier`. A creature has exactly one from its species. A `flier` moves through open air (§ Flight).
- **Passable**: whether a tile can be entered by a class, given kinds, buildings, fluids and flags.
- **Cost**: the fixed-point price of entering a tile (1000 = one normal step).
- **Edge**: an allowed move between two tiles: eight horizontal directions, and vertical moves through stairs and ramps.
- **Connectivity label**: an integer per tile per class such that two tiles share a label if and only if a path exists between them.
- **Request**: a path query with an urgency; answered within the per-tick budget.
- **Spatial index**: per-chunk sorted lists of entity ids.

## Rules

### Passability

`passable(i, class, mover?)`, where `mover` is the optional options bag `{ faction?, magmaSafe?, size?, opensDoors?, tame?, openSky? }` (the species' `magmaSafe` flag, `Creature.sizeClass`, the `O` flag, a `Tame` component, and for a great beast that nobody has struck `openSky`, 18 § Great beasts: only tiles with `outdoor` are passable to it); every field defaults to the value that blocks nothing extra, so `passable(i, class)` is the plain terrain answer that the connectivity labels use. `cost` takes the same bag. The `burning` and forbidden-set checks come before any class-specific answer, so an aquatic creature does not enter a burning or forbidden tile.

- Kind: `floor`, `ramp`, `stairs_*`, `sapling`, `shrub` are enterable by all land classes; `fortification` by `small` only; `open` is never chosen by pathfinding (falling is a consequence, not a move); `wall`, `tree`, `boulder` never.
- Buildings (14): `blocksMovementAt(i, class, faction, mover)`: constructed walls (already `wall` kind); a `door` blocks `large`, and the wild and hostiles without `opensDoors` (they may break it, 18), tame movers when its mode is `no_pets`, and everyone when `locked`; `hatch` never blocks horizontal movement; raised `drawbridge` and closed `floodgate` block all; buildings with the `impassable` tag (statue, cage, occupied coffin) block all.
- Fluids (04): water level ≥ `FLUID_DEEP_LEVEL` blocks `walker`, `small`, `large` (except creatures with `size ≥ WADE_LARGE_SIZE`, which are blocked only at level 7); magma at any level blocks all classes except species with `magmaSafe`; `aquatic` may enter only water ≥ `FLUID_DEEP_LEVEL`; `amphibious` may enter any water. This is asked of the tile a creature would step onto, never of the one it stands on: whoever the water rises round is not moved by it, stands on a tile nobody may enter, and may step off it. A dwarf walks out (10 § Behavior selection); one with no way out drowns (17).
- Flags: `burning` blocks all; `restricted` is allowed at high cost for dwarves; the terrain's forbidden set blocks dwarves; `web` is allowed at high cost.
- Fuse zones (03 § Blasting, `terrain.fuseZoneAt`): a tile of a packed charge's zone blocks every fortress mover but one standing in that same zone, which the mover options carry (`zone`, the key of the zone the mover stands in, set by the movement helper while any zone is closed), so a creature inside walks through it and out while none walks in. A path asked by a mover inside a zone is neither taken from nor put in the path cache; the zone's chunks are marked path-dirty when it closes and when it opens. The connectivity labels do not see zones, as they do not see the forbidden set.
- Faction: a `fortress` creature never paths through a tile occupied by a hostile (dynamic obstacles are handled by the movement helper, not the planner).
- `flier` (§ Flight): every tile a land class may enter, and `open` besides; never `wall`, `tree`, `boulder` or `fortification`; deep water and magma block it as they block a walker (it does not land in them); buildings, `burning`, `web` and the forbidden set as for any class (a door blocks it as it blocks every `wild` mover).

### Costs

| Condition | Cost multiplier |
|---|---|
| Normal step | 1000 |
| Diagonal step | 1414 |
| Vertical step (stairs or ramp) | 1000 |
| Water 1–`FLUID_WADE_LEVEL` | ×2 |
| Snow cover | ×`SNOW_MOVE_COST_PERCENT` (06) |
| `restricted` (dwarves) | ×5 |
| `web` | ×3, and entering entangles for `WEB_TICKS`; a fortress mover's path adds `WEB_STEP_COST` |
| Door tile | +200 (opening delay) |
| Trap tile (own traps, dwarves) | +0 |
| Tile in a hostile shooter's line of fire (19 `underFire`; a fortress mover's path of any urgency but `combat`) | +`FIRE_LINE_STEP_COST` |
| Tile in reach of a beast that a cavern is kept out of for (18 `keptBeastGround`; the same movers) | +`FIRE_LINE_STEP_COST`, once with the line above |
| Tile within `NOISE_RADIUS` (08) of a sleeping beast, on its level, that somebody lets lie (10 § Behavior selection, *Let it lie*; the same movers) | the same, once with the lines above |

A `flier`'s steps are the aerial table: every step it takes costs the plain step (1000, 1414 diagonal), whatever lies under it (no water, snow, door or `restricted` cost), but `web` (×3); a climb up into the open tile above costs a step plus `FLIGHT_CLIMB_EXTRA`, a drop to the tile below a step.

The costs of water, snow, `restricted`, `web` and a door are *unmeasured*; the step costs are distances. The line of fire's cost is the path's only, as `WEB_STEP_COST` is: it is added to the A* step into such a tile and never slows the walk (the movement helper's `cost` leaves it out). While any tile is under fire, a fortress mover's path that pays it is neither taken from nor put in the path cache, so a route found with no fire in mind is not served under it, nor one found under it after. The same holds of the beasts' ground, but that a way round a beast may be the whole length of a cavern: a search that reaches its limit while it pays for that ground begins again without paying, straight past the beast, and the request keeps that through a save (`pastBeasts`).

### Edges

- Horizontal: to the eight neighbors on the same level if passable. A diagonal is allowed only if neither orthogonally adjacent tile is `wall`, `tree`, `boulder` or `fortification`, or holds a building that blocks the mover on its own tile (§ Passability, `blocksMovementAt`): no cutting corners through solids. A locked door, a raised drawbridge, a closed floodgate and an `impassable` building or workshop tile (a statue, a cage, a cabinet, a forge's corner) block everyone, so a walker never steps diagonally between two of them, or between one and a wall: an airlock, a second line, a gate or a drowning chamber whose corner beside its door, bridge or floodgate is dug still holds. An unlocked door counts only for the movers it stops (14 § Doors and hatches: `wild`, `large`, hostiles without `opensDoors`, tame animals at a `no_pets` door); the connectivity labels, which ask with no mover, see every building that blocks with no mover (a locked door and, for `large`, every door). A lowered bridge and an open floodgate are floor to a diagonal.
- Stairs: from `stairs_up` or `stairs_updown` at `z` to the tile above if it is `stairs_down` or `stairs_updown`; from `stairs_down` or `stairs_updown` to the tile below if it is `stairs_up` or `stairs_updown`. Both tiles must be passable for the class; `large` creatures cannot use stairs.
- Ramps: from a `ramp` at `R = (x, y, z)`: for each cardinal direction `d`, if the tile `(x + dx, y + dy, z)` is `wall`, `tree`, `boulder` or `fortification` (the ramp leans on it) and `U = (x + dx, y + dy, z + 1)` is passable, there is an edge `R ↔ U`. The tile directly above the ramp must be `open` for the ramp to function (03 guarantees it at creation; if a floor is built there the ramp becomes a dead end). Ramps are the only vertical route for `large` creatures.
- Hatches: a `locked` hatch removes the stairs edge through its tile, and the ramp edges through a hatch on the open tile above a ramp.
- Flight (`flier` only): up from any tile it may stand in to the tile above when that is `open` and passable for it; down from an `open` tile to the tile below when that is passable for it. A locked hatch on either tile removes the edge. Stairs and ramps serve a flier too. So a flier goes up through open air and comes down onto any floor under the sky or under an open shaft, but never through a floor (the roof of the level below), a wall or a closed door.

### A*

- Open set: a binary heap keyed by `g + h`; `h = max(|dx|, |dy|) × 1000 + |dz| × Z_HEURISTIC_COST`. Closed set and `g` values in reusable typed arrays indexed by tile (generation-stamped to avoid clearing).
- Deterministic tie-breaking by tile index.
- Node limit per request `PATH_NODE_LIMIT`; on reaching it the search begins again as a far walk (§ Far walks), and when that finds no way either the request fails with `too_far`. A request for `nearest` has no second search: at its first limit the closed node with the smallest `h` is returned as the destination.
- Per tick budget `PATH_NODES_PER_TICK` across all requests. Requests are served from a priority queue by `urgency` (`flee` 0, `combat` 1, `job` 2, `need` 2, `wander` 3, `caravan` 3) then by request id. A request not finished within the budget is resumed next tick (its open set is kept; at most `PATH_CONCURRENT` requests are in progress).
- Before searching: if `label(from) ≠ label(to)` the request fails immediately with `unreachable`. A `flier` has no labels (§ Flight): its search starts at once and stops at `FLIGHT_NODE_LIMIT` nodes, a small search, so a flier never asks for a long way round.

- **No way out** (T-1939). A search that looks over all the ground its mover can come to and finds no way keeps that ground, for its class and mover, while nothing changes where anybody may go in the chunks of that ground and of the tiles beside it (a tile's kind, a door, a flood, a fire, a forbidden tile). Asked from any tile of that ground for a target off it, such a mover's request fails at once: every step but a flier's leads both ways, so a search from there would look over the same tiles. It is charged the nodes the search took, and where the tick has too few left the search runs as ever: every answer comes in the same tick with this or without. Not saved. A beast before a door that it cannot open asks every other tick, and each search went over some 5,000 tiles.

### Far walks

A search that has opened `PATH_NODE_LIMIT` tiles has not lost its way; the guess `h` has. It knows how far off the place is and nothing of where the stairs are, so it opens the whole hall and the caverns under it before the one stair that leads on (T-1806: from a hearth at z32 to a tunnel's end at z4 is 140 steps, and took more than 8000 tiles). The labels know better: they are joined up out of **regions** (a region is one component of a chunk, § Connectivity labels), and the portals say which lies beside which.

When a request meets its limit, the labels join its two ends and this mover can stand on its target (a door shut to it is a tile the labels call open: that request fails `too_far` at its first limit), it begins once more from its first tile, with another guess: the way over the regions (`region-guide.ts`). From the target outward the regions are opened in order of cost, each entered at the portal that costs least, and a region's cost is that of the straight lines from portal to portal. The guess at a tile is its straight line to where the way leaves its region, and that region's cost. The steps and their costs are those of any search, with the mover's own doors, forbidden tiles, traffic and fire. This second search opens `FAR_NODE_LIMIT` tiles at most; one that finds nothing (the way is shut to this mover by what the labels do not see) fails `too_far`. In a hall of Year 9 it opens some 750 tiles (1,324 the most) for places the first needs 8,000 to 13,000 for, and its way costs at most 2.9 percent more than the shortest.

- It is one request, within the same `PATH_NODES_PER_TICK`: a far walk costs its tick no more than two others do. Everybody with labels has it, dwarves, raiders and beasts alike; a flier has none.
- A walk that needs no second search is the walk it always was, tile for tile. A far way goes into the path cache as any other.
- The guide opens only the regions it is asked for (some 90 of 900), is kept for the next walk to the same place until the labels change (`FAR_GUIDES_KEPT` of them), and is not saved: what it says depends on the labels and the target alone, so a loaded game's says the same.
- **Not again at once.** A mover whose walk failed `too_far` is told so without a search when it asks for that same tile within `FAR_RETRY_TICKS` (§ Movement helper; a flier is not). The tile beside it is searched for: whoever finds no way onto a tile may ask for the ground before it. A soldier asks for the way to his post at every tick, and a dozen of them used to spend the whole budget of every tick on it.

### Connectivity labels

Two-level scheme per movement class (`walker`, `small`, `large`, `aquatic`; `amphibious` uses `walker` labels unioned with `aquatic` at query time):

1. **Chunk components**: within each chunk (16 × 16 × 1), a flood fill over passable tiles using horizontal edges only yields local components. Stored as `localLabel: Uint16Array` per tile and a per-chunk component count.
2. **Portals**: every edge that leaves a chunk (to its four horizontal neighbors, and through stairs and ramps to the chunks above and below), kept as the tile pair that forms the crossing, so a stored portal never goes stale when the neighbouring chunk is rebuilt. Each chunk resolves its portals to its sorted, distinct component links `(localA, chunkB, localB)`.
3. **Global labels**: a union–find over all chunk components joined by the links of every chunk. Components are numbered in chunk order and then by local label; the smaller root wins a union, so the sets and the labels do not depend on the order of the unions. `label(tile)` is one more than the smallest component number in the set of its component; `0` is an impassable tile.

Incremental update: `TilesChanged` and `BuildingStateChanged` mark chunks `dirtyPath`; 04 marks the chunk of a fluid write itself, during its own step, and only when the write moves the tile into another passability band for the labels (empty or water below `FLUID_DEEP_LEVEL`; water from `FLUID_DEEP_LEVEL` up; magma). At the end of the tick (after step 3 of the tick, in a core phase), every dirty chunk is rebuilt whole. Every fact an edge depends on (both tiles, the corner tiles of a diagonal, the tiles a stair or ramp reads) lies within one tile of the edge's source tile, so a change inside a chunk can alter only the edges that leave a tile within one tile of it: in each of the dirty chunk's 26 neighbours only those edges are recomputed, and the links of the dirty chunks and their neighbours are resolved again. A class's union–find (a few thousand links; well under 1 ms) then runs only when a dirty chunk's component count or a link changed. Portals, links and labels equal those of a full rebuild, so a loaded game's full relabel gives a running game's labels, and labels are exact at the start of every tick.

Doors: an unlocked door is passable for connectivity purposes for classes that can use doors; locking a door dirties its chunk, and a door's lock changes only together with that dirtying (14 § Doors), so the search and the labels agree on it from the relabel of that tick. The diagonals past the door's tile are among the edges recomputed (a corner tile lies within one tile of the diagonal's source), so a lock splits the labels a dug corner beside it joined, and an unlock joins them again. Bridges, floodgates and impassable buildings likewise: raising, closing, building or removing one dirties its chunk, and the diagonals past it are recomputed with it. Fluids: a rising river dirties the chunks where its water crosses a passability band; connectivity follows.

`reachable(from, to, class)`: label equality. `nearestReachable(from, target, class, limit)`: BFS from `target` over passable tiles and built doors until one with `label == label(from)` is found, bounded by `limit` tiles. A door the mover cannot pass (locked, or shut to its class) is a way in, not a wall: the search goes through it and never returns it, so a goal behind a fortress's locked gate finds the tile before the gate.

*Parts*. The labels do not see forbidden tiles and join the two sides of one. `partsBeside(closed, class, mover)` tells the sides apart: a search over the chunk components and portals of the labels, and tile by tile only in the chunks that hold a closed tile, from every side of the closed tiles. It stops as soon as the sides have all met, and then nothing is cut; otherwise each part of a cut label has a number, as a walk over every tile would give. It is asked only where there are forbidden tiles, once per relabel (11 § The job record); nothing of it is saved. In a hall of 27 forbidden tiles it takes 1 ms when nothing is cut and 3 ms when something is.

*A way round*. Whether shutting a tile could cut the ground in two is told by a look round it alone (`core/way-round.ts`): without the tile, all the tiles a walker steps to from it still join each other on tiles at most `WAY_ROUND_TILES` from it in x and y (of several tiles, from the box they fill), on any level. Then nothing anywhere is cut; else the way round is long, or there is none. A diagonal past a shut tile is refused, and a door, hatch, bridge or floodgate that stands shut counts as open, since it will open again. 07 asks it before a sapling becomes a tree, 04 of a whole ford before it becomes a wall of ice, and the build tool before it searches the map (24 § Input model). Of 177 saplings that grew up in five long halls, 11 had no way round, and every one of them had cut ground in two (most of it in the caverns).

### Path cache

Frequently repeated routes (workshop ↔ stockpile, bed ↔ dining hall) are cached: key `(fromChunk, toTile, class, mover)`, where `mover` is the requester's faction and the flags that passability and cost read (`magmaSafe`, `opensDoors`, `tame`, `openSky`, and for `large` whether it wades), so a route is served only to a mover that may take each of its steps at the cost its finder paid: a dwarf's route through an unlocked door is never handed to a trollkin the door stops, nor a beast's route through a forbidden tile to a dwarf. A saved route whose key names no mover is dropped on load. The value is the path and the set of chunks it crosses, with the chunks of the corner tiles of each of its diagonal steps (where four chunks meet, a corner may lie in a chunk the path does not enter). A cached path is valid until any of its chunks is dirtied. Cache size `PATH_CACHE_SIZE`, LRU. A cache hit joins the cached path at its tile nearest the requester (horizontal Chebyshev distance plus the levels between; the later tile of equals), among the tiles of its leading run in the requester's chunk (from its start up to where it first leaves that chunk): a short A* from the requester's tile to that tile, then the rest of the path. A requester standing on that run takes the path from its own tile. Joined at the path's first tile, a requester ahead of it walked back to it and forward again over the same tiles: under a goblin ambush the fleeing dwarves, asking again at each threat scan, were sent back towards the raiders until the gate locked on 25 of them (T-574). The cache is an option of the pathfinder: the game runs with it on, because it is saved with 22's state and a loaded game must answer as the uninterrupted one would; a pathfinder constructed without the option has no cache.

### Movement helper

```
moveAlongPath(id, ctx):
  m = Motion(id); if no path: return idle
  m.progress += (m.speed × 1000 / cost(nextTile)) × 100 / crowdPercentAt(nextTile, 1)   // Fixed math; speed in tiles per tick × 1000
                 × (100 − slow + haste) / 100      // 25 § Effects; only when some creature has a Spellbound
  if m.progress ≥ 1000 and id is unconscious (17): return moving, m as it was      // it lies where it is
  while m.progress ≥ 1000 and path remains:
    next = path[m.stepIndex + 1]
    if not passable(next, class), or the step is a diagonal past a corner that blocks the mover (§ Edges),
       or a locked hatch lies between the two levels of the step (14 § Doors and hatches):
        m.repathCount += 1; clear the path; return blocked
    Position(id) = next; m.stepIndex += 1; m.progress −= 1000
    spatial.move(id, prev, next); record (id, prev, next) in the tick's EntitiesMoved batch
    if kind(next) == open: fall(id) → Fell { levels }; return fell
  if m.stepIndex == last: clear path; return arrived
  return moving
```

The corner check catches a path found before a door beside its diagonal was locked: the walker stops on the tile before the corner instead of stepping past the lock. The hatch check does the same for a lid locked after the path was found: a raider on its way in when the alert locks the hatch stands on it, and does not walk down through it. `blocked` leaves the goal to the brain that asked for the path: the helper is not told the goal, so it issues no request itself, and the brain re-requests or gives up at `REPATH_LIMIT`. Creatures never block each other: any number may share a tile, a door's included, a dwarf and a hostile too, because a hostile that meets a mover stops it by engaging it in combat (16), not by holding its tile. Falling: from an `open` tile, drop to the first solid-bottomed tile below (or into fluid: a creature landing in deep water is submerged; in magma, burned) and emit `Fell { id, levels }` for 17.

**The unconscious** (T-1605). Whoever lies unconscious (17) takes no step, whichever brain sent it: the one rule for all who walk, asked only where a step is due. It keeps its path, and goes on along it when it wakes, unless its brain has thought better of it. What is not a walk still moves it: `teleport` (a carried patient, a cage, a bridge's push) and `fall`.

**A target that moves** (T-1503). `walkTo(id, target, urgency)` asks for a path and follows it. Called with a target one step (on its level, or one level up or down) from the target it had, it is behind a quarry that walks: a hostile's victim, a pet's dwarf, a raider's captain. The mover then goes on along the path it has, toward where the quarry was, while the new path is found, and changes over to the new one at the tile it stands on. It keeps `progress`, the part of a step it has taken, unless the new path turns it round (its next tile is neither the old next tile nor beside it): then it begins that step afresh. One path is asked for at a time; when the quarry has stepped again before it is found, it is taken and the next is asked for. If the old path ends or is blocked first, the mover waits for the new one. A quarry that steps back to where the path in hand leads leaves the asked-for path waiting: it serves the quarry's next step, and a save keeps it. So a mover behind a walking quarry goes at its own speed, whatever that is. Any other target, further from the last, is a new walk: the path and the part-step are dropped, and the mover stands until its new path is found. A new walk to a place that this mover found too far within `FAR_RETRY_TICKS` is `unreachable` at once (§ Far walks).

### Crowding

A tile's **crowd** is the number of standing creatures on it, the mover or actor included, hostile and friendly alike. A creature lying down does not count: one that is unconscious (17), one asleep (10 § Sleeping: lying where it sleeps, on its bed or floor tile with no path to walk; one on its way to bed stands), or a pet curled in the heap by the hearth with no path to walk (08 § Tame behavior, T-482). A `bodiless` creature (creatures.md § Column key) holds no tile: it does not count, and a building, a crop or a summon is placed on its tile as on an empty one. Items do not count.

`crowdPercent(crowd) = 100 + min(CROWD_MAX_PERCENT, max(0, crowd − CROWD_FREE) × CROWD_STEP_PERCENT)`

A crowded tile makes everything on it take `crowdPercent` of its time. `movement.crowdPercentAt(tile, joining = 0)` answers for a tile, from the spatial index; `joining` is 1 for a mover not on it yet. This one rule governs:

- a step onto a tile, by the crowd of the tile stepped onto (§ Movement helper);
- job work, treatment included, by the crowd of the worker's tile on each work tick (11 § Job steps);
- eating and drinking, by the crowd of the eater's tile when it starts (10 § Eating and drinking);
- an attack's cooldown, by the crowd of the attacker's tile when it attacks (16 § Attack cooldown, which also says how many may strike from one tile).

Crowding never moves a creature off a tile: creatures that keep apart do so because their brain sends them to different tiles (18 § Party AI, Loiter, where a loitering party spreads `CROWD_FREE` to a tile).

Speed: `Motion.speed` is recomputed by the owning brain when its inputs change: species base × attributes (10) × wound modifier (17) × carry modifier (10) × armor modifier (16).

### Spatial index

- Per chunk: a sorted `EntityId[]` of entities with a `Position` in it. `spatial.move` updates two chunks. `spatial.inRadius(i, r, filter)` visits the chunks intersecting the box and filters by Chebyshev distance and a predicate (kind, faction, component presence); `spatial.at(i)` lists entities on a tile; `spatial.nearest(i, predicate, maxRadius)` expands rings of chunks.
- Every `Position` names a tile of the map. The index lists an entity only while its tile is on the map (a move to a tile off it drops the entity from every list), so a query answers only entities on the map; a move within one chunk keeps the entity in its chunk's list and its kind's list.
- `EntitiesMoved { moves: [id, from, to][] }` is emitted once per tick by the core after all brains have run (consumed by 03 discovery, 18 spotting, 19 traps, 04 submersion checks).

### Flight

The `flier` class is the open air's (08 § Fliers: cave bats, blood bats, the crag eagle). Its passability and edges are above; what is particular to it:

- **No labels.** The connectivity labels are not kept for `flier` (one more class's worth of labels over the whole sky would cost more than the few fliers save). `label(i, 'flier')` is 0, which a caller reads as "may come"; `reachable(a, b, 'flier')` is both tiles passable for it; `nearestReachable` searches outward for the nearest passable tile; `chunkHasLabel` is true. The A* search's own limit (`FLIGHT_NODE_LIMIT`) bounds the cost of a way that does not exist.
- **No fall.** The movement helper does not drop a flier standing on an `open` tile. One knocked senseless or killed in the air falls as any creature does (`fall`), and its body lies where the fall ends.
- **What it comes at.** A threat's reach (16 § Threats, `walksTo`) is read for a flier from the ground under it: the walker label of the tile a fall from its tile ends on. So a flier over a walled yard open to the sky comes at the yard, and none comes at a hall under a roof.
- **Sky sight** (§ Line of sight): an archer sees and shoots a flier up to `SKY_SIGHT_LEVELS` above it through open air.

### Line of sight

`lineOfSight(a, b)`: same z, or the sky rule below; Bresenham from `a` to `b`; blocked by `wall`, `tree`, `boulder`, closed doors, raised bridges, closed floodgates, and `fortification` unless the fortification is adjacent to `a` or to `b`. A constructed `wall` whose material is of class `glass` (14 § Constructions, Glass) does not block it: perception, spotting and targeting see through it. Undiscovered tiles do not block (the player's knowledge is not the creatures'). Length cap `LOS_MAX`.

**Corners.** Where the line steps diagonally, it stops when **both** tiles beside the step block by the list above: two walls that touch at a corner leave no gap (T-1789). With one of the two open it passes, though no walker may take that step (§ Edges). The first and the last step count too, so two creatures either side of such a corner do not see each other. A step onto a `fortification` or off it is never stopped so: a slit cut in the corner of a room is there to be shot through.

**At arm's length** (`atArmsLength`). A hand, a tooth or a blade on `a` reaches `b` when they are on one level, at most one step apart, and `lineOfFire(a, b)` holds: a step past a closed corner is out of reach as it is out of sight. 16's blows, the hands of thieves, graves' wanderers and great beasts (18), whoever breaks a door or a building from beside it (18), whoever pushes a ladder off a wall (18), a party that comes to its goal (18: before a closed corner it has not arrived, and walks on round), and a hunting animal that turns to the attack (08) go by it. Work does not: a dwarf's job is done from any tile beside its own (11), and a breaker's at the wall itself from any tile beside that wall.

**Sky rule.** Two tiles up to `SKY_SIGHT_LEVELS` levels apart see each other when the higher one is `open` and every tile over the lower one up to the higher level is `open` (open sky or an open shaft over it): the line is then drawn on the higher level from the tile over the lower one, with the same blockers. So an archer in a yard sees an eagle circling two levels up, and a dwarf under a roof sees nothing above it.

`lineOfFire(a, b)` is `lineOfSight` with glass walls blocking, as every wall blocks: 16 fires only along it. A projectile in flight stops at a glass wall as at any wall. Movement and fluids are unchanged: a glass wall is a wall.

## State

- `localLabel` and `globalLabel` per class; portal lists; dirty chunk set; the request queue and in-progress searches; the path cache; spatial buckets; `Motion` components.
- No rng.

A save holds the pathfinder's state under 22's id: every unreleased request with its path, each in-progress search with its open heap and its touched `g`, parent and closed entries, the queue order, the next request id and the path cache in LRU order, and the movement helper's walks, with the path a walk has asked for ahead of the one it follows, and the places its movers found too far, with the tick until which they do not search again (`tooFar`, absent for none; a search under way as a far walk is marked `far`). A mover that is destroyed leaves none of these, and those an older save has of the dead are dropped as it is loaded. Only the connectivity labels and the spatial buckets are rebuilt on load. A mover in mid-path therefore continues exactly as in the uninterrupted game.

When a command has dirtied connectivity and its normal pass has not run, a save preserves the current local labels, component counts and outgoing portals of the dirty chunks and their 26 neighbours. Load restores this snapshot and its dirty set over the rebuilt map, reconstructs global labels, then restores requests and walks. The pending chunks are refreshed by the normal pass, so a paused save and its load make the same first resumed decisions. Clean and older saves use the ordinary derived-label rebuild.

## Interfaces

### Reader (`readers.pathing`, `readers.spatial`)

- `pathing.reachable(from, to, class)`, `pathing.nearestReachable(from, target, class, limit)`
- `pathing.requestPath(id, from, to, class, urgency, options: { nearest?, avoidHostiles? }, mover?) → requestId`; `pathing.pathResult(requestId)` (`pending | ready(path) | failed(reason)`)
- `pathing.passable(i, class, mover?)`, `pathing.cost(i, class, mover?)`
- `pathing.cornerBlocks(i, class, mover?)` — whether a diagonal step may not cut past the tile (§ Edges); with no mover, the labels' answer
- `pathing.edges(i, class, mover?)` — a fresh list of legal `[to, cost]` steps, horizontal then vertical, using the same mover restrictions as the pathfinder; at most the adjacent stair, ramp and horizontal edges
- `pathing.searchEdges(class, mover?)` — for one breadth-first search, a function giving each tile's legal steps' far tiles, the same as `edges` and in its order, without a copy; it keeps each tile's answers, so it serves one search, or several one after another, only while nothing the graph reads changes (`Map3D.wayWrites`). The searches with a mover and those without keep their answers apart, so that one of each may take turns (T-1395)
- `pathing.partsBeside(closed, class, mover)` — the parts that tiles closed to a mover, which the labels do not see, cut their labels into (§ Connectivity labels, *Parts*): a function giving a tile's part, 0 where its label is whole, or null when none is cut; good until the labels change
- `pathing.chunkReaches(from, chunk, class)` — whether one of the chunk's components carries `from`'s label: when not, no tile of the chunk is reachable from `from`, so a search may pass over the chunk (T-1395)
- `pathing.lineOfSight(a, b)`, `pathing.lineOfFire(a, b)`, `pathing.labelOf(i, class)` (debug)
- `pathing.labelSize(i, class)` — how many tiles carry the tile's label, counted once for the labels as they are: a search from it that may visit as many is never cut short
- `pathing.requestsPending()`, `pathing.requestsServed()` — the requests waiting or in progress, and the requests settled so far (the debug panel)
- `pathing.wayLength(from, to, class)`: about how many steps the way between two tiles is, from the guide of the regions (§ Far walks) and with no search of the tiles; -1 where the labels know none
- `pathing.connectivityRevision()` — a counter that changes whenever the connectivity labels are rebuilt. It is derived and not saved; 10 uses it to recheck the shelter of shut-out civilians only when connectivity has changed
- `spatial.inRadius`, `spatial.inBox`, `spatial.at`, `spatial.nearest`
- `spatial.onLevel(i, r, kind?, levels = 0)` — `inRadius` within `levels` levels of `i` (its own level alone by default), reading those levels' chunks only (T-1436)
- `spatial.inRadiusWhere(i, r, predicate)`, `spatial.inBoxWhere(from, to, predicate)` — the same searches with a caller's predicate in place of an entity kind
- `spatial.someAt(i, predicate)`, `spatial.eachAt(i, fn)` — whether an entity on a tile passes a predicate, and each entity on a tile, without building a list

### Core API

`movement.moveAlongPath(id, ctx)`, `movement.teleport(id, to)` (spawning, caging, bridge pushes), `movement.fall(id)`.

### Events consumed

`TilesChanged`, `BuildingStateChanged` (dirty chunks).

### Events emitted

`EntitiesMoved` (batched), `Fell { id, levels, landedOn }`.

### Registrations

Overlay `connectivity` (debug: label colors); overlay `paths` (debug: current paths of selected creatures); inspector section `tile › path` (passability per class, cost, label).

## Player-facing behavior

None directly. Unreachable jobs are explained in the jobs panel; the connectivity overlay is in the debug menu.

## Tuning constants

| Name | Value | Meaning |
|---|---|---|
| `Z_HEURISTIC_COST` | 1000 | *unmeasured* |
| `PATH_NODE_LIMIT` | 8000 | Tiles a request's first search opens; past it, § Far walks (*unmeasured*) |
| `FAR_NODE_LIMIT` | 8000 | Tiles the second search of a far walk opens; 3,557 was the most any place in five old halls took |
| `FAR_GUIDES_KEPT` | 16 | Guides kept, one for each target of a far walk (derived) |
| `FAR_RETRY_TICKS` | 100 | How long a mover does not search again for a place it found too far: two hours (*unmeasured*) |
| `WAY_ROUND_TILES` | 2 | How far from a tile about to be shut the steps round it must meet (in the saves of those halls 2, 3 and 5 tell the same saplings) |
| `PATH_NODES_PER_TICK` | 24000 | *unmeasured* |
| `PATH_CONCURRENT` | 16 | In-progress searches kept across ticks (*unmeasured*) |
| `PATH_CACHE_SIZE` | 512 | *unmeasured* |
| `CROWD_FREE` | 2 | Creatures a tile holds at no cost (*unmeasured*) |
| `CROWD_STEP_PERCENT` | 25 | Added time for each creature beyond `CROWD_FREE` (*unmeasured*) |
| `CROWD_MAX_PERCENT` | 100 | The most a crowd adds; twice the time (*unmeasured*) |
| `REPATH_LIMIT` | 3 | Attempts before the brain gives up the goal (*unmeasured*) |
| `LOS_MAX` | 30 | *unmeasured* |
| `FLIGHT_CLIMB_EXTRA` | 500 | Added to a flier's step up into the open tile above (§ Costs; *unmeasured*) |
| `FLIGHT_NODE_LIMIT` | 3000 | A flier's search's node limit, in place of `PATH_NODE_LIMIT` (§ Flight; *unmeasured*) |
| `SKY_SIGHT_LEVELS` | 2 | Levels apart two tiles see each other through open air (§ Line of sight, sky rule; *unmeasured*) |
| `WEB_STEP_COST` | 15000 | Added to a fortress mover's step into a web (§ Costs): the steps a dwarf of middling agility takes in the `WEB_TICKS` it would be held (reckoned) |
| `FIRE_LINE_STEP_COST` | 4000 | Added to a fortress mover's step into a tile under fire (§ Costs), about four steps' worth (*unmeasured*) |

## Extension points

- Swimming: `amphibious` already exists; a swimming skill would scale water cost.
- The guide of the regions (§ Far walks) from the first tile of every walk, if profiles show A* dominating: it opens a fifth of the tiles at the middle (424 for 2,172 over 300 places in a hall of Year 9). It gives slightly other ways of the same length, so every running world's hash moves.
- Creature-blocking rules (single occupancy) would change `moveAlongPath` only; the crowd's constants are the softer form of the same thing.
