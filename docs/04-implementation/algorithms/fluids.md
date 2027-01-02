# Algorithm: Fluids

**Owner:** `systems/fluids` · **Depends on:** [`../../02-systems/04-fluids.md`](../../02-systems/04-fluids.md), [`../../01-architecture/data-model.md`](../../01-architecture/data-model.md)

Bit helpers on the `fluid` byte: `level(f) = f & 7`, `isMagma(f) = f & 8`, `settled(f) = f & 16`, `source(f) = f & 32`, `frozen(f) = f & 64`. Writes go through `setLevel(i, n)` which preserves the other bits and touches the tile.
`eq[i] = 0` unless the write is an equalizing move.

```
tick(ctx):
  if freezePending: freezePending = false; process outdoor water freeze/thaw list
  if tick % FLUID_TICK_CADENCE_WATER == 0: step(WATER)
  if tick % FLUID_TICK_CADENCE_MAGMA == 0: step(MAGMA)
  processMistExpiry(); emit FluidsChanged { chunks: touchedChunks }; touchedChunks.clear()

step(type):
  parity ^= 1; rot = (rot + 1) & 3
  for c in chunks with activeFluidCount > 0 (ascending index):
    tiles = active[c] sorted ascending; if parity: iterate descending
    for T in tiles:
      f = fluid[T]
      if frozen(f) or level(f) == 0: deactivate(T); continue
      if isMagma(f) != (type == MAGMA): continue
      moved = fall(T) or spread(T) or (level(f)==7 and pressure(T)) or (type==WATER and evaporate(T))
      if not moved and neither pressure nor evaporation asks for retry: idle(T)
      contactCheck(T)
  for S in drained sources[type] (ascending): if not frozen(S) and level(S) < 7: setLevel(S, 7)
  for K in sinks: if level(K) > 0: setLevel(K, 0)
  wake(filled, type); filled = []          // tiles a move filled to 7 this step

on TilesChanged{opened} (its opened tiles and the ice just dug) or BuildingStateChanged of a floodgate, bridge or hatch (footprint as tiles): for T in tiles: activate T, its 4 cardinal neighbours and above(T) where they hold unfrozen fluid; wake(tiles, WATER); wake(tiles, MAGMA)

wake(starts, type): searches = []          // union-find over the searches of one call
           for T in starts: if seen(T) in this call or not passable(T, type): continue
             s = new search; top[s] = level(T)==7 and type matches ? z(T) : -1
             queue=[T]; n=0
             while queue and n < PRESSURE_SEARCH_LIMIT:
               X = queue.shift(); n++
               if X != T or level(T)==7: top[s] = max(top[s], z(X)); if X not active: asleep.push((X, s))
               for Y in 6-neighbors(X): if level(Y)==7 and same type and not frozen(Y) and passable(Y) and (not vertical or not solidBottomed(upper(X,Y))):
                 if Y seen by this search: continue
                 if Y seen by an earlier search r of this call: union(r, s), top = max of both; continue
                 mark Y seen by s; queue.push(Y)
           for (X, s) in asleep: H = top[find(s)]
             if exists cardinal S of X with passable(S, type) and level(S) < 7: need = z(X)
             else if A = above(X) not solidBottomed and passable(A, type) and level(A) < 7: need = z(X) + 1
             else: continue
             if H > need: activate(X)

passable(i, type): kind in {Open, Floor, Ramp, Stairs*, Sapling, Shrub, Fortification} and not buildings.blocksFluidAt(i) and (fluid[i]==0 or isMagma(fluid[i]) == (type==MAGMA))
fall(T): B = below(T); if solidBottomed(T) or not passable(B, type) or buildings.blocksFallAt(T): return false
         room = 7 - level(B); if room == 0: return false
         n = min(level(T), room); move(T, B, n); mistCheck(T, B); return true
spread(T): given = 0; for k in 0..3: N = neighbor(T, (k + rot) & 3); if not passable(N, type): continue
           if level(N) < level(T) - 1: move(T, N, 1); given += 1
           else if level(N) == level(T) - 1 and level(N) >= 1 and eq[T] < FLUID_EQUALIZE_BUDGET and rng.chance(SPREAD_EQUALIZE_PERMILLE): move(T, N, 1); eq[T] += 1; given += 1
           else if level(T) == 1 and level(N) == 0 and kind(N) == open and fall(N) would move: move(T, N, 1); given += 1
           if given == SPREAD_MAX_PER_STEP: break
           return given > 0
pressure(T): A = above(T)
           if not solidBottomed(A) and passable(A, type) and level(A) < 7:
             if budget <= 0: return retry
             H = bfsHead(T, targetZ = z(A)); if H == retry: return retry
             if H != none: give(H, A); return true
           S = first of the 4 cardinal neighbours of T in spread's rotating order with passable(S, type) and level(S) < 7
           if S == none: return false
           if budget <= 0: return retry
           H = bfsHead(T, targetZ = z(T)); if H == retry: return retry; if H == none: return false
           give(H, S); return true
give(H, X): if source(H): setLevel(X, level(X)+1); if level(X) reached 7: filled.push(X) else move(H, X, 1)
bfsHead(T, targetZ): queue=[T]; seen={T}; n=0
           while queue and n < PRESSURE_SEARCH_LIMIT:
             if budget <= 0: return retry
             X = queue.shift(); n++; budget--
             if z(X) > targetZ and level(X)==7: return X
             for Y in 6-neighbors(X): if not seen and level(Y)==7 and same type and passable(Y) and (not vertical or not solidBottomed(upper(X,Y))): seen.add(Y); queue.push(Y)
           return none
evaporate(T): if level(T)==1 and not source(T) and no 6-neighbor has liquid water:
             if rng.chance(WATER_EVAPORATE_PERMILLE): setLevel(T,0); return moved
             return retry   // no idle increment
           return idle
move(a, b, n): setLevel(a, level(a)-n); if level(b)==0: setType(b, type); setLevel(b, level(b)+n); if level(b) reached 7: filled.push(b); if level(b) >= 1 and kind(b)==Floor: mud(b)
touch(i): if holds unfrozen fluid: idle[i]=0; activate(i)
           for Y in 6-neighbors(i): if Y holds unfrozen fluid: activate(Y)
           touchedChunks.add(chunk(i))
activate(i): if not in active[chunk(i)]: insert sorted; activeFluidCount++; idle[i]=0; clear settled bit
deactivate(i): remove from active; activeFluidCount--; set settled bit
idle(i): idle[i]++; if idle[i] >= FLUID_SETTLE_STEPS: deactivate(i)
mud(b): terrain.setFlag(b, Mud, true) if material class of b is soil or stone
mistCheck(T, B): if type==WATER and (kind(B) solid-bottomed or not passable(below(B))) and level(above(T)) > 0 and kind(above(T))==Open:
           area = valid tiles in 3x3 around B at z(B) and z(B)+1; newArea = none of area is misty at mistNow
           for M in area: mist[M] = tick + MIST_DURATION_TICKS
           if newArea: emit MistProduced{tiles: area}
contactCheck(T): if isMagma(fluid[T]) : return
           for Y in 6-neighbors(T): if level(fluid[Y]) > 0 and isMagma(fluid[Y]):
             terrain.setKind(Y, level(Y) >= OBSIDIAN_WALL_LEVEL ? Wall : Floor, obsidian); fluid[Y] = 0; deactivate(Y)
             setLevel(T, level(T)-1); emit ObsidianFormed{Y}
```

