/**
 * The great moments (24 § Announcements and the log): the first sight of a cavern and the midwinter
 * feast. What the first line of a cavern says of it, read from what the breach has just shown, and
 * where the feast is.
 */

import { C } from '@core/components';
import { CAVERN_1_Z_MAX, CAVERN_1_Z_MIN, CAVERN_2_Z_MAX, CAVERN_2_Z_MIN, CAVERN_3_Z_MAX, CAVERN_3_Z_MIN } from '@core/constants';
import { FLUID_LEVEL_MASK, FLUID_TYPE_BIT, TileFlag, TileKind } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import type { TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { Registry } from '@core/registry';
import { cavernOver } from '@systems/terrain/api';
import { GROVE_CAVERN } from '@systems/terrain/grove';
import { BRINK_HERE, BRINK_LONG, BRINK_STIRS, BRINK_THINGS, CAVERN_WONDER_SHROOMS } from './constants';
import type { Strings } from './strings';
import { capitalize, listText } from './messages';

const BANDS: Readonly<Record<number, readonly [number, number]>> = {
  1: [CAVERN_1_Z_MIN, CAVERN_1_Z_MAX], 2: [CAVERN_2_Z_MIN, CAVERN_2_Z_MAX], 3: [CAVERN_3_Z_MIN, CAVERN_3_Z_MAX],
};

/** What a cavern just seen has to show, the rarest first: the second's lanternwood grove, fire, giant mushrooms, a lake; else only its size. */
export type CavernSight = 'grove' | 'fire' | 'shrooms' | 'lake' | 'dark';

/**
 * What the player sees of a cavern: the discovered tiles of its band and the two levels under it, its ground and the beds
 * of its lakes and pools (the Sea of Fire's surface under the third): any magma; `CAVERN_WONDER_SHROOMS` giant mushrooms or more; any water; none of them.
 */
export function cavernSight(readers: ReaderSet, cavern: number): CavernSight {
  const band = BANDS[cavern];
  if (band === undefined) return 'dark';
  if (cavern === GROVE_CAVERN && groveOf(readers).length > 0) return 'grove';
  const map = readers.map;
  const level = map.w * map.h;
  let shrooms = 0;
  let water = false;
  for (let i = Math.max(0, band[0] - 2) * level; i < Math.min(map.d, band[1] + 1) * level; i += 1) {
    if ((map.flagsAt(i) & TileFlag.Discovered) === 0) continue;
    const fluid = map.fluidAt(i);
    if ((fluid & FLUID_LEVEL_MASK) !== 0) {
      if ((fluid & FLUID_TYPE_BIT) !== 0) return 'fire';
      water = true;
    } else if (map.kindAt(i) === TileKind.Tree) shrooms += 1;
  }
  return shrooms >= CAVERN_WONDER_SHROOMS ? 'shrooms' : water ? 'lake' : 'dark';
}

/** The string key of a cavern's first line; null for an event that names no cavern (a test's). */
export function wonderKey(readers: ReaderSet, cavern: unknown): string | null {
  if (typeof cavern !== 'number' || BANDS[cavern] === undefined) return null;
  const sight = cavernSight(readers, cavern);
  // The third cavern is the Sea of Fire's, or the warm dark above it.
  return `announce.cavern_wonder.${cavern}.${cavern === 3 && sight !== 'fire' ? 'dark' : sight}`;
}

/** The first line's sight of a cavern in words; where the land has no water of its own and the cavern shows some, that too (T-1786). */
export function wonderText(readers: ReaderSet, strings: Strings, cavern: unknown, breach: TileIndex): string {
  const key = wonderKey(readers, cavern);
  if (key === null) return strings.get('announce.cavern_breached_unplaced');
  const said = strings.get(key, { where: groveFrom(readers, strings, breach) });
  const band = BANDS[Number(cavern)] as readonly [number, number];
  return waterIn(readers, band[0] - 2, band[1], true) && !waterIn(readers, band[1] + 1, readers.map.d - 1, false) ? `${said} ${strings.get('announce.cavern_wonder.water')}` : said;
}

/** Whether there is water, liquid or frozen, on the levels from `low` to `high`; `seen`: only what is discovered, else only under the open sky. */
function waterIn(readers: ReaderSet, low: number, high: number, seen: boolean): boolean {
  const map = readers.map;
  const level = map.w * map.h;
  for (let i = Math.max(0, low) * level; i < Math.min(map.d, high + 1) * level; i += 1) {
    const fluid = map.fluidAt(i);
    if ((fluid & FLUID_LEVEL_MASK) === 0 || (fluid & FLUID_TYPE_BIT) !== 0) continue;
    if (seen ? (map.flagsAt(i) & TileFlag.Discovered) !== 0 : map.isOutdoor(i)) return true;
  }
  return false;
}

/** The standing trees of the lanternwood grove (03). */
function groveOf(readers: ReaderSet): readonly TileIndex[] {
  return readers.has('03') ? readers.of<{ lanternGrove?(): readonly TileIndex[] }>('03').lanternGrove?.() ?? [] : [];
}

/** The way from one tile to another as a word's key: `north`, `north_east`, …; `here` within `near` tiles. */
function wayTo(readers: ReaderSet, from: TileIndex, to: TileIndex, near = BRINK_HERE): string {
  const a = readers.map.unpack(from);
  const b = readers.map.unpack(to);
  return compassWay(b.x - a.x, b.y - a.y, near);
}

/** The way of so many steps east and south as a word's key; `here` within `near` tiles. */
export function compassWay(dx: number, dy: number, near = 0): string {
  if (Math.max(Math.abs(dx), Math.abs(dy)) <= near) return 'here';
  const ns = Math.abs(dy) * 2 > Math.abs(dx) ? (dy < 0 ? 'north' : 'south') : '';
  const ew = Math.abs(dx) * 2 > Math.abs(dy) ? (dx < 0 ? 'west' : 'east') : '';
  return [ns, ew].filter((w) => w !== '').join('_');
}

/** Where the grove shines from the breach it was seen from: "Far off to the south, 3 levels down,". */
export function groveFrom(readers: ReaderSet, strings: Strings, breach: TileIndex): string {
  const grove = groveOf(readers);
  const middle = grove[grove.length >> 1];
  if (middle === undefined) return '';
  const way = strings.get(`ui.brink.way.${wayTo(readers, breach, middle)}`);
  const n = readers.map.unpack(breach).z - readers.map.unpack(middle).z;
  return strings.get(n > 0 ? 'ui.brink.far_below' : 'ui.brink.far', { way, n });
}

/** The way to a tile and how far it is, on the level: "a long way to the south", "some way to the north-east", "close by". */
function farWay(readers: ReaderSet, strings: Strings, from: TileIndex, to: TileIndex): string {
  const a = readers.map.unpack(from);
  const b = readers.map.unpack(to);
  const key = wayTo(readers, from, to);
  const way = strings.get(`ui.brink.way.${key}`);
  if (key === 'here') return way;
  return strings.get(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) >= BRINK_LONG ? 'ui.brink.long_way' : 'ui.brink.some_way', { way });
}

