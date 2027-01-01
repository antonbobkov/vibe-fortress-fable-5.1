/**
 * The `herd_response` hook: `02-systems/08-animals-and-domestication.md` § Habits, herd_response. One of
 * the herd is startled, and the whole herd does one thing:
 *
 * - `run`: every one runs `run` tiles along one line, away from what startled it, half as fast again as
 *   it walks. Whoever is on a tile one of them enters takes a blow of `trample` (once a run, less its
 *   armour), and a crop there is trodden down.
 * - `ring`: they close up around their middle and stand. While `holds` of them stand none flees; a blow
 *   on one sets all of them on the striker, as long as it is within the habit's `radius` of the ring.
 *
 * A herd is the wild ones that came together (`packOf`), or the fortress's own of the species within
 * `HERD_SENSE_RADIUS`. While it lasts the herd is moved from here and thinks nothing of its own. It draws
 * on no stream.
 */

import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { Map3D } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { Edge, EntityId, Tick, TileIndex } from '@core/types';
import { armorReduction } from '@systems/combat/melee';
import { isEdgeTile, movementClassOf, packOf, senseless, tileOf, woundedToFlee, type BrainHost } from './brain';
import { HERD_LOOK_TICKS, HERD_RING_RADIUS, HERD_RING_TICKS, HERD_RUN_TICKS, HERD_SENSE_RADIUS } from './constants';
import type { HabitParams } from './habits';

/** One herd at its response (saved while it lasts). */
export interface HerdAct {
  readonly how: 'run' | 'ring';
  readonly species: number;
  until: Tick;
  /** Each member and the tile it makes for. */
  members: [EntityId, TileIndex][];
  /** `ring`: its middle. */
  readonly centre: TileIndex;
  /** `ring`: who struck one of it, 0 for nobody. */
  foe: EntityId;
  /** `run`: whom it has trodden on. */
  trodden: EntityId[];
}

export interface HerdDeps {
  /** The herd is calm: what attacked these is forgotten. */
  calm(ids: readonly EntityId[]): void;
  /** Whether the fortress is told of a ring (the species' first note today, or a dwarf near). */
  told(species: number, at: TileIndex, tick: Tick): boolean;
  /** A dwarf is at the hunt of one of the wild ones of the species. */
  hunted(species: number): boolean;
}

export class Herds {
  readonly acts: HerdAct[] = [];
  /** The tick of each species' last run, told of or not, by content id. */
  private readonly ran = new Map<string, Tick>();

  constructor(private readonly deps: HerdDeps) {}

  /** Whether a herd's response moves this animal now. */
  has(id: EntityId): boolean {
    return this.acts.some((a) => a.members.some(([m]) => m === id));
  }

  private paramsOf(host: BrainHost, species: number): HabitParams | undefined {
    const habit = host.facts.habitOf(species);
    return habit?.hooks.includes('herd_response') === true ? habit.params : undefined;
  }

  private herdOf(host: BrainHost, id: EntityId): EntityId[] {
    const at = tileOf(host, id);
    const species = host.entities.get(id, C.Creature)?.species ?? 0;
    const tame = host.entities.has(id, C.Tame);
    const kin = tame
      ? [id, ...host.entities.with(C.Tame).filter((o) => o !== id && host.entities.get(o, C.Creature)?.species === species &&
          host.entities.get(o, C.Creature)?.faction === host.entities.get(id, C.Creature)?.faction && tileOf(host, o) >= 0 && distance(host.map, at, tileOf(host, o)) <= HERD_SENSE_RADIUS)]
      : [id, ...packOf(host, id)];
    return kin.filter((o) => host.entities.alive(o) && !host.entities.get(o, C.Creature)?.cagedIn && tileOf(host, o) >= 0 &&
      host.map.zOf(tileOf(host, o)) === host.map.zOf(at)).sort((a, b) => a - b);
  }

  /** One of a herd was struck by `by`; `foe`: whom a ring turns on for it, 0 for nobody (a mishap). */
  struck(host: BrainHost, ctx: TickContext, id: EntityId, by: EntityId, foe: EntityId): void {
    const species = host.entities.get(id, C.Creature)?.species ?? 0;
    const p = this.paramsOf(host, species);
    if (p?.startles?.includes('struck') !== true || host.entities.get(id, C.Creature)?.cagedIn) return;
    const act = this.acts.find((a) => a.members.some(([m]) => m === id));
    if (act !== undefined) {
      if (act.how === 'ring') { if (foe !== 0) act.foe = foe; act.until = ctx.tick + HERD_RING_TICKS; }
      return;
    }
    this.start(host, ctx, id, tileOf(host, by), p, foe);
  }

