import { C, ItemFlag, type Equipment } from '@core/components';
import { TileKind, type Map3D } from '@core/map3d';
import type { PathingReader } from '@core/readers';
import type { RngStream } from '@core/rng';
import type { TickContext } from '@core/system';
import type { Civ, Edge, EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';
import { ARRIVAL_SPREAD } from '@systems/threats/constants';
import { findEdgeTiles } from '@systems/threats/parties';
import { CARAVAN_GAP_SEARCH_TILES, GUARDS_BASE, GUARDS_PER_PERIL, MERCHANTS_MAX, MERCHANTS_MIN, PACK_VALUE, RARE_GOODS_REP } from './constants';
import { CARAVAN_BUNDLE_UNITS } from './constants';
import type { ActiveCaravan } from './state';
import type { PlannedGood } from './goods';

export function emptyEquipment(): Equipment {
  return {
    weapon: 0, shield: 0,
    armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 },
    clothing: { body: 0, legs: 0, feet: 0, over: 0 }, quiver: 0,
  };
}

/** What a caravan's guard has on and in hand, by his people; the guards of their settlements the same (27 § The fight, *The steading*). */
export function guardGear(civ: Civ, reputation: number): readonly { item: string; material: string; count?: number; slot: 'weapon' | 'shield' | 'head' | 'body' | 'quiver' | 'ammo' }[] {
  if (civ === 'mountainhome') {
    const metal = reputation >= RARE_GOODS_REP ? 'steel' : 'iron';
    return [
      { item: 'axe', material: metal, slot: 'weapon' },
      { item: 'helm', material: metal, slot: 'head' },
      { item: 'mail_shirt', material: metal, slot: 'body' },
      { item: 'shield', material: metal, slot: 'shield' },
    ];
  }
  if (civ === 'wildwood') return [
    { item: 'bow', material: 'yew', slot: 'weapon' },
    { item: 'arrow', material: 'oak', count: 30, slot: 'ammo' },
    { item: 'dagger', material: 'iron', slot: 'ammo' },
    { item: 'leather_jerkin', material: 'leather', slot: 'body' },
  ];
  return [
    { item: 'spear', material: 'iron', slot: 'weapon' },
    { item: 'cap', material: 'leather', slot: 'head' },
    { item: 'leather_jerkin', material: 'leather', slot: 'body' },
    { item: 'buckler', material: 'oak', slot: 'shield' },
  ];
}

function equipGuard(ctx: TickContext, id: EntityId, tile: TileIndex, civ: Civ, reputation: number): void {
  const eq = emptyEquipment();
  const types = ctx.registry.table('items');
  const materials = ctx.registry.table('materials');
  for (const kit of guardGear(civ, reputation)) {
    if (!types.has(kit.item) || !materials.has(kit.material)) continue;
    const item = ctx.spawn.item(types.index(kit.item), materials.index(kit.material), tile, kit.count ?? 1, 1, ItemFlag.Merchant);
    if (item === 0) continue;
    ctx.world.services.items?.attachToCarrier(item, id);
    ctx.world.services.items?.setOwner(item, id);
    if (kit.slot === 'weapon') eq.weapon = item;
    else if (kit.slot === 'shield') eq.shield = item;
    else if (kit.slot === 'head') eq.armor.head = item;
    else if (kit.slot === 'body') eq.armor.body = item;
    else if (kit.slot === 'quiver') eq.quiver = item;
  }
  ctx.world.entities.add(id, C.Equipment, eq);
}

export function caravanGuardCount(peril: number, twilightPass: boolean): number {
  return GUARDS_BASE + peril * GUARDS_PER_PERIL + (twilightPass ? 1 : 0);
}

/** One pack animal per `PACK_VALUE` marks of goods; extra goods ride on those. */
export function packAnimalsFor(planned: readonly PlannedGood[]): number {
  const value = planned.reduce((sum, good) => sum + (good.extra ? 0 : good.value), 0);
  return Math.max(1, Math.ceil(value / PACK_VALUE));
}

/**
 * 20 § Movement step 2: whether a walker on the surface of `edge` reaches any of `tiles` (the edge
 * tiles a caravan may arrive on, as step 1 picks them). A depot no caravan from its civilization's
 * edge reaches is one it waits for in vain.
 */
