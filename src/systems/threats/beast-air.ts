/**
 * 18 § Great beasts, A beast that flies: how it crosses the map, where it perches, where it comes down to fight,
 * and what of the hall's it sets alight. All of it under the open sky: it goes under no roof, struck or not.
 */

import { C, type BeastBurn } from '@core/components';
import { FLUID_DEEP_LEVEL } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import type { WalkOutcome } from '@core/movement';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';
import type { ItemsReader } from '@systems/items/reader';
import { MATERIALS_CADENCE } from '@systems/materials/constants';
import type { PlantsReader } from '@systems/plants/reader';
import { chebyshevDist, hearthGoalTarget, isAtEdge, positionOf, retreatMember } from './ai';
import { inOpen, type Beast } from './beast-aims';
import { greatBeastRow } from './beast-schedule';
import { BEAST_BURN_SIDE, BEAST_BURN_TICKS, BEAST_DIVE_LEVELS, BEAST_DIVE_REST_TICKS, BEAST_HOP_TILES, BEAST_LEG_TILES, BEAST_PERCH_RADIUS, BEAST_POWDER_RADIUS } from './constants';
import { breakable, burns, wetWeather } from './wreck';

/** Whether a creature is of the class that flies (22 § Flight). */
export function flies(ctx: TickContext, id: EntityId): boolean {
  return ctx.world.entities.get(id, C.Motion)?.movementClass === 'flier';
}

/** Its ground: every tile of the open sky, which is one. */
export function skyGround(ctx: TickContext): ReadonlySet<TileIndex> {
  return { has: (t: TileIndex): boolean => ctx.readers.pathing.passable(t, 'flier', { openSky: true }) } as ReadonlySet<TileIndex>;
}

// ---------- on the wing ----------

/**
 * One tick of its way to `goal`. A flight a search cannot find in one piece (22's `FLIGHT_NODE_LIMIT`: over a
 * hill, across the map) goes by legs: straight up clear of all that lies between, along, and straight down.
 */
export function goTo(b: Beast, goal: TileIndex): WalkOutcome {
  const { ctx, id, visit, pos } = b;
  const { movement } = ctx.world.services;
  if (movement === null) return 'unreachable';
  if (!flies(ctx, id)) return movement.walkTo(id, goal, 'combat', ctx);
  if (visit.leg !== undefined && visit.leg.goal !== goal) delete visit.leg;
  if (visit.leg === undefined) {
    const outcome = movement.walkTo(id, goal, 'combat', ctx);
    if (outcome !== 'unreachable') return outcome;
  } else {
    const outcome = movement.walkTo(id, visit.leg.tile, 'combat', ctx);
    if (outcome === 'unreachable') {
      delete visit.leg;
      return outcome;
    }
    if (outcome !== 'arrived') return outcome;
    delete visit.leg;
  }
  const tile = legTo(ctx, pos, goal);
  if (tile < 0) return 'unreachable';
  visit.leg = { goal, tile };
  return 'pending';
}

/** The end of the next leg from `at` to `goal`; -1 with no way over. */
function legTo(ctx: TickContext, at: TileIndex, goal: TileIndex): TileIndex {
  const { map } = ctx.world;
  const a = map.unpack(at);
  const g = map.unpack(goal);
  const far = Math.max(Math.abs(g.x - a.x), Math.abs(g.y - a.y));
  if (far === 0) return goal;
  let top = Math.max(a.z, g.z);
  const alongAt = (n: number): { x: number; y: number } => ({ x: a.x + Math.round(((g.x - a.x) * n) / far), y: a.y + Math.round(((g.y - a.y) * n) / far) });
  // The tiles beside the line too: a path may keep to either side of it.
  for (let n = 0; n <= far; n += 1) {
    const { x, y } = alongAt(n);
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) top = Math.max(top, map.columnSurfaceZ(x + dx, y + dy) + 1);
  }
  if (top >= map.d) return -1;
  if (a.z < top) return map.index(a.x, a.y, top);
  const { x, y } = alongAt(Math.min(far, BEAST_LEG_TILES));
  return map.index(x, y, a.z);
}

