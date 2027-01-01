/**
 * 16 § Squads, a beast at one of ours (T-1916): the nearest squad on `pursue` goes by itself when a wild beast attacks a dwarf of the
 * hall near its post. It is given a kill order that nobody gave (`unasked`), and has its post again when the beast is dead, driven off,
 * too far away or out of reach. At a calm alert with no raid in view: else the post comes first.
 */
import { C, type Squad, type SquadOrder } from '@core/components';
import type { EntityStore } from '@core/entities';
import type { TickContext } from '@core/system';
import type { Alert, EntityId, TileIndex } from '@core/types';
import type { JobsReader } from '@systems/jobs';
import { BEAST_AID_TICKS, BEAST_LEASH_TILES, BEAST_OUT_TICKS, BEAST_REST_TICKS, BEAST_SQUAD_MIN, BEAST_WAY_STEPS, COMRADE_ODDS_PERCENT, COMRADE_TILES, INSIDE_LOOK_TICKS } from './constants';
import { foeAfoot } from './foe-inside';
import { nearPrey } from './muster';
import { goesForBeast, isSquadEffectiveActive, memberPost } from './squads';
import type { TargetManager } from './targets';
import { soldierReaches, walksTo } from './threats';
import { foeWorth } from './to-comrade';

type View = Pick<TickContext, 'world' | 'readers' | 'registry' | 'tick'>;
type Kill = Extract<SquadOrder, { kind: 'kill' }>;

/** What a squad does for a dwarf a beast is close to: it is on the way to the beast, would go by itself, or stays because it is on hold. */
export interface BeastHelp { readonly squadId: EntityId; readonly how: 'sent' | 'goes' | 'holds' }

const unasked = (o: SquadOrder): o is Kill => o.kind === 'kill' && o.unasked === true;
const tileOf = (ctx: View, id: EntityId): TileIndex => {
  const p = ctx.world.entities.get(id, C.Position);
  return p === undefined ? -1 : ctx.world.map.index(p.x, p.y, p.z);
};

/** The larger horizontal offset plus twice the levels, as everywhere in § Squads. */
function far(ctx: View, a: TileIndex, b: TileIndex): number {
  const { map } = ctx.world;
  return Math.max(Math.abs(map.xOf(a) - map.xOf(b)), Math.abs(map.yOf(a) - map.yOf(b))) + 2 * Math.abs(map.zOf(a) - map.zOf(b));
}

/** The steps of the way from one tile to another, -1 for none: a locked door is no way. */
const way = (ctx: View, from: TileIndex, to: TileIndex): number => (from < 0 || to < 0 ? -1 : ctx.readers.pathing.wayLength(from, to, 'walker'));

/** Where a squad belongs: the nearest to a tile of its members' posts, and on a patrol, or with no post, of the members themselves; -1 for none. */
function postNear(ctx: View, squad: Squad, alert: Alert, to: TileIndex): TileIndex {
  const posts = squad.members.map((m) => memberPost(ctx, alert, m, true) ?? -1).filter((t) => t >= 0);
  const tiles = posts.length > 0 ? posts : squad.members.map((m) => tileOf(ctx, m)).filter((t) => t >= 0);
  return tiles.reduce((best, t) => (best < 0 || far(ctx, t, to) < far(ctx, best, to) ? t : best), -1);
}

/** The members who could go now: on duty, up and about, armed and armored for one beast or for a pack, no patient, and near enough to come in time. */
function fit(ctx: View, squad: Squad, to: TileIndex, pack: boolean): EntityId[] {
  const entities = ctx.world.entities as EntityStore;
  return squad.members.filter((m) => {
    const soldier = entities.get(m, C.Soldier);
    if (soldier?.onDuty !== true || soldier.duel !== undefined || entities.get(m, C.Body)?.conscious === false || entities.has(m, C.Patient)) return false;
    const brain = entities.get(m, C.Brain);
    if (brain?.behavior === 'flee' || brain?.behavior === 'march' || (brain?.behavior === 'need' && brain.activity === 'sleep')) return false;
    const steps = way(ctx, tileOf(ctx, m), to);
    return steps >= 0 && steps <= BEAST_WAY_STEPS && goesForBeast(entities, ctx.registry, m, ctx.readers, pack);
  });
}

/** Whether a squad is on duty and free for it: no order but to stand or walk its rounds, and nobody of it lying out. */
function free(squad: Squad, alert: Alert): boolean {
  return squad.members.length > 0 && isSquadEffectiveActive(squad, alert) && !squad.orders.some((o) => o.kind === 'kill' || o.kind === 'follow') &&
    (squad.standBy === undefined || squad.standBy.over === true);
}

interface Near { readonly squadId: EntityId; readonly squad: Squad; readonly steps: number; readonly fit: readonly EntityId[] }

