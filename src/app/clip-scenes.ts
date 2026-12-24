/**
 * Scenes set down for the clip recorder (`tooling.md` § Clips) and the picture goldens: what a
 * fixture lacks, arranged by direct setup as the goldens arrange it, so a clip shows it happen.
 *
 * - `raid`: {@link raidAtWagon}, a goblin raid of six by the wagon;
 * - `hexers`: {@link hexersAtWagon}, the same raid with three of its members hexers;
 * - `raising`: {@link raisingScene}, a raid with a bone-caller, whose fallen and a dwarf's it raises;
 * - `storm`: the weather held at `storm` and lightning struck on the trees nearest the clip's
 *   centre, one every `STORM_STRIKE_TICKS` (06's `LightningStrike`, which 05's fire hears: the
 *   struck trees burn while the rain lets them);
 * - `fire`: the weather held `clear` and the burnable tile nearest the clip's centre set alight
 *   as lightning or magma sets one (05's pending ignition), so the fire spreads as it would;
 * - `snow`: {@link snowScene}, the weather held at `snow` with a few hours fallen before the clip;
 * - `caravan`: {@link caravanScene}, a caravan sent now and the clip opening as it nears the centre;
 * - `flood`: {@link floodScene}, full water sources poured on the floor nearest the centre;
 * - `dig`: {@link digScene}, the rock and trees round the centre designated to dig and fell;
 * - `sulk`: {@link sulkScene}, the dwarves nearest the centre sulking at the day's turn;
 * - `funeral`: {@link funeralScene}, a dwarf struck dead by a new coffin, and the burial;
 * - `blast`: {@link blastScene}, a lit charge in the rock nearest the centre;
 * - `ward`: {@link wardScene}, the hexers' raid met by a squad with a ward caster;
 * - `trade`: {@link tradeScene}, a caravan at the depot, goods sent to it and the trade opened;
 * - `idea`: {@link ideaScene}, a smith's inspiration from the offer to the finished piece.
 */

import { C } from '@core/components';
import { FLUID_MAX_LEVEL, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { arriveParty, spawnHostileMember } from '@systems/threats/parties';
import type { BuildingsSystem } from '@systems/buildings';
import type { CombatReader } from '@systems/combat';
import type { FluidsSystem } from '@systems/fluids';
import { SULK_DAY_HOURS, SULK_DAYS } from '@systems/morale/mood';
import { sulkKind } from '@systems/morale/sulks';
import type { TerrainSystem } from '@systems/terrain';
import { FUSE_TICKS } from '@systems/terrain/constants';
import type { MaterialsSystem } from '@systems/materials';
import type { ActiveCaravan } from '@systems/trade/state';
import type { DwarvesSystem } from '@systems/dwarves';
import type { Inspiration } from '@systems/dwarves/inspiration';
import type { JobsReader } from '@systems/jobs';
import type { WeatherSystem } from '@systems/weather';
import type { HeadlessGame } from './headless';

/** What a scene does while the clip plays: called before each tick with the clip's tick (0 first). */
export interface ClipScene {
  readonly beforeTick?: (t: number) => void;
}

/** A scene's name and the tile the clip is centred on, if it has one. */
export type ClipSceneFn = (game: HeadlessGame, centre: { x: number; y: number; z: number } | undefined) => ClipScene;

/**
 * A raid at the fortress, set down by direct setup: a goblin party of six arrives as the threats
 * system has a raid arrive, and its members stand on the open ground north-east of the wagon, the
 * nearest free floor tiles of the surface to a point five tiles north and four east of it, rather
 * than at the map's edge. They are raiders (the party's purpose is `raid`), so they wear the
 * raider's rings (23 § Graphical mode › Creatures).
 */
export function raidAtWagon(game: HeadlessGame): void {
  partyAtWagon(game, 6, 4, -5, () => null);
}

/** A member's species, role and gear tier put in place of the party's (a hexer for a raider). */
type Recast = (k: number, member: { species: string; role: string; gearTier: number }) => { species: string; role: string; gearTier: number } | null;

/**
 * A goblin raid party of `size` set down by the wagon, round the nearest free floor tiles of the
 * surface to the point `(dx, dy)` from it, each member recast by `recast` (null keeps it).
 */
function partyAtWagon(game: HeadlessGame, size: number, offX: number, offY: number, recast: Recast): EntityId[] {
  const world = game.world;
  const map = game.map;
  const wagon = game.arrival?.wagon;
  if (wagon === undefined) throw new Error('raidAtWagon: the fixture has no wagon');
  const rng = world.rngFor('18');
  const { pendingSpawns } = arriveParty(world as never, game.registry, rng, 'raid', 'gloam', size, 'e', world.readers.calendar.tick, 0, 1, false);
  const taken = new Set<number>();
  const members: EntityId[] = [];
  const gx = wagon.x + offX;
  const gy = wagon.y + offY;
  const z = wagon.z;
  for (const [k, p] of pendingSpawns.entries()) {
    let tile = -1;
    for (let r = 0; r < 12 && tile < 0; r += 1) {
      for (let dy = -r; dy <= r && tile < 0; dy += 1) {
        for (let dx = -r; dx <= r && tile < 0; dx += 1) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || (dx + dy) % 2 !== 0) continue;
          const x = gx + dx;
          const y = gy + dy;
          if (!map.inBounds(x, y, z)) continue;
          const i = map.index(x, y, z);
          if (taken.has(i) || map.kindAt(i) !== TileKind.Floor || world.readers.of<{ at(i: number): number }>('14').at(i) !== 0) continue;
          tile = i;
        }
      }
    }
    if (tile < 0) throw new Error('raidAtWagon: no free ground by the wagon');
    taken.add(tile);
    const m = recast(k, p) ?? p;
    members.push(spawnHostileMember(world as never, game.registry, rng, p.partyId, m.species, m.role, tile, m.gearTier, p.isCaptain));
  }
  return members;
}

