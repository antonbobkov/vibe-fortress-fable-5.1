/**
 * 16 § Attack cooldown, the front of a tile: whoever stands behind it goes round to a tile beside the same foe where his side
 * has room to strike, if there is a way of a few steps that leads past no other foe. Nothing here is kept from tick to tick.
 */
import { C } from '@core/components';
import type { EntityStore } from '@core/entities';
import type { MoverOptions } from '@core/pathfinding';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { GO_ROUND_STEPS, STRIKERS_PER_TILE } from './constants';
import { isCreatureHostile } from './factions';

type TargetOf = (id: EntityId) => EntityId;

/** The ground about one foe as one side sees it. */
interface Ground {
  /** The tiles beside the foe, and how many of the side strike from each or were sent there this tick. */
  readonly ring: Map<TileIndex, number>;
  /** Where the side's foes stand on their feet: nobody goes through them. */
  readonly foes: ReadonlySet<TileIndex>;
  /** Whether some tile of the ring is full; if none is, whoever comes finds room by himself. */
  readonly full: boolean;
}

/** A tile of the ring that can be walked to, and the first step of the way there. */
interface Way { readonly tile: TileIndex; readonly first: TileIndex }

export class GoRound {
  private tick = -1;
  private readonly grounds = new Map<string, Ground>();
  private readonly ways = new Map<string, readonly Way[]>();

  /**
   * The next tile on `id`'s way from `from` to the nearest tile beside `target` (on `to`, his level) with fewer than
   * `STRIKERS_PER_TILE` of its side, at most `steps` steps off; -1 where there is none, or where nobody needs one.
   */
  step(ctx: TickContext, id: EntityId, from: TileIndex, target: EntityId, to: TileIndex, targetOf: TargetOf, moverOf: () => MoverOptions | undefined, steps = GO_ROUND_STEPS): TileIndex {
    const entities = ctx.world.entities as EntityStore;
    const creature = entities.get(id, C.Creature);
    if (creature === undefined) return -1;
    if (this.tick !== ctx.tick) {
      this.tick = ctx.tick;
      this.grounds.clear();
      this.ways.clear();
    }
    const side = `${creature.faction}:${target}:${to}`;
    let ground = this.grounds.get(side);
    if (ground === undefined) this.grounds.set(side, (ground = groundAbout(ctx, id, creature.faction, to, targetOf, steps)));
    if (!ground.full) return -1;
    const key = `${side}:${from}:${creature.species}`;
    let ways = this.ways.get(key);
    if (ways === undefined) this.ways.set(key, (ways = waysFrom(ctx, id, from, ground, moverOf(), steps)));
    for (const { tile, first } of ways) {
      const there = ground.ring.get(tile) ?? 0;
      if (there >= STRIKERS_PER_TILE) continue;
      ground.ring.set(tile, there + 1);
      return first;
    }
    return -1;
  }
}

function groundAbout(ctx: TickContext, id: EntityId, faction: string, to: TileIndex, targetOf: TargetOf, steps: number): Ground {
  const entities = ctx.world.entities as EntityStore;
  const { map } = ctx.world;
  const at = map.unpack(to);
  const ring = new Map<TileIndex, number>();
  for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
    if ((dx !== 0 || dy !== 0) && map.inBounds(at.x + dx, at.y + dy, at.z)) ring.set(map.index(at.x + dx, at.y + dy, at.z), 0);
  }
  const foes = new Set<TileIndex>();
  for (const other of ctx.readers.spatial.onLevel(to, steps + 1, 'creature', 0)) {
    const p = entities.get(other, C.Position);
    if (p === undefined || entities.get(other, C.Body)?.conscious === false) continue;
    const c = entities.get(other, C.Creature);
    if ((c?.cagedIn ?? 0) !== 0) continue;
    const tile = map.index(p.x, p.y, p.z);
    if (c?.faction !== faction) {
      if (isCreatureHostile(entities, id, other, targetOf)) foes.add(tile);
      continue;
    }
    const n = ring.get(tile);
    const q = n === undefined ? undefined : entities.get(targetOf(other), C.Position);
    if (n !== undefined && q !== undefined && q.z === p.z && Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) <= 1) ring.set(tile, n + 1);
  }
  return { ring, foes, full: [...ring.values()].some((n) => n >= STRIKERS_PER_TILE) };
}

/** The tiles of the ring within `steps` steps of `from` on its level, past no foe, the nearest first. */
function waysFrom(ctx: TickContext, id: EntityId, from: TileIndex, ground: Ground, mover: MoverOptions | undefined, steps: number): Way[] {
  const { map } = ctx.world;
  const edges = ctx.readers.pathing.searchEdges(ctx.world.entities.get(id, C.Motion)?.movementClass ?? 'walker', mover);
  const z = map.zOf(from);
  const first = new Map<TileIndex, TileIndex>([[from, from]]);
  const out: Way[] = [];
  let edge: TileIndex[] = [from];
  for (let k = 0; k < steps && edge.length > 0; k += 1) {
    const next: TileIndex[] = [];
    for (const tile of edge) {
      edges(tile, (t) => {
        if (first.has(t) || ground.foes.has(t) || map.zOf(t) !== z) return;
        const start = tile === from ? t : first.get(tile)!;
        first.set(t, start);
        next.push(t);
        if (ground.ring.has(t)) out.push({ tile: t, first: start });
      });
    }
    edge = next;
  }
  return out;
}
