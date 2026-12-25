/**
 * 16 § Squads, closing up: a squad on `hold` meets whoever comes up to one of its posts together. Those who cannot
 * strike him from where they stand step up beside him, and are back at their posts when he is down or gone.
 */
import { C } from '@core/components';
import type { EntityStore } from '@core/entities';
import { CROWD_FREE } from '@core/path-constants';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { CLOSE_UP_STEPS } from './constants';
import type { Posted } from './cover';
import { isCreatureHostile, isGuest } from './factions';
import type { TargetManager } from './targets';
import { hasShotToHand, rangeOf } from './threats';

interface Foe { readonly id: EntityId; readonly tile: TileIndex }

/** On one level and at arm's length. */
function beside(ctx: TickContext, a: TileIndex, b: TileIndex): boolean {
  const { map } = ctx.world;
  return map.zOf(a) === map.zOf(b) && Math.max(Math.abs(map.xOf(a) - map.xOf(b)), Math.abs(map.yOf(a) - map.yOf(b))) <= 1;
}

function tileOf(ctx: TickContext, id: EntityId): TileIndex {
  const p = ctx.world.entities.get(id, C.Position);
  return p === undefined ? -1 : ctx.world.map.index(p.x, p.y, p.z);
}

/** The foes on their feet at arm's length of a tile, by id. */
export function foesBeside(ctx: TickContext, m: EntityId, tile: TileIndex, targets: Pick<TargetManager, 'targetOf'>): Foe[] {
  const entities = ctx.world.entities as EntityStore;
  const out: Foe[] = [];
  for (const id of ctx.readers.spatial.onLevel(tile, 1, 'creature', 0)) {
    const at = tileOf(ctx, id);
    if (id === m || at < 0 || !beside(ctx, tile, at) || isGuest(entities, id) || entities.get(id, C.Hostile)?.stealthed === true ||
      entities.get(id, C.Body)?.conscious === false || (entities.get(id, C.Creature)?.cagedIn ?? 0) !== 0) continue;
    if (isCreatureHostile(entities, m, id, (e) => targets.targetOf(e))) out.push({ id, tile: at });
  }
  return out.sort((a, b) => a.id - b.id);
}

/** Whether a soldier strikes or shoots the foe it holds from where it stands. */
function strikesHeld(ctx: TickContext, m: EntityId, tile: TileIndex, targets: TargetManager): boolean {
  const held = targets.targetOf(m);
  const at = held === 0 ? -1 : tileOf(ctx, held);
  if (at < 0) return false;
  if (beside(ctx, tile, at)) return true;
  const entities = ctx.world.entities as EntityStore;
  const { map } = ctx.world;
  const range = rangeOf(entities, ctx.registry, m) ?? 0;
  const far = Math.max(Math.abs(map.xOf(tile) - map.xOf(at)), Math.abs(map.yOf(tile) - map.yOf(at))) + Math.abs(map.zOf(tile) - map.zOf(at)) * 2;
  return far <= range && hasShotToHand(ctx.readers, entities, ctx.registry, m) && ctx.readers.pathing.lineOfFire(tile, at);
}

/** A soldier on `hold` who cannot strike the foe it holds lets go of him for one at arm's length. */
export function strikeWhoIsBeside(ctx: TickContext, m: EntityId, tile: TileIndex, targets: TargetManager): void {
  if (strikesHeld(ctx, m, tile, targets)) return;
  const foe = foesBeside(ctx, m, tile, targets)[0];
  if (foe !== undefined) targets.setTarget(m, foe.id);
}

export const TRY = { v: 0 };
/** Whether a tile is a gap one tile wide: nobody walks on either side of it, east and west or north and south. */
export function gap(ctx: Pick<TickContext, 'world' | 'readers'>, t: TileIndex): boolean {
  const { map } = ctx.world;
  const p = map.unpack(t);
  const shut = (dx: number, dy: number): boolean => !map.inBounds(p.x + dx, p.y + dy, p.z) || !ctx.readers.pathing.passable(map.index(p.x + dx, p.y + dy, p.z), 'walker');
  return (shut(1, 0) && shut(-1, 0)) || (shut(0, 1) && shut(0, -1));
}

