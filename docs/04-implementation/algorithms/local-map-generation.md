# Algorithm: Local Map Generation

**Owner:** `systems/terrain` · **Depends on:** [`../../02-systems/03-terrain-and-mining.md`](../../02-systems/03-terrain-and-mining.md), [`../../03-content/minerals-and-metals.md`](../../03-content/minerals-and-metals.md), [`../../03-content/regions-biomes-and-traits.md`](../../03-content/regions-biomes-and-traits.md)

```
generateLocal(spec: LocalMapSpec, map: Map3D, registry, progress): void
  W = LOCAL_MAP_W; H = LOCAL_MAP_H; D = LOCAL_MAP_Z; S = hash64(spec.seed)
  fill map.kind with Open, material 0, fluid 0, flags 0
  // 1. heightmap
  st = stream(S, 'terrain.height')
  base = SURFACE_Z_MIN + (spec.elevation - SEA_LEVEL) * (SURFACE_Z_MAX - SURFACE_Z_MIN) / (255 - SEA_LEVEL)
  amp = [0, 3, 5, 8][spec.relief]; ridges = [0, 1, 2, 3][spec.relief]; salt = st.u32(); ridgeSalt = st.u32()
  r = noise(ridgeSalt, x, y, [40], [1]); near = 1 - |2r - 1|; ridge = near > 0.8 ? round((near - 0.8) / 0.2 * ridges) : 0
  h[x][y] = clamp(SURFACE_Z_MIN, SURFACE_Z_MAX, base + roundTiesTowardZero(noise(salt, x, y, [32, 12], [amp*0.7, amp*0.3]) - amp/2) + ridge)
  h = median3x3(h)
  st = stream(S, 'terrain.relief'); rocky = set(); scree = set(); if relief == 0: skip outcrops and crags
  repeat round((biome.surface.outcrops + 3*(relief-1)) * W*H/9216): c = st point 3..W-4 x 3..H-4; r = st.int(1, 2 + (relief == 3)); rise = relief == 3 ? st.int(1,2) : 1
       disc d² <= r(r+1): h[q] = max(h[q], h[c] + rise); rocky.add(q)
  if biome.surface.crags > 0: repeat round((crags + 2*(relief-1)) * W*H/9216): c; r = st.int(2,4); peak = st.int(2,4) + relief - 1
       disc: h[q] = max(h[q], h[c] + max(1, round(peak * (1 - d/(r+1))))); rocky.add(q); ring r+1..r+2: scree.add
  // 2. rivers and lakes (carve before layers so beds get stone)
  riverTiles = set(); st = stream(S, 'terrain.rivers')
  // draw every path and the lake first; carve once all of them are known, since they share one water surface
  if spec.river: for each inflow edge: path = wander(st, midpoint(inflow), spec.river.outflowEdge ? midpoint(outflow) : lakeCenter(st))
       width = {brook:1, river:3, major:5}[class]; depth = {brook:1, river:2, major:2}[class]
       for each path tile p and its width-band tiles q: riverTiles.add(q); sourceEdge/sinkEdge marks kept
  if spec.lake or lake created: center = lakeCenter; radius = st.int(6,12); for tiles within radius (plain disc, no edge jitter): lakeTiles.add
  lakeCenter(st): uniform centre where radius 12 fits inside the map, in the half of the map on spec.arrivalEdge's side (T-453)
  if spec.river and no inflow edge: spring = st point SPRING_EDGE_MARGIN from every edge, in the half away from the outflow edge (if any)
       path = wander(st, spring, outflow midpoint or lakeCenter); carved as above; the spring's band columns → SOURCE
  // 2c. the sea, on a coast (spec.seaEdges), stream 'terrain.coast'; nothing drawn without one
  for e in spec.seaEdges (n, e, s, w): salt = st2c.u32(); width(a) = SEA_BAND + round((noise(salt, a, 0, [SEA_BAND_PERIOD], [1]) - 0.5) * 2 * SEA_BAND_JITTER)
       seaTiles += every column whose distance in from e < width(its place along e)
  waterSurface = min of h over the dry tiles cardinally beside riverTiles, lakeTiles and seaTiles
  for q in riverTiles: h[q] = waterSurface - depth; for q in lakeTiles: h[q] = min(h[q], waterSurface - 2); waterTop[q] = waterSurface
  for dry q not river or lake, d = Chebyshev steps to seaTiles >= 1: h[q] = min(h[q], waterSurface + floor((d-1)/SEA_COAST_RUN)); d <= SEA_BEACH: shore (sand, bare)
  for q in seaTiles, k = Chebyshev steps to land: h[q] = min(h[q], waterSurface - min(SEA_DEPTH, 1 + floor((k-1)/SEA_SHELF))); waterTop[q] = waterSurface;
       a lake column, never a river's sink; on a sea edge's border → SOURCE
  for each path, at i = floor(DRINK_STEP_SPACING/2), then every DRINK_STEP_SPACING: step(path[i], each way across the path); for a lake: step(center, each cardinal way)
  step(p, d): from p along d to the first dry tile, then k = 0, 1, ...: rise = waterSurface + k; stop at the tile with h <= rise; off the map or at water: no step
       h[lane k] = min(rise, h[end] + end - k); from relief 1 lane tiles and the end grow nothing and hold no boulder
  wander(st, from, to): walk with steps toward `to` 70% / perpendicular 30%, never leaving the map, until reaching `to`
  // 2d. the black mere, on a black_mere map, after the water above is carved and before the marsh (2b)
  if black_mere: mt = stream(S, 'terrain.mere'); drawn = mt.int(MERE_RADIUS_MIN, MERE_RADIUS_MAX)
    for clear = MERE_CLEARANCE down to MERE_CLEARANCE_MIN, r = drawn down to MERE_RADIUS_MIN, until some place fits:
      places = columns r + clear inside every edge, in the half far from the arrival edge, Chebyshev distance >= MERE_MIDDLE from (W/2, H/2), more than r + clear Chebyshev steps from a wet column
    none: no mere; rank places by sum(h - min h) over the disc of r + 1, then column; c = places[mt.int(0, ceil(n / 4) - 1)]
    disc of r at c: carved as a lake to its own waterSurface (min h over its dry cardinal neighbours); step(c, each cardinal way)
    after 3: the bed of the disc, and in every dry column within MERE_PEAT_RING (Euclid) of it the surface tile and the soil under it, = peat; after the grass is laid, those surface tiles lose it
  // 3. columns: soil, rock layers, magma sea
  st = stream(S, 'terrain.layers')
  stack = rollStack(spec.geology, st)                      // [{material, thickness}], repeats until it covers D
  soilDepth = (spec.biome.soilDepth), 0 on rocky columns ; if 'glasslands' in traits: soilMaterial = obsidian; soilDepth = spec.biome.soilDepth
  for x, y:
    top = h[x][y]; undulation = round(noise(stream(S,'terrain.undulation'), x, y, [24], [2]) - 1)
    for z in 0..D-1:
      i = idx(x,y,z)
      if z <= MAGMA_SEA_TOP_Z:
        if x < 2 or y < 2 or x >= W-2 or y >= H-2 or noise(stream(S,'terrain.pillars'), x, y, [6], [100]) > 92: kind=Wall, material=basalt
        else: kind=Open; fluid = 7 | MAGMA | SOURCE
      else if z == MAGMA_SEA_TOP_Z + 1: kind=Wall, material=basalt
      else if z > top: kind=Open
      else if z > top - soilDepth: kind=Wall, material = soilMaterial or pick(biome.soil by weight, stream 'terrain.soil')
      else: kind=Wall, material = layerAt(stack, top - soilDepth - z + undulation)
    seaTiles and the shore, when soilDepth > 0 and not glasslands: the soil is sand, at least one level deep
    surface tile (x,y,top): if in riverTiles or lakeTiles: kind of bed tile = Floor of the stone below (the sea's: of sand); fill z from the bed tile through waterTop-1 with water 7 (waterTop is the map's waterSurface); edge tiles of inflow and the spring's band → SOURCE; outflow → sink list
    else: kind(x,y,top) = Floor (the column's top solid becomes the walkable surface: i.e. set tile at z=top to Floor with its material; tiles above Open)
  progress('layers')
  // 4. caverns
  for tier in [1,2,3]: (zmin, zmax) = band(tier); frac = CAVERN_OPEN_FRACTION(spec.deepness) + traitAdjust
    st = stream(S, 'terrain.cavern'+tier)
    interior = band tiles outside the two-tile map rim, in tile order
    values = noise3(st, x, y, z, [14, 6], [70, 30]) for each interior tile
    open the floor(interior.length * frac) lowest-noise tiles, ties by position; kind=Open, material=0
    for x,y: for z in band ascending: if kind(z)==Open and kind(z-1)==Wall: kind(z-1) = Floor; if st.chance(600): material(z-1) = cave_loam (else the stone) ; flags |= Grass if cave_loam
    lakes: salt = st.nextU32(); candidates = the lowest-noise 18% of floor tiles (noise3(salt, x, y, z, [10], [100])), ties by position, count rounded down
      sunk = candidates f whose bed b = f - z1 is Wall, whose b's four cardinal neighbours are Wall, and with no magma in b - z1 (all judged before any is sunk)
      for f in sunk: kind(f) = Open, material 0, no Grass; kind(b) = Floor (its stone), water level 7  // at rest: one level deep, walled on its level
    magma pools (tier >= 2): for each dry floor tile: if st.chance(2): circle radius st.int(2,4) of the dry floors at its level; all discs' floors together, judged on the rock before any is sunk: f with bed b = f - z1 of open Sea of Fire: kind(f) = Open, unless spec.volcano; f with b and b's four cardinal neighbours Wall and b - z1 Wall or magma: kind(f) = Open, material 0, no Grass; kind(b) = Floor (its stone), magma level 7, no source; else f stays
    if 'deep_well' and tier == 1: lake fraction 60% instead of 18%
  // 4b. bat roosts (03, after stage 6): their own stream; nothing is written to the map
  st = stream(S, 'terrain.roosts'); permille = ROOST_PERMILLE * (2 if 'fungal_depths' else 1)
  for tier in [1, 2]: for f in cavernFloors[tier] ascending:
    if kind(f) == Floor and kind(f+z1) == Open and kind(f+z2) == Wall and not constructed(f+z2) and st.chance(permille): roosts += f
  roosts sorted ascending (LocalMapResult.roosts, for 08)
  progress('caverns')
  // 5. veins and clusters
  st = stream(S, 'terrain.minerals'); mult = wealthMultiplier[spec.wealth]
  for mineral in registry.minerals (index order), except the appended rows (registry.appendedRows.minerals):
    n = expectedCount(mineral, spec) * mult.ore (gems: mult.gem); count = floor(n) + (st.fixed() < frac(n) ? 1 : 0)
    for k in 0..count-1:
      start = randomWallTile(st, hosts = mineral.hosts); if none after 50 tries: continue
      if mineral.shape == 'vein': walk = start; for s in 0..mineral.length-1:
          paint(walk, radius st.int(1,2)) with material=mineral (only Wall tiles whose material is a host)
          dir = st.weighted([[±x,3],[±y,3],[±z,1]]); walk += dir; if out of bounds or not host: break
      else: paint(start, radius mineral.radius)
  deepsilver: veins = mult.deepsilverVeins (+1 with wyrm_roost placed next to the chamber): start tiles are Wall tiles with z <= DEEPSILVER_Z_MAX within 2 of a magma tile; length 6, radius 1
  for mineral in the appended rows (index order): as above, on its own st = stream(S, 'terrain.minerals.' + mineral.id)
  progress('minerals')
  // 6. volcano
  if spec.volcano: c = randomSurfacePoint(st) at distance >= 20 from every tile of the arrivalEdge (its axis distance to that edge); r = glasslands ? 3 : st.int(1,2)
    for z in 0..h[c]: tiles within r of c: kind=Open, fluid = 7|MAGMA|SOURCE; ring r+1..r+2: Wall obsidian below each column’s surface, Floor obsidian at its surface; surface within 6: soil replaced by obsidian, no vegetation
  // 7. slopes, boulders, vegetation, snow
  for dry surface Floor (x,y,z) with Open above: if a cardinal neighbour has Wall at z and a dry Floor at z+1: kind = Ramp
  st = stream(S, 'terrain.boulders'); if relief == 0: no boulders
  for dry surface Floor not bare: p = rocky ? 3*biome.surface.boulders : biome.surface.boulders; if scree: p = max(p, 250‰)
    if st.fixed() < p: kind = Boulder, material = first non-soil material down the column
  st = stream(S, 'terrain.plants')
  for surface floor tiles with soil material (not river/lake, not within 2 of river unless willow):
    if st.fixed() < biome.treeDensity: kind=Tree, material = pick(tree species by biome weight)
    else if st.fixed() < biome.shrubDensity: kind=Shrub, material = pick(shrub species)
    else flags |= Grass
  cavern floors (cave_loam): fungus trees with density 0.12 by cavern weights; cavern shrubs 0.08
  rare patches: rare = stream(S, 'terrain.rare_patches'); each cavern floor shrub, by tier in floor order: for each rare species, if rare.chance(its rarePermille[tier]): material = that species, next shrub
  if biome.surface.snow > 0: salt = stream(S, 'terrain.snow').u32()
    for dry surface Floor or Ramp: if noise(salt, x, y, [14, 5], [0.7, 0.3]) + 0.1 * max(0, z - base) >= 1 - snow: flags |= Snow
  // 7b. boneyards (03 stage 9b): only desert, badlands, wetland, tundra, and a map at least 2 * BONEYARD_EDGE_MARGIN + 1 each way
  if biome in those: st = stream(S, 'terrain.giant_bones'); n = st.int(BONEYARD_MIN, BONEYARD_MAX)
    for each of n skeletons, up to BONEYARD_TRIES tries:
      x = st.int(M, w-1-M); y = st.int(M, h-1-M); len = st.int(SPINE_MIN, SPINE_MAX); dir = st.int(0,3); bent = st.chance(500); at = st.int(3, len-4); turn = st.chance(500) ? cw : ccw
      start fits: inward >= BONEYARD_WAGON_BAND + M, dry surface Floor, not bare (drinking step, glass), no water or taken column within BONEYARD_CLEARANCE, no Tree within 1
      shape: spine of len from (x,y) heading dir, turning after column `at` if bent; ribs at spine columns 2, 4, ... up to len-2, one out each side;
        cage beside spine columns 3, 5, ... between the ribs; skull 2x2 beyond spine[0] on its line and the clockwise column, the far two the tusks
      shape fits: every column >= 2 from every edge, inward > BONEYARD_WAGON_BAND, > BONEYARD_CLEARANCE from every taken column; else next try
      lay, column order: skip a column whose surface is not a dry Floor (wetland rib: water <= BONEYARD_RIB_WATER_MAX allowed), > 1 level from the start's, or bare
        spine: Boulder of giant_bone; rib, skull: Wall of giant_bone at the surface tile (tusks: ivory in tundra); fluid 0; Grass and Snow cleared
      giantSkulls += the skull's laid tiles (when any); boneyards += the cage's walkable tiles (Floor, Ramp, Shrub, Sapling, no fluid), ascending
  // 8. traits
  if old_battlefield: scatter BATTLEFIELD_ITEM_COUNT items on surface tiles in band 15..40 from arrival edge (spawned after entities exist: recorded as a spawn list applied by 02 arrival)
  if sunken_halls: site = highest dry floor in far half where the hall fits, ties by inward distance descending then column order; carve the layout in 03; record furniture and vault spawn list
  if gemsprings: 3 warm springs 2x2 on dry surface soil nearest a stream-selected river tile (map centre without river), one tile apart: kind Open with water 7, springs list for 05
  if wyrm_roost: carve 9x9 floor at the bottom of cavern 3 with two levels of headroom at a random interior point; vein starts in the east wall if the deepsilver magma-distance rule holds; sleeping wyrm spawn list
  if old_battlefield: ch = stream(S, 'terrain.battlefield_channel'); if ch.chance(BATTLEFIELD_CHANNEL_PERMILLE): type = ch.pick(weapons rows with a launcher and no ammo); tile = ch.pick(band, after the traits above)
    metal row: iron, quality 0, no stone; wooden row: material = ch.pick(materials of class wood), stone = ch.pick(spells' stones), quality 0; recorded in the spawn list
  if old_battlefield: rv = stream(S, 'terrain.revenant'); one of the trait's skull entries, rv.int(0, n - 1), gets name = a man's name rolled on rv
  conversions (03 stage 10, before only the crater): one pass per plants row with a conversion, each on stream(S, 'terrain.convert.<id>')
  if starfall: st = stream(S, 'terrain.starfall')   // last, so every other stream draws what it drew without the crater
    r = st.int(CRATER_RADIUS_MIN, CRATER_RADIUS_MAX)
    centres = columns in column order, CRATER_RADIUS_MAX + 2 from every edge and CRATER_EDGE_DISTANCE inward from the arrival edge, whose surface is a dry Floor,
      every column within r + 2 dry with no fluid from zc - 2 up, every column within r at height >= zc - 1 with a natural surface (floor, ramp, tree, sapling, shrub, boulder) and Wall from zc - 2 to below it
    while centres empty and r > CRATER_RADIUS_MIN: r -= 1, recompute; none: no crater
    c = st.pick(centres); zf = surface(c) - 1
    each column within r (dx² + dy² <= r²): open every tile above zf; tile zf = Floor of ash_soil, flags cleared; surface = zf
    ramps: a crater tile beside a column whose surface is zf + 1 becomes a Ramp; a Floor beside the crater at zf - 1 becomes a Ramp
    each crater Floor (not Ramp) in column order: if st.chance(CRATER_WYRMTONGUE_PERMILLE): Shrub of wild_wyrmtongue
    tile (c, zf - 1) = Boulder of star_iron; craterTiles = the crater's tiles at zf, ascending
    a spawn-list entry above zf in a crater column moves down to its floor
  // 03 stage 10a: the sealed vaults, after the crater, before the ruins
  vt = stream(S, 'terrain.vaults'); n = the wealth row's sealedVaults
  repeat n times:
    kind = vaultKindOf(vt.int(0, total weight - 1))   // a kind not built yet is a treasure vault
    sx = vt.int(VAULT_SIZE_MIN, VAULT_SIZE_MAX); sy = vt.int(VAULT_SIZE_MIN, VAULT_SIZE_MAX); nearSea = vt.chance(VAULT_NEAR_SEA_PERMILLE)
    for c = VAULT_CLEARANCE down to VAULT_CLEARANCE_MIN, until some place fits:
      places = shell corners (z, y, x order) of a shell (sx+2) x (sy+2) x (VAULT_HEIGHT+2), VAULT_EDGE_MARGIN inside every edge, top z <= CAVERN_2_Z_MAX,
        the shell grown by c every way all natural dry Wall and no earlier vault's shell; near the Sea (floor shell z - MAGMA_SEA_TOP_Z <= VAULT_NEAR_SEA) or farther, as drawn
      none: every place; none: a 5 x 5 chamber; none: next c
    none at all: no vault (its draws are made)
    corner = places[vt.int(0, places.length - 1)]; shell = Wall of wardstone; chamber floor level = Floor of wardstone, upper level = Open; flags and fluid cleared
    contents (treasure): vt.chance(500) ? one stack of vt.int(VAULT_BARS_MIN, VAULT_BARS_MAX) deepsilver bars : vt.int(VAULT_ITEMS_MIN, VAULT_ITEMS_MAX) deepsilver axe/helm/breastplate (vt.pick);
      vt.int(VAULT_GEMS_MIN, VAULT_GEMS_MAX) cut gems of vt.pick(gems but glowstone); vt.int(VAULT_GOLD_MIN, VAULT_GOLD_MAX) gold ring/amulet/figurine; each on vt.pick(chamber floor tiles)
    vaults.push({ kind, shell, contents })   // not spawned: laid when the vault opens
  at = stream(S, 'terrain.artifacts')   // 03 § Sealed vaults, The artifact
  each vault, in order: tomb with a relic weapon: the relic's contents entry gains the art of design({ tomb, budget 6, its type, metal and name }, at)
    else: quality = at.pick(source.quality) (no draw where one is named); d = design({ source, budget by depth }, at); a staff: stone = at.pick(gems of the spells a dwarf may cast);
      contents.push(d at at.pick(chamber floor tiles nothing lies on, y then x))
  // 03 stage 10a: the barrows, after the vaults, before the ruins
  if barrow_downs: bt = stream(S, 'terrain.barrows'); n = bt.int(BARROWS_MIN, BARROWS_MAX)
    repeat n times:
      places = columns in column order that fit (03 stage 10a) with the ring level; none left: with the ring a level higher or lower; none: stop
      c = places[bt.int(0, places.length - 1)]; z = surface(c)
      5x5: z = Wall of the column's soil, z + 1 = Floor of it (Grass where the 7x7 had any, Snow kept); surface = z + 1
      3x3: z - 1 = Floor; the 20 tiles cardinally beside the 5x5, where surface == z: Ramp; (c, z + 1) = Boulder of the stack's first rock
      goods, each: type (bt.pick), quality bt.int(BARROW_QUALITY_MIN, BARROW_QUALITY_MAX), tile = one of the chamber's 8 outer tiles not yet taken (bt.int)
      barrows.push({ centre: (c, z - 1), stone: (c, z + 1), goods })   // not spawned: laid when the barrow opens
  if the mere was laid: n = mt.int(MERE_BODIES_MIN, MERE_BODIES_MAX); each: tile = one not yet taken of the dry Floor and Ramp tiles beside the disc (mt.int), find = mt.pick(gold ring, gold amulet, bronze ring, bronze amulet)
  // 9. discovery, outdoor, lit
  for x,y: top = highest non-Open z; for z: outdoor = z >= top ... (outdoor is true for tiles at or above the surface: the surface Floor tile and open tiles above it)
  discovered = outdoor tiles and their 26 neighbors; lit = outdoor or within LIGHT_SPREAD horizontally of an outdoor open tile on the same level with no wall between
  // 10. connectivity: pathing.rebuildAll()
```

`rollStack(geology, st)`: for each template layer, thickness = `st.int(min, max)`; concatenate; append the basement (`granite` 6–10, `gneiss` 4–6) repeated until total ≥ D. `layerAt(stack, depth)`: walk the stack summing thicknesses; `depth` counts downward from the first rock layer (negative depth means soil, handled before).

Arrival (02) consumes the spawn lists recorded in steps 8 after the world's entities exist.

Performance: steps 3 and 4 are O(W·H·D) = 442k tile visits each; noise3 is evaluated per tile only within cavern bands (3 × 4 × 9,216 = 110k). Budget 1.5 s is met with lattice noise cached per octave.