export function edgeReaches(map: Map3D, pathing: PathingReader, edge: Edge, tiles: readonly TileIndex[]): boolean {
  if (tiles.length === 0) return false;
  return findEdgeTiles(map, edge, 1, ARRIVAL_SPREAD, (t) => pathing.passable(t, 'walker') && tiles.some((d) => pathing.reachable(t, d, 'walker'))).length > 0;
}

/** Every surface floor tile of `edge`, the tiles step 1 may arrive on (20 § Movement step 6). */
export function edgeSurface(map: Map3D, edge: Edge): TileIndex[] {
  const out: TileIndex[] = [];
  const n = edge === 'n' || edge === 's' ? map.w : map.h;
  for (let k = 0; k < n; k += 1) {
    const x = edge === 'w' ? 0 : edge === 'e' ? map.w - 1 : k;
    const y = edge === 'n' ? 0 : edge === 's' ? map.h - 1 : k;
    const t = map.index(x, y, map.columnSurfaceZ(x, y));
    if (map.kindAt(t) === TileKind.Floor) out.push(t);
  }
  return out;
}

/** Where a caravan's way to a depot breaks: its last tile toward the depot, and the depot's side of the gap. */
export interface WayGap {
  /** The tile a walker from the caravan's tiles reaches that lies nearest the depot. */
  readonly tile: TileIndex;
  /** The tile of the depot's own walkable area nearest that one: the gap's other side. */
  readonly depotSide: TileIndex;
}

/** A tile the gap search never crosses: rock, a tree, a boulder, a fortification. */
function solid(kind: TileKind): boolean {
  return kind === TileKind.Wall || kind === TileKind.Tree || kind === TileKind.Boulder || kind === TileKind.Fortification;
}

/**
 * 20 § Movement step 6, the gap: a search outward from the depot's tiles (26 neighbours, ring by
 * ring) until a ring holds tiles walkers share with one of `from` (the caravan's tiles). It walks any
 * walkable tile, and crosses a tile no walker stands on (air, deep water, a blocking building) only
 * level or down, never through rock and never up into the sky. Of that ring's tiles, the one nearest
 * the depot in a straight line is the caravan's end of the gap; of the depot's walkable tiles the
 * search passed, the one nearest that end is the other. Null when the caravan reaches the depot, or
 * nothing is found within `CARAVAN_GAP_SEARCH_TILES`.
 */
export function wayGap(map: Map3D, pathing: PathingReader, from: readonly TileIndex[], tiles: readonly TileIndex[], limit = CARAVAN_GAP_SEARCH_TILES): WayGap | null {
  const labels = new Set<number>();
  for (const t of from) {
    const label = pathing.passable(t, 'walker') ? pathing.labelOf(t, 'walker') : 0;
    if (label !== 0) labels.add(label);
  }
  const sources = tiles.filter((t) => pathing.labelOf(t, 'walker') !== 0).sort((a, b) => a - b);
  const first = sources[0];
  if (labels.size === 0 || first === undefined) return null;
  if (sources.some((t) => labels.has(pathing.labelOf(t, 'walker')))) return null;
  const home = pathing.labelOf(first, 'walker');
  const d2 = (a: TileIndex, b: TileIndex): number => {
    const dx = map.xOf(a) - map.xOf(b);
    const dy = map.yOf(a) - map.yOf(b);
    const dz = map.zOf(a) - map.zOf(b);
    return dx * dx + dy * dy + dz * dz;
  };
  /** The tile of `among` nearest any of `to` in a straight line, ties to the lowest index. */
  const nearest = (among: readonly TileIndex[], to: readonly TileIndex[]): TileIndex => {
    let best = among[0] as TileIndex;
    let bestD = Infinity;
    for (const t of among) {
      let d = Infinity;
      for (const u of to) d = Math.min(d, d2(t, u));
      if (d < bestD || (d === bestD && t < best)) { best = t; bestD = d; }
    }
    return best;
  };
  const seen = new Set<TileIndex>(sources);
  const homeSide: TileIndex[] = sources.slice();
  let frontier: TileIndex[] = sources;
  let visited = 0;
  const around: TileIndex[] = [];
  while (frontier.length > 0 && visited < limit) {
    const next: TileIndex[] = [];
    const found: TileIndex[] = [];
    for (let k = 0; k < frontier.length && visited < limit; k += 1) {
      const cur = frontier[k] as TileIndex;
      visited += 1;
      const z = map.zOf(cur);
      around.length = 0;
      map.neighbors26(cur, around);
      for (let n = 0; n < around.length; n += 1) {
        const j = around[n] as TileIndex;
        if (seen.has(j)) continue;
        const walkable = pathing.passable(j, 'walker');
        if (!walkable && (solid(map.kindAt(j)) || map.zOf(j) > z)) continue;
        seen.add(j);
        const label = walkable ? pathing.labelOf(j, 'walker') : 0;
        if (labels.has(label)) found.push(j);
        else {
          if (label === home) homeSide.push(j);
          next.push(j);
        }
      }
    }
    if (found.length > 0) {
      const tile = nearest(found, sources);
      return { tile, depotSide: nearest(homeSide, [tile]) };
    }
    frontier = next;
  }
  return null;
}