/** Hexers among the raid scene's party: these members of it are hexers. */
const HEXERS = 3;

/**
 * The hexers' raid: a goblin raid of six by the wagon as {@link raidAtWagon} sets it down, its first
 * `HEXERS` members hexers with their wands (25 § Hexers), at least of gear tier 1 so they carry one.
 */
export function hexersAtWagon(game: HeadlessGame): void {
  partyAtWagon(game, 6, 4, -5, (k, m) => (k < HEXERS ? { species: 'gloam_hexer', role: 'hexer', gearTier: Math.max(1, m.gearTier) } : null));
}

/** The raiders the raising scene strikes dead, besides the dwarf nearest the raid. */
const RAISING_FALLEN = 1;
/** The clip's tick at which they fall. */
const RAISING_BLOW_TICK = 4;

/**
 * A raising (25 § Hexers, The bone-caller): the raid by the wagon with a bone-caller in place of its
 * first member, and at `RAISING_BLOW_TICK` `RAISING_FALLEN` of its warriors and the dwarf nearest the
 * raid struck dead, for it to get up again.
 */
export function raisingScene(game: HeadlessGame): ClipScene {
  const world = game.world;
  const wagon = game.arrival?.wagon;
  if (wagon === undefined) throw new Error('raising: no wagon');
  const members = partyAtWagon(game, 8, 4, -5, (k, m) => (k === 0 ? { species: 'gloam_bonecaller', role: 'bonecaller', gearTier: 3 } : { ...m, gearTier: 3 }));
  const fallen = [...members.slice(1, 1 + RAISING_FALLEN), ...dwarvesNearest(game, { ...wagon, x: wagon.x + 4, y: wagon.y - 5 }).slice(0, 1)];
  return {
    beforeTick: (t) => {
      if (t !== RAISING_BLOW_TICK) return;
      for (const id of fallen) world.emit({ type: 'DamageDealt', defenderId: id, attackerId: 0, part: 'torso', damageType: 'blunt', amount: (world.entities.get(id, C.Body)?.parts[1]?.maxHp ?? 100) * 3 } as never);
    },
  };
}

/** Ticks between the storm scene's strikes. */
const STORM_STRIKE_TICKS = 24;
/** Strikes the storm scene makes at most. */
const STORM_STRIKES = 6;
/** The storm scene's search for trees: tiles around the centre. */
const STORM_RADIUS = 10;

/** The storm: weather held at `storm`, lightning on the trees nearest the centre (or the wagon). */
export function stormScene(game: HeadlessGame, centre: { x: number; y: number; z: number } | undefined): ClipScene {
  const map = game.map;
  const at = centre ?? game.arrival?.wagon;
  if (at === undefined) throw new Error('storm: no centre and no wagon');
  const weather = game.world.scheduler.byId('06') as unknown as WeatherSystem | undefined;
  if (weather === undefined) throw new Error('storm: no weather system');
  weather.force('storm', game.tick);
  // The trees in reach, the highest open-to-the-sky tree of each column, nearest first.
  const trees: { tile: TileIndex; d: number }[] = [];
  for (let dy = -STORM_RADIUS; dy <= STORM_RADIUS; dy += 1) {
    for (let dx = -STORM_RADIUS; dx <= STORM_RADIUS; dx += 1) {
      const x = at.x + dx;
      const y = at.y + dy;
      for (let z = at.z + 2; z >= at.z - 2; z -= 1) {
        if (!map.inBounds(x, y, z)) continue;
        const i = map.index(x, y, z);
        if (map.kindAt(i) !== TileKind.Tree) continue;
        trees.push({ tile: i, d: dx * dx + dy * dy });
        break;
      }
    }
  }
  trees.sort((a, b) => a.d - b.d || a.tile - b.tile);
  // Spread the strikes: every other tree of the nearest, so they fall apart from each other.
  const targets = trees.filter((_, k) => k % 2 === 0).slice(0, STORM_STRIKES).map((t) => t.tile);
  return {
    beforeTick: (t) => {
      if (t % STORM_STRIKE_TICKS !== STORM_STRIKE_TICKS / 2) return;
      const tile = targets[Math.floor(t / STORM_STRIKE_TICKS)];
      if (tile !== undefined) game.world.emit({ type: 'LightningStrike', tile } as never);
    },
  };
}

