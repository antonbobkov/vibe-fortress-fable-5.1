/**
 * 05 § Player-facing behavior, a fire that spreads: one line a fire, not one a tile. A fire is the burning tiles
 * that touch, from its first to its last, and it is told when it has taken `FIRE_TOLD_TILES` or reached something
 * of the hall's: "The forest is burning near Bedroom #1: 40 tiles, and it goes east.", its count kept up to date
 * where the line stands; once more when it first reaches a building, a stockpile or a farm; and once when its last
 * tile is out, with what it took. A strike whose fire dies before that has no line.
 */

import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { FIRE_BURNED_NAMES, FIRE_FOREST_TREES, FIRE_HEADING_TILES, FIRE_JOIN_TILES, FIRE_TOLD_TILES, FIRE_TOOK_KINDS, LIGHTNING_PLACE_RADIUS } from './constants';
import { buildingName, itemName, listText, nearestPlace, stockpileName, zoneName, type MessageEnv } from './messages';

/** A fire that burns, saved with the interface's state while it does (`UiState.fires`). */
export interface FireTold {
  /** Its first tile: where its line goes, and what its heading is read from. */
  at: TileIndex;
  /** The tiles that have caught, those burnt out among them. */
  total: number;
  /** The tiles that burn now. */
  live: TileIndex[];
  /** Those of them that are trees. */
  trees: TileIndex[];
  /** The trees that caught, standing or not. */
  wood: number;
  /** The trees that are gone. */
  felled: number;
  /** Whether its burning was told (or that it started, for one no lightning lit), and its reaching something of the hall's. */
  told: boolean;
  reached: boolean;
  /** What burnt in it, by item type. */
  took: [string, number][];
  /** The hall's dwarves it burned, by name. */
  burned: string[];
}

/** Lines a fire has for the log: the key and words of a new one, or the newest words of the one that stands. */
export interface FireSays {
  readonly fire: FireTold;
  readonly what: 'burning' | 'grows' | 'reached' | 'out';
  readonly key: string;
  readonly text: string;
  readonly focus: TileIndex;
}

function near(readers: ReaderSet, a: TileIndex, b: TileIndex, reach: number): boolean {
  const p = readers.map.unpack(a), q = readers.map.unpack(b);
  return Math.abs(p.x - q.x) <= reach && Math.abs(p.y - q.y) <= reach && Math.abs(p.z - q.z) <= reach;
}

/** The burning fire a tile belongs to: the first with a burning tile within `reach` of it. */
export function fireNear(readers: ReaderSet, fires: readonly FireTold[], tile: TileIndex, reach = FIRE_JOIN_TILES): FireTold | undefined {
  return fires.find((f) => f.live.some((t) => near(readers, t, tile, reach)));
}

function catches(readers: ReaderSet, fire: FireTold, tile: TileIndex): void {
  if (fire.live.includes(tile)) return;
  fire.live.push(tile);
  fire.total += 1;
  if (readers.map.kindAt(tile) === TileKind.Tree) { fire.trees.push(tile); fire.wood += 1; }
}

export function newFire(readers: ReaderSet, tile: TileIndex): FireTold {
  const fire: FireTold = { at: tile, total: 0, live: [], trees: [], wood: 0, felled: 0, told: false, reached: false, took: [], burned: [] };
  catches(readers, fire, tile);
  return fire;
}

/** The hall's own thing a burning tile lies on or beside: a building, a stockpile or a farm, by name; null for none. */
function reachedAt(env: MessageEnv, tile: TileIndex): string | null {
  if (!env.readers.has('14')) return null;
  const b = env.readers.of<BuildingsReader>('14');
  const map = env.readers.map;
  for (const [dx, dy] of [[0, 0], [0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
    const p = map.unpack(tile);
    if (!map.inBounds(p.x + dx, p.y + dy, p.z)) continue;
    const i = map.index(p.x + dx, p.y + dy, p.z);
    for (const zone of b.zonesAt(i)) {
      const type = b.zone(zone)?.type;
      if (type === 'stockpile') return stockpileName(env, zone);
      if (type === 'farm_plot') return zoneName(env, zone);
    }
    const id = b.at(i);
    if (id !== 0 && b.get(id)?.state !== 'planned') return buildingName(env, id) || null;
  }
  return null;
}

/** Which way a fire has gone from its first tile, as an edge of the map ("east"); null while it is all round it. */
function heading(readers: ReaderSet, fire: FireTold): 'n' | 'e' | 's' | 'w' | null {
  if (fire.live.length === 0) return null;
  const from = readers.map.unpack(fire.at);
  let dx = 0, dy = 0;
  for (const t of fire.live) {
    const p = readers.map.unpack(t);
    dx += p.x - from.x;
    dy += p.y - from.y;
  }
  dx /= fire.live.length;
  dy /= fire.live.length;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < FIRE_HEADING_TILES) return null;
  return Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'e' : 'w') : (dy > 0 ? 's' : 'n');
}

