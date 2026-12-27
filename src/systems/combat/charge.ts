/**
 * The charge, an attack trait: `02-systems/16-combat.md` § Melee resolution, The charge. An attack whose row
 * has the bracket `(charge: N tiles, ×M, knocks down)` strikes M times as hard, and knocks its target down,
 * at the end of a straight run of N tiles.
 *
 * ```
 * step(id):  count the run: each step in the direction of the last, with no turn and no stop
 *            the target straight ahead and the run long enough → `strikes`
 *            the target in a straight, clear line far enough off → it lowers its head: it runs that line
 *            to CHARGE_OVERRUN_TILES past where the target stood, whatever the target does (`runs`)
 *            a wall, a shut door or a raised bridge on the line → it is stunned
 * ```
 *
 * No draw, and no question of which species it is: any row may carry the bracket.
 */

import { C } from '@core/components';
import type { Map3D } from '@core/map3d';
import { atArmsLength } from '@core/pathfinding';
import type { Registry } from '@core/registry';
import type { TickContext } from '@core/system';
import type { EntityId, Tick, TileIndex } from '@core/types';
import { CHARGE_OVERRUN_TILES, CHARGE_REST_TICKS, CHARGE_STOP_TICKS, CHARGE_STUN_TICKS, PERCEPTION_RADIUS } from './constants';

/** `creatures.md` § Column key: the bracket of a charging attack. */
export interface ChargeTrait {
  readonly tiles: number;
  readonly times: number;
  readonly knocks?: boolean;
}

/** The first charging attack of a species' row: its place in the row's list, and its bracket. */
export function chargeOf(registry: Registry, species: number): { readonly attack: number; readonly trait: ChargeTrait } | undefined {
  const attacks = registry.table<{ id: string; attacks?: readonly { charge?: ChargeTrait }[] }>('creatures').byIndex(species)?.attacks ?? [];
  const attack = attacks.findIndex((a) => a.charge !== undefined);
  const trait = attacks[attack]?.charge;
  return trait === undefined ? undefined : { attack, trait };
}

/** One creature's run (saved while it has a target). */
export interface ChargeRun {
  /** Where it stood when last looked at, and the tick it came there. */
  at: TileIndex;
  since: Tick;
  /** The direction of its last step, and the steps in a row it has made in it. */
  dx: number;
  dy: number;
  run: number;
  /** A charge under way: the end of its line. */
  to?: TileIndex;
  /** It lowers its head for no other charge before this tick. */
  again?: Tick;
}

export type ChargeStep = 'none' | 'runs' | 'strikes';

export class Charges {
  readonly runs = new Map<EntityId, ChargeRun>();

  /** A creature without a target runs at nothing. */
  prune(targetOf: (id: EntityId) => EntityId): void {
    for (const id of Array.from(this.runs.keys())) if (targetOf(id) === 0) this.runs.delete(id);
  }

  private look(map: Map3D, id: EntityId, at: TileIndex, tick: Tick): ChargeRun {
    const was = this.runs.get(id);
    if (was === undefined) return { at, since: tick, dx: 0, dy: 0, run: 0 };
    if (was.at === at) return tick - was.since > CHARGE_STOP_TICKS && was.run > 0 ? { ...was, run: 0 } : { ...was };
    const dx = map.xOf(at) - map.xOf(was.at);
    const dy = map.yOf(at) - map.yOf(was.at);
    const step = map.zOf(at) === map.zOf(was.at) && Math.max(Math.abs(dx), Math.abs(dy)) === 1;
    const straight = step && dx === was.dx && dy === was.dy && tick - was.since <= CHARGE_STOP_TICKS;
    return { ...was, at, since: tick, dx: step ? dx : 0, dy: step ? dy : 0, run: straight ? was.run + 1 : step ? 1 : 0 };
  }

