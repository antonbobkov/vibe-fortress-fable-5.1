/**
 * The `passage` hook: `02-systems/08-animals-and-domestication.md` § Habits, passage. On the first day of
 * each season its habit names, a herd is due with `PASSAGE_PERMILLE`: it comes on a day of that season at
 * one edge of the map, crosses it in `crossing` days, grazing by day and sleeping by night, and leaves at
 * the opposite edge. The fortress is told the day before and the day it comes. The species comes in no
 * other way, and no cap or lifetime sends it off. While a herd is on the map its habit's `follower` comes
 * `drawnTimes` as readily: the odds beyond its own once are drawn here, so its old days stay.
 *
 * Every draw is on `PASSAGE_STREAM`, and a map with no such species never makes the stream.
 */

import { C, type Wild } from '@core/components';
import { DAYS_PER_SEASON, MAX_CREATURES, TICKS_PER_DAY } from '@core/constants';
import type { RngStream } from '@core/rng';
import type { TickContext } from '@core/system';
import type { Edge, EntityId, MovementClass, TileIndex } from '@core/types';
import { grassNear, movementClassOf, tileOf, type BrainHost } from './brain';
import { GRAZE_SEARCH_RADIUS, GRAZE_TICKS, PASSAGE_PERMILLE, PASSAGE_STRAY_TILES } from './constants';
import { dangerousQuiet, edgeSpawnTiles, groupTiles, regionSurfaceSpecies, spawnGroup, spawnPermille, surfaceCap, type SpawnHost } from './spawn';

const SEASONS: readonly string[] = ['spring', 'summer', 'autumn', 'winter'];
const EDGES: readonly Edge[] = ['n', 'e', 's', 'w'];
const OPPOSITE: Readonly<Record<Edge, Edge>> = { n: 's', s: 'n', e: 'w', w: 'e' };

/** A herd that is due: the day it comes (days since the game's first) and the edge it comes in at. */
export interface PassageDue { readonly species: number; readonly day: number; readonly from: Edge }

/** The later species of the region that come in passage, in any season, ascending. */
export function passers(host: SpawnHost): number[] {
  return host.facts.withHook('passage').filter((s) => host.hasFauna?.(s) !== false &&
    host.facts.row(s)?.biomes?.some((b) => b.biome === host.biome && b.weight > 0) === true);
}

export class Passages {
  readonly due: PassageDue[] = [];

  /** The first day of a season: whether each such species has its passage in it, and when and where. */
  seasonal(host: SpawnHost, stream: () => RngStream, season: number, tick: number): void {
    for (const species of passers(host)) {
      const params = host.facts.habitOf(species)?.params;
      if (params?.seasons?.includes(SEASONS[season] as never) !== true) continue;
      const rng = stream();
      if (!rng.chance(PASSAGE_PERMILLE)) continue;
      const today = Math.floor(tick / TICKS_PER_DAY);
      const day = today + rng.int(2, DAYS_PER_SEASON - 2 - (params.crossing ?? 1));
      const from = EDGES[rng.int(0, EDGES.length - 1)] as Edge;
      this.due.push({ species, day, from });
    }
  }

  /** Each day: the herd due tomorrow is told of, today's comes, and what follows a herd may come too. */
  daily(host: SpawnHost, brain: BrainHost, ctx: TickContext, stream: () => RngStream, season: number): void {
    const today = Math.floor(ctx.tick / TICKS_PER_DAY);
    for (const p of this.due.slice()) {
      const said = { type: 'HerdPassage', species: host.facts.idOf(p.species), from: p.from, to: OPPOSITE[p.from] } as const;
      if (p.day === today + 1) ctx.emit({ ...said, when: 'due', count: 0 });
      if (p.day > today) continue;
      this.due.splice(this.due.indexOf(p), 1);
      const count = this.come(host, brain, stream(), p);
      if (count > 0) ctx.emit({ ...said, when: 'begun', count });
    }
    this.follow(host, brain, ctx, stream, season);
  }

  private come(host: SpawnHost, brain: BrainHost, rng: RngStream, p: PassageDue): number {
    const { map } = host;
    const row = host.facts.row(p.species);
    const cls = (row?.movementClass ?? 'walker') as MovementClass;
    const side = (edge: Edge) => (t: TileIndex): boolean => edge === 'n' ? map.yOf(t) === 0 : edge === 's' ? map.yOf(t) === map.h - 1 : edge === 'w' ? map.xOf(t) === 0 : map.xOf(t) === map.w - 1;
    const tiles = edgeSpawnTiles(host, cls);
    const ends = tiles.filter(side(OPPOSITE[p.from]));
    const starts = tiles.filter(side(p.from)).filter((t) => ends.some((e) => host.pathing.reachable(t, e, cls)));
    if (starts.length === 0) return 0;
    const anchor = starts[rng.int(0, starts.length - 1)] as TileIndex;
    const over = ends.filter((e) => host.pathing.reachable(anchor, e, cls));
    const [lo, hi] = row?.group ?? [1, 1];
    const n = Math.min(rng.int(lo, hi), Math.max(0, MAX_CREATURES - host.creatureCount()));
    const days = host.facts.habitOf(p.species)?.params.crossing ?? 1;
    const across = (t: TileIndex): number => (p.from === 'n' || p.from === 's' ? map.xOf(t) : map.yOf(t));
    let count = 0;
    for (const from of groupTiles(host, anchor, n, cls)) {
      if (count >= n) break;
      const to = over.reduce((best, e) => (Math.abs(across(e) - across(from)) < Math.abs(across(best) - across(from)) ? e : best), over[0] as TileIndex);
      const id = host.spawn(p.species, from);
      const w = brain.entities.get(id, C.Wild);
      if (w !== undefined) brain.entities.add(id, C.Wild, { ...w, cross: { from, to, days } });
      count += 1;
    }
    return count;
  }