  /** A blast within a herd's `radius`. */
  blast(host: BrainHost, ctx: TickContext, at: TileIndex): void {
    this.each(host, 'blast', (id, p) => {
      if (distance(host.map, at, tileOf(host, id)) <= (p.radius ?? 0)) this.start(host, ctx, id, at, p, 0);
    });
  }

  /** Every animal of a species startled by `what`, at no response yet. */
  private each(host: BrainHost, what: 'blast' | 'foe', visit: (id: EntityId, p: HabitParams) => void): void {
    const kinds = new Map(host.facts.withHook('herd_response').map((s) => [s, this.paramsOf(host, s)]));
    for (const store of [C.Wild, C.Tame] as const) {
      for (const id of host.entities.with(store)) {
        const c = host.entities.get(id, C.Creature);
        const p = c === undefined ? undefined : kinds.get(c.species);
        if (c === undefined || p?.startles?.includes(what) !== true || c.cagedIn || tileOf(host, id) < 0 || this.has(id)) continue;
        visit(id, p);
      }
    }
  }

  /** What a herd closes up against: a foe it can see, or a beast at its hunt. */
  private foes(host: BrainHost): EntityId[] {
    const out = host.entities.with(C.Wild).filter((id) => ['hunt', 'attack'].includes(host.entities.get(id, C.Wild)?.state ?? '') &&
      host.facts.dietOf(host.entities.get(id, C.Creature)?.species ?? 0) === 'carnivore');
    for (const id of host.entities.with(C.Hostile)) {
      const h = host.entities.get(id, C.Hostile);
      if ((h?.stealthed !== true || h.spotted) && host.entities.get(id, C.Creature)?.faction.startsWith('hostile') === true) out.push(id);
    }
    return out.filter((id) => host.entities.alive(id) && !host.entities.get(id, C.Creature)?.cagedIn && tileOf(host, id) >= 0);
  }

  private near(host: BrainHost, foes: readonly EntityId[], at: TileIndex, radius: number): EntityId {
    return foes.find((f) => host.map.zOf(tileOf(host, f)) === host.map.zOf(at) && distance(host.map, tileOf(host, f), at) <= radius &&
      host.readers.pathing.lineOfSight(at, tileOf(host, f))) ?? 0;
  }

  private start(host: BrainHost, ctx: TickContext, id: EntityId, source: TileIndex, p: HabitParams, by: EntityId): void {
    if (host.movement === null) return;
    const near = this.herdOf(host, id).filter((m) => !this.has(m));
    // One that lies unconscious is left lying (T-1605), and its own herd does not tread on it.
    const herd = near.filter((m) => !woundedToFlee(host, m) && !senseless(host, m));
    if (herd.length < (p.response === 'ring' ? p.holds ?? 1 : 2)) return;
    const map = host.map;
    const z = map.zOf(tileOf(host, id));
    const mean = (of: (t: TileIndex) => number): number => Math.round(herd.reduce((n, m) => n + of(tileOf(host, m)), 0) / herd.length);
    const middle = map.index(mean((t) => map.xOf(t)), mean((t) => map.yOf(t)), z);
    const species = host.entities.get(id, C.Creature)?.species ?? 0;
    // Away from what startled it; from right among them, the way the struck one stands from it, else east.
    let dx = 0;
    let dy = 0;
    for (const to of [middle, tileOf(host, id)]) {
      if (source < 0 || dx !== 0 || dy !== 0) break;
      dx = map.xOf(to) - map.xOf(source);
      dy = map.yOf(to) - map.yOf(source);
    }
    if (dx === 0 && dy === 0) dx = 1;
    const members = p.response === 'ring' ? this.ringSpots(host, herd, middle) : herd.map((m): [EntityId, TileIndex] => [m, lineEnd(host, m, dx, dy, p.run ?? 0)]);
    if (members === null) return;
    this.acts.push({
      how: p.response ?? 'run', species, members, foe: p.response === 'ring' ? by : 0, trodden: near.filter((m) => senseless(host, m)),
      centre: middle, until: ctx.tick + (p.response === 'ring' ? HERD_RING_TICKS : HERD_RUN_TICKS),
    });
    for (const [m] of members) {
      host.setTarget(m, 0);
      host.movement.stopWalking(m);
      const w = host.entities.get(m, C.Wild);
      if (w !== undefined) {
        const next = { ...w, state: 'idle', stateUntil: ctx.tick };
        delete next.defendFrom; delete next.unseenSince; delete next.mealId;
        host.entities.add(m, C.Wild, next);
      }
    }
    const [from, to] = sides(dx, dy);
    const how = p.response ?? 'run';
    let told = this.deps.told(species, middle, ctx.tick);
    if (how === 'run') {
      const last = this.ran.get(host.facts.idOf(species));
      told = (last === undefined || ctx.tick - last >= TICKS_PER_DAY) && !(host.entities.has(id, C.Wild) && this.deps.hunted(species));
      this.ran.set(host.facts.idOf(species), ctx.tick);
    }
    ctx.emit({ type: 'HerdMoved', species: host.facts.idOf(species), how, from, to, count: members.length, tile: middle, told: told ? how : 'none' });
  }