  /**
   * One tick of a creature with a charging attack and a target. `ready`: its attack cooldown is over.
   * `runs`: it is on its line, and does nothing else this tick; `strikes`: its blow now is the charge's.
   */
  step(ctx: TickContext, id: EntityId, at: TileIndex, target: TileIndex, trait: ChargeTrait, ready: boolean, sees: (from: TileIndex, to: TileIndex) => boolean): ChargeStep {
    const map = ctx.world.map;
    const movement = ctx.world.services.movement;
    const r = this.look(map, id, at, ctx.tick);
    this.runs.set(id, r);
    const over = (): void => {
      delete r.to;
      r.again = ctx.tick + CHARGE_REST_TICKS;
    };
    const ahead = (from: TileIndex, n: number): TileIndex => {
      const x = map.xOf(from) + r.dx * n;
      const y = map.yOf(from) + r.dy * n;
      return map.inBounds(x, y, map.zOf(from)) ? map.index(x, y, map.zOf(from)) : -1;
    };
    const level = map.zOf(target) === map.zOf(at);
    const ox = map.xOf(target) - map.xOf(at);
    const oy = map.yOf(target) - map.yOf(at);
    const far = Math.max(Math.abs(ox), Math.abs(oy));
    if (atArmsLength(map, ctx.readers.pathing, at, target)) {
      if ((r.dx !== 0 || r.dy !== 0) && ahead(at, 1) === target) {
        const strikes = ready && r.run >= trait.tiles;
        over();
        r.run = 0;
        return strikes ? 'strikes' : 'none';
      }
      // One who stepped aside is run past; a creature that is not charging fights as ever.
      if (r.to === undefined) return 'none';
    }
    const cls = ctx.world.entities.get(id, C.Motion)?.movementClass ?? 'walker';
    const mover = { faction: ctx.world.entities.get(id, C.Creature)?.faction ?? '' };
    const open = (tile: TileIndex): boolean => tile >= 0 && ctx.readers.pathing.passable(tile, cls, mover);
    if (r.to === undefined) {
      const straight = level && (ox === 0 || oy === 0 || Math.abs(ox) === Math.abs(oy));
      // 08 walks a hunting animal itself; its run counts, but it holds no line.
      if (!straight || far <= trait.tiles || far > PERCEPTION_RADIUS || ctx.tick < (r.again ?? 0) || movement === null) return 'none';
      if (ctx.world.entities.get(id, C.Wild)?.state === 'hunt' || !sees(at, target)) return 'none';
      const dx = Math.sign(ox);
      const dy = Math.sign(oy);
      if (r.dx !== dx || r.dy !== dy) Object.assign(r, { dx, dy, run: 0 });
      for (let n = 1; n < far; n += 1) if (!open(ahead(at, n))) return 'none';
      let past = far;
      while (past < far + CHARGE_OVERRUN_TILES && ahead(at, past + 1) >= 0) past += 1;
      r.to = ahead(at, past);
      r.since = ctx.tick;
    }
    if (at === r.to || Math.max(Math.abs(map.xOf(r.to) - map.xOf(at)), Math.abs(map.yOf(r.to) - map.yOf(at))) === 0) {
      over();
      return 'none';
    }
    // Off its line (a push, a way round a crowd), or standing: no charge any more.
    const n = Math.max(Math.abs(map.xOf(r.to) - map.xOf(at)), Math.abs(map.yOf(r.to) - map.yOf(at)));
    if (map.zOf(r.to) !== map.zOf(at) || ahead(at, n) !== r.to || ctx.tick - r.since > CHARGE_STOP_TICKS) {
      over();
      return 'none';
    }
    if (!open(ahead(at, 1))) {
      const hard = r.run >= trait.tiles;
      over();
      r.run = 0;
      movement?.stopWalking(id);
      if (hard) ctx.emit({ type: 'CreatureStunned', id, until: ctx.tick + CHARGE_STUN_TICKS });
      return hard ? 'runs' : 'none';
    }
    let last = 1;
    while (last < n && open(ahead(at, last + 1))) last += 1;
    if (movement === null || movement.walkTo(id, ahead(at, last), 'combat', ctx) === 'unreachable') {
      over();
      return 'none';
    }
    return 'runs';
  }

  save(): [EntityId, ChargeRun][] {
    return Array.from(this.runs).sort((a, b) => a[0] - b[0]).map(([id, r]) => [id, { ...r }]);
  }

  load(state: readonly [EntityId, ChargeRun][] | undefined): void {
    this.runs.clear();
    for (const [id, r] of state ?? []) this.runs.set(id, { ...r });
  }
}
