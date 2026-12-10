/**
 * Scenes set down for the clip recorder (`tooling.md` § Clips) and the picture goldens: what a
 * fixture lacks, arranged by direct setup as the goldens arrange it, so a clip shows it happen.
 *
 * - `raid`: {@link raidAtWagon}, a Gloam raid of six by the wagon;
 * - `hexers`: {@link hexersAtWagon}, the same raid with three of its members hexers;
 * - `storm`: the weather held at `storm` and lightning struck on the trees nearest the clip's
 *   centre, one every `STORM_STRIKE_TICKS` (06's `LightningStrike`, which 05's fire hears: the
 *   struck trees burn while the rain lets them);
 * - `fire`: the weather held `clear` and the burnable tile nearest the clip's centre set alight
 *   as lightning or magma sets one (05's pending ignition), so the fire spreads as it would;
 * - `snow`: {@link snowScene}, the weather held at `snow` with a few hours fallen before the clip;
 * - `caravan`: {@link caravanScene}, a caravan sent now and the clip opening as it nears the centre;
 * - `flood`: {@link floodScene}, full water sources poured on the floor nearest the centre;
 * - `dig`: {@link digScene}, the rock and trees round the centre designated to dig and fell.
 */

import { C } from '@core/components';
import { FLUID_MAX_LEVEL, TICKS_PER_HOUR } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import { arriveParty, spawnHostileMember } from '@systems/threats/parties';
import type { FluidsSystem } from '@systems/fluids';
import type { MaterialsSystem } from '@systems/materials';
import type { ActiveCaravan } from '@systems/trade/state';
import type { WeatherSystem } from '@systems/weather';
import type { HeadlessGame } from './headless';

/** What a scene does while the clip plays: called before each tick with the clip's tick (0 first). */
export interface ClipScene {
  readonly beforeTick?: (t: number) => void;
}

/** A scene's name and the tile the clip is centred on, if it has one. */
export type ClipSceneFn = (game: HeadlessGame, centre: { x: number; y: number; z: number } | undefined) => ClipScene;

/**
 * A raid at the fortress, set down by direct setup: a Gloam party of six arrives as the threats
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
 * A Gloam raid party of `size` set down by the wagon, round the nearest free floor tiles of the
 * surface to the point `(dx, dy)` from it, each member recast by `recast` (null keeps it).
 */
function partyAtWagon(game: HeadlessGame, size: number, offX: number, offY: number, recast: Recast): void {
  const world = game.world;
  const map = game.map;
  const wagon = game.arrival?.wagon;
  if (wagon === undefined) throw new Error('raidAtWagon: the fixture has no wagon');
  const rng = world.rngFor('18');
  const { pendingSpawns } = arriveParty(world as never, game.registry, rng, 'raid', 'gloam', size, 'e', world.readers.calendar.tick, 0, 1, false);
  const taken = new Set<number>();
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
    spawnHostileMember(world as never, game.registry, rng, p.partyId, m.species, m.role, tile, m.gearTier, p.isCaptain);
  }
}

/** Hexers among the raid scene's party: these members of it are hexers. */
const HEXERS = 3;

/**
 * The hexers' raid: a Gloam raid of six by the wagon as {@link raidAtWagon} sets it down, its first
 * `HEXERS` members hexers with their wands (25 § Hexers), at least of gear tier 1 so they carry one.
 */
export function hexersAtWagon(game: HeadlessGame): void {
  partyAtWagon(game, 6, 4, -5, (k, m) => (k < HEXERS ? { species: 'gloam_hexer', role: 'hexer', gearTier: Math.max(1, m.gearTier) } : null));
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
  storm: stormScene,
  fire: fireScene,
  snow: snowScene,
  caravan: caravanScene,
  flood: floodScene,
  dig: digScene,
});
