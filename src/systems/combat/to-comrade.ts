/**
 * 16 § Squads, to a comrade: an active squad on `pursue` that sees no foe sets out for one of the hall who is fought
 * near by. Nobody goes when they would be plainly outnumbered, and the first of them wait for the others until they are enough.
 */
import { C, type Squad } from '@core/components';
import type { EntityStore } from '@core/entities';
import type { TickContext } from '@core/system';
import type { Alert, EntityId, TileIndex } from '@core/types';
import { COMRADE_FOE_SIZE, COMRADE_LEASH_TILES, COMRADE_ODDS_PERCENT, COMRADE_STAY_TICKS, COMRADE_TILES, DRILL_COMRADE_TILES, HEARTH_COMRADE_STEPS } from './constants';
import { isCreatureHostile, isGuest } from './factions';
import { isInside } from './foe-inside';
import { nearPrey } from './muster';
import type { TargetManager } from './targets';
import { walksTo } from './threats';

/** Whom a member would go to, and whether they are too few to go (for the squad's status line). */
export interface Aid { readonly who: EntityId; readonly few: boolean }

/** Where the members who go to a comrade walk (a member who waits for those behind him has his own tile), and whom for, also for those who are too few; `late`: who of them goes on to one who is let be for now. */
export interface ToComrade { readonly tiles: ReadonlyMap<EntityId, TileIndex>; readonly aid: ReadonlyMap<EntityId, Aid>; readonly late: ReadonlySet<EntityId> }

/** `late`: nobody goes for him now, and only who was on his way goes on. */
interface Fight { readonly victim: EntityId; readonly tile: TileIndex; readonly foes: number; readonly late?: true }

export const NOBODY: ToComrade = { tiles: new Map(), aid: new Map(), late: new Set() };

/** What a foe counts for against the odds, in percent of one: by its size, one of `COMRADE_FOE_SIZE` or smaller 100. */
export function foeWorth(ctx: Pick<TickContext, 'world' | 'registry'>, id: EntityId): number {
  const size = ctx.registry.table<{ id: string; size: number }>('creatures').byIndex(ctx.world.entities.get(id, C.Creature)?.species ?? 0)?.size ?? 0;
  return Math.max(100, Math.floor((size * 100) / COMRADE_FOE_SIZE));
}

/** Whether a creature can fight: on the map, on its feet, in no cage. */
function up(entities: EntityStore, id: EntityId): boolean {
  return entities.alive(id) && entities.has(id, C.Position) && entities.get(id, C.Body)?.conscious !== false && (entities.get(id, C.Creature)?.cagedIn ?? 0) === 0;
}

/**
 * The dwarves of the hall somebody goes for within sight of him, by id, and the strength about him: every foe on its feet
 * within sight of him that has shown itself, one of `COMRADE_FOE_SIZE` counting one and a larger one more. With them those of `before` who are let be.
 */
function fightsNow(ctx: TickContext, targets: Pick<TargetManager, 'targets' | 'targetOf'>, before: readonly EntityId[]): Fight[] {
  const entities = ctx.world.entities as EntityStore;
  const victims = new Map<EntityId, EntityId>();
  for (const [foe, victim] of targets.targets) {
    if (victim === 0 || victims.has(victim) || !up(entities, foe) || !entities.has(victim, C.Brain) || !entities.has(victim, C.Position)) continue;
    if (entities.get(victim, C.Creature)?.faction !== 'fortress' || entities.get(foe, C.Creature)?.faction === 'fortress' || isGuest(entities, foe)) continue;
    // § Squads, a duel: it is his alone.
    if (entities.get(victim, C.Soldier)?.duel === foe) continue;
    if (nearPrey(entities, foe, victim) && isCreatureHostile(entities, victim, foe, (e) => targets.targetOf(e))) victims.set(victim, foe);
  }
  const late = new Set(before.filter((id) => !victims.has(id) && entities.alive(id) && entities.has(id, C.Position)));
  if (victims.size === 0 && late.size === 0) return [];
  const about = [...new Set([...entities.with(C.Hostile), ...victims.values()])].filter((id) => up(entities, id) && entities.get(id, C.Hostile)?.stealthed !== true);
  return [...victims.keys(), ...late].sort((a, b) => a - b).flatMap((victim) => {
    const p = entities.get(victim, C.Position);
    if (p === undefined) return [];
    let foes = 0;
    for (const id of about) {
      if (nearPrey(entities, id, victim) && isCreatureHostile(entities, victim, id, (e) => targets.targetOf(e))) {
        foes += foeWorth(ctx, id);
      }
    }
    return [{ victim, tile: ctx.world.map.index(p.x, p.y, p.z), foes, ...(late.has(victim) ? { late: true as const } : {}) }];
  });
}

