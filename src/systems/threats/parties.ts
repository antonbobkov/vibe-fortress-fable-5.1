/**
 * Party composition, edge arrival, and trickle spawning.
 * `02-systems/18-threats-monsters-and-raids.md` § Party composition, § Arrival and warning,
 * `03-content/threat-schedules.md` § Party composition.
 */

import type { KeptArtifact } from '@core/artifacts';
import { yearOf } from '@core/calendar';
import { C, ItemFlag, type PartyAim, type Rune } from '@core/components';
import type { EntityStore } from '@core/entities';
import type { GameEvent } from '@core/events';
import { TileFlag, TileKind, type Map3D } from '@core/map3d';
import type { Registry } from '@core/registry';
import type { RngStream } from '@core/rng';
import type { ItemsApi } from '@core/system';
import type { Edge, EntityId, TileIndex } from '@core/types';
import { BONECALLER_RUNE, HEXER_RUNE } from '@systems/magic/constants';
import { MILLI } from '@systems/magic/rune';
import { POWDER_KEG_ITEM } from '@systems/terrain/api';
import { seaAlongEdge } from '@systems/terrain/shore';
import { ARRIVAL_SPREAD, ARRIVAL_TICKS, BONECALLER_DEAD_BODIES, BONECALLER_DEAD_PERIL, BONECALLER_FIRST_YEAR, BONECALLER_PERIL, BONECALLERS_PER_RAID, BONECALLERS_PER_SIEGE, CALL_GEAR_TIER, CALL_SKILL_LEAD, HEXER_FIRST_YEAR, HEXERS_PER_RAID, HEXERS_PER_SIEGE, LADDERS_RAID, LADDERS_SIEGE, MORALE_START, POWDER_KEGS_RAID, POWDER_KEGS_SIEGE } from './constants';
import { assignHostileSkills, bestCombatSkill, calculateGearTier, equipHostileCreature } from './gear';
import { holdsTruce } from './aims';
import { layCaptainArt } from './captain-art';
import type { PendingSpawnState } from './state';

export interface ThreatWorldLike {
  entities: EntityStore;
  services: {
    items?: ItemsApi | null;
    spawn: {
      creature(species: number, at: number, faction: string): EntityId;
      item(type: number, material: number, at: number, count?: number, quality?: number): EntityId;
    };
  };
  emit(event: GameEvent): void;
  map: Map3D;
  readers?: { pathing?: { passable(tile: TileIndex, cls: 'walker'): boolean } };
}

/** 18 § Siege breakers: the trollkin who carry a ram. */
const RAM_CREW = 2;
/** 18 § Siege breakers (T-824): the sappers a party brings (the `sapper` row's Members). */
const SAPPER_CREW = 2;
/** 18 § Siege breakers (T-825): the rockgnaw and its driver. */
const ROCKGNAW_CREW: readonly PlannedMember[] = [
  { role: 'driver', species: 'gloam_driver', isCaptain: false },
  { role: 'rockgnaw', species: 'rockgnaw', isCaptain: false },
];

/** 18 § Siege breakers (T-826): the powder crew, its blaster and the porter who carries its kegs. */
/** The material a porter's kegs are of (`fill_powder_keg`'s output). */
const KEG_MATERIAL = 'blasting_powder';
const POWDER_CREW: readonly PlannedMember[] = [
  { role: 'blaster', species: 'gloam_blaster', isCaptain: false },
  { role: 'porter', species: 'gloam_warrior', isCaptain: false },
];

export interface PlannedMember {
  role: string;
  species: string;
  isCaptain: boolean;
}

/**
 * 25 § Hexers: how many hexers come on top of a party's size. A raid brings `HEXERS_PER_RAID` and a
 * siege `HEXERS_PER_SIEGE` from the year `HEXER_FIRST_YEAR` names for the peril; none before it,
 * at a peril it does not name, or in any other kind of party.
 */
export function hexerCount(kind: string, peril: number, year: number): number {
  const from = HEXER_FIRST_YEAR[peril];
  if (from === undefined || year < from) return 0;
  return kind === 'raid' ? HEXERS_PER_RAID : kind === 'siege' ? HEXERS_PER_SIEGE : 0;
}