  /** A tile for each within `HERD_RING_RADIUS` of the middle, or as near it as there is room; null with none. */
  private ringSpots(host: BrainHost, herd: readonly EntityId[], middle: TileIndex): [EntityId, TileIndex][] | null {
    const cls = movementClassOf(host, herd[0] as EntityId);
    const from = tileOf(host, herd[0] as EntityId);
    const spots: TileIndex[] = [];
    const { map } = host;
    for (let r = 0; r <= HERD_RING_RADIUS && spots.length < herd.length; r += 1) {
      for (let dy = -r; dy <= r; dy += 1) for (let dx = -r; dx <= r; dx += 1) {
        const x = map.xOf(middle) + dx;
        const y = map.yOf(middle) + dy;
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || !map.inBounds(x, y, map.zOf(middle))) continue;
        const t = map.index(x, y, map.zOf(middle));
        if (host.readers.pathing.passable(t, cls) && (t === from || host.readers.pathing.reachable(from, t, cls))) spots.push(t);
      }
    }
    if (spots.length === 0) return null;
    return herd.map((m, k): [EntityId, TileIndex] => [m, spots[k % spots.length] as TileIndex]);
  }

  /** Each tick: the looks for a foe, and every herd's response one step on. */
  tick(host: BrainHost, ctx: TickContext, extra: (id: EntityId) => boolean): void {
    if (ctx.tick % HERD_LOOK_TICKS === 0) {
      const foes = this.foes(host);
      if (foes.length > 0) {
        this.each(host, 'foe', (id, p) => {
          const foe = this.near(host, foes, tileOf(host, id), p.radius ?? 0);
          if (foe !== 0) this.start(host, ctx, id, tileOf(host, foe), p, 0);
        });
        for (const act of this.acts) if (act.how === 'ring' && this.near(host, foes, act.centre, this.paramsOf(host, act.species)?.radius ?? 0) !== 0) act.until = ctx.tick + HERD_RING_TICKS;
      }
    }
    for (const act of this.acts.slice()) {
      act.members = act.members.filter(([id]) => host.entities.alive(id) && !host.entities.get(id, C.Creature)?.cagedIn && tileOf(host, id) >= 0 && !extra(id) && !this.fallen(host, act, id));
      const p = this.paramsOf(host, act.species);
      if (p === undefined || act.members.length === 0) this.end(act);
      else if (act.how === 'run') this.run(host, ctx, act, p);
      else this.ring(host, ctx, act, p);
    }
  }

  /** Whether one of a herd has fallen unconscious: the herd goes on without it, and past it. */
  private fallen(host: BrainHost, act: HerdAct, id: EntityId): boolean {
    if (!senseless(host, id)) return false;
    host.setTarget(id, 0);
    host.movement?.stopWalking(id);
    act.trodden.push(id);
    return true;
  }

  private end(act: HerdAct): void {
    this.acts.splice(this.acts.indexOf(act), 1);
  }

  private run(host: BrainHost, ctx: TickContext, act: HerdAct, p: HabitParams): void {
    const herd = act.members.map(([id]) => id);
    let running = false;
    for (const [id, to] of act.members) {
      const before = tileOf(host, id);
      if (before === to || host.movement === null) continue;
      const outcome = host.movement.walkTo(id, to, 'flee', ctx);
      if (outcome === 'unreachable' || outcome === 'arrived') continue;
      running = true;
      // Half as fast again: a second step every other tick.
      for (let k = 0; k < 1 + (ctx.tick % 2); k += 1) {
        host.movement.moveAlongPath(id, ctx);
        const at = tileOf(host, id);
        if (at !== before && at >= 0) this.tread(host, ctx, act, id, at, herd, p.trample ?? 0);
      }
    }
    if (running && ctx.tick < act.until) return;
    for (const id of herd) host.movement?.stopWalking(id);
    this.deps.calm(herd);
    this.end(act);
  }

  /** Whoever stands on the tile one of the herd has come to is trodden on, and what grows there. */
  private tread(host: BrainHost, ctx: TickContext, act: HerdAct, id: EntityId, at: TileIndex, herd: readonly EntityId[], trample: number): void {
    ctx.emit({ type: 'CropEaten', tile: at, id, how: 'trampled' });
    for (const other of host.readers.spatial.inRadius(at, 0, 'creature')) {
      if (herd.includes(other) || act.trodden.includes(other) || !host.entities.has(other, C.Body) || host.entities.get(other, C.Creature)?.cagedIn) continue;
      act.trodden.push(other);
      const amount = Math.max(0, trample - armorReduction(host.entities, ctx.registry, other, 'torso', 'blunt', ctx.tick));
      ctx.emit({ type: 'DamageDealt', defenderId: other, part: 'torso', damageType: 'blunt', amount, attackerId: id, weaponId: 0 });
    }
  }

  private ring(host: BrainHost, ctx: TickContext, act: HerdAct, p: HabitParams): void {
    // One bled below its flee percent stands no more, and does as it would alone.
    act.members = act.members.filter(([id]) => !woundedToFlee(host, id));
    const herd = act.members.map(([id]) => id);
    const at = act.foe === 0 ? -1 : tileOf(host, act.foe);
    const strikes = at >= 0 && host.entities.alive(act.foe) && host.map.zOf(at) === host.map.zOf(act.centre) && distance(host.map, at, act.centre) <= (p.radius ?? 0);
    const broken = herd.length < (p.holds ?? 1);
    if (broken || ctx.tick >= act.until) {
      for (const id of herd) {
        host.setTarget(id, 0);
        const w = host.entities.get(id, C.Wild);
        if (w !== undefined) host.entities.add(id, C.Wild, { ...w, state: 'idle', stateUntil: ctx.tick });
      }
      if (!broken) this.deps.calm(herd);
      this.end(act);
      return;
    }
    for (const [id, spot] of act.members) {
      const w = host.entities.get(id, C.Wild);
      const state = strikes ? 'attack' : 'idle';
      if (w !== undefined && w.state !== state) host.entities.add(id, C.Wild, { ...w, state });
      host.setTarget(id, strikes ? act.foe : 0);
      // 16 walks one with a target; the others go to their place in the ring and stand.
      if (!strikes && tileOf(host, id) !== spot) host.movement?.walkTo(id, spot, 'flee', ctx);
      host.movement?.moveAlongPath(id, ctx);
    }
  }

  serialize(): { herds?: HerdAct[]; herdsRan?: [string, Tick][] } {
    return {
      ...(this.acts.length === 0 ? {} : { herds: this.acts.map((a) => ({ ...a, members: a.members.map(([id, t]): [EntityId, TileIndex] => [id, t]), trodden: a.trodden.slice() })) }),
      ...(this.ran.size === 0 ? {} : { herdsRan: Array.from(this.ran.entries()).sort((a, b) => (a[0] < b[0] ? -1 : 1)) }),
    };
  }

  deserialize(state: { herds?: readonly HerdAct[]; herdsRan?: readonly (readonly [string, Tick])[] }): void {
    this.ran.clear();
    for (const [species, tick] of state.herdsRan ?? []) this.ran.set(species, tick);
    this.acts.length = 0;
    for (const a of state.herds ?? []) this.acts.push({ ...a, members: a.members.map(([id, t]): [EntityId, TileIndex] => [id, t]), trodden: a.trodden.slice() });
  }
}