/** The fire: the weather held `clear` and the burnable tile nearest the centre (or the wagon) set alight. */
export function fireScene(game: HeadlessGame, centre: { x: number; y: number; z: number } | undefined): ClipScene {
  const map = game.map;
  const at = centre ?? game.arrival?.wagon;
  if (at === undefined) throw new Error('fire: no centre and no wagon');
  const weather = game.world.scheduler.byId('06') as unknown as WeatherSystem | undefined;
  const materials = game.world.scheduler.byId('05') as unknown as MaterialsSystem | undefined;
  if (weather === undefined || materials === undefined) throw new Error('fire: no weather or materials system');
  weather.force('clear', game.tick);
  const fire = materials.fire;
  for (let r = 0; r <= STORM_RADIUS; r += 1) {
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || !map.inBounds(at.x + dx, at.y + dy, at.z)) continue;
        const i = map.index(at.x + dx, at.y + dy, at.z);
        if (!fire.burnableTile(i)) continue;
        fire.pendingIgnite.add(i);
        return {};
      }
    }
  }
  throw new Error('fire: nothing burnable near the centre');
}

/** Hours the snow scene lets fall before the clip's first frame, so some ground is white already. */
const SNOW_LEAD_HOURS = 4;

/**
 * The snow: the weather held at `snow` (06's `force`) and `SNOW_LEAD_HOURS` hours played before the
 * clip, so the first chunk columns are covered and the clip shows more of them whiten as it falls.
 */
export function snowScene(game: HeadlessGame): ClipScene {
  const weather = game.world.scheduler.byId('06') as unknown as WeatherSystem | undefined;
  if (weather === undefined) throw new Error('snow: no weather system');
  weather.force('snow', game.tick);
  game.step(SNOW_LEAD_HOURS * TICKS_PER_HOUR);
  return {};
}

/** The most ticks the caravan scene plays waiting for the caravan to come near the centre. */
const CARAVAN_WAIT_TICKS = 6000;
/** How near (Chebyshev, tiles) the caravan's first member comes to the centre before the clip starts. */
const CARAVAN_NEAR = 9;

/**
 * A caravan arriving: the next civilisation's arrival (20's schedule) brought to now, the game
 * played to the next `DayPassed` that sends it, then on until one of its members walks within
 * `CARAVAN_NEAR` tiles of the centre (the depot, given as `--center`) or `CARAVAN_WAIT_TICKS` pass,
 * so the clip opens on the merchants, guards and pack animals coming in.
 */
export function caravanScene(game: HeadlessGame, centre: { x: number; y: number; z: number } | undefined): ClipScene {
  const trade = game.world.scheduler.byId('20') as unknown as { scheduleState: Record<string, { nextArrivalTick: number; banUntilYear: number }>; active: ActiveCaravan | null } | undefined;
  if (trade === undefined) throw new Error('caravan: no trade system');
  if (trade.active === null) {
    const civ = Object.keys(trade.scheduleState).sort()[0];
    const entry = civ === undefined ? undefined : trade.scheduleState[civ];
    if (entry === undefined) throw new Error('caravan: no caravan scheduled');
    entry.nextArrivalTick = game.tick;
    entry.banUntilYear = 0;
  }
  const at = centre ?? game.arrival?.wagon;
  const e = game.world.entities;
  const near = (): boolean => {
    const a = trade.active;
    if (a === null) return false;
    if (a.state !== 'toDepot' || at === undefined) return true;
    for (const id of [...a.merchants, ...a.guards, ...a.animals]) {
      const p = e.get(id, C.Position);
      if (p !== undefined && p.z === at.z && Math.max(Math.abs(p.x - at.x), Math.abs(p.y - at.y)) <= CARAVAN_NEAR) return true;
    }
    return false;
  };
  for (let t = 0; t < CARAVAN_WAIT_TICKS && !near(); t += 1) game.step(1);
  if (trade.active === null) throw new Error('caravan: no caravan came');
  return {};
}

