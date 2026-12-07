/**
 * T-921: the scenes of the isometric mock, from the three-year script's own fortress.
 *
 * `fortressScenes` plays `three-years-p2-3` (peril 2) as the sweep plays it, with the script's
 * management every 100 ticks, to day 118 (the calm scene) and on until the raid of day 119 has
 * come near the gate (the raid scene). Both are saved under `out/iso/` and loaded from there on the
 * next run unless `ISO_FRESH=1`; the play takes about four and a half minutes.
 *
 * `addWatchtower` then raises, by direct setup on the loaded game (the script builds none), a
 * stone watchtower beside the gate: five storeys of built walls with arrow slits, built floors,
 * a stair through every storey, a door, beds, a table, stock, two lanterns and a watchman on its battlements.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { loadGame, saveGame } from '@app/game-save';
import type { HeadlessGame } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import type { BuildingsSystem } from '@systems/buildings';
import { TestWorld } from '../../scenarios/test-world';
import {
  checkFortressCaveFarm,
  checkFortressDefense,
  checkFortressRooms,
  checkFortressWorkOrders,
  playThreeYears,
  setupThreeYearsFortress,
  threeYearsWorld,
} from '../../scenarios/three_years_fortress';

export const SEED = 'three-years-p2-3';
export const PERIL = 2;
const CALM_DAY = 118;
const CACHE = 'out/iso';

export interface SceneInfo {
  readonly seed: string;
  readonly cx: number;
  readonly cy: number;
  /** The surface level and the hall level. */
  readonly z: number;
  readonly hallZ: number;
  /** The gate's stair. */
  readonly gx: number;
  readonly gy: number;
  readonly calmDay: number;
  readonly raidDay: number;
  readonly raidSize: number;
}

export interface Scenes {
  readonly info: SceneInfo;
  readonly calm: HeadlessGame;
  readonly raid: HeadlessGame;
}

const now = (): number => 0;

/** The calm and the raid scene, from the cache or played afresh. */
export async function fortressScenes(log: (s: string) => void = () => {}): Promise<Scenes> {
  const files = { calm: `${CACHE}/calm.deepholm`, raid: `${CACHE}/raid.deepholm`, info: `${CACHE}/scene.json` };
  if (process.env['ISO_FRESH'] !== '1' && existsSync(files.calm) && existsSync(files.raid) && existsSync(files.info)) {
    const info = JSON.parse(readFileSync(files.info, 'utf8')) as SceneInfo;
    if (info.seed === SEED) {
      log('scenes from the cache');
      return {
        info,
        calm: (await loadGame(readFileSync(files.calm), { now })).game,
        raid: (await loadGame(readFileSync(files.raid), { now })).game,
      };
    }
  }
  const t0 = Date.now();
  const w = threeYearsWorld(SEED, PERIL);
  const state = setupThreeYearsFortress(w);
  let raidTick = -1;
  let raidSize = 0;
  w.game.world.onEvents((events) => {
    for (const e of events) {
      if (e.type === 'RaidArrived' && e['kind'] === 'raid' && raidTick < 0 && w.tick > CALM_DAY * TICKS_PER_DAY) {
        raidTick = w.tick;
        raidSize = Number(e['size'] ?? 0);
      }
    }
  });
  const step = (): void => {
    playThreeYears(w, state, 100);
    checkFortressWorkOrders(w, state);
    checkFortressRooms(w, state);
    checkFortressCaveFarm(w, state);
    checkFortressDefense(w, state);
  };
  while (w.tick < CALM_DAY * TICKS_PER_DAY) {
    step();
    if (w.tick % (10 * TICKS_PER_DAY) < 100) log(`day ${Math.floor(w.tick / TICKS_PER_DAY)} after ${Math.round((Date.now() - t0) / 1000)} s`);
  }
  mkdirSync(CACHE, { recursive: true });
  const calmBytes = await saveGame(w.game, { kind: 'manual' });
  const gx = state.cx + 6, gy = state.cy + 6;
  // On to the raid, until a raider is near the gate (or a day after it came).
  const limit = (CALM_DAY + 20) * TICKS_PER_DAY;
  while (w.tick < limit) {
    step();
    if (raidTick < 0) continue;
    if (nearestHostile(w.game, gx, gy, state.z) <= 9 || w.tick > raidTick + TICKS_PER_DAY) break;
  }
  log(`raid ${raidTick >= 0 ? `of ${raidSize} on day ${Math.floor(raidTick / TICKS_PER_DAY)}` : 'none'}, saved on day ${Math.floor(w.tick / TICKS_PER_DAY)}`);
  const raidBytes = await saveGame(w.game, { kind: 'manual' });
  const info: SceneInfo = { seed: SEED, cx: state.cx, cy: state.cy, z: state.z, hallZ: state.hallZ, gx, gy, calmDay: CALM_DAY, raidDay: Math.floor(w.tick / TICKS_PER_DAY), raidSize };
  writeFileSync(files.calm, calmBytes);
  writeFileSync(files.raid, raidBytes);
  writeFileSync(files.info, JSON.stringify(info, null, 2));
  return {
    info,
    calm: (await loadGame(calmBytes, { now })).game,
    raid: (await loadGame(raidBytes, { now })).game,
  };
}