/**
 * 20 § Movement step 1 (T-519): the members' edge tiles, each one from which a walker reaches a
 * depot, or, with no depot reachable from the edge, the first edge tile. A member that arrived in a
 * pocket of the edge that walks nowhere held the caravan's walk to the depot for good.
 */
function arrivalTiles(ctx: TickContext, edge: Edge, count: number): TileIndex[] {
  const map = ctx.world.map;
  const pathing = ctx.readers.pathing;
  const buildings = ctx.readers.of<BuildingsReader>('14');
  const depots = buildings.depots().map((id) => buildings.get(id)?.footprint ?? []).filter((fp) => fp.length > 0);
  const reachesDepot = (t: TileIndex): boolean => pathing.passable(t, 'walker') && depots.some((fp) => fp.some((d) => pathing.reachable(t, d, 'walker')));
  const toDepot = depots.length > 0 ? findEdgeTiles(map, edge, count, ARRIVAL_SPREAD, reachesDepot) : [];
  if (toDepot.length > 0) return toDepot;
  const first = findEdgeTiles(map, edge, 1)[0] as TileIndex;
  return findEdgeTiles(map, edge, count, ARRIVAL_SPREAD, (t) => t === first || pathing.reachable(t, first, 'walker'));
}

export function spawnCaravan(ctx: TickContext, civ: Civ, edge: Edge, peril: number, twilightPass: boolean, reputation: number, planned: readonly PlannedGood[], rng: RngStream, furs?: 'first' | 'again'): ActiveCaravan {
  const merchants = rng.int(MERCHANTS_MIN, MERCHANTS_MAX);
  const guards = caravanGuardCount(peril, twilightPass);
  const animals = packAnimalsFor(planned);
  const tiles = arrivalTiles(ctx, edge, merchants + guards + animals);
  const edgeTile = tiles[0] as TileIndex;
  const partyId = ctx.world.entities.create('party');
  const party = {
    civ, purpose: 'caravan' as const, members: [] as EntityId[], leaderId: 0,
    state: 'toDepot', goalTile: 0, goalEntity: 0, arrivedTick: ctx.tick, stateSince: ctx.tick,
    loot: [] as EntityId[], edge, size: merchants + guards + animals,
  };
  ctx.world.entities.add(partyId, C.Party, party);
  const species = ctx.registry.table('creatures');
  const speciesId = civ === 'mountainhome' ? 'dwarf' : civ === 'hillfolk' ? 'human' : 'elf';
  const memberFaction = `trader:${civ}`;
  const merchantIds: EntityId[] = [];
  const guardIds: EntityId[] = [];
  const animalIds: EntityId[] = [];
  for (let i = 0; i < merchants + guards + animals; i += 1) {
    const speciesName = i < merchants + guards ? speciesId : civ === 'wildwood' ? 'wildwood_bearer' : 'mule';
    const id = ctx.spawn.creature(species.index(speciesName), tiles[i] ?? edgeTile, memberFaction);
    party.members.push(id);
    const member = furs === undefined ? undefined : ctx.world.entities.get(id, C.Creature);
    if (member !== undefined) ctx.world.entities.add(id, C.Creature, { ...member, furs: true });
    if (i === 0) party.leaderId = id;
    if (i < merchants) {
      merchantIds.push(id);
      ctx.world.entities.add(id, C.Merchant, { partyId, goods: [] });
    } else if (i < merchants + guards) {
      guardIds.push(id);
      equipGuard(ctx, id, tiles[i] ?? edgeTile, civ, reputation);
    } else {
      animalIds.push(id);
      ctx.world.entities.add(id, C.Container, { contents: [], capacity: Number.MAX_SAFE_INTEGER, classId: 'wagon' });
    }
  }
  const goods: EntityId[] = [];
  const itemTypes = ctx.registry.table<{ id: string; stack: number }>('items');
  const pine = ctx.registry.table('materials').index('pine');
  const putStacks = (type: number, material: number, count: number, holder: EntityId): void => {
    const stack = itemTypes.byIndex(type)?.stack ?? 1;
    let remaining = count;
    while (remaining > 0) {
      const units = Math.min(remaining, stack);
      // The merchants' from the start: hauling never looks at them.
      const id = ctx.spawn.item(type, material, { containerId: holder }, units, 1, ItemFlag.Merchant);
      if (id !== 0) goods.push(id);
      remaining -= units;
    }
  };
  for (let i = 0; i < planned.length; i += 1) {
    const good = planned[i] as PlannedGood;
    const carrier = animalIds[i % animalIds.length] as EntityId;
    if (good.species !== undefined) {
      for (let n = 0; n < good.count; n += 1) {
        const cage = ctx.spawn.item(good.type, good.material, { containerId: carrier }, 1, 1, ItemFlag.Merchant);
        if (cage === 0) continue;
        const occupant = ctx.spawn.creature(good.species, edgeTile, memberFaction);
        const creature = ctx.world.entities.get(occupant, C.Creature);
        if (creature) ctx.world.entities.add(occupant, C.Creature, { ...creature, cagedIn: cage });
        const from = ctx.world.services.movement?.tileOf(occupant) ?? edgeTile;
        ctx.world.services.spatial?.remove(occupant, from);
        ctx.world.entities.remove(occupant, C.Position);
        ctx.world.entities.add(occupant, C.Tame, {
          pastureId: 0, condition: 0,
          trained: civ === 'wildwood' && species.idOf(good.species) === 'bear' ? 'war'
            : civ === 'wildwood' && species.idOf(good.species) === 'dog' ? 'hunting' : 'none',
          assignedTo: 0, pregnantUntil: 0,
          lastProductTick: {}, juvenileUntil: 0, slaughter: false, petOf: 0, noBreed: false,
        });
        ctx.world.services.items?.setOccupant?.(cage, occupant);
        goods.push(cage);
      }
      continue;
    }
    if (good.container) {
      const key = itemTypes.idOf(good.type);
      const unitsPerContainer = good.units ?? CARAVAN_BUNDLE_UNITS[key] ?? good.count;
      let remaining = good.count;
      while (remaining > 0) {
        const packageId = ctx.spawn.item(good.container, pine, { containerId: carrier }, 1, 1, ItemFlag.Merchant);
        if (packageId === 0) break;
        goods.push(packageId);
        const units = Math.min(remaining, unitsPerContainer);
        putStacks(good.type, good.material, units, packageId);
        remaining -= units;
      }
    } else {
      putStacks(good.type, good.material, good.count, carrier);
    }
    if (good.companion) putStacks(good.companion.type, good.companion.material, good.companion.count, carrier);
  }
  ctx.emit({ type: 'CaravanArrived', civ, merchants: merchantIds, guards: guardIds, animals: animalIds, partyId, ...(furs === 'first' ? { furs: true } : {}) });
  return {
    partyId, civ, state: 'toDepot', depotId: 0, edgeTile, arrivedTick: ctx.tick,
    stateSince: ctx.tick, merchants: merchantIds, guards: guardIds, animals: animalIds,
    goods, dead: [], destinations: {}, boughtValue: 0, soldValue: 0, attacked: false, lost: false,
  };
}