/** Where an unseen vein lies from the hearth: "a long way to the south". Without a hearth, from the middle of the map. */
export function paleFrom(readers: ReaderSet, strings: Strings, vein: TileIndex): string {
  const map = readers.map;
  const buildings = readers.has('14') ? readers.of<BuildingsReader>('14') : null;
  const hearth = buildings?.get(buildings.hearth())?.footprint[0];
  const from = hearth ?? map.index(map.w >> 1, map.h >> 1, 0);
  if (hearth !== undefined && wayTo(readers, from, vein) === 'here') return strings.get('ui.brink.pale_under');
  const way = capitalize(farWay(readers, strings, from, vein));
  return hearth === undefined ? way : strings.get('ui.brink.pale_from_hearth', { way });
}

/**
 * 03 § Discovery, the word at the brink: what the first dwarf on a cavern's floor says of it, from what the
 * player can see of it already, up to `BRINK_THINGS`: the grove that shines and the way to it, a lake (or fire),
 * the dearest ore or gem in its walls by its colour and the way to it, tall mushrooms, and something that moves.
 * `pale` is a tile of a deepsilver vein nobody has seen (the third cavern's word alone): it comes first, with how far.
 */
export function brinkWords(readers: ReaderSet, registry: Registry, strings: Strings, cavern: number, at: TileIndex, pale: TileIndex = -1): string {
  const band = BANDS[cavern];
  if (band === undefined) return strings.get('ui.brink.dark');
  const map = readers.map;
  const level = map.w * map.h;
  const materials = registry.table<{ id: string; class?: string; value?: number; color?: string }>('materials');
  const seen = (i: TileIndex): boolean => (map.flagsAt(i) & TileFlag.Discovered) !== 0;
  let water = false;
  let fire = false;
  let trees = 0;
  let vein: { tile: TileIndex; value: number; color: string } | null = null;
  // Its ground lies a level under its band, and a lake's water one more.
  for (let i = Math.max(0, band[0] - 2) * level; i < Math.min(map.d, band[1] + 1) * level; i += 1) {
    if (!seen(i)) continue;
    const fluid = map.fluidAt(i);
    if ((fluid & FLUID_LEVEL_MASK) !== 0) {
      if ((fluid & FLUID_TYPE_BIT) !== 0) fire = true;
      else water = true;
      continue;
    }
    const kind = map.kindAt(i);
    if (kind === TileKind.Tree) trees += 1;
    if (kind !== TileKind.Wall) continue;
    const row = materials.byIndex(map.materialAt(i));
    if (row === undefined || (row.class !== 'ore' && row.class !== 'gem') || (row.value ?? 0) <= (vein?.value ?? 0)) continue;
    const color = /_([a-z]+)$/.exec(row.color ?? '')?.[1] ?? '';
    if (strings.has(`ui.brink.color.${color}`)) vein = { tile: i, value: row.value ?? 0, color };
  }
  const way = (to: TileIndex): string => strings.get(`ui.brink.way.${wayTo(readers, at, to)}`);
  const grove = cavern === GROVE_CAVERN ? groveOf(readers) : [];
  const things: string[] = [];
  const here = map.unpack(at);
  if (pale >= 0) things.push(strings.get('ui.brink.pale', { way: farWay(readers, strings, at, pale) }));
  if (grove.length > 0) things.push(strings.get('ui.brink.grove', { way: way(grove[grove.length >> 1] as TileIndex) }));
  if (fire) things.push(strings.get('ui.brink.fire'));
  else if (water) things.push(strings.get('ui.brink.lake'));
  if (vein !== null) things.push(strings.get('ui.brink.vein', { color: strings.get(`ui.brink.color.${vein.color}`), way: way(vein.tile) }));
  if (trees >= CAVERN_WONDER_SHROOMS) things.push(strings.get('ui.brink.shrooms'));
  const lives = readers.entities.with(C.Creature).some((id) => {
    const p = readers.entities.get(id, C.Position);
    if (p === undefined || p.z < band[0] - 1 || p.z > band[1] || readers.entities.get(id, C.Creature)?.faction === 'fortress') return false;
    return seen(map.index(p.x, p.y, p.z)) && Math.max(Math.abs(p.x - here.x), Math.abs(p.y - here.y)) <= BRINK_STIRS;
  });
  if (lives) things.push(strings.get('ui.brink.stirs'));
  return things.length === 0 ? strings.get('ui.brink.dark') : listText(strings, things.slice(0, BRINK_THINGS), 'and');
}