/** Chebyshev distance from the gate to the nearest hostile on the map. */
export function nearestHostile(game: HeadlessGame, gx: number, gy: number, z: number): number {
  let best = Infinity;
  for (const id of game.world.entities.with(C.Creature, C.Position)) {
    const c = game.world.entities.get(id, C.Creature);
    const p = game.world.entities.get(id, C.Position);
    if (c === undefined || p === undefined || !c.faction.startsWith('hostile')) continue;
    best = Math.min(best, Math.max(Math.abs(p.x - gx), Math.abs(p.y - gy), Math.abs(p.z - z)));
  }
  return best;
}

export interface Tower {
  readonly x0: number;
  readonly y0: number;
  /** The ground level and the battlements' level. */
  readonly z0: number;
  readonly zTop: number;
  readonly size: number;
}

const TOWER = 5;
const STOREYS = 5;

/**
 * Raise the watchtower on the first 5 × 5 of level ground near the gate that holds no building,
 * zone or stair, keeping two tiles clear of the gate's walls. Direct setup: built walls, floors and
 * stairs are written to the map as a finished construction leaves them, the furniture is placed
 * and finished through 14's store, the stock and the two dwarves through the spawn API.
 */
export function addWatchtower(game: HeadlessGame, info: SceneInfo): Tower {
  const map = game.map;
  const z0 = info.z;
  const blocked = (x: number, y: number): boolean => {
    if (x < 1 || y < 1 || x >= map.w - 1 || y >= map.h - 1) return true;
    const i = map.index(x, y, z0);
    if (map.kindAt(i) !== TileKind.Floor && map.kindAt(i) !== TileKind.Tree && map.kindAt(i) !== TileKind.Shrub && map.kindAt(i) !== TileKind.Sapling) return true;
    if (map.columnSurfaceZ(x, y) !== z0) return true;
    if (map.kindAt(map.index(x, y, z0 - 1)) !== TileKind.Wall) return true;
    if (map.buildingAtTile(i) !== 0 || map.hasFlag(i, TileFlag.Constructed)) return true;
    const zone = game.world.readers.of<{ zoneAt(i: number): number }>('14').zoneAt(i);
    return zone !== 0;
  };
  const clear = (x0: number, y0: number): boolean => {
    for (let y = y0 - 2; y < y0 + TOWER + 2; y += 1) for (let x = x0 - 2; x < x0 + TOWER + 2; x += 1) {
      if (x < 0 || y < 0 || x >= map.w || y >= map.h) return false;
      const i = map.index(x, y, z0);
      if (map.hasFlag(i, TileFlag.Constructed) || (map.buildingAtTile(i) !== 0 && (x < x0 || y < y0 || x >= x0 + TOWER || y >= y0 + TOWER))) return false;
      if (x >= x0 && y >= y0 && x < x0 + TOWER && y < y0 + TOWER && blocked(x, y)) return false;
    }
    return true;
  };
  // North-west of the gate first, where it hides least of the fortress from the default camera.
  const sites: { x: number; y: number; d: number }[] = [];
  for (let y = 1; y < map.h - TOWER; y += 1) for (let x = 1; x < map.w - TOWER; x += 1) {
    const d = Math.abs(x + 2 - (info.gx - 7)) + Math.abs(y + 2 - (info.gy - 3));
    if (d <= 18) sites.push({ x, y, d });
  }
  sites.sort((a, b) => a.d - b.d || a.y - b.y || a.x - b.x);
  const site = sites.find((s) => clear(s.x, s.y));
  if (site === undefined) throw new Error('T-921: no level ground for the watchtower');
  const { x: x0, y: y0 } = site;
  const stone = commonStone(game, info.hallZ);
  const put = (x: number, y: number, z: number, kind: TileKind): void => {
    const i = map.index(x, y, z);
    map.setKind(i, kind, stone);
    map.clearFlags(i);
    map.setFlag(i, TileFlag.Discovered, true);
    map.setFlag(i, TileFlag.Constructed, true);
  };
  const zTop = z0 + STOREYS;
  const last = TOWER - 1;
  const mid = Math.floor(TOWER / 2);
  // The stair in the inner north-west corner; the door mid-south, toward the gate.
  const sx = x0 + 1, sy = y0 + 1;
  for (let z = z0; z <= zTop; z += 1) {
    for (let dy = 0; dy < TOWER; dy += 1) for (let dx = 0; dx < TOWER; dx += 1) {
      const x = x0 + dx, y = y0 + dy;
      const ring = dx === 0 || dy === 0 || dx === last || dy === last;
      if (z === zTop) {
        // Battlements: merlons on the corners and between, a walk inside.
        if (ring && dx % 2 === 0 && dy % 2 === 0) put(x, y, z, TileKind.Wall);
        else if (x === sx && y === sy) put(x, y, z, TileKind.StairsDown);
        else put(x, y, z, TileKind.Floor);
        continue;
      }
      if (ring) {
        const door = z === z0 && dy === last && dx === mid;
        const slit = z > z0 && (dx === mid || dy === mid);
        put(x, y, z, door ? TileKind.Floor : slit ? TileKind.Fortification : TileKind.Wall);
      } else if (x === sx && y === sy) {
        put(x, y, z, z === z0 ? TileKind.StairsUp : TileKind.StairsUpDown);
      } else {
        put(x, y, z, TileKind.Floor);
      }
    }
  }
  const tw = new TestWorld({ seed: 't921-tower' });
  tw.replaceGame(game);
  const materials = game.registry.table<{ id: string }>('materials');
  const stoneId = (materials.rows[stone] as { id: string }).id;
  const place = (type: string, x: number, y: number, z: number, material: string): void => {
    const system = game.world.scheduler.byId('14') as BuildingsSystem;
    let id = 0;
    const r = system.buildings.place({ type: 'PlaceBuilding', buildingType: type, origin: map.index(x, y, z), orientation: 0, materialChoice: material }, (placed) => { id = placed; });
    if (!r.ok) throw new Error(`T-921 tower ${type}: ${r.reason}`);
    system.completeNow(id, materials.index(material), 0);
  };
  const wood = woodOf(game) ?? stoneId;
  place('door', x0 + mid, y0 + last, z0, stoneId);
  // Storey 1, the guard room: two bunks. Storey 2: the mess. Storey 3: the armoury. Storey 4: the store.
  place('bed', x0 + 3, y0 + 1, z0 + 1, wood);
  place('bed', x0 + 3, y0 + 3, z0 + 1, wood);
  place('table', x0 + 2, y0 + 2, z0 + 2, stoneId);
  place('chair', x0 + 3, y0 + 2, z0 + 2, stoneId);
  place('chair', x0 + 1, y0 + 3, z0 + 2, stoneId);
  place('weapon_rack', x0 + 3, y0 + 3, z0 + 3, wood);
  place('chest', x0 + 1, y0 + 3, z0 + 3, wood);
  for (const [dx, dy] of [[2, 3], [3, 3], [3, 2]] as const) tw.spawnItem('barrel', wood, map.index(x0 + dx, y0 + dy, z0 + 4));
  // Lanterns on the battlements and by the door: the tower's own lights, for the lit styles.
  for (const [dx, dy, z] of [[3, 3, zTop], [mid + 1, TOWER, z0]] as const) {
    try {
      place('lantern', x0 + dx, y0 + dy, z, stoneId);
    } catch {
      // A tile the store refuses keeps no lantern.
    }
  }
  tw.spawnItem('log', wood, map.index(x0 + 3, y0 + 1, z0));
  tw.spawnItem('stone_block', stoneId, map.index(x0 + 3, y0 + 3, z0));
  tw.spawnDwarf({ at: map.index(x0 + 2, y0 + 3, zTop), name: 'the watchman' });
  tw.spawnDwarf({ at: map.index(x0 + 2, y0 + 3, z0 + 2), name: 'the cook' });
  return { x0, y0, z0, zTop, size: TOWER };
}

/** The stone most of the hall level is cut from: the tower's stone. */
function commonStone(game: HeadlessGame, z: number): number {
  const map = game.map;
  const classes = game.registry.table<{ id: string; class: string }>('materials');
  const count = new Map<number, number>();
  for (let y = 0; y < map.h; y += 1) for (let x = 0; x < map.w; x += 1) {
    const m = map.materialAt(map.index(x, y, z));
    if (classes.rows[m]?.class !== 'stone') continue;
    count.set(m, (count.get(m) ?? 0) + 1);
  }
  let best = 0, n = -1;
  for (const [m, c] of [...count.entries()].sort((a, b) => a[0] - b[0])) if (c > n) { best = m; n = c; }
  return best;
}

/** A wood the fortress has (its logs'), for the tower's furniture. */
function woodOf(game: HeadlessGame): string | null {
  const items = game.registry.table<{ id: string }>('items');
  const materials = game.registry.table<{ id: string }>('materials');
  const log = items.index('log');
  for (const id of game.world.entities.with(C.Item)) {
    const it = game.world.entities.get(id, C.Item);
    if (it?.type === log) return (materials.rows[it.material] as { id: string }).id;
  }
  return null;
}