At each step set `mistNow = tick`; after the step drop mist entries whose expiry is at or before `mistNow`. `isMisty` compares with this saved last-step tick.

A new game starts with an empty active set. Generated fluid remains still until touched; sinks drain on the first step. Source refills track only drained sources in ascending order. Save idle counters parallel to active tile indices, without a first-tick activation flag.

Post-step entity checks: for each touched tile with entities (`spatial.at`): water level ≥ `FLUID_DEEP_LEVEL` → `CreatureSubmerged` per creature (unless `size ≥ WADE_LARGE_SIZE` and level < 7); magma level ≥ 1 → `MagmaContact { tile, entities }`, also for a magma tile that holds a building and no entity (`entities` empty).

On `EntitiesMoved`, also check each moved entity on its destination tile, including settled water or magma.

Freeze and thaw (`TemperatureTick` queues `freezePending`; the pass runs at 04's next tick):

```
for T in outdoorWaterTiles: t = materials.temperatureAt(T)
  if not frozen(T) and t < FREEZE_C and level(T) > 0: freeze(T)
  else if frozen(T) and t > THAW_C: thaw(T)
freeze(T): frozenOriginalKind[T] = kind(T); frozenOriginalMaterial[T] = material(T); terrain.setKind(T, level(T) >= ICE_WALL_LEVEL ? Wall : (solidBottomed(below(T)) or ford(T) ? Floor : Wall), ice); a ramp or stair of a ford is left unfrozen
           fluid[T] |= FROZEN; deactivate(T); for creature on T: movement.teleport to first walkable in Chebyshev rings 1 then 2, (dz,dy,dx) order, else 17's death: killCreature(id, frozen), the CreatureDied with every field a death carries
thaw(T):   terrain.setKind(T, frozenOriginalKind[T], frozenOriginalMaterial[T]); fluid[T] &= ~FROZEN; touch(T)
```

Keep outdoor liquid or frozen water on level writes and for whole columns named by TilesChanged. Frozen water stays on the list when it is roofed over, so that it thaws; what lies under other ice waits for that ice. A frozen tile that loses its recorded ice kind or material loses its fluid and freeze record; digging itself follows 03's ice-to-floor rule. Wells follow open tiles downward, return the first liquid water tile, and stop at any other non-open tile.

Determinism: the only randomness is `rng.chance` in `spread` and `evaporate`, drawn from the fluids stream in iteration order.