  private follow(host: SpawnHost, brain: BrainHost, ctx: TickContext, stream: () => RngStream, season: number): void {
    const { entities } = brain;
    const herds = new Set(entities.with(C.Wild).filter((id) => entities.get(id, C.Wild)?.cross !== undefined).map((id) => entities.get(id, C.Creature)?.species ?? 0));
    for (const herd of Array.from(herds).sort((a, b) => a - b)) {
      const { follower, drawnTimes = 1 } = host.facts.habitOf(herd)?.params ?? {};
      const species = follower === undefined ? 0 : host.facts.indexOf(follower);
      const weight = regionSurfaceSpecies(host, season).find(([s]) => s === species)?.[1] ?? 0;
      const cap = weight <= 0 ? 0 : surfaceCap(host, species, weight);
      if (cap <= 0 || host.countWild(species) >= cap || host.creatureCount() >= MAX_CREATURES || dangerousQuiet(host, ctx.tick)) continue;
      const rng = stream();
      if (!rng.chance(Math.min(1000, spawnPermille(weight) * (drawnTimes - 1)))) continue;
      const cls = (host.facts.row(species)?.movementClass ?? 'walker') as MovementClass;
      const pool = edgeSpawnTiles(host, cls);
      if (pool.length === 0) continue;
      const drawn = Object.create(host, { rng: { value: rng } }) as SpawnHost;
      const group = spawnGroup(drawn, species, pool[rng.int(0, pool.length - 1)] as TileIndex, cls, cap);
      if (group.ids.length > 0 && host.facts.isDangerous(species)) host.lastDangerousTick = ctx.tick;
      for (const id of group.ids) ctx.emit({ type: 'AnimalSpawned', id, species: host.facts.idOf(species) });
    }
  }

  serialize(): { passages?: PassageDue[] } {
    return this.due.length === 0 ? {} : { passages: this.due.map((p) => ({ ...p })) };
  }

  deserialize(state: { passages?: readonly PassageDue[] }): void {
    this.due.length = 0;
    for (const p of state.passages ?? []) this.due.push({ ...p });
  }
}

/** One think of an animal in passage: on to its place in the crossing, or a mouthful of grass there. `over` when it has come across. */
export function crossing(host: BrainHost, ctx: TickContext, id: EntityId, w: Wild): 'on' | 'over' {
  const { map } = host;
  const at = tileOf(host, id);
  const go = w.cross as NonNullable<Wild['cross']>;
  const far = (a: TileIndex, b: TileIndex): number => Math.max(Math.abs(map.xOf(a) - map.xOf(b)), Math.abs(map.yOf(a) - map.yOf(b)));
  const total = go.days * TICKS_PER_DAY;
  const gone = ctx.tick - w.arrivedTick;
  // Whatever held it up (a wall across its way, a fright), a day more is the most it stays.
  if (at === go.to || gone >= total + TICKS_PER_DAY) return 'over';
  const heading = host.movement?.walkTarget(id) ?? -1;
  if (heading >= 0 && heading !== at && host.movement?.walkTo(id, heading, 'wander', ctx) !== 'unreachable') return 'on';
  const cls = movementClassOf(host, id);
  // Its place now: so far along the line between its edges; the first further on that it can stand on.
  for (let k = Math.min(gone, total); k <= total; k += Math.max(1, Math.floor(total / 40))) {
    const x = map.xOf(go.from) + Math.round(((map.xOf(go.to) - map.xOf(go.from)) * k) / total);
    const y = map.yOf(go.from) + Math.round(((map.yOf(go.to) - map.yOf(go.from)) * k) / total);
    const z = map.columnSurfaceZ(x, y);
    if (z < 0) continue;
    const place = map.index(x, y, z);
    if (!host.readers.pathing.passable(place, cls) || !host.readers.pathing.reachable(at, place, cls)) continue;
    if (far(at, place) > PASSAGE_STRAY_TILES) {
      host.movement?.walkTo(id, place, 'wander', ctx);
      return 'on';
    }
    break;
  }
  if (gone >= total) {
    host.movement?.walkTo(id, go.to, 'wander', ctx);
    return 'on';
  }
  if (ctx.tick < w.stateUntil) return 'on';
  w.stateUntil = ctx.tick + GRAZE_TICKS;
  const grass = grassNear(host, at, Math.min(GRAZE_SEARCH_RADIUS, PASSAGE_STRAY_TILES));
  if (grass === at) host.grazed(at);
  else if (grass >= 0) host.movement?.walkTo(id, grass, 'wander', ctx);
  return 'on';
}