/** Tiles of water the flood scene pours as sources round its first. */
const FLOOD_SOURCES = 3;

/**
 * A flood: full water sources (04's `pour`, the source bit set) on the open floor tiles nearest
 * the centre, so water spreads over the level and down what opens below it as the clip plays.
 */
export function floodScene(game: HeadlessGame, centre: { x: number; y: number; z: number } | undefined): ClipScene {
  const map = game.map;
  const at = centre ?? game.arrival?.wagon;
  if (at === undefined) throw new Error('flood: no centre and no wagon');
  const fluids = game.world.scheduler.byId('04') as unknown as FluidsSystem | undefined;
  if (fluids === undefined) throw new Error('flood: no fluids system');
  let poured = 0;
  for (let r = 0; r <= STORM_RADIUS && poured < FLOOD_SOURCES; r += 1) {
    for (let dy = -r; dy <= r && poured < FLOOD_SOURCES; dy += 1) {
      for (let dx = -r; dx <= r && poured < FLOOD_SOURCES; dx += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || !map.inBounds(at.x + dx, at.y + dy, at.z)) continue;
        const i = map.index(at.x + dx, at.y + dy, at.z);
        if (map.kindAt(i) !== TileKind.Floor) continue;
        fluids.sim.pour(i, FLUID_MAX_LEVEL, false, true);
        poured += 1;
      }
    }
  }
  if (poured === 0) throw new Error('flood: no floor near the centre');
  return {};
}

/** The dig scene's reach round the centre, tiles (Chebyshev, on the centre's level). */
const DIG_RADIUS = 5;

/**
 * Digging and felling: every natural wall within `DIG_RADIUS` of the centre on its level designated
 * `dig`, and every tree there `chop` (03's `Designate`), so the clip shows the miners and woodcutters
 * at work, the rock falling to floor and boulders, the trees to stumps and logs.
 */
export function digScene(game: HeadlessGame, centre: { x: number; y: number; z: number } | undefined): ClipScene {
  const map = game.map;
  const at = centre ?? game.arrival?.wagon;
  if (at === undefined) throw new Error('dig: no centre and no wagon');
  const dig: TileIndex[] = [];
  const chop: TileIndex[] = [];
  for (let dy = -DIG_RADIUS; dy <= DIG_RADIUS; dy += 1) {
    for (let dx = -DIG_RADIUS; dx <= DIG_RADIUS; dx += 1) {
      if (!map.inBounds(at.x + dx, at.y + dy, at.z)) continue;
      const i = map.index(at.x + dx, at.y + dy, at.z);
      const kind = map.kindAt(i);
      if (kind === TileKind.Wall && !map.hasFlag(i, TileFlag.Constructed)) dig.push(i);
      else if (kind === TileKind.Tree) chop.push(i);
    }
  }
  let ok = false;
  if (dig.length > 0) ok = game.world.applyCommand({ type: 'Designate', kind: 'dig', tiles: dig } as never).ok || ok;
  if (chop.length > 0) ok = game.world.applyCommand({ type: 'Designate', kind: 'chop', tiles: chop } as never).ok || ok;
  if (!ok) throw new Error('dig: nothing to dig or fell near the centre');
  return {};
}

/** The fortress's dwarves (creatures with a mood), nearest the point first, ties by id. */
function dwarvesNearest(game: HeadlessGame, at: { x: number; y: number; z: number }): EntityId[] {
  const e = game.world.entities;
  const d = (id: EntityId): number => {
    const p = e.get(id, C.Position);
    return p === undefined ? Infinity : Math.max(Math.abs(p.x - at.x), Math.abs(p.y - at.y)) + Math.abs(p.z - at.z) * 4;
  };
  return e
    .with(C.Creature, C.Position, C.Mood)
    .filter((id) => e.get(id, C.Creature)?.faction === 'fortress')
    .sort((a, b) => d(a) - d(b) || a - b);
}

/** Calls the fortress's alert off (16's `SetAlert` to `calm`), so the dwarves go back to their jobs. */
function calm(game: HeadlessGame): void {
  game.world.applyCommand({ type: 'SetAlert', level: 'calm' } as never);
}

/** The nearest open floor tile to a point on its level that no creature or building holds, at least `min` away. */
function freeFloorNear(game: HeadlessGame, at: { x: number; y: number; z: number }, min = 0): TileIndex {
  const map = game.map;
  const occupancy = game.world.readers.of<{ at(i: number): number }>('14');
  const held = new Set<number>();
  for (const id of game.world.entities.with(C.Creature, C.Position)) {
    const p = game.world.entities.get(id, C.Position);
    if (p !== undefined && map.inBounds(p.x, p.y, p.z)) held.add(map.index(p.x, p.y, p.z));
  }
  for (let r = min; r <= STORM_RADIUS; r += 1) {
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || !map.inBounds(at.x + dx, at.y + dy, at.z)) continue;
        const i = map.index(at.x + dx, at.y + dy, at.z);
        if (map.kindAt(i) === TileKind.Floor && occupancy.at(i) === 0 && !held.has(i)) return i;
      }
    }
  }
  return -1;
}

