/**
 * The `signal` hook: `02-systems/08-animals-and-domestication.md` § Habits, signal. A creature in the
 * state its habit names gives a notice when the habit's trigger holds.
 *
 * - `hidden`: a hidden foe within the radius, on its level or one either side, is spotted (18 § Stealth
 *   takes `SentryCalled` as a guard animal's bark), and a dangerous animal there is called out once. With
 *   `strangers` it calls at a caravan and at migrants too.
 * - `war_party`: the wild ones make their home at the edge a war party is due at, and the fortress is told.
 *
 * It draws on no stream.
 */

import { C } from '@core/components';
import { CHUNK_SIZE } from '@core/constants';
import type { Map3D } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { DueParty } from '@systems/threats/reader';
import { senseless, tileOf, type BrainHost } from './brain';
import { SENTRY_LOOK_TICKS, SENTRY_QUIET_TICKS } from './constants';
import type { Habit } from './habits';

/** Who has called and what has been called out (saved; each omitted when empty). */
export interface SignalState {
  /** Each sentry's last call, `[id, tick]`. */
  called?: [EntityId, number][];
  /** The animals called out already, ascending. */
  calledOut?: EntityId[];
  /** The due tick of each war party told of, ascending. */
  heralded?: number[];
}

export class Signals {
  readonly called = new Map<EntityId, number>();
  readonly calledOut = new Set<EntityId>();
  readonly heralded = new Set<number>();

  /** The living, uncaged creatures of a signalling habit with the trigger, in a state it tells from, ascending by id. */
  private sentries(host: BrainHost, trigger: 'hidden' | 'war_party'): { id: EntityId; species: number; habit: Habit; wild: boolean; at?: TileIndex }[] {
    const kinds = new Map(host.facts.withHook('signal').map((s) => [s, host.facts.habitOf(s) as Habit]));
    const out: { id: EntityId; species: number; habit: Habit; wild: boolean; at?: TileIndex }[] = [];
    for (const wild of [true, false]) {
      for (const id of host.entities.with(wild ? C.Wild : C.Tame)) {
        const c = host.entities.get(id, C.Creature);
        const habit = c === undefined ? undefined : kinds.get(c.species);
        if (c === undefined || habit === undefined || habit.params.trigger !== trigger) continue;
        if (c.cagedIn) {
          // `caged`: one in a built cage of the fortress, at the cage.
          const at = habit.params.tells?.includes('caged') === true ? this.cageAt(id) : -1;
          if (at >= 0) out.push({ id, species: c.species, habit, wild, at });
          continue;
        }
        if (!wild && c.faction !== 'fortress') continue;
        if (habit.params.tells?.includes(wild ? 'wild' : 'tame') !== true) continue;
        out.push({ id, species: c.species, habit, wild });
      }
    }
    return out.sort((a, b) => a.id - b.id);
  }

  /** The tile of the built cage a creature sits in; -1 for one in no such cage. */
  cageAt: (id: EntityId) => TileIndex = () => -1;

  private quiet(id: EntityId, tick: number): boolean {
    const last = this.called.get(id);
    return last !== undefined && tick - last < SENTRY_QUIET_TICKS;
  }

  /** Every `SENTRY_LOOK_TICKS`: the hidden and the dangerous within a sentry's radius. */
  look(host: BrainHost, ctx: TickContext): void {
    if (ctx.tick % SENTRY_LOOK_TICKS !== 0) return;
    // What there is to call at, first: on most days nothing, and no sentry is asked.
    const targets: { id: EntityId; at: TileIndex; cause: 'hidden' | 'dangerous' }[] = [];
    for (const id of host.entities.with(C.Hostile)) {
      const h = host.entities.get(id, C.Hostile);
      if (h?.stealthed === true && !h.spotted && host.entities.alive(id) && !senseless(host, id)) targets.push({ id, at: tileOf(host, id), cause: 'hidden' });
    }
    for (const id of host.entities.with(C.Wild)) {
      const c = host.entities.get(id, C.Creature);
      if (c === undefined || c.cagedIn || !host.facts.alarms(c.species) || this.calledOut.has(id)) continue;
      targets.push({ id, at: tileOf(host, id), cause: 'dangerous' });
    }
    if (targets.length === 0) return;
    const map = host.map;
    const told = new Set<EntityId>();
    for (const s of this.sentries(host, 'hidden')) {
      if (this.quiet(s.id, ctx.tick)) continue;
      const at = s.at ?? tileOf(host, s.id);
      const radius = s.habit.params.radius ?? 0;
      const found = at < 0 ? undefined : targets.find((t) => t.at >= 0 && !told.has(t.id) && Math.abs(map.zOf(t.at) - map.zOf(at)) <= 1 &&
        Math.max(Math.abs(map.xOf(t.at) - map.xOf(at)), Math.abs(map.yOf(t.at) - map.yOf(at))) <= radius);
      if (found === undefined) continue;
      told.add(found.id);
      if (found.cause === 'dangerous') this.calledOut.add(found.id);
      this.call(host, ctx, s, found.cause, found.at, { targetId: found.id, ...(found.cause === 'dangerous' ? { target: host.facts.idOf(host.entities.get(found.id, C.Creature)?.species ?? 0) } : {}) });
    }
  }