/**
 * 25 § Hexers, The bone-caller: how many come on top of a party's size: with a raid or a siege, at
 * schedule peril `BONECALLER_PERIL` from year `BONECALLER_FIRST_YEAR`, or sooner, from schedule peril
 * `BONECALLER_DEAD_PERIL`, to a hall with `BONECALLER_DEAD_BODIES` `bodies` in the open; none otherwise. No draw.
 */
export function bonecallerCount(kind: string, peril: number, year: number, bodies = 0): number {
  const drawn = peril >= BONECALLER_DEAD_PERIL && bodies >= BONECALLER_DEAD_BODIES;
  if (year < BONECALLER_FIRST_YEAR || (peril < BONECALLER_PERIL && !drawn)) return 0;
  return kind === 'raid' ? BONECALLERS_PER_RAID : kind === 'siege' ? BONECALLERS_PER_SIEGE : 0;
}

/**
 * Calculates composition of party members:
 * Fractions of size by role; remainder after rounding goes to warriors.
 * Captain is added on top of size for raids and sieges, and so are hexers (`hexerCount`), the breakers and,
 * after every other, the bone-callers (`bonecallerCount`, or `callers` when the warning settled it).
 */
export function calculatePartyComposition(
  kind: string,
  size: number,
  renown: number,
  peril: number,
  isTwilightPass = false,
  year = 1,
  breakers: readonly string[] = [],
  callers = bonecallerCount(kind, peril, year),
): PlannedMember[] {
  const members: PlannedMember[] = [];

  if (kind === 'thief') {
    const count = isTwilightPass ? 2 : size;
    for (let i = 0; i < count; i++) {
      members.push({ role: 'thief', species: 'gloam_snatcher', isCaptain: false });
    }
    return members;
  }

  if (kind === 'bandits') {
    for (let i = 0; i < size; i++) {
      members.push({ role: 'warriors', species: 'hillfolk_bandit', isCaptain: false });
    }
    return members;
  }

  if (kind === 'ambush') {
    const archersCount = Math.round(size * 0.40);
    const warriorsCount = Math.max(0, size - archersCount);
    for (let i = 0; i < archersCount; i++) {
      members.push({ role: 'archers', species: 'gloam_archer', isCaptain: false });
    }
    for (let i = 0; i < warriorsCount; i++) {
      members.push({ role: 'warriors', species: 'gloam_warrior', isCaptain: false });
    }
    return members;
  }

  if (kind === 'raid') {
    const archersCount = Math.round(size * 0.30);
    const warriorsCount = Math.max(0, size - archersCount);
    // Captain is added on top!
    members.push({ role: 'captain', species: 'gloam_captain', isCaptain: true });
    for (let i = 0; i < archersCount; i++) {
      members.push({ role: 'archers', species: 'gloam_archer', isCaptain: false });
    }
    for (let i = 0; i < warriorsCount; i++) {
      members.push({ role: 'warriors', species: 'gloam_warrior', isCaptain: false });
    }
    pushHexers(members, kind, peril, year);
    // 18 § Siege breakers: where no siege comes, a late raid brings the ram's trollkin pair on top, last.
    if (breakers.includes('ram')) {
      for (let i = 0; i < RAM_CREW; i++) members.push({ role: 'ram', species: 'trollkin', isCaptain: false });
    }
    pushPicklock(members, breakers);
    pushSappers(members, breakers);
    pushRockgnaw(members, breakers);
    pushPowder(members, breakers);
    pushSiegeKit(members, breakers, LADDERS_RAID);
    pushBonecallers(members, callers);
    return members;
  }

  if (kind === 'siege') {
    const archersCount = Math.round(size * 0.30);
    const warriorsCount = Math.max(0, size - archersCount);
    const captainCount = 1 + Math.floor(size / 20);
    const trollkinCount = peril === 3
      ? Math.min(6, Math.floor(2 + renown / 15))
      : Math.min(8, Math.floor(3 + renown / 12));

    for (let i = 0; i < captainCount; i++) {
      members.push({ role: 'captain', species: 'gloam_captain', isCaptain: true });
    }
    // 18 § Siege breakers: two of the siege's trollkin carry its ram.
    const ram = breakers.includes('ram') ? Math.min(RAM_CREW, trollkinCount) : 0;
    for (let i = 0; i < trollkinCount; i++) {
      members.push({ role: i < ram ? 'ram' : 'warriors', species: 'trollkin', isCaptain: false });
    }
    for (let i = 0; i < archersCount; i++) {
      members.push({ role: 'archers', species: 'gloam_archer', isCaptain: false });
    }
    for (let i = 0; i < warriorsCount; i++) {
      members.push({ role: 'warriors', species: 'gloam_warrior', isCaptain: false });
    }
    pushHexers(members, kind, peril, year);
    pushPicklock(members, breakers);
    pushSappers(members, breakers);
    pushRockgnaw(members, breakers);
    pushPowder(members, breakers);
    pushSiegeKit(members, breakers, LADDERS_SIEGE);
    pushBonecallers(members, callers);
    return members;
  }

  return members;
}