/** Ticks before the day's turn at which the sulk scene's clip opens. */
const SULK_LEAD_TICKS = 40;
/** Dwarves the sulk scene drives to a sulk. */
const SULKERS = 4;

/**
 * Sulks (15 § Sulks): the game played to `SULK_LEAD_TICKS` before the day's turn, then the
 * `SULKERS` dwarves nearest the centre given a miserable week (their sulk counter one day short and
 * the day's Miserable hours made), so each sulks at the turn by its personality: takes the day off,
 * argues, weeps at the hearth, hoards or breaks a chair. When none of the four would break
 * something, the nearest dwarf who would takes the fourth place, so the clip has its smashed piece.
 */
export function sulkScene(game: HeadlessGame, centre: { x: number; y: number; z: number } | undefined): ClipScene {
  const at = centre ?? game.arrival?.wagon;
  if (at === undefined) throw new Error('sulk: no centre and no wagon');
  const intoDay = game.tick % TICKS_PER_DAY;
  const wait = (TICKS_PER_DAY - intoDay - SULK_LEAD_TICKS + TICKS_PER_DAY) % TICKS_PER_DAY;
  if (wait > 0) game.step(wait);
  const e = game.world.entities;
  const nearest = dwarvesNearest(game, at);
  const sulkers = nearest.slice(0, SULKERS);
  const breaks = (id: EntityId): boolean => sulkKind(game.registry, e.get(id, C.Personality)?.traits ?? []) === 'break';
  const breaker = nearest.find(breaks);
  if (sulkers.length === SULKERS && !sulkers.some(breaks) && breaker !== undefined) sulkers[SULKERS - 1] = breaker;
  if (sulkers.length === 0) throw new Error('sulk: no dwarf');
  for (const id of sulkers) {
    const mood = e.get(id, C.Mood);
    if (mood !== undefined) e.add(id, C.Mood, { ...mood, sulkCounterDays: SULK_DAYS - 1, miserableHours: SULK_DAY_HOURS });
  }
  return {};
}

/**
 * A death and its burial (15 § Grief and burial, 14's coffin): the alert called off, a stone coffin
 * set down in a new tomb on the free floor nearest a point four tiles from the centre, and the dwarf
 * nearest the centre struck dead (a blow to the torso, as 17 hears any), so the clip shows the body
 * fall and a dwarf come to carry it to the coffin.
 */
export function funeralScene(game: HeadlessGame, centre: { x: number; y: number; z: number } | undefined): ClipScene {
  const at = centre ?? game.arrival?.wagon;
  if (at === undefined) throw new Error('funeral: no centre and no wagon');
  calm(game);
  const victim = dwarvesNearest(game, at)[0];
  if (victim === undefined) throw new Error('funeral: no dwarf');
  const tile = freeFloorNear(game, at, 4);
  if (tile < 0) throw new Error('funeral: no free floor for the coffin');
  const world = game.world;
  const material = game.registry.table('materials').index('granite');
  const placed = world.applyCommand({ type: 'PlaceBuilding', buildingType: 'coffin', origin: tile, orientation: 0, materialChoice: material } as never);
  if (!placed.ok) throw new Error(`funeral: the coffin: ${String(placed.reason)}`);
  const buildings = world.scheduler.byId('14') as unknown as BuildingsSystem;
  buildings.completeNow(buildings.lastPlacedBuilding, material, 0);
  world.applyCommand({ type: 'CreateZone', zoneType: 'tomb', tiles: [tile] } as never);
  const body = world.entities.get(victim, C.Body);
  const torso = body?.parts[1]?.maxHp ?? 100;
  return {
    beforeTick: (t) => {
      if (t === FUNERAL_BLOW_TICK) world.emit({ type: 'DamageDealt', defenderId: victim, attackerId: 0, part: 'torso', damageType: 'blunt', amount: torso * 2 } as never);
    },
  };
}

/** The clip's tick at which the funeral scene's dwarf falls. */
const FUNERAL_BLOW_TICK = 10;

/** Kegs in the blast scene's charge: a great charge, so the blast is a big one. */
const BLAST_KEGS = 3;
/** Ticks of the clip before the blast scene's charge is laid and blows. */
const BLAST_LEAD_TICKS = 30;