  /** Strangers have come (a caravan, migrants): one of the sentries that call at strangers does. */
  strangers(host: BrainHost, ctx: TickContext, who: Readonly<Record<string, unknown>>): void {
    const s = this.sentries(host, 'hidden').find((x) => x.habit.params.strangers === true && !this.quiet(x.id, ctx.tick) && tileOf(host, x.id) >= 0);
    if (s !== undefined) this.call(host, ctx, s, 'stranger', tileOf(host, s.id), who);
  }

  private call(host: BrainHost, ctx: TickContext, s: { id: EntityId; species: number }, cause: string, tile: TileIndex, extra: Readonly<Record<string, unknown>>): void {
    this.called.set(s.id, ctx.tick);
    ctx.emit({ type: 'SentryCalled', id: s.id, species: host.facts.idOf(s.species), cause, tile, ...extra });
  }

  /** Each hour: the war parties due within the habit's days that nobody was told of. */
  herald(host: BrainHost, ctx: TickContext, due: (days: number) => readonly DueParty[]): void {
    const heralds = this.sentries(host, 'war_party');
    if (heralds.length === 0) return;
    const species = Array.from(new Set(heralds.map((h) => h.species)));
    for (const party of due(heralds[0]?.habit.params.days ?? 1)) {
      if (this.heralded.has(party.tick)) continue;
      this.heralded.add(party.tick);
      for (const s of species) {
        for (const h of heralds) {
          const w = h.species === s && h.wild ? host.entities.get(h.id, C.Wild) : undefined;
          if (w !== undefined && w.state !== 'leave') host.entities.add(h.id, C.Wild, { ...w, homeChunk: edgeChunk(host.map, party.edge, w.homeChunk) });
        }
        ctx.emit({ type: 'HeraldGathered', species: host.facts.idOf(s), edge: party.edge });
      }
    }
  }

  /** What is gone, and what is past, is forgotten (each day). */
  prune(host: BrainHost, tick: number): void {
    for (const [id, at] of this.called) if (!host.entities.alive(id) || tick - at >= SENTRY_QUIET_TICKS) this.called.delete(id);
    for (const id of this.calledOut) if (!host.entities.alive(id)) this.calledOut.delete(id);
    for (const t of this.heralded) if (t < tick) this.heralded.delete(t);
  }

  serialize(): SignalState {
    return {
      ...(this.called.size === 0 ? {} : { called: Array.from(this.called.entries()).sort((a, b) => a[0] - b[0]).map(([id, t]): [EntityId, number] => [id, t]) }),
      ...(this.calledOut.size === 0 ? {} : { calledOut: Array.from(this.calledOut).sort((a, b) => a - b) }),
      ...(this.heralded.size === 0 ? {} : { heralded: Array.from(this.heralded).sort((a, b) => a - b) }),
    };
  }

  deserialize(state: SignalState): void {
    this.called.clear();
    for (const [id, t] of state.called ?? []) this.called.set(id, t);
    this.calledOut.clear();
    for (const id of state.calledOut ?? []) this.calledOut.add(id);
    this.heralded.clear();
    for (const t of state.heralded ?? []) this.heralded.add(t);
  }
}

/** The chunk in the middle of a map edge, on the level of `home`. */
export function edgeChunk(map: Map3D, edge: string, home: number): number {
  const per = map.chunksPerRow * map.chunksPerCol;
  const level = home < 0 ? 0 : Math.floor(home / per) * per;
  const cx = edge === 'w' ? 0 : edge === 'e' ? map.chunksPerRow - 1 : Math.floor(map.w / 2 / CHUNK_SIZE);
  const cy = edge === 'n' ? 0 : edge === 's' ? map.chunksPerCol - 1 : Math.floor(map.h / 2 / CHUNK_SIZE);
  return level + cy * map.chunksPerRow + cx;
}