/**
 * 18 § Siege breakers, ladders and the catapult: a party's ladder crews (two warriors to a ladder)
 * and its catapult with the two who work it come on top of its size, last.
 */
function pushSiegeKit(members: PlannedMember[], breakers: readonly string[], ladders: number): void {
  if (breakers.includes('ladder')) {
    for (let i = 0; i < 2 * ladders; i++) members.push({ role: 'ladder', species: 'gloam_warrior', isCaptain: false });
  }
  if (breakers.includes('engine')) {
    members.push({ role: 'engine', species: 'gloam_catapult', isCaptain: false });
    for (let i = 0; i < 2; i++) members.push({ role: 'engineer', species: 'gloam_warrior', isCaptain: false });
  }
}

/** 18 § Siege breakers (T-824): a party's sappers come on top of its size, after its picklock. */
function pushSappers(members: PlannedMember[], breakers: readonly string[]): void {
  if (!breakers.includes('sapper')) return;
  for (let i = 0; i < SAPPER_CREW; i++) members.push({ role: 'sapper', species: 'gloam_sapper', isCaptain: false });
}

/** 18 § Siege breakers (T-825): a party's rockgnaw and its driver come on top of its size, last, the driver first. */
function pushRockgnaw(members: PlannedMember[], breakers: readonly string[]): void {
  if (breakers.includes('rockgnaw')) members.push(...ROCKGNAW_CREW.map((m) => ({ ...m })));
}

/** 18 § Siege breakers (T-826): a party's powder crew comes on top of its size, last, the blaster first. */
function pushPowder(members: PlannedMember[], breakers: readonly string[]): void {
  if (breakers.includes('powder')) members.push(...POWDER_CREW.map((m) => ({ ...m })));
}

/** 18 § Siege breakers (T-823): a party's picklock comes on top of its size, last, after its hexers and a ram's pair. */
function pushPicklock(members: PlannedMember[], breakers: readonly string[]): void {
  if (breakers.includes('picklock')) members.push({ role: 'picklock', species: 'gloam_picklock', isCaptain: false });
}

/** Hexers come last, so every other member arrives on the tile and draws the gear it did before. */
function pushHexers(members: PlannedMember[], kind: string, peril: number, year: number): void {
  for (let i = 0; i < hexerCount(kind, peril, year); i++) {
    members.push({ role: 'hexer', species: 'gloam_hexer', isCaptain: false });
  }
}

/** Bone-callers come after everyone, breakers too, so every other member comes when and as it would without them. */
function pushBonecallers(members: PlannedMember[], callers: number): void {
  for (let i = 0; i < callers; i++) {
    members.push({ role: 'bonecaller', species: 'gloam_bonecaller', isCaptain: false });
  }
}

/** The edges whose sea `findEdgeTiles` looks for. */
const SEA_SCAN_EDGES: readonly Edge[] = ['n', 'e', 's', 'w'];

/**
 * Finds walkable outdoor tiles along the given map edge, spaced by `spread`. On a map with the sea
 * (along any edge, `seaAlongEdge`) only the dry ones count: arrivals come in over a land edge (02
 * `civEdges`), never where the sea reaches round its corner, nor on its bed.
 */