/**
 * A blast (03 § Blasting): `BLAST_LEAD_TICKS` into the clip, a goblin crew's charge of `BLAST_KEGS`
 * kegs laid with its fuse burnt down on the natural wall nearest the centre (on its level or the two
 * above), so it blows then: the rock opens, what it held up collapses, what stood by it is hurt and
 * what burns by it catches.
 */
export function blastScene(game: HeadlessGame, centre: { x: number; y: number; z: number } | undefined): ClipScene {
  const map = game.map;
  const at = centre ?? game.arrival?.wagon;
  if (at === undefined) throw new Error('blast: no centre and no wagon');
  const terrain = game.world.scheduler.byId('03') as unknown as TerrainSystem | undefined;
  if (terrain === undefined) throw new Error('blast: no terrain system');
  for (let r = 0; r <= STORM_RADIUS; r += 1) {
    for (let dz = 0; dz <= 2; dz += 1) {
      for (let dy = -r; dy <= r; dy += 1) {
        for (let dx = -r; dx <= r; dx += 1) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || !map.inBounds(at.x + dx, at.y + dy, at.z + dz)) continue;
          const i = map.index(at.x + dx, at.y + dy, at.z + dz);
          if (map.kindAt(i) !== TileKind.Wall || map.hasFlag(i, TileFlag.Constructed)) continue;
          return {
            beforeTick: (t) => {
              if (t === BLAST_LEAD_TICKS) terrain.core.layCharge({ tile: i, kegs: BLAST_KEGS, byId: 0, material: 0, litAt: game.tick - FUSE_TICKS, hostile: true });
            },
          };
        }
      }
    }
  }
  throw new Error('blast: no rock near the centre');
}

/** Dwarves the ward scene puts in its squad, the caster first. */
const WARD_SQUAD = 4;
/** The ward caster's runecraft skill level. */
const WARD_CASTER_SKILL = 10;
/** The ward caster's rune at the start, milli-rune. */
const WARD_CASTER_RUNE = 50_000;

/**
 * A ward against hexes (25 § Spells, Ward): the hexers' raid ({@link hexersAtWagon}) set down by
 * the wagon, and the `WARD_SQUAD` dwarves nearest the centre in no squad and at no need made a squad on duty there, the first
 * a runecaster holding an iron staff of warding (quartz) with a full rune, so the ward is cast on
 * the squad as the hexers' frost bolts come in.
 */
export function wardScene(game: HeadlessGame, centre: { x: number; y: number; z: number } | undefined): ClipScene {
  const at = centre ?? game.arrival?.wagon;
  if (at === undefined) throw new Error('ward: no centre and no wagon');
  const world = game.world;
  const e = world.entities;
  const registry = game.registry;
  hexersAtWagon(game);
  // At no need errand: a squad member on its way to bed or to a drink serves the need first (16 § Squads).
  const members = dwarvesNearest(game, at).filter((id) => !e.has(id, C.Soldier) && e.get(id, C.Brain)?.behavior !== 'need').slice(0, WARD_SQUAD);
  const caster = members[0];
  if (caster === undefined) throw new Error('ward: no dwarf');
  const station = game.map.index(at.x, at.y, at.z);
  world.applyCommand({ type: 'CreateSquad', name: 'Ward' } as never);
  const squads = world.readers.of<CombatReader>('16').squads();
  const squad = squads[squads.length - 1];
  if (squad === undefined) throw new Error('ward: no squad');
  if (!world.applyCommand({ type: 'SetSquadMembers', squadId: squad.id, members } as never).ok) throw new Error('ward: the squad refused its members');
  world.applyCommand({ type: 'SetSquadStation', squadId: squad.id, tile: station } as never);
  world.applyCommand({ type: 'SetSquadMode', squadId: squad.id, mode: 'active' } as never);
  const p = e.get(caster, C.Position);
  if (p === undefined) throw new Error('ward: the caster has no place');
  const staff = world.services.spawn.item(registry.table('items').index('staff'), registry.table('materials').index('iron'), game.map.index(p.x, p.y, p.z), 1, 1);
  const item = e.get(staff, C.Item);
  if (item === undefined) throw new Error('ward: no staff');
  e.add(staff, C.Item, { ...item, stone: registry.table('materials').index('quartz') });
  const items = world.services.items;
  if (items === null || items === undefined) throw new Error('ward: no items service');
  items.attachToCarrier(staff, caster);
  items.setOwner(staff, caster);
  const eq = e.get(caster, C.Equipment);
  if (eq !== undefined) e.add(caster, C.Equipment, { ...eq, weapon: staff });
  e.add(caster, C.Rune, { current: WARD_CASTER_RUNE });
  const skills = e.get(caster, C.Skills);
  if (skills !== undefined) {
    const level = skills.level.slice();
    level[registry.table('skills').index('runecraft')] = WARD_CASTER_SKILL;
    e.add(caster, C.Skills, { ...skills, level });
  }
  return {};
}