/** The squads whose post is within `COMRADE_TILES` of a tile and `BEAST_WAY_STEPS` of walk and that have `BEAST_SQUAD_MIN` to send, the nearest first. */
function squadsNear(ctx: View, alert: Alert, to: TileIndex, beasts: readonly EntityId[]): Near[] {
  const entities = ctx.world.entities as EntityStore;
  const out: Near[] = [];
  for (const squadId of entities.with(C.Squad)) {
    const squad = entities.get(squadId, C.Squad);
    if (squad === undefined || !free(squad, alert)) continue;
    // It went for this beast and could not come at it: not again for a while.
    if (squad.beastAid?.until !== undefined && squad.beastAid.until > ctx.tick && beasts.some((b) => squad.beastAid?.beasts.includes(b))) continue;
    const post = postNear(ctx, squad, alert, to);
    if (post < 0 || far(ctx, post, to) > COMRADE_TILES) continue;
    const steps = way(ctx, post, to);
    if (steps < 0 || steps > BEAST_WAY_STEPS) continue;
    const members = fit(ctx, squad, to, beasts.length > 1);
    if (members.length >= BEAST_SQUAD_MIN) out.push({ squadId, squad, steps, fit: members });
  }
  return out.sort((a, b) => a.steps - b.steps || a.squadId - b.squadId);
}

/** Of the squads near by that are not on hold, the nearest that are enough for the beasts together; none when all of them are too few. */
function enough(ctx: View, near: readonly Near[], beasts: readonly EntityId[]): Near[] {
  const foes = beasts.reduce((sum, b) => sum + foeWorth(ctx, b), 0);
  const out: Near[] = [];
  let n = 0;
  for (const s of near) {
    if (s.squad.stance === 'hold') continue;
    out.push(s);
    n += s.fit.length;
    if (foes <= n * COMRADE_ODDS_PERCENT) return out;
  }
  return [];
}

/** The squad with a kill order for one of the beasts, given or unasked, that somebody of it on his feet can carry out; 0 for none. */
function sentAt(ctx: View, beasts: readonly EntityId[]): EntityId {
  const entities = ctx.world.entities as EntityStore;
  return entities.with(C.Squad).find((id) => {
    const squad = entities.get(id, C.Squad);
    return squad !== undefined && squad.stance !== 'hold' && squad.orders.some((o) => o.kind === 'kill' && beasts.includes(o.targetId) && squad.members.some((m) => {
      const at = tileOf(ctx, m);
      return at >= 0 && entities.get(m, C.Soldier)?.onDuty === true && entities.get(m, C.Body)?.conscious !== false && !entities.has(m, C.Patient) &&
        soldierReaches(ctx.readers, entities, ctx.registry, m, at, tileOf(ctx, o.targetId));
    }));
  }) ?? 0;
}

/** What comes of it when the beast, with those of its kind about him, goes for the dwarf: the squad that is on the way to it, else the nearest that would go by itself, else the nearest that holds; null for nobody. */
export function beastHelp(ctx: View, beast: EntityId, dwarf: EntityId, alert: Alert, raid: boolean): BeastHelp | null {
  const to = tileOf(ctx, dwarf);
  if (alert !== 'calm' || raid || to < 0) return null;
  const entities = ctx.world.entities as EntityStore;
  const kind = entities.get(beast, C.Creature)?.species;
  const beasts = [beast, ...entities.with(C.Wild).filter((b) => b !== beast && entities.get(b, C.Creature)?.species === kind && foeAfoot(entities, b) && nearPrey(entities, b, dwarf))];
  const sent = sentAt(ctx, [beast]);
  if (sent !== 0) return { squadId: sent, how: 'sent' };
  const near = squadsNear(ctx, alert, to, beasts);
  const goes = enough(ctx, near, beasts)[0];
  if (goes !== undefined) return { squadId: goes.squadId, how: 'goes' };
  const holds = near.find((s) => s.squad.stance === 'hold');
  return holds === undefined ? null : { squadId: holds.squadId, how: 'holds' };
}

/** The dwarves of the hall whom wild beasts attack now, by id, each with the beasts about him; not one whose own quarry has turned on him. */
function attacked(ctx: View, targets: Pick<TargetManager, 'targetOf'>): { who: EntityId; beasts: EntityId[] }[] {
  const entities = ctx.world.entities as EntityStore;
  const afoot = entities.with(C.Wild).filter((id) => entities.get(id, C.Wild)?.state === 'attack' && foeAfoot(entities, id));
  if (afoot.length === 0) return [];
  const jobs = ctx.readers.has('11') ? ctx.readers.of<JobsReader>('11') : null;
  const out = new Map<EntityId, EntityId[]>();
  for (const id of afoot) {
    const who = targets.targetOf(id);
    if (who === 0 || out.has(who) || !entities.has(who, C.Brain) || entities.get(who, C.Creature)?.faction !== 'fortress' || !nearPrey(entities, id, who)) continue;
    if (jobs?.byKey(`hunt:${id}`)?.workerId === who) continue;
    out.set(who, afoot.filter((b) => nearPrey(entities, b, who)).sort((a, b) => a - b));
  }
  return [...out].sort((a, b) => a[0] - b[0]).map(([who, beasts]) => ({ who, beasts }));
}