export function findEdgeTiles(
  map: Map3D,
  edge: Edge,
  count: number,
  spread = ARRIVAL_SPREAD,
  given?: (tile: TileIndex) => boolean,
): TileIndex[] {
  const candidates: TileIndex[] = [];
  const width = map.w;
  const height = map.h;
  // Whether the map has the sea, asked only once a wet tile is met, so a map without one pays nothing.
  let sea: boolean | null = null;
  const wetSea = (t: TileIndex): boolean => map.fluidLevelAt(t) > 0 && (sea ??= SEA_SCAN_EDGES.some((e) => seaAlongEdge(map, e)));
  const accepts = (t: TileIndex): boolean => !wetSea(t) && (given?.(t) ?? true);

  if (edge === 'n') {
    for (let x = 0; x < width; x += spread) {
      const z = map.columnSurfaceZ(x, 0);
      const t = map.index(x, 0, z);
      if (map.kindAt(t) === TileKind.Floor && accepts(t)) candidates.push(t);
    }
  } else if (edge === 's') {
    for (let x = 0; x < width; x += spread) {
      const z = map.columnSurfaceZ(x, height - 1);
      const t = map.index(x, height - 1, z);
      if (map.kindAt(t) === TileKind.Floor && accepts(t)) candidates.push(t);
    }
  } else if (edge === 'w') {
    for (let y = 0; y < height; y += spread) {
      const z = map.columnSurfaceZ(0, y);
      const t = map.index(0, y, z);
      if (map.kindAt(t) === TileKind.Floor && accepts(t)) candidates.push(t);
    }
  } else if (edge === 'e') {
    for (let y = 0; y < height; y += spread) {
      const z = map.columnSurfaceZ(width - 1, y);
      const t = map.index(width - 1, y, z);
      if (map.kindAt(t) === TileKind.Floor && accepts(t)) candidates.push(t);
    }
  }

  // If no candidates found with spread, try without spread
  if (candidates.length === 0) {
    if (edge === 'n' || edge === 's') {
      const y = edge === 'n' ? 0 : height - 1;
      for (let x = 0; x < width; x++) {
        const z = map.columnSurfaceZ(x, y);
        const t = map.index(x, y, z);
        if (map.kindAt(t) === TileKind.Floor && accepts(t)) candidates.push(t);
      }
    } else {
      const x = edge === 'w' ? 0 : width - 1;
      for (let y = 0; y < height; y++) {
        const z = map.columnSurfaceZ(x, y);
        const t = map.index(x, y, z);
        if (map.kindAt(t) === TileKind.Floor && accepts(t)) candidates.push(t);
      }
    }
  }

  if (candidates.length === 0) {
    // Legacy callers keep their corner fallback; a constrained arrival may have no entry.
    const corner = map.index(0, 0, map.columnSurfaceZ(0, 0));
    return accepts(corner) ? new Array(count).fill(corner) : [];
  }

  const result: TileIndex[] = [];
  for (let i = 0; i < count; i++) {
    result.push(candidates[i % candidates.length] as TileIndex);
  }
  return result;
}

/**
 * Where one bound for `tile` of the edge comes in: the tile, or, with something built on it that nobody can stand in
 * (a troll's stones, a wall), the nearest ground on its level that he can (the lowest index on a tie).
 */
export function arrivalGround(world: ThreatWorldLike, tile: TileIndex): TileIndex {
  const { map } = world;
  const pathing = world.readers?.pathing;
  const built = (map.buildingAtTile(tile) !== 0 || map.kindAt(tile) === TileKind.Wall) && !map.hasFlag(tile, TileFlag.Burning);
  if (pathing === undefined || !built || pathing.passable(tile, 'walker')) return tile;
  const { x, y, z } = map.unpack(tile);
  for (let r = 1; r <= ARRIVAL_SPREAD * 2; r += 1) {
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += Math.abs(dy) === r ? 1 : 2 * r) {
        if (map.inBounds(x + dx, y + dy, z) && pathing.passable(map.index(x + dx, y + dy, z), 'walker')) return map.index(x + dx, y + dy, z);
      }
    }
  }
  return tile;
}