/** Goods the trade scene sends to the depot. */
const TRADE_GOODS = 6;

/**
 * A trade at the depot (20 § Trade): the alert called off, a caravan brought in as
 * {@link caravanScene} brings it, the `TRADE_GOODS` loose goods nearest the depot sent to it
 * (`MoveToDepot`) and the trade opened (`TradeOpen`) as soon as the caravan is at the depot, so the
 * clip shows the haulers carry the goods over and the trader walk in to meet the merchants.
 */
export function tradeScene(game: HeadlessGame, centre: { x: number; y: number; z: number } | undefined): ClipScene {
  calm(game);
  caravanScene(game, centre);
  const world = game.world;
  const e = world.entities;
  const map = game.map;
  const depots = e.with(C.Building).filter((id) => {
    const b = e.get(id, C.Building);
    return b !== undefined && b.state === 'built' && game.registry.table<{ id: string }>('buildings').idOf(b.type) === 'trade_depot';
  });
  const depot = depots.sort((a, b) => a - b)[0];
  if (depot === undefined) throw new Error('trade: no depot');
  const o = e.get(depot, C.Building)?.origin ?? 0;
  const ox = o % map.w;
  const oy = Math.floor(o / map.w) % map.h;
  const oz = Math.floor(o / (map.w * map.h));
  const dist = (id: EntityId): number => {
    const p = e.get(id, C.Position);
    return p === undefined || p.z !== oz ? Infinity : Math.max(Math.abs(p.x - ox), Math.abs(p.y - oy));
  };
  const goods = e
    .with(C.Item, C.Position)
    .filter((id) => !e.has(id, C.Corpse) && dist(id) < Infinity)
    .sort((a, b) => dist(a) - dist(b) || a - b)
    .slice(0, TRADE_GOODS);
  world.applyCommand({ type: 'MoveToDepot', itemIds: goods, depotId: depot } as never);
  let opened = false;
  return {
    beforeTick: () => {
      if (!opened) opened = world.applyCommand({ type: 'TradeOpen', depotId: depot } as never).ok;
    },
  };
}

/** The idea scene: ticks before the day's turn at which the clip opens, the tick of the yes, and how long the work is shown before it is as good as done. */
const IDEA_LEAD_TICKS = 120;
const IDEA_YES_TICK = 80;
const IDEA_WORK_SHOWN_TICKS = 160;
/** The idea scene's design, and what it is made of. */
const IDEA_SHOWN: Omit<Inspiration, 'id' | 'dwarfId' | 'answerBy'> = {
  skill: 'weaponsmithing', level: 16, budget: 4, recipe: 'forge_great_axe', state: 'offered',
  design: { type: 'great_axe', material: 'bronze', name: 'Stormfell', traits: ['old_edge', 'killer'], kind: 'giant' },
  needs: [{ match: 'bar', material: 'bronze', count: 6, part: 'stuff' }, { match: 'log', material: 'oak', count: 2, part: 'own' }],
};

/**
 * An inspiration (10 § Inspiration), from the mark over the head to the finished piece: the game
 * played to `IDEA_LEAD_TICKS` before the day's turn, then the grown dwarf nearest the forge that is
 * nearest the centre made a master smith at no need, its job given back, with an idea offered. The yes comes at
 * `IDEA_YES_TICK`; all it takes is laid by the forge just before the day's turn, when the work begins; and after
 * `IDEA_WORK_SHOWN_TICKS` at the anvil the rest of its `INSPIRE_WORK_TICKS` is passed over.
 */