/**
 * 03 § Discovery, the far shore (T-1785): the way to it, what would reach it, and one thing worth it that has been seen
 * near its bank: the grove that shines, an ore or a gem by its colour, a wood of mushrooms.
 */
export function farShoreParams(readers: ReaderSet, registry: Registry, strings: Strings, e: Readonly<Record<string, unknown>>): Record<string, string> {
  const [at, shore, floors] = [Number(e['tile']), Number(e['shore']), Number(e['floors'])];
  return {
    across: strings.get(floors > 0 ? 'ui.far_shore.water' : 'ui.far_shore.rock'),
    way: strings.get(`ui.brink.way.${wayTo(readers, at, shore, 0)}`),
    price: farShorePrice(strings, floors, Number(e['rock'])),
    thing: overThere(readers, registry, strings, Number(e['cavern']), shore),
  };
}

/** "2 floors", "2 tiles of rock dug away", "1 floor and 2 tiles of rock dug away". */
export function farShorePrice(strings: Strings, floors: number, rock: number): string {
  const [f, r] = [strings.get('ui.far_shore.floors', { n: floors }), strings.get('ui.far_shore.dig', { n: rock })];
  return rock === 0 ? f : floors === 0 ? r : strings.get('ui.far_shore.both', { floors: f, rock: r });
}