/** The squad lets the beasts go: its own orders for them are struck out, and nobody runs on after one that fights nobody. */
function letGo(ctx: View, squad: Squad, targets: TargetManager, which: (o: Kill) => boolean): void {
  const entities = ctx.world.entities as EntityStore;
  for (const o of squad.orders) {
    if (!unasked(o) || !which(o) || entities.get(o.targetId, C.Wild)?.state === 'attack') continue;
    for (const m of squad.members) if (targets.targetOf(m) === o.targetId) targets.clearTarget(m);
  }
  squad.orders = squad.orders.filter((o) => !unasked(o) || !which(o));
}

/** Whether a beast is done with: driven off, or so far from the post that the squad turns back. */
function doneWith(ctx: View, squad: Squad, alert: Alert, beast: EntityId): boolean {
  const wild = ctx.world.entities.get(beast, C.Wild);
  const at = tileOf(ctx, beast);
  if (wild === undefined || at < 0 || wild.state === 'flee' || wild.state === 'leave' || (wild.nerveLost !== undefined && wild.state !== 'attack')) return true;
  return far(ctx, postNear(ctx, squad, alert, at), at) > BEAST_LEASH_TILES;
}

/** One look at a squad that is out for a beast: whether it goes on, comes home, or gives up on a beast it cannot come at. */
function stepOut(ctx: View, squad: Squad, alert: Alert, targets: TargetManager): void {
  const aid = squad.beastAid;
  if (aid === undefined) return;
  const entities = ctx.world.entities as EntityStore;
  if (aid.until !== undefined) {
    if (aid.until <= ctx.tick) delete squad.beastAid;
    return;
  }
  const alive = aid.beasts.filter((b) => entities.alive(b));
  // The player called it off, or sent the squad elsewhere: this beast is his affair now.
  const calledOff = alive.length > 0 && !squad.orders.some(unasked);
  if (!calledOff) letGo(ctx, squad, targets, (o) => doneWith(ctx, squad, alert, o.targetId));
  const left = squad.orders.filter(unasked);
  if (left.length === 0 && !calledOff) { delete squad.beastAid; return; }
  if (!calledOff) aid.beasts = left.map((o) => o.targetId);
  const reached = left.some((o) => {
    const at = tileOf(ctx, o.targetId);
    return squad.members.some((m) => tileOf(ctx, m) >= 0 && entities.get(m, C.Soldier)?.onDuty === true && soldierReaches(ctx.readers, entities, ctx.registry, m, tileOf(ctx, m), at));
  });
  if (reached) delete aid.out;
  else aid.out ??= ctx.tick;
  if (!calledOff && ctx.tick - aid.since < BEAST_AID_TICKS && (aid.out === undefined || ctx.tick - aid.out < BEAST_OUT_TICKS)) return;
  letGo(ctx, squad, targets, () => true);
  squad.beastAid = { beasts: alive, since: aid.since, until: ctx.tick + BEAST_REST_TICKS };
}

/**
 * One tick, for all squads: a look every `INSIDE_LOOK_TICKS`. `raid`: a raider is in view, or a foe who is no beast is inside the doors.
 * Under an alert, with a raid in view, put on hold, off duty or with somebody to follow, a squad that is out comes back at once.
 */
export function stepBeastAid(ctx: TickContext, alert: Alert, targets: TargetManager, raid: boolean): void {
  if (ctx.tick % INSIDE_LOOK_TICKS !== 0) return;
  const entities = ctx.world.entities as EntityStore;
  const stays = alert !== 'calm' || raid;
  for (const squadId of entities.with(C.Squad)) {
    const squad = entities.get(squadId, C.Squad);
    if (squad?.beastAid === undefined) continue;
    if (squad.beastAid.until === undefined && (stays || squad.stance === 'hold' || squad.mode === 'off' || squad.orders.some((o) => o.kind === 'follow'))) {
      letGo(ctx, squad, targets, () => true);
      delete squad.beastAid;
    } else stepOut(ctx, squad, alert, targets);
  }
  if (stays || entities.with(C.Squad).length === 0) return;
  for (const { who, beasts } of attacked(ctx, targets)) {
    // Somebody is sent already, by the player or by himself.
    if (sentAt(ctx, beasts) !== 0) continue;
    for (const { squadId, squad } of enough(ctx, squadsNear(ctx, alert, tileOf(ctx, who), beasts), beasts)) {
      const kills: Kill[] = beasts.filter((b) => squad.members.some((m) => walksTo(ctx.readers, entities, m, tileOf(ctx, m), tileOf(ctx, b)))).map((targetId) => ({ kind: 'kill', targetId, unasked: true }));
      if (kills.length === 0) continue;
      squad.orders = [...kills, ...squad.orders];
      squad.beastAid = { beasts: kills.map((k) => k.targetId), since: ctx.tick };
      ctx.emit({ type: 'SquadOrderIssued', squadId, order: kills[0] });
      ctx.emit({ type: 'SquadGoesForBeast', squadId, dwarfId: who, targetId: kills[0]?.targetId, tile: tileOf(ctx, who) });
    }
  }
}
