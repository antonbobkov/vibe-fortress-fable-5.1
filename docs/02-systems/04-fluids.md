# 04 Fluids

**Owner:** `systems/fluids` · **Depends on:** [`../01-architecture/data-model.md`](../01-architecture/data-model.md), [`../01-architecture/constants.md`](../01-architecture/constants.md), [03-terrain-and-mining.md](03-terrain-and-mining.md), [05-materials-and-temperature.md](05-materials-and-temperature.md)

## Purpose

Move water and magma through the map in a way that is cheap at scale and rich enough for rivers, lakes, waterfalls, floods, hand-dug channels, drains, obsidian casting and drowning traps. The same rules run both fluids with different parameters.

## Concepts

- **Level**: 0–`FLUID_MAX_LEVEL` units in a tile. A tile holds one fluid type at a time.
- **Passable for fluid**: a tile fluid can enter: `open`, `floor`, `ramp`, `stairs_*`, `sapling`, `shrub`, `fortification`, and any of these with a building that does not block fluid. Blocking buildings: closed floodgate, raised bridge, closed hatch (for vertical movement only). Walls, trees and boulders are not passable.
- **Active tile**: a tile whose fluid may still move. Only active tiles are simulated. A new game starts with none active; generated fluid stays as generated until disturbed. There is no first-tick activation pass or saved `started` flag. River sinks drain on the first step and start river flow.
- **Settled**: a tile that has not changed for `FLUID_SETTLE_STEPS` steps; removed from the active set until a neighbor changes or its body is woken (§ Step algorithm, waking a body).
- **Source**: a tile that refills to full at every step (river inflow, a river's spring, the Sea of Fire, a volcano pipe). **Sink**: a tile at the map edge that destroys fluid entering it (river outflow).
- **Step**: one run of the fluid rules over the active set. Water steps every `FLUID_TICK_CADENCE_WATER` ticks, magma every `FLUID_TICK_CADENCE_MAGMA`.
- **Body**: a set of full tiles connected through full tiles. Used by the pressure rule and by waking a body.

## Rules

### The four movement rules

For each active tile `T` with level `L > 0`, in the order below, each rule may move fluid at most once per step; a tile that moved by an earlier rule does not try later rules in the same step.

1. **Fall.** Let `B` be the tile below. If `T` is not solid-bottomed and `B` is passable for fluid, contains no fluid of the other type, and `B.level < FLUID_MAX_LEVEL`: move `min(L, FLUID_MAX_LEVEL − B.level)` units from `T` to `B`. (A hatch closed over `T` blocks the fall.)
2. **Spread.** For each of the four cardinal neighbors `N` on the same level, visited in a rotating order that advances by one each step (so no direction is favored over time): if `N` is passable for fluid, contains no fluid of the other type, and `N.level < L − 1`: move one unit from `T` to `N`. If `N.level == L − 1` and `N.level ≥ 1`, and `T` has made fewer than `FLUID_EQUALIZE_BUDGET` such equalizing moves since its level was last written by any other rule (a fall, a spread of two or more, pressure, a refill, a drain, evaporation, steam, freezing, thawing or an outside write), move one unit with probability `SPREAD_EQUALIZE_PERMILLE`. Equalizing never moves water into an empty tile, so a level-1 film is at rest, except at the edge of a shaft: into an empty `open` neighbour from which it would fall on at once (rule 1 could move it), its one unit goes; and because only real flow renews the budget, a closed body with uneven levels stops swapping units within a bounded number of steps and settles. Stop after `T` has given away `SPREAD_MAX_PER_STEP` units.
3. **Pressure.** Only if `L == FLUID_MAX_LEVEL` and neither rule above moved anything: let `A` be the tile above `T`. If `A` is not solid-bottomed and is passable for fluid, contains no fluid of the other type, `A.level < FLUID_MAX_LEVEL`, and there exists a tile `H` in `T`'s body with `H.z > A.z`, then move one unit from `H` to `A`. Otherwise, let `S` be the first cardinal neighbour of `T` on the same level, in rule 2's rotating order, that is passable for fluid, contains no fluid of the other type and has `S.level < FLUID_MAX_LEVEL`; if there is one and a tile `H` in `T`'s body has `H.z > T.z`, move one unit from `H` to `S`. `H` is found by a breadth-first search over full same-type tiles starting from `T`, stopping at the first tile with `z` above the target's (`A.z` for the lift, `T.z` for the sideways push), bounded by `PRESSURE_SEARCH_LIMIT` tiles and by the per-step `PRESSURE_BUDGET_TILES` budget shared across all tiles; if the budget runs out, the tile is retried next step. Vertical neighbours in the body join only through the upper tile's open bottom, the same test as fall and lift. Sources count as `H` at their own z and never lose units.

   The sideways push is what carries a column's pressure through a level passage. Spread alone hands a neighbour one below a unit only by equalizing, on a budget, so a 1-wide tunnel fed by a full column would settle on a falling profile and stop short of a long tunnel's end (fed by a full column, a 40-tile tunnel falls to level 1 by its 30th tile and is dry beyond its 39th); with the push, every tile of the tunnel joined to the column becomes full and part of the column's body, so the tunnel fills to its end, and an open column rising from it fills to one level below the highest water of the body, however the water reached it. A body with no tile above `T`'s level (a pond, a lake, a river at its own level) never pushes, so still water spreads by rule 2 alone. A head more than `PRESSURE_SEARCH_LIMIT` full tiles away is not found: pressure carries through at most that many tiles of passage.
4. **Evaporate.** Water only. If `L == 1`, `T` is not a source, and no cardinal or vertical neighbor contains water: with probability `WATER_EVAPORATE_PERMILLE` the unit vanishes. If an isolated level-1 water tile fails its evaporation draw, retry next step without counting an idle step, so it stays active until it evaporates. Magma at level 1 stays.

Units are conserved by rules 1–3. Sources create units; sinks and evaporation destroy them.

### Step algorithm

```
step(type):
  for each chunk with activeFluidCount > 0, in chunk index order:
    tiles = chunk.activeTiles (sorted ascending; iteration direction alternates per step)
    for T in tiles:
      if frozen(T) or level(T) == 0: deactivate(T); continue
      if fluidType(T) != type: continue   // keep active for its own type's step
      moved = fall(T) || spread(T) || pressure(T) || evaporate(T)
      if moved: touch(T) and touch(each tile that received or gave units) else if neither pressure nor evaporation requires retry: idle(T)
  for S in drained sources of this type, ascending: if not frozen and level(S) < FLUID_MAX_LEVEL: set level to max, touch(S)
  for K in sinks: if level(K) > 0: set level 0
  emit FluidsChanged { chunks touched }
```

`touch(i)`: activate the tile if it holds unfrozen fluid, reset its idle counter, and activate only its six neighbours that hold unfrozen fluid. Newly activated tiles start idle count at zero. Track sources below full as they drain, and refill only that sorted set; this has the same result as checking every source. `idle(i)`: increment the idle counter; at `FLUID_SETTLE_STEPS` mark settled and remove from the active set. A `TilesChanged` event from 03 wakes only by its `opened` tiles (T-1761): a tile whose new kind a fluid can enter and whose old kind it could not, one whose solid bottom is gone, one that closed on the fluid it held, a tile 03 wrote water into, and the footprint of a floodgate, bridge or hatch taken down. A mark for digging or felling, a traffic mark, moss, mud, a smoothed wall, another material, a sapling or a floor laid over a drop is no change for a fluid and wakes nothing. For each opened tile, and each tile of a floodgate, bridge or hatch that changes state (no other building stops a fluid), the tile itself, its four sides and the tile over it are activated if they hold unfrozen fluid, and the bodies the tile joins are woken; the fluid under it is left to that waking, since it can only rise through it. So magma that stands on a cavern's floor, as the pools of older maps do, lies still beside a tree marked for felling, and runs out when the tree is felled. Activation is idempotent. So does the water 03 lets into a drowned vault's chamber when it opens: 03 writes the water and puts the tiles in its `TilesChanged` batch (03 § Sealed vaults).

**Waking a body.** A settled full tile does not run rule 3, so a change that joins its body to a higher one wakes it: a floodgate opened, a bridge lowered, a wall or floor dug, or a tile filled. The `opened` tiles of a `TilesChanged` and the footprint a building state change names are searched from when the event is handled, and the tiles a move of rules 1 to 3 filled to `FLUID_MAX_LEVEL` during a step are searched from at the end of that step (a source's refill is not a move). From each such tile that fluid of the type can enter, a breadth-first search runs over the full tiles of the type joined to it, with rule 3's joining (a vertical neighbour only through the upper tile's open bottom), passing through the tile itself whatever its level, at most `PRESSURE_SEARCH_LIMIT` tiles from each start. Searches of one event, or of one step, that meet are one body. A settled tile of the body is activated when rule 3 could move it: a cardinal neighbour on its level can take fluid and the body holds a full tile above its level, or only the tile above it can take fluid and the body holds a full tile above that one. Every other tile stays asleep, so a still body with nothing above its own level is not woken, and a gate shut (which opens no way) only touches. So a floodgate opened between a brook's full feed and a full, settled cistern lifts the water under the well's open column, however long the cistern has stood still.

Iteration direction alternates between ascending and descending tile index per step, which removes the bias a single direction would give to flow along +x/+y.

### Water and magma contact

Checked whenever a rule would move fluid into a tile containing the other type (the rules above forbid the move) and additionally, for every active tile, once per step against its six neighbors:

- If a water tile touches a magma tile: the magma tile becomes obsidian by `terrain.setKind` (`wall` if its magma level ≥ `OBSIDIAN_WALL_LEVEL`, else `floor`), its fluid is cleared, and the water tile loses one unit (steam). Emit `ObsidianFormed { tile }`.
- Contact is evaluated for the water tile's side only, so each pair is handled once.

This is how the player casts obsidian walls and how a water trap kills a magma leak.

### Freezing and thawing

05 decides temperature. `TemperatureTick` from 05 sets `freezePending`; 04 processes it at the beginning of its next tick, before fluid steps. For outdoor water tiles (04 keeps the list `outdoorWaterTiles`), if the temperature is below `FREEZE_C` the tile freezes; frozen tiles above `THAW_C` thaw.

- `freeze(i)`: level ≥ `ICE_WALL_LEVEL` → `terrain.setKind(i, wall, ice)`; otherwise `terrain.setKind(i, floor, ice)` if the tile below is solid-bottomed, else `wall`. A ford never shuts by freezing: outdoor water below `ICE_WALL_LEVEL` that is waded, taken with all such water it touches, is a ford when with the whole of it shut the ground beside it would no longer join round it (22 § Connectivity labels, *A way round*). It becomes an ice `floor`, and its ramps and stairs, whose way up even a floor would end, do not freeze. A pool that leads nowhere freezes to walls. The level is preserved in the `fluid` byte with the `frozen` bit set. Creatures climb out: to the first walkable tile with no liquid on it in the nearest Chebyshev ring, radius 1 then 2, on the tile's own level or above (the lower level first, then `(dy, dx)` order); with none, to such a tile below; with none, to one with liquid on it, in the same order. So a brook that freezes does not put its waders down a flooded shaft under it. With none, the creature dies by 17's death with the cause `frozen`: `CreatureDied { id, cause: frozen, killerId: 0 }` with every field a death carries (its tile, species, name, faction, age and worn items), so a dwarf frozen into the ice is announced by name and grieved as at any other death. Items on the tile stay (inside the ice, retrievable by digging).
- `thaw(i)`: the tile restores its saved pre-freeze kind and material, clears `frozen`, and retains the stored water level; the tile is touched.
- Digging an ice wall follows 03's transition: an ice `floor` with no drop. On `TilesChanged`, a frozen tile that no longer has its recorded ice kind or ice material loses its fluid and freeze records. Frozen fluid counts as ice rather than liquid water for passability and wells. Maintain `outdoorWaterTiles` for liquid or frozen outdoor water on every level write and for whole columns named by `TilesChanged`.
- Underground water never freezes. Ice that has been roofed over since it froze (a bridge or a floor laid over a frozen moat, a well house over a pond) stays on the list, at its covered tile's temperature (05): it thaws there, and does not freeze again. The ice of a deep river is no such ice: what lies under other ice waits for that to thaw. `gemsprings` warm springs never freeze (their tiles carry a warm override in 05).

### Mist

When rule 1 moves units into a tile `B` that has a solid bottom (a `floor`, `ramp` or stairs), or into a tile whose own below tile is not passable, and the tile two above `T` (`T.z + 1`) also contains falling water (level > 0, kind `open`), then the fall is at least two levels tall: emit mist on the 3×3 around `B` at `B.z` and `B.z + 1`. Mist is stored in `mistTiles: Map<TileIndex, expiresTick>` with expiry `MIST_DURATION_TICKS` after the last emission. `fluids.isMisty(i)` compares expiry against `mistNow`, the tick of 04’s last step. A new area means that none of those tiles is still misty before the emission; emit one `MistProduced { tiles }` naming the area only in that case. Drop expired entries after each step and save `mistNow`. 10 Dwarves checks it when a dwarf enters a tile and emits `DwarfFeltMist`; 15 turns that into a thought with a per-dwarf cooldown.

*A fall in a room.* A tile lies in a running fall (`fluids.inFall(i)`) while it is misty, or while nothing but `open` tiles parts it from a misty tile below: the foot of the fall with its spray, and the shaft it comes down. A fall runs in a room while such a tile, not a wall, is among the room's tiles or their 8-neighbours on the level: in the room, or in a niche that opens on it. Those who are there see it (10 § Needs, joy), and it closes the border it comes down in (14 § Rooms and quality). Its water is told by its source: the water is followed from the fall through at most `FALL_TRACE_TILES` tiles; a source on an edge the sea runs along is the `sea`, another the `river`. When no source is reached (a cistern whose gate is shut), it is `cavern` water at or below `CAVERN_1_Z_MAX`, else that of the nearest source.

### Magma where dwarves walk

When a step moves magma onto a dry tile with a solid bottom that is discovered and that a living dwarf of the fortress could walk to (22's walker labels, as they stood before the magma came), it is told (T-1761), as an alert: `MagmaLoose { tile, way }`. `way` says what lies under it: `stair`; `corridor`, a tile with a roof, rock (a tile no fluid enters) at two opposite sides and none at the other two; `cavern_1`, `cavern_2` or `cavern_3`, a cavern's own ground with its open air over it; or `floor`, any other. An outbreak is told at most three times: once that magma is running out, once for its first corridor and once for its first stair, a stair before a corridor and a corridor before a floor when one tick brings several; one that begins on a corridor or a stair is told by that line alone. Magma within `MAGMA_LOOSE_NEAR` tiles and levels of where an outbreak began is the same outbreak, until it has come onto no new floor for `MAGMA_LOOSE_TICKS`.

### Mud

When a step ends with water at level ≥ 1 on a tile whose kind is `floor` and whose material class is soil or stone, set `mud` through `terrain.setFlag`. A soil that `drains` (sand) is no exception: rain leaves it no mud (06), standing water does. Mud persists until a construction is placed on the tile (14 clears it) or the tile is dug. Mud is what lets farm plots be placed on rock. A plot takes crops while the water on it is shallower than `CROP_DROWN_LEVEL` (07), so a room need not dry: what an open gate leaves after about an hour per 10 tiles of the room is mud nearly everywhere and water one to three deep, which settles to a film that stays. Left open for half a day the room stands deep, and deep water at rest in a closed room does not go.

### Creatures and items in fluid

- After each step, for each touched tile with entities (spatial index): water level ≥ `FLUID_DEEP_LEVEL` → emit `CreatureSubmerged { id }` per creature (17 applies drowning to non-aquatic creatures each health tick while submerged; 22 treats the tile as impassable); magma level ≥ 1 → emit `MagmaContact { tile, entities[] }` (17 applies burn damage; 13 destroys items whose material melts at or below `MAGMA_C`). A magma tile that holds a building is touched too, even with no entity on it (`entities` possibly empty): 14 destroys non-magma-safe buildings there.
- On `EntitiesMoved`, run the same entity check on each destination, including settled fluid; resulting events dispatch with the next tick's event batch. Ongoing drowning while a creature stays submerged is 17's health check.
- Movement into deep water is refused by 22 for walkers, so creatures end up submerged only when water rises around them, when they fall, or when pushed by a bridge. A conscious dwarf walks out of water that rises around it, while it can (10 § Behavior selection).
- Water at 1–`FLUID_WADE_LEVEL` doubles movement cost (22).

### Wells and drinking

`fluids.waterBelow(i, maxDepth)` returns the first tile in the column below `i` with water level ≥ 1 within `maxDepth` levels, searching through `open` tiles only. A tile with liquid water ends the search successfully regardless of kind; another non-open tile, including ice, stops it without water. 14's well building uses it to decide whether the well works. Dwarves drink directly from any adjacent water tile with level ≥ 1 that is not magma (10).

### Sources and sinks in play

- River inflow tiles and a river's spring refill each step; outflow tiles drain. Generation holds all of a map's water at one level below its banks (03 § Local map generation), so a running river stays in its bed; a cavern lake is one level of full water sunk below the cavern floor and walled on its level, so a dig that wakes it moves none of it; a cavern's magma pool is made the same way. A river dammed by constructions floods its banks until the water finds another way or the player opens a channel.
- The Sea of Fire is all sources. A channel from it upward carries magma by pressure to the level of the sea's surface (`MAGMA_SEA_TOP_Z`); magma cannot rise higher on its own, which is why magma forges must be built near the bottom or a pump is needed (pumps are not in version 1; players bring the forge to the magma).
- Volcano pipes are source columns up to the surface, so magma at the surface is at the pipe's level and can be channeled sideways.

### Performance

- The active set is per chunk (`activeTiles: Uint32Array` with a count) so that a resting river costs nothing.
- Pressure searches are bounded per step and per search. Waking searches start only from changed and newly filled tiles, and activate only settled tiles that rule 3 could move.
- `FluidsChanged` is emitted per chunk, not per tile; the compositor redraws touched chunks.
- Expected steady state on the reference fortress: 800–2,000 active tiles per water step (a waterfall channel and a mist garden), under the 1.5 ms budget.

## State

- The `fluid` grid (owned here, stored in `Map3D`).
- `active: per chunk Uint32Array + count`, `idleCounter: Uint8Array` (per tile, only meaningful for active tiles). The serialized idle counters are parallel to the flattened `active` array.
- `sources: TileIndex[]` per type; `sinks: TileIndex[]`.
- `outdoorWaterTiles: SortedSet<TileIndex>`; `frozenOriginalKind: Map<TileIndex, kind>`, `frozenOriginalMaterial` and `frozenIceKind`; `freezePending`.
- `mistTiles: Map<TileIndex, expiresTick>` and `mistNow` (last fluids-step tick).
- `equalizeCounts`: equalizing moves made by each tile since its level was last written by another rule (non-zero entries only).
- `touched`: the chunks touched since the last `FluidsChanged` (a `TilesChanged` or a building's change that reached 04 after its own tick), ascending, which its next tick reports; saved so that a load sends that `FluidsChanged` too (T-1449).
- `outbreaks`: the outbreaks of magma of the last day (where each began, when it last came onto a new floor, what has been told of it); absent when none.
- The rng stream state.

## Interfaces

### Reader

- `fluids.levelAt(i)`, `fluids.typeAt(i)` (`none | water | magma`), `fluids.isSource(i)`, `fluids.isFrozen(i)`
- `fluids.isMisty(i)`; `fluids.mistyTiles()` — every tile `isMisty` holds for
- `fluids.inFall(i)` — the tile lies in a running fall or its spray (§ Mist, *A fall in a room*)
- `fluids.waterBelow(i, maxDepth)`
- `fluids.isMagmaAdjacent(i, radius)` — for magma workshops (12)
- `fluids.activeCount()` — debug
- `fluids.isActive(i)` — the tile is in the active set, so its fluid may still move (23 animates only these tiles); `fluids.activeTiles()` — every tile in the active set, so 23 asks only these

### Commands

None directly. Channels, floodgates and bridges are 03 and 14 commands.

### Events consumed

`EntitiesMoved` (destination entity checks), `TilesChanged` (its `opened` tiles: touch, and waking the bodies they join; every tile: ice dug out), `BuildingStateChanged` (floodgate, bridge, hatch: touch, and waking the bodies its footprint joins once open), `TemperatureTick` (from 05: freeze and thaw list processing), `HabitActed` with `act` `dam` (08 § Habits: the water under the dam's `tile` is gone).

### Events emitted

`FluidsChanged { chunks[] }`, `ObsidianFormed { tile }`, `MagmaLoose { tile, way }` (§ Magma where dwarves walk), `CreatureSubmerged { id, tile }`, `MagmaContact { tile, entities[] }`, `TileFrozen { tile }`, `TileThawed { tile }`, `MistProduced { tiles[] }` (only when a new mist area starts, for the announcement "A waterfall's mist fills the hall"). A creature in water that freezes, with no walkable tile beside it to move it to, dies by 17's death with the cause frozen (§ Freezing and thawing), which emits its event.

### Registrations

Overlay `fluid levels` (digits 1–7 on fluid tiles); inspector section `tile › fluid`.

## Player-facing behavior

- Water renders as `≈` in four blue shades by level band (1–2, 3–4, 5–6, 7), water deep enough to drown in (from `FLUID_DEEP_LEVEL`) in the deep shades only (23 § Compositor), magma in four orange-red shades. Falling fluid (an `open` tile with fluid) uses `≈` too; mist tiles get a pale cyan background tint.
- The fluid overlay shows level digits. Sources are marked in the look cursor ("river source").
- Announcements: `ObsidianFormed` as a note, none for a tile the player has not discovered (the obsidian is found with its cavern), and a day's others one line that counts them and centres on the first ("Obsidian has formed: 12 tiles near (40,45,z17)."); a creature drowning or burning as an alert naming the creature; `MagmaLoose` as an alert that can be gone to ("Magma is running out over the second cavern, by (63,48,z10).", "… over the floor, by …", "Magma lies in the corridor at (41,30,z14): nobody can pass.", "Magma lies on the stair at (44,30,z14): nobody can pass."); `MistProduced` once per mist area as a note, none when no tile of the area is discovered, which "fills the hall" when a discovered tile of it lies in a zone and "fills the cavern" otherwise, each at most once a day (a plate at the hall's door that works the gate is trodden all day).
- **How far water runs** is told in Help › Later, in the hint of the first dig that lets water in (`hint_water`), and by Look. Along the level it stands on, water runs some twenty to thirty tiles (22 to 33 measured, from a sea, a river and a lake), thinner and thinner, and stops. A tunnel with a full tile of the body above its level fills to its end (rule 3, the sideways push), and a shaft at its end fills to one level below the body's highest water. So from a sea or a lake two levels deep the tunnel is dug one level below the surface; from a brook, one level deep, whose water never fills the first tile of a shaft beside it, two levels below, off a shaft channelled on its bank (a stair will not do: it has a solid bottom, and water does not go down it). Look says, on still water of level 1 or 2 that is joined on its level to deep water and has a dry floor somewhere beside it, "It has run as far as it will on this level. Help [?], Later, says how to lead it farther."
- **Doors and floodgates.** A door's panel says that water runs through it and that a floodgate holds it (`ui.building.door_water`). A floodgate's panel says how long to let water in for a farm's mud, and that deep water does not dry up (`ui.building.gate_water`): about an hour per 10 tiles of the room, measured for rooms of 12 to 130 tiles behind a short tunnel with a full tile of the body above its level. A long tunnel, or one on the level of a body one deep, is slower: the gate is opened again for the rest.
- Design implications: channels carry water downhill; a floodgate holds a channel; magma stays at the sea's level. Water rises however it arrived: a cistern fed through a level tunnel from a shaft that the brook keeps full fills, and so does a well's open column over it, up to one level below the brook's water, so a floodgate left open floods the hall the column opens into, whenever it is opened: however long the cistern has stood full and still, opening the gate wakes the water under the column.

## Tuning constants

| Name | Value | Meaning |
|---|---|---|
| `FLUID_SETTLE_STEPS` | 8 | Idle steps before a tile sleeps (*unmeasured*) |
| `SPREAD_EQUALIZE_PERMILLE` | 500 | Chance to move a unit into a neighbor at level − 1 (*unmeasured*) |
| `FLUID_EQUALIZE_BUDGET` | 16 | Equalizing moves a tile may make between two real flows (*unmeasured*) |
| `SPREAD_MAX_PER_STEP` | 2 | Units a tile may give away sideways per step (*unmeasured*) |
| `PRESSURE_SEARCH_LIMIT` | 256 | Tiles per body search (*unmeasured*) |
| `PRESSURE_BUDGET_TILES` | 4000 | Total search tiles per step (*unmeasured*) |
| `WATER_EVAPORATE_PERMILLE` | 8 | Per step for an isolated level-1 water tile (about 250 ticks to vanish on average) (*unmeasured*) |
| `OBSIDIAN_WALL_LEVEL` | 4 | Magma level at or above which contact makes a wall (*unmeasured*) |
| `ICE_WALL_LEVEL` | 4 | Water level at or above which freezing makes a wall (*unmeasured*) |
| `FREEZE_C` / `THAW_C` | −1 / 2 | Hysteresis so tiles do not flicker (*unmeasured*) |
| `MIST_DURATION_TICKS` | 100 | *unmeasured* |
| `MAGMA_LOOSE_TICKS` | 1200 | An outbreak of magma is over when it has come onto no new floor for this long (*unmeasured*) |
| `MAGMA_LOOSE_NEAR` | 24 | Tiles and levels from where an outbreak began that belong to it (*unmeasured*) |
| `FALL_TRACE_TILES` | 4096 | Tiles of water a fall is followed through to its source (*unmeasured*) |
| `MAGMA_C` | 1200 | Temperature used for melting items (*unmeasured*) |

## Extension points

- Pumps: a building with function tag `pump` that moves units from its input tile to its output tile each step, bypassing pressure; add to the step after the rules.
- Other fluid types (oil, blood pools): the type bit is one bit; a second bit is reserved in the fluid byte. Rules take a parameter table per type.
- Flow direction rendering: track the last move direction per active tile in a side array.
