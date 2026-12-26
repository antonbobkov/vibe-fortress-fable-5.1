/**
 * 16 § Squads, closing up: a squad on `hold` meets whoever comes up to one of its posts together. Those who cannot
 * strike him from where they stand step to a post beside him that has room, and are back at their posts when he is down or gone.
 */
import { C } from '@core/components';
import type { EntityStore } from '@core/entities';
import { CROWD_FREE } from '@core/path-constants';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { CLOSE_UP_STEPS, STRIKERS_PER_TILE } from './constants';
import type { Posted } from './cover';
import { isCreatureHostile, isGuest } from './factions';
import { inFront } from './front';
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

/** Whether a soldier on `tile` strikes or shoots a creature from there; not one that is nowhere on the map, nor 0. */
export function strikesFromHere(ctx: TickContext, m: EntityId, tile: TileIndex, foe: EntityId): boolean {
  const at = foe === 0 ? -1 : tileOf(ctx, foe);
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
  if (strikesFromHere(ctx, m, tile, targets.targetOf(m))) return;
  const foe = foesBeside(ctx, m, tile, targets)[0];
  if (foe !== undefined) targets.setTarget(m, foe.id);
}

/**
 * The nearest foe to a post by steps on its level, of those about the squad's posts, and the tile beside him to strike
 * from: one with room on it (`CROWD_FREE`) before a crowded one, and none that is full (`STRIKERS_PER_TILE`). Only
 * one of the squad's posts will do. Null with none within `CLOSE_UP_STEPS`, or through a door.
 */
function stepUp(ctx: TickContext, post: TileIndex, foes: readonly Foe[], crowd: ReadonlyMap<TileIndex, number>, posts: ReadonlySet<TileIndex>): { foe: Foe; tile: TileIndex } | null {
  const { map } = ctx.world;
  const { pathing } = ctx.readers;
  const doorAt = (t: TileIndex): boolean => ctx.readers.has('14') && ctx.readers.of<{ doorAt(i: TileIndex): boolean }>('14').doorAt(t);
  const seen = new Set<TileIndex>([post]);
  let ring: TileIndex[] = [post];
  let crowded: { foe: Foe; tile: TileIndex } | null = null;
  for (let k = 0; ring.length > 0; k += 1) {
    for (const tile of ring) {
      const foe = posts.has(tile) ? foes.find((f) => beside(ctx, tile, f.tile)) : undefined;
      if (foe === undefined) continue;
      const there = crowd.get(tile) ?? 0;
      if (there < CROWD_FREE) return { foe, tile };
      if (there < STRIKERS_PER_TILE) crowded ??= { foe, tile };
    }
    if (k === CLOSE_UP_STEPS) break;
    const next: TileIndex[] = [];
    for (const from of ring) {
      for (const [t, cost] of pathing.edges(from, 'walker')) {
        if (seen.has(t) || !Number.isFinite(cost) || map.zOf(t) !== map.zOf(post) || doorAt(t) || !pathing.passable(t, 'walker', { faction: 'fortress' })) continue;
        seen.add(t);
        next.push(t);
      }
    }
    ring = next.sort((a, b) => a - b);
  }
  return crowded;
}

/**
 * One tick of a squad on `hold` that keeps its posts: the post beside a foe that each member steps up to, with that foe
 * its target. Whoever strikes a foe where it stands stays there, and so does whoever fights with a launcher or a channel; whoever
 * stands behind the front of a tile is free to step up.
 */
export function stepCloseUp(ctx: TickContext, members: readonly Posted[], targets: TargetManager): ReadonlyMap<EntityId, TileIndex> {
  const entities = ctx.world.entities as EntityStore;
  const out = new Map<EntityId, TileIndex>();
  // A foe about is some member's target already: a quiet watch asks nothing of the ground.
  if (!members.some((m) => m.up && targets.targetOf(m.id) !== 0)) return out;
  const foes = new Map<EntityId, Foe>();
  for (const { id, post } of members) for (const f of foesBeside(ctx, id, post, targets)) foes.set(f.id, f);
  if (foes.size === 0) return out;
  const about = [...foes.values()].sort((a, b) => a.id - b.id);
  const posts = new Set(members.map((m) => m.post));
  const crowd = new Map<TileIndex, number>();
  // Another squad's soldiers who strike from a tile take room there as well.
  const squad = new Set(members.map((m) => m.id));
  for (const f of about) for (const t of [f.tile, ...ctx.world.map.neighbors8(f.tile)]) {
    if (crowd.has(t)) continue;
    crowd.set(t, ctx.readers.spatial.at(t).filter((id) => !squad.has(id) && entities.get(id, C.Soldier)?.onDuty === true && strikesFromHere(ctx, id, t, targets.targetOf(id))).length);
  }
  const stand = (tile: TileIndex): void => { crowd.set(tile, (crowd.get(tile) ?? 0) + 1); };
  const free: Posted[] = [];
  for (const m of members) {
    if (!m.up) continue;
    const tile = tileOf(ctx, m.id);
    if (rangeOf(entities, ctx.registry, m.id) !== undefined) continue;
    if (strikesFromHere(ctx, m.id, tile, targets.targetOf(m.id)) && inFront(ctx.readers, m.id, tile, (e) => targets.targetOf(e))) stand(tile);
    else free.push(m);
  }
  for (const m of free) {
    const to = stepUp(ctx, m.post, about, crowd, posts);
    if (to === null) continue;
    stand(to.tile);
    targets.setTarget(m.id, to.foe.id);
    out.set(m.id, to.tile);
  }
  return out;
}