/**
 * The nearest foe to a post by steps on its level, of those about the squad's posts, and the tile beside him to strike
 * from: one with room on it (`CROWD_FREE`) before a crowded one. Null with none within `CLOSE_UP_STEPS`, or through a door.
 */
function stepUp(ctx: TickContext, post: TileIndex, foes: readonly Foe[], crowd: ReadonlyMap<TileIndex, number>, posts: ReadonlySet<TileIndex>): { foe: Foe; tile: TileIndex } | null {
  const { map } = ctx.world;
  const { pathing } = ctx.readers;
  const doorAt = (t: TileIndex): boolean => ctx.readers.has('14') && ctx.readers.of<{ doorAt(i: TileIndex): boolean }>('14').doorAt(t);
  const seen = new Set<TileIndex>([post]);
  let ring: TileIndex[] = [post];
  let full: { foe: Foe; tile: TileIndex } | null = null;
  for (let k = 0; ring.length > 0; k += 1) {
    for (const tile of ring) {
      const foe = foes.find((f) => beside(ctx, tile, f.tile));
      if (foe === undefined) continue;
      if ((crowd.get(tile) ?? 0) < CROWD_FREE) return { foe, tile };
      if (TRY.v !== 2 && (full === null || (TRY.v !== 0 && (crowd.get(tile) ?? 0) < (crowd.get(full.tile) ?? 0)))) full = { foe, tile };
    }
    if (k === CLOSE_UP_STEPS) break;
    if (TRY.v === 2 || TRY.v === 3) ring = ring.filter((tile) => !foes.some((f) => beside(ctx, tile, f.tile)));
    const next: TileIndex[] = [];
    for (const from of ring) {
      for (const [t, cost] of pathing.edges(from, 'walker')) {
        if ((TRY.v === 4 || TRY.v === 7 || ((TRY.v === 6 || TRY.v === 9) && !posts.has(t))) && gap(ctx, t) && !gap(ctx, from)) continue;
        if (seen.has(t) || !Number.isFinite(cost) || map.zOf(t) !== map.zOf(post) || doorAt(t) || !pathing.passable(t, 'walker', { faction: 'fortress' })) continue;
        seen.add(t);
        next.push(t);
      }
    }
    ring = next.sort((a, b) => a - b);
  }
  return full;
}

/**
 * One tick of a squad on `hold` that keeps its posts: the tile beside a foe that each member steps up to, with that foe
 * its target. `crowd` counts who strikes from each tile, of the squads on hold before this one too. Whoever has a foe to strike where it stands stays there, and so does whoever fights with a launcher or a channel.
 */
export function stepCloseUp(ctx: TickContext, members: readonly Posted[], targets: TargetManager, crowd: Map<TileIndex, number>): ReadonlyMap<EntityId, TileIndex> {
  const entities = ctx.world.entities as EntityStore;
  const out = new Map<EntityId, TileIndex>();
  // A foe about is some member's target already: a quiet watch asks nothing of the ground.
  if (!members.some((m) => m.up && targets.targetOf(m.id) !== 0)) return out;
  const foes = new Map<EntityId, Foe>();
  for (const { id, post } of members) for (const f of foesBeside(ctx, id, post, targets)) foes.set(f.id, f);
  if (foes.size === 0) return out;
  const about = [...foes.values()].sort((a, b) => a.id - b.id);
  const stand = (tile: TileIndex): void => { crowd.set(tile, (crowd.get(tile) ?? 0) + 1); };
  const free: Posted[] = [];
  for (const m of members) {
    if (!m.up) continue;
    const tile = tileOf(ctx, m.id);
    if (rangeOf(entities, ctx.registry, m.id) !== undefined) continue;
    if (strikesHeld(ctx, m.id, tile, targets)) stand(tile);
    else free.push(m);
  }
  const posts = new Set(members.map((m) => m.post));
  for (const m of free) {
    const to = stepUp(ctx, m.post, about, crowd, posts);
    if (to === null) continue;
    stand(to.tile);
    targets.setTarget(m.id, to.foe.id);
    out.set(m.id, to.tile);
  }
  return out;
}