export function ideaScene(game: HeadlessGame, centre: { x: number; y: number; z: number } | undefined): ClipScene {
  const near = centre ?? game.arrival?.wagon;
  if (near === undefined) throw new Error('idea: no centre and no wagon');
  calm(game);
  const intoDay = game.tick % TICKS_PER_DAY;
  const wait = (TICKS_PER_DAY - intoDay - IDEA_LEAD_TICKS + TICKS_PER_DAY) % TICKS_PER_DAY;
  if (wait > 0) game.step(wait);
  const world = game.world;
  const e = world.entities;
  const registry = game.registry;
  const far = (i: TileIndex): number => { const p = game.map.unpack(i); return Math.max(Math.abs(p.x - near.x), Math.abs(p.y - near.y)) + Math.abs(p.z - near.z) * 4; };
  const forge = e.with(C.Building, C.Workshop).filter((id) => registry.table<{ id: string }>('buildings').idOf(e.get(id, C.Building)?.type ?? 0) === 'forge' && e.get(id, C.Building)?.state === 'built')
    .map((id) => e.get(id, C.Building)?.origin ?? 0).sort((a, b) => far(a) - far(b))[0];
  if (forge === undefined) throw new Error('idea: no forge');
  const at = game.map.unpack(forge);
  const dwarves = world.scheduler.byId('10') as unknown as DwarvesSystem;
  const reader = world.readers.of<{ isChild(id: EntityId): boolean }>('10');
  const maker = dwarvesNearest(game, at)
    .find((id) => !reader.isChild(id) && e.get(id, C.Body)?.conscious !== false && e.get(id, C.Brain)?.behavior !== 'need');
  const skills = maker === undefined ? undefined : e.get(maker, C.Skills);
  if (maker === undefined || skills === undefined) throw new Error('idea: no smith');
  const level = skills.level.slice();
  level[registry.table('skills').index(IDEA_SHOWN.skill)] = IDEA_SHOWN.level;
  e.add(maker, C.Skills, { ...skills, level });
  // No squad: a soldier who wants an axe would have the piece in its hands the moment it is made.
  if (world.readers.has('16')) for (const squad of world.readers.of<CombatReader>('16').squads()) world.applyCommand({ type: 'DisbandSquad', squadId: squad.id } as never);
  // Its job given back and its labors off, it takes no other work: it stands about with its idea.
  world.services.jobs?.interrupt(maker, true);
  const labors = e.get(maker, C.Labors);
  if (labors !== undefined) e.add(maker, C.Labors, { ...labors, enabled: new Uint8Array(labors.enabled.length) });
  const rested = (): void => { const n = e.get(maker, C.Needs); if (n !== undefined) e.add(maker, C.Needs, Object.fromEntries(Object.entries(n).map(([k, v]) => [k, typeof v === 'number' ? 0 : v])) as unknown as typeof n); };
  rested();
  const beside = { x: at.x + 3, y: at.y + 2, z: at.z };
  const lay = (): void => {
    for (const [type, material, n] of [['bar', 'bronze', 6], ['log', 'oak', 2], ['charcoal_bar', 'charcoal', 4]] as const) {
      const tile = freeFloorNear(game, beside);
      if (tile < 0) throw new Error('idea: no room for the goods');
      world.services.spawn.item(registry.table('items').index(type), registry.table('materials').index(material), tile, n, 1);
    }
  };
  const id = 1 + Math.max(0, ...dwarves.inspirations.all.map((i) => i.id));
  dwarves.inspirations.all.push({ ...structuredClone(IDEA_SHOWN), id, dwarfId: maker, answerBy: game.tick + 28 * TICKS_PER_DAY });
  world.emit({ type: 'InspirationOffered', inspirationId: id, dwarfId: maker, name: IDEA_SHOWN.design.name, itemType: IDEA_SHOWN.design.type, material: IDEA_SHOWN.design.material } as never);
  // By the forge, and idle there until the day turns, so the clip has it in view from the first frame.
  const stand = freeFloorNear(game, beside);
  if (stand >= 0) world.services.movement?.teleport(maker, stand);
  const brain = e.get(maker, C.Brain);
  if (stand >= 0 && brain !== undefined) e.add(maker, C.Brain, { ...brain, behavior: 'idle', targetTile: stand, behaviorUntil: game.tick + IDEA_LEAD_TICKS });
  let worked = 0;
  return {
    beforeTick: (t) => {
      if (t === IDEA_YES_TICK) world.applyCommand({ type: 'AnswerInspiration', inspirationId: id, answer: 'yes' } as never);
      // The goods come just before the day's turn, or the haulers would have them in store by then.
      if (t === IDEA_LEAD_TICKS - 2) lay();
      if (t % TICKS_PER_HOUR === 0) rested();
      const job = world.readers.of<JobsReader>('11').peek(e.get(maker, C.Worker)?.jobId ?? 0);
      if (job === undefined || job.data['inspirationId'] !== id || job.state !== 'working') return;
      worked += 1;
      if (worked === IDEA_WORK_SHOWN_TICKS) job.data['effort'] = Number.MAX_SAFE_INTEGER / 2;
    },
  };
}

/** The scenes by name. */
export const CLIP_SCENES: Readonly<Record<string, ClipSceneFn>> = Object.freeze({
  raid: (game) => {
    raidAtWagon(game);
    return {};
  },
  hexers: (game) => {
    hexersAtWagon(game);
    return {};
  },
  raising: raisingScene,
  storm: stormScene,
  fire: fireScene,
  snow: snowScene,
  caravan: caravanScene,
  flood: floodScene,
  dig: digScene,
  sulk: sulkScene,
  funeral: funeralScene,
  blast: blastScene,
  ward: wardScene,
  trade: tradeScene,
  idea: ideaScene,
});