function distance(map: Map3D, a: TileIndex, b: TileIndex): number {
  return Math.max(Math.abs(map.xOf(a) - map.xOf(b)), Math.abs(map.yOf(a) - map.yOf(b)));
}

/** The sides of the map a line runs from and to, by its longer axis. */
export function sides(dx: number, dy: number): [Edge, Edge] {
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? ['w', 'e'] : ['e', 'w'];
  return dy > 0 ? ['n', 's'] : ['s', 'n'];
}

/** The farthest tile the animal can run to along the line, `far` tiles at most; it stops short of the map's edge. */
function lineEnd(host: BrainHost, id: EntityId, dx: number, dy: number, far: number): TileIndex {
  const { map } = host;
  const at = tileOf(host, id);
  const cls = movementClassOf(host, id);
  const mover = { faction: host.entities.get(id, C.Creature)?.faction ?? '' };
  const long = Math.max(Math.abs(dx), Math.abs(dy));
  let end = at;
  for (let k = 1; k <= far; k += 1) {
    const x = map.xOf(at) + Math.round((dx * k) / long);
    const y = map.yOf(at) + Math.round((dy * k) / long);
    if (!map.inBounds(x, y, map.zOf(at))) break;
    const t = map.index(x, y, map.zOf(at));
    if (isEdgeTile(map, t) || !host.readers.pathing.passable(t, cls, mover)) break;
    end = t;
  }
  return end;
}