/** The porter's powder kegs (`powder_keg` of `blasting_powder`), carried as its kit is: foreign, owned by it. */
function carryKegs(world: ThreatWorldLike, registry: Registry, carrier: EntityId, tile: TileIndex, count: number): void {
  const type = registry.table<{ id: string }>('items').index(POWDER_KEG_ITEM);
  const material = registry.table<{ id: string }>('materials').index(KEG_MATERIAL);
  if (type <= 0 || material < 0) return;
  for (let i = 0; i < count; i++) {
    const id = world.services.spawn.item(type, material, tile, 1, 1);
    if (id === 0) continue;
    world.services.items?.setFlag(id, ItemFlag.Foreign, true);
    world.services.items?.attachToCarrier(id, carrier);
    world.services.items?.setOwner(id, carrier);
  }
}

/**
 * Spawns a single hostile creature member and attaches it to its party. `artifact`: what a captain
 * carries (18 § Artifacts in captains' hands).
 */
export function spawnHostileMember(
  world: ThreatWorldLike,
  registry: Registry,
  rng: RngStream,
  partyId: EntityId,
  species: string,
  role: string,
  tile: TileIndex,
  tier: number,
  isCaptain: boolean,
  artifact?: KeptArtifact,
): EntityId {
  const speciesTable = registry.table<{ id: string; flags?: { stealth?: boolean } }>('creatures');
  const speciesIdx = speciesTable.index(species);
  const faction = species.startsWith('hillfolk') ? 'hostile:hillfolk' : 'hostile:gloam';

  const creatureId = world.services.spawn.creature(speciesIdx, tile, faction);
  if (creatureId === 0) return 0;

  // Add Hostile component
  const partyComp = world.entities.get(partyId, C.Party);
  const isAmbush = partyComp?.purpose === 'ambush';
  const revealed = isAmbush && partyComp.ambushSprung === true;
  const spRow = speciesTable.byIndex(speciesIdx);
  const hasStealth = !revealed && (isAmbush || spRow?.flags?.stealth === true || role === 'thief');
  world.entities.add(creatureId, C.Hostile, {
    partyId,
    role,
    behaviorState: 'approach',
    stealthed: hasStealth,
    spotted: revealed,
    breakingDoorId: 0,
    breakingSince: 0,
    ...(holdsTruce(partyComp) ? { quiet: true as const } : {}),
  });
  // 18 § What an old hall is worth: a captain who calls somebody out has a name himself.
  const caller = isCaptain && holdsTruce(partyComp) && partyComp.captainIds === undefined ? partyComp.aim : undefined;
  if (caller !== undefined) {
    const creature = world.entities.get(creatureId, C.Creature);
    if (creature !== undefined) world.entities.add(creatureId, C.Creature, { ...creature, name: caller.captain });
  }

  // Assign skills and equipment: his is the best they have, and he has practised for the one he comes for.
  const gearTier = caller === undefined ? tier : CALL_GEAR_TIER;
  assignHostileSkills(world.entities, registry, creatureId, gearTier, isCaptain, caller === undefined ? 0 : bestCombatSkill(world.entities, registry, caller.dwarfId) + CALL_SKILL_LEAD);
  equipHostileCreature(world, registry, rng, creatureId, tile, role, gearTier, isCaptain,
    artifact === undefined ? null : layCaptainArt(world, registry, creatureId, artifact, gearTier));
  // 25 § Hexers: a hexer carries `HEXER_RUNE` and no vials, and its rune never comes back.
  if (role === 'hexer') world.entities.add<Rune>(creatureId, C.Rune, { current: HEXER_RUNE * MILLI });
  if (role === 'bonecaller') world.entities.add<Rune>(creatureId, C.Rune, { current: BONECALLER_RUNE * MILLI });
  // 18 § Siege breakers (T-826): the powder crew's porter carries its kegs, a raid's one and a siege's two.
  if (role === 'porter') carryKegs(world, registry, creatureId, tile, partyComp?.purpose === 'siege' ? POWDER_KEGS_SIEGE : POWDER_KEGS_RAID);

  // Add to party members
  if (partyComp) {
    partyComp.members.push(creatureId);
    if (isCaptain) (partyComp.captainIds ??= []).push(creatureId);
    if (partyComp.leaderId === 0 || isCaptain) {
      partyComp.leaderId = creatureId;
    }
  }

  world.emit({
    type: 'HostileSpawned',
    id: creatureId,
    partyId,
  });

  return creatureId;
}