function burning(env: MessageEnv, fire: FireTold, what: 'burning' | 'grows'): FireSays {
  const s = env.strings;
  const place = nearestPlace(env, fire.at, LIGHTNING_PLACE_RADIUS);
  const way = heading(env.readers, fire);
  const key = `announce.wildfire.${fire.wood >= FIRE_FOREST_TREES ? 'forest' : 'grass'}`;
  const text = s.get(key, {
    where: place === null ? s.get('announce.wildfire.wilds') : s.get('announce.wildfire.near', { place }),
    n: fire.total,
    way: way === null ? '' : s.get('announce.wildfire.goes', { side: s.get(`ui.edge.${way}`) }),
  });
  return { fire, what, key, text, focus: fire.at };
}

/** "It took 31 trees and 26 logs, and burned Asa, Magnar and Vidar."; '' for a fire that took nothing of note. */
function took(env: MessageEnv, fire: FireTold): string {
  const s = env.strings;
  const goods = [...fire.took].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  const rest = goods.slice(FIRE_TOOK_KINDS).reduce((n, [, count]) => n + count, 0);
  const parts = [
    ...(fire.felled === 0 ? [] : [s.get('announce.wildfire.trees', { n: fire.felled })]),
    ...goods.slice(0, FIRE_TOOK_KINDS).map(([type, n]) => `${n} ${itemName(env.registry, s, type, n)}`),
    ...(rest === 0 ? [] : [s.get('announce.wildfire.other_things', { n: rest })]),
  ];
  const first = fire.burned.map((name) => name.split(' ')[0] ?? name);
  const who = listText(s, first.length > FIRE_BURNED_NAMES + 1
    ? [...first.slice(0, FIRE_BURNED_NAMES), s.get('announce.wildfire.more', { n: first.length - FIRE_BURNED_NAMES })] : first, 'and');
  if (parts.length === 0) return who === '' ? '' : s.get('announce.wildfire.burned', { who });
  const what = listText(s, parts, 'and');
  return who === '' ? s.get('announce.wildfire.took', { what }) : s.get('announce.wildfire.took_burned', { what, who });
}