/** It goes home by air: over its edge, or the nearest of the others to it when it came down beside one. */
export function flyHome(b: Beast): void {
  const { ctx, id, H, P, pos } = b;
  const { map } = ctx.world;
  if ((['n', 's', 'w', 'e'] as const).some((edge) => isAtEdge(pos, edge, map))) {
    retreatMember(id, H, P, pos, ctx);
    return;
  }
  if (H.retreat === undefined || H.retreat.stateSince !== P.stateSince) {
    const { x, y } = map.unpack(pos);
    const [ex, ey] = P.edge === 's' ? [x, map.h - 1] : P.edge === 'w' ? [0, y] : P.edge === 'e' ? [map.w - 1, y] : [x, 0];
    H.retreat = { stateSince: P.stateSince, goalTile: map.index(ex, ey, Math.min(map.d - 1, map.columnSurfaceZ(ex, ey) + 1)), progressSince: ctx.tick, bestDistance: map.tileCount };
    ctx.world.services.combat?.clearTarget(id);
  }
  goTo(b, H.retreat.goalTile);
}

/** Ground a thing may lie or a creature stand on, under the open sky. */
function openGround(ctx: TickContext, t: TileIndex): boolean {
  const { map } = ctx.world;
  return map.validIndex(t) && map.kindAt(t) === TileKind.Floor && inOpen(ctx, t) && map.fluidLevelAt(t) < FLUID_DEEP_LEVEL && ctx.readers.pathing.passable(t, 'flier');
}