function overThere(readers: ReaderSet, registry: Registry, strings: Strings, cavern: number, shore: TileIndex): string {
  const { map } = readers;
  const label = readers.pathing.labelOf(shore, 'walker');
  const steps = readers.pathing.searchEdges('walker');
  const ground = new Set<TileIndex>([shore]);
  for (const t of ground) steps(t, (to) => { if (cavernOver(map, to) === cavern && readers.pathing.labelOf(to, 'walker') === label) ground.add(to); });
  const beside = new Set<TileIndex>();
  for (const t of ground) for (const n of map.neighbors(t)) if (!ground.has(n) && (map.flagsAt(n) & TileFlag.Discovered) !== 0) beside.add(n);
  if (cavern === GROVE_CAVERN && groveOf(readers).some((t) => beside.has(t))) return strings.get('ui.far_shore.grove');
  const materials = registry.table<{ id: string; class?: string; value?: number; color?: string }>('materials');
  let trees = 0;
  let vein: { value: number; color: string } | null = null;
  for (const t of beside) {
    if (map.kindAt(t) === TileKind.Tree) trees += 1;
    if (map.kindAt(t) !== TileKind.Wall) continue;
    const row = materials.byIndex(map.materialAt(t));
    if (row === undefined || (row.class !== 'ore' && row.class !== 'gem') || (row.value ?? 0) <= (vein?.value ?? 0)) continue;
    const color = /_([a-z]+)$/.exec(row.color ?? '')?.[1] ?? '';
    if (strings.has(`ui.brink.color.${color}`)) vein = { value: row.value ?? 0, color };
  }
  if (vein !== null) return strings.get('ui.far_shore.vein', { color: strings.get(`ui.brink.color.${vein.color}`) });
  return trees >= CAVERN_WONDER_SHROOMS ? strings.get('ui.far_shore.shrooms') : '';
}

/** Where the feast is: the seat in the middle of those its guests go to, on the level most of them are on; with none, the hearth. */
export function feastTile(readers: ReaderSet): TileIndex | undefined {
  const map = readers.map;
  const levels = new Map<number, TileIndex[]>();
  for (const id of readers.entities.with(C.Brain)) {
    const brain = readers.entities.get(id, C.Brain);
    if ((brain?.activity !== 'feast' && brain?.activity !== 'harvest') || brain.targetTile < 0) continue;
    const z = map.unpack(brain.targetTile).z;
    levels.set(z, [...(levels.get(z) ?? []), brain.targetTile]);
  }
  const seats = Array.from(levels.values()).sort((a, b) => b.length - a.length)[0];
  if (seats === undefined) {
    if (!readers.has('14')) return undefined;
    const buildings = readers.of<BuildingsReader>('14');
    return buildings.get(buildings.hearth())?.footprint[0];
  }
  const at = seats.map((t) => map.unpack(t));
  const x = at.reduce((n, p) => n + p.x, 0) / at.length;
  const y = at.reduce((n, p) => n + p.y, 0) / at.length;
  const far = (k: number): number => Math.abs((at[k] as { x: number }).x - x) + Math.abs((at[k] as { y: number }).y - y);
  return seats[seats.map((_, k) => k).sort((a, b) => far(a) - far(b))[0] as number];
}