/** What the log says of one event of a fire: nothing, or one or two lines (its burning, then what it has reached). */
export function fireSays(env: MessageEnv, fires: FireTold[], event: GameEvent): FireSays[] {
  const { readers } = env;
  const e = event as unknown as Record<string, unknown>;
  if (event.type === 'ItemDestroyed' || event.type === 'BurnDamage') {
    // A burnt thing's own tile is not in its event: with several fires at once it goes to the largest.
    const largest = [...fires].sort((a, b) => b.live.length - a.live.length)[0];
    if (largest === undefined) return [];
    if (event.type === 'ItemDestroyed') {
      const type = String(e['itemType'] ?? '');
      const category = env.registry.table<{ id: string; category?: string }>('items').byId(type)?.category ?? '';
      if (e['reason'] !== 'burned' || category.startsWith('refuse')) return [];
      const n = typeof e['count'] === 'number' ? e['count'] : 1;
      const row = largest.took.find(([id]) => id === type);
      if (row === undefined) largest.took.push([type, n]);
      else row[1] += n;
      return [];
    }
    const id = Number(e['id'] ?? 0) as EntityId;
    const creature = readers.entities.get(id, C.Creature);
    if (creature === undefined || creature.faction !== 'fortress' || !readers.entities.has(id, C.Brain)) return [];
    const p = readers.entities.get(id, C.Position);
    const fire = (p === undefined ? undefined : fireNear(readers, fires, readers.map.index(p.x, p.y, p.z))) ?? largest;
    if (!fire.burned.includes(creature.name)) fire.burned.push(creature.name);
    return [];
  }
  const tiles = (Array.isArray(e['tiles']) ? e['tiles'] : [e['tile']]).filter((t): t is TileIndex => typeof t === 'number');
  if (event.type === 'FireSpread') {
    const grown = new Set<FireTold>();
    for (const t of tiles) {
      let fire = fireNear(readers, fires, t, 1);
      if (fire === undefined) { fire = newFire(readers, t); fires.push(fire); }
      else catches(readers, fire, t);
      grown.add(fire);
      // Two fires that meet are one, the older one's line.
      for (const other of fires.filter((f) => f !== fire && fireNear(readers, [f], t, 1) !== undefined)) {
        join(fire, other);
        fires.splice(fires.indexOf(other), 1);
        grown.delete(other);
      }
    }
    return [...grown].flatMap((fire) => tellGrown(env, fire, tiles));
  }
  if (event.type !== 'FireOut') return [];
  const out: FireSays[] = [];
  const gone = new Set(tiles);
  for (const fire of fires.slice()) {
    if (!fire.live.some((t) => gone.has(t))) continue;
    fire.felled += fire.trees.filter((t) => gone.has(t) && readers.map.kindAt(t) !== TileKind.Tree).length;
    fire.trees = fire.trees.filter((t) => !gone.has(t));
    fire.live = fire.live.filter((t) => !gone.has(t));
    if (fire.live.length > 0) continue;
    fires.splice(fires.indexOf(fire), 1);
    const took_ = took(env, fire);
    if (!fire.told && !fire.reached && fire.took.length === 0 && fire.burned.length === 0) continue;
    const place = nearestPlace(env, fire.at, LIGHTNING_PLACE_RADIUS);
    // One nobody was told of says where it was.
    const key = fire.told || fire.reached || place === null ? 'announce.fire_out' : 'announce.wildfire.out_near';
    const said = env.strings.get(key, { place: place ?? '' });
    out.push({ fire, what: 'out', key, text: took_ === '' ? said : `${said} ${took_}`, focus: fire.at });
  }
  return out;
}

function join(fire: FireTold, other: FireTold): void {
  fire.total += other.total;
  fire.live.push(...other.live);
  fire.trees.push(...other.trees);
  fire.wood += other.wood;
  fire.felled += other.felled;
  if (other.told && !fire.told) fire.at = other.at;
  fire.told ||= other.told;
  fire.reached ||= other.reached;
  for (const [type, n] of other.took) {
    const row = fire.took.find(([id]) => id === type);
    if (row === undefined) fire.took.push([type, n]);
    else row[1] += n;
  }
  for (const name of other.burned) if (!fire.burned.includes(name)) fire.burned.push(name);
}

function tellGrown(env: MessageEnv, fire: FireTold, tiles: readonly TileIndex[]): FireSays[] {
  const out: FireSays[] = [];
  const at = fire.reached ? undefined : tiles.find((t) => fire.live.includes(t) && reachedAt(env, t) !== null);
  if (fire.total >= FIRE_TOLD_TILES) {
    out.push(burning(env, fire, fire.told ? 'grows' : 'burning'));
    fire.told = true;
  }
  if (at === undefined) return out;
  fire.reached = true;
  // The first the hall hears of a small fire is that it burns at its door.
  const key = fire.told ? 'announce.wildfire.reached' : 'announce.wildfire.burns_at';
  out.push({ fire, what: 'reached', key, text: env.strings.get(key, { place: reachedAt(env, at) ?? '' }), focus: at });
  return out;
}

/**
 * The fires of a game loaded with none on record (an older save): each run of burning tiles that lie within
 * `FIRE_JOIN_TILES` of each other is a fire, told when it grows as a new one is.
 */
export function firesFound(readers: ReaderSet, burningTiles: readonly TileIndex[]): FireTold[] {
  const fires: FireTold[] = [];
  const left = new Set(burningTiles);
  for (const seed of burningTiles) {
    if (!left.delete(seed)) continue;
    const fire = newFire(readers, seed);
    for (let k = 0; k < fire.live.length; k += 1) {
      for (const t of [...left]) if (near(readers, fire.live[k] as TileIndex, t, FIRE_JOIN_TILES)) { left.delete(t); catches(readers, fire, t); }
    }
    fires.push(fire);
  }
  return fires;
}