/** Where it sits: the highest ground under the open sky within `BEAST_PERCH_RADIUS` of the hearth, a roof among it; of two as high, the nearer. */
export function perchTile(b: Beast): TileIndex {
  const { ctx, pos } = b;
  const { map } = ctx.world;
  const h = map.unpack(hearthGoalTarget(pos, ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14') : null, ctx));
  const p = map.unpack(pos);
  let best = pos;
  let high = -1;
  let least = Infinity;
  for (let y = Math.max(0, h.y - BEAST_PERCH_RADIUS); y <= Math.min(map.h - 1, h.y + BEAST_PERCH_RADIUS); y += 1) {
    for (let x = Math.max(0, h.x - BEAST_PERCH_RADIUS); x <= Math.min(map.w - 1, h.x + BEAST_PERCH_RADIUS); x += 1) {
      const z = map.columnSurfaceZ(x, y);
      if (z < high) continue;
      const far = Math.max(Math.abs(x - p.x), Math.abs(y - p.y));
      if (z < 0 || (z === high && far >= least) || !openGround(ctx, map.index(x, y, z))) continue;
      best = map.index(x, y, z);
      high = z;
      least = far;
    }
  }
  return best;
}

/**
 * Ground beside which a walker can come at it, nearest to where it is, in reach of its breath to `target`; -1 for
 * none, or when it is on such ground. With `clear`, ground `BEAST_HOP_TILES` or more from every tile of it instead.
 */
export function landingTile(b: Beast, target: TileIndex, range: number, clear: readonly TileIndex[] = []): TileIndex {
  const { ctx, pos } = b;
  const { map } = ctx.world;
  const { pathing } = ctx.readers;
  // From under a roof it is fought through a slit or a door: whoever comes out to it walks from the hall's way in.
  const indoors = !inOpen(ctx, target);
  const fightable = (t: TileIndex): boolean => openGround(ctx, t) && (indoors || pathing.reachable(target, t, 'walker'));
  if (clear.length === 0 && fightable(pos)) return -1;
  const at = map.unpack(target);
  let best = -1;
  let least = Infinity;
  for (let y = Math.max(0, at.y - range); y <= Math.min(map.h - 1, at.y + range); y += 1) {
    for (let x = Math.max(0, at.x - range); x <= Math.min(map.w - 1, at.x + range); x += 1) {
      const t = map.index(x, y, Math.max(0, map.columnSurfaceZ(x, y)));
      const far = chebyshevDist(pos, t, map);
      if (far >= least || t === target || !fightable(t) || chebyshevDist(t, target, map) > range || !pathing.lineOfFire(t, target)) continue;
      if (clear.some((c) => chebyshevDist(t, c, map) < BEAST_HOP_TILES)) continue;
      best = t;
      least = far;
    }
  }
  return best;
}

/** One that dives has landed a blow: it lifts at once, and hangs over the place out of every blade's reach, not out of a bolt's (22 § Line of sight, the sky). */
export function beastDived(ctx: TickContext, id: EntityId): void {
  const H = ctx.world.entities.get(id, C.Hostile);
  const visit = H === undefined ? undefined : ctx.world.entities.get(H.partyId, C.Party)?.beast;
  if (visit === undefined || greatBeastRow(ctx.registry, visit.species)?.manner?.includes('dives') !== true) return;
  const { map } = ctx.world;
  const { x, y, z } = map.unpack(positionOf(id, ctx));
  let tile = -1;
  for (let up = 1; up <= BEAST_DIVE_LEVELS && z + up < map.d; up += 1) {
    const t = map.index(x, y, z + up);
    if (!ctx.readers.pathing.passable(t, 'flier', { openSky: true })) break;
    tile = t;
  }
  if (tile < 0) return;
  visit.up = { tile, until: ctx.tick + BEAST_DIVE_REST_TICKS };
  delete visit.landing;
  delete visit.closeSince;
  ctx.world.services.combat?.clearTarget(id);
}

/** It hangs in the air after a blow; false once it comes down again. */
export function hanging(b: Beast): boolean {
  const { ctx, visit, pos, H } = b;
  if (visit.up === undefined) return false;
  if (ctx.tick >= visit.up.until) {
    delete visit.up;
    return false;
  }
  H.behaviorState = 'attack';
  if (pos !== visit.up.tile) goTo(b, visit.up.tile);
  return true;
}

// ---------- what it burns ----------

/** Every tile where powder or oil lies: fire there would blow in the hall's wall (03 § Blasting), which no visit does. */
function powderTiles(ctx: TickContext): TileIndex[] {
  if (!ctx.readers.has('13')) return [];
  const items = ctx.readers.of<ItemsReader>('13');
  const types = ctx.registry.table<{ id: string; tags?: readonly string[] }>('items');
  const out: TileIndex[] = [];
  for (const id of ctx.world.entities.with(C.Item)) {
    const tags = types.byIndex(ctx.world.entities.get(id, C.Item)?.type ?? -1)?.tags ?? [];
    if (!tags.includes('powder') && !tags.includes('oil')) continue;
    const tile = items.tileOf(id);
    if (tile >= 0) out.push(tile);
  }
  return out;
}

/** The nearest thing of the hall's it can set alight: a wooden building wholly under the open sky, else a piece of a field; null for none, or in the rain. */
export function findBurn(b: Beast): BeastBurn | null {
  const { ctx, pos } = b;
  if (!ctx.readers.has('14') || wetWeather(ctx)) return null;
  const { map, entities } = ctx.world;
  const buildings = ctx.readers.of<BuildingsReader>('14');
  const powder = powderTiles(ctx);
  const safe = (tiles: readonly TileIndex[]): boolean =>
    tiles.every((t) => openGround(ctx, t)) && !tiles.some((t) => powder.some((p) => chebyshevDist(t, p, map) <= BEAST_POWDER_RADIUS));
  const rows = new Map(buildings.types().map((row) => [row.id, row] as const));
  let best: BeastBurn | null = null;
  let least = Infinity;
  for (const id of entities.with(C.Building)) {
    const view = buildings.get(id);
    const row = view === undefined ? undefined : rows.get(view.typeId);
    if (view === undefined || row === undefined || view.typeId === 'trade_depot' || row.tags.includes('bridge')) continue;
    if (!breakable(view, id, row.category, row.tags, buildings) || !burns(view.material, ctx) || !safe(view.footprint)) continue;
    const far = chebyshevDist(pos, view.footprint[0] ?? pos, map);
    if (far >= least) continue;
    const stand = burnStand(ctx, view.footprint);
    if (stand < 0) continue;
    best = { what: 'building', id, typeId: view.typeId, number: view.number ?? 0, tiles: view.footprint.slice(), stand };
    least = far;
  }
  if (best !== null) return best;
  let nearest = -1;
  let plot: EntityId = 0;
  for (const id of entities.with(C.Crop)) {
    const crop = entities.get(id, C.Crop);
    const far = crop === undefined ? Infinity : chebyshevDist(pos, crop.tile, map);
    if (crop === undefined || far >= least || !safe([crop.tile])) continue;
    nearest = crop.tile;
    plot = crop.plotZoneId;
    least = far;
  }
  if (nearest < 0) return null;
  const tiles: TileIndex[] = [];
  for (const id of entities.with(C.Crop)) {
    const crop = entities.get(id, C.Crop);
    if (crop !== undefined && crop.plotZoneId === plot && chebyshevDist(crop.tile, nearest, map) <= (BEAST_BURN_SIDE - 1) / 2 && safe([crop.tile])) tiles.push(crop.tile);
  }
  tiles.sort((x, y) => x - y);
  const stand = burnStand(ctx, tiles);
  return stand < 0 ? null : { what: 'crops', id: plot, typeId: '', number: 0, tiles, stand };
}

/** Open air or ground two or three tiles off the thing, from which its breath reaches it. */
function burnStand(ctx: TickContext, tiles: readonly TileIndex[]): TileIndex {
  const { map } = ctx.world;
  const middle = tiles[Math.floor(tiles.length / 2)] as TileIndex;
  const off = (t: TileIndex): number => Math.min(...tiles.map((f) => chebyshevDist(t, f, map)));
  for (const want of [2, 3, 1]) {
    for (let dy = -4; dy <= 4; dy += 1) {
      for (let dx = -4; dx <= 4; dx += 1) {
        const t = map.offset(middle, dx, dy, 0);
        if (t >= 0 && off(t) === want && ctx.readers.pathing.passable(t, 'flier', { openSky: true }) && ctx.readers.pathing.lineOfFire(t, middle)) return t;
      }
    }
  }
  return -1;
}

/** It goes to the thing it means to burn and breathes on it; false once there is nothing more to do about it. It waits for whoever stands on it. */
export function burnIt(b: Beast): boolean {
  const { ctx, visit, pos, H } = b;
  const burn = visit.burn;
  if (burn === undefined) return false;
  const { entities } = ctx.world;
  const over = (): false => {
    delete visit.burn;
    visit.burnt = (visit.burnt ?? 0) + 1;
    return false;
  };
  const there = burn.what === 'building' ? entities.get(burn.id, C.Building)?.state === 'built' : burn.tiles.some((t) => cropOn(ctx, t));
  if (!there || wetWeather(ctx)) return over();
  if (pos !== burn.stand) {
    H.behaviorState = 'burn';
    return goTo(b, burn.stand) === 'unreachable' ? over() : true;
  }
  H.behaviorState = 'burn';
  burn.since ??= ctx.tick;
  const clear = burn.tiles.filter((t) => !ctx.readers.entities.at(t).some((id) => entities.kind(id) === 'creature'));
  if (clear.length < burn.tiles.length && burn.what === 'building') return ctx.tick - burn.since < BEAST_BURN_TICKS ? true : over();
  for (const t of clear) ctx.emit({ type: 'TileIgnited', tile: t, dwarfId: 0, set: true });
  const partyId = H.partyId;
  if (clear.length > 0) {
    ctx.emit({ type: 'OutdoorWrecked', partyId, id: b.id, tile: clear[0] as TileIndex, tiles: clear, how: 'alight', what: burn.what,
      buildingId: burn.what === 'building' ? burn.id : 0, buildingType: burn.typeId, number: burn.number, zoneId: burn.what === 'crops' ? burn.id : 0 });
    if (burn.what === 'building') (visit.fires ??= []).push({ since: ctx.tick, tiles: clear, id: burn.id, typeId: burn.typeId, number: burn.number, goods: [] });
  }
  return over();
}

function cropOn(ctx: TickContext, tile: TileIndex): boolean {
  return ctx.readers.has('07') && ctx.readers.of<PlantsReader>('07').cropAt(tile) !== 0;
}

/** The buildings great beasts set alight, once their fires are out: a tile of ash is a building burnt down, none a fire the rain put out. */
export function watchBeastFires(ctx: TickContext): void {
  const { entities, map } = ctx.world;
  for (const partyId of entities.with(C.Party)) {
    const visit = entities.get(partyId, C.Party)?.beast;
    for (const fire of visit?.fires?.slice() ?? []) {
      if (visit === undefined || ctx.tick - fire.since <= 2 * MATERIALS_CADENCE || fire.tiles.some((t) => map.hasFlag(t, TileFlag.Burning))) continue;
      const left = visit.fires?.filter((f) => f !== fire) ?? [];
      if (left.length === 0) delete visit.fires;
      else visit.fires = left;
      if (entities.get(fire.id, C.Building)?.state !== 'built' || !fire.tiles.some((t) => map.hasFlag(t, TileFlag.Ash))) continue;
      ctx.emit({ type: 'OutdoorWrecked', partyId, id: 0, tile: fire.tiles[0] as TileIndex, tiles: fire.tiles, how: 'burned', what: 'building', buildingId: fire.id, buildingType: fire.typeId, number: fire.number, zoneId: 0 });
    }
  }
}

/** Whether one of a squad under orders goes for it. */
export function hunted(ctx: TickContext, beast: EntityId, by: EntityId): boolean {
  return positionOf(by, ctx) >= 0 && ctx.world.entities.has(by, C.Soldier) && ctx.world.services.combat?.targetOf(by) === beast;
}