/** The tiles of the way from one tile to another, or `most` + 1 when it is longer than that. */
function walkLength(ctx: TickContext, from: TileIndex, to: TileIndex, most: number): number {
  const steps = ctx.readers.pathing.searchEdges('walker');
  const met = new Map<TileIndex, number>([[from, 0]]);
  for (const [t, n] of met) {
    if (t === to) return n;
    if (n < most) steps(t, (next) => { if (!met.has(next)) met.set(next, n + 1); });
  }
  return most + 1;
}

/** The tiles under a roof from which somebody comes to a tile without a step into the open, `most` steps away at most. */
function waysIndoors(ctx: TickContext, to: TileIndex, most: number): ReadonlySet<TileIndex> {
  const steps = ctx.readers.pathing.searchEdges('walker');
  const met = new Map<TileIndex, number>([[to, 0]]);
  for (const [t, n] of met) if (n < most) steps(t, (next) => { if (!met.has(next) && !ctx.readers.map.isOutdoor(next)) met.set(next, n + 1); });
  return new Set(met.keys());
}

/**
 * One tick, for all squads together. `ready` are the members with no foe of their own who may go ({@link goesToComrades}).
 * Each takes the nearest fight, one of his own squad's that is called ({@link stepSquadCalls}) at any distance and else within `COMRADE_TILES` of him (the larger horizontal offset plus twice the levels) that he can
 * walk to; for one of `drilling`, whose squad only drills, it must be `DRILL_COMRADE_TILES` of walk away at most (T-1784). They go when the foes are not more than `COMRADE_ODDS_PERCENT` of them and the hall's soldiers at the fight, he too if he is one;
 * and one who is ahead stands still while those not `COMRADE_LEASH_TILES` farther off than he are too few by that count.
 * One who has set out goes on to the same one for `COMRADE_STAY_TICKS` after the foe has let him be, unless another is fought, and stands when he is
 * `COMRADE_LEASH_TILES` from him (T-1923).
 * With `indoors` (the Hearth alert) they go only to one who is fought inside the doors, and only by a way under roofs (T-1858).
 */
export function stepToComrades(ctx: TickContext, ready: readonly EntityId[], targets: TargetManager, drilling: ReadonlySet<EntityId> = new Set(), own: (id: EntityId, victim: EntityId) => boolean = () => false, indoors = false): ToComrade {
  const entities = ctx.world.entities as EntityStore;
  const before = new Map(ready.flatMap((id) => {
    const was = entities.get(id, C.Soldier)?.goesTo;
    return was !== undefined && ctx.tick - was.last < COMRADE_STAY_TICKS ? [[id, was.who] as const] : [];
  }));
  const out = ready.length === 0 ? NOBODY : stepWays(ctx, ready, targets, drilling, own, indoors, before);
  for (const id of entities.with(C.Soldier)) {
    const soldier = entities.get(id, C.Soldier);
    const who = out.tiles.has(id) ? out.aid.get(id)?.who : undefined;
    if (soldier === undefined || (who === undefined && soldier.goesTo === undefined) || out.late.has(id)) continue;
    const { goesTo: _was, ...rest } = soldier;
    entities.add(id, C.Soldier, who === undefined ? rest : { ...rest, goesTo: { who, last: ctx.tick } });
  }
  return out;
}