/**
 * Spawns a hostile party, emitting RaidArrived and scheduling member trickling over ARRIVAL_TICKS.
 * The makeup (trollkin, hexers) reads the schedule peril (18 § Schedule peril); the gear tier reads
 * the region's `peril`. `artifact` is the first captain's; a party without a captain leaves it.
 * `warnedCaller`: its warning named a bone-caller, who comes whatever has changed since.
 */
export function arriveParty(
  world: ThreatWorldLike,
  registry: Registry,
  rng: RngStream,
  kind: string,
  civ: string,
  size: number,
  edge: Edge,
  currentTick: number,
  renown: number,
  peril: number,
  isTwilightPass: boolean,
  schedulePeril = peril,
  breakers: readonly string[] = [],
  artifact?: KeptArtifact,
  warnedCaller = false,
  aim?: PartyAim,
): { partyId: EntityId; pendingSpawns: PendingSpawnState[] } {
  const partyId = world.entities.create('party');
  world.entities.add(partyId, C.Party, {
    civ,
    purpose: kind as 'thief' | 'bandits' | 'ambush' | 'raid' | 'siege' | 'restless',
    members: [],
    leaderId: 0,
    state: 'approach',
    goalTile: 0,
    goalEntity: 0,
    arrivedTick: currentTick,
    stateSince: currentTick,
    loot: [],
    edge,
    size,
    ...(MORALE_START[kind] !== undefined ? { morale: MORALE_START[kind] } : {}),
    ...(kind === 'ambush' ? { ambushSprung: false } : {}),
    ...(breakers.length > 0 ? { breakers: breakers.slice() } : {}),
    ...(aim === undefined ? {} : { aim: { ...aim } }),
  });

  const year = yearOf(currentTick);
  const callers = warnedCaller ? bonecallerCount(kind, BONECALLER_PERIL, BONECALLER_FIRST_YEAR) : bonecallerCount(kind, schedulePeril, year);
  const planned = calculatePartyComposition(kind, size, renown, schedulePeril, isTwilightPass, year, breakers, callers);
  const tiles = findEdgeTiles(world.map, edge, planned.length);

  if (kind !== 'ambush') {
    world.emit({
      type: 'RaidArrived',
      partyId,
      kind,
      size,
      tile: tiles[0],
      edge,
      ...(aim === undefined ? {} : { aim: aim.kind }),
    });
  }

  const pendingSpawns: PendingSpawnState[] = [];
  // A bone-caller comes last of all and is not counted in the others' trickle.
  // The first captain is a party's first member, so it is among those that come at once.
  const carrier = planned.findIndex((p) => p.isCaptain);
  const trickling = planned.filter((p) => p.role !== 'bonecaller').length;

  for (let i = 0; i < planned.length; i++) {
    const p = planned[i];
    const tile = tiles[i];
    if (!p || tile === undefined) continue;
    const delay = p.role === 'bonecaller' ? ARRIVAL_TICKS : trickling > 1 ? Math.floor((i * ARRIVAL_TICKS) / trickling) : 0;
    const gearTier = calculateGearTier(peril, kind, p.isCaptain);

    if (delay === 0) {
      spawnHostileMember(world, registry, rng, partyId, p.species, p.role, arrivalGround(world, tile), gearTier, p.isCaptain, i === carrier ? artifact : undefined);
    } else {
      pendingSpawns.push({
        partyId,
        species: p.species,
        role: p.role,
        tile,
        tick: currentTick + delay,
        gearTier,
        isCaptain: p.isCaptain,
      });
    }
  }

  return { partyId, pendingSpawns };
}

/**
 * An entity that is about to be destroyed leaves every party's loot list: an item that
 * rots, burns or is melted in a raider's hands is not loot any more, and no later tick or save may see
 * the party name an id that is gone.
 */
export function forgetDestroyedLoot(entities: EntityStore, id: EntityId): void {
  for (const partyId of entities.with(C.Party)) {
    const party = entities.get(partyId, C.Party);
    if (party === undefined) continue;
    if (party.loot.includes(id)) party.loot = party.loot.filter((l) => l !== id);
  }
}
