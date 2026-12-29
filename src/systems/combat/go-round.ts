/**
 * 16 § Attack cooldown, the front of a tile: whoever stands behind it goes round to a tile beside the same foe where his side
 * has room to strike, if there is a way of a few steps: through no foe, and not between a foe and a wall or another foe, so that whoever stands
 * in a gate or right behind it holds it. Nothing here is kept from tick to tick.
 */
import { C } from '@core/components';
import type { EntityStore } from '@core/entities';
import { atArmsLength, type MoverOptions } from '@core/pathfinding';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { GO_ROUND_STEPS, STRIKERS_PER_TILE } from './constants';
import { isCreatureHostile } from './factions';

type TargetOf = (id: EntityId) => EntityId;

/** The ground about one foe as one side sees it. */
interface Ground {
  /** The tiles beside the foe from which he can be struck, and how many of the side strike from each or were sent there this tick. */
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
  step(ctx: TickContext, id: EntityId, from: TileIndex, target: EntityId, to: TileIndex, targetOf: TargetOf, moverOf: () => MoverOptions | undefined, steps = GO_ROUND_STEPS, room = STRIKERS_PER_TILE): TileIndex {
    if ((globalThis as { T1854_OFF?: string }).T1854_OFF === 'round') return -1; // probe only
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
      if (there >= room) continue;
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
    if ((dx === 0 && dy === 0) || !map.inBounds(at.x + dx, at.y + dy, at.z)) continue;
    const tile = map.index(at.x + dx, at.y + dy, at.z);
    if (atArmsLength(map, ctx.readers.pathing, tile, to)) ring.set(tile, 0);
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
    if (n !== undefined && q !== undefined && atArmsLength(map, ctx.readers.pathing, tile, map.index(q.x, q.y, q.z))) ring.set(tile, n + 1);
  }
  return { ring, foes, full: [...ring.values()].some((n) => n >= STRIKERS_PER_TILE) };
}

/** One of each two opposite sides of a tile. */
const SIDES = [[1, 0], [0, 1], [1, 1], [1, -1]] as const;

/** The tiles of the ring within `steps` steps of `from` on its level, the nearest first: through no foe, and not between one and a wall or another. */
function waysFrom(ctx: TickContext, id: EntityId, from: TileIndex, ground: Ground, mover: MoverOptions | undefined, steps: number): Way[] {
  const { map } = ctx.world;
  const { pathing } = ctx.readers;
  const cls = ctx.world.entities.get(id, C.Motion)?.movementClass ?? 'walker';
  const edges = pathing.searchEdges(cls, mover);
  const z = map.zOf(from);
  /** Whether foes on their feet keep a tile: one is beside it and a wall, or other ground nobody walks on, at one of its four sides; or it lies between two of them. */
  const kept = (tile: TileIndex): boolean => {
    const [x, y] = [map.xOf(tile), map.yOf(tile)];
    const on = (dx: number, dy: number): boolean => map.inBounds(x + dx, y + dy, z) && ground.foes.has(map.index(x + dx, y + dy, z));
    const shut = (dx: number, dy: number): boolean => !map.inBounds(x + dx, y + dy, z) || !pathing.passable(map.index(x + dx, y + dy, z), cls, mover);
    if (!SIDES.some(([dx, dy]) => on(dx, dy) || on(-dx, -dy))) return false;
    return SIDES.some(([dx, dy]) => (on(dx, dy) && on(-dx, -dy)) || (dx * dy === 0 && (shut(dx, dy) || shut(-dx, -dy))));
  };
  const seen = new Set<TileIndex>([from]);
  const out: Way[] = [];
  let edge: Way[] = [{ tile: from, first: from }];
  for (let k = 0; k < steps && edge.length > 0; k += 1) {
    const next: Way[] = [];
    for (const { tile: at, first } of edge) {
      edges(at, (tile) => {
        if (seen.has(tile) || ground.foes.has(tile) || map.zOf(tile) !== z) return;
        seen.add(tile);
        if (kept(tile)) return;
        const way = { tile, first: at === from ? tile : first };
        next.push(way);
        if (ground.ring.has(tile)) out.push(way);
      });
    }
    edge = next;
  }
  return out;
}