function stepWays(ctx: TickContext, ready: readonly EntityId[], targets: TargetManager, drilling: ReadonlySet<EntityId>, own: (id: EntityId, victim: EntityId) => boolean, indoors: boolean, before: ReadonlyMap<EntityId, EntityId>): ToComrade {
  const fights = fightsNow(ctx, targets, [...new Set(before.values())]).filter((f) => !indoors || isInside(ctx, f.victim));
  if (fights.length === 0) return NOBODY;
  const entities = ctx.world.entities as EntityStore;
  const { map } = ctx.world;
  const ways = new Map<Fight, ReadonlySet<TileIndex>>();
  const goers = new Map<Fight, { id: EntityId; at: TileIndex; far: number }[]>();
  for (const id of ready) {
    const p = entities.get(id, C.Position);
    if (p === undefined) continue;
    const at = map.index(p.x, p.y, p.z);
    let best: Fight | null = null;
    let least = Infinity;
    for (const f of fights) {
      const far = Math.max(Math.abs(map.xOf(f.tile) - p.x), Math.abs(map.yOf(f.tile) - p.y)) + 2 * Math.abs(map.zOf(f.tile) - p.z);
      if (f.late === true && before.get(id) !== f.victim) continue;
      const his = f.late === true || own(id, f.victim);
      // Whoever is fought now comes before one who is let be, however near.
      const nearer = best === null || (best.late === f.late ? far < least : best.late === true);
      if (f.victim === id || !nearer || (!his && far > COMRADE_TILES) || !walksTo(ctx.readers, entities, id, at, f.tile)) continue;
      if (!his && drilling.has(id) && walkLength(ctx, at, f.tile, DRILL_COMRADE_TILES) > DRILL_COMRADE_TILES) continue;
      if (indoors) {
        const way = ways.get(f) ?? waysIndoors(ctx, f.tile, HEARTH_COMRADE_STEPS);
        ways.set(f, way);
        if (!way.has(at)) continue;
      }
      best = f;
      least = far;
    }
    if (best !== null) goers.set(best, [...(goers.get(best) ?? []), { id, at, far: least }]);
  }
  const tiles = new Map<EntityId, TileIndex>();
  const aid = new Map<EntityId, Aid>();
  const late = new Set<EntityId>();
  for (const [f, going] of goers) {
    const there = entities.with(C.Soldier).filter((id) => entities.get(id, C.Soldier)?.onDuty === true && !going.some((g) => g.id === id) &&
      up(entities, id) && targets.targetOf(id) !== 0 && nearPrey(entities, id, f.victim)).length;
    const enough = (n: number): boolean => f.foes <= (n + there) * COMRADE_ODDS_PERCENT;
    const few = !enough(going.length);
    for (const g of going) aid.set(g.id, { who: f.victim, few });
    if (few) continue;
    if (f.late === true) for (const g of going) late.add(g.id);
    for (const g of going) tiles.set(g.id, (f.late !== true || g.far > COMRADE_LEASH_TILES) && enough(going.filter((o) => o.far <= g.far + COMRADE_LEASH_TILES).length) ? f.tile : g.at);
  }
  return { tiles, aid, late };
}

/**
 * Whether a squad's members go to a comrade: active, on `pursue`, with no kill or follow order. Under the Hearth alert,
 * which keeps people in, they go to one who is fought inside the doors ({@link stepToComrades}). A squad in `train` goes too, those of it who only drill, to one who is fought near by (T-1784).
 */
export function goesToComrades(squad: Squad, alert: Alert): boolean {
  if (squad.stance === 'hold' || (alert === 'calm' && squad.mode === 'off')) return false;
  return !squad.orders.some((o) => o.kind === 'kill' || o.kind === 'follow');
}
